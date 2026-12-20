import {execFileSync} from "node:child_process";

/** Run a binary directly (no shell) synchronously and silently. */
export function execFileSilentSync(file: string, args: string[], opts: any = {}): any {
  return execFileSync(file, args, { windowsHide: true, ...opts });
}
