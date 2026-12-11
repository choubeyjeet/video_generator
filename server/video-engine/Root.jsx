import { Composition } from "remotion";
import { MainComposition } from "./MainComposition";

export const Root = () => <Composition
  id="AutoShorts"
  component={MainComposition}
  width={1080}
  height={1920}
  fps={30}
  durationInFrames={30}
  defaultProps={{ width: 1080, height: 1920, scenes: [], audioUrl: "", musicUrl: "", musicVolume: 0.2, watermarkText: "Bhakti Aradhna", watermarkSettings: {}, progressBarSettings: {}, durationInFrames: 30, fps: 30 }}
  calculateMetadata={({ props }) => ({
    width: props.width || 1080,
    height: props.height || 1920,
    fps: 30,
    durationInFrames: Math.max(1, props.durationInFrames || 30),
  })}
/>;
