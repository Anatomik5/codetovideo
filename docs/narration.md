# Local narration

## Desktop app

1. In **Voice-over**, choose English Female (10), English Male (30), Russian Ксения or Russian Евгений. The default is **Off**.
2. Click **Install voices** to install both voices for the selected language. Allow several minutes and a few GB of free space. The first download is about 400–500 MB. The second language shares the runtime. No system Python, GPU or separate FFmpeg installation is required.
3. Use **Preview** to hear a sample. **Generate video** asks the director for captions in the selected language, then reads each scene's caption locally. Check the wording in **Edit** before sharing.
4. To change the voice without recording again, choose another voice in the same language and click **Apply to last video**. Existing captions are not translated. Select **Off** and click **Use silent original** to return to the original video.

The player, **Show in folder** and **Export subtitles** follow the active version. The original silent recording remains in the session. A new narration replaces the previous narrated copy, so save any variant you want to keep. The last selected voice is remembered for future jobs.

The desktop installer for voices downloads uv, private CPython, CPU PyTorch, SciPy, NumPy, imageio-ffmpeg and the requested Silero model into the user profile under `voices-v1`. Installation requires internet access. Speech synthesis and subsequent previews work offline. To remove the downloaded assets, quit the app and remove just that folder. Models and uv wheels are checked against pinned SHA-256 digests. Check the voice model's terms before distribution.

Platform targets include Windows x64, macOS Apple silicon and Intel, and Linux glibc x64 and arm64. Package availability depends on the platform. For verification status and native checks see [Desktop packages](desktop-build.md).

## Standalone CLI

From a source checkout, use a rendered session and a full FFmpeg on PATH for the following commands. The CLI uses the bundled ffprobe when available. Choose Piper or Silero. The standalone command writes a separate copy and does not change the active desktop selection.

## Silero

Use Python with PyTorch, SciPy and compatible NumPy versions. Torch packages can run code. Only load models from a trusted source. For the [Russian v5 model](https://models.silero.ai/models/tts/ru/v5_ru.pt), save it as `build/v5_ru.pt` and supply one Russian line per scene in a JSON array.

```sh
npm run narrate -- out/sessions/<id> --model build/v5_ru.pt --silero xenia --script lines.json
```

Try `--silero eugene` for a different voice. Use `--python <executable>` to select an environment. The adapter loads the model once per batch of uncached lines.

For English, save the [English v3 model](https://models.silero.ai/models/tts/en/v3_en.pt) as `build/v3_en.pt`. Use `en_10` or `en_30` with English scene captions, or add `--script lines.json` for a separate English script.

```sh
npm run narrate -- out/sessions/<id> --model build/v3_en.pt --silero en_10
```

In a Silero script, use `\n` inside a scene's JSON string to insert a 320 ms pause between phrases. External subtitles treat the break as a space.

## Piper

Example setup with Python 3.12 in a virtual environment

```sh
python -m pip install piper-tts==1.9.2
python -m piper.download_voices --download-dir build en_US-lessac-medium
npm run narrate -- out/sessions/<id> --model build/en_US-lessac-medium.onnx
```

Use the actual session directory in place of `out/sessions/<id>`. Pass `--piper <executable>` if Piper is outside PATH. Once installed, synthesis runs offline.

By default Piper reads each caption, falling back to the scene title. To replace the spoken text and external subtitles, pass `--script lines.json` with a UTF-8 JSON array of one string per scene in order. Choose a voice that speaks the language of that text. On-screen titles and captions remain part of the original picture.

The command writes `narrated/final.mp4`, `final.srt`, `final.vtt` and `timing.json` inside the session's narrated folder. A rerun replaces these outputs. The original silent video stays intact. After editing a scene, render the updated session first, then rerun the command. Matching text and voice settings reuse WAV files in `narrated/clips/`.

The command assumes a 30 fps CTV render. When speech exceeds a scene, the last frame holds until the line finishes and all later cues shift accordingly. Otherwise the video stream is copied directly. The intro and outro remain silent.
