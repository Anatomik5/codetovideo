// Setup checks run before a recording: everything here is bounded, read-only (apart from a probe
// file in the output folder) and never puts credentials or response bodies into a message.
const fs = require("node:fs");
const path = require("node:path");

const TIMEOUT_MS = 4000;
const LOOPBACK = ["localhost", "127.0.0.1", "[::1]"];

const ok = (id, label, detail) => ({ id, label, status: "ok", detail });
const warn = (id, label, detail, fix) => ({ id, label, status: "warn", detail, fix });
const fail = (id, label, detail, fix) => ({ id, label, status: "fail", detail, fix });

function parseUrl(text) {
  try {
    const url = new URL(String(text || "").trim());
    return /^https?:$/.test(url.protocol) ? url : null;
  } catch { return null; }
}

/** Status and JSON body under one deadline; null when the server cannot be reached in time. */
async function getJson(fetchFn, url, headers = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetchFn(url, { headers, signal: controller.signal });
    let data = null;
    try { data = await res.json(); } catch { /* Not JSON. */ }
    return { status: res.status, data };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Looks for a program in absolute PATH entries without starting a process. */
function onPath(names, searchPath) {
  return String(searchPath || "").split(path.delimiter).some((dir) => path.isAbsolute(dir) &&
    names.some((name) => {
      try { return fs.statSync(path.join(dir, name)).isFile(); } catch { return false; }
    }));
}

async function checkModel(cfg, { fetchFn, searchPath, windows }) {
  const label = "Model";
  const model = String(cfg.model || "").trim();
  if (!model) return fail("model", label, "No model selected.", "Enter a model name.");
  const url = parseUrl(cfg.baseUrl);
  if (!url) return fail("model", label, "The Base URL is missing or is not an http(s) address.", "Correct the Base URL or pick a provider again.");
  const base = url.origin + url.pathname.replace(/\/+$/, "");

  // Same rule as the pipeline: a loopback server on 11434 is Ollama, which it can start itself.
  if (LOOPBACK.includes(url.hostname) && url.port === "11434") {
    const res = await getJson(fetchFn, url.origin + "/api/tags");
    if (!res || res.status !== 200 || !Array.isArray(res.data?.models)) {
      return onPath([windows ? "ollama.exe" : "ollama"], searchPath)
        ? warn("model", label, "Ollama is not running. It will be started with the recording.", "To verify the model now, start Ollama and check again.")
        : fail("model", label, "Ollama is not running and was not found on PATH.", "Install or start Ollama, or choose another provider.");
    }
    const names = res.data.models.map((m) => String(m?.name || m?.model || ""));
    return names.includes(model) || names.includes(model + ":latest")
      ? ok("model", label, model + " is installed.")
      : fail("model", label, model + " is not installed.", "Run: ollama pull " + model);
  }

  const res = await getJson(fetchFn, base + "/models", cfg.apiKey ? { Authorization: "Bearer " + cfg.apiKey } : {});
  if (!res) return fail("model", label, "The model server did not answer.", "Start the server or check the Base URL and your connection.");
  if (res.status === 401 || res.status === 403) {
    return fail("model", label, "The server rejected the request (HTTP " + res.status + ").", "Check the API key for this provider.");
  }
  if (res.status >= 500) return fail("model", label, "The server returned HTTP " + res.status + ".", "Try again in a moment or choose another provider.");
  const ids = Array.isArray(res.data?.data) ? res.data.data.map((m) => String(m?.id || "").replace(/^models\//, "")) : null;
  if (res.status !== 200 || !ids) {
    return warn("model", label, "The server is reachable but does not list its models.", "If recording fails, check the Base URL and model name.");
  }
  return ids.includes(model.replace(/^models\//, ""))
    ? ok("model", label, model + " is available.")
    : warn("model", label, model + " is not in the server's model list.", "Check the spelling of the model name.");
}

function checkOutput(dir) {
  const probe = path.join(dir, ".ctv-write-test-" + process.pid);
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(probe, "ok");
    fs.rmSync(probe, { force: true });
    return ok("output", "Output folder", "Writable.");
  } catch (error) {
    return fail("output", "Output folder", "Cannot write to " + dir + " (" + (error.code || "error") + ").", "Free disk space or fix the folder's permissions.");
  }
}

async function checkSource(cfg, { fetchFn, searchPath, windows }) {
  const label = "Source";
  if (String(cfg.url || "").trim()) {
    const url = parseUrl(cfg.url);
    if (!url) return [fail("source", label, "The app URL is not an http(s) address.", "Enter a URL such as http://localhost:3000.")];
    const res = await getJson(fetchFn, url.href);
    return [res ? ok("source", label, "The running app answered.")
      : warn("source", label, "The app URL did not answer.", "Make sure the app is running before recording.")];
  }
  const target = String(cfg.file || "").trim();
  if (!target) return [fail("source", label, "No project or URL selected.", "Choose a project, a launch file or a running URL.")];
  let stat;
  try { stat = fs.statSync(target); }
  catch { return [fail("source", label, "The selected file or folder does not exist.", "Pick it again.")]; }
  const found = ok("source", label, "Project found.");

  // npm is needed only for a TypeScript entry file or a folder whose sole manifest is package.json.
  const has = (name) => fs.existsSync(path.join(target, name));
  const tool = stat.isDirectory()
    ? has("package.json") && !["pyproject.toml", "requirements.txt", "Cargo.toml", "go.mod"].some(has) && "npm"
    : path.extname(target).toLowerCase() === ".ts" && "npx";
  if (!tool) return [found];
  // Mirrors the launcher: on Windows the npm CLI script is run directly, elsewhere the executable.
  const file = windows ? path.join("node_modules", "npm", "bin", tool + "-cli.js") : tool;
  return [found, onPath([file], searchPath)
    ? ok("npm", "Node.js npm", tool + " is available.")
    : fail("npm", "Node.js npm", "This project starts with " + tool + ", which was not found on PATH.",
      "Install Node.js with npm and restart the app, or start the project yourself and paste its URL.")];
}

async function checkSetup(cfg, { mode = "create", outputDir, voiceReady, fetchFn = fetch,
  searchPath = process.env.PATH || process.env.Path || "", windows = process.platform === "win32" }) {
  const env = { fetchFn, searchPath, windows };
  const [model, source] = await Promise.all([
    checkModel(cfg, env),
    mode === "create" ? checkSource(cfg, env) : [],
  ]);
  const checks = [model, checkOutput(outputDir), ...source];
  if (cfg.voice) {
    checks.push(voiceReady(cfg.voice)
      ? ok("voice", "Voice", "The voice pack is installed.")
      : fail("voice", "Voice", "The selected voice is not installed.", "Click Install voices, or turn voice-over off."));
  }
  return checks;
}

module.exports = { checkSetup };
