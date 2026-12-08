import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AlertCircle, ArrowLeft, Check, LoaderCircle, Save } from "lucide-react";
import { getVideoProject, saveVideoProject } from "../services/videoService";
import SceneTimeline from "../components/SceneTimeline";
import SceneProperties from "../components/SceneProperties";
import VideoPreview from "../components/VideoPreview";
import AudioTrack from "../components/AudioTrack";

export default function SceneEditor() {
  const { projectId } = useParams();
  const [project, setProject] = useState(null);
  const [scenes, setScenes] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saveState, setSaveState] = useState("saved");
  const [saveError, setSaveError] = useState("");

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
  const totalDuration = useMemo(() => scenes.reduce((total, scene) => total + (Number(scene.duration) || 0), 0), [scenes]);
  const changeScenes = (nextScenes) => { setScenes(nextScenes); setSaveState("dirty"); setSaveError(""); };
  const changeScene = (updated) => changeScenes(scenes.map((scene) => scene.id === updated.id ? updated : scene));

  const handleSave = async () => {
    if (saveState === "saving" || !scenes.length) return;
    setSaveState("saving"); setSaveError("");
    try {
      const saved = await saveVideoProject(projectId, scenes);
      setProject(saved); setScenes(saved.scenes); setSaveState("saved");
    } catch (error) { setSaveState("error"); setSaveError(error.message || "Could not save scene changes."); }
  };

  if (loading) return <main className="mx-auto max-w-6xl p-8 text-sm text-slate-400"><LoaderCircle className="mr-2 inline animate-spin" size={16} />Loading project…</main>;
  if (loadError || !project) return <main className="mx-auto max-w-3xl p-5 md:p-10"><div role="alert" className="rounded-2xl border border-red-500/20 bg-red-500/10 p-5 text-sm text-red-200"><AlertCircle className="mr-2 inline" size={17} />{loadError || "Project not found."}</div><Link to="/create" className="mt-5 inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white"><ArrowLeft size={16} /> Back to Create Video</Link></main>;

  return <main className="mx-auto w-full max-w-[1440px] p-4 md:p-6 lg:p-8">
    <header className="mb-6 flex flex-col gap-4 border-b border-white/5 pb-5 sm:flex-row sm:items-center sm:justify-between"><div><Link to="/create" className="mb-3 inline-flex items-center gap-2 text-xs text-slate-500 hover:text-white"><ArrowLeft size={14} /> All projects</Link><div className="flex items-center gap-3"><div><span className="text-xs font-medium tracking-wide text-indigo-400">SCENE EDITOR</span><h1 className="mt-1 text-2xl font-bold text-white">Edit your video</h1></div></div></div><div className="flex items-center gap-3"><span role="status" className={`text-xs ${saveState === "error" ? "text-red-300" : saveState === "saved" ? "text-emerald-300" : "text-slate-400"}`}>{saveState === "saving" ? "Saving…" : saveState === "saved" ? <><Check size={14} className="mr-1 inline" />Saved</> : saveState === "error" ? "Save failed" : "Unsaved changes"}</span><button type="button" onClick={handleSave} disabled={saveState === "saving" || saveState === "saved"} className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50">{saveState === "saving" ? <LoaderCircle size={16} className="animate-spin" /> : <Save size={16} />}Save changes</button></div></header>
    {saveError && <div role="alert" className="mb-5 flex items-center gap-2 rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-300"><AlertCircle size={16} />{saveError}</div>}
    <div className="mb-5"><SceneTimeline scenes={scenes} selectedId={selectedId} onSelect={setSelectedId} onScenesChange={changeScenes} disabled={saveState === "saving"} /></div>
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(270px,0.85fr)_minmax(300px,1fr)_minmax(260px,0.8fr)]">
      <VideoPreview scene={selectedScene} sceneNumber={selectedIndex + 1} sceneCount={scenes.length} canPrevious={selectedIndex > 0} canNext={selectedIndex < scenes.length - 1} onPrevious={() => setSelectedId(scenes[selectedIndex - 1]?.id)} onNext={() => setSelectedId(scenes[selectedIndex + 1]?.id)} />
      <SceneProperties scene={selectedScene} index={selectedIndex} onChange={changeScene} disabled={saveState === "saving"} />
      <div className="space-y-5"><AudioTrack audio={project.audio} totalDuration={totalDuration} /><section className="rounded-2xl border border-white/10 bg-[#151823] p-5"><h2 className="mb-3 font-semibold text-white">Project timing</h2><p className="text-2xl font-bold text-white">{totalDuration.toFixed(1)} <span className="text-sm font-normal text-slate-400">seconds</span></p><p className="mt-2 text-xs text-slate-500">{scenes.length} scenes · narration stays as one complete track</p></section></div>
    </div>
  </main>;
}
