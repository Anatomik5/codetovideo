// CodeToVideo desktop shell (Electron). A thin UI over scripts/demo-pipeline.ts — all logic stays in the pipeline.
const { app, BrowserWindow, ipcMain, dialog, shell, Menu, safeStorage } = require("electron");
const path = require("path");
const fs = require("fs");
const { pathToFileURL } = require("node:url");
const {loadSettings,saveSettings} = require("./settings.cjs");
const {checkSetup} = require("./preflight.cjs");
const { spawn: rawSpawn } = require("child_process");

// Every child process is spawned hidden (windowsHide) so no console window ever appears on Windows.
const spawn = (cmd, args, opts = {}) => rawSpawn(cmd, args, { windowsHide: true, ...opts });

const ROOT = app.isPackaged ? path.join(process.resourcesPath, "pipeline") : path.resolve(__dirname, "..");
const { runtime, voicePaths } = require(path.join(ROOT, "scripts", "voices.cjs"));
const { recoverEdit } = require(path.join(ROOT, "app", "session-store.cjs"));
const VOICES = app.getPath("userData");
const DATA = app.isPackaged ? app.getPath("userData") : process.env.CTV_DATA_DIR || ROOT;
const TS_NODE = path.join(ROOT, "node_modules", "ts-node", "dist", "bin.js");
const SESSIONS = path.join(DATA, "out", "sessions");
const nodeBin = () => app.isPackaged
  ? path.join(ROOT, process.platform === "win32" ? "node.exe" : "node")
  : process.env.npm_node_execpath || "node";
const settingsFile = () => path.join(app.getPath("userData"), "settings.json");

let win = null;
let child = null;
let cancelling = false;

function createWindow() {
  Menu.setApplicationMenu(null);
  win = new BrowserWindow({
    width: 1040,
    height: 760,
    minWidth: 820,
    minHeight: 600,
    title: "CodeToVideo",
    backgroundColor: "#0e1116",
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false },
  });
  win.loadFile(path.join(__dirname, "index.html"));
}

app.whenReady().then(createWindow);
app.on("window-all-closed", () => {
  stopRun();
  app.quit();
});

function latestSession() {
  if (!fs.existsSync(SESSIONS)) return null;
  const dirs = fs
    .readdirSync(SESSIONS)
    .map((n) => {
      const dir = path.join(SESSIONS, n);
      recoverEdit(dir);
      return dir;
    })
    .filter((d) => fs.existsSync(path.join(d, "manifest.json")))
    .sort((a, b) => fs.statSync(path.join(b, "manifest.json")).mtimeMs - fs.statSync(path.join(a, "manifest.json")).mtimeMs);
  return dirs[0] || null;
}

function stopRun() {
  if (!child || cancelling) return;
  cancelling = true;
  try {
    if (process.platform === "win32") spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { windowsHide: true });
    else process.kill(-child.pid, "SIGTERM");
  } catch {
    try { child.kill(); } catch { /* ignore */ }
  }
}

// The API key is encrypted with the OS keychain (DPAPI / Keychain / libsecret) when available.
ipcMain.handle("settings:load", () => {
  try {
    return loadSettings(settingsFile(), safeStorage);
  } catch {
    return {};
  }
});
ipcMain.handle("settings:save", (_e, incoming) => {
  try {
    return saveSettings(settingsFile(), incoming, safeStorage);
  } catch { return false; }
});

ipcMain.handle("dialog:pick", async (_e, kind) => {
  const props = { folder: ["openDirectory"], file: ["openFile"], files: ["openFile", "multiSelections"] }[kind] || ["openFile"];
  const r = await dialog.showOpenDialog(win, { properties: props });
  return r.canceled ? [] : r.filePaths;
});

