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

function run(script, args, cwd, env = process.env) {
  execFileSync(process.execPath, [script, ...args], { cwd, env, stdio: "inherit", windowsHide: true });
}

async function packageDesktop() {
  // Only the Electron UI goes into ASAR. Keep the pipeline on disk for Node,
  // Webpack and native executables, with a clean production dependency tree.
  fs.mkdirSync(shell, { recursive: true });
  const { name, version, main, description, author, license, homepage } = pkg;
  fs.writeFileSync(path.join(shell, "package.json"),
    JSON.stringify({ name, version, main, description, author, license, homepage }));
  for (const file of ["app/main.js", "app/preload.js", "app/index.html"]) {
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
      files: ["app/main.js", "app/preload.js", "app/index.html", "!node_modules/**/*"],
      electronVersion: require("electron/package.json").version,
      electronDist: path.join(root, "node_modules/electron/dist"),
      npmRebuild: false,
      compression: "normal",
      win: { signAndEditExecutable: false },
      mac: { identity: null, category: "public.app-category.video" },
      linux: { category: "AudioVideo" },
      async afterPack({ appOutDir }) {
        const dest = path.join(appOutDir, mac ? "CodeToVideo.app/Contents/Resources" : "resources", "pipeline");
        for (const file of ["package.json", "package-lock.json", "tsconfig.json", "remotion.config.ts",
          "scripts/demo-pipeline.ts", "scripts/export-srt.ts", "scripts/save-subtitle.ts",
          "src/index.ts", "src/Root.tsx", "src/DynamicDemoScene.tsx", "src/PromoScene.tsx", "LICENSE", "THIRD_PARTY.md"]) {
          fs.cpSync(path.join(root, file), path.join(dest, file));
        }
        run(path.join(root, "node_modules/npm/bin/npm-cli.js"),
          ["ci", "--omit=dev", "--ignore-scripts", "--no-audit", "--no-fund", "--prefer-offline"], dest);
        fs.copyFileSync(process.execPath, path.join(dest, win ? "node.exe" : "node"));
        const browserDir = path.join(dest, "browsers");
        fs.cpSync(browsers, browserDir, { recursive: true, filter: p =>
          p === browsers || /^(chromium_headless_shell|ffmpeg|winldd)-\d+$/.test(path.relative(browsers, p).split(path.sep)[0]) });
        const chrome = fs.readdirSync(browserDir, { recursive: true })
          .find(p => /^(chrome-headless-shell|headless_shell)(\.exe)?$/.test(path.basename(p)));
        if (!chrome) throw new Error("Missing Chrome Headless Shell");
        fs.writeFileSync(path.join(dest, "chrome-path.txt"), path.join("browsers", chrome));
      },
    },
  });
}

packageDesktop().catch(error => { console.error(error); process.exitCode = 1; });
