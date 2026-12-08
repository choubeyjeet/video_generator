import { useState } from "react";
import { AlertCircle, ArrowRight, LoaderCircle, UploadCloud } from "lucide-react";
import { useNavigate } from "react-router-dom";
import ScriptEditor from "../components/ScriptEditor";
import AudioUploader from "../components/AudioUploader";
import ImageUploader from "../components/ImageUploader";
import { uploadVideoAssets } from "../services/videoService";

export default function CreateVideo() {
  const navigate = useNavigate();
  const [script, setScript] = useState("");
  const [audio, setAudio] = useState(null);
  const [images, setImages] = useState([]);
  const [audioError, setAudioError] = useState("");
  const [imageError, setImageError] = useState("");
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const canContinue = Boolean(script.trim() && audio && images.length);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!canContinue || uploading) return;
    setUploading(true); setError(""); setProgress(0);
    try {
      const project = await uploadVideoAssets({ script: script.trim(), audio, images }, setProgress);
      navigate(`/video/${project.projectId}`, { state: { project } });
    } catch (uploadError) { setError(uploadError.message || "Upload failed. Please try again."); }
    finally { setUploading(false); }
  };

  return <main className="mx-auto w-full max-w-5xl p-5 md:p-8 lg:p-10">
    <header className="mb-8"><span className="text-sm font-medium tracking-wide text-indigo-400">NEW PROJECT</span><h1 className="mt-2 text-3xl font-bold text-white">Create a video</h1><p className="mt-2 text-slate-400">Add your narration, story images, and complete script to get started.</p></header>
    <form onSubmit={handleSubmit} className="space-y-5">
      <ScriptEditor value={script} onChange={setScript} disabled={uploading} />
      <div className="grid gap-5 lg:grid-cols-2"><AudioUploader file={audio} onChange={setAudio} disabled={uploading} error={audioError} onError={setAudioError} /><ImageUploader files={images} onChange={setImages} disabled={uploading} error={imageError} onError={setImageError} /></div>
      {error && <div role="alert" className="flex items-start gap-3 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300"><AlertCircle size={18} className="mt-0.5 shrink-0" />{error}</div>}
      {uploading && <div className="rounded-xl border border-white/10 bg-[#151823] p-4"><div className="mb-2 flex justify-between text-xs text-slate-300"><span>Uploading your assets…</span><span>{progress}%</span></div><div className="h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-indigo-500 transition-[width]" style={{ width: `${progress}%` }} /></div></div>}
      <footer className="flex flex-col-reverse items-stretch justify-between gap-4 border-t border-white/5 pt-5 sm:flex-row sm:items-center"><p className="text-xs text-slate-500">{!canContinue ? "Add a script, one audio file, and at least one image to continue." : "Your images will be kept in the order shown."}</p><button type="submit" disabled={!canContinue || uploading} className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50">{uploading ? <><LoaderCircle size={18} className="animate-spin" /> Uploading {progress}%</> : <> <UploadCloud size={18} /> Continue to Scene Editor <ArrowRight size={17} /></>}</button></footer>
    </form>
  </main>;
}
