import { useEffect, useState } from "react";
import { GripVertical, ImagePlus, Search, Trash2 } from "lucide-react";
import PromptImageGenerator from "./PromptImageGenerator";

const MAX_SIZE = 20 * 1024 * 1024;
const MAX_VIDEO_SIZE = 50 * 1024 * 1024;
const LIBRARY_PAGE_SIZE = 24;
const ACCEPTED = /\.(jpe?g|png|webp)$/i;
const sizeLabel = (size) => size < 1024 * 1024 ? `${Math.round(size / 1024)} KB` : `${(size / 1024 / 1024).toFixed(1)} MB`;

export default function StoryImages({ items, onChange, libraryImages, disabled = false, onError, error, onLibraryImagesRefresh }) {
  const [previews, setPreviews] = useState({});
  const [search, setSearch] = useState("");
  const [libraryPage, setLibraryPage] = useState(1);
  const [draggedIndex, setDraggedIndex] = useState(null);
  useEffect(() => {
    const urls = {};
    items.forEach((item) => { if (item.kind === "upload" || item.kind === "videoUpload") urls[item.key] = URL.createObjectURL(item.file); });
    setPreviews(urls);
    return () => Object.values(urls).forEach(URL.revokeObjectURL);
  }, [items]);

  const selectedIds = new Set(items.filter((item) => item.kind === "library").map((item) => item.image.id));
  const query = search.trim().toLowerCase();
  const matches = query ? libraryImages.filter((image) => `${image.name} ${(image.tags || []).join(" ")}`.toLowerCase().includes(query)) : libraryImages;
  const pageCount = Math.max(1, Math.ceil(matches.length / LIBRARY_PAGE_SIZE));
  const visibleImages = matches.slice((libraryPage - 1) * LIBRARY_PAGE_SIZE, libraryPage * LIBRARY_PAGE_SIZE);
  useEffect(() => { if (libraryPage > pageCount) setLibraryPage(pageCount); }, [libraryPage, pageCount]);

  const addUploads = (list) => {
    const next = [...items];
    for (const file of Array.from(list)) {
      if (!ACCEPTED.test(file.name) || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) { onError(`${file.name}: use JPG, PNG, or WEBP images.`); continue; }
      if (file.size > MAX_SIZE) { onError(`${file.name}: images must be 20 MB or smaller.`); continue; }
      if (next.length >= 30) { onError("A video can use up to 30 story images."); break; }
      next.push({ kind: "upload", key: crypto.randomUUID(), file });
    }
    if (next.length > items.length) { onError(""); onChange(next); }
  };
  const addVideoUploads = (list) => {
    const next = [...items];
    for (const file of Array.from(list)) {
      if (!/\.(mp4|mov|webm)$/i.test(file.name) || !["video/mp4", "video/quicktime", "video/webm"].includes(file.type)) { onError(`${file.name}: use MP4, MOV, or WEBM video clips.`); continue; }
      if (file.size > MAX_VIDEO_SIZE) { onError(`${file.name}: video clips must be 50 MB or smaller.`); continue; }
      if (next.length >= 30) { onError("A video can use up to 30 story visuals."); break; }
      next.push({ kind: "videoUpload", key: crypto.randomUUID(), file });
    }
    if (next.length > items.length) { onError(""); onChange(next); }
  };
  const addLibraryImage = (image) => {
    if (selectedIds.has(image.id) || items.length >= 30) return;
    onError("");
    onChange([...items, { kind: "library", key: crypto.randomUUID(), image }]);
  };
  const addGeneratedImages = (images) => {
    const alreadySelected = new Set(items.filter((item) => item.kind === "library").map((item) => item.image.id));
    const additions = images.filter((image) => !alreadySelected.has(image.id)).slice(0, Math.max(0, 30 - items.length));
    if (!additions.length) return;
    onChange([...items, ...additions.map((image) => ({ kind: "library", key: crypto.randomUUID(), image }))]);
    onError("");
    void Promise.resolve(onLibraryImagesRefresh?.()).catch(() => {});
  };
  const dropLibraryImage = (event, index = items.length) => {
    const id = event.dataTransfer.getData("application/x-library-image");
    if (!id) return false;
    const image = libraryImages.find((item) => item.id === id);
    if (!image || selectedIds.has(id) || items.length >= 30) return true;
    const next = [...items];
    next.splice(index, 0, { kind: "library", key: crypto.randomUUID(), image });
    onError("");
    onChange(next);
    return true;
  };
  const reorder = (toIndex) => {
    if (draggedIndex === null || draggedIndex === toIndex) return;
    const next = [...items];
    const [item] = next.splice(draggedIndex, 1);
    next.splice(toIndex, 0, item);
    onChange(next);
    setDraggedIndex(null);
  };

  return <section className="rounded-xl border border-white/10 bg-[#151823] p-5 shadow-sm md:p-6">
    <div className="mb-4 flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-indigo-500/10 text-indigo-300"><ImagePlus size={20} /></span><div><h2 className="font-semibold text-white">Story visuals <span className="text-slate-500">({items.length}/30)</span></h2><p className="text-xs text-slate-500">Mix images and video clips, then drag cards to set their order.</p></div></div>
    <div className="grid min-h-28 grid-cols-2 gap-3 rounded-lg sm:grid-cols-3 lg:grid-cols-4" onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); dropLibraryImage(event); }}>
      {items.map((item, index) => {
        const image = item.kind === "library" ? item.image : null;
        const src = image?.url || previews[item.key];
        const title = image?.name || item.file.name;
        const isVideo = item.kind === "videoUpload" || image?.mediaType === "video";
        return <article key={item.key} draggable={!disabled} onDragStart={(event) => { setDraggedIndex(index); event.dataTransfer.setData("application/x-story-image", item.key); event.dataTransfer.effectAllowed = "move"; }} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); event.stopPropagation(); if (!dropLibraryImage(event, index)) reorder(index); }} onDragEnd={() => setDraggedIndex(null)} className={`group relative overflow-hidden rounded-xl border border-white/10 bg-[#0B0D14] ${draggedIndex === index ? "opacity-40" : ""}`}>
          {src && (isVideo ? <video src={src} muted loop playsInline autoPlay className="aspect-[4/3] w-full bg-black object-cover" /> : <img src={src} alt={title} className="aspect-[4/3] w-full object-cover" />)}
          <div className="flex min-w-0 items-center gap-1.5 p-2"><GripVertical size={15} className="shrink-0 cursor-grab text-slate-500" /><div className="min-w-0 flex-1"><p title={title} className="truncate text-xs text-slate-200">{title}</p><p className="text-[10px] text-slate-500">{isVideo ? "Video clip · looped to fill scene" : image ? "Library image" : sizeLabel(item.file.size)}</p></div><button type="button" onClick={() => onChange(items.filter((_, itemIndex) => itemIndex !== index))} disabled={disabled} aria-label={`Remove ${title}`} className="rounded-md p-1.5 text-slate-400 hover:bg-red-500/10 hover:text-red-300 disabled:opacity-50"><Trash2 size={14} /></button></div>
        </article>;
      })}
      {items.length < 30 && <><label className={`flex min-h-36 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-white/15 bg-[#0B0D14] text-center transition hover:border-indigo-400/60 ${disabled ? "pointer-events-none opacity-60" : ""}`}><ImagePlus className="mb-2 text-slate-400" size={21} /><span className="text-xs font-medium text-slate-300">Upload images</span><input type="file" multiple accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" className="sr-only" disabled={disabled} onChange={(event) => { addUploads(event.target.files || []); event.target.value = ""; }} /></label><label className={`flex min-h-36 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-white/15 bg-[#0B0D14] text-center transition hover:border-indigo-400/60 ${disabled ? "pointer-events-none opacity-60" : ""}`}><span className="mb-2 text-lg text-indigo-300">▶</span><span className="text-xs font-medium text-slate-300">Upload video clips</span><span className="mt-1 text-[10px] text-slate-500">MP4, MOV, WEBM · up to 50 MB</span><input type="file" multiple accept=".mp4,.mov,.webm,video/mp4,video/quicktime,video/webm" className="sr-only" disabled={disabled} onChange={(event) => { addVideoUploads(event.target.files || []); event.target.value = ""; }} /></label></>}
    </div>
    <PromptImageGenerator onAddImages={addGeneratedImages} disabled={disabled} availableSlots={30 - items.length} />
    {items.length > 1 && <p className="mt-3 text-xs text-slate-500">Drag any story image to change its position in the video.</p>}
    <div className="mt-6 border-t border-white/5 pt-5"><div className="mb-3 flex items-center justify-between gap-3"><div><h3 className="text-sm font-medium text-slate-200">Add from your image library</h3><p className="mt-1 text-xs text-slate-500">Selected images join the ordered story images above.</p></div><label className="relative block w-52"><Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500" /><input type="search" value={search} onChange={(event) => { setSearch(event.target.value); setLibraryPage(1); }} placeholder="Search name or tag" className="w-full rounded-lg border border-white/10 bg-[#0B0D14] py-2 pl-8 pr-2 text-xs text-white outline-none placeholder:text-slate-500 focus:border-indigo-500" /></label></div>
      {matches.length ? <><div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{visibleImages.map((image) => {
        const added = selectedIds.has(image.id);
        const full = items.length >= 30;
        return <button key={image.id} type="button" draggable={!added && !full && !disabled} onDragStart={(event) => { event.dataTransfer.setData("application/x-library-image", image.id); event.dataTransfer.effectAllowed = "copy"; }} onClick={() => addLibraryImage(image)} disabled={added || full || disabled} className={`overflow-hidden rounded-lg border text-left ${added ? "border-emerald-500/40 opacity-60" : "border-white/10 hover:border-indigo-400/60"} disabled:cursor-not-allowed`}><img src={image.url} alt={image.name} className="aspect-[4/3] w-full object-cover" /><span className="block truncate px-2 py-1.5 text-xs text-slate-300">{added ? "Added · " : "+ "}{image.name}</span></button>;
      })}</div>{pageCount > 1 && <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/5 pt-3"><p className="text-xs text-slate-500">Showing {(libraryPage - 1) * LIBRARY_PAGE_SIZE + 1}–{Math.min(libraryPage * LIBRARY_PAGE_SIZE, matches.length)} of {matches.length} images</p><div className="flex items-center gap-2"><button type="button" onClick={() => setLibraryPage((page) => Math.max(1, page - 1))} disabled={libraryPage === 1} className="rounded-md border border-white/10 px-3 py-1.5 text-xs text-slate-300 hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-40">Previous</button><span className="min-w-14 text-center text-xs text-slate-400">{libraryPage} / {pageCount}</span><button type="button" onClick={() => setLibraryPage((page) => Math.min(pageCount, page + 1))} disabled={libraryPage === pageCount} className="rounded-md border border-white/10 px-3 py-1.5 text-xs text-slate-300 hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-40">Next</button></div></div>}</> : <p className="rounded-lg border border-dashed border-white/10 p-5 text-center text-xs text-slate-500">{search ? "No tagged images match your search." : "No library images yet. Add tagged images in Settings."}</p>}
    </div>
    {error && <p role="alert" className="mt-3 text-sm text-red-300">{error}</p>}
  </section>;
}
