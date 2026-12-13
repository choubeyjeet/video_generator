import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import { AlertCircle, ArrowDownToLine, ArrowLeft, Check, Clock3, LoaderCircle, Save } from "lucide-react";
import { addVideoProjectImages, getVideoGenerationResult, getVideoProject, saveVideoProject, startVideoGeneration, streamVideoGeneration } from "../services/videoService";
import SceneTimeline from "../components/SceneTimeline";
import SceneProperties from "../components/SceneProperties";
import VideoPreview from "../components/VideoPreview";
import AudioTrack from "../components/AudioTrack";
import { projectTitle } from "../components/ProjectCard";

export default function SceneEditor() {
  const { projectId } = useParams();
  const [project, setProject] = useState(null);
  const [scenes, setScenes] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saveState, setSaveState] = useState("saved");
  const [saveError, setSaveError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [audioDuration, setAudioDuration] = useState(null);
  const narrationRef = useRef(null);

  useEffect(() => {
    let active = true;
    setLoading(true); setLoadError("");
    getVideoProject(projectId).then((result) => {
      if (!active) return;
      setProject(result); setScenes(result.scenes || []); setSelectedId(result.scenes?.[0]?.id || null);
    }).catch((error) => { if (active) setLoadError(error.message || "Could not load this project."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [projectId]);

  const selectedIndex = scenes.findIndex((scene) => scene.id === selectedId);
  const selectedScene = scenes[selectedIndex];
  const selectedSceneStart = useMemo(() => scenes.slice(0, Math.max(0, selectedIndex)).reduce((sum, scene) => sum + (Number(scene.duration) || 0), 0), [scenes, selectedIndex]);
  const totalDuration = useMemo(() => scenes.reduce((total, scene) => total + (Number(scene.duration) || 0), 0), [scenes]);
  const changeScenes = (nextScenes) => { setScenes(nextScenes); setSaveState("dirty"); setSaveError(""); };
  const changeScene = (updated) => changeScenes(scenes.map((scene) => scene.id === updated.id ? updated : scene));
  const addScenes = (images) => {
    const additions = images.slice(0, Math.max(0, 60 - scenes.length)).map((image) => ({
      id: crypto.randomUUID(),
      image: { ...image },
      duration: Number(selectedScene?.duration) || 5,
      subtitle: { ...(selectedScene?.subtitle || { fontSize: 32, color: "#ffffff", position: "bottom", background: true }), text: "" },
      imageSettings: { ...(selectedScene?.imageSettings || { fit: "cover", horizontal: 50, vertical: 50, zoom: 1, brightness: 1, saturation: 1.2 }) },
      animation: selectedScene?.animation || "none",
      transition: selectedScene?.transition || "none",
      atmosphere: selectedScene?.atmosphere || "none",
      atmosphereSettings: selectedScene?.atmosphereSettings || project?.atmosphereSettings || {},
    }));
    if (!additions.length) return;
    changeScenes([...scenes, ...additions]);
    setSelectedId(additions[additions.length - 1].id);
  };
  const uploadProjectImages = async (files) => {
    const result = await addVideoProjectImages(projectId, files);
    setProject((current) => ({ ...current, images: result.images }));
    return result;
  };
  const attachLibraryImages = async (imageIds) => {
    const result = await addVideoProjectImages(projectId, [], imageIds);
    setProject((current) => ({ ...current, images: result.images }));
    return result;
  };

  const persistScenes = async () => {
    setSaveState("saving"); setSaveError("");
    // Older generated projects can contain sub-second scene timings. Normalize
    // them before saving so the editor and server use the same valid range.
    const normalizedScenes = scenes.map((scene) => ({
      ...scene,
      duration: Math.min(600, Math.max(1, Number(scene.duration) || 1)),
    }));
    const saved = await saveVideoProject(projectId, normalizedScenes);
    setProject(saved); setScenes(saved.scenes); setSaveState("saved");
    return saved;
  };

  const handleSave = async () => {
    if (saveState === "saving" || exporting || !scenes.length) return;
    try {
      await persistScenes();
      toast.success("Scene changes saved successfully.");
    } catch (error) { setSaveState("error"); setSaveError(error.message || "Could not save scene changes."); toast.error(error.message || "Could not save scene changes."); }
  };

  const matchNarrationTiming = () => {
    if (!audioDuration || !totalDuration || audioDuration < scenes.length) return;
    let used = 0;
    const matched = scenes.map((scene, index) => {
      const duration = index === scenes.length - 1
        ? Math.max(1, Math.round((audioDuration - used) * 10) / 10)
        : Math.max(1, Math.round((audioDuration * (Number(scene.duration) || 1) / totalDuration) * 10) / 10);
      used += duration;
      return { ...scene, duration };
    });
    changeScenes(matched);
  };

  useEffect(() => {
    const onKeyDown = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void handleSave();
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey || document.activeElement?.matches("input, textarea, select, button")) return;
      if (event.key === "ArrowLeft" && selectedIndex > 0) setSelectedId(scenes[selectedIndex - 1]?.id);
      if (event.key === "ArrowRight" && selectedIndex < scenes.length - 1) setSelectedId(scenes[selectedIndex + 1]?.id);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedIndex, scenes, saveState, exporting]);

  const handleExport = async () => {
    if (exporting || saveState === "saving" || !scenes.length) return;
    setExporting(true); setSaveError("");
    try {
      await persistScenes();
      await startVideoGeneration(projectId);
      toast.success("Video export started. Your download will begin when it is ready.");
      const result = await new Promise((resolve, reject) => {
        let closeStream = () => {};
        closeStream = streamVideoGeneration(projectId, {
          onStatus: async (status) => {
            if (status?.status === "failed") {
              closeStream();
              reject(new Error(status.error || "Video export failed."));
              return;
            }
            if (status?.status !== "completed") return;
            try {
              const completedResult = await getVideoGenerationResult(projectId);
              closeStream();
              resolve(completedResult);
            } catch (error) {
              closeStream();
              reject(error);
            }
          },
          onError: (error) => { closeStream(); reject(error); },
        });
      });
      const download = document.createElement("a");
      download.href = result.url;
      download.download = `${projectTitle(project.script, project.title).replace(/[^a-z0-9-_]+/gi, "-").slice(0, 80) || "video"}.mp4`;
      document.body.appendChild(download);
      download.click();
      download.remove();
      toast.success("Video exported and download started.");
    } catch (error) {
      setSaveState("error"); setSaveError(error.message || "Could not start video export.");
      toast.error(error.message || "Could not start video export.");
    } finally { setExporting(false); }
  };

  if (loading) return <main className="mx-auto max-w-6xl p-8 text-sm text-slate-400"><LoaderCircle className="mr-2 inline animate-spin" size={16} />Loading project…</main>;
  if (loadError || !project) return <main className="mx-auto max-w-3xl p-5 md:p-10"><div role="alert" className="rounded-2xl border border-red-500/20 bg-red-500/10 p-5 text-sm text-red-200"><AlertCircle className="mr-2 inline" size={17} />{loadError || "Project not found."}</div><Link to="/create" className="mt-5 inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white"><ArrowLeft size={16} /> Back to Create Video</Link></main>;

  return <main className="mx-auto w-full max-w-[1440px] p-4 md:p-6 lg:p-8">
    <header className="mb-6 flex flex-col gap-4 border-b border-white/5 pb-5 sm:flex-row sm:items-center sm:justify-between"><div><Link to="/create" className="mb-3 inline-flex items-center gap-2 text-xs text-slate-500 hover:text-white"><ArrowLeft size={14} /> All projects</Link><div className="flex flex-wrap items-center gap-3"><div><span className="text-xs font-medium tracking-wide text-indigo-400">SCENE EDITOR</span><h1 className="mt-1 text-2xl font-bold text-white">{projectTitle(project.script, project.title)}</h1></div><span className="rounded-full border border-indigo-400/20 bg-indigo-500/10 px-3 py-1.5 text-xs font-medium text-indigo-200">{project.videoType === "long" ? "Landscape · 16:9" : "Shorts · 9:16"}</span></div></div><div className="flex flex-wrap items-center justify-end gap-3"><span role="status" className={`text-xs ${saveState === "error" ? "text-red-300" : saveState === "saved" ? "text-emerald-300" : "text-slate-400"}`}>{saveState === "saving" ? "Saving…" : saveState === "saved" ? <><Check size={14} className="mr-1 inline" />Saved</> : saveState === "error" ? "Save failed" : "Unsaved changes"}</span><button type="button" onClick={handleSave} disabled={saveState === "saving" || saveState === "saved" || exporting} className="inline-flex items-center gap-2 rounded-xl border border-white/10 px-4 py-2.5 text-sm font-semibold text-slate-300 hover:border-indigo-400/40 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"><Save size={16} />Save changes <kbd className="hidden rounded border border-white/10 px-1 text-[10px] opacity-60 sm:inline">Ctrl/⌘ S</kbd></button><button type="button" onClick={handleExport} disabled={exporting || saveState === "saving" || !scenes.length} className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:cursor-wait disabled:opacity-50">{exporting ? <LoaderCircle size={16} className="animate-spin" /> : <ArrowDownToLine size={16} />}{exporting ? "Preparing export…" : "Export video"}</button></div></header>
    {saveError && <div role="alert" className="mb-5 flex items-center gap-2 rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-300"><AlertCircle size={16} />{saveError}</div>}
    <div className="mb-5"><SceneTimeline scenes={scenes} images={project.images || []} selectedId={selectedId} onSelect={setSelectedId} onScenesChange={changeScenes} onAddScenes={addScenes} onUploadImages={uploadProjectImages} onAttachLibraryImages={attachLibraryImages} disabled={saveState === "saving" || exporting} videoType={project.videoType} totalDuration={totalDuration} /></div>
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(360px,420px)]">
      <div className="min-w-0 space-y-5"><VideoPreview scene={selectedScene} sceneNumber={selectedIndex + 1} sceneCount={scenes.length} canPrevious={selectedIndex > 0} canNext={selectedIndex < scenes.length - 1} onPrevious={() => setSelectedId(scenes[selectedIndex - 1]?.id)} onNext={() => setSelectedId(scenes[selectedIndex + 1]?.id)} videoType={project.videoType} watermarkText={project.watermarkText} watermarkSettings={project.watermarkSettings} startTime={selectedSceneStart} onListenFromScene={() => { if (!narrationRef.current) return; narrationRef.current.currentTime = selectedSceneStart; void narrationRef.current.play().catch(() => toast.error("Could not play the narration track.")); }} /><div className={`grid items-start gap-5 ${project.videoType === "long" ? "xl:grid-cols-[minmax(0,1fr)_minmax(260px,0.42fr)]" : ""}`}><AudioTrack ref={narrationRef} audio={project.audio} totalDuration={totalDuration} onAudioDuration={setAudioDuration} /><section className="rounded-2xl border border-white/10 bg-[#151823] p-5"><div className="flex items-start justify-between gap-3"><div><h2 className="mb-2 font-semibold text-white">Project timing</h2><p className="text-2xl font-bold text-white">{totalDuration.toFixed(1)} <span className="text-sm font-normal text-slate-400">seconds</span></p><p className="mt-2 text-xs text-slate-500">{scenes.length} scenes · one continuous narration track</p></div><Clock3 size={18} className="text-indigo-300" /></div><button type="button" onClick={matchNarrationTiming} disabled={!audioDuration || audioDuration < scenes.length || Math.abs(audioDuration - totalDuration) < 0.2 || saveState === "saving"} className="mt-4 w-full rounded-lg border border-indigo-400/25 bg-indigo-500/10 px-3 py-2.5 text-xs font-semibold text-indigo-200 hover:bg-indigo-500/15 disabled:cursor-not-allowed disabled:opacity-50">Match scene timing to narration</button><p className="mt-2 text-[11px] text-slate-500">Adjusts scene lengths proportionally to match the audio.</p></section></div></div>
      <aside className="xl:sticky xl:top-5 xl:max-h-[calc(100vh-2.5rem)] xl:overflow-y-auto xl:overscroll-contain"><SceneProperties scene={selectedScene} index={selectedIndex} onChange={changeScene} onApplyImageSettings={(settings) => changeScenes(scenes.map((item) => ({ ...item, imageSettings: { ...item.imageSettings, ...settings } })))} disabled={saveState === "saving"} videoType={project.videoType} /></aside>
    </div>
  </main>;
}
