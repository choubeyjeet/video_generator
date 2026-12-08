import { interpolate } from "remotion";

export const imageTransform = (animation, frame, durationInFrames, settings = {}) => {
  const progress = interpolate(frame, [0, Math.max(1, durationInFrames - 1)], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const baseZoom = Number(settings.zoom) || 1;
  const scale = animation === "slowZoomOut" ? baseZoom * (1.14 - 0.12 * progress) : animation === "slowZoomIn" ? baseZoom * (1.02 + 0.12 * progress) : baseZoom * 1.08;
  const panX = animation === "panLeft" ? 50 * progress : animation === "panRight" ? -50 * progress : 0;
  const panY = animation === "panUp" ? 40 * progress : animation === "panDown" ? -40 * progress : 0;
  return { transform: `scale(${scale}) translate(${panX}px, ${panY}px)`, transformOrigin: "center center" };
};
