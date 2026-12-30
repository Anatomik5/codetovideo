import test from "node:test";
import assert from "node:assert/strict";
const {start, advance, finish, failureAdvice} = require("../app/stages.js");

const view = (stages: any[]) => stages.map(s => `${s.id}:${s.status}`).join(" ");

test("stages follow real events and show a percentage only when measured", () => {
  let stages = advance(start("create", "xenia"), {stage: "capture"});
  assert.equal(view(stages), "planning:skipped launch:skipped capture:active render:pending export:pending narration:pending");
  assert.equal(stages[2].percent, null);
  stages = advance(stages, {stage: "render", done: 30, total: 120});
  assert.equal(stages[3].percent, 25);
  assert.equal(stages[2].status, "done");
  stages = finish(advance(stages, {stage: "narration"}), "ok");
  assert.equal(stages.at(-1).status, "done");
  assert.equal(failureAdvice(stages), "");
});

test("a failure names the stage and a next action, and a retry starts clean", () => {
  const failed = finish(advance(start("create", ""), {stage: "launch"}), "failed");
  assert.equal(failed[1].status, "failed");
  assert.match(failureAdvice(failed), /^Launch failed\. .*URL/);
  assert.equal(finish(start("rerender", ""), "failed")[0].status, "failed");
  assert.ok(start("create", "").every((s: any) => s.status === "pending" && s.percent === null));
});

test("cancelled and early-stopped runs are not reported as failures", () => {
  const cancelled = finish(advance(start("rerender", ""), {stage: "render", done: 1, total: 4}), "cancelled");
  assert.deepEqual([cancelled[0].status, cancelled[0].percent], ["cancelled", null]);
  let stages = advance(start("create", ""), {stage: "capture"});
  stages = finish(advance(advance(stages, {stage: "render"}), {stage: "export"}), "stopped");
  assert.equal(stages[2].status, "partial");
  assert.equal(failureAdvice(cancelled) + failureAdvice(stages), "");
});
