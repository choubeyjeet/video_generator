import { ArrowUpRight, Clapperboard, Clock, Film } from "lucide-react";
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

export const projectTitle = (script = "") => script.trim().split(/\r?\n/).find(Boolean)?.slice(0, 68) || "Untitled video project";

export default function ProjectCard({ project }) {
  const title = projectTitle(project.script);
  return <Link to={`/video/${project.projectId}`} className="group overflow-hidden rounded-2xl border border-white/10 bg-[#151823] transition hover:-translate-y-0.5 hover:border-indigo-400/40 hover:bg-[#191d2a] focus:outline-none focus:ring-2 focus:ring-indigo-500">
    <div className="relative aspect-[16/8] overflow-hidden bg-gradient-to-br from-indigo-950 to-slate-900">{project.thumbnail?.url ? <img src={project.thumbnail.url} alt="" className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]" /> : <div className="grid h-full place-items-center"><Clapperboard size={34} className="text-indigo-300" /></div>}<span className="absolute right-3 top-3 rounded-lg bg-black/65 px-2 py-1 text-xs text-white">Draft</span></div>
    <div className="p-4"><h3 className="line-clamp-2 min-h-10 font-semibold text-white">{title}</h3><p className="mt-2 flex items-center gap-3 text-xs text-slate-400"><span className="inline-flex items-center gap-1"><Film size={13} />{project.sceneCount} scenes</span><span className="inline-flex items-center gap-1"><Clock size={13} />{formatDuration(project.totalDuration)}</span></p><div className="mt-4 flex items-center justify-between border-t border-white/5 pt-3"><span className="text-xs text-slate-500">Updated {formatProjectDate(project.updatedAt || project.createdAt)}</span><span className="inline-flex items-center gap-1 text-xs font-medium text-indigo-300 group-hover:text-indigo-200">Open editor <ArrowUpRight size={14} /></span></div></div>
  </Link>;
}
