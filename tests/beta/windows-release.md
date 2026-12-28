# CodeToVideo 0.3.0-alpha.1 for Windows x64

This preview records a real web app from a prompt using a model you configure.
It supports silent output and optional local English and Russian voice-over.
This build is unsigned. The ZIP contains the app, Node.js, Chromium and rendering
tools. It does not include a model server, model weights or installed voices.

## First recording

1. Compare the ZIP's SHA-256 with the supplied checksum. In PowerShell, run
   `Get-FileHash .\CodeToVideo-0.3.0-alpha.1-win-x64.zip -Algorithm SHA256`.
2. Extract the whole ZIP into a short writable path such as `C:\CTV`.
   Keep the resources folder next to `CodeToVideo.exe`. Launch the executable
   from the extracted folder. Follow your organization's software policies.
3. Start a local model server. For Ollama, download a model once with
   `ollama pull qwen3.5:4b`. Choose that model and use
   `http://127.0.0.1:11434/v1` as the endpoint.
4. Choose a running test URL or a plain Node.js server file. For projects that
   require npm or npx, install the project's dependencies and make npm available
   on the system PATH. Use test data. The recorder can submit real forms.
5. Choose 480p and a silent video for the first run. Describe one visible goal,
   then select **Generate video**. For example, ask it to add an item and leave
   the updated list visible.
6. Watch the last application screen. Verify the result, captions and framing.
   A partial recording can have a playable file. Review its stop reason before
   retrying. Use **Show in folder** to locate the video.
7. For narration, install the desired voice pack from the app. The first download
   requires internet access and additional disk space. Preview a voice before
   applying it. Check spoken wording and subtitle timing before sharing.

## Feedback and limitations

Small models can choose an incorrect action or describe an outcome that was not
shown. When a caption fails review, the recorder tries a shorter description
of the recorded control. If that fails, it quotes the original control label
in the page language or uses the action type for an unnamed control.
At low resolutions the camera can crop labels or leave small text hard to
read. Keep a copy of important exports.

Use the API key field for remote models. Switching providers or editing the
endpoint clears the field. If secure storage is unavailable, re-enter the
key next session. Keep credentials out of prompts, URLs and shared reports.

This preview targets Windows x64. macOS and native Linux verification remain
pending. Removing the extracted folder leaves the user profile and sessions
in place. Back up recordings before removing any profile data.

[Report a run](https://github.com/Anatomik5/codetovideo/issues/new?template=run_report.yml)
with the OS, app version, model, prompt, expected result and observed result.
Remove credentials, private URLs, local paths and private page content.
