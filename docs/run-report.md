# Run report guidance

Use the [run report form](https://github.com/Anatomik5/codetovideo/issues/new?template=run_report.yml) when CTV works well or gets stuck. Reproducible reports also feed the [beta validation task](https://github.com/Anatomik5/codetovideo/issues/43), which tracks ten recorded web app workflows.

## Minimal reproducible example

This example records an earlier CLI run. Replace the version, operating system, model, steps and results with the details of your own run.

```text
OS: Windows 11, Node 22.24.0
Model: Ollama gemma4:e2b
App version: CTV 0.2.0 CLI
Steps:
1. From the repository root, run node examples/hello-wizard/server.js.
2. With Ollama running and gemma4:e2b installed, run the command below in a second terminal at the repository root.
3. Repeat with --max-steps 3 to reproduce an early stop.
Expected result: A demo video of the full upload workflow, ending on the Results table with "Report exported."
Actual result: The limited run stopped after three actions and exported a partial MP4.
```

```sh
npm run demo -- --url http://localhost:3000 --upload examples/hello-wizard/sample.csv --model gemma4:e2b --base-url http://localhost:11434/v1 --quality 480 --backdrop motif --prompt "Show the CSV upload workflow from upload through analysis and report export."
```

## Sharing a sanitized stop reason

When recording stops early, the log includes a `stopReason`. Keep the reason and remove API keys, tokens, local paths, usernames, private page text and private URLs. In this example from the three-step run, the original URL has been replaced with a placeholder.

```text
status: stopped
stopReason: Stopped at https://demo.example.test/: capture step limit (3) reached
```

Do not paste raw output like `Stopped at https://internal.example.test/.../secret-page?token=...: file upload failed (C:\Users\me\private\customer.csv)`. Prefer a short summary plus the last ~60 log lines with secrets redacted.
