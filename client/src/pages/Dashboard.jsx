import { useCallback, useEffect, useState } from "react";
import { AlertCircle, ArrowRight, Clock3, Film, FolderOpen, LoaderCircle, Plus, RefreshCw } from "lucide-react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import ProjectCard, { formatDuration } from "../components/ProjectCard";
import { getVideoProjects } from "../services/videoService";

export default function Dashboard() {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const loadProjects = useCallback(async () => {
    setLoading(true); setError("");
    try { const result = await getVideoProjects({ limit: 3 }); setProjects(result.projects || []); }
    catch (loadError) { toast.error(loadError.message || "Could not load your projects."); setError(loadError.message || "Could not load your projects."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { loadProjects(); }, [loadProjects]);

  const totalScenes = projects.reduce((sum, project) => sum + project.sceneCount, 0);
  const totalDuration = projects.reduce((sum, project) => sum + project.totalDuration, 0);
  const stats = [
    { label: "Projects", value: projects.length, icon: FolderOpen },
    { label: "Scenes", value: totalScenes, icon: Film },
    { label: "Planned video time", value: formatDuration(totalDuration), icon: Clock3 },
  ];

  return <main className="mx-auto w-full max-w-7xl p-6 md:p-9 lg:p-11">
    <header className="mb-9 flex flex-wrap items-center justify-between gap-5"><div><span className="text-[11px] font-semibold tracking-[0.18em] text-indigo-400">YOUR WORKSPACE</span><h1 className="mt-2 text-[30px] font-bold tracking-tight text-white">Dashboard</h1><p className="mt-2 text-sm text-slate-400">Manage your video projects and continue editing.</p></div><Link to="/create" className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-950/20 transition hover:-translate-y-0.5 hover:bg-indigo-500"><Plus size={17} />Create video</Link></header>
    <div className="mb-9 grid gap-4 sm:grid-cols-3">{stats.map(({ label, value, icon: Icon }) => <section key={label} className="rounded-xl border border-white/5 bg-[#151823] p-5 shadow-sm"><div className="flex items-center justify-between"><span className="text-xs font-medium text-slate-400">{label}</span><span className="rounded-lg bg-indigo-500/10 p-2"><Icon size={17} className="text-indigo-400" /></span></div><p className="mt-5 text-2xl font-bold tracking-tight text-white">{value}</p></section>)}</div>
    <section className="mb-10 overflow-hidden rounded-xl border border-indigo-500/20 bg-gradient-to-r from-indigo-950/80 to-[#171827] p-7 shadow-sm md:p-9"><span className="text-[11px] font-semibold tracking-[0.18em] text-indigo-300">VIDEO WORKSPACE</span><h2 className="mt-3 max-w-2xl text-2xl font-bold tracking-tight text-white md:text-3xl">Bring your narration and images together.</h2><p className="mt-3 max-w-xl text-sm leading-6 text-slate-400">Upload a script, one narration track, and ordered images. Arrange scenes and tune each shot in the editor.</p><Link to="/create" className="mt-7 inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 transition hover:-translate-y-0.5 hover:bg-slate-200">Start a project <ArrowRight size={17} /></Link></section>
    <div className="mb-4 flex items-center justify-between gap-3"><div><h2 className="text-lg font-semibold text-white">Recent projects</h2><p className="mt-1 text-xs text-slate-500">Your latest saved edits</p></div><div className="flex items-center gap-4"><button type="button" onClick={loadProjects} disabled={loading} aria-label="Refresh projects" className="rounded-lg p-2 text-slate-400 hover:bg-white/5 hover:text-white disabled:opacity-50"><RefreshCw size={16} className={loading ? "animate-spin" : ""} /></button><Link to="/projects" className="text-sm text-indigo-400 hover:text-indigo-300">All projects <ArrowRight size={14} className="ml-1 inline" /></Link></div></div>
    {error ? <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-200"><span className="flex items-center gap-2"><AlertCircle size={17} />{error}</span><button onClick={loadProjects} className="rounded-lg border border-red-400/20 px-3 py-1.5 hover:bg-red-500/10">Try again</button></div> : loading ? <div className="rounded-2xl border border-white/5 bg-[#151823] p-10 text-center text-sm text-slate-400"><LoaderCircle className="mr-2 inline animate-spin" size={16} />Loading projects…</div> : projects.length ? <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{projects.slice(0, 3).map((project) => <ProjectCard key={project.projectId} project={project} />)}</div> : <div className="rounded-2xl border border-dashed border-white/10 bg-[#151823]/60 px-5 py-12 text-center"><FolderOpen className="mx-auto text-slate-500" size={30} /><h3 className="mt-4 font-semibold text-white">No projects yet</h3><p className="mt-2 text-sm text-slate-400">Your uploaded projects will appear here.</p><Link to="/create" className="mt-5 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-500"><Plus size={16} />Create your first project</Link></div>}
  </main>;
}
