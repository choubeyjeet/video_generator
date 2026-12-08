import { useCallback, useEffect, useState } from "react";
import { AlertCircle, AlertTriangle, ArrowDownUp, ChevronLeft, ChevronRight, FolderOpen, LoaderCircle, Plus, RefreshCw, Search } from "lucide-react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import ProjectCard from "../components/ProjectCard";
import TagInput from "../components/TagInput";
import { deleteVideoProject, getVideoProjects, getVideoTags, updateVideoProjectDetails } from "../services/videoService";

function DeleteProjectDialog({ project, deleting, onCancel, onConfirm }) {
  if (!project) return null;
  const title = project.title || "Untitled video project";
  return <div className="fixed inset-0 z-50 grid place-items-center bg-black/65 p-5 backdrop-blur-sm"><div role="dialog" aria-modal="true" aria-labelledby="delete-project-title" className="w-full max-w-md rounded-2xl border border-white/10 bg-[#171927] p-6 shadow-2xl"><div className="flex items-start gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-red-500/10 text-red-300"><AlertTriangle size={20} /></span><div><h2 id="delete-project-title" className="text-lg font-semibold text-white">Delete project?</h2><p className="mt-1 text-sm text-slate-400">This action cannot be undone.</p></div></div><div className="mt-5 rounded-xl border border-red-500/15 bg-red-500/5 p-4"><p className="text-sm font-medium text-white">Delete “{title}” permanently?</p><p className="mt-1 text-xs leading-5 text-slate-400">Uploaded media and render files for this project will also be removed.</p></div><div className="mt-6 flex justify-end gap-3"><button type="button" onClick={onCancel} disabled={deleting} className="rounded-lg border border-white/10 px-4 py-2.5 text-sm font-medium text-slate-300 hover:bg-white/5 disabled:opacity-40">Cancel</button><button type="button" onClick={onConfirm} disabled={deleting} className="rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-500 disabled:cursor-wait disabled:opacity-50">{deleting ? "Deleting…" : "Delete permanently"}</button></div></div></div>;
}

