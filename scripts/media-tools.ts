import fs from "node:fs";
import path from "node:path";
import {execFileSilentSync} from "./exec-silent";

export function findBinary(name: "ffmpeg" | "ffprobe"): string | null {
  const ext = process.platform === "win32" ? ".exe" : "";
  const variants = process.platform === "linux" ? ["-gnu", "-musl"] :
    process.platform === "win32" ? ["-msvc"] : [""];
  for (const suffix of variants) {
    const pkg = "compositor-" + process.platform + "-" + process.arch + suffix;
    const binary = path.resolve(__dirname, "../node_modules/@remotion", pkg, name + ext);
    if (fs.existsSync(binary)) return binary;
  }
  try {
    const out = execFileSilentSync(process.platform === "win32" ? "where" : "which", [name], { encoding: "utf8", timeout: 4000 }) as string;
    return out.split(/\r?\n/)[0]?.trim() || null;
  } catch {
    return null;
  }
}
