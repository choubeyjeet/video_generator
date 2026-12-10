import { Copy, GripVertical, Trash2 } from "lucide-react";

export default function SceneCard({ scene, index, startTime = 0, selected, onSelect, onDuplicate, onDelete, onDragStart, onDragOver, onDrop, disabled, videoType = "shorts" }) {
  const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
  const cardStyle = videoType === "long" ? { width: `${Math.min(420, Math.max(180, (Number(scene.duration) || 1) * 36))}px` } : undefined;
  return <article style={cardStyle} draggable={!disabled} onDragStart={onDragStart} onDragOver={onDragOver} onDrop={onDrop} className={`group relative ${videoType === "long" ? "" : "w-32"} shrink-0 overflow-hidden rounded-xl border transition ${selected ? "border-indigo-400 ring-2 ring-indigo-500/30" : "border-white/10 hover:border-white/25"}`}>
    <button type="button" onClick={onSelect} aria-pressed={selected} className="block w-full text-left"><img src={scene.image.url} alt={scene.image.filename} className={`${videoType === "long" ? "aspect-video" : "aspect-[9/16]"} w-full bg-black object-cover`} /><div className="flex items-center justify-between gap-2 bg-[#10131d] px-3 py-2"><span className="text-xs font-semibold text-white">Scene {index + 1} · {clock(startTime)}</span><span className="text-xs text-slate-400">{Number(scene.duration).toFixed(1)}s</span></div></button>
    <div className="absolute right-1.5 top-1.5 flex gap-1 opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100"><button type="button" title="Duplicate scene" onClick={onDuplicate} className="rounded-md bg-black/75 p-1.5 text-white hover:bg-indigo-600"><Copy size={13} /></button><button type="button" title="Delete scene" onClick={onDelete} disabled={disabled} className="rounded-md bg-black/75 p-1.5 text-white hover:bg-red-600 disabled:opacity-40"><Trash2 size={13} /></button></div>
    <GripVertical size={15} className="pointer-events-none absolute left-2 top-2 text-white/80" />
  </article>;
}
