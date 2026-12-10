import { useEffect, useState } from "react";
import { Images, ImagePlus, GripVertical, Trash2 } from "lucide-react";

const MAX_SIZE = 20 * 1024 * 1024;
const ACCEPTED = /\.(jpe?g|png|webp)$/i;
const formatSize = (bytes) => bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(0)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

export default function ImageUploader({ files, onChange, disabled = false, error, onError, maxFiles = 30 }) {
  const [previews, setPreviews] = useState([]);
  const [draggedIndex, setDraggedIndex] = useState(null);
  useEffect(() => {
    const urls = files.map((file) => URL.createObjectURL(file));
    setPreviews(urls);
    return () => urls.forEach(URL.revokeObjectURL);
  }, [files]);

  const addFiles = (list) => {
    const next = [...files];
    for (const file of Array.from(list)) {
      if (!ACCEPTED.test(file.name) || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) { onError(`${file.name}: use JPG, PNG, or WEBP images.`); continue; }
      if (file.size > MAX_SIZE) { onError(`${file.name}: images must be 20 MB or smaller.`); continue; }
      if (next.length >= maxFiles) { onError(`You can add up to ${maxFiles} more uploaded images.`); break; }
      next.push(file);
    }
    if (next.length !== files.length) onChange(next);
  };
  const reorder = (toIndex) => {
    if (draggedIndex === null || draggedIndex === toIndex) return;
    const next = [...files]; const [item] = next.splice(draggedIndex, 1); next.splice(toIndex, 0, item); onChange(next); setDraggedIndex(null);
  };

  return <section className="rounded-xl border border-white/10 bg-[#151823] p-5 shadow-sm md:p-6">
    <div className="mb-4 flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-indigo-500/10 text-indigo-300"><Images size={20} /></span><div><h2 className="font-semibold text-white">Story images <span className="text-slate-500">({files.length})</span></h2><p className="text-xs text-slate-500">JPG, PNG, WEBP · up to 30 files · max 20 MB each</p></div></div>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{files.map((file, index) => <article key={`${file.name}-${file.size}-${index}`} draggable={!disabled} onDragStart={() => setDraggedIndex(index)} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); reorder(index); }} onDragEnd={() => setDraggedIndex(null)} className={`group relative overflow-hidden rounded-xl border border-white/10 bg-[#0B0D14] ${draggedIndex === index ? "opacity-40" : ""}`}><img src={previews[index]} alt={file.name} className="aspect-[4/3] w-full object-cover" /><div className="flex min-w-0 items-center gap-1.5 p-2"><GripVertical size={15} className="shrink-0 cursor-grab text-slate-500" /><div className="min-w-0 flex-1"><p title={file.name} className="truncate text-xs text-slate-200">{file.name}</p><p className="text-[10px] text-slate-500">{formatSize(file.size)}</p></div><button type="button" onClick={() => onChange(files.filter((_, fileIndex) => fileIndex !== index))} disabled={disabled} aria-label={`Remove ${file.name}`} className="rounded-md p-1.5 text-slate-400 hover:bg-red-500/10 hover:text-red-300 disabled:opacity-50"><Trash2 size={14} /></button></div></article>)}
      {files.length < maxFiles && <label className={`flex min-h-36 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-white/15 bg-[#0B0D14] text-center transition hover:border-indigo-400/60 ${disabled ? "pointer-events-none opacity-60" : ""}`}><ImagePlus className="mb-2 text-slate-400" size={21} /><span className="text-xs font-medium text-slate-300">Add images</span><input type="file" multiple accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" className="sr-only" disabled={disabled} onChange={(event) => { addFiles(event.target.files || []); event.target.value = ""; }} /></label>}</div>
    {files.length > 1 && <p className="mt-3 text-xs text-slate-500">Drag thumbnails to arrange their display order.</p>}
    {error && <p role="alert" className="mt-3 text-sm text-red-300">{error}</p>}
  </section>;
}
