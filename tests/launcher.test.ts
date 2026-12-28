import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {once} from "node:events";
import {mkdtempSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {setTimeout as delay} from "node:timers/promises";
import {startTargetApp} from "../scripts/demo-pipeline";

test("a launch never takes over a pre-existing listener", {timeout: 30000}, async t => {
  const other = createServer((_req, res) => {
    res.setHeader("Content-Type", "text/html");
    res.end("original");
  });
  other.listen(0, "127.0.0.1");
  await once(other, "listening");
  t.after(() => { other.close(); other.closeAllConnections(); });
  const address = other.address();
  assert.ok(address && typeof address !== "string");
  const port = address.port;
  const original = "http://127.0.0.1:" + port;
  const repoRoot = mkdtempSync(join(tmpdir(), "ctv launch "));
  t.after(() => rmSync(repoRoot, {recursive:true, force:true}));
  const options = {
    repoRoot, explicitUrl: null, port: null,
    launch: {launchCommand:"node server.cjs", expectedPorts:[port], productName:"Test", summary:""},
  };
  const read = async (url: string) => (await fetch(url, {
    signal: AbortSignal.timeout(1500), headers: {connection:"close"},
  })).text();
  const handlers = process.listenerCount("SIGTERM");
  await assert.rejects(startTargetApp({...options, port: 65536}), /--port must/);
  await assert.rejects(startTargetApp({...options, port}), /already in use.*--url/);
  const reused = await startTargetApp({...options, explicitUrl: original});
  reused.stop();
  assert.equal(await read(original), "original");

  // Even a URL printed by the child must be ignored if it predates the launch.
  writeFileSync(join(repoRoot, "server.cjs"), "console.log(" + JSON.stringify(original) + ");process.exitCode=1;");
  await assert.rejects(startTargetApp(options), /Occupied ports skipped/);
  assert.equal(await read(original), "original");

  writeFileSync(join(repoRoot, "server.cjs"), [
    "console.log(" + JSON.stringify(original) + ");",
    "const server = require('node:http').createServer((req,res) => {",
    "  res.setHeader('Content-Type','text/html'); res.end('owned');",
    "});",
    "server.listen(0,'127.0.0.1',()=>console.log('http://127.0.0.1:'+server.address().port));",
  ].join("\n"));
  const owned = await startTargetApp(options);
  try {
    assert.equal(await read(owned.appUrl), "owned");
  } finally {
    owned.stop();
    owned.stop();
  }
  await delay(100);
  await assert.rejects(read(owned.appUrl));
  assert.equal(await read(original), "original");
  assert.equal(process.listenerCount("SIGTERM"), handlers);
});
