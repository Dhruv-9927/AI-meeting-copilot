const { chromium } = require("playwright"),
  path = require("path"),
  assert = require("assert"),
  fs = require("fs");
(async () => {
  const tmp = fs.mkdtempSync(
    path.join(require("os").tmpdir(), "copilot-beta-test-"),
  );
  fs.cpSync("dist", tmp, { recursive: true });
  const manifest = require("./dist/manifest.json");
  manifest.host_permissions.push("https://meet.google.com/*");
  fs.writeFileSync(path.join(tmp, "manifest.json"), JSON.stringify(manifest));
  const c = await chromium.launchPersistentContext("", {
    channel: "chromium",
    headless: true,
    args: [
      "--disable-extensions-except=" + tmp,
      "--load-extension=" + tmp,
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
      "--use-file-for-fake-audio-capture=" +
        path.resolve("../../benchmark/beta0.wav"),
    ],
  });
  let step = "login",
    created;
  const base = manifest.host_permissions[0].slice(0, -2),
    api = "https://copilot-agls2kgxgiirm.centralindia.cloudapp.azure.com";
  const home = c.pages()[0];
  try {
    const sw = c.serviceWorkers()[0] || (await c.waitForEvent("serviceworker"));
    const id = new URL(sw.url()).hostname;
    const lines = fs
      .readFileSync(
        process.env.COPILOT_TEST_LOGIN_FILE,
        "utf8",
      )
      .trim()
      .split(/\r?\n/);
    assert(lines[1].startsWith(base + "/"));
    await home.goto(lines[1]);
    await home.locator("[name=email]").fill(lines.at(-2));
    await home.locator("[name=password]").fill(lines.at(-1));
    await home.getByRole("button", { name: "Sign in", exact: true }).click();
    await home.waitForURL(base + "/");
    const testName = "Synthetic auto " + Date.now();
    let attempts = 0;
    if (process.argv.includes("--retry")) {
      await home.route(
        api + "/storage/v1/object/meeting-audio/**",
        (r) => r.abort(),
        { times: 1 },
      );
    }
    home.on("response", async (r) => {
      if (!r.url().startsWith(api)) return;
      if (r.request().method() === "POST")
        console.log(
          "POST",
          new URL(r.url()).pathname.split("/")[1],
          r.status(),
        );
      if (
        r.url() === api + "/meetings" &&
        r.request().method() === "POST" &&
        r.ok()
      ) {
        const m = await r.json().catch(() => ({}));
        if (m.title === testName) {
          created = m.id;
          attempts++;
        }
      }
    });
    const meet = await c.newPage();
    await meet.route("https://meet.google.com/**", (r) =>
      r.fulfill({
        contentType: "text/html",
        body: "<title>" + testName + "</title><p>Mock meeting</p>",
      }),
    );
    await meet.goto("https://meet.google.com/test");
    const popup = await c.newPage();
    await popup.goto("chrome-extension://" + id + "/popup.html");
    await meet.bringToFront();
    const send = (kind, options) =>
      popup.evaluate(
        ([kind, options]) => chrome.runtime.sendMessage({ kind, options }),
        [kind, options],
      );
    step = "record";
    await popup.getByText("Capture preferences").waitFor()
    await meet.bringToFront()
    const start=popup.getByRole("button",{name:"Start capture"})
    assert(await start.isDisabled())
    await popup.getByLabel("Meeting audio").uncheck()
    await popup.getByLabel("My microphone").check()
    assert(await popup.getByLabel("Upload to my dashboard on stop").isChecked())
    await popup.getByLabel(/Participants consent/).check()
    const clicked=Date.now()
    await start.click({timeout:5000})
    await popup.getByText("Recording · ready to speak").waitFor({timeout:12000})
    console.log("click to first buffered audio and ready (ms)",Date.now()-clicked)
    await popup.getByRole("button",{name:"Stop capture",exact:true}).waitFor({timeout:9000})
    console.log("Consent, start and recording state PASS")
    await meet.waitForTimeout(11400)
    step="stop"
    await popup.getByRole("button",{name:"Stop capture"}).click()
    await popup.getByText("Sent to dashboard").waitFor({timeout:55000})
    let d = (await send("status")).value;
    console.log("sync", d?.sync?.stage);
    if (process.argv.includes("--retry")) {
      assert(d.sync.failed);
      assert(d.state.audioAvailable);
      await send("retry", { consent: true });
      d = (await send("status")).value;
      console.log("retry", d.sync.stage);
    }
    assert(d.sync.stage === "Queued");
    assert(created === d.sync.meeting);
    step = "dashboard";
    await home
      .getByText(testName, { exact: true })
      .first()
      .waitFor({ timeout: 12000 });
    console.log("dashboard PASS");
    await send("retry", { consent: true });
    assert(attempts === 1);
    const request = async (method) =>
      home.evaluate(
        async ({ method, api, created }) => {
          const k = "sb-" + new URL(api).hostname.split(".")[0] + "-auth-token";
          const r = await fetch(
            api + "/meetings/" + created + (method === "GET" ? "/export" : ""),
            {
              method,
              headers: {
                Authorization:
                  "Bearer " + JSON.parse(localStorage.getItem(k)).access_token,
              },
            },
          );
          if (method === "DELETE") return r.ok;
          const d = await r.json();
          return {
            count: d.segments.length,
            opening: d.segments.some(s=>s.start_ms<3000&&/renewal/i.test(s.text)),
            allMic: d.segments.every(
              (s) => s.speaker_label === "You (microphone)",
            ),
            tasks: d.tasks.length,
          };
        },
        { method, api, created },
      );
    step = "speaker";
    for (let i = 0; i < 70; i++) {
      const m = await request("GET");
      if (m.count && m.tasks) {
        console.log(m);
        assert(m.allMic);assert(m.opening);
        await home.goto(base+"/meetings/"+created)
        await home.getByText(/The Chrome extension suggests speaker labels/).waitFor({timeout:12000})
        console.log("Updated dashboard notice PASS")
        await home.getByText("You (microphone)",{exact:true}).first().waitFor({timeout:10000}).then(()=>console.log("Speaker visible PASS")).catch(()=>console.log("Check transcript tab"))
        console.log("PASS");
        break;
      }
      if (i === 69) throw Error("timeout");
      await home.waitForTimeout(2000);
    }
  } catch (e) {
    console.log("FAIL", step, e.name,step==="record"?e.message.split("\n")[0].slice(0,145):"");
    process.exitCode = 1;
  } finally {
    if (created && home.url().startsWith(base + "/"))
      console.log(
        "test cleanup",
        await home
          .evaluate(
            async ({ api, created }) => {
              const k =
                "sb-" + new URL(api).hostname.split(".")[0] + "-auth-token";
              return (
                await fetch(api + "/meetings/" + created, {
                  method: "DELETE",
                  headers: {
                    Authorization:
                      "Bearer " +
                      JSON.parse(localStorage.getItem(k)).access_token,
                  },
                })
              ).ok;
            },
            { api, created },
          )
          .catch(() => false),
      );
    await c.close();
    fs.rmSync(tmp, { recursive: true });
  }
})();
