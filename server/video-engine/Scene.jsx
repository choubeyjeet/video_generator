import { AbsoluteFill, Img, Video, useCurrentFrame, useVideoConfig } from "remotion";
import { imageTransform } from "./animationUtils";
import { TransitionIn } from "./Transition";
import { Subtitle } from "./Subtitle";
import { AtmosphereEffect } from "./AtmosphereEffect";

export const Scene = ({ scene }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const imageStyle = imageTransform(scene.animation, frame, scene.durationInFrames, scene.imageSettings);
  const glowX = 50 + Math.sin(frame / (fps * 2.8)) * 18;
  const glowY = 42 + Math.cos(frame / (fps * 3.4)) * 14;
  return <TransitionIn kind={scene.transition} frame={frame} durationInFrames={scene.durationInFrames} width={width}>
    <AbsoluteFill style={{ overflow: "hidden", backgroundColor: "#000" }}>
      {scene.image.mediaType === "video" ? <Video src={scene.imageUrl} muted loop style={{ width: "100%", height: "100%", objectFit: scene.imageSettings?.fit || "cover", objectPosition: `${scene.imageSettings?.horizontal ?? 50}% ${scene.imageSettings?.vertical ?? 50}%`, filter: `saturate(${scene.imageSettings?.saturation ?? 1.2}) brightness(${scene.imageSettings?.brightness ?? 1}) contrast(1.06)`, ...imageStyle }} /> : <Img src={scene.imageUrl} alt={scene.image.filename} style={{ width: "100%", height: "100%", objectFit: scene.imageSettings?.fit || "cover", objectPosition: `${scene.imageSettings?.horizontal ?? 50}% ${scene.imageSettings?.vertical ?? 50}%`, filter: `saturate(${scene.imageSettings?.saturation ?? 1.2}) brightness(${scene.imageSettings?.brightness ?? 1}) contrast(1.06)`, ...imageStyle }} />}
      <AbsoluteFill style={{ background: `radial-gradient(ellipse at ${glowX}% ${glowY}%, rgba(255, 184, 76, .22), transparent 42%), radial-gradient(ellipse at ${100 - glowX}% ${100 - glowY}%, rgba(91, 105, 255, .16), transparent 46%), linear-gradient(180deg, rgba(13, 17, 48, .08), transparent 30%, transparent 62%, rgba(0,0,0,.48))`, mixBlendMode: "screen", pointerEvents: "none" }} />
      <AbsoluteFill style={{ background: "linear-gradient(0deg, rgba(0,0,0,.24), transparent 42%)", pointerEvents: "none" }} />
      <AtmosphereEffect effect={scene.atmosphere} settings={scene.atmosphereSettings} />
      <Subtitle cues={scene.captionCues} settings={scene.subtitleStyle} frame={frame} fps={fps} width={width} height={height} />
    </AbsoluteFill>
  </TransitionIn>;
};
