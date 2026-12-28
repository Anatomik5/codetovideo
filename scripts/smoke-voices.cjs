// Exercise the desktop voice controls without a model server or an API key.
const { _electron } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");

async function smoke() {
  fs.mkdirSync("build", {recursive:true});
  const profile = process.argv.includes("--fresh") ? fs.mkdtempSync(path.resolve("build","voice-smoke-")) :
    path.resolve("build", "voice-runtime");
  console.log("Voice test profile",profile);
  const dir = path.join(profile, "out", "sessions", "voice-test");
  fs.mkdirSync(dir, {recursive:true});
  fs.copyFileSync("docs/demo.mp4", path.join(dir, "final.mp4"));
  const file = path.join(dir,"manifest.json");
  const fixture = {id:"voice-test", introSec:1, scenes:[{id:"first", index:0, title:"Example",
    caption:"Let's upload the spreadsheet and check the results.", startSec:0, endSec:1}]};
  fs.writeFileSync(file, JSON.stringify(fixture));
  const targets = {
    win32: "win-unpacked/CodeToVideo.exe",
    linux: process.arch === "arm64" ? "linux-arm64-unpacked/codetovideo" : "linux-unpacked/codetovideo",
    darwin: (process.arch === "arm64" ? "mac-arm64" : "mac") + "/CodeToVideo.app/Contents/MacOS/CodeToVideo",
  };
  const target = process.argv.slice(2).find(arg => arg !== "--fresh");
  const binary = target === "--packaged" ? path.join("dist/desktop",targets[process.platform]) : target;
  const app = await _electron.launch({
    executablePath: binary ? path.resolve(binary) : require("electron"),
    args: ["--user-data-dir=" + profile, ...(binary ? [] : ["."])],
    env: {...process.env, CTV_DATA_DIR:profile}, timeout:60000,
  });
  try {
    assert.equal(await app.evaluate(({app}) => app.getPath("userData")),profile);
    const page = await app.firstWindow();
    await page.waitForSelector("#outActions:visible", {timeout:60000});
    const action = async id => {
      await page.evaluate(() => {window.jobResult = new Promise(resolve => window.ctv.onDone(resolve));});
      await page.click("#" + id);
      const result = await page.evaluate(() => window.jobResult);
      assert.equal(result.code,0,(await page.innerText("#log")).slice(-1200));
      await page.waitForSelector("#voice:enabled");
      return result;
    };
    for (const speaker of ["en_10","en_30","xenia","eugene"]) {
      await page.selectOption("#voice",speaker);
      if (!await page.evaluate(s => window.ctv.voiceReady(s),speaker)) await action("install");
      await action("preview");
      await page.waitForFunction(() => document.getElementById("sample").duration > 0);
      assert.equal((await page.evaluate(() => window.ctv.loadSettings())).voice,speaker);
      console.log("Preview and settings verified",speaker);
      if (speaker === "en_10" || speaker === "xenia") {
        if (speaker === "xenia") {
          fixture.scenes[0].caption = "Загрузим таблицу и проверим результат.";
          fs.writeFileSync(file,JSON.stringify(fixture));
        }
        const {outPath} = await action("voiceApply");
        assert.equal(outPath,path.join(dir,"narrated","final.mp4"));
        const current = await page.evaluate(() => window.ctv.session());
        assert.equal(current.outPath,outPath);
        assert.ok(current.scenes[0].durationSec > 1);
        for (const fmt of ["srt","vtt"]) {
          const target = path.join(profile,"export."+fmt);
          const result = await page.evaluate(([p,f]) => window.ctv.exportSubtitles(p,f),[target,fmt]);
          assert.ok(result.ok);
          assert.equal(fs.readFileSync(target,"utf8"),fs.readFileSync(path.join(dir,"narrated","final."+fmt),"utf8"));
        }
        console.log("Narration, extended scene and subtitles verified",speaker);
      }
    }
    await page.selectOption("#voice","");
    await action("voiceApply");
    assert.equal((await page.evaluate(() => window.ctv.session())).outPath,path.join(dir,"final.mp4"));
    console.log("Restored silent video");
  } finally {await app.close();}
}
smoke().catch(e => {console.error(e);process.exitCode=1;});
