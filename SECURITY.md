# Security Policy

## What CTV does on your machine (read this before running it)

- It **launches the application you point it at** (`--file` / `--repo`) and **clicks through it like a user** in a headless browser, including uploading the files you pass with `--upload`. Do not point it at systems that hold real data or where clicking has side effects (payments, deletions, e-mails).
- It sends repository excerpts (file tree, README, key manifests) and page text and button labels to **the LLM endpoint you configure**. With a loopback model endpoint, model requests stay local. The app you open, dependency downloads and voice installation may still use the network. With a cloud endpoint, that content goes to that provider. Voice setup is optional. It downloads the installer, Python runtime, CPU dependencies and requested Silero model. Speech stays local. CTV has no telemetry. Only use trusted Torch packages with the standalone CLI, as loading one can execute code.
- An untrusted repository's README could try to talk the model into proposing a malicious start command. CTV therefore **ignores model-proposed launch commands** that are not a plain call to a known dev runtime (python, node, npm, uvicorn, cargo, ...) without shell operators. Use `--launch "<command>"` to choose the command yourself. Treat any untrusted repository as untrusted code regardless: running its dev server executes its code.
- The desktop saves API keys only with OS-backed Electron safeStorage. Without secure storage, the key stays in memory for the current session. Legacy plaintext keys are migrated on load when encryption is available, or removed from settings otherwise. The desktop passes the key to the recording process through its environment. Provider keys are removed from the environment used to launch target projects.
- Keep secrets out of URLs, prompts, file names and recordings. Use the dedicated API key field or the CLI environment. Local settings and session metadata contain paths, prompts and URLs. Review exported files and logs before sharing.

## Reporting a vulnerability

Please **do not open a public issue** for security problems. Use GitHub's *Report a vulnerability* (private security advisory) on this repository. Include steps to reproduce, the affected version or commit, and the impact. We will acknowledge within a few days and credit you in the changelog if you wish.

## Supported versions

Only the latest `main` / latest release is supported while the project is pre-1.0.
