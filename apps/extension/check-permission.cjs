const {chromium}=require("playwright"),assert=require("node:assert/strict");
(async()=>{
const ext=require("path").resolve("dist");
const c=await chromium.launchPersistentContext("",{channel:"chromium",headless:true,args:["--disable-extensions-except="+ext,"--load-extension="+ext,"--use-fake-device-for-media-stream"]});
try{
 c.setDefaultTimeout(4000);
 const sw=c.serviceWorkers()[0]||await c.waitForEvent("serviceworker");
 const origin=new URL(sw.url()).protocol+"//"+new URL(sw.url()).host;
 const p=await c.newPage();
 await p.goto(origin+"/popup.html");
 await p.getByLabel("My microphone").check();
 await p.getByLabel("Meeting audio").uncheck();
 await p.getByLabel("Meeting text chat").check();
 await p.getByLabel(/Participants consent/).check();
 const [setup]=await Promise.all([c.waitForEvent("page"),p.getByText("Set up microphone access").click()]);
 await setup.getByText("Allow microphone",{exact:true}).waitFor();
 await c.grantPermissions(["microphone"]);
 await setup.getByText(/Microphone access granted/).waitFor();
 await setup.close();
 await p.bringToFront();
 await p.reload();
 await p.getByText(/Microphone access granted/).waitFor();
 assert(await p.getByLabel("My microphone").isChecked());
 assert(!await p.getByLabel("Meeting audio").isChecked());
 assert(await p.getByLabel("Meeting text chat").isChecked());
 assert(!await p.getByLabel(/Participants consent/).isChecked());
 assert.equal(await p.getByText("Set up microphone access").count(),0);
 console.log("PASS granted, restored solo mode, fresh consent");
 await c.clearPermissions();
 await p.getByText("Set up microphone access").waitFor();
 console.log("PASS revoked");
}finally{await c.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
