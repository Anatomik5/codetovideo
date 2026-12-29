import test from "node:test";
import assert from "node:assert/strict";
import {planNarration, prepareSpeech, videoFilters} from "../scripts/narrate";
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

test("action cues shift speech and subtitles together without clipping the next line", () => {
  const input = {...source, scenes: source.scenes.map(s => ({...s, cueSec: 1}))};
  const timeline = planNarration(input,[2,1]);
  assert.deepEqual(timeline.scenes.map(s => [s.startSec,s.endSec,s.hold]), [[1,3,30],[4,5,0]]);
  assert.match(scenesToSrt(input), /00:00:02,600/);
  assert.match(scenesToSrt(timeline), /00:00:05,600/);
});

test("silent spans retain speech alignment after a previous hold", () => {
  const input = {introSec:1, scenes:[
    {...source.scenes[0],cueSec:0},
    {...source.scenes[1],cueSec:2,endSec:10}
  ]};
  const timeline = planNarration(input,[3,2]);
  assert.deepEqual(timeline.pauses,[{start:120,end:180},{start:240,end:360}]);
  assert.deepEqual(timeline.scenes.map(s => [s.startSec,s.endSec]), [[0,3],[4,8]]);
  assert.equal(timeline.frameDelta,-60);
  assert.match(videoFilters(timeline).at(-1)!, /select=/);
});

test("voice preparation only replaces matched tokens and preserves caption text", async () => {
  const captions = ["Готово 100%. Файл CSV.", "Пауза."];
  const lines = await prepareSpeech(captions, "xenia", async (_, items) => {
    assert.deepEqual(items.map(i => i.token), ["C S V"]);
    return ["си эс ви"];
  });
  assert.deepEqual(lines, ["Готово сто процентов. Файл си эс ви.", "Пауза."]);
  assert.equal(captions[0], "Готово 100%. Файл CSV.");
  assert.deepEqual(await prepareSpeech(["At 72.5%"], "en_10"), ["At seventy-two point five percent"]);
  for (const bad of [[], ["100%"], ["CSV"], [""]])
    await assert.rejects(prepareSpeech(["CSV"], "xenia", async () => bad));
});

test("numbers keep their value when spelled for speech", async () => {
  const say = async (voice:string, line:string) => (await prepareSpeech([line], voice, async (_, items) => items.map(() => "x")))[0];
  for (const [line, spoken] of [
    ["Over 1,000 users", "Over one thousand users"],
    ["Pick 5-10 items", "Pick five – ten items"],
    ["It is -5 now", "It is minus five now"],
    ["Version 2.5.1", "Version two point five point one"],
    ["Open at 10:30", "Open at ten thirty"],
    ["The 3rd row", "The third row"],
    ["Code 007", "Code zero zero seven"],
  ]) assert.equal(await say("en_10", line), spoken);
  assert.equal(await say("xenia", "1 000 строк"), "одна тысяча строк");
  assert.equal(await say("xenia", "диапазон 5-10"), "диапазон пять – десять");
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
