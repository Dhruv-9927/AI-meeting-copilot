const { chromium } = require("playwright"),
  path = require("path"),
  assert = require("assert");
(async () => {
  const fs = require("fs"),
    ext = fs.mkdtempSync(path.join(require("os").tmpdir(), "copilot-test-"));
  fs.cpSync("dist", ext, { recursive: true });
  const manifest = require("./dist/manifest.json");
  manifest.host_permissions = [
    "https://meet.google.com/*",
    "https://ai-meeting-copilot-l9on-1k44cdsag-booriboori1001-3961s-projects.vercel.app/*",
  ];
  fs.writeFileSync(path.join(ext, "manifest.json"), JSON.stringify(manifest));
  const c = await chromium.launchPersistentContext("", {
    channel: "chromium",
    headless: true,
    args: [
      "--disable-extensions-except=" + ext,
      "--load-extension=" + ext,
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
      "--autoplay-policy=no-user-gesture-required",
    ],
  });
  try {
    const worker =
      c.serviceWorkers()[0] ||
      (await c.waitForEvent("serviceworker", { timeout: 6000 }));
    const id = new URL(worker.url()).hostname;
    const tab = c.pages()[0];
    await c.route("https://**/*", (r) =>
      r.fulfill({
        contentType: "text/html",
        body: '<title>Test call</title><button onclick="const a=new AudioContext();const o=a.createOscillator();o.connect(a.destination);o.start()">play</button><form><input placeholder="Weekly product sync"><input type="datetime-local"><input type="file" accept=".webm"><input type="checkbox"></form>',
      }),
    );
    await tab.goto("https://meet.google.com/test");
    await tab.locator("button").click();
    const js = require("typescript").transpile(
      require("fs").readFileSync("src/audio/speakers.ts", "utf8"),
      { module: 1, target: 8 },
    );
    const exp = {};
    new Function("exports", js)(exp);
    await tab.evaluate(() => {
      window.chrome.runtime = {
        sendMessage: async (m) => {
          window.lastCaption = m;
        },
        onMessage: { addListener() {}, removeListener() {} },
      };
    });
    await tab.evaluate(exp.observeNames, "fixture");
    await tab.evaluate(() =>
      document.body.insertAdjacentHTML(
        "beforeend",
        '<div class="nMcdL"><span class="NWpY1d">Ananya</span><span>Test caption</span></div>',
      ),
    );
    await tab.waitForFunction(
      () => window.lastCaption?.name === "Ananya",
      null,
      { timeout: 3000 },
    );
    assert(
      !JSON.stringify(await tab.evaluate(() => window.lastCaption)).includes(
        "Test caption",
      ),
    );
    console.log("Meet name fixture OK");
    const ui = async () => {
      const p = await c.newPage();
      await p.goto("chrome-extension://" + id + "/popup.html");
      await p.waitForTimeout(200);
      await tab.bringToFront();
      await p.waitForTimeout(350);
      return p;
    };
    let p = await ui();
    const send = (kind, options) =>
      p.evaluate(
        ([kind, options]) => chrome.runtime.sendMessage({ kind, options }),
        [kind, options],
      );
    const options = {
      consent: true,
      tabAudio: false,
      microphone: true,
      chat: true,
    };
    assert((await send("start", { ...options, consent: false })).error);
    assert(!(await send("start", options)).error);
    assert((await send("start", options)).error);
    await p.close();
    await tab.evaluate(() =>
      document.body.insertAdjacentHTML(
        "beforeend",
        '<div data-message-id="abc"><b data-sender-name>Test</b><p data-message-text>Hello world</p></div><div data-message-id="abc"><p data-message-text>Hello world</p></div>',
      ),
    );
    await tab.evaluate(() => {
      const group = document.createElement("div");
      group.className = "beTDc";
      group.innerHTML = ["First message", "?", "hidden"].map((text, i) =>
        `<div data-message-id="test-${i}" class="RLrADb" ${i===2?"hidden":""}><div class="jO4O1 chmVPb"><div class="ptNLrf"><div><div>${text}</div></div><div class="Sd72u">Hover over a message to pin it</div></div></div></div>`
      ).join("");
      document.body.append(group);
    });
    await tab.waitForTimeout(2600);
    p = await ui();
    const active = (await send("status")).value;
    console.log(
      "after reopening",
      active.state.status,
      active.parts,
      active.messages.length,
    );
    assert.deepEqual(active.messages.map(m=>m.text), ["Hello world", "First message", "?"]);
    assert.equal(active.messages[0].sender, "Test");
    assert(active.parts > 0);
    await send("stop");
    const end = (await send("status")).value;
    assert(end.state.audioAvailable);
    assert.equal(end.state.status, "completed");
    await p.close();
    await tab.goto(manifest.host_permissions[1].replace("*", "meetings/new"));
    p = await ui();
    await p.getByText("Attach audio to this form").click({ timeout: 4000 });
    await p.waitForTimeout(800);
    for (const name of ["Audio WebM", "Chat JSON"]) {
      const got = p.waitForEvent("download", { timeout: 4000 });
      await p.getByText(name).click();
      const file = await (await got).path();
      if (name === "Audio WebM") {
        const probe = require("child_process").execFileSync(
          "ffprobe",
          [
            "-v",
            "error",
            "-show_entries",
            "stream=codec_name",
            "-of",
            "csv=p=0",
            file,
          ],
          { encoding: "utf8" },
        );
        assert(probe.includes("opus"));
      } else
        assert.equal(
          JSON.parse(fs.readFileSync(file, "utf8"))[0].text,
          "Hello world",
        );
      console.log("download OK", name);
    }
    assert(
      await tab.evaluate(
        () =>
          document.querySelector("input[type=file]").files[0]?.size > 0 &&
          !document.querySelector("input[type=checkbox]").checked,
      ),
    );
    await send("clear");
    assert(!(await send("status")).value);
    await tab.goto("https://meet.google.com/left");
    assert(!(await send("start", { ...options, chat: false })).error);
    await tab.waitForTimeout(2300);
    await tab.close();
    await p.waitForTimeout(800);
    const closed = (await send("status")).value;
    assert.equal(closed.state.status, "completed");
    assert(closed.state.audioAvailable);
    console.log("auto-stop OK");
    await send("clear");
    console.log("PASS");
  } finally {
    await c.close();
    fs.rmSync(ext, { recursive: true });
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