ipcMain.handle("ollama:models", async (_e, baseUrl) => {
  try {
    const root = String(baseUrl || "http://localhost:11434").replace(/\/v1\/?$/, "").replace(/\/+$/, "");
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 2000);
    const res = await fetch(`${root}/api/tags`, { signal: ctl.signal });
    clearTimeout(t);
    const data = await res.json();
    return (data.models || []).map((m) => m.name);
  } catch {
    return [];
  }
});

function outputDir(dir) {
  const narrated = path.join(dir, "narrated");
  try {
    const active = JSON.parse(fs.readFileSync(path.join(narrated, "active.json"), "utf8"));
    if (active.voice && active.source === fs.statSync(path.join(dir, "final.mp4")).mtimeMs &&
        fs.existsSync(path.join(narrated, "final.mp4"))) return narrated;
  } catch { /* Silent or legacy session. */ }
  return dir;
}

ipcMain.handle("setup:check", (_e, req) => checkSetup(req.cfg || {}, {
  mode: req.mode,
  outputDir: SESSIONS,
  voiceReady: (speaker) => {
    try { return Boolean(runtime(VOICES, speaker)); } catch { return false; }
  },
}));
ipcMain.handle("voice:ready", (_e, speaker) => Boolean(runtime(VOICES, speaker)));
ipcMain.handle("media:url", (_e, file) => pathToFileURL(file).href);
ipcMain.handle("session:get", () => {
  const dir = latestSession();
  if (!dir) return null;
  try {
    const m = JSON.parse(fs.readFileSync(path.join(dir, "manifest.json"), "utf8"));
    const output = outputDir(dir);
    const video = path.join(output, "final.mp4");
    const timing = output === dir ? m : JSON.parse(fs.readFileSync(path.join(output,"timing.json"), "utf8"));
    return {
      dir,
      id: m.id,
      videoTitle: m.videoTitle,
      outPath: fs.existsSync(video) ? video : null,
      stopReason: m.record?.stopReason || null,
      scenes: m.scenes.map((s,i) => ({ id: s.id, index: s.index, title: s.title, caption: s.caption,
        durationSec: timing.scenes[i].endSec - timing.scenes[i].startSec })),
      mtime: fs.statSync(fs.existsSync(video) ? video : path.join(dir,"manifest.json")).mtimeMs,
    };
  } catch {
    return null;
  }
});

// Saves the selected subtitle format of the newest session. The file is kept in the session folder next to final.mp4
// (created after every render); sessions made before that existed are converted on demand.
ipcMain.handle("subtitles:export", async (_e, saveTo, format = "srt") => {
  if (format !== "srt" && format !== "vtt") return { ok: false, error: "Unknown subtitle format." };
  const dir = latestSession();
  if (!dir) return { ok: false, error: "No saved session yet. Generate a video first." };
  const output = outputDir(dir);
  const source = path.join(output, `final.${format}`);
  try {
    let target = saveTo;
    if (!target) {
      let title = "video";
      try { title = JSON.parse(fs.readFileSync(path.join(dir, "manifest.json"), "utf8")).videoTitle || title; } catch { /* default name */ }
      const safe = String(title).replace(/[^\p{L}\p{N}._ -]+/gu, "").trim().slice(0, 60) || "video";
      const r = await dialog.showSaveDialog(win, {
        defaultPath: path.join(app.getPath("videos"), `${safe}.${format}`),
        filters: [{ name: format === "srt" ? "SubRip subtitles" : "WebVTT subtitles", extensions: [format] }],
      });
      if (r.canceled || !r.filePath) return { ok: false, canceled: true };
      target = r.filePath;
    }
    if (fs.existsSync(source)) {
      if (path.resolve(source) !== path.resolve(target)) fs.copyFileSync(source, target);
    } else {
      await new Promise((resolve, reject) => {
        const args = [TS_NODE, "scripts/save-subtitle.ts", path.join(output, output === dir ? "manifest.json" : "timing.json"), format, target];
        const c = spawn(nodeBin(), args, { cwd: ROOT, windowsHide: true, stdio: "ignore" });
        c.on("error", reject);
        c.on("exit", (code) => (code === 0 ? resolve() : reject(new Error("The subtitle exporter failed."))));
      });
    }
    return { ok: true, path: target };
  } catch (err) {
    return { ok: false, error: String((err && err.message) || err) };
  }
});

