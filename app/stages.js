// Progress model of a desktop run, shared by the window and the unit tests. Stages are listed in the
// order they really happen; a percentage exists only where the pipeline measures one (rendering).
(function (root) {
  const LABELS = {
    planning: "Planning", launch: "Launch", capture: "Recording",
    render: "Rendering", export: "Export", narration: "Narration",
  };
  const HINTS = {
    planning: "Check that the model server is running and the model name is right, then retry.",
    launch: "Start the app yourself and paste its URL, or check the selected file, then retry.",
    capture: "Make the prompt name one visible goal, check the files to upload, then retry.",
    render: "Try a lower quality and check free disk space, then retry.",
    export: "Close programs that have the video open, check the output folder, then retry.",
    narration: "Preview the voice; reinstall the voice pack or turn voice-over off, then retry.",
  };
  const MODES = {
    create: ["planning", "launch", "capture", "render", "export"],
    edit: ["planning", "launch", "capture", "render", "export"],
    rerender: ["render", "export"],
    voice: [],
  };

  /** A fresh state for a new run, so nothing from the previous one can show through. */
  function start(mode, voice) {
    const ids = MODES[mode] ? MODES[mode].concat(voice ? ["narration"] : []) : [];
    return ids.map((id) => ({ id, label: LABELS[id], status: "pending", percent: null }));
  }

  function advance(stages, event) {
    const index = stages.findIndex((s) => s.id === event.stage);
    if (index < 0) return stages;
    const measured = event.total > 0 && event.done >= 0;
    return stages.map((s, i) => {
      // Edits skip the stages they do not need.
      if (i < index) return { ...s, percent: null, status: s.status === "active" ? "done" : s.status === "pending" ? "skipped" : s.status };
      if (i > index) return s;
      return { ...s, status: "active", percent: measured ? Math.min(100, Math.floor(100 * event.done / event.total)) : null };
    });
  }

  /** Closes the run. `status` is the result reported by the main process. */
  function finish(stages, status) {
    const active = stages.findIndex((s) => s.status === "active");
    // A run that dies before reporting a stage failed in its first one.
    const current = active >= 0 ? active : stages.findIndex((s) => s.status === "pending");
    return stages.map((s, i) => {
      const done = { ...s, percent: null };
      if (status === "failed" || status === "cancelled") {
        return i === current ? { ...done, status } : done;
      }
      if (status === "stopped" && s.id === "capture" && s.status !== "skipped" && s.status !== "pending") return { ...done, status: "partial" };
      if (s.status === "active") return { ...done, status: "done" };
      return s.status === "pending" ? { ...done, status: "skipped" } : done;
    });
  }

  /** What to tell the user after a failed run, or "" when nothing failed. */
  function failureAdvice(stages) {
    const failed = stages.find((s) => s.status === "failed");
    return failed ? failed.label + " failed. " + HINTS[failed.id] + " The log below has the details." : "";
  }

  const api = { start, advance, finish, failureAdvice };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.ctvStages = api;
})(typeof window === "object" ? window : globalThis);
