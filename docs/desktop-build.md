# Desktop packages

Build on the target operating system and CPU architecture using Node.js 22 and npm. The build copies the current Node executable and installs platform-specific binaries. Use a standard Node distribution. Cross-compilation is unsupported.

```sh
npm ci
npm run check
npm run dist
```

Look in `dist/desktop/` for the Windows NSIS installer, macOS DMG or Linux AppImage. Use `npm run dist -- --dir` to build only the unpacked application. Builds need network access for dependencies and packaging tools. They do not publish anything. Review [third-party notices](../THIRD_PARTY.md) before distribution.

The Electron shell lives in ASAR. Its sibling `resources/pipeline` contains a clean production install, Node, Chrome Headless Shell, Playwright's recorder and the scripts needed for generation and subtitle export. Only selected source files are copied. Project settings, API keys, recordings and models stay outside the package.

## Local end-to-end check

Install Ollama and pull `qwen3.5:4b`. Keep port 3000 free for the example. From the repository root on Windows run

```sh
node scripts/smoke-desktop.cjs dist/desktop/win-unpacked/CodeToVideo.exe
```

On other platforms pass the path to the unpacked Electron executable. The check opens the packaged UI with a fresh profile in `build/`, runs the CSV wizard at 480p through the desktop API, checks the session video and exports both subtitle formats. It leaves the profile for inspection.

For release testing, install the package on a clean machine, run against a URL, restart and verify that the last session can be edited. Check that the installer can be removed without deleting saved sessions.
