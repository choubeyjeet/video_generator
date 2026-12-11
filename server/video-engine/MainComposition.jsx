import { AbsoluteFill, Sequence } from "remotion";
import { Scene } from "./Scene";
import { AudioTrack } from "./AudioTrack";
import { Watermark } from "./Watermark";

export const MainComposition = ({ scenes, audioUrl, musicUrl, musicVolume = 0.2, watermarkText = "Bhakti Aradhna", watermarkSettings = {} }) => <AbsoluteFill style={{ backgroundColor: "#000" }}>
  {scenes.map((scene) => <Sequence key={scene.id} from={scene.startFrame} durationInFrames={scene.durationInFrames} layout="none" name={`Scene ${scene.order + 1}`}>
    <Scene scene={scene} />
  </Sequence>)}
  <AudioTrack src={audioUrl} />
  <AudioTrack src={musicUrl} volume={musicVolume} loop />
  <Watermark text={watermarkText} settings={watermarkSettings} />
</AbsoluteFill>;
