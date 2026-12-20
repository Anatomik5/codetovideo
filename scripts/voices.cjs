const fs = require("node:fs");
const path = require("node:path");
const packs = {
  en: {model: "v3_en", hash: "02b71034d9f13bc4001195017bac9db1c6bb6115e03fea52983e8abcff13b665", language: "English", speakers: ["en_10","en_30"]},
  ru: {model: "v5_ru", hash: "7ba04d42340fe0398042eed2e0d12d62e23096d626b1b9feff4dcb1309197ab4", language: "Russian", speakers: ["xenia","eugene"]},
};

function voicePaths(base, speaker, platform = process.platform) {
  const lang = Object.keys(packs).find(key => packs[key].speakers.includes(speaker));
  if (!lang) throw new Error("Unknown voice");
  const pack = packs[lang];
  const root = path.join(base, "voices-v1");
  const python = path.join(root, "env", platform === "win32" ? "Scripts/python.exe" : "bin/python");
  const model = path.join(root, pack.model + ".pt");
  const marker = path.join(root, "runtime.json");
  return {root, python, model, marker, lang, pack};
}

function runtime(base, speaker) {
  const paths = voicePaths(base, speaker);
  try {
    const {ffmpeg} = JSON.parse(fs.readFileSync(paths.marker, "utf8"));
    if ([paths.python, paths.model, ffmpeg].every(p => p && fs.existsSync(p))) return {...paths, ffmpeg};
  } catch { /* Installation has not finished yet. */ }
  return null;
}
module.exports = {packs, voicePaths, runtime};
