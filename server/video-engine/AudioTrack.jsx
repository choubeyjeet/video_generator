import { Audio } from "@remotion/media";

export const AudioTrack = ({ src, volume = 1, loop = false }) => src ? <Audio src={src} volume={volume} loop={loop} /> : null;
