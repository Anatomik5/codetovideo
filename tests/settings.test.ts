import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {targetEnvironment} from "../scripts/demo-pipeline";
const {loadSettings,saveSettings} = require("../app/settings.cjs");

const storage = {
  isEncryptionAvailable: () => true,
  getSelectedStorageBackend: () => "gnome_libsecret",
  encryptString: (value:string) => Buffer.from(value),
  decryptString: (data:Buffer) => data.toString(),
};

test("settings migrate old keys, discard untrusted ciphertext and clear saved credentials", t => {
  const dir = mkdtempSync(join(tmpdir(),"ctv-settings-"));
  t.after(() => rmSync(dir,{recursive:true,force:true}));
  const file = join(dir,"settings.json");
  const initial = {model:"test", apiKey:"sentinel"};
  writeFileSync(file,JSON.stringify(initial));
  assert.deepEqual(loadSettings(file,storage),initial);
  assert.equal(readFileSync(file,"utf8").includes(initial.apiKey),false);
  assert.deepEqual(loadSettings(file,storage),initial);
  saveSettings(file,{model:"test",apiKeyEnc:"unexpected"},storage);
  assert.deepEqual(loadSettings(file,storage),{model:"test"});
});

test("an unavailable or failing keychain never falls back to plaintext", t => {
  const dir = mkdtempSync(join(tmpdir(),"ctv-no-keychain-"));
  t.after(() => rmSync(dir,{recursive:true,force:true}));
  const file = join(dir,"settings.json");
  for (const backend of [
    {...storage,isEncryptionAvailable:()=>false},
    {...storage,encryptString:()=>{throw Error("locked");}},
    ...(process.platform === "linux" ? [{...storage,getSelectedStorageBackend:()=>"basic_text"}] : []),
  ]) {
    const incoming = {model:"test",apiKey:"sentinel"};
    assert.equal(saveSettings(file,incoming,backend),false);
    assert.deepEqual(JSON.parse(readFileSync(file,"utf8")),{model:"test"});
    writeFileSync(file,JSON.stringify(incoming));
    assert.deepEqual(loadSettings(file,backend),{model:"test"});
    assert.deepEqual(JSON.parse(readFileSync(file,"utf8")),{model:"test"});
  }
});

test("launched projects do not inherit provider credentials", () => {
  const env = {LLM_API_KEY:"a",openai_api_key:"b",GEMINI_APIKEY:"c",GROQ_API_KEY:"d",
    OPENROUTER_API_KEY:"e",GEMINI_API_KEY:"f",CTV_DESKTOP:"1",PORT:"3000"};
  assert.deepEqual(targetEnvironment(env),{PORT:"3000"});
  assert.equal(env.LLM_API_KEY,"a");
});
