import {test} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {saveSubtitle, scenesToSrt, writeSubtitles} from "../scripts/export-srt";

test("offsets scene captions by the intro and falls back to the title", () => {
  const result = scenesToSrt({introSec: 2.6, scenes: [
    {startSec: 0, endSec: 1.125, caption: "Introducción", title: "One"},
    {startSec: 1.125, endSec: 58, caption: "", title: "Vídeo"},
  ]});
  assert.equal(result, "1\n00:00:02,600 --> 00:00:03,725\nIntroducción\n\n2\n00:00:03,725 --> 00:01:00,600\nVídeo\n");
});

test("wraps words into two-line cues and distributes time by text length", () => {
  const word = "x".repeat(20);
  const caption = Array(5).fill(word).join(" ");
  const result = scenesToSrt({introSec: 1, scenes: [{startSec: 0, endSec: 10.3, title: "", caption}]});
  assert.equal(result, [
    "1", "00:00:01,000 --> 00:00:09,300", word + " " + word, word + " " + word, "",
    "2", "00:00:09,300 --> 00:00:11,300", word, "",
  ].join("\n"));
});

test("both files preserve scene boundaries and Unicode in an unspaced caption", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ctv-subs-"));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const text = "映".repeat(41) + "🎬" + "字".repeat(42) + "<&>";
  const files = writeSubtitles(dir, {introSec: 1, scenes: [{startSec: 0, endSec: 0.087, caption: "", title: text}]});
  const srt = fs.readFileSync(files.srt, "utf8");
  const vtt = fs.readFileSync(files.vtt, "utf8");
  assert.equal(srt, `1\n00:00:01,000 --> 00:00:01,084\n${"映".repeat(41)}🎬\n${"字".repeat(42)}\n\n2\n00:00:01,084 --> 00:00:01,087\n<&>\n`);
  assert.equal(vtt, "WEBVTT\n\n" + srt.replace(/^\d+\n/gm, "").replace(/(\d{2}),(\d{3})/g, "$1.$2").replace("<&>", "&lt;&amp;&gt;"));
});

test("SRT and WebVTT reserve time for the last cue before an adjacent title", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ctv-subs-"));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const a = "a".repeat(42);
  const b = "b".repeat(42);
  // The shared boundary rounds to 1.004 s only after adding the intro.
  // Proportional timing alone would leave the final character no time.
  const files = writeSubtitles(dir, {introSec: 1.0004, scenes: [
    {startSec: 0, endSec: 0.0032, caption: a + a + b + b + "!", title: "Unused"},
    {startSec: 0.0032, endSec: 0.0042, caption: "", title: "Next"},
  ]});
  assert.equal(fs.readFileSync(files.srt, "utf8"), [
    "1", "00:00:01,000 --> 00:00:01,002", a, a, "",
    "2", "00:00:01,002 --> 00:00:01,003", b, b, "",
    "3", "00:00:01,003 --> 00:00:01,004", "!", "",
    "4", "00:00:01,004 --> 00:00:01,005", "Next", "",
  ].join("\n"));
  assert.equal(fs.readFileSync(files.vtt, "utf8"), [
    "WEBVTT", "",
    "00:00:01.000 --> 00:00:01.002", a, a, "",
    "00:00:01.002 --> 00:00:01.003", b, b, "",
    "00:00:01.003 --> 00:00:01.004", "!", "",
    "00:00:01.004 --> 00:00:01.005", "Next", "",
  ].join("\n"));
});

test("rejects a scene too short to give each cue one millisecond", () => {
  assert.throws(() => scenesToSrt({introSec: 0, scenes: [
    {startSec: 0, endSec: 0.001, caption: "x".repeat(85), title: ""},
  ]}), /too short/);
});

test("saving a missing subtitle format preserves edited session files", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ctv-legacy-"));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const manifest = path.join(dir, "manifest.json");
  fs.writeFileSync(manifest, JSON.stringify({introSec: 0, scenes: [
    {startSec: 0, endSec: 1, caption: "Original", title: ""},
  ]}));
  const edited = path.join(dir, "final.srt");
  fs.writeFileSync(edited, "Hand-edited caption\r\n");
  const target = path.join(dir, "copy.vtt");
  saveSubtitle(manifest, "vtt", target);
  assert.match(fs.readFileSync(target, "utf8"), /^WEBVTT[\s\S]+Original/);
  assert.equal(fs.readFileSync(edited, "utf8"), "Hand-edited caption\r\n");
  assert.ok(!fs.existsSync(path.join(dir, "final.vtt")));
});
