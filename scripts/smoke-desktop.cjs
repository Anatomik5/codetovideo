const { _electron } = require("playwright");
const path = require("node:path");
const fs = require("node:fs");
const assert = require("node:assert/strict");

async function smoke() {
  const executablePath = path.resolve(process.argv[2]);
  const profile = fs.mkdtempSync(path.resolve("build", "Test profile "));
  const app = await _electron.launch({ executablePath, args: ["--user-data-dir=" + profile], timeout: 30000 });
  try {
    const page = await app.firstWindow();
    await page.waitForSelector("#generate", {state:"attached"});
    console.log("Loaded", await page.title());
    assert.equal(await app.evaluate(({app}) => app.isPackaged), true);
    assert.equal(await app.evaluate(({app}) => app.getPath("userData")), profile);
    const cfg = {
      model: "qwen3.5:4b", baseUrl: "http://localhost:11434/v1", quality: 480,
      file: path.resolve("examples/hello-wizard/server.js"),
      uploads: [path.resolve("examples/hello-wizard/sample.csv")],
      prompt: "Show the CSV upload, analysis and export in English.", backdrop: "motif", format: "demo"
    };
    page.on("console", msg => console.log(msg.text()));
    const done = await page.evaluate(async cfg => {
      const result = new Promise(resolve => window.ctv.onDone(resolve));
      window.ctv.onLog(line => console.log(line));
      const start = await window.ctv.run({mode:"create", cfg});
      if (!start.ok) throw new Error(start.error);
      return result;
    }, cfg);
    assert.equal(done.code, 0);
    const session = await page.evaluate(() => window.ctv.session());
    assert.ok(session.dir.startsWith(path.join(profile, "out", "sessions") + path.sep));
    assert.ok(fs.statSync(session.outPath).size > 0);
    for (const format of ["srt", "vtt"]) {
      const target = path.join(profile, "export." + format);
      const exported = await page.evaluate(([p,f]) => window.ctv.exportSubtitles(p,f), [target, format]);
      assert.ok(exported.ok, exported.error);
      assert.ok(fs.statSync(target).size > 0);
    }
    console.log("Verified", session.outPath);
  } finally { await app.close(); }
}

smoke().catch(error => { console.error(error); process.exitCode = 1; });
