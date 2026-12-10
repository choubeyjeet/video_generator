import { useEffect, useState } from "react";
import { AudioLines, FileAudio2, Trash2, Upload } from "lucide-react";

const MAX_SIZE = 50 * 1024 * 1024;
const ACCEPTED = /\.(mp3|wav|m4a)$/i;
const formatSize = (bytes) => bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(0)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

export default function AudioUploader({ file, onChange, disabled = false, error, onError, title = "Narration audio", description = "One complete audio file · MP3, WAV, M4A · max 50 MB" }) {
  const [preview, setPreview] = useState("");
  useEffect(() => {
    if (!file) { setPreview(""); return undefined; }
    const url = URL.createObjectURL(file); setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const chooseFile = (candidate) => {
    if (!candidate) return;
    if (!ACCEPTED.test(candidate.name) || !["audio/mpeg", "audio/mp3", "audio/wav", "audio/x-wav", "audio/mp4", "audio/x-m4a"].includes(candidate.type)) return onError("Choose an MP3, WAV, or M4A audio file.");
    if (candidate.size > MAX_SIZE) return onError("Audio files must be 50 MB or smaller.");
    onError(""); onChange(candidate);
  };
  return <section className="rounded-xl border border-white/10 bg-[#151823] p-5 shadow-sm md:p-6">
    <div className="mb-4 flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-indigo-500/10 text-indigo-300"><AudioLines size={20} /></span><div><h2 className="font-semibold text-white">{title}</h2><p className="text-xs text-slate-500">{description}</p></div></div>
    {!file ? <label className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-white/15 bg-[#0B0D14] px-4 py-8 text-center transition hover:border-indigo-400/60 ${disabled ? "pointer-events-none opacity-60" : ""}`}><Upload className="mb-2 text-slate-400" size={21} /><span className="text-sm font-medium text-slate-200">Choose an audio file</span><span className="mt-1 text-xs text-slate-500">or browse from your device</span><input type="file" accept=".mp3,.wav,.m4a,audio/mpeg,audio/wav,audio/mp4" className="sr-only" disabled={disabled} onChange={(event) => { chooseFile(event.target.files?.[0]); event.target.value = ""; }} /></label> : <div className="rounded-xl border border-white/10 bg-[#0B0D14] p-4"><div className="mb-3 flex items-center gap-3"><FileAudio2 size={20} className="shrink-0 text-indigo-300" /><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-white">{file.name}</p><p className="text-xs text-slate-500">{formatSize(file.size)}</p></div><button type="button" onClick={() => onChange(null)} disabled={disabled} aria-label="Remove audio" className="rounded-lg p-2 text-slate-400 hover:bg-red-500/10 hover:text-red-300 disabled:opacity-50"><Trash2 size={17} /></button></div><audio controls preload="metadata" src={preview} className="h-10 w-full" /></div>}
    {error && <p role="alert" className="mt-3 text-sm text-red-300">{error}</p>}
  </section>;
}
