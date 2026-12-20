import fs from "node:fs";
import path from "node:path";
import {createHash} from "node:crypto";
import {parseArgs} from "node:util";
import {execFileSilentSync} from "./exec-silent";
import {writeSubtitles} from "./export-srt";
import {findBinary} from "./media-tools";

type Scene = {title: string; caption: string; startSec: number; endSec: number};
type Timeline = {introSec: number; scenes: Scene[]};
const fps = 30;

export function planNarration(source: Timeline, durations: number[]) {
  if (!source.scenes.length || source.scenes.length !== durations.length ||
      !Number.isFinite(source.introSec) || source.introSec < 0) throw new Error("Invalid narration timeline");
  let offset = 0;
  let previous = 0;
  const scenes = source.scenes.map(({title, caption, startSec, endSec}, i) => {
    const start = Math.round(startSec * fps);
    const end = Math.round(endSec * fps);
    const speech = durations[i];
    if (![start, end, speech].every(Number.isFinite) || start < previous || end <= start || speech < 0)
      throw new Error(`Invalid timing at scene ${i+1}`);
    previous = end;
    const hold = Math.max(0, Math.ceil(speech * fps) - (end - start));
    const from = start + offset;
    offset += hold;
    return {title, caption, startSec: from / fps, endSec: (end + offset) / fps,
      cut: Math.round(source.introSec * fps) + end, hold, speech};
  });
  return {introSec: source.introSec, scenes};
}

// Split only at extended boundaries. Preserve the intro, intervening gaps and outro.
export function videoFilters(timeline: ReturnType<typeof planNarration>) {
  const cuts = timeline.scenes.filter(s => s.hold > 0);
  if (!cuts.length) return [];
  const count = cuts.length + 1;
  const labels = (prefix: string) => Array.from({length: count}, (_, i) => `[${prefix}${i}]`).join("");
  const filters = [`[0:v]split=${count}${labels("in")}`];
  for (let i = 0; i < count; i++) {
    const start = i ? cuts[i-1].cut : 0;
    const trim = i < cuts.length ? `:end_frame=${cuts[i].cut}` : "";
    const pad = i < cuts.length ? `,tpad=stop_mode=clone:stop=${cuts[i].hold}` : "";
    filters.push(`[in${i}]trim=start_frame=${start}${trim},setpts=PTS-STARTPTS${pad}[part${i}]`);
  }
  // Trimmed branches can carry overlapping timestamps into concat. Keep every held frame.
  filters.push(`${labels("part")}concat=n=${count}:v=1:a=0,setpts=N/(${fps}*TB)[v]`);
  return filters;
}

function run(binary: string, args: string[], input?: string) {
  const file = binary === "ffmpeg" ? process.env.CTV_VOICE_FFMPEG || binary :
    binary === "ffprobe" ? findBinary("ffprobe") || binary : binary;
  return String(execFileSilentSync(file, args, {input, env: {...process.env, PYTHONUTF8:"1"}, encoding: "utf8",
    timeout: binary === "ffmpeg" ? 1500000 : input ? 600000 : 120000}));
}

function duration(file: string) {
  const seconds = Number(run("ffprobe", ["-v","error","-show_entries","format=duration","-of","csv=p=0",file]));
  if (!(seconds > 0 && Number.isFinite(seconds))) throw new Error("Invalid media duration: " + file);
  return seconds;
}

