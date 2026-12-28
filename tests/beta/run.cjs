// Manual end-to-end benchmark. Run from the repository root with ts-node registered.
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const {once} = require("node:events");
const {execFileSilentSync} = require("../../scripts/exec-silent.ts");
const workflows = require("./workflows.json");
const executable = process.env.CTV_BENCH_EXE;

const revisions = {
  "learning-area": "21973263ba859ff3477919087b488157f9d618a6",
  "dom-examples": "482bdd4e805ba5f683d3817af531b8250d179e3f",
};
const types = {".html":"text/html", ".txt":"text/plain", ".css":"text/css", ".js":"text/javascript"};
const root = path.resolve(process.env.CTV_BENCH_DIR || path.join("build", "beta"));
const settings = {
  model: process.env.CTV_BENCH_MODEL || "qwen3.5:4b",
  baseUrl: "http://127.0.0.1:11434/v1",
  format: "promo", aspect: "16:9", quality: 480, backdropMode: "motif", maxSteps: executable ? undefined : 7,
};

async function fixtures(test, download) {
  const files = new Map();
  const folder = path.resolve("build", "beta", "fixtures", revisions[test.repo], test.id);
  for (const name of [path.basename(test.entry), ...test.assets]) {
    const target = path.join(folder, name);
    if (download) {
      const source = path.posix.join(path.posix.dirname(test.entry), name);
      const url = `https://raw.githubusercontent.com/mdn/${test.repo}/${revisions[test.repo]}/${source}`;
      const response = await fetch(url, {signal:AbortSignal.timeout(20000)});
      if (!response.ok) throw Error(`HTTP ${response.status} for ${source}`);
      fs.mkdirSync(folder, {recursive:true});
      fs.writeFileSync(target, Buffer.from(await response.arrayBuffer()));
    }
    files.set("/" + name, {type:types[path.extname(name)], bytes:fs.readFileSync(target)});
  }
  files.set("/", files.get("/" + path.basename(test.entry)));
  return files;
}

async function serve(files) {
  const server = http.createServer((req, res) => {
    const file = files.get(req.url.split("?")[0]);
    if (!file) return res.writeHead(404).end();
    res.writeHead(200, {
      "Content-Type": file.type + "; charset=utf-8",
      "Content-Security-Policy": "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; form-action 'self'; base-uri 'none'",
    });
    res.end(file.bytes);
  });
  server.requestTimeout = 10000;
  server.setTimeout(10000);
  server.listen(0, "127.0.0.1");
  await once(server, "listening", {signal:AbortSignal.timeout(5000)});
  return server;
}

async function recordDesktop(source, prompt, dest, report) {
  const profile = fs.mkdtempSync(path.resolve("build", "bench-profile-"));
  const env = {...process.env, PORT:await require("./sample-port.cjs")()};
  for (const key of Object.keys(env)) {
    if (/^(LLM_|CTV_|PLAYWRIGHT_|NODE_PATH|NODE_OPTIONS|npm_)/i.test(key)) delete env[key];
    if (process.platform === "win32" && key.toUpperCase() === "PATH")
      env[key] = [env.SystemRoot,path.join(env.SystemRoot,"System32")].join(path.delimiter);
  }
  const app = await require("playwright")._electron.launch({
    executablePath:path.resolve(executable), args:["--user-data-dir="+profile], env, timeout:60000,
  });
  try {
    report.desktop = await app.evaluate(({app}) => ({
      packaged:app.isPackaged, version:app.getVersion(), binary:app.getPath("exe"), profile:app.getPath("userData"),
    }));
    if (!report.desktop.packaged || report.desktop.profile !== profile ||
        path.relative(report.desktop.binary,path.resolve(executable)) !== "") throw Error("Unexpected desktop build or profile");
    const page = await app.firstWindow({timeout:30000});
    await page.waitForSelector("#generate",{state:"attached",timeout:30000});
    const cfg = {url:source.url,file:source.filePath,uploads:source.uploadFiles,prompt,
      ...settings,backdrop:settings.backdropMode};
    const result = await page.evaluate(async cfg => {
      let log = "";
      window.ctv.onLog(line => { log += line; });
      let timer;
      const done = new Promise((resolve,reject) => {
        window.ctv.onDone(resolve);
        timer = setTimeout(() => reject(Error("Recording timed out")), 15*60*1000);
      });
      try {
        const start = await window.ctv.run({mode:"create",cfg});
        if (!start.ok) throw Error(start.error);
        return {...await done,log};
      } finally { clearTimeout(timer); }
    },cfg);
    fs.writeFileSync(path.join(dest,"desktop.log"),result.log);
    console.log(result.log);
    if (!result.outPath) throw Error(result.status + ": no desktop export");
    for (const ext of ["mp4","srt","vtt"]) {
      const file = path.join(path.dirname(result.outPath),"final."+ext);
      if (!fs.statSync(file).size) throw Error("Empty export: " + ext);
      fs.copyFileSync(file,path.join(dest,"video."+ext));
    }
    const steps = result.log.split(/\r?\n/).filter(line => /^\d+\. /.test(line));
    return {steps,status:result.status,stopReason:result.stopReason};
  } finally { await app.close(); }
}

