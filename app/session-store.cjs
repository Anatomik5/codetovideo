// Shared by the desktop session picker and CLI. Never render over a live file.
const fs = require("node:fs");
const path = require("node:path");
const {randomUUID} = require("node:crypto");

const outputs = ["props.json", "final.srt", "final.vtt", "final.mp4", "manifest.json"];
const transaction = ".ctv-edit";

function clipName(name) {
  if (!/^clips\/scene_\d+\.mp4$/.test(name)) throw new Error("Invalid session clip path.");
  return name;
}

function discard(dir) {
  // Move the lock out of the way before deleting its contents. A crash during
  // cleanup must never make the next run roll back a committed export.
  const retired = dir + "-" + randomUUID();
  fs.renameSync(dir, retired);
  try { fs.rmSync(retired, {recursive:true, force:true, maxRetries:2}); }
  catch { console.warn("Could not remove retired edit workspace:", retired); }
}

function rollback(session, dir) {
  const journal = path.join(dir, "publish.json");
  if (!fs.existsSync(journal)) return;
  const {clips, missing, pending} = JSON.parse(fs.readFileSync(journal, "utf8"));
  // The last atomic rename consumes the pending export (or staged manifest
  // when exporting directly to final.mp4). No write is needed after that.
  const last = pending || path.join(dir, "manifest.json");
  if (!fs.statSync(last, {throwIfNoEntry:false})) return;
  for (const name of [...clips.map(clipName), ...outputs].reverse()) {
    const live = path.join(session, name);
    const backup = path.join(dir, "previous", name);
    if (fs.existsSync(backup)) fs.renameSync(backup, live);
    else if (missing.includes(name)) fs.rmSync(live, {force:true});
  }
}

function recoverEdit(session) {
  const dir = path.join(session, transaction);
  const owner = path.join(dir, "owner.json");
  if (!fs.existsSync(owner)) return;
  if (!fs.lstatSync(dir).isDirectory()) throw new Error("Invalid edit workspace.");
  const {pid} = JSON.parse(fs.readFileSync(owner, "utf8"));
  if (!Number.isSafeInteger(pid) || pid <= 0) throw new Error("Invalid edit owner.");
  try { process.kill(pid, 0); return; }
  catch (error) { if (error.code !== "ESRCH") throw error; }
  rollback(session, dir);
  discard(dir);
}

function beginEdit(session) {
  recoverEdit(session);
  const dir = path.join(session, transaction);
  const stage = fs.mkdtempSync(dir + "-");
  try {
    fs.writeFileSync(path.join(stage, "owner.json"), JSON.stringify({pid:process.pid}));
    fs.mkdirSync(path.join(stage, "clips"));
    fs.renameSync(stage, dir);
  } catch (error) {
    fs.rmSync(stage, {recursive:true, force:true});
    if (fs.existsSync(dir)) throw new Error("Another edit is active for this session.");
    throw error;
  }
  const clips = [];
  let pending;
  let closed = false;
  return {
    dir,
    // Call after recording any replacement. Unchanged clips are read-only
    // inputs to FFmpeg and are never published back to the original session.
    prepareClips(scenes) {
      for (const scene of scenes) {
        const name = clipName(scene.clipFile);
        const dst = path.join(dir, name);
        if (fs.existsSync(dst)) { clips.push(name); continue; }
        const src = path.join(session, name);
        try { fs.linkSync(src, dst); }
        catch { fs.copyFileSync(src, dst, fs.constants.COPYFILE_EXCL); }
      }
    },
    publish(outPath) {
      const files = [...clips, ...outputs];
      const relative = path.relative(session, outPath).split(path.sep).join("/");
      if (relative !== "final.mp4" && (outputs.includes(relative) ||
          ["clips", "narrated", transaction].includes(relative.split("/")[0]))) {
        throw new Error("Choose an export path outside the session's managed files.");
      }
      const missing = [];
      for (const name of files) {
        const staged = fs.statSync(path.join(dir, name));
        if (!staged.isFile() || !staged.size) throw new Error("Empty staged file: " + name);
        const live = path.join(session, name);
        if (!fs.existsSync(live)) missing.push(name);
        else if (!fs.lstatSync(live).isFile()) throw new Error("Invalid session file: " + name);
      }
      if (relative !== "final.mp4") {
        fs.mkdirSync(path.dirname(outPath), {recursive:true});
        // Prefer the private workspace so crash recovery also removes the pending
        // copy. A different drive needs a sibling file for the final rename.
        pending = fs.statSync(dir).dev === fs.statSync(path.dirname(outPath)).dev
          ? path.join(dir, "export.mp4")
          : path.join(path.dirname(outPath), ".ctv-" + randomUUID() + ".mp4");
        fs.copyFileSync(path.join(dir, "final.mp4"), pending, fs.constants.COPYFILE_EXCL);
      }
      fs.mkdirSync(path.join(dir, "previous", "clips"), {recursive:true});
      fs.writeFileSync(path.join(dir, "journal.tmp"), JSON.stringify({clips, missing, pending}));
      fs.renameSync(path.join(dir, "journal.tmp"), path.join(dir, "publish.json"));
      for (const name of files) {
        const live = path.join(session, name);
        if (!missing.includes(name)) fs.renameSync(live, path.join(dir, "previous", name));
        fs.renameSync(path.join(dir, name), live);
      }
      if (pending) fs.renameSync(pending, outPath);
    },
    close() {
      if (closed) return;
      rollback(session, dir);
      discard(dir);
      closed = true;
      if (pending && path.dirname(pending) !== dir) fs.rmSync(pending, {force:true});
    },
  };
}

module.exports = {beginEdit, recoverEdit, clipName};
