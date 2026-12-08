import { useEffect, useRef, useState } from "react";
import { AlertCircle, ArrowDownToLine, ArrowLeft, CheckCircle2, Clapperboard, LoaderCircle, Play, RefreshCw, SlidersHorizontal } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { getVideoGenerationResult, getVideoGenerationStatus, getVideoProject, startVideoGeneration } from "../services/videoService";
import { formatDuration, projectTitle } from "../components/ProjectCard";

const activeStatuses = new Set(["queued", "analyzing", "generating", "bundling", "rendering", "validating"]);

export default function VideoGeneration() {
  const { projectId } = useParams();
  const [project, setProject] = useState(null);
  const [generation, setGeneration] = useState(null);
  const [resultUrl, setResultUrl] = useState("");
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");
  const pollingRef = useRef(false);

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
    if (!generation || !activeStatuses.has(generation.status)) return undefined;
    let mounted = true;
    const poll = async () => {
      if (pollingRef.current) return;
      pollingRef.current = true;
      try {
        const status = await getVideoGenerationStatus(projectId);
        if (!mounted || !status) return;
        setGeneration(status);
        if (status.status === "completed") {
          const result = await getVideoGenerationResult(projectId);
          if (mounted) setResultUrl(result.url);
        }
      } catch (pollError) { if (mounted) setError(pollError.message || "Could not check render progress."); }
      finally { pollingRef.current = false; }
    };
    const interval = window.setInterval(poll, 1500);
    return () => { mounted = false; window.clearInterval(interval); };
  }, [generation, projectId]);

  const generate = async () => {
    setStarting(true); setError(""); setResultUrl("");
    try { setGeneration(await startVideoGeneration(projectId)); }
    catch (startError) { setError(startError.message || "Could not start video generation."); }
    finally { setStarting(false); }
  };

  if (loading) return <main className="mx-auto max-w-5xl p-8 text-sm text-slate-400"><LoaderCircle className="mr-2 inline animate-spin" size={16} />Loading project…</main>;
  if (error && !project) return <main className="mx-auto max-w-3xl p-5 md:p-10"><div role="alert" className="rounded-2xl border border-red-500/20 bg-red-500/10 p-5 text-sm text-red-200"><AlertCircle className="mr-2 inline" size={17} />{error}</div><Link to="/projects" className="mt-5 inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white"><ArrowLeft size={16} />Back to projects</Link></main>;

  const isActive = generation && activeStatuses.has(generation.status);
  const completed = generation?.status === "completed" && resultUrl;
  const failed = generation?.status === "failed";
  const generated = project.generated;
  return <main className="mx-auto w-full max-w-6xl p-5 md:p-8 lg:p-10">
    <header className="mb-7 flex flex-wrap items-center justify-between gap-4"><div><Link to="/projects" className="mb-3 inline-flex items-center gap-2 text-xs text-slate-500 hover:text-white"><ArrowLeft size={14} />Projects</Link><span className="block text-xs font-medium tracking-wide text-indigo-400">VIDEO GENERATION</span><h1 className="mt-1 text-2xl font-bold text-white md:text-3xl">{projectTitle(project.script)}</h1><p className="mt-2 text-sm text-slate-400">{project.images.length} ordered images · {generation?.duration || generated?.duration ? `${formatDuration(generation?.duration || generated?.duration)} narration` : project.audio.filename}</p></div><Link to={`/scene-editor/${projectId}`} className="inline-flex items-center gap-2 rounded-xl border border-white/10 px-4 py-2.5 text-sm text-slate-300 hover:border-indigo-400/40 hover:text-white"><SlidersHorizontal size={16} />Advanced scene editor</Link></header>

    {error && project && <div role="alert" className="mb-5 flex items-start gap-2 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-200"><AlertCircle size={17} className="mt-0.5 shrink-0" />{error}</div>}
    {completed ? <section className="overflow-hidden rounded-2xl border border-emerald-500/20 bg-[#151823] p-5 md:p-7"><div className="mb-5 flex flex-wrap items-center justify-between gap-3"><h2 className="flex items-center gap-2 text-lg font-semibold text-white"><CheckCircle2 className="text-emerald-400" size={20} />Your video is ready</h2><div className="flex gap-2"><a href={resultUrl} download className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500"><ArrowDownToLine size={16} />Download MP4</a><button type="button" onClick={generate} disabled={starting} className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-4 py-2 text-sm text-slate-300 hover:bg-white/5 disabled:opacity-50"><RefreshCw size={15} />Regenerate</button></div></div>{generation.warnings?.length > 0 && <div role="status" className="mb-5 rounded-xl border border-amber-400/20 bg-amber-400/5 p-4 text-sm text-amber-200"><p className="mb-2 font-medium">Please review the subtitle timing</p><ul className="list-inside list-disc space-y-1 text-xs leading-5">{generation.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul></div>}<video src={resultUrl} controls playsInline className="mx-auto max-h-[75vh] w-full max-w-[390px] rounded-xl bg-black" /><p className="mt-4 text-center text-xs text-slate-500">1080 × 1920 · 30 FPS · {formatDuration(generation.duration || project.generated?.duration || project.generatedVideo?.duration)}</p></section> : <section className="grid items-start gap-6 lg:grid-cols-[minmax(260px,0.75fr)_minmax(0,1.25fr)]">
      <div className="rounded-2xl border border-white/10 bg-[#151823] p-5 md:p-6"><div className="mb-5 flex items-center gap-3"><div className="grid size-11 place-items-center rounded-xl bg-indigo-500/10 text-indigo-300"><Clapperboard size={21} /></div><div><h2 className="font-semibold text-white">Automatic video</h2><p className="text-xs text-slate-500">Narration-led scene timing</p></div></div><p className="text-sm leading-6 text-slate-400">We’ll analyze your narration locally, align your script for subtitles, use images in their uploaded order, then render a vertical MP4. Your narration remains one continuous audio track.</p><button type="button" onClick={generate} disabled={starting || isActive} className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3.5 font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50">{starting || isActive ? <><LoaderCircle size={18} className="animate-spin" />{generation?.message || "Starting…"}</> : <><Play size={17} fill="currentColor" />{failed ? "Try Again" : "Generate My Video"}</>}</button><p className="mt-3 text-center text-xs text-slate-500">Speech recognition runs locally with Faster-Whisper. No paid AI API is used.</p></div>
      <div className="rounded-2xl border border-white/10 bg-[#151823] p-5 md:p-6">{isActive ? <><div className="mb-4 flex items-center justify-between"><h2 className="font-semibold text-white">{generation.message}</h2><span className="text-sm font-semibold text-indigo-300">{generation.progress}%</span></div><div className="h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-indigo-500 transition-[width] duration-500" style={{ width: `${generation.progress}%` }} /></div><div className="mt-6 space-y-3 text-sm">{["Analyzing narration", "Aligning script and scenes", "Rendering MP4", "Validating output"].map((step, index) => <p key={step} className={`flex items-center gap-2 ${generation.progress >= [4, 28, 46, 98][index] ? "text-slate-200" : "text-slate-600"}`}><span className={`size-1.5 rounded-full ${generation.progress >= [4, 28, 46, 98][index] ? "bg-indigo-400" : "bg-slate-700"}`} />{step}</p>)}</div></> : failed ? <div role="alert" className="rounded-xl border border-red-500/20 bg-red-500/10 p-4"><h2 className="font-semibold text-red-200">Generation failed</h2><p className="mt-2 text-sm leading-6 text-red-200/80">{generation.error}</p><p className="mt-3 text-xs text-slate-400">Fix the reported issue, then try again. Existing project assets and edits are preserved.</p></div> : <><div className="mb-4 flex items-center gap-2"><Clapperboard size={17} className="text-indigo-300" /><h2 className="font-semibold text-white">Ready to generate</h2></div><div className="grid grid-cols-2 gap-3">{project.images.slice(0, 4).map((image, index) => <figure key={image.storedFilename} className="relative overflow-hidden rounded-lg bg-black"><img src={image.url} alt={image.filename} className="aspect-video w-full object-cover" /><figcaption className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 p-2 text-xs text-white">Image {index + 1}</figcaption></figure>)}</div><p className="mt-4 text-xs text-slate-500">{project.images.length} images will follow the uploaded order. Script: {project.script.length.toLocaleString()} characters.</p></>}</div>
    </section>}
  </main>;
}
