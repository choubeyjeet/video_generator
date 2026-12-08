import { AbsoluteFill, Img, useCurrentFrame, useVideoConfig } from "remotion";
import { imageTransform } from "./animationUtils";
import { TransitionIn } from "./Transition";
import { Subtitle } from "./Subtitle";

export const Scene = ({ scene }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const imageStyle = imageTransform(scene.animation, frame, scene.durationInFrames, scene.imageSettings);
  return <TransitionIn kind={scene.transition} frame={frame} durationInFrames={scene.durationInFrames} width={width}>
    <AbsoluteFill style={{ overflow: "hidden", backgroundColor: "#000" }}>
      <Img src={scene.imageUrl} alt={scene.image.filename} style={{ width: "100%", height: "100%", objectFit: scene.imageSettings?.fit || "cover", objectPosition: `${scene.imageSettings?.horizontal ?? 50}% ${scene.imageSettings?.vertical ?? 50}%`, ...imageStyle }} />
      <AbsoluteFill style={{ background: "linear-gradient(0deg, rgba(0,0,0,.35), transparent 42%)" }} />
      <Subtitle cues={scene.captionCues} settings={scene.subtitleStyle} frame={frame} fps={fps} width={width} height={height} />
    </AbsoluteFill>
  </TransitionIn>;
};
