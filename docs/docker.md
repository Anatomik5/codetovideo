# Headless Docker CLI

Run CTV's CLI in a container against an already running web app and a separately running OpenAI-compatible model endpoint (such as Ollama).

This image includes Node.js 22, Chromium (`chrome-headless-shell`), Playwright, and Remotion's bundled FFmpeg/FFprobe. It runs as the non-root `node` user (`uid=1000`) and writes runtime data to `/data` (`CTV_DATA_DIR=/data`). Desktop packaging and local voice-over installation are outside this setup.

`.dockerignore` excludes `.env` files, common key file extensions, recordings (`out/`, `public/`, `*.mp4`), and model weights from the build context. Keep other secrets outside the build directory.

## 1. Build the image

```bash
docker build -t codetovideo:local .
```

## 2. Start the bundled example and model endpoint

In one terminal, start the bundled example app (`examples/hello-wizard`):

```bash
node examples/hello-wizard/server.js
```

Start Ollama on the host and run `ollama list`. Pull the model with `ollama pull qwen3.5:4b` if needed. Keep both services on loopback for the first test.

- **Docker Desktop on Windows and macOS** provides `host.docker.internal`. Check connectivity using section 5 before changing any network settings.
- **Native Linux** can reach both loopback services via `--network host`. This shares the host network namespace. Use this mode only with a trusted image and test data.

Keep unauthenticated model servers off the public network. Mount only a dedicated output folder. The container can write to it.

## 3. Run a short headless recording

Create a writable host directory and mount it at `/data`. The `--rm` flag removes the container after exit so you can confirm the outputs persist on the host.

**Docker Desktop with Bash**

```bash
mkdir -p ctv-data
docker run --rm --init --shm-size=1g --cap-drop=ALL --security-opt=no-new-privileges \
  -v "$PWD/ctv-data:/data" \
  codetovideo:local \
  --url http://host.docker.internal:3000 \
  --upload /app/examples/hello-wizard/sample.csv \
  --model qwen3.5:4b \
  --base-url http://host.docker.internal:11434/v1 \
  --api-key local \
  --backdrop motif \
  --quality 480 \
  --max-steps 6 \
  --out /data/demo.mp4 \
  --prompt "Show uploading the spreadsheet, reviewing the results, and exporting the report, in English."
```

**Docker Desktop with PowerShell**

Use an argument array in PowerShell. The backslashes above are Bash line continuations.

```powershell
$data = (New-Item -ItemType Directory -Force -Path ./ctv-data).FullName
$runArgs = @(
  'run', '--rm', '--init', '--shm-size=1g', '--cap-drop=ALL', '--security-opt=no-new-privileges'
  '--mount', "type=bind,source=$data,target=/data"
  'codetovideo:local'
  '--url', 'http://host.docker.internal:3000'
  '--upload', '/app/examples/hello-wizard/sample.csv'
  '--model', 'qwen3.5:4b'
  '--base-url', 'http://host.docker.internal:11434/v1'
  '--api-key', 'local'
  '--backdrop', 'motif'
  '--quality', '480'
  '--max-steps', '6'
  '--out', '/data/demo.mp4'
  '--prompt', 'Show uploading the spreadsheet, reviewing the results, and exporting the report, in English.'
)
docker @runArgs
```

**Native Linux with Bash and host networking**

```bash
mkdir -p ctv-data
docker run --rm --init --shm-size=1g --cap-drop=ALL --security-opt=no-new-privileges --network host \
  -v "$PWD/ctv-data:/data" \
  codetovideo:local \
  --url http://127.0.0.1:3000 \
  --upload /app/examples/hello-wizard/sample.csv \
  --model qwen3.5:4b \
  --base-url http://127.0.0.1:11434/v1 \
  --backdrop motif \
  --quality 480 \
  --max-steps 6 \
  --out /data/demo.mp4 \
  --prompt "Show uploading the spreadsheet, reviewing the results, and exporting the report, in English."
```

> Why `--api-key local` and `--backdrop motif`? CTV treats loopback URLs (`localhost`, `127.0.0.1`) as keyless local endpoints, so non-loopback hostnames like `host.docker.internal` require a placeholder key (`--api-key local` or `-e LLM_API_KEY=local`) and an explicit `--backdrop motif` if you want the fast motif background for small models. For authenticated cloud endpoints, pass `-e LLM_API_KEY=...` at runtime (never bake it into the image).

For a full walkthrough instead of a short smoke run, omit `--max-steps 6`.

## 4. Verify outputs survive container removal

Because the command above uses `--rm`, the container is already deleted when the command finishes. Confirm the MP4, subtitles, and session remain in `ctv-data/`:

```bash
ls -la ctv-data
ls -la ctv-data/out/sessions/*
```

In PowerShell run `Get-ChildItem ./ctv-data -Recurse -File`. Check the CLI status and play the MP4. The example should end with the results table and export confirmation.

### Expected files

- `ctv-data/demo.mp4`
- `ctv-data/out/sessions/<id>/final.mp4`
- `ctv-data/out/sessions/<id>/final.srt`
- `ctv-data/out/sessions/<id>/final.vtt`
- `ctv-data/out/sessions/<id>/manifest.json`
- `ctv-data/out/sessions/<id>/props.json`
- `ctv-data/out/sessions/<id>/clips/scene_*.mp4`

## 5. Diagnose an unreachable endpoint

Test both endpoints from a throwaway container on Docker Desktop using Bash. For native Linux with host networking, add `--network host` before the image name and replace both hostnames with `127.0.0.1`.

```bash
docker run --rm \
  --entrypoint node codetovideo:local -e '
for (const url of [process.argv[1], process.argv[2]]) {
  fetch(url, { signal: AbortSignal.timeout(5000) })
    .then(r => { console.log(r.status, url); if (!r.ok) process.exitCode = 1; })
    .catch(e => { console.error("FAIL", url, e.cause?.code || e.message); process.exitCode = 1; });
}
' http://host.docker.internal:3000 http://host.docker.internal:11434/v1/models
```

Common errors and fixes:

| Error | Cause and fix |
| --- | --- |
| `The provided URL is not reachable: ...` | Target app is not running, listens only on `127.0.0.1` across a Linux bridge network, or a firewall blocks the port. On Linux, use `--network host` with `http://127.0.0.1:3000`; on Docker Desktop, confirm the app is listening on port `3000` and use `http://host.docker.internal:3000`. |
| `No LLM provider configured.` | Non-loopback `--base-url` (such as `host.docker.internal`) was passed without an API key. Pass `--api-key local` (or `-e LLM_API_KEY=local`) for keyless local servers. |
| `Ollama is not reachable and \`ollama serve\` did not become ready within 15s` | A loopback `--base-url` (`localhost`/`127.0.0.1` on `:11434`) was used without `--network host`. The container does not include Ollama. Use `http://host.docker.internal:11434/v1` (with `--api-key local`) or `--network host`. |
| `Connection error` / `ECONNREFUSED` / `ENOTFOUND` / timeout | Check that both services are running, the ports match and the network mode matches the URLs. A host gateway alias alone cannot reach a loopback-only listener on native Linux. |
| `EACCES` / permission denied under `/data` | Host mount is not writable by `node` (`uid=1000`). Run with `--user "$(id -u):$(id -g)" -e HOME=/tmp` or adjust ownership of `ctv-data/`. |
| Chromium crash / sandbox error | Keep `--init --shm-size=1g` and check Docker's memory limits and sandbox logs. |
| Webpack cache warning under `/app/node_modules/.cache` | The non-root user cannot write there. If rendering completes, verify the MP4 and leave the application directory read-only. |
