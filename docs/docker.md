# Headless Docker CLI

Run CTV's CLI in a container against an already running web app and a separately running OpenAI-compatible model endpoint (such as Ollama).

This image includes Node.js 22, Chromium (`chrome-headless-shell`), Playwright, and Remotion's bundled FFmpeg/FFprobe. It runs as the non-root `node` user (`uid=1000`) and writes runtime data to `/data` (`CTV_DATA_DIR=/data`). Desktop packaging and local voice-over installation are outside this setup.

`.dockerignore` keeps `.env` files, credentials, recordings (`out/`, `public/`, `*.mp4`), and model weights out of the build context and image. Do not bake API keys or secrets into the Dockerfile.

## 1. Build the image

```bash
docker build -t codetovideo:local .
```

## 2. Start the bundled example and model endpoint

In one terminal, start the bundled example app (`examples/hello-wizard`):

```bash
node examples/hello-wizard/server.js
```

> `hello-wizard` listens on `127.0.0.1:3000`. That works directly with **Docker Desktop (macOS / Windows)** via `host.docker.internal:3000` and on **Linux** with `--network host` via `http://127.0.0.1:3000`. On Linux bridge networking without `--network host`, a loopback-only server is not reachable from the container bridge — use `--network host` instead (or run your own app bound to a reachable interface).

Make sure your local model endpoint is running and reachable from the container. For Ollama:

- Ensure the model is pulled on the host (for example `ollama pull qwen3.5:4b`).
- On **Linux with `--network host`**, Ollama's default `127.0.0.1:11434` is directly reachable at `http://127.0.0.1:11434/v1`.
- On **bridge networking / Docker Desktop**, bind Ollama to all interfaces (for example `OLLAMA_HOST=0.0.0.0 ollama serve`) so `http://host.docker.internal:11434/v1` can reach it.

Only expose local development servers and model endpoints on trusted networks.

## 3. Run a short headless recording

Create a writable host directory and mount it at `/data`. The `--rm` flag removes the container after exit so you can confirm the outputs persist on the host.

**Bridge networking (macOS / Windows / Linux with `host-gateway`):**

```bash
mkdir -p ctv-data
docker run --rm --init --ipc=host \
  --add-host=host.docker.internal:host-gateway \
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
  --out /data/out/demo.mp4 \
  --prompt "Show uploading the spreadsheet, reviewing the results, and exporting the report, in English."
```

On PowerShell, replace `"$PWD/ctv-data:/data"` with `"${PWD}/ctv-data:/data"`.

**Linux with host networking:**

```bash
mkdir -p ctv-data
docker run --rm --init --ipc=host --network host \
  -v "$PWD/ctv-data:/data" \
  codetovideo:local \
  --url http://127.0.0.1:3000 \
  --upload /app/examples/hello-wizard/sample.csv \
  --model qwen3.5:4b \
  --base-url http://127.0.0.1:11434/v1 \
  --backdrop motif \
  --quality 480 \
  --max-steps 6 \
  --out /data/out/demo.mp4 \
  --prompt "Show uploading the spreadsheet, reviewing the results, and exporting the report, in English."
```

> Why `--api-key local` and `--backdrop motif`? CTV treats loopback URLs (`localhost`, `127.0.0.1`) as keyless local endpoints, so non-loopback hostnames like `host.docker.internal` require a placeholder key (`--api-key local` or `-e LLM_API_KEY=local`) and an explicit `--backdrop motif` if you want the fast motif background for small models. For authenticated cloud endpoints, pass `-e LLM_API_KEY=...` at runtime (never bake it into the image).

For a full walkthrough instead of a short smoke run, omit `--max-steps 6`.

## 4. Verify outputs survive container removal

Because the command above uses `--rm`, the container is already deleted when the command finishes. Confirm the MP4, subtitles, and session remain in `ctv-data/`:

```bash
ls -la ctv-data/out
ls -la ctv-data/out/sessions/*
```

Expected files:

- `ctv-data/out/demo.mp4`
- `ctv-data/out/sessions/<id>/final.mp4`
- `ctv-data/out/sessions/<id>/final.srt`
- `ctv-data/out/sessions/<id>/final.vtt`
- `ctv-data/out/sessions/<id>/manifest.json`
- `ctv-data/out/sessions/<id>/props.json`
- `ctv-data/out/sessions/<id>/clips/scene_*.mp4`

## 5. Diagnose an unreachable endpoint

Test both endpoints from **inside** a throwaway container using the same network flags as your run:

```bash
docker run --rm --add-host=host.docker.internal:host-gateway \
  --entrypoint node codetovideo:local -e '
for (const url of [process.argv[1], process.argv[2]]) {
  fetch(url, { signal: AbortSignal.timeout(5000) })
    .then(r => console.log("OK", r.status, url))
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
| `Connection error` / `ECONNREFUSED` / `ENOTFOUND` / timeout | Confirm the model server is listening on a reachable interface (for Ollama on bridge networking, `OLLAMA_HOST=0.0.0.0`), the port matches, and `--add-host=host.docker.internal:host-gateway` is set on Linux bridge networking. |
| `EACCES` / permission denied under `/data` | Host mount is not writable by `node` (`uid=1000`). Run with `--user "$(id -u):$(id -g)" -e HOME=/tmp` or adjust ownership of `ctv-data/`. |
| Chromium crash / sandbox error | Keep `--init --ipc=host` (or use `--shm-size=1g`). On hosts that block unprivileged user namespaces, adjust your container runtime's seccomp/AppArmor profile for Chromium. |
