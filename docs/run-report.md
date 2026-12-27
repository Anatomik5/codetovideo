# Run report guidance

Use the [run report form](https://github.com/Anatomik5/codetovideo/issues/new?template=run_report.yml) when CTV works well or gets stuck. Reproducible reports also feed the [beta validation task](https://github.com/Anatomik5/codetovideo/issues/43), which tracks ten recorded web app workflows.

## Minimal reproducible example

Include the operating system, model and app version, the steps you took, what you expected and what actually happened:

```text
OS: Windows 11, Node 22.14
Model: Ollama qwen3.5:4b (or Gemini 2.5 Flash via OpenAI-compatible endpoint)
App version: CTV 0.2.0 (desktop app or CLI)
Steps:
1. Start examples/hello-wizard and open http://localhost:3000.
2. Record with the prompt "Show the CSV upload workflow" (for the CLI, pass `--upload examples/hello-wizard/sample.csv`).
3. Upload examples/hello-wizard/sample.csv when the form asks for a file.
Expected result: A demo video of the full upload workflow, ending on the Results table with "Report exported."
Actual result: The agent stops before the file chooser (a stopped run can still export a partial video depending on where it stopped).
```

## Sharing a sanitized stop reason

When recording stops early, the log includes a `stopReason`. Keep its useful part and replace anything private before pasting it. Remove API keys and tokens, local paths and usernames, and private page text or URLs; use placeholders such as `<project>` or `https://demo.example.test/...` instead.

```text
stopReason: Stopped at https://demo.example.test/checkout: file upload failed (local file path removed)
```

Do not paste raw output like `Stopped at https://internal.example.test/.../secret-page?token=...: file upload failed (C:\Users\me\private\customer.csv)`. Prefer a short summary plus the last ~60 log lines with secrets redacted.
