import { AbsoluteFill, Sequence } from "remotion";
import { Scene } from "./Scene";
import { AudioTrack } from "./AudioTrack";

export const MainComposition = ({ scenes, audioUrl }) => <AbsoluteFill style={{ backgroundColor: "#000" }}>
  {scenes.map((scene) => <Sequence key={scene.id} from={scene.startFrame} durationInFrames={scene.durationInFrames} layout="none" name={`Scene ${scene.order + 1}`}>
    <Scene scene={scene} />
  </Sequence>)}
  <AudioTrack src={audioUrl} />
</AbsoluteFill>;
