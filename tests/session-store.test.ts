import test, {type TestContext} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const {beginEdit, recoverEdit} = require("../app/session-store.cjs");
const files = ["props.json", "manifest.json", "final.mp4", "final.srt", "final.vtt"];
const clips = ["clips/scene_01.mp4", "clips/scene_02.mp4"];
const scenes = clips.map(clipFile => ({clipFile}));
const write = (dir: string, name: string, text: string) => fs.writeFileSync(path.join(dir, name), text);
const read = (dir: string, name: string) => fs.readFileSync(path.join(dir, name), "utf8");

function fixture(t: TestContext) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ctv edit "));
  t.after(() => fs.rmSync(root, {recursive:true, force:true}));
  const session = path.join(root, "session");
  const output = path.join(root, "export.mp4");
  fs.mkdirSync(path.join(session, "clips"), {recursive:true});
  for (const name of [...files,...clips]) write(session, name, "old " + name);
  fs.writeFileSync(output, "old final.mp4");
  const edit = beginEdit(session);
  for (const name of [...files,clips[0]]) write(edit.dir, name, "new " + name);
  edit.prepareClips(scenes);
  const check = (version: string) => {
    for (const name of [...files,clips[0]]) assert.equal(read(session, name), version + " " + name);
    assert.equal(read(session, clips[1]), "old " + clips[1]);
    assert.equal(fs.readFileSync(output, "utf8"), version + " final.mp4");
  };
  return {root, session, output, edit, check};
}

test("a staged re-shoot stays private, then publishes all matching files", t => {
  const {edit, session, output, check} = fixture(t);
  check("old");
  assert.throws(() => beginEdit(session), /already active|edit is active/);
  assert.equal(read(edit.dir, clips[1]), "old " + clips[1]);
  edit.publish(output);
  edit.close();
  check("new");
});

test("render or subtitle failure leaves the previous session available for retry", t => {
  const {edit, session, output, check} = fixture(t);
  write(edit.dir, "final.srt", "");
  assert.throws(() => edit.publish(output), /Empty staged file/);
  edit.close();
  check("old");
  beginEdit(session).close();
});

test("failure replacing the shared export restores clips, props, subtitles and manifest", t => {
  const {edit, output, check, root} = fixture(t);
  const rename = fs.renameSync;
  t.mock.method(fs, "renameSync", (from: string, to: string) => {
    if (to === output) throw new Error("Destination locked");
    rename(from, to);
  });
  assert.throws(() => edit.publish(output), /Destination locked/);
  edit.close();
  check("old");
  assert.deepEqual(fs.readdirSync(root).sort(), ["export.mp4", "session"]);
});

test("a disk-full error while copying the export leaves no partial file", t => {
  const {edit, output, check, root} = fixture(t);
  t.mock.method(fs, "copyFileSync", (_from: string, to: string) => {
    fs.writeFileSync(to, "incomplete");
    throw Object.assign(new Error("No space left"), {code:"ENOSPC"});
  });
  assert.throws(() => edit.publish(output), {code:"ENOSPC"});
  edit.close();
  check("old");
  assert.deepEqual(fs.readdirSync(root).sort(), ["export.mp4", "session"]);
});

test("an interruption during rendering leaves the last good export available", t => {
  const {edit, session, check} = fixture(t);
  write(edit.dir, "final.mp4", "incomplete");
  write(edit.dir, "owner.json", JSON.stringify({pid:2147483647}));
  recoverEdit(session);
  assert.equal(fs.existsSync(edit.dir), false);
  check("old");
});

test("a direct session export commits even without a second MP4", t => {
  const {edit, session} = fixture(t);
  edit.publish(path.join(session, "final.mp4"));
  edit.close();
  for (const name of files) assert.equal(read(session, name), "new " + name);
});

test("restart rolls back an interrupted publication and permits another edit", t => {
  const {edit, session, output, check} = fixture(t);
  const rename = fs.renameSync;
  const interrupt = t.mock.method(fs, "renameSync", (from: string, to: string) => {
    if (to === path.join(session, "manifest.json")) throw new Error("Interrupted");
    rename(from, to);
  });
  assert.throws(() => edit.publish(output), /Interrupted/);
  interrupt.mock.restore();
  assert.ok(!fs.existsSync(path.join(session, "manifest.json")));
  // Simulate the prior editor exiting without running finally.
  write(edit.dir, "owner.json", JSON.stringify({pid:2147483647}));
  recoverEdit(session);
  check("old");
  beginEdit(session).close();
});

test("restart after the final rename retains the completed export", t => {
  const {edit, session, output, check} = fixture(t);
  edit.publish(output);
  write(edit.dir, "owner.json", JSON.stringify({pid:2147483647}));
  recoverEdit(session);
  check("new");
});

test("an explicit export cannot overwrite a managed source clip", t => {
  const {edit, session, check} = fixture(t);
  assert.throws(() => edit.publish(path.join(session, clips[1])), /managed files/);
  edit.close();
  check("old");
});
