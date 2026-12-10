import { forwardRef, useState } from "react";
import { AlertTriangle, AudioLines } from "lucide-react";

const formatTime = (seconds) => {
  if (!Number.isFinite(seconds) || seconds < 0) return "—";
  const mins = Math.floor(seconds / 60); const secs = Math.floor(seconds % 60);
  return `${mins}:${String(secs).padStart(2, "0")}`;
};

const AudioTrack = forwardRef(function AudioTrack({ audio, totalDuration, onAudioDuration }, ref) {
  const [audioDuration, setAudioDuration] = useState(null);
  const difference = audioDuration === null ? null : Math.abs(audioDuration - totalDuration);
  const mismatch = difference !== null && difference > Math.max(2, totalDuration * 0.05);
  return <section className="rounded-2xl border border-white/10 bg-[#151823] p-5">
    <h2 className="mb-4 flex items-center gap-2 font-semibold text-white"><AudioLines size={17} className="text-indigo-300" /> Narration track</h2>
    <p className="mb-3 truncate text-sm text-slate-300" title={audio.filename}>{audio.filename}</p>
    <audio ref={ref} controls preload="metadata" src={audio.url} onLoadedMetadata={(event) => { const duration = Number.isFinite(event.currentTarget.duration) ? event.currentTarget.duration : null; setAudioDuration(duration); onAudioDuration?.(duration); }} className="h-10 w-full" />
    <div className="mt-4 grid grid-cols-2 gap-3"><div className="rounded-lg bg-[#0B0D14] p-3"><p className="text-[11px] text-slate-500">Audio duration</p><p className="mt-1 text-sm font-medium text-white">{formatTime(audioDuration)}</p></div><div className="rounded-lg bg-[#0B0D14] p-3"><p className="text-[11px] text-slate-500">Video duration</p><p className="mt-1 text-sm font-medium text-white">{formatTime(totalDuration)}</p></div></div>
    {mismatch && <p className="mt-3 flex items-start gap-2 text-xs leading-5 text-amber-300"><AlertTriangle size={15} className="mt-0.5 shrink-0" />Audio and video durations differ by {formatTime(difference)}. Adjust scene timing to align them; the narration remains unchanged.</p>}
  </section>;
});

export default AudioTrack;