export function narrate(argsIn = process.argv.slice(2)) {
  const {values, positionals} = parseArgs({args:argsIn, allowPositionals:true, options:{
    script:{type:"string"}, model:{type:"string"}, piper:{type:"string"},
    silero:{type:"string"}, python:{type:"string"}
  }});
  if (!values.model || positionals.length !== 1 || (values.silero && values.piper))
    throw new Error("Usage: npm run narrate -- <session-dir> --model <file> [--piper <executable> | --silero <speaker> --python <executable>] [--script lines.json]");
  const dir = path.resolve(positionals[0]);
  const model = path.resolve(values.model);
  const engine = values.silero ? values.python || "python" : values.piper || "piper";
  const adapter = path.join(__dirname, "silero.py");
  const source: Timeline = JSON.parse(fs.readFileSync(path.join(dir, "manifest.json"), "utf8"));
  if (values.script) {
    const lines = JSON.parse(fs.readFileSync(values.script, "utf8"));
    if (!Array.isArray(lines) || lines.length !== source.scenes.length ||
        lines.some(line => typeof line !== "string" || !line.trim()))
      throw new Error("Provide one nonempty string per scene in a JSON array.");
    source.scenes = source.scenes.map((scene,i) => ({...scene, caption: lines[i].trim()}));
  }
  const video = path.join(dir, "final.mp4");
  const total = duration(video);
  if (!source.scenes?.length) throw new Error("No scenes to narrate.");
  if (source.introSec + source.scenes.at(-1)!.endSec > total + 1/fps)
    throw new Error("Render this session before narrating it.");
  const output = path.join(dir, "narrated");
  const cache = path.join(output, "clips");
  fs.mkdirSync(cache, {recursive:true});
  const voice = createHash("sha256").update(engine).update(run(engine, ["--version"])).update(fs.readFileSync(model))
    .update(values.silero || "piper").update(fs.readFileSync(values.silero ? adapter : model + ".json")).digest("hex");
  const pending = new Map<string, {text: string; file: string}>();
  const audio = source.scenes.map((scene, i) => {
    const raw = scene.caption?.trim() || scene.title?.trim() || "";
    const text = values.silero
      ? raw.split(values.script ? /\r?\n/ : /(?<=[.!?])\s+/).map(line => line.trim()).filter(Boolean).join("\n")
      : raw.replace(/\s+/g," ");
    if (!text) return null;
    const key = createHash("sha256").update(voice).update(text).digest("hex");
    const file = path.join(cache, key + ".wav");
    if (!fs.existsSync(file)) {
      pending.set(file, {text, file: file + "." + process.pid + ".wav"});
    } else console.log("Reused speech for scene", i+1);
    return file;
  });
  const jobs = [...pending.values()];
  console.log("Synthesizing " + jobs.length + " new lines...");
  try {
    if (jobs.length && values.silero) {
      run(engine, [adapter, model, values.silero], JSON.stringify(jobs));
    } else {
      for (const job of jobs) run(engine, ["--model",model,"-f",job.file], job.text + "\n");
    }
    for (const [file, job] of pending) {
      duration(job.file);
      fs.renameSync(job.file, file);
    }
  } finally {
    for (const job of jobs) fs.rmSync(job.file, {force:true});
  }
  const timeline = planNarration(source, audio.map(file => file ? duration(file) : 0));
  const args = ["-nostdin","-v","error","-y","-i",video];
  const filters = videoFilters(timeline);
  const videoArgs = filters.length ? ["-map","[v]","-c:v","libx264","-crf","17","-r","30"] : ["-map","0:v","-c:v","copy"];
  const tracks: string[] = [];
  audio.forEach((file,i) => {
    if (!file) return;
    args.push("-i",file);
    const delay = Math.round(1000 * (source.introSec + timeline.scenes[i].startSec));
    tracks.push(`[a${i}]`);
    filters.push(`[${tracks.length}:a]adelay=${delay}:all=1[a${i}]`);
  });
  if (!tracks.length) throw new Error("No captions or titles to narrate.");
  const length = total + timeline.scenes.reduce((n,s) => n+s.hold,0)/fps;
  filters.push(`${tracks.join("")}amix=inputs=${tracks.length}:normalize=0,volume=0.85,apad,atrim=duration=${length}[audio]`);
  const target = path.join(output,"final.mp4");
  console.log("Mixing voice and video...");
  const tmp = path.join(output,process.pid + ".mp4");
  try {
    run("ffmpeg", [...args,"-filter_complex",filters.join(";"),...videoArgs,"-map","[audio]","-c:a","aac","-b:a","128k","-movflags","+faststart",tmp]);
    const videoDuration = Number(run("ffprobe", ["-v","error","-select_streams","v:0","-show_entries","stream=duration","-of","csv=p=0",tmp]).split(",")[0]);
    if (!Number.isFinite(videoDuration) || Math.abs(videoDuration-length) > 0.1 || Math.abs(duration(tmp)-length) > 0.1)
      throw new Error(`Unexpected narrated duration (video ${videoDuration}s, expected ${length}s).`);
    fs.renameSync(tmp,target);
  } finally { fs.rmSync(tmp,{force:true}); }
  writeSubtitles(output,timeline);
  fs.writeFileSync(path.join(output,"timing.json"), JSON.stringify(timeline,null,2));
  console.log(target);
}

if (require.main === module) narrate();
