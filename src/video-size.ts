export type Aspect = "16:9" | "9:16" | "1:1";

// All distances are fractions of the original image along one axis.
export function cameraOffset(start:number, size:number, scale:number, desired:number) {
  const lo = Math.max(0, Math.min(1, start + size) * scale - 1);
  const hi = Math.min(scale - 1, Math.max(0, start) * scale);
  return Math.max(lo, Math.min(hi, desired));
}

export function focusCamera(rect:{x:number;y:number;w:number;h:number}, fit:number, pan:number, zoom:number) {
  const z = Math.max(1, Math.min(zoom, 1 / (fit * rect.w), 1 / rect.h));
  const sx = z * fit;
  return {
    scale:sx,
    x:cameraOffset(rect.x, rect.w, sx, pan + (rect.x + rect.w/2) * fit * (z-1)),
    y:fit * cameraOffset(rect.y, rect.h, z, (rect.y + rect.h/2) * (z-1)),
  };
}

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
