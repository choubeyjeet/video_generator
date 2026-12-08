import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, ArrowDownUp, FolderOpen, LoaderCircle, Plus, RefreshCw, Search } from "lucide-react";
import { Link } from "react-router-dom";
import ProjectCard from "../components/ProjectCard";
import { getVideoProjects } from "../services/videoService";

export default function Projects() {
  const [projects, setProjects] = useState([]);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("recent");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const loadProjects = useCallback(async () => {
    setLoading(true); setError("");
    try { setProjects(await getVideoProjects()); }
    catch (loadError) { setError(loadError.message || "Could not load your projects."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { loadProjects(); }, [loadProjects]);

  const visibleProjects = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    const filtered = projects.filter((project) => !normalizedQuery || project.script.toLowerCase().includes(normalizedQuery));
    return [...filtered].sort((a, b) => sort === "oldest"
      ? new Date(a.createdAt) - new Date(b.createdAt)
      : sort === "duration"
        ? b.totalDuration - a.totalDuration
        : new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt));
  }, [projects, query, sort]);

  return <main className="mx-auto w-full max-w-7xl p-5 md:p-8 lg:p-10">
    <header className="mb-8 flex flex-wrap items-end justify-between gap-4"><div><span className="text-sm font-medium tracking-wide text-indigo-400">LIBRARY</span><h1 className="mt-2 text-3xl font-bold text-white">My Projects</h1><p className="mt-2 text-slate-400">Browse your saved video projects and continue editing.</p></div><Link to="/create" className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-500"><Plus size={18} />Create video</Link></header>
    <div className="mb-6 flex flex-col gap-3 sm:flex-row"><label className="relative flex-1"><Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" /><input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search scripts…" aria-label="Search projects" className="w-full rounded-xl border border-white/10 bg-[#151823] py-3 pl-10 pr-4 text-sm text-white outline-none placeholder:text-slate-500 focus:border-indigo-500" /></label><label className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#151823] px-3 text-slate-400"><ArrowDownUp size={16} /><select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort projects" className="bg-transparent py-3 text-sm text-white outline-none"><option value="recent">Recently updated</option><option value="oldest">Oldest first</option><option value="duration">Longest video</option></select></label><button type="button" onClick={loadProjects} disabled={loading} aria-label="Refresh projects" className="inline-flex items-center justify-center rounded-xl border border-white/10 bg-[#151823] px-4 text-slate-300 hover:bg-white/5 disabled:opacity-50"><RefreshCw size={16} className={loading ? "animate-spin" : ""} /></button></div>
    {error ? <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-200"><span className="flex items-center gap-2"><AlertCircle size={17} />{error}</span><button onClick={loadProjects} className="rounded-lg border border-red-400/20 px-3 py-1.5 hover:bg-red-500/10">Try again</button></div> : loading ? <div className="rounded-2xl border border-white/5 bg-[#151823] p-10 text-center text-sm text-slate-400"><LoaderCircle className="mr-2 inline animate-spin" size={16} />Loading projects…</div> : visibleProjects.length ? <><p className="mb-4 text-xs text-slate-500">Showing {visibleProjects.length} of {projects.length} projects</p><div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{visibleProjects.map((project) => <ProjectCard key={project.projectId} project={project} />)}</div></> : <div className="rounded-2xl border border-dashed border-white/10 bg-[#151823]/60 px-5 py-12 text-center"><FolderOpen className="mx-auto text-slate-500" size={30} /><h2 className="mt-4 font-semibold text-white">{projects.length ? "No matching projects" : "Your project library is empty"}</h2><p className="mt-2 text-sm text-slate-400">{projects.length ? "Try another search term." : "Upload your first script, narration, and images to get started."}</p>{!projects.length && <Link to="/create" className="mt-5 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-500"><Plus size={16} />Create your first project</Link>}</div>}
  </main>;
}
