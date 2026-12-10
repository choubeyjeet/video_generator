import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { AlertCircle, ArrowDownToLine, ArrowLeft, CalendarClock, CheckCircle2, Clapperboard, LoaderCircle, Play, RefreshCw, SlidersHorizontal, Upload } from "lucide-react";
import { Link, useLocation, useParams } from "react-router-dom";
import { getVideoGenerationResult, getVideoGenerationStatus, getVideoProject, saveVideoPublication, startVideoGeneration, streamVideoGeneration, uploadYoutubeVideo } from "../services/videoService";
import { formatDuration, projectTitle } from "../components/ProjectCard";

const activeStatuses = new Set(["queued", "analyzing", "generating", "bundling", "rendering", "validating"]);

const thumbnailAsJpeg = async (blob) => {
  const image = await createImageBitmap(blob);
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  canvas.getContext("2d").drawImage(image, 0, 0);
  image.close();
  const jpeg = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
  if (!jpeg) throw new Error("Could not prepare the thumbnail.");
  return new File([jpeg], "thumbnail.jpg", { type: "image/jpeg" });
};

function PublishDialog({ project, resultUrl, onClose, onPublished }) {
  const [schedule, setSchedule] = useState(false);
  const [privacyStatus, setPrivacyStatus] = useState("public");
  const [publishAt, setPublishAt] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [minimumPublishAt] = useState(() => new Date(Date.now() + 60_000).toISOString().slice(0, 16));
  const title = projectTitle(project.script, project.title);
  const submit = async (event) => {
    event.preventDefault();
    if (schedule && !publishAt) { setError("Choose a future date and time."); return; }
    setBusy(true); setError("");
    try {
      const response = await fetch(resultUrl);
      if (!response.ok) throw new Error("Could not read the generated video.");
      const blob = await response.blob();
      const file = new File([blob], `${title.replace(/[^a-z0-9-_]+/gi, "-").slice(0, 80) || "video"}.mp4`, { type: "video/mp4" });
      let thumbnail = null;
      if (project.thumbnail?.url) {
        try {
          const thumbnailResponse = await fetch(project.thumbnail.url);
          if (thumbnailResponse.ok) {
            const thumbnailBlob = await thumbnailResponse.blob();
            thumbnail = await thumbnailAsJpeg(thumbnailBlob);
          }
        } catch {
          // Publishing can continue without the optional project thumbnail.
        }
      }
      const selectedPrivacy = schedule ? "private" : privacyStatus;
      const result = await uploadYoutubeVideo({ file, thumbnail, title, description: project.script.slice(0, 5000), tags: project.tags || [], privacyStatus: selectedPrivacy, publishAt: schedule ? publishAt : "" });
      await saveVideoPublication(project.projectId, { videoId: result.videoId, url: result.url, privacyStatus: selectedPrivacy, publishAt: result.publishAt });
      onPublished(result);
    } catch (publishError) { toast.error(publishError.message || "Could not publish the video."); setError(publishError.message || "Could not publish the video."); }
    finally { setBusy(false); }
  };
  return <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/65 p-5 backdrop-blur-sm"><div role="dialog" aria-modal="true" className="my-auto w-full max-w-md rounded-2xl border border-white/10 bg-[#171927] p-6 shadow-2xl"><div className="flex items-start justify-between"><div><h2 className="text-lg font-semibold text-white">Publish to YouTube</h2><p className="mt-1 text-sm text-slate-400">Publish this generated video directly to your connected channel.</p></div><button type="button" onClick={onClose} disabled={busy} className="text-slate-500 hover:text-white disabled:opacity-40" aria-label="Close dialog">×</button></div><div className="mt-5 rounded-xl border border-white/10 bg-[#10111B] p-4"><p className="truncate text-sm font-medium text-white">{title}</p><p className="mt-1 text-xs text-slate-500">{project.tags?.length || 0} tags · generated MP4</p></div><form onSubmit={submit} className="mt-5 grid gap-4"><label className="text-xs font-medium text-slate-300">Visibility<select value={schedule ? "private" : privacyStatus} onChange={(event) => setPrivacyStatus(event.target.value)} disabled={busy || schedule} className="mt-2 w-full rounded-lg border border-white/10 bg-[#10111B] px-3 py-2.5 text-sm text-white outline-none focus:border-indigo-500 disabled:opacity-60"><option value="public">Public</option><option value="unlisted">Unlisted</option><option value="private">Private</option></select></label><label className="flex items-center gap-2 text-sm text-slate-300"><input type="checkbox" checked={schedule} onChange={(event) => setSchedule(event.target.checked)} disabled={busy} className="size-4 accent-indigo-500" />Schedule publication</label>{schedule && <label className="text-xs font-medium text-slate-300">Publish at<input type="datetime-local" value={publishAt} min={minimumPublishAt} onChange={(event) => setPublishAt(event.target.value)} className="mt-2 w-full rounded-lg border border-white/10 bg-[#10111B] px-3 py-2.5 text-sm text-white outline-none focus:border-indigo-500" /><span className="mt-1 block font-normal text-slate-500">YouTube will keep it private until this time.</span></label>}{error && <p className="rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-xs text-red-200">{error}</p>}<div className="mt-2 flex justify-end gap-3"><button type="button" onClick={onClose} disabled={busy} className="rounded-lg border border-white/10 px-4 py-2.5 text-sm text-slate-300 disabled:opacity-40">Cancel</button><button type="submit" disabled={busy} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50">{busy ? <><LoaderCircle size={16} className="animate-spin" />Publishing…</> : schedule ? <><CalendarClock size={16} />Schedule</> : <><Upload size={16} />Publish now</>}</button></div></form></div></div>;
}

export default function VideoGeneration() {
  const { projectId } = useParams();
  const location = useLocation();
  const autoDownload = location.state?.autoDownload === true;
  const [project, setProject] = useState(null);
  const [generation, setGeneration] = useState(null);
  const [resultUrl, setResultUrl] = useState("");
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");
  const [showPublish, setShowPublish] = useState(false);
  const [downloadStarted, setDownloadStarted] = useState(false);
  const generationIsActive = Boolean(generation && activeStatuses.has(generation.status));

  useEffect(() => {
    let mounted = true;
    setLoading(true); setError(""); setProject(null); setGeneration(null); setResultUrl("");
    Promise.all([getVideoProject(projectId), getVideoGenerationStatus(projectId)])
      .then(async ([loadedProject, loadedStatus]) => {
        if (!mounted) return;
        setProject(loadedProject);
        let status = loadedStatus;
        if (status?.status === "failed" && status.error?.includes("server restarted before this render completed")) {
          try {
            status = await startVideoGeneration(projectId);
          } catch (retryError) {
            status = { ...status, message: "Could not resume the interrupted render.", error: retryError.message || "Could not restart video generation." };
          }
        }
        if (!mounted) return;
        setGeneration(status);
        if (status?.status === "completed") {
          try { const result = await getVideoGenerationResult(projectId); if (mounted) setResultUrl(result.url); }
          catch (resultError) { if (mounted) setError(resultError.message); }
        }
      })
      .catch((loadError) => { if (mounted) setError(loadError.message || "Could not load this project."); })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, [projectId]);

  useEffect(() => {
    if (!generationIsActive) return undefined;
    let mounted = true;
    const closeStream = streamVideoGeneration(projectId, {
      onStatus: async (status) => {
        if (!mounted || !status) return;
        setGeneration(status);
        if (status.status === "completed") {
          try {
            const result = await getVideoGenerationResult(projectId);
            if (mounted) setResultUrl(result.url);
          } catch (resultError) {
            if (mounted) setError(resultError.message || "Could not load the rendered video.");
          }
        }
      },
      onError: (streamError) => {
        if (mounted) setError(streamError.message || "Could not monitor render progress.");
      },
    });
    return () => { mounted = false; closeStream(); };
  }, [generationIsActive, projectId]);

  useEffect(() => {
    if (!autoDownload || !resultUrl || downloadStarted || !project) return;
    const download = document.createElement("a");
    download.href = resultUrl;
    download.download = `${projectTitle(project.script, project.title).replace(/[^a-z0-9-_]+/gi, "-").slice(0, 80) || "video"}.mp4`;
    document.body.appendChild(download);
    download.click();
    download.remove();
    setDownloadStarted(true);
    toast.success("Video exported and download started.");
  }, [autoDownload, downloadStarted, project, resultUrl]);

  const generate = async () => {
    setStarting(true); setError(""); setResultUrl("");
    try { setGeneration(await startVideoGeneration(projectId)); toast.success("Video generation started."); }
    catch (startError) { toast.error(startError.message || "Could not start video generation."); setError(startError.message || "Could not start video generation."); }
    finally { setStarting(false); }
  };
  const handlePublished = (result) => {
    setShowPublish(false);
    setProject((current) => current ? { ...current, publicationStatus: result.publishAt ? "scheduled" : "published", youtube: { videoId: result.videoId, url: result.url, privacyStatus: result.privacyStatus, publishAt: result.publishAt || null } } : current);
    toast.success(result.publishAt ? "Video scheduled successfully." : "Video successfully published.");
  };

  if (loading) return <main className="mx-auto max-w-5xl p-8 text-sm text-slate-400"><LoaderCircle className="mr-2 inline animate-spin" size={16} />Loading project…</main>;
  if (error && !project) return <main className="mx-auto max-w-3xl p-5 md:p-10"><div role="alert" className="rounded-2xl border border-red-500/20 bg-red-500/10 p-5 text-sm text-red-200"><AlertCircle className="mr-2 inline" size={17} />{error}</div><Link to="/projects" className="mt-5 inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white"><ArrowLeft size={16} />Back to projects</Link></main>;

  const isActive = generation && activeStatuses.has(generation.status);
  const completed = generation?.status === "completed" && resultUrl;
  const failed = generation?.status === "failed";
  const generated = project.generated;
  const isLongVideo = project.videoType === "long";
  const frameSize = isLongVideo ? "1920 × 1080" : "1080 × 1920";
  return <main className="mx-auto w-full max-w-6xl p-5 md:p-8 lg:p-10">
    <header className="mb-7 flex flex-wrap items-center justify-between gap-4"><div><Link to="/projects" className="mb-3 inline-flex items-center gap-2 text-xs text-slate-500 hover:text-white"><ArrowLeft size={14} />Projects</Link><span className="block text-xs font-medium tracking-wide text-indigo-400">VIDEO GENERATION</span><h1 className="mt-1 text-2xl font-bold text-white md:text-3xl">{projectTitle(project.script)}</h1><p className="mt-2 text-sm text-slate-400">{project.images.length} ordered images · {generation?.duration || generated?.duration ? `${formatDuration(generation?.duration || generated?.duration)} narration` : project.audio.filename}</p></div><Link to={`/scene-editor/${projectId}`} className="inline-flex items-center gap-2 rounded-xl border border-white/10 px-4 py-2.5 text-sm text-slate-300 hover:border-indigo-400/40 hover:text-white"><SlidersHorizontal size={16} />Advanced scene editor</Link></header>

    {error && project && <div role="alert" className="mb-5 flex items-start gap-2 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-200"><AlertCircle size={17} className="mt-0.5 shrink-0" />{error}</div>}
    {completed ? <section className="overflow-hidden rounded-2xl border border-emerald-500/20 bg-[#151823] p-5 md:p-7"><div className="mb-5 flex flex-wrap items-center justify-between gap-3"><h2 className="flex items-center gap-2 text-lg font-semibold text-white"><CheckCircle2 className="text-emerald-400" size={20} />Your video is ready</h2><div className="flex flex-wrap gap-2">{project.publicationStatus !== "published" && <button type="button" onClick={() => setShowPublish(true)} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"><Upload size={16} />Publish to YouTube</button>}<a href={resultUrl} download className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500"><ArrowDownToLine size={16} />Download MP4</a><button type="button" onClick={generate} disabled={starting} className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-4 py-2 text-sm text-slate-300 hover:bg-white/5 disabled:opacity-50"><RefreshCw size={15} />Regenerate</button></div></div>{generation.warnings?.length > 0 && <div role="status" className="mb-5 rounded-xl border border-amber-400/20 bg-amber-400/5 p-4 text-sm text-amber-200"><p className="mb-2 font-medium">Please review the subtitle timing</p><ul className="list-inside list-disc space-y-1 text-xs leading-5">{generation.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul></div>}<video src={resultUrl} controls playsInline className={`mx-auto max-h-[75vh] w-full ${isLongVideo ? "max-w-[960px]" : "max-w-[390px]"} rounded-xl bg-black`} /><p className="mt-4 text-center text-xs text-slate-500">{frameSize} · 30 FPS · {formatDuration(generation.duration || project.generated?.duration || project.generatedVideo?.duration)}</p></section> : <section className="grid items-start gap-6 lg:grid-cols-[minmax(260px,0.75fr)_minmax(0,1.25fr)]">
      <div className="rounded-2xl border border-white/10 bg-[#151823] p-5 md:p-6"><div className="mb-5 flex items-center gap-3"><div className="grid size-11 place-items-center rounded-xl bg-indigo-500/10 text-indigo-300"><Clapperboard size={21} /></div><div><h2 className="font-semibold text-white">Automatic video</h2><p className="text-xs text-slate-500">Narration-led scene timing</p></div></div><p className="text-sm leading-6 text-slate-400">We’ll analyze your narration locally, align your script for subtitles, use images in their uploaded order, then render a {isLongVideo ? "landscape" : "vertical"} MP4 at {frameSize}. Your narration remains one continuous audio track.</p><button type="button" onClick={generate} disabled={starting || isActive} className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3.5 font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50">{starting || isActive ? <><LoaderCircle size={18} className="animate-spin" />{generation?.message || "Starting…"}</> : <><Play size={17} fill="currentColor" />{failed ? "Try Again" : "Generate My Video"}</>}</button><p className="mt-3 text-center text-xs text-slate-500">Speech recognition runs locally with Faster-Whisper. No paid AI API is used.</p></div>
      <div className="rounded-2xl border border-white/10 bg-[#151823] p-5 md:p-6">{isActive ? <><div className="mb-4 flex items-center justify-between"><h2 className="font-semibold text-white">{generation.message}</h2><span className="text-sm font-semibold text-indigo-300">{generation.progress}%</span></div><div className="h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-indigo-500 transition-[width] duration-500" style={{ width: `${generation.progress}%` }} /></div><div className="mt-6 space-y-3 text-sm">{["Analyzing narration", "Aligning script and scenes", "Rendering MP4", "Validating output"].map((step, index) => <p key={step} className={`flex items-center gap-2 ${generation.progress >= [4, 28, 46, 98][index] ? "text-slate-200" : "text-slate-600"}`}><span className={`size-1.5 rounded-full ${generation.progress >= [4, 28, 46, 98][index] ? "bg-indigo-400" : "bg-slate-700"}`} />{step}</p>)}</div></> : failed ? <div role="alert" className="rounded-xl border border-red-500/20 bg-red-500/10 p-4"><h2 className="font-semibold text-red-200">Generation failed</h2><p className="mt-2 text-sm leading-6 text-red-200/80">{generation.error}</p><p className="mt-3 text-xs text-slate-400">Fix the reported issue, then try again. Existing project assets and edits are preserved.</p></div> : <><div className="mb-4 flex items-center gap-2"><Clapperboard size={17} className="text-indigo-300" /><h2 className="font-semibold text-white">Ready to generate</h2></div><div className="grid grid-cols-2 gap-3">{project.images.slice(0, 4).map((image, index) => <figure key={image.storedFilename} className="relative overflow-hidden rounded-lg bg-black"><img src={image.url} alt={image.filename} className={`${isLongVideo ? "aspect-video" : "aspect-[9/16]"} w-full object-cover`} /><figcaption className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 p-2 text-xs text-white">Image {index + 1}</figcaption></figure>)}</div><p className="mt-4 text-xs text-slate-500">{project.images.length} images will follow the uploaded order. Script: {project.script.length.toLocaleString()} characters.</p></>}</div>
    </section>}
    {showPublish && <PublishDialog project={project} resultUrl={resultUrl} onClose={() => setShowPublish(false)} onPublished={handlePublished} />}
  </main>;
}
