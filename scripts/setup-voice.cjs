const fs = require("node:fs");
const path = require("node:path");
const {createHash} = require("node:crypto");
const {unzipSync} = require("fflate");
const {voicePaths} = require("./voices.cjs");
const {execFileSilentSync} = require("./exec-silent.ts");

// SHA-256 digests of the platform wheels from PyPI, uv 0.9.26.
const wheels = {
  "win32-x64": "0315fc321f5644b12118f9928086513363ed9b29d74d99f1539fda1b6b5478ab",
  "darwin-x64": "b815e3b26eeed00e00f831343daba7a9d99c1506883c189453bb4d215f54faac",
  "darwin-arm64": "1b012e6c4dfe767f818cbb6f47d02c207c9b0c82fee69a5de6d26ffb26a3ef3c",
  "linux-x64": "b7e89798bd3df7dcc4b2b4ac4e2fc11d6b3ff4fe7d764aa3012d664c635e2922",
  "linux-arm64": "ea296b700d7c4c27acdfd23ffaef2b0ecdd0aa1b58d942c62ee87df3b30f06ac",
};
async function download(url, hash) {
  const response = await fetch(url, {signal: AbortSignal.timeout(300000)});
  if (!response.ok) throw new Error("Download failed: " + response.status);
  if (!hash) return response.json();
  const data = Buffer.from(await response.arrayBuffer());
  if (createHash("sha256").update(data).digest("hex") !== hash) throw new Error("Unexpected download checksum");
  return data;
}

async function setup(base, speaker) {
  const {root, python, model, marker, lang, pack} = voicePaths(base, speaker);
  const target = process.platform + "-" + process.arch;
  const hash = wheels[target];
  if (!hash) throw new Error("Voice setup unavailable on " + target);
  fs.mkdirSync(root, {recursive:true});
  const env = {...process.env, UV_PYTHON_INSTALL_DIR: path.join(root, "python"),
    UV_CACHE_DIR: path.join(root, "cache"), UV_NO_CONFIG: "1", PYTHONUTF8:"1"};
  delete env.PYTHONPATH;
  delete env.PYTHONHOME;
  const run = (binary,args) => execFileSilentSync(binary,args,{cwd:root,env,timeout:1200000,stdio:"inherit"});
  const uv = path.join(root, process.platform === "win32" ? "uv.exe" : "uv");
  if (!fs.existsSync(uv)) {
    console.log("Downloading the voice installer...");
    const index = await download("https://pypi.org/pypi/uv/0.9.26/json");
    const wheel = index.urls.find(entry => entry.digests.sha256 === hash);
    if (!wheel || new URL(wheel.url).origin !== "https://files.pythonhosted.org") throw new Error("Missing uv wheel");
    const files = unzipSync(await download(wheel.url, hash), {filter: f => f.name.endsWith("/scripts/" + path.basename(uv))});
    const [binary] = Object.values(files);
    if (!binary) throw new Error("Missing uv executable");
    fs.writeFileSync(uv + ".tmp", binary, {mode:0o755});
    fs.renameSync(uv + ".tmp", uv);
  }
  if (!fs.existsSync(python)) {
    console.log("Installing private Python 3.11...");
    run(uv, ["venv","--managed-python","--python","3.11",path.join(root,"env")]);
  }
  if (!fs.existsSync(marker)) {
    console.log("Installing CPU speech dependencies and FFmpeg...");
    run(uv, ["pip","install","--quiet","--python",python,"--only-binary",":all:",
      ...(process.platform === "darwin" ? [] : ["--torch-backend","cpu"]),
      target === "darwin-x64" ? "torch==2.2.2" : "torch==2.6.0",
      "scipy==1.14.1","numpy==1.26.4","imageio-ffmpeg==0.6.0"]);
  }
  const ffmpeg = execFileSilentSync(python,["-I","-c","import imageio_ffmpeg, torch, scipy; print(imageio_ffmpeg.get_ffmpeg_exe())"],
    {env,encoding:"utf8",timeout:120000}).trim();
  if (!fs.existsSync(ffmpeg)) throw new Error("Missing full FFmpeg");
  if (!fs.existsSync(model) || createHash("sha256").update(fs.readFileSync(model)).digest("hex") !== pack.hash) {
    console.log("Downloading " + pack.language + " voices...");
    const data = await download("https://models.silero.ai/models/tts/" + lang + "/" + pack.model + ".pt", pack.hash);
    fs.writeFileSync(model + ".tmp", data);
    fs.renameSync(model + ".tmp", model);
  }
  fs.writeFileSync(marker, JSON.stringify({ffmpeg}));
  console.log(pack.language + " voices are ready.");
}
setup(...process.argv.slice(2)).catch(err => {console.error(err.message, err.cause?.message || ""); process.exitCode = 1;});
