const fs = require("node:fs");
const path = require("node:path");

function secure(storage) {
  return storage.isEncryptionAvailable() &&
    (process.platform !== "linux" || !["basic_text", "unknown"].includes(storage.getSelectedStorageBackend()));
}

function saveSettings(file, incoming, storage) {
  const {apiKey, apiKeyEnc: ignored, ...settings} = incoming;
  if (apiKey) {
    try {
      if (secure(storage)) settings.apiKeyEnc = storage.encryptString(String(apiKey)).toString("base64");
    } catch { /* Keep the key in the current window only. */ }
  }
  fs.mkdirSync(path.dirname(file), {recursive:true});
  fs.writeFileSync(file, JSON.stringify(settings, null, 2), {encoding:"utf8", mode:0o600});
  return !apiKey || Boolean(settings.apiKeyEnc);
}

function loadSettings(file, storage) {
  const settings = JSON.parse(fs.readFileSync(file, "utf8"));
  if (Object.hasOwn(settings, "apiKey")) {
    // Upgrade previous plaintext settings without returning the old key on failure.
    if (!saveSettings(file, settings, storage)) delete settings.apiKey;
  } else if (settings.apiKeyEnc && secure(storage)) {
    try { settings.apiKey = storage.decryptString(Buffer.from(settings.apiKeyEnc, "base64")); }
    catch { /* The OS keychain may belong to a different account. */ }
  }
  delete settings.apiKeyEnc;
  return settings;
}

module.exports = {loadSettings,saveSettings};
