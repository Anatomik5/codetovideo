<div align="center">

<img src="docs/social-preview.png" alt="CTV - CodeToVideo: the AI is the director, the program is real" width="720">

# CTV · CodeToVideo

**Turn a real web app into a demo or promo video.** Describe the workflow, and CTV records it in a browser, adds captions and exports an MP4. Choose a local English or Russian voice, or keep the video silent.

**0.3.0-alpha.1 · Windows x64** · [ZIP setup and limitations](tests/beta/windows-release.md) · [Docker CLI](docs/docker.md)

[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
![Status: alpha](https://img.shields.io/badge/status-alpha-orange)
![Node 22.22.2](https://img.shields.io/badge/node-22.22.2-339933)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)

[Quick start](#quick-start) · [Voice-over](#voice-over) · [Desktop packages](#desktop-packages) · [CLI](#cli-reference) · [Limitations](#honest-status) · [Русский](docs/ru/README.md)

<a href="docs/demo.mp4"><img src="docs/demo.gif" alt="Demo made by CTV with a 4B local model (click to play the full video)" width="640"></a>

<sub>▶ Made end to end by CTV with `qwen3.5:4b` running locally and **no manual editing**; the neon backdrop was drawn by the model itself (`--backdrop generate`). Click the animation to play the [full video](docs/demo.mp4).</sub>

</div>

---

## Why this exists

I was tired of three things:

1. **AI hallucinates when it generates video.** Text-to-video models invent buttons, screens and features that do not exist.
2. **I cannot do video editing,** and I do not want to learn timelines and keyframes just to show my own product.
3. **Tools that turn code into a nice demo are paid.** I did not want another subscription.

So CTV flips the roles: **the AI is only the director; the program is real.**

- Your LLM reads the repo and your prompt and writes a *plan*: scenes, titles, captions, pacing, colors.
- Everything you see on screen is a **real recording of your real app**, driven by [Playwright](https://playwright.dev) through ordinary DOM / ARIA semantics. Nothing on screen can be hallucinated, because it is the real thing.
- [FFmpeg](https://ffmpeg.org) and [Remotion](https://remotion.dev) assemble the result: deterministic, local, free.

You bring **any OpenAI-compatible LLM**: a free API key, or a small model on your own machine. I built it on **Ollama + `qwen3.5:4b`** (a weak 4B model, and it was enough) and also ran it with **Gemini 2.5 and 3.5** through their OpenAI-compatible API, which worked too.

## What you get

- **One prompt, one MP4.** Describe the actions to show, the tone and the pace.
- **Optional local narration.** Preview four [Silero voices](#voice-over) across English and Russian. Switch voices without recording again.

- **Two formats.** Record a landscape walkthrough or make a [promo](#formats-backgrounds-quality) in landscape (16:9), portrait (9:16) or square (1:1).
- **480p to 4K**, genuinely sharper at higher settings.
- **Runs entirely on your machine, even in a closed environment.** After initial setup, use a local model with a local app for offline generation: no cloud, no telemetry, no stock/TTS/image APIs. Demo and promo videos of an internal or private app are fine to make offline, even on a small model.
- **Self-healing local Ollama.** If it is installed but not running, CTV starts it and keeps the model warm.
- **Language-free navigation.** No per-site selectors, button texts or word lists in the code. DOM / ARIA / geometry decide *how* to act, your LLM decides what a button *means*.
- **Multi-step uploads.** Several `--upload` files are fed to the app one per step, in order.
- **Pacing from the prompt.** "Scroll slowly" really changes scroll duration, step size and hold time.
- **Non-destructive editing.** Change one scene (title, caption, colors, background, or even re-shoot it) without touching the rest.
- **Desktop app** for setup, generation and edits (Electron, not a localhost web page) **and** a full CLI.

## Quick start

### Run from source

There are no published installers yet. To try CTV now, use Git, Node.js with npm and [Ollama](https://ollama.com). Use **Node.js 22.22.2 or later in 22.x, 24.15.0 or later in 24.x, or 26 and newer**. For a cloud provider, skip the Ollama step and enter your OpenAI-compatible endpoint in the app.

```bash
git clone https://github.com/Anatomik5/codetovideo.git
cd codetovideo
npm ci
ollama pull qwen3.5:4b
npm run app
```

The first install downloads Chromium. For later launches, use `npm run app`, double-click `start-app.vbs` on Windows, or run `./start-app.sh` on macOS and Linux.

### Record your first video

1. Under **Model**, select **Ollama (local, free)** and `qwen3.5:4b`. Leave the API key empty.
2. In **Source**, choose [server.js](examples/hello-wizard/server.js) from the bundled example. Click **Add files** and select [sample.csv](examples/hello-wizard/sample.csv).
3. Choose a format under **Video layout**. For a vertical video, select **Corporate promo → Aspect ratio → 9:16**. Leave **Voice-over** off for a silent video, or [choose a voice](#voice-over).
4. Enter *Show how to upload the spreadsheet, check the results and export the report.* Click **Generate video**.
5. Watch the result in **Output**. Click **Show in folder** to find the MP4 or **Export subtitles** to save SRT or WebVTT.

To record your own app, enter its URL or select its project folder or launch file. Install the target project's dependencies first. Use a demo environment because CTV clicks controls and submits forms.

### Run the same example from the CLI

```sh
npx ts-node scripts/demo-pipeline.ts --file examples/hello-wizard/server.js --upload examples/hello-wizard/sample.csv --model qwen3.5:4b --base-url http://localhost:11434/v1 --prompt "Show the full workflow from upload to export, in English"
```

The CLI saves a silent MP4 by default. See [standalone narration](docs/narration.md#standalone-cli) to add speech to a rendered session, or [headless Docker CLI](docs/docker.md) to run it in a container.

### Your own app

```bash
npx ts-node scripts/demo-pipeline.ts \
  --file "path/to/your/project/or/launch-file" \
  --upload "data/sample.xlsx" \
  --format promo --quality 1080 \
  --model "gemini-2.5-flash" --base-url "https://generativelanguage.googleapis.com/v1beta/openai/" \
  --prompt "Quick, energetic overview: import, review, export. Captions in English."
```

For the cloud example, set `LLM_API_KEY` in your environment before running the command. Already running app? Use `--url http://localhost:3000` instead of `--file`. Keep credentials out of shell history and the repository. The CLI also reads an ignored [local .env file](.env.example).

## Voice-over

Both demo and promo videos support the same four desktop voices. **Off** is the default.

| Language | Female | Male | Model |
| --- | --- | --- | --- |
| English | Female · 10 (`en_10`) | Male · 30 (`en_30`) | Silero V3 |
| Russian | Ксения (`xenia`) | Евгений (`eugene`) | Silero V5 |

**First use.** Pick a voice and click **Install voices**. The first download is about 400–500 MB and includes a private Python runtime, CPU speech tools, FFmpeg and both voices for the selected language. The second language shares the runtime. After installation, click **Preview** to hear a sample. Speech synthesis runs offline.

**New videos.** The selected voice sets the requested caption language. CTV reads each scene's caption and reuses unchanged recordings after edits. If a line runs long, CTV holds the last frame and shifts later scenes and subtitles together.

**Numbers and percentages.** With a voice selected, the app asks the model to write numbers and units in words. Silero can skip digits or symbols. If a number is missing, use **Edit** to spell it out in the caption, or supply a [separate narration script](docs/narration.md#silero) to keep digits on screen.

**Existing videos.** Choose a voice that matches the current captions and click **Apply to last video**. This does not translate captions. To switch back, choose **Off** and click **Use silent original**.

The session keeps the silent `final.mp4` and a separate `narrated/final.mp4`. Each version has its own `final.srt` and `final.vtt`. Save a copy before trying another voice if you want to keep both narrated versions. See the [voice guide](docs/narration.md) or share feedback in [#9](https://github.com/Anatomik5/codetovideo/issues/9).

## Desktop packages

For the Windows alpha ZIP, extract the whole archive and open `CodeToVideo.exe`. To build from source, run `npm ci` followed by `npm run dist -- --dir` on the target operating system. Look in `dist/desktop/`. The app bundles Node.js, Chromium, FFmpeg and the renderer. The language model and voice packs are separate.

The packaged app can record a running URL or launch a plain Node.js script without a system npm installation. Projects that start with `npm` or `npx` use the tools on your system PATH. Install Node.js with npm and restart the app, or launch the project yourself and paste its URL.

| Platform | Package | Verification |
| --- | --- | --- |
| Windows x64 | [Unsigned ZIP](tests/beta/windows-release.md) | Current alpha target. Extract the entire archive before launching CodeToVideo.exe. |
| Linux x64 | AppImage | Tested the extracted AppImage on Ubuntu 26.04 under WSL2, including recording and English narration. Native Linux desktop verification pending. |
| macOS | DMG | Build configured. Native verification pending. |

These builds are unsigned. The [manual GitHub Actions workflow](.github/workflows/desktop.yml) builds and tests packages on native runners. See [desktop build instructions](docs/desktop-build.md).

Source runs keep sessions in `out/sessions/` under the repository. Installed apps use `out/sessions/` under Electron's user data folder, for example `%APPDATA%\CodeToVideo\out\sessions` on Windows.

### Checking a recording

This alpha targets Windows x64. The Linux and macOS rows describe separate build targets. The [earlier Windows benchmark](tests/beta/verification.md) used a development build and separate profiles for ten workflows.

**Partial video** means the capture stopped early. Play the available footage and read the stop reason before sharing it. Choose the recovery action to review the prompt, files or step limit, then record again. A playable MP4 and a zero CLI exit code alone do not confirm that the task finished. Check the final status and verify the last screen against your request.

If another program is using a requested port, paste its URL to record the running app or choose another port. CodeToVideo leaves existing listeners running. When you edit a saved session, the app stages changes before replacing the previous export. After an interruption, reopen the app and check the recovered session before retrying.

See the [recording benchmark](tests/beta/README.md) for the test data and scoring rules, and the [beta verification notes](tests/beta/verification.md) for observed results and limitations.

## Formats, backgrounds, quality

| Option | Values | What it does |
| --- | --- | --- |
| `--format` | `demo` (default) | Walkthrough: browser window on an **animated backdrop** (strokes flicker, light sweeps travel through the artwork), badge + subtitle per scene. |
| | `promo` | Corporate-ad look: clean gradient, floating tilted window, camera pushes toward the real action, a **zoomed call-out cropped from the recording**, word-by-word captions, logo end card. |
| `--backdrop` (demo) | `auto` (default for cloud models) | Model draws an SVG; if it is too sparse, a neutral motif fills the edges. |
| | `generate` | Keeps the model drawing and adds a neutral motif if the visible side margins are sparse. |
| | `motif` (default for local models) | The model only *picks* a motif family (circuit, lattice, waves, skyline, constellation); the built-in generator draws it. Fast, ideal for small models. |
| `--aspect` (promo) | `16:9` (default), `9:16`, `1:1` | Landscape, portrait or square. Demo always uses 16:9. |
| `--quality` | `480` … `2160` | Short edge in pixels (default 720). Higher values increase capture detail and render time. |

In the desktop app, choose **Video layout → Corporate promo → Aspect ratio** on Create or Edit. At 1080p the three layouts produce 1920×1080, 1080×1920 and 1080×1080. Portrait places the zoomed detail below the browser window. Square places it across from the action.

To export the latest session in portrait without recording again, use a separate output path for the new version. The session's own `final.mp4` is replaced.

```bash
npx ts-node scripts/demo-pipeline.ts --re-render-only --format promo --aspect 9:16 --quality 1080 --out out/portrait.mp4
```

[Voice-over](#voice-over) is optional in either format.

## Editing a scene

Every run is saved as a *session* (`out/sessions/<id>/`: `manifest.json`, `clips/scene_NN.mp4`, `props.json`, `final.mp4`).

```bash
# change a title (re-renders only the affected frames)
npx ts-node scripts/demo-pipeline.ts --edit-scene 2 --edit-prompt "Change this scene's title to Cost Breakdown"

# re-shoot only scene 3
npx ts-node scripts/demo-pipeline.ts --edit-scene 3 --edit-prompt "Re-shoot this step and scroll down to the table"
```

Your LLM decides which mode the instruction needs:

- **Text / style (mode A):** titles, captions, colors, background. Clips are untouched; when only that scene's text changed, only the key-frame-aligned range is rendered and the rest is stitched back with `ffmpeg -c copy`.
- **Re-shoot (mode B):** Playwright restarts the app, silently replays the earlier steps, records **only** that scene, and the other clips stay as they were.

## How it works

[![Architecture](docs/architecture.png)](docs/architecture.png)

<sub>Editable source: [`docs/architecture.drawio`](docs/architecture.drawio) · regenerate with `node scripts/build-diagram.cjs`.</sub>

1. **Repo study:** file tree (no caches, venvs, binaries), README, manifests, launch scripts.
2. **AI director:** one structured plan: title, intro/outro, scenes (`title`, `caption`, `targetGoal`), pacing, palette, background brief and motif, in the language you asked for. A health-checked client makes small local models reliable (JSON repair, compact retries, `keep_alive`, one context size so Ollama never reloads the model).
3. **Process executor:** frees ports, starts your app directly (no shell), finds its URL, always tears the process tree down.
4. **Scene-aware browser agent:** decides each step from the live DOM, moves a visible cursor, uploads files, fills required fields, clicks forward, scrolls at most a couple of times per screen so it never loops; stops with a clear `stopReason` if it cannot continue. Button *meaning* comes from your LLM, cached per label.
5. **Scene editor:** the session store described above.
6. **Composition.** Remotion renders the recorded clips with the chosen layout and resolution.
7. **Optional voice-over.** Silero reads the captions locally. FFmpeg combines the speech with the video and CTV exports subtitles with the adjusted timing.

## CLI reference

| Flag | Meaning |
| --- | --- |
| `--file` / `--repo` | Project folder or launch file. CTV studies the repo, starts the app, finds its URL. |
| `--url` | URL of an already running web app (skips launching). |
| `--launch "<cmd>"` | Command that starts the app. Overrides the model's proposal (see [Security](#security-and-privacy)). |
| `--port` | Preferred port of the launched app. |
| `--prompt` | Free-form instructions in any language: scenario, caption language, style, colors, pacing. |
| `--upload` | File to upload in the app. Repeat for several; used in order. |
| `--model` `--base-url` `--api-key` | Your LLM (`LLM_MODEL`, `LLM_BASE_URL`, `LLM_API_KEY` also work). Ollama needs no key. |
| `--theme` | `auto` · `dark` · `light` |
| `--format` `--aspect` `--backdrop` `--quality` | See [above](#formats-backgrounds-quality). |
| `--out` | Output `.mp4` (default `out/demo.mp4`). |
| `--project-dir` / `--session` | Saved session to edit (default: newest in `out/sessions/`). |
| `--edit-scene <n\|id>` `--edit-prompt "…"` | Scene (1-based or id like `beat_3`) and what to change. |
| `--re-render-only` | Rebuild the final video from saved clips and manifest; no browser. |
| `--max-steps <n>` `--no-render` | Developer aids for quick smoke tests. |

### Export scene subtitles

Every render writes `final.srt` and `final.vtt` beside the session video. Long captions wrap to about 42 characters per line and at most two lines per cue. Each cue gets a share of the scene duration based on its text length, after the intro. An empty caption uses the scene title. In the desktop app, choose SRT or WebVTT and press **Export subtitles**. To generate both files for a saved session, run `npm run subtitles -- out/sessions/<id>/manifest.json`.

## Which model?

First community-style comparison on one laptop (RTX 3060 6 GB), one app, one run each ([full report](docs/benchmarks/2026-11-gemma4-vs-qwen.md)):

| | qwen3.5:4b | gemma4:e2b | gemma4:e4b |
| --- | --- | --- | --- |
| Speed (plan · total) | 25 s · 225 s | **14 s · 121 s** | 25 s · 167 s |
| Plan / captions | **concise, accurate** | marketing tone, too long | **balanced, accurate** |
| Navigation | 12/12 steps | 12/12 steps | 12/12 steps |
| Draws its own background | no (falls back to a motif) | yes, but in the center | **yes, along the edges** |

Short version: `qwen3.5:4b` or `gemma4:e2b` with `--backdrop motif` for speed and clean captions; `gemma4:e4b` if you want the model to draw the background. Try your own model with `node scripts/bench-models.cjs --models a,b,c` and share the result in [#11](https://github.com/Anatomik5/codetovideo/issues/11).

## Honest status

**CTV is alpha.** It works end to end, but on a very small test surface. Please read this before you invest time:

- **Test coverage.** Windows tests include the bundled example, nine MDN workflows and a Next.js + FastAPI app. A successful recording can still contain inaccurate captions. Tested providers include Ollama with Qwen and Gemma, and Gemini 2.5 and 3.5 through an OpenAI-compatible endpoint. See [platform checks](#desktop-packages) and [model comparisons](#which-model).

- **Navigation is heuristic.** Logins, multi-tab flows, drag-and-drop, canvas apps, iframes and shadow DOM will probably defeat it. It stops with a `stopReason` instead of looping, but "stops" is not "works".
- **Small models give small results.** A 4B model writes serviceable but generic captions, sometimes splits scenes oddly, and its background drawings are often sparse (hence the motif fallback). Bigger models should do better; I have not verified how much.
- **Web UIs only.** No native desktop apps.
- **Re-shooting one scene** can show a small cursor/scroll jump at the cut.
- **Slow on CPU.** A ~75 s video at 720p takes a few minutes to render; 1080p and above take much longer.
- **Remotion's license is not plain MIT.** Companies above a small size need a paid license. See [THIRD_PARTY.md](THIRD_PARTY.md). "Free" here means *no per-use fees*, not "no license terms anywhere".
- **Quality bar of the output** is "decent first cut", not a replacement for a human editor.
- **Tests:** Run `npm run check` for type checking and unit tests. The [desktop checks](docs/desktop-build.md) exercise packaged video generation and voice controls. A manual GitHub Actions workflow builds native packages.
- **Narration** reads scene captions. It does not translate existing videos or add background music.

If any of this bites you, [open a run report](https://github.com/Anatomik5/codetovideo/issues/new?template=run_report.yml): that is exactly the feedback the project needs. The [run report guidance](docs/run-report.md) shows a minimal reproducible example and how to share a sanitized `stopReason`.

## Help wanted

I built CTV alone because I was annoyed, and it has outgrown what one person on one machine can test. **If this idea is useful to you, please help make it solid.** Concretely:

- 🙋 **Run it on your app and send a [run report](https://github.com/Anatomik5/codetovideo/issues/new?template=run_report.yml)**, even (especially) when it fails. This is the single most valuable contribution.
- 🙋 **macOS and Linux testers.**
- 🙋 Try **bigger / other models** (Gemini, OpenRouter, Groq, local 7B-14B) and tell us what changes.
- 🙋 Improve **scene planning prompts** and **caption quality** for small models.
- 🙋 More promo templates, desktop package testing ([#5](https://github.com/Anatomik5/codetovideo/issues/5)), Docker image.
- 🙋 Small, well-scoped tasks: runtimes without an OpenAI-compatible API ([#15](https://github.com/Anatomik5/codetovideo/issues/15)), predictable pacing ([#16](https://github.com/Anatomik5/codetovideo/issues/16)).
- Help test local voices on different platforms and explore an alternative renderer without Remotion's license constraint.

The full list with context is in [ROADMAP.md](ROADMAP.md); ground rules are in [CONTRIBUTING.md](CONTRIBUTING.md). Small PRs and honest bug reports are equally welcome. ⭐ A star helps others find the project.

## Security and privacy

- CTV **launches your app and clicks through it like a user.** Do not point it at systems with real data or side effects.
- Repo excerpts and page labels go **only to the LLM endpoint you configure.** Optional voice setup downloads tools and models. Narration runs locally. No telemetry.
- Model-proposed start commands are **ignored unless they are a plain call to a known dev runtime** (python, node, npm, uvicorn, cargo, ...). Use `--launch` for anything else. Treat untrusted repositories as untrusted code anyway.
- The desktop app saves a key only when OS encryption is available. Otherwise re-enter it next session. Changing the provider or endpoint clears the key field.

Details and how to report a vulnerability: [SECURITY.md](SECURITY.md).

## FAQ

**Is it really free?** CTV has no per-use cost: your own LLM or a free API key, plus local tools. Mind Remotion's license for commercial use and your provider's free-tier limits.

**Why not just use a text-to-video model?** Those invent UI. CTV only shows what your app actually does.

**Why not just screen-record?** You can! CTV adds the director: it plans scenes, drives the app, times captions to the real clicks, and lets you edit one scene later without redoing everything.

**Which model should I use?** Start with `qwen3.5:4b` via Ollama (what it was built on). For better plans and captions use a stronger model; for the demo background, pick `--backdrop generate` with strong models or `motif` with small ones.

**Can it narrate?** Yes. [Install a voice pack](docs/narration.md) and choose a voice before generation, or apply a matching voice to the last video.

**My app needs a login.** Not supported out of the box. Run the app logged in or with a demo account via `--url`, and tell us how it went.

## Project layout

```
app/                       desktop app (Electron): main.js, preload.js, index.html
scripts/demo-pipeline.ts   recording, rendering and scene editing CLI
scripts/narrate.ts         scene speech, timing and audio mixing
scripts/setup-voice.cjs    optional desktop voice installation
scripts/package-desktop.cjs  native desktop builds
scripts/build-diagram.cjs  regenerates docs/architecture.*
scripts/export-srt.ts      subtitles (.srt / .vtt) from a session manifest
scripts/bench-models.cjs   compares models on the same scenario (see Which model?)
src/                       Remotion compositions: DynamicDemoScene (demo), PromoScene (promo)
examples/hello-wizard/     tiny app to try CTV with
tests/                     unit tests (npm test)
docs/                      manual, Docker guide, architecture diagram, demo, benchmarks, translations
out/sessions/              your saved sessions (git-ignored)
```

## Community

[CONTRIBUTING.md](CONTRIBUTING.md) · [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) · [SECURITY.md](SECURITY.md) · [CHANGELOG.md](CHANGELOG.md) · [ROADMAP.md](ROADMAP.md) · [THIRD_PARTY.md](THIRD_PARTY.md)

Translations: [Русский](docs/ru/README.md) *(community-style translation, may lag behind this file)*.

## Thanks

- [Dathinel](https://github.com/Dathinel): the first outside contribution, the subtitle exporter (#7) and WebVTT with readable, timed cues (#10), then the fix that completes sparse side margins in generated backdrops (#18). The desktop app's **Export subtitles** button and the per-session `final.srt` / `final.vtt` build on it.
- [TONstories](https://github.com/TONstories): tests for scene planning and partial-render planning (#12), and the first run on macOS.
- [avaldivieso-meraki](https://github.com/avaldivieso-meraki): tests for scene editing (#17), and the first run on Linux.
- [Mohammed Zaid (@mdzaid2808)](https://github.com/mdzaid2808) made promo callout labels fit the available space and verified the fix across all three aspect ratios ([#38](https://github.com/Anatomik5/codetovideo/pull/38)).
- [Siyan Zhao (@loaff123)](https://github.com/loaff123) added regression tests for SRT and WebVTT timing at fractional scene boundaries ([#55](https://github.com/Anatomik5/codetovideo/pull/55)).
- [Ansh Chauhan (@Anshieee)](https://github.com/Anshieee) documented how to reproduce a recording and share a run report without exposing private data ([#56](https://github.com/Anatomik5/codetovideo/pull/56)).
- [Samran Asif (@webdevsamran)](https://github.com/webdevsamran) added a non-root Docker image for the headless CLI and documented how to record a demo with a local model ([#54](https://github.com/Anatomik5/codetovideo/pull/54)).

## License

CTV is released under the [MIT License](LICENSE): **use it for free, for any purpose, modify it and share it.** The dependencies keep their own licenses, most importantly Remotion's (companies above a small size need its commercial license): see [THIRD_PARTY.md](THIRD_PARTY.md).