ipcMain.handle("shell:reveal", (_e, p) => { if (p && fs.existsSync(p)) shell.showItemInFolder(p); });
ipcMain.handle("run:stop", () => stopRun());

ipcMain.handle("run:start", (_e, req) => {
  if (child) return { ok: false, error: "A job is already running." };
  const c = req.cfg || {};
  const speaker = c.voice || "";
  const setup = req.mode === "install";
  const preview = req.mode === "preview";
  const voiceOnly = req.mode === "voice";
  let pack;
  if (speaker || preview || setup) {
    try { pack = voicePaths(VOICES, speaker); }
    catch { return {ok:false, error:"Choose a voice first."}; }
    if (!setup && !runtime(VOICES, speaker)) return {ok:false, error:"Install the selected voice pack first."};
  }
  const session = latestSession();
  const args = [TS_NODE, "scripts/demo-pipeline.ts"];
  const add = (k, v) => { if (v !== undefined && v !== null && String(v).trim() !== "") args.push(k, String(v)); };

  add("--model", c.model);
  add("--base-url", c.baseUrl);
  add("--quality", c.quality);
  add("--format", c.format);
  if (c.format === "promo") add("--aspect", c.aspect);
  add("--backdrop", c.backdrop);

  const speechHint = "In spoken captions, spell out numbers, percentages and units in words using the grammatical form required by the sentence. Preserve exact wording explicitly requested by the user.";
  if (req.mode === "create") {
    if (c.url && c.url.trim()) add("--url", c.url.trim());
    else add("--file", c.file);
    for (const u of c.uploads || []) add("--upload", u);
    add("--theme", c.theme || "auto");
    add("--prompt", pack ? [c.prompt, "Write all scene titles and captions in " + pack.pack.language + ". Use concise, natural sentences for spoken narration.", speechHint].filter(Boolean).join("\n") : c.prompt);
  } else if (!setup && !preview) {
    const dir = session;
    if (!dir) return { ok: false, error: "No saved session yet — generate a video first." };
    add("--project-dir", dir);
    if (req.mode === "edit") {
      add("--edit-scene", c.editScene);
      add("--edit-prompt", pack && c.editPrompt ? c.editPrompt + "\nOnly if rewriting the caption: " + speechHint : c.editPrompt);
    } else {
      args.push("--re-render-only");
    }
  }

  // Run the pipeline under real node.exe (not electron.exe). With windowsHide the process gets a console WITHOUT a
  // window, and every grandchild (python, npm, ffmpeg, chromium helpers …) inherits that invisible console instead of
  // opening its own visible one. electron.exe is a GUI process without a console, so its children would each flash one.
  const env = { ...process.env, FORCE_COLOR: "0" };
  if (process.platform !== "win32") {
    env.PATH = [env.PATH, "/opt/homebrew/bin", "/usr/local/bin", path.join(app.getPath("home"), ".local/bin")].filter(Boolean).join(path.delimiter);
  }
  if (app.isPackaged) {
    env.CTV_DATA_DIR = DATA;
    env.PLAYWRIGHT_BROWSERS_PATH = path.join(ROOT, "browsers");
    env.CTV_CHROME = path.join(ROOT, fs.readFileSync(path.join(ROOT, "chrome-path.txt"), "utf8"));
    const key = Object.keys(env).find(k => k.toUpperCase() === "PATH") || "PATH";
    env[key] = ROOT + path.delimiter + (env[key] || "");
  }
  delete env.ELECTRON_RUN_AS_NODE;
  env.CTV_DESKTOP = "1";
  for (const key of Object.keys(env)) {
    if (/^(LLM|OPENAI|GEMINI|GROQ|OPENROUTER)_API_?KEY$/i.test(key)) delete env[key];
  }
  if (c.apiKey) env.LLM_API_KEY = c.apiKey; // passed via env, never on the command line

  const send = (line) => win && !win.isDestroyed() && win.webContents.send("run:log", line);
  send(`> ${req.mode}  ${speaker || ""}\n`);
  const onData = (buf) => send(buf.toString().replace(/\x1b\[[0-9;]*[A-Za-z]/g, ""));
  let capture = null;
  const stage = (message) => { if (win && !win.isDestroyed()) win.webContents.send("run:stage", message); };
  function done(code, result = {}) {
    const status = cancelling ? "cancelled" : code !== 0 ? "failed" : capture?.status || "ok";
    const stopReason = capture?.stopReason || null;
    cancelling = false;
    child = null;
    if (win && !win.isDestroyed()) win.webContents.send("run:done", {
      code, mode:req.mode, status, stopReason, ...result,
    });
  }
  function launch(argv, next) {
    if (argv !== args) {
      delete env.LLM_API_KEY;
      delete env.OPENAI_API_KEY;
      env.LLM_MODEL = c.model || "";
      env.LLM_BASE_URL = c.baseUrl || "";
    }
    const job = child = spawn(nodeBin(), argv, {
      cwd: ROOT, env, detached: process.platform !== "win32",
      stdio: argv === args ? ["ignore", "pipe", "pipe", "ipc"] : ["ignore", "pipe", "pipe"],
    });
    if (argv === args) job.on("message", message => {
      if (message?.type === "capture-result") capture = message;
      if (message?.type === "stage") stage(message);
    });
    job.stdout.on("data", onData);
    job.stderr.on("data", onData);
    job.on("error", (err) => send(`Failed to start: ${err.message}\n`));
    job.on("close", code => {
      if (child !== job) return;
      if (cancelling || code !== 0) return done(code ?? 1);
      try { next(); } catch (err) { send(err.message + "\n"); done(1); }
    });
  }
  const voiceArgs = ["-r", "ts-node/register/transpile-only", setup ? "scripts/setup-voice.cjs" : "scripts/desktop-voice.cjs", VOICES, speaker];
  function applyVoice(dir) {
    const video = path.join(dir, "final.mp4");
    if (!fs.existsSync(video)) throw new Error("No rendered video in the selected session.");
    const marker = path.join(dir, "narrated", "active.json");
    if (!speaker) {
      fs.rmSync(marker, {force:true});
      return done(0, {outPath:video});
    }
    send("Preparing local narration...\n");
    stage({stage: "narration"});
    launch([...voiceArgs, dir], () => {
      fs.writeFileSync(marker, JSON.stringify({voice:speaker, source:fs.statSync(video).mtimeMs}));
      done(0, {outPath:path.join(dir, "narrated", "final.mp4")});
    });
  }
  if (setup || preview) {
    launch(voiceArgs, () => done(0, preview ? {sample:pathToFileURL(path.join(pack.root, speaker + ".wav")).href} : {}));
  } else if (voiceOnly) {
    if (!fs.existsSync(path.join(session,"final.mp4"))) return {ok:false, error:"Render a video first."};
    const {record} = JSON.parse(fs.readFileSync(path.join(session, "manifest.json"), "utf8"));
    capture = {status: record?.stopReason ? "stopped" : "ok", stopReason: record?.stopReason};
    applyVoice(session);
  } else launch(args, () => {
    if (!capture || !["ok", "stopped"].includes(capture.status) ||
        path.dirname(capture.sessionDir) !== path.resolve(SESSIONS)) {
      throw new Error("Missing or invalid capture result. Check the recording log.");
    }
    applyVoice(capture.sessionDir);
  });
  return { ok: true };
});
