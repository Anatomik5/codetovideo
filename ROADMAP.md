# Roadmap and help wanted

CTV works end to end on the author's machine, with a small local model, on one real app plus the bundled example. That is a **very small test surface**. Everything below is honest: these are the weak spots and the ideas. Items marked 🙋 are good places to jump in; comment on (or open) an issue before starting.

## Weak spots (please help us find more)

- **Windows x64 is the current desktop target.** Earlier Linux checks used WSL. Native Linux and macOS desktop verification remain open ([#1](https://github.com/Anatomik5/codetovideo/issues/1)).
- 🙋 **Only a handful of apps tried.** Coverage includes the [ten sample workflows](tests/beta/README.md) and a Next.js + FastAPI wizard. Logins, multi-tab apps, drag-and-drop, canvas apps, iframes and shadow DOM are likely to defeat the agent. It stops with a `stopReason` instead of looping, but that is not the same as working.
- **Pacing varies a lot between models** when the prompt does not ask for one ([#16](https://github.com/Anatomik5/codetovideo/issues/16)).
- 🙋 **Small-model quality.** A 4B model produces serviceable plans but often generic captions, a mediocre scene split and sparse background drawings. Prompts and validators could be much better.
- **Button-role detection costs LLM latency** (cached per label; the first screen is classified in an unrecorded warm-up pass). A faster or non-LLM signal would help, as long as it stays language-free.
- **Re-shoot of a single scene** can show a small cursor / scroll jump at the cut.
- **Recording tops out at what Chromium's screencast gives us** (real device-scale capture works, but 4K is slow and heavy).
- Run `npm run check` locally. The manual desktop workflow builds Windows, macOS and Linux packages and checks [voice controls](docs/desktop-build.md).
- **Remotion's license** is not plain MIT (see [THIRD_PARTY.md](THIRD_PARTY.md)). Companies above a small size need a paid license. An alternative renderer would remove that constraint.

## Ideas

- ✅ **Subtitles:** `.srt` and `.vtt` with readable, proportionally timed cues are done (thanks Dathinel, #7 and #10). Possible next step: burn-in captions as an option.
- 🙋 **More promo templates** with different camera movements and transitions.
- 🙋 **Packaging:** [build and test](docs/desktop-build.md) the unsigned desktop packages, especially on macOS and Linux.
- The [headless Docker CLI](docs/docker.md) uses a separate model endpoint. A model sidecar remains an option.
- ✅ **Unit tests for scene planning, the partial-render planner and scene editing** (thanks TONstories, #12, and avaldivieso-meraki, #17).
- [Local voice-over](docs/narration.md) is available in English and Russian. Help test timing, language coverage and native packaging (#9).
- **Better scene planning from a user's own storyboard** (a Markdown outline instead of one prompt).
- **Pluggable "format" API** so formats can live outside the core.
- 🙋 **Runtimes without an OpenAI-compatible API** (for example LiteRT-LM builds of Gemma 4): a small bridge ([#15](https://github.com/Anatomik5/codetovideo/issues/15)).
- **Vision-assisted navigation** for strong multimodal models (optional, never required).
- **Translations** of the README and manual (see CONTRIBUTING.md).

## How to take something

Open an issue titled with the item, say you are on it, ask questions early. Small PRs beat big ones.
