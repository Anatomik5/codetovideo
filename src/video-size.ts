export type Aspect = "16:9" | "9:16" | "1:1";

export function outputAspect(format: unknown, requested?: unknown): Aspect {
  const aspect = requested ?? "16:9";
  if (aspect !== "16:9" && aspect !== "9:16" && aspect !== "1:1")
    throw new Error("--aspect must be 16:9, 9:16 or 1:1.");
  if (aspect !== "16:9" && format !== "promo")
    throw new Error("Square and vertical videos require --format promo.");
  return aspect;
}

// Quality specifies the short edge. H.264 with 4:2:0 sampling needs even dimensions.
export function videoSize(quality: number, aspect: Aspect = "16:9") {
  const short = 2 * Math.round(Math.max(480, Math.min(2160, quality || 720)) / 2);
  const long = 2 * Math.round(short * 8 / 9);
  return {
    width: aspect === "16:9" ? long : short,
    height: aspect === "9:16" ? long : short,
  };
}
