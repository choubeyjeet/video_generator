import { ArrowUpRight, CalendarDays, Clapperboard, Clock, Film, Pencil, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";

export const formatDuration = (seconds = 0) => {
  const value = Math.max(0, Math.round(Number(seconds) || 0));
  return value >= 60 ? `${Math.floor(value / 60)}m ${value % 60}s` : `${value}s`;
};

export const formatProjectDate = (date) => {
  if (!date) return "Recently updated";
  const parsed = new Date(date);
  return Number.isNaN(parsed.getTime()) ? "Recently updated" : new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(parsed);
};

export const projectTitle = (script = "", title = "") => title.trim() || script.trim().split(/\r?\n/).find(Boolean)?.slice(0, 68) || "Untitled video project";

export default function ProjectCard({ project, onEdit, onDelete, deleting = false }) {
  const title = projectTitle(project.script, project.title);
  const publicationStatus = project.publicationStatus || "draft";
  const statusLabel = publicationStatus === "published" ? "Published" : publicationStatus === "scheduled" ? "Scheduled" : publicationStatus === "ready" ? "Ready" : "Draft";
  const statusClass = publicationStatus === "published" ? "bg-emerald-500/15 text-emerald-300" : publicationStatus === "scheduled" ? "bg-amber-500/15 text-amber-300" : publicationStatus === "ready" ? "bg-indigo-500/15 text-indigo-300" : "bg-black/65 text-slate-300";
  const statusDate = project.publishedAt || project.scheduledAt || project.generatedAt || project.updatedAt || project.createdAt;
  const statusDateLabel = publicationStatus === "published" ? "Published" : publicationStatus === "scheduled" ? "Scheduled" : publicationStatus === "ready" ? "Generated" : "Updated";
  const visibility = project.visibility || (publicationStatus === "published" ? "public" : publicationStatus === "scheduled" ? "private" : null);
  return <article className="group relative overflow-hidden rounded-xl border border-white/10 bg-[#151823] transition hover:-translate-y-0.5 hover:border-indigo-400/40 hover:bg-[#191d2a]">
    <Link to={`/video/${project.projectId}`} className="block focus:outline-none focus:ring-2 focus:ring-inset focus:ring-indigo-500">
    <div className="relative aspect-[16/8] overflow-hidden bg-gradient-to-br from-indigo-950 to-slate-900">{project.thumbnail?.url ? <img src={project.thumbnail.url} alt="" className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]" /> : <div className="grid h-full place-items-center"><Clapperboard size={34} className="text-indigo-300" /></div>}<div className="absolute left-3 top-3 flex gap-2"><span className={`rounded-lg px-2 py-1 text-xs font-medium ${statusClass}`}>{statusLabel}</span><span className="rounded-lg bg-black/65 px-2 py-1 text-xs font-medium text-slate-200">{project.videoType === "long" ? "16:9 · Long" : "9:16 · Shorts"}</span></div></div>
    <div className="p-4"><h3 className="line-clamp-2 min-h-10 font-semibold text-white">{title}</h3><p className="mt-2 flex items-center gap-3 text-xs text-slate-400"><span className="inline-flex items-center gap-1"><Film size={13} />{project.sceneCount} scenes</span><span className="inline-flex items-center gap-1"><Clock size={13} />{formatDuration(project.totalDuration)}</span>{visibility && <span className="capitalize">{visibility}</span>}</p>{project.tags?.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{project.tags.slice(0, 4).map((tag) => <span key={tag} className="rounded-md bg-indigo-500/10 px-1.5 py-0.5 text-[10px] text-indigo-300">#{tag}</span>)}{project.tags.length > 4 && <span className="px-1 py-0.5 text-[10px] text-slate-500">+{project.tags.length - 4}</span>}</div>}<div className="mt-4 flex items-center justify-between gap-3 border-t border-white/5 pt-3"><span className="inline-flex min-w-0 items-center gap-1 text-xs text-slate-500"><CalendarDays size={13} />{statusDateLabel} {formatProjectDate(statusDate)}</span><span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-indigo-300 group-hover:text-indigo-200">Open editor <ArrowUpRight size={14} /></span></div></div>
    </Link>
    {(onEdit || onDelete) && <div className="absolute right-3 top-3 flex gap-1 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100">
      {onEdit && <button type="button" onClick={() => onEdit(project)} aria-label={`Edit ${title}`} title="Edit project" className="rounded-lg bg-black/55 p-2 text-white/80 backdrop-blur-sm transition hover:bg-indigo-500/80 hover:text-white"><Pencil size={15} /></button>}
      {onDelete && <button type="button" onClick={() => onDelete(project)} disabled={deleting} aria-label={`Delete ${title}`} title="Delete project" className="rounded-lg bg-black/55 p-2 text-white/80 backdrop-blur-sm transition hover:bg-red-500/80 hover:text-white disabled:cursor-wait disabled:opacity-60"><Trash2 size={15} /></button>}
    </div>}
  </article>;
}
