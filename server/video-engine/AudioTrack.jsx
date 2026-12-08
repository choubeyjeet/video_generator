import { Audio } from "@remotion/media";

export const AudioTrack = ({ src }) => src ? <Audio src={src} /> : null;