function EditProjectDialog({ project, suggestions, saving, onCancel, onSave }) {
  const [title, setTitle] = useState(project?.title || "");
  const [script, setScript] = useState(project?.script || "");
  const [tags, setTags] = useState(project?.tags || []);
  const [tagValue, setTagValue] = useState("");
  const [thumbnail, setThumbnail] = useState(null);
  const [thumbnailPreview, setThumbnailPreview] = useState(project?.thumbnail?.url || "");

  useEffect(() => {
    if (!thumbnail) return undefined;
    const url = URL.createObjectURL(thumbnail);
    setThumbnailPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [thumbnail]);

  if (!project) return null;

  const submit = (event) => {
    event.preventDefault();
    onSave({ title: title.trim(), script: script.trim(), tags, thumbnail });
  };

  return <div className="fixed inset-0 z-50 grid place-items-center bg-black/65 p-5 backdrop-blur-sm">
    <form onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="edit-project-title" className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-white/10 bg-[#171927] p-6 shadow-2xl">
      <div className="flex items-start justify-between gap-4"><div><p className="text-[11px] font-semibold tracking-[0.18em] text-indigo-400">PROJECT DETAILS</p><h2 id="edit-project-title" className="mt-2 text-xl font-semibold text-white">Edit project</h2><p className="mt-1 text-sm text-slate-400">Update the project information without changing its scenes or uploaded media.</p></div><button type="button" onClick={onCancel} disabled={saving} aria-label="Close edit dialog" className="rounded-lg p-2 text-slate-400 hover:bg-white/5 hover:text-white">×</button></div>
      <div className="mt-6 space-y-5">
        <label className="block"><span className="mb-2 block text-sm font-medium text-slate-200">Title</span><input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} required autoFocus className="w-full rounded-lg border border-white/10 bg-[#0B0D14] px-3 py-3 text-sm text-white outline-none placeholder:text-slate-600 focus:border-indigo-500" placeholder="Give your project a title" /><span className="mt-1 block text-right text-xs text-slate-500">{title.length}/120</span></label>
        <label className="block"><span className="mb-2 block text-sm font-medium text-slate-200">Script / details</span><textarea value={script} onChange={(event) => setScript(event.target.value)} maxLength={10000} required rows={8} className="w-full resize-y rounded-lg border border-white/10 bg-[#0B0D14] px-3 py-3 text-sm leading-6 text-white outline-none placeholder:text-slate-600 focus:border-indigo-500" placeholder="Add the narration or project notes" /><span className="mt-1 block text-right text-xs text-slate-500">{script.length}/10,000</span></label>
        <label className="block cursor-pointer rounded-xl border border-dashed border-white/10 bg-[#0B0D14] p-4 hover:border-indigo-400/40"><span className="flex items-center gap-3"><span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-lg bg-indigo-500/10">{thumbnailPreview ? <img src={thumbnailPreview} alt="Project thumbnail preview" className="h-full w-full object-cover" /> : <span className="text-xl text-indigo-300">＋</span>}</span><span><span className="block text-sm font-medium text-slate-200">{thumbnail ? thumbnail.name : "Upload thumbnail"}</span><span className="mt-1 block text-xs text-slate-500">JPG, PNG, or WEBP · up to 5 MB</span></span></span><input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={saving} onChange={(event) => setThumbnail(event.target.files?.[0] || null)} /></label>
        <div><span className="mb-2 block text-sm font-medium text-slate-200">Tags</span><TagInput tags={tags} value={tagValue} suggestions={suggestions} onChange={setTags} onValueChange={setTagValue} disabled={saving} /></div>
      </div>
      <div className="mt-7 flex justify-end gap-3 border-t border-white/10 pt-5"><button type="button" onClick={onCancel} disabled={saving} className="rounded-lg border border-white/10 px-4 py-2.5 text-sm font-medium text-slate-300 hover:bg-white/5 disabled:opacity-40">Cancel</button><button type="submit" disabled={saving || !title.trim() || !script.trim()} className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50">{saving ? "Saving…" : "Save changes"}</button></div>
    </form>
  </div>;
}

export default function Projects() {
  const [projects, setProjects] = useState([]);
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [sort, setSort] = useState("recent");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, limit: 9, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState("");
  const [deletingProject, setDeletingProject] = useState(null);
  const [editingProject, setEditingProject] = useState(null);
  const [savingDetails, setSavingDetails] = useState(false);
  const [error, setError] = useState("");
  const [tagSuggestions, setTagSuggestions] = useState([]);

  const loadProjects = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const result = await getVideoProjects({ page, limit: 9, q: debouncedQuery, sort, status });
      setProjects(result.projects || []);
      setPagination(result.pagination || { page, limit: 9, total: 0, totalPages: 1 });
    } catch (loadError) { setError(loadError.message || "Could not load your projects."); }
    finally { setLoading(false); }
  }, [page, debouncedQuery, sort, status]);

  useEffect(() => { loadProjects(); }, [loadProjects]);
  useEffect(() => { setPage(1); }, [query, sort, status]);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [query]);
  useEffect(() => { getVideoTags().then(setTagSuggestions).catch(() => setTagSuggestions([])); }, []);

  const handleDelete = (project) => setDeletingProject(project);
  const handleEdit = (project) => setEditingProject(project);

  const saveDetails = async (details) => {
    if (!editingProject) return;
    setSavingDetails(true); setError("");
    try {
      await updateVideoProjectDetails(editingProject.projectId, details);
      setEditingProject(null);
      toast.success("Project details updated successfully.");
      await loadProjects();
    } catch (saveError) {
      toast.error(saveError.message || "Could not update project details.");
      setError(saveError.message || "Could not update project details.");
    } finally { setSavingDetails(false); }
  };

  const confirmDelete = async () => {
    if (!deletingProject) return;
    const project = deletingProject;
    setDeletingId(project.projectId); setError("");
    try {
      await deleteVideoProject(project.projectId);
      setDeletingProject(null);
      toast.success("Project deleted successfully.");
      if (projects.length === 1 && page > 1) setPage((current) => current - 1);
      else await loadProjects();
    } catch (deleteError) { toast.error(deleteError.message || "Could not delete this project."); setError(deleteError.message || "Could not delete this project."); }
    finally { setDeletingId(""); }
  };

  const hasProjects = pagination.total > 0;
  return <main className="mx-auto w-full max-w-7xl p-6 md:p-9 lg:p-11">
    <header className="mb-9 flex flex-wrap items-end justify-between gap-5"><div><span className="text-[11px] font-semibold tracking-[0.18em] text-indigo-400">LIBRARY</span><h1 className="mt-2 text-[30px] font-bold tracking-tight text-white">My Projects</h1><p className="mt-2 text-sm text-slate-400">Browse, search, and manage your saved video projects.</p></div><Link to="/create" className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-950/20 hover:bg-indigo-500"><Plus size={17} />Create video</Link></header>
    <div className="mb-7"><div className="flex flex-col gap-3 sm:flex-row"><label className="relative flex-1"><Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by title, script, or tag…" aria-label="Search projects" className="w-full rounded-lg border border-white/10 bg-[#151823] py-3 pl-10 pr-4 text-sm text-white outline-none placeholder:text-slate-500 focus:border-indigo-500" /></label><label className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#151823] px-3 text-slate-400"><span className="text-xs">Status</span><select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter projects by status" className="bg-transparent py-3 text-sm text-white outline-none"><option value="all">All projects</option><option value="published">Published</option><option value="draft">Draft</option><option value="scheduled">Scheduled</option></select></label><label className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#151823] px-3 text-slate-400"><ArrowDownUp size={16} /><select value={sort} onChange={(event) => setSort(event.target.value)} aria-label="Sort projects" className="bg-transparent py-3 text-sm text-white outline-none"><option value="recent">Recently updated</option><option value="oldest">Oldest first</option><option value="duration">Longest video</option></select></label><button type="button" onClick={loadProjects} disabled={loading} aria-label="Refresh projects" className="inline-flex items-center justify-center rounded-lg border border-white/10 bg-[#151823] px-4 text-slate-300 hover:bg-white/5 disabled:opacity-50"><RefreshCw size={16} className={loading ? "animate-spin" : ""} /></button></div>{tagSuggestions.length > 0 && <div className="mt-3 flex flex-wrap items-center gap-2"><span className="text-xs text-slate-500">Popular tags:</span>{tagSuggestions.slice(0, 8).map((tag) => <button type="button" key={tag.name} onClick={() => setQuery(tag.name)} className={`rounded-md border px-2 py-1 text-xs transition ${query.toLowerCase() === tag.name ? "border-indigo-400/40 bg-indigo-500/10 text-indigo-300" : "border-white/10 text-slate-400 hover:border-indigo-400/40 hover:text-indigo-300"}`}>#{tag.name}</button>)}</div>}</div>
    {error && <div role="alert" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-200"><span className="flex items-center gap-2"><AlertCircle size={17} />{error}</span><button onClick={loadProjects} className="rounded-lg border border-red-400/20 px-3 py-1.5 hover:bg-red-500/10">Try again</button></div>}
    {loading ? <div className="rounded-xl border border-white/5 bg-[#151823] p-10 text-center text-sm text-slate-400"><LoaderCircle className="mr-2 inline animate-spin" size={16} />Loading projects…</div> : hasProjects ? <><div className="mb-4 flex items-center justify-between"><p className="text-xs text-slate-500">Showing {((pagination.page - 1) * pagination.limit) + 1}–{Math.min(pagination.page * pagination.limit, pagination.total)} of {pagination.total} projects</p>{pagination.totalPages > 1 && <p className="text-xs text-slate-500">Page {pagination.page} of {pagination.totalPages}</p>}</div><div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{projects.map((project) => <ProjectCard key={project.projectId} project={project} onEdit={handleEdit} onDelete={handleDelete} deleting={deletingId === project.projectId} />)}</div>{pagination.totalPages > 1 && <nav aria-label="Project pages" className="mt-8 flex items-center justify-center gap-2"><button type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={pagination.page === 1} aria-label="Previous page" className="rounded-lg border border-white/10 bg-[#151823] p-2 text-slate-300 hover:bg-white/5 disabled:opacity-40"><ChevronLeft size={17} /></button><span className="min-w-20 text-center text-sm text-slate-400">Page {pagination.page}</span><button type="button" onClick={() => setPage((current) => Math.min(pagination.totalPages, current + 1))} disabled={pagination.page >= pagination.totalPages} aria-label="Next page" className="rounded-lg border border-white/10 bg-[#151823] p-2 text-slate-300 hover:bg-white/5 disabled:opacity-40"><ChevronRight size={17} /></button></nav>}</> : <div className="rounded-xl border border-dashed border-white/10 bg-[#151823]/60 px-5 py-12 text-center"><FolderOpen className="mx-auto text-slate-500" size={30} /><h2 className="mt-4 font-semibold text-white">{query ? "No matching projects" : "Your project library is empty"}</h2><p className="mt-2 text-sm text-slate-400">{query ? "Try another title or search term." : "Upload your first script, narration, and images to get started."}</p>{!query && <Link to="/create" className="mt-5 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-500"><Plus size={16} />Create your first project</Link>}</div>}
    <DeleteProjectDialog project={deletingProject} deleting={Boolean(deletingId)} onCancel={() => setDeletingProject(null)} onConfirm={confirmDelete} />
    <EditProjectDialog key={editingProject?.projectId || "closed"} project={editingProject} suggestions={tagSuggestions} saving={savingDetails} onCancel={() => setEditingProject(null)} onSave={saveDetails} />
  </main>;
}
