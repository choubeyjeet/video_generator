import { AbsoluteFill, interpolate } from "remotion";

export const TransitionIn = ({ kind, frame, durationInFrames, width, children }) => {
  const transitionFrames = Math.min(18, Math.max(1, Math.floor(durationInFrames / 4)));
  const progress = interpolate(frame, [0, transitionFrames], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  let style = { opacity: 1 };
  if (kind === "fade") style = { opacity: progress };
  if (kind === "slideLeft") style = { transform: `translateX(${(1 - progress) * width}px)` };
  if (kind === "slideRight") style = { transform: `translateX(${(progress - 1) * width}px)` };
  return <AbsoluteFill style={style}>{children}</AbsoluteFill>;
};
