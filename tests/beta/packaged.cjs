// Run after the packaged voice smoke test. Pass the packaged executable and speaker.
const { _electron } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {runtime} = require("../../scripts/voices.cjs");

const samplePort = require("./sample-port.cjs");

async function check(binary, voice) {
  const profile = fs.mkdtempSync(path.resolve("build", "rc-profile-"));
  const voices = path.resolve("build", "voice-runtime");
  assert.ok(runtime(voices, voice), "Run the packaged voice smoke test first");
  fs.symlinkSync(path.join(voices, "voices-v1"), path.join(profile, "voices-v1"), "junction");
  const env = {...process.env, PORT:await samplePort()};
  for (const key of Object.keys(env)) {
    if (/^(LLM_|CTV_|PLAYWRIGHT_|NODE_PATH|NODE_OPTIONS|npm_)/i.test(key)) delete env[key];
    if (process.platform === "win32" && key.toUpperCase() === "PATH") {
      env[key] = [process.env.SystemRoot, path.join(process.env.SystemRoot, "System32")].join(path.delimiter);
    }
  }
  const app = await _electron.launch({
    executablePath:path.resolve(binary), args:["--user-data-dir=" + profile], env, timeout:60000,
  });
  try {
    assert.equal(await app.evaluate(({app}) => app.isPackaged), true);
    assert.equal(await app.evaluate(({app}) => app.getPath("userData")), profile);
    const page = await app.firstWindow();
    await page.waitForSelector("#generate", {state:"attached"});
    const cfg = {
      file:path.resolve("examples/hello-wizard/server.js"),
      uploads:[path.resolve("examples/hello-wizard/sample.csv")],
      model:process.env.CTV_BENCH_MODEL || "qwen3.5:4b",
      baseUrl:process.env.CTV_BENCH_URL || "http://127.0.0.1:11434/v1",
      voice, quality:480, format:"promo", aspect:"16:9", backdrop:"motif",
      prompt:"Upload the spreadsheet, analyze it, review the results and export the report.",
    };
    await page.evaluate(() => window.ctv.onLog(line => console.log(line)));
    page.on("console", m => console.log(m.text().trim()));
    const result = await page.evaluate(async cfg => {
      const done = new Promise(resolve => window.ctv.onDone(resolve));
      const start = await window.ctv.run({mode:"create",cfg});
      if (!start.ok) throw new Error(start.error);
      return done;
    }, cfg);
    assert.equal(result.status, "ok", JSON.stringify(result));
    assert.equal(result.stopReason, null);
    assert.equal(path.basename(path.dirname(result.outPath)), "narrated");
    for (const ext of ["mp4","srt","vtt"]) {
      const file = path.join(path.dirname(result.outPath), "final." + ext);
      assert.ok(fs.statSync(file).size > 0);
      fs.copyFileSync(file, path.join("build", "rc-" + voice + "." + ext));
    }
    await page.waitForFunction(() => document.querySelector("#player").duration > 0);
    console.log("Verified packaged export", voice, result.outPath);
  } finally {
    await app.close();
  }
}

const timeout = setTimeout(() => { console.error("Recording timed out"); process.exit(1); }, 15*60*1000);
check(...process.argv.slice(2)).catch(e => { console.error(e); process.exitCode = 1; })
  .finally(() => clearTimeout(timeout));
