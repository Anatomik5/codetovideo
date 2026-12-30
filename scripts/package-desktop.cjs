const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { build, Platform } = require("electron-builder");
const pkg = require("../package.json");

const root = path.resolve(__dirname, "..");
const shell = path.join(root, "build", "desktop");
const browsers = path.join(root, "build", "browsers");
const mac = process.platform === "darwin";
const win = process.platform === "win32";
const npmCli = process.env.npm_execpath;
if (!npmCli || !fs.existsSync(npmCli) || path.basename(npmCli) !== "npm-cli.js") {
  throw new Error("Run the desktop build with npm run dist.");
}

function run(script, args, cwd, env = process.env) {
  execFileSync(process.execPath, [script, ...args], { cwd, env, stdio: "inherit", windowsHide: true });
}

function desktopNode() {
  if (!process.config.variables.node_shared) return process.execPath;
  // Linux distribution packages can link against libnode.so from the build host.
  const prefix = path.join(root, "build", "standalone");
  const pkgName = "node-" + process.platform + "-" + process.arch;
  run(npmCli, [
    "install", "--prefix", prefix, "--no-save", "--ignore-scripts", "--no-audit", "--no-fund",
    pkgName + "@" + process.versions.node,
  ], root);
  return path.join(prefix, "node_modules", pkgName, "bin", "node");
}

async function packageDesktop() {
  // Only the Electron UI goes into ASAR. Keep the pipeline on disk for Node,
  // Webpack and native executables, with a clean production dependency tree.
  fs.mkdirSync(shell, { recursive: true });
  const { name, version, main, description, author, license, homepage } = pkg;
  const node = desktopNode();
  fs.writeFileSync(path.join(shell, "package.json"),
    JSON.stringify({ name, version, main, description, author, license, homepage }));
  const shellFiles = ["app/main.js", "app/preload.js", "app/index.html", "app/settings.cjs", "app/preflight.cjs", "app/stages.js"];
  for (const file of shellFiles) {
    fs.cpSync(path.join(root, file), path.join(shell, file));
  }
  run(path.join(root, "node_modules/playwright/cli.js"), ["install", "chromium", "--only-shell"], root,
    { ...process.env, PLAYWRIGHT_BROWSERS_PATH: browsers });

  await build({
    projectDir: shell,
    targets: Platform.current().createTarget(process.argv.includes("--dir") ? "dir" : win ? "nsis" : mac ? "dmg" : "AppImage"),
    publish: "never",
    config: {
      appId: "io.github.anatomik5.codetovideo",
      productName: "CodeToVideo",
      directories: { output: path.join(root, "dist", "desktop") },
      artifactName: "CodeToVideo-${version}-${os}-${arch}.${ext}",
      files: [...shellFiles, "!node_modules/**/*"],
      electronVersion: require("electron/package.json").version,
      // Some Electron versions download their runtime only on first launch.
      // Let the builder fetch the matching release on a fresh checkout.
      ...(fs.existsSync(path.join(root, "node_modules/electron/dist")) ?
        {electronDist: path.join(root, "node_modules/electron/dist")} : {}),
      npmRebuild: false,
      compression: "normal",
      win: { signAndEditExecutable: false },
      mac: { identity: process.arch === "arm64" ? "-" : null, category: "public.app-category.video" },
      linux: { category: "AudioVideo" },
      async afterPack({ appOutDir }) {
        const dest = path.join(appOutDir, mac ? "CodeToVideo.app/Contents/Resources" : "resources", "pipeline");
        for (const file of ["package.json", "package-lock.json", "tsconfig.json", "remotion.config.ts",
          "scripts/demo-pipeline.ts", "scripts/exec-silent.ts", "scripts/export-srt.ts", "scripts/save-subtitle.ts",
          "scripts/media-tools.ts", "scripts/voices.cjs", "scripts/setup-voice.cjs", "scripts/desktop-voice.cjs",
          "scripts/narrate.ts", "scripts/silero.py", "app/session-store.cjs",
          "src/index.ts", "src/video-size.ts", "src/Root.tsx", "src/DynamicDemoScene.tsx", "src/PromoScene.tsx", "LICENSE", "THIRD_PARTY.md"]) {
          fs.cpSync(path.join(root, file), path.join(dest, file));
        }
        run(npmCli,
          ["ci", "--omit=dev", "--ignore-scripts", "--no-audit", "--no-fund", "--prefer-offline"], dest);
        // Exclude optional test-authoring instructions from the staged desktop copy.
        for (const folder of ["playwright/lib/agents", "playwright-core/lib/tools/skills"]) {
          const dir = path.join(dest, "node_modules", folder);
          if (!fs.existsSync(dir)) continue;
          for (const file of fs.readdirSync(dir, {recursive:true})) {
            if (/\.(md|yml)$/i.test(file)) fs.unlinkSync(path.join(dir,file));
          }
        }
        fs.copyFileSync(node, path.join(dest, win ? "node.exe" : "node"));
        if (!win) fs.chmodSync(path.join(dest, "node"), 0o755);
        const browserDir = path.join(dest, "browsers");
        fs.cpSync(browsers, browserDir, { recursive: true, filter: p =>
          p === browsers || /^(chromium_headless_shell|ffmpeg|winldd)-\d+$/.test(path.relative(browsers, p).split(path.sep)[0]) });
        const chrome = fs.readdirSync(browserDir, { recursive: true })
          .find(p => /^(chrome-headless-shell|headless_shell)(\.exe)?$/i.test(path.basename(p)) &&
            fs.statSync(path.join(browserDir, p)).isFile());
        if (!chrome) throw new Error("Missing Chrome Headless Shell");
        fs.writeFileSync(path.join(dest, "chrome-path.txt"), path.join("browsers", chrome));
      },
    },
  });
}

packageDesktop().catch(error => { console.error(error); process.exitCode = 1; });
