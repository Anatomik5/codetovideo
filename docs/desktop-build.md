# Desktop packages

Build on the target operating system and CPU architecture using Node.js 22.22.2 or newer in the 22.x series and npm. The build copies the current Node executable and installs platform-specific binaries. Use a standard Node distribution. Cross-compilation is unsupported.

```sh
npm ci
npm run check
npm run dist
```

Look in `dist/desktop/` for the Windows NSIS installer, macOS DMG or Linux AppImage. Use `npm run dist -- --dir` to build only the unpacked application. Builds need network access for dependencies and packaging tools. They do not publish anything. Review [third-party notices](../THIRD_PARTY.md) before distribution.

The Electron shell lives in ASAR. Its sibling `resources/pipeline` contains a clean production install, Node, Chrome Headless Shell, Playwright's recorder and the scripts needed for generation and subtitle export. Only selected source files are copied. Project settings, API keys, recordings and models stay outside the package.

## Windows alpha archive

For 0.3.0-alpha.1 run `npm run dist -- --dir` on Windows x64. Zip the contents of `dist/desktop/win-unpacked` with `CodeToVideo.exe` and `resources` at the archive root. Generate a SHA-256 checksum, extract the ZIP into a fresh directory and use [the desktop benchmark](../tests/beta/README.md) on the extracted executable. Keep test recordings and profiles outside the ZIP. See the [Windows instructions](../tests/beta/windows-release.md).

## Local end-to-end check

Install Ollama and pull `qwen3.5:4b`. Keep port 3000 free for the example. From the repository root on Windows run

```sh
node scripts/smoke-desktop.cjs dist/desktop/win-unpacked/CodeToVideo.exe
```

On other platforms pass the path to the unpacked Electron executable. The check opens the packaged UI with a fresh profile in `build/`, runs the CSV wizard at 480p through the desktop API, checks the session video and exports both subtitle formats. It leaves the profile for inspection.

For release testing, install the package on a clean machine, run against a URL, restart and verify that the last session can be edited. Check that the installer can be removed without deleting saved sessions.

## Voice controls

Run `node scripts/smoke-voices.cjs` to test the source app. Pass the unpacked executable as the first argument to test a package. This uses a dedicated `build/voice-runtime` profile, installs both language packs if missing, previews all four voices and tests narration on a short scene from the bundled demo. It verifies settings, adjusted timings, SRT and WebVTT export, then switches back to the silent original. No model server is required.

The manual **Desktop packages and local voices** workflow builds native Windows, macOS and Linux packages, runs this check on unpacked binaries and uploads build artifacts without publishing a release. Linux CI uses a virtual display. On headless Linux install the Electron GUI dependencies and use `xvfb-run -a`. The AppImage also needs a working FUSE installation or extraction before launch.

Windows x64 and Linux x64 (Ubuntu under WSL) have passed the voice check. Native macOS, arm64 Linux and clean-machine installation still need testing.
