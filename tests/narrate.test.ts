import test from "node:test";
import assert from "node:assert/strict";
import {planNarration, videoFilters} from "../scripts/narrate";
import {scenesToSrt} from "../scripts/export-srt";

const source = {introSec: 1.6, scenes: [0,2].map(startSec => ({
  startSec, endSec:startSec+2, title:"Example", caption:"Test"
}))};

test("long speech holds the last frame and shifts the next subtitle", () => {
  const timeline = planNarration(source,[3,1]);
  assert.deepEqual(timeline.scenes.map(s => [s.startSec,s.endSec,s.hold]), [[0,3,30],[3,5,0]]);
  assert.match(videoFilters(timeline).join(";"), /end_frame=108.*stop_mode=clone:stop=30/);
  assert.match(scenesToSrt(timeline), /00:00:04,600 --> 00:00:06,600/);
  assert.equal(source.scenes[1].startSec,2);
});

test("short speech preserves the video stream and timing", () => {
  const timeline = planNarration(source,[1,2]);
  assert.deepEqual(videoFilters(timeline),[]);
  assert.equal(timeline.scenes[1].endSec,4);
});

test("fractional holds round up and accumulate at original cut points", () => {
  const timeline = planNarration(source,[2.001,3]);
  assert.deepEqual(timeline.scenes.map(s => [s.cut,s.hold]), [[108,1],[168,30]]);
  assert.equal(timeline.scenes[1].endSec,151/30);
  assert.equal(videoFilters(timeline).at(-1),
    "[part0][part1][part2]concat=n=3:v=1:a=0,setpts=N/(30*TB)[v]");
});

test("reject missing audio and invalid durations", () => {
  for (const durations of [[1],[-1,1],[1,NaN]]) assert.throws(() => planNarration(source,durations));
});

const {voicePaths, runtime} = require("../scripts/voices.cjs");

test("English and Russian voice pairs share only their own model", () => {
  const paths = (id: string) => voicePaths("test-profile", id);
  assert.equal(paths("en_10").model,paths("en_30").model);
  assert.equal(paths("xenia").model,paths("eugene").model);
  assert.notEqual(paths("xenia").model,paths("en_10").model);
  assert.throws(() => paths("../unknown"));
});

test("voice setup resolves the private Python on all desktop targets", () => {
  const python = (platform:string) => voicePaths("test-profile","xenia",platform).python.replaceAll("\\","/");
  assert.ok(python("win32").endsWith("/env/Scripts/python.exe"));
  assert.ok(python("linux").endsWith("/env/bin/python"));
  assert.equal(python("darwin"),python("linux"));
  assert.equal(runtime("nonexistent-voice-profile","xenia"),null);
});
