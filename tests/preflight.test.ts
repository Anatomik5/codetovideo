import test from "node:test";
import assert from "node:assert/strict";
import {mkdirSync, mkdtempSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {dirname, join} from "node:path";
const {checkSetup} = require("../app/preflight.cjs");

const reply = (status: number, data: unknown) => async () => ({status, json: async () => data});
const offline = async () => { throw new Error("connect ECONNREFUSED"); };
const local = {model: "tiny", baseUrl: "http://localhost:11434/v1", url: "http://localhost:3000"};

function workspace(t: {after(fn: () => void): void}) {
  const dir = mkdtempSync(join(tmpdir(), "ctv-preflight-"));
  t.after(() => rmSync(dir, {recursive: true, force: true}));
  const file = (name: string) => {
    mkdirSync(dirname(join(dir, name)), {recursive: true});
    writeFileSync(join(dir, name), "x");
    return join(dir, name);
  };
  const run = async (cfg: object, extra: object = {}) => Object.fromEntries((await checkSetup(cfg, {
    outputDir: join(dir, "sessions"), voiceReady: () => false, searchPath: join(dir, "bin"), windows: true,
    fetchFn: reply(200, {models: [{name: "tiny:latest"}]}), ...extra,
  })).map((c: {id: string}) => [c.id, c]));
  return {dir, file, run};
}

test("a ready local setup passes and a running URL never needs npm", async t => {
  const {run} = workspace(t);
  const checks = await run(local);
  assert.deepEqual(Object.values(checks).map((c: any) => c.status), ["ok", "ok", "ok"]);
  assert.equal(checks.npm, undefined);
  assert.equal(checks.voice, undefined);
});

test("missing model, stopped Ollama and a missing voice each give a specific fix", async t => {
  const {file, run} = workspace(t);
  assert.match((await run({...local, model: "other"})).model.fix, /ollama pull other/);
  assert.equal((await run(local, {fetchFn: offline})).model.status, "fail");
  file("bin/ollama.exe");
  assert.equal((await run(local, {fetchFn: offline})).model.status, "warn");
  assert.equal((await run({...local, voice: "xenia"})).voice.status, "fail");
});

test("a rejected key fails without leaking it, and an unlisted endpoint only warns", async t => {
  const {run} = workspace(t);
  const cfg = {...local, baseUrl: "https://example.test/v1", apiKey: "sentinel-key"};
  let seen = "";
  const checks = await run(cfg, {fetchFn: async (url: string, init: any) => {
    if (url.endsWith("/models")) seen = init.headers.Authorization;
    return {status: 401, json: async () => ({error: "sentinel-key is invalid"})};
  }});
  assert.equal(seen, "Bearer sentinel-key");
  assert.equal(checks.model.status, "fail");
  assert.doesNotMatch(JSON.stringify(checks), /sentinel/);
  assert.equal((await run(cfg, {fetchFn: reply(404, null)})).model.status, "warn");
});

test("npm is required only for launches that use it", async t => {
  const {dir, file, run} = workspace(t);
  const web = dirname(file("web/package.json"));
  assert.equal((await run({...local, url: "", file: web})).npm.status, "fail");
  assert.equal((await run({...local, url: "", file: file("server.js")})).npm, undefined);
  file("bin/node_modules/npm/bin/npm-cli.js");
  assert.equal((await run({...local, url: "", file: web})).npm.status, "ok");
  assert.equal((await run({...local, url: "", file: join(dir, "absent")})).source.status, "fail");
});

test("an unwritable output folder fails and edits skip the source", async t => {
  const {file, run} = workspace(t);
  assert.equal((await run(local, {outputDir: join(file("occupied"), "sessions")})).output.status, "fail");
  assert.equal((await run({...local, url: ""}, {mode: "edit"})).source, undefined);
});
