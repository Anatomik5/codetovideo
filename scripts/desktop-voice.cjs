const fs = require("node:fs");
const path = require("node:path");
const {createHash} = require("node:crypto");
const {runtime} = require("./voices.cjs");
const {execFileSilentSync} = require("./exec-silent.ts");

const [base, speaker, session] = process.argv.slice(2);
const voice = runtime(base, speaker);
if (!voice) throw new Error("Install this voice pack first.");
const {model, python, ffmpeg, pack, lang, root} = voice;
if (createHash("sha256").update(fs.readFileSync(model)).digest("hex") !== pack.hash)
  throw new Error("Voice model checksum failed. Reinstall this voice pack.");

delete process.env.PYTHONPATH;
delete process.env.PYTHONHOME;
process.env.PYTHONUTF8 = "1";
if (!session) {
  const file = path.join(root, speaker + ".wav");
  if (!fs.existsSync(file)) {
    const text = lang === "ru" ? "Загрузим таблицу и посмотрим, что показала проверка." :
      "Let's upload the spreadsheet and take a look at the results.";
    const temp = file + "." + process.pid + ".wav";
    execFileSilentSync(python, [path.join(__dirname, "silero.py"), model, speaker],
      {input: JSON.stringify([{file:temp, text}]), timeout:120000});
    fs.renameSync(temp, file);
  }
} else {
  process.env.CTV_VOICE_FFMPEG = ffmpeg;
  require("./narrate.ts").narrate([session, "--model", model, "--silero", speaker, "--python", python])
    .catch(error => { console.error(error.message); process.exitCode = 1; });
}