async function record(test) {
  const dest = fs.mkdtempSync(path.join(root, test.id + "-"));
  process.env.CTV_DATA_DIR = dest;
  const outPath = path.join(dest, "video.mp4");
  const prompt = test.prompt + " Use short English captions.";
  const report = {id:test.id, expected:test.expected, platform:process.platform, settings, prompt,
    revision:revisions[test.repo], started:new Date().toISOString(), decoded:false};
  let server;
  try {
    if (test.entry) server = await serve(await fixtures(test, false));
    const source = server ? {url:`http://127.0.0.1:${server.address().port}/`} : {
      filePath:path.resolve(test.filePath), port:Number(process.env.CTV_BENCH_PORT || 45192),
      uploadFiles:test.uploadFiles.map(name => path.resolve(name)),
    };
    const {steps,status,stopReason} = executable ? await recordDesktop(source,prompt,dest,report) :
      await require("../../scripts/demo-pipeline.ts").runPipeline({...settings,...source,outPath,prompt});
    Object.assign(report, {steps,status,stopReason});
    const duration = Number(execFileSilentSync("ffprobe", ["-v","error","-show_entries","format=duration",
      "-of","csv=p=0",outPath], {encoding:"utf8",timeout:15000}));
    if (!(duration > 0)) throw Error("Invalid duration");
    execFileSilentSync("ffmpeg", ["-v","error","-xerror","-y","-i",outPath,
      "-vf",`fps=${8/duration}:start_time=0,scale=360:-2,tile=2x4`,
      "-frames:v","1","-q:v","2",path.join(dest,"sheet.jpg"),"-f","null","-"], {timeout:60000});
    Object.assign(report, {duration, decoded:true});
    if (status !== "ok") process.exitCode = 1;
  } catch (err) {
    report.error = err.message.slice(0,500);
    process.exitCode = 1;
  } finally {
    if (server) {
      server.close();
      server.closeAllConnections();
    }
    report.finished = new Date().toISOString();
    fs.writeFileSync(path.join(dest,"result.json"), JSON.stringify(report,null,2));
    console.log(dest, report.error || report.status, "Review the final recorded state manually.");
  }
}

async function main() {
  const args = process.argv.slice(2);
  const download = args[0] === "--fetch";
  if (download) args.shift();
  for (const id of args) if (!workflows.some(t => t.id === id)) throw Error("Unknown workflow: " + id);
  fs.mkdirSync(root, {recursive:true});
  for (const test of workflows) {
    if (args.length && !args.includes(test.id)) continue;
    if (download) {
      if (test.entry) await fixtures(test, true);
    } else await record(test);
  }
}
main().catch(err => {console.error(err.message); process.exitCode = 1;});
