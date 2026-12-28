# Desktop beta verification

## Windows x64 0.3.0-beta.3 ZIP, 28 December 2026

**9/10 on the first pass.** The runner launched the extracted executable
through the desktop IPC bridge with ten fresh profiles, qwen3.5:4b, 480p,
16:9 promo, motif backdrop and silent English captions. All ten videos
decoded. Each SRT matched its WebVTT text. All ten requested end states
were visible on the final application frames.

The popover opened, but the recorder returned `stopped` after requesting
more scrolling. A separate retry returned `ok` and is excluded from the score.
The calculator showed both inputs and 42. The game recorded one guess.
The prime generator confirmed 50 primes. The sample wizard showed the table
and export confirmation.

Five scenes used reviewed replacement captions. Several were generic.
The primary captions called a selection list a button and described the
validation form's Submit control as empty. Check narration before sharing.

ZIP SHA-256: `44f90dd4980c94a433c9844c4e007d937741f484fb1a48a2c9952f01bf4d4585`.

## Earlier Windows x64 ZIP candidate

**Result on 27 December 2026: 9/10 completed on code revision 41828e7.**
The [#43](https://github.com/Anatomik5/codetovideo/issues/43) threshold is 9/10.
All ten MP4s decoded. One stopped and counts as incomplete. The final series
ran validation first, followed by the other nine workflows with the same code,
model and settings. Each workflow was scored once. The automated runner exited
with code 1 to flag the partial result.

| Workflow | Status | Duration | Visible outcome |
| --- | --- | ---: | --- |
| greeting | ok | 14.67 s | Avery appears in the greeting. |
| notes | ok | 18.77 s | The saved note contains Trip and Pack boots above cleared inputs. |
| shopping | ok | 16.47 s | Apples appears exactly. The title uses the singular noun. |
| poem | ok | 12.57 s | Verse 3 and its text are visible. The inset missed the selection. |
| multiply | stopped | 16.43 s | Only the second field changed. The result stayed at zero. |
| validation | ok | 14.17 s | Both fields stayed empty and the error appeared below Submit. |
| popover | ok | 11.97 s | The popover stayed open. Its content is small. |
| guess | ok | 17.77 s | One submitted guess received feedback. The agent typed 50 again without submitting. |
| primes | ok | 14.77 s | The page confirmed 50 primes. The caption incorrectly claimed they were displayed. |
| wizard | ok | 19.63 s | Export was confirmed. The caption inferred a disk write. |

Greeting, notes and shopping used fallback chapter titles. The successful runs
had no stop reason. For the remaining failure, repeat `multiply` with the
[recorded prompt](workflows.json). The model entered 7, then 6 twice into
the second field. The stop reason was `no URL/DOM change after 3 repeated interactions`.
Check field selection on similar controls before increasing the capture budget.
Keep this reproduction with #43 when filing the follow-up. No issue was posted
from this local verification run.

The final Windows ZIP is `CodeToVideo-0.3.0-beta.2-win-x64.zip`.
Its SHA-256 is `359caa70a194059fed1295a750c46894cf481c7b7ff23bc76cc1fd5dacbbecad`.
The unpacked application executable, ASAR, pipeline entry point and Node binary
matched the staged build.

The extracted ZIP recorded the sample CSV from fresh profiles using prepared
voice packs with system Node.js and npm removed from the child PATH. Both
recordings showed the table and export confirmation. The English en_10 MP4
lasted 17.17 seconds, the Russian xenia MP4 19.23 seconds. In each file the
audio and video durations differed by less than 1 ms. All six speech onsets
were within 60 ms of the matching subtitle times. The Russian line about a
download is still more specific than the on-screen confirmation.

The final desktop recovery test against the extracted ZIP passed with isolated
sample ports. It verified partial playback and the stop reason after reload,
cancellation, an invalid render request, successful capture, cancellation during
rendering, restoration of the original session and a successful retry. An earlier
run hit a busy default port. The launcher refused to take over the listener.

The 0.3.0-beta.2 preview targets Windows x64 only. Use the
[first recording guide](windows-release.md) and keep the checksum alongside the ZIP.
The ZIP approach exercises a fresh extraction without changing the installed programs
on the test machine. No installer, Linux or macOS release is proposed here.

The first packaged benchmark on 0.3.0-beta.1 passed 8/10 after manual inspection.
The model stopped before saving the note and before submitting the empty form.
Both videos had returned `ok`. Requiring separate decisions for viewing an
untouched screen and leaving fields filled improved the next series to 9/10.
The empty form still lacked a validation message. The final change checks the
original request independently of the page before accepting either early exit.
These earlier attempts are retained separately from the final score.

Windows 11, Node 22.24.0 and local Ollama with qwen3.5:4b were used throughout.
Type checking and 56 tests passed. npm audit reported zero vulnerabilities.
A fresh test profile installed both voice packs and previewed en_10, en_30,
xenia and eugene. It verified narration, subtitle export, speech timing extension
and restoring the silent original. The desktop status test initially returned
`stopped` during the normal case under concurrent load. Its retry passed normal,
partial, failed and cancelled runs, recovery and a second render. The underlying
reason for the initial stop was not captured.

## Workflow benchmark, 27 December 2026

The Windows 11 x64 development build completed 10 of 10 workflows. The threshold
is nine. This run used the local changes on top of 3e34173 before merging the
subtitle tests in #55 and assigning the 0.3.0-beta.1 package version. It covers
the recording pipeline. It does not validate an installer.

[Prompts, sample revisions and expected results](workflows.json) · [Run instructions](README.md)

Ollama served qwen3.5:4b locally. Each run used a silent 16:9 promo at 480p,
30 fps, English captions, the motif backdrop and a seven-action limit.
All ten MP4s decoded, returned `ok` with no stop reason and showed the requested
state in the final application view. Exploratory runs used during development
are excluded. The number game can give different feedback on each run.

| Workflow | Duration | Observed result and quality |
| --- | ---: | --- |
| greeting | 13.57 s | Avery appeared in the greeting. The previous button label disappeared. |
| notes | 23.47 s | Trip and Pack boots appeared above the cleared form. Small text. |
| shopping | 15.07 s | The list showed Apples. The caption used the singular Apple. |
| poem | 14.57 s | Verse 3 and its text appeared. The camera followed the cursor away from the text. |
| multiply | 13.37 s | Both operands and 42 were readable. Zoom clipped the left edge of the labels. |
| validation | 11.67 s | Both fields stayed empty. The validation message was visible but small. |
| popover | 11.17 s | The popover remained open. Its content was small. |
| guess | 18.77 s | One guess of 50 received feedback. The agent unnecessarily typed 50 again without submitting. |
| primes | 14.17 s | The page confirmed 50 primes. The caption only mentioned setting the count. |
| wizard | 18.57 s | After CSV upload and analysis the results table and export confirmation appeared. |

Rendering switched to sequential frame decoding for greeting, notes and popover.
Notes, shopping and multiply used chapter titles as fallback captions.
Nine samples are small MDN examples. Real applications with authentication or
long workflows need separate testing. The benchmark does not assess voice quality.

## 0.3.0-beta.1 packages

Both builds used Node 22.24.0. Each platform passed type checking and 53 unit
tests, including the new cue boundary tests from #55. The Windows npm audit
reported zero vulnerabilities. Both builds are unsigned. Keep the checksums
with these exact files and regenerate them for every rebuild.

| Artifact | SHA-256 |
| --- | --- |
| CodeToVideo-0.3.0-beta.1-win-x64.exe | `8515ff71f61dfd2903894bd64e27afb2f759532542c64278e15d85deb1ac96cf` |
| CodeToVideo-0.3.0-beta.1-linux-x86_64.AppImage | `f18ccbfa928297d435162390a1f2fc1bcd816a6b20ee27f4fd28c88029add8fd` |

Both apps previewed four voices with preinstalled packs. The voice smoke test
extended a scene for speech, exported subtitles in both formats, restored the
silent original and exercised English and Russian synthesis. Full recordings
used Hello Wizard, a fresh profile, qwen3.5:4b and the sample CSV.

- Windows 11 x64, unpacked app with developer tools removed from PATH.
  Russian narration with xenia produced an 18.97 s video. All three speech
  onsets were within 60 ms of their subtitle starts. The last line described
  a download although the example only confirmed export. Check generated
  claims before sharing a recording.
- Windows 11 x64, extracted installer payload. English narration with en_10
  produced a 17.37 s video. The results table and export confirmation were visible.
  One parallel launch correctly refused a busy port. The test now uses a free port.
- Ubuntu 26.04 x64 under WSL2, extracted AppImage. A temporary loopback
  relay connected to Ollama on Windows. English narration with en_10 produced
  a 28.87 s video. The review fell back to chapter titles and left gaps of
  eight and ten seconds between spoken lines. The final frame showed the
  results and export confirmation.

Before publishing, verify installation and first launch on clean target systems.
Record native platform checks in [#1](https://github.com/Anatomik5/codetovideo/issues/1).
macOS remains unverified. Repeat the ten workflows on the exact tagged candidate.
Track the release decision in [#44](https://github.com/Anatomik5/codetovideo/issues/44).
