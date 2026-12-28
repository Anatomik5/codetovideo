# Recording benchmark

This manual release check covers [#43](https://github.com/Anatomik5/codetovideo/issues/43).
The ten requests and expected end states are in [workflows.json](workflows.json).
The first nine use static samples from [MDN learning-area](https://github.com/mdn/learning-area/tree/21973263ba859ff3477919087b488157f9d618a6)
and [MDN dom-examples](https://github.com/mdn/dom-examples/tree/482bdd4e805ba5f683d3817af531b8250d179e3f).
The last one launches the repository's Hello Wizard with its sample CSV.

## Run

Use the development installation with Playwright Chromium, FFmpeg and FFprobe on PATH,
and a local Ollama model. From the project root, download the pinned sample files once.

```sh
node tests/beta/run.cjs --fetch
```

Record all workflows or pass one or more IDs to repeat specific cases.

```sh
node -r ts-node/register/transpile-only tests/beta/run.cjs
node -r ts-node/register/transpile-only tests/beta/run.cjs notes multiply
```

The runner serves each static sample on a temporary loopback port. Browser storage starts
empty. The default model is `qwen3.5:4b`. Set `CTV_BENCH_MODEL` to select a different
installed model and `CTV_BENCH_PORT` to change the Hello Wizard port from 45192.
Use `CTV_BENCH_DIR` to put each series in a separate results directory.
The pinned sample cache stays in `build/beta/fixtures`.
Keep the model and settings fixed for an entire comparison. The default is a silent
16:9 promo, 480p, motif backdrop, English captions and a maximum of seven actions.
The runner supplies a goal and data. CodeToVideo chooses the actions.

To test an extracted Windows ZIP, set `CTV_BENCH_EXE` to the absolute path of
its `CodeToVideo.exe` and use the same runner. It opens a fresh desktop profile
for each workflow and sends the request through the app's normal IPC bridge.
The desktop uses its own action limit. Each result records the executable path,
packaged flag and version. The runner also copies both subtitle formats and
the application log alongside the video. Unset the variable to test source again.

## Score

Each attempt has a fresh directory under `build/beta/`. Inspect `result.json`,
`sheet.jpg` and the last application screen before the end card in `video.mp4`.
Check the requested values, visible result and any unwanted actions. Check captions,
framing and legibility separately. The game feedback may vary because the target is random.

Count a workflow only if its status is `ok`, the video decodes, and the requested
end state is visible. A stopped run always counts as incomplete. A zero exit code
only confirms the automated checks. Record the OS, revision, model, settings, observed
outcome, quality and stop reason. Keep all ten attempts together, with retries reported
separately. The release threshold is nine complete workflows on the same candidate.

## Packaged recording

Build with `npm run dist`, then run `node scripts/smoke-voices.cjs --packaged`
to prepare the test voice packs. Start Ollama with the benchmark model available.
Use the path to the built executable and one installed speaker, for example:

```sh
node tests/beta/packaged.cjs dist/desktop/win-unpacked/CodeToVideo.exe xenia
node tests/beta/packaged.cjs dist/desktop/linux-unpacked/codetovideo en_10
```

The test launches a fresh Electron profile, links the prepared voice packs and
records the bundled CSV example through the desktop API. On Windows it removes
developer tools from the child PATH. It checks status, playback and nonempty
subtitles, then copies the MP4, SRT and VTT to `build/rc-<speaker>.*`.
Review the video and audio before release. This test does not install an OS
package or exercise the first download of a voice pack.

To verify a fresh voice installation, run `node scripts/smoke-voices.cjs --packaged --fresh`.
This creates an isolated profile and downloads both voice packs and the local
speech runtime. You can replace `--packaged` with the extracted executable path.

Run `node tests/desktop-results.cjs <executable-path>` to exercise desktop
status handling and recovery against a packaged build. The initial partial
recording uses the development pipeline. The packaged app renders it, checks
playback, creates a new recording and retries an interrupted edit.
