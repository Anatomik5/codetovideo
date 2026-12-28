// Run with node tests/desktop-results.cjs [packaged-executable] and a local qwen3.5:4b model.
// Keep the real browser and render checks separate from the offline unit suite.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { _electron } = require("playwright");
const samplePort = require("./beta/sample-port.cjs");

async function check() {
  fs.mkdirSync("build", {recursive:true});
  const profile = fs.mkdtempSync(path.resolve("build", "result-test-"));
  process.env.CTV_DATA_DIR = profile;
  require("ts-node/register/transpile-only");
  const {runPipeline} = require("../scripts/demo-pipeline.ts");
  const cfg = {
    file: path.resolve("examples/hello-wizard/server.js"),
    uploads: [path.resolve("examples/hello-wizard/sample.csv")],
    model: "qwen3.5:4b", baseUrl: "http://localhost:11434/v1",
    prompt: "Show the upload, analysis and export workflow.", quality: 480,
  };
  const partial = await runPipeline({
    ...cfg, filePath:cfg.file, uploadFiles:cfg.uploads, maxSteps:3, noRender:true, port:Number(await samplePort()),
  });
  assert.equal(partial.status, "stopped");
  assert.ok(partial.stopReason);
  const executable = process.argv[2] && path.resolve(process.argv[2]);
  const app = await _electron.launch({
    executablePath: executable || require("electron"),
    env:{...process.env, PORT:await samplePort()},
    args:["--user-data-dir=" + profile, ...(executable ? [] : ["."])], timeout:45000,
  });
  try {
    assert.equal(await app.evaluate(({app}) => app.getPath("userData")), profile);
    assert.equal(await app.evaluate(({app}) => app.isPackaged), Boolean(executable));
    const page = await app.firstWindow();
    page.setDefaultTimeout(30000);
    await page.waitForFunction(() => document.querySelector("#resolution")?.textContent);
    const run = async (request, expected) => {
      const result = await page.evaluate(async req => {
        const finished = new Promise(resolve => window.ctv.onDone(resolve));
        const response = await window.ctv.run(req);
        if (!response.ok) throw new Error(response.error);
        return finished;
      }, request);
      if (result.status !== expected) console.error((await page.innerText("#log")).slice(-2400));
      assert.equal(result.status, expected, JSON.stringify(result));
      return result;
    };
    const rendered = await run({mode:"rerender",cfg}, "stopped");
    assert.equal(rendered.stopReason, partial.stopReason);
    await page.waitForFunction(() => document.querySelector("#player").duration > 0);
    assert.equal(await page.textContent("#stopReason"), partial.stopReason);
    await page.reload();
    await page.waitForSelector("#partial");
    assert.equal(await page.textContent("#statusText"), "Partial video");
    await page.click("#reviewCapture");
    assert.ok(await page.isVisible("#prompt"));

    await page.fill("#file", cfg.file);
    await page.click("#generate");
    await page.click("#stop");
    await page.waitForFunction(() => document.querySelector("#statusText").textContent === "Cancelled");
    await run({mode:"rerender",cfg:{...cfg,format:"promo",aspect:"invalid"}}, "failed");
    assert.equal(await page.textContent("#statusText"), "Failed — see log");
    await run({mode:"create", cfg}, "ok");
    await page.waitForSelector("#partial", {state:"hidden"});
    assert.equal(await page.textContent("#statusText"), "Done");
    const saved = await page.evaluate(() => window.ctv.session());
    await page.click("#tab-edit");
    await page.waitForSelector(".scene");
    await page.selectOption("#quality", "480");
    await page.click("#rerender");
    await page.waitForFunction(() => document.querySelector("#log").textContent.includes("remotion render"),
      null, {timeout:90000});
    await page.click("#stop");
    await page.waitForFunction(() => document.querySelector("#statusText").textContent === "Cancelled");
    await page.reload();
    await page.waitForFunction(() => document.querySelector("#player").duration > 0);
    assert.deepEqual(await page.evaluate(() => window.ctv.session()), saved);
    await run({mode:"rerender", cfg}, "ok");
    assert.notEqual((await page.evaluate(() => window.ctv.session())).mtime, saved.mtime);
    console.log("Verified partial, restored, cancelled, failed and complete desktop results.");
  } finally {
    await app.close();
  }
}

const deadline = setTimeout(() => { console.error("Desktop check timed out"); process.exit(1); }, 20 * 60 * 1000);
check().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => clearTimeout(deadline));
