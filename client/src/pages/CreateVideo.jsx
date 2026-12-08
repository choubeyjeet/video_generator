import { useEffect, useState } from "react";
import { AlertCircle, ArrowRight, FileText, ImagePlus, LoaderCircle, Tags, UploadCloud } from "lucide-react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import ScriptEditor from "../components/ScriptEditor";
import AudioUploader from "../components/AudioUploader";
import ImageUploader from "../components/ImageUploader";
import TagInput from "../components/TagInput";
import { getVideoTags, uploadVideoAssets } from "../services/videoService";

export default function CreateVideo() {
  const navigate = useNavigate();
  const [script, setScript] = useState("");
  const [title, setTitle] = useState("");
  const [tags, setTags] = useState([]);
  const [tagInput, setTagInput] = useState("");
  const [tagSuggestions, setTagSuggestions] = useState([]);
  const [audio, setAudio] = useState(null);
  const [images, setImages] = useState([]);
  const [thumbnail, setThumbnail] = useState(null);
  const [thumbnailPreview, setThumbnailPreview] = useState("");
  const [audioError, setAudioError] = useState("");
  const [imageError, setImageError] = useState("");
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const canContinue = Boolean(title.trim() && title.trim().length <= 120 && script.trim() && audio && images.length);

  useEffect(() => {
    getVideoTags().then(setTagSuggestions).catch(() => setTagSuggestions([]));
  }, []);
  useEffect(() => {
    if (!thumbnail) { setThumbnailPreview(""); return undefined; }
    const url = URL.createObjectURL(thumbnail);
    setThumbnailPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [thumbnail]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!canContinue || uploading) return;
    setUploading(true); setError(""); setProgress(0);
    try {
      const project = await uploadVideoAssets({ title: title.trim(), tags, script: script.trim(), audio, images, thumbnail }, setProgress);
      toast.success("Project uploaded successfully.");
      navigate(`/video/${project.projectId}`, { state: { project } });
    } catch (uploadError) { toast.error(uploadError.message || "Upload failed. Please try again."); setError(uploadError.message || "Upload failed. Please try again."); }
    finally { setUploading(false); }
  };

  return <main className="mx-auto w-full max-w-5xl p-6 md:p-9 lg:p-11">
    <header className="mb-9"><span className="text-[11px] font-semibold tracking-[0.18em] text-indigo-400">NEW PROJECT</span><h1 className="mt-2 text-[30px] font-bold tracking-tight text-white">Create a video</h1><p className="mt-2 text-sm text-slate-400">Add your narration, story images, and complete script to get started.</p></header>
    <form onSubmit={handleSubmit} className="space-y-6">
      <section className="rounded-xl border border-white/10 bg-[#151823] p-5 shadow-sm md:p-6">
        <div className="mb-3 flex items-center gap-3"><span className="grid size-10 place-items-center rounded-lg bg-indigo-500/10 text-indigo-300"><FileText size={19} /></span><div><label htmlFor="project-title" className="font-semibold text-white">Project title</label><p className="text-xs text-slate-500">Give your video a clear name so you can find it later.</p></div></div>
        <input id="project-title" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} required disabled={uploading} placeholder="e.g. 7 surprising facts about space" className="w-full rounded-lg border border-white/10 bg-[#0B0D14] px-4 py-3 text-sm text-white outline-none placeholder:text-slate-600 focus:border-indigo-500 disabled:opacity-60" />
        <div className="mt-2 flex justify-between text-xs"><span className={title.length > 120 ? "text-red-300" : "text-slate-500"}>{title.length > 120 ? "Title is too long" : "Required"}</span><span className="text-slate-500">{title.length}/120</span></div>
      </section>
      <section className="rounded-xl border border-white/10 bg-[#151823] p-5 shadow-sm md:p-6">
        <div className="mb-3 flex items-center gap-3"><span className="grid size-10 place-items-center rounded-lg bg-indigo-500/10 text-indigo-300"><Tags size={19} /></span><div><h2 className="font-semibold text-white">Video tags</h2><p className="text-xs text-slate-500">Help organize your videos and find them quickly later.</p></div></div>
        <TagInput tags={tags} value={tagInput} suggestions={tagSuggestions} onChange={setTags} onValueChange={setTagInput} disabled={uploading} />
      </section>
      <section className="rounded-xl border border-white/10 bg-[#151823] p-5 shadow-sm md:p-6">
        <div className="mb-3 flex items-center gap-3"><span className="grid size-10 place-items-center rounded-lg bg-indigo-500/10 text-indigo-300"><ImagePlus size={19} /></span><div><h2 className="font-semibold text-white">Video thumbnail <span className="font-normal text-slate-500">(optional)</span></h2><p className="text-xs text-slate-500">Choose the cover image used for this project and future publishing.</p></div></div>
        <label className="flex cursor-pointer items-center gap-4 rounded-lg border border-dashed border-white/15 bg-[#0B0D14] p-4 transition hover:border-indigo-400/50">
          <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-lg bg-[#151823]">{thumbnailPreview ? <img src={thumbnailPreview} alt="Thumbnail preview" className="h-full w-full object-cover" /> : <ImagePlus className="text-indigo-300" size={24} />}</div>
          <div><p className="text-sm font-medium text-white">{thumbnail ? thumbnail.name : "Upload a thumbnail"}</p><p className="mt-1 text-xs text-slate-500">JPG, PNG, or WEBP · maximum 5 MB</p><input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={uploading} onChange={(event) => setThumbnail(event.target.files?.[0] || null)} /></div>
        </label>
      </section>
      <ScriptEditor value={script} onChange={setScript} disabled={uploading} />
      <div className="grid gap-5 lg:grid-cols-2"><AudioUploader file={audio} onChange={setAudio} disabled={uploading} error={audioError} onError={setAudioError} /><ImageUploader files={images} onChange={setImages} disabled={uploading} error={imageError} onError={setImageError} /></div>
      {error && <div role="alert" className="flex items-start gap-3 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300"><AlertCircle size={18} className="mt-0.5 shrink-0" />{error}</div>}
      {uploading && <div className="rounded-xl border border-white/10 bg-[#151823] p-4"><div className="mb-2 flex justify-between text-xs text-slate-300"><span>Uploading your assets…</span><span>{progress}%</span></div><div className="h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-indigo-500 transition-[width]" style={{ width: `${progress}%` }} /></div></div>}
      <footer className="flex flex-col-reverse items-stretch justify-between gap-4 border-t border-white/5 pt-6 sm:flex-row sm:items-center"><p className="text-xs text-slate-500">{!canContinue ? "Add a title, script, one audio file, and at least one image to continue." : "Your images will be kept in the order shown."}</p><button type="submit" disabled={!canContinue || uploading} className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-950/20 transition hover:-translate-y-0.5 hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50">{uploading ? <><LoaderCircle size={18} className="animate-spin" /> Uploading {progress}%</> : <> <UploadCloud size={18} /> Continue to Scene Editor <ArrowRight size={17} /></>}</button></footer>
    </form>
  </main>;
}
