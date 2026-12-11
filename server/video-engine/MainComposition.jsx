import { AbsoluteFill, Sequence, useCurrentFrame, useVideoConfig } from "remotion";
import { Scene } from "./Scene";
import { AudioTrack } from "./AudioTrack";
import { Watermark } from "./Watermark";

export const MainComposition = ({ scenes, audioUrl, musicUrl, musicVolume = 0.2, watermarkText = "Bhakti Aradhna", watermarkSettings = {}, progressBarSettings = {} }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const percent = Math.max(0, Math.min(100, (frame / Math.max(1, durationInFrames - 1)) * 100));
  const bar = { enabled: progressBarSettings.enabled !== false, position: progressBarSettings.position === "bottom" ? "bottom" : "top", margin: Number(progressBarSettings.margin ?? 48), padding: Number(progressBarSettings.padding ?? 48), height: Number(progressBarSettings.height ?? 12), color: progressBarSettings.color || "#a78bfa", accentColor: progressBarSettings.accentColor || "#22d3ee" };
  return <AbsoluteFill style={{ backgroundColor: "#000" }}>
  {scenes.map((scene) => <Sequence key={scene.id} from={scene.startFrame} durationInFrames={scene.durationInFrames} layout="none" name={`Scene ${scene.order + 1}`}>
    <Scene scene={scene} />
  </Sequence>)}
  <AudioTrack src={audioUrl} />
  <AudioTrack src={musicUrl} volume={musicVolume} loop />
  {bar.enabled && <div style={{ position: "absolute", zIndex: 30, left: Math.max(0, Math.min(240, bar.padding)), right: Math.max(0, Math.min(240, bar.padding)), [bar.position]: Math.max(0, Math.min(160, bar.margin)), height: Math.max(4, Math.min(32, bar.height)), borderRadius: 999, overflow: "hidden", background: "rgba(8, 10, 22, .68)", border: "1px solid rgba(255,255,255,.2)", boxShadow: "0 0 22px rgba(129, 95, 255, .38), 0 3px 16px rgba(0,0,0,.4)" }}><div style={{ width: `${percent}%`, height: "100%", borderRadius: 999, background: `linear-gradient(90deg, ${bar.color}, ${bar.accentColor})`, boxShadow: "0 0 18px rgba(255,255,255,.45)", transition: "none" }} /><div style={{ position: "absolute", inset: 1, borderRadius: 999, background: "linear-gradient(180deg, rgba(255,255,255,.32), transparent 55%)", pointerEvents: "none" }} /></div>}
  <Watermark text={watermarkText} settings={watermarkSettings} />
</AbsoluteFill>;
};
