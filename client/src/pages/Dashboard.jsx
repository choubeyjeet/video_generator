import { useCallback, useEffect, useState } from "react";
import { AlertCircle, CalendarDays, CheckCircle2, Clapperboard, FolderOpen, LoaderCircle, Plus, RefreshCw } from "lucide-react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import ProjectCard from "../components/ProjectCard";
import { getVideoProjects } from "../services/videoService";

const emptySummary = { total: 0, drafts: 0, ready: 0, scheduled: 0, published: 0 };

export default function Dashboard() {
  const [projects, setProjects] = useState([]);
  const [summary, setSummary] = useState(emptySummary);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const loadProjects = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const result = await getVideoProjects({ limit: 6 });
      setProjects(result.projects || []);
      setSummary(result.summary || { ...emptySummary, total: result.pagination?.total || 0 });
    } catch (loadError) {
      const message = loadError.message || "Could not load your projects.";
      toast.error(message); setError(message);
    } finally { setLoading(false); }
  }, []);
  useEffect(() => { void loadProjects(); }, [loadProjects]);

  const stats = [
    { label: "All projects", value: summary.total, hint: "In your workspace", icon: FolderOpen, tone: "text-indigo-300 bg-indigo-500/10" },
    { label: "In progress", value: summary.drafts + summary.ready, hint: `${summary.drafts} drafts · ${summary.ready} ready`, icon: Clapperboard, tone: "text-cyan-300 bg-cyan-500/10" },
    { label: "Scheduled", value: summary.scheduled, hint: "Awaiting publication", icon: CalendarDays, tone: "text-amber-300 bg-amber-500/10" },
    { label: "Published", value: summary.published, hint: "On your channel", icon: CheckCircle2, tone: "text-emerald-300 bg-emerald-500/10" },
  ];

  return <main className="mx-auto w-full max-w-7xl p-5 md:p-8 lg:p-10">
    <header className="mb-8 flex flex-wrap items-end justify-between gap-5"><div><span className="text-[11px] font-semibold tracking-[0.18em] text-indigo-400">VIDEO WORKSPACE</span><h1 className="mt-2 text-3xl font-bold tracking-tight text-white">Your studio</h1><p className="mt-2 text-sm text-slate-400">Pick up a project or start a new video.</p></div><Link to="/create" className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-950/20 transition hover:bg-indigo-500"><Plus size={17} />Create video</Link></header>

    <section aria-label="Project status" className="mb-9 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{stats.map(({ label, value, hint, icon: Icon, tone }) => <article key={label} className="rounded-xl border border-white/10 bg-[#151823] p-4 md:p-5"><div className="flex items-center justify-between gap-3"><span className="text-xs font-medium text-slate-400">{label}</span><span className={`grid size-9 place-items-center rounded-lg ${tone}`}><Icon size={17} /></span></div><div className="mt-3 flex items-end justify-between gap-3"><p className="text-2xl font-bold tracking-tight text-white">{loading ? <span className="text-lg text-slate-500">—</span> : value}</p><p className="text-right text-[11px] text-slate-500">{hint}</p></div></article>)}</section>

    <section aria-labelledby="recent-projects-title"><div className="mb-4 flex flex-wrap items-end justify-between gap-3"><div><h2 id="recent-projects-title" className="text-lg font-semibold text-white">Continue working</h2><p className="mt-1 text-xs text-slate-500">Your 6 most recently updated projects</p></div><div className="flex items-center gap-3"><button type="button" onClick={() => void loadProjects()} disabled={loading} aria-label="Refresh projects" className="rounded-lg p-2 text-slate-400 hover:bg-white/5 hover:text-white disabled:opacity-50"><RefreshCw size={16} className={loading ? "animate-spin" : ""} /></button><Link to="/projects" className="text-sm font-medium text-indigo-300 hover:text-indigo-200">All projects <span aria-hidden="true">→</span></Link></div></div>
      {error ? <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-200"><span className="flex items-center gap-2"><AlertCircle size={17} />{error}</span><button type="button" onClick={() => void loadProjects()} className="rounded-lg border border-red-400/20 px-3 py-1.5 hover:bg-red-500/10">Try again</button></div> : loading ? <div className="rounded-xl border border-white/10 bg-[#151823] p-10 text-center text-sm text-slate-400"><LoaderCircle className="mr-2 inline animate-spin" size={16} />Loading workspace…</div> : projects.length ? <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{projects.map((project) => <ProjectCard key={project.projectId} project={project} />)}</div> : <div className="rounded-2xl border border-dashed border-white/10 bg-[#151823]/60 px-5 py-14 text-center"><FolderOpen className="mx-auto text-slate-500" size={30} /><h3 className="mt-4 font-semibold text-white">Your workspace is ready</h3><p className="mt-2 text-sm text-slate-400">Create a video project and it will appear here for editing and publishing.</p><Link to="/create" className="mt-5 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-500"><Plus size={16} />Create your first video</Link></div>}
    </section>
  </main>;
}
