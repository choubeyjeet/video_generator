import { useEffect, useState } from "react";
import { Clock3, Film, ImagePlus, Plus, Search, Upload, X } from "lucide-react";
import SceneCard from "./SceneCard";
import { getMediaLibrary } from "../services/videoService";

export default function SceneTimeline({ scenes, images = [], selectedId, onSelect, onScenesChange, onAddScenes, onUploadImages, onAttachLibraryImages, disabled = false, videoType = "shorts", totalDuration = 0 }) {
  const [dragIndex, setDragIndex] = useState(null);
  const [showAddDialog, setShowAddDialog] = useState(false);
  const duplicate = (scene) => {
    const index = scenes.findIndex((item) => item.id === scene.id);
    const copy = { ...scene, id: crypto.randomUUID(), image: { ...scene.image }, subtitle: { ...scene.subtitle }, imageSettings: { ...scene.imageSettings } };
    const next = [...scenes]; next.splice(index + 1, 0, copy); onScenesChange(next); onSelect(copy.id);
  };
  const remove = (scene) => {
    if (scenes.length <= 1) return;
    const index = scenes.findIndex((item) => item.id === scene.id);
    const next = scenes.filter((item) => item.id !== scene.id); onScenesChange(next);
    if (selectedId === scene.id) onSelect(next[Math.min(index, next.length - 1)].id);
  };
  const drop = (targetIndex) => {
    if (dragIndex === null || dragIndex === targetIndex) return;
    const next = [...scenes]; const [scene] = next.splice(dragIndex, 1); next.splice(targetIndex, 0, scene); onScenesChange(next); setDragIndex(null);
  };
  return <section className="rounded-2xl border border-white/10 bg-[#151823] p-4 md:p-5">
    <header className="mb-4 flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-2"><Film size={17} className="text-indigo-300" /><h2 className="font-semibold text-white">Scene timeline</h2><span className="rounded-full bg-white/5 px-2 py-0.5 text-xs text-slate-400">{scenes.length} scenes</span><span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/10 px-2 py-1 text-xs text-indigo-200"><Clock3 size={13} />{formatTime(totalDuration)}</span></div><div className="flex items-center gap-3"><p className="hidden text-xs text-slate-500 sm:block">Drag to reorder · ← → to step through scenes</p><button type="button" onClick={() => setShowAddDialog(true)} disabled={disabled || scenes.length >= 60} className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"><Plus size={14} />Add scene</button></div></header>
    <div className="flex gap-3 overflow-x-auto pb-2">{scenes.map((scene, index) => { const startTime = scenes.slice(0, index).reduce((sum, item) => sum + (Number(item.duration) || 0), 0); return <SceneCard key={scene.id} scene={scene} index={index} startTime={startTime} selected={scene.id === selectedId} onSelect={() => onSelect(scene.id)} onDuplicate={() => duplicate(scene)} onDelete={() => remove(scene)} disabled={disabled || scenes.length <= 1} videoType={videoType} onDragStart={() => setDragIndex(index)} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); drop(index); }} />; })}</div>
    {showAddDialog && <AddScenesDialog images={images} maxScenes={60 - scenes.length} disabled={disabled} onClose={() => setShowAddDialog(false)} onAdd={onAddScenes} onUpload={onUploadImages} onAttachLibrary={onAttachLibraryImages} />}
  </section>;
}

function AddScenesDialog({ images, maxScenes, disabled, onClose, onAdd, onUpload, onAttachLibrary }) {
  const [selectedIds, setSelectedIds] = useState([]);
  const [query, setQuery] = useState("");
  const [source, setSource] = useState("project");
  const [libraryImages, setLibraryImages] = useState([]);
  const [libraryLoading, setLibraryLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    getMediaLibrary().then((result) => { if (active) setLibraryImages(result.images || []); })
      .catch((loadError) => { if (active) setError(loadError.message || "Could not load the saved image library."); })
      .finally(() => { if (active) setLibraryLoading(false); });
    return () => { active = false; };
  }, []);
  const sourceImages = source === "project"
    ? images.map((image) => ({ ...image, key: `project:${image.storedFilename}`, displayName: image.filename, source: "project" }))
    : libraryImages.map((image) => ({ ...image, key: `library:${image.id}`, displayName: image.name, source: "library" }));
  const matches = sourceImages.filter((image) => `${image.displayName || ""} ${(image.tags || []).join(" ")}`.toLowerCase().includes(query.trim().toLowerCase()));
  const pageCount = Math.max(1, Math.ceil(matches.length / 24));
  const visibleImages = matches.slice((page - 1) * 24, page * 24);
  useEffect(() => { setPage(1); }, [source, query]);
  useEffect(() => { if (page > pageCount) setPage(pageCount); }, [page, pageCount]);
  const toggle = (id) => setSelectedIds((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id]);
  const addSelected = async () => {
    const selectedProjectImages = images.filter((image) => selectedIds.includes(`project:${image.storedFilename}`));
    const selectedLibraryIds = libraryImages.filter((image) => selectedIds.includes(`library:${image.id}`)).map((image) => image.id);
    setBusy(true); setError("");
    try {
      let attachedLibraryImages = [];
      if (selectedLibraryIds.length) {
        const result = await onAttachLibrary(selectedLibraryIds.slice(0, Math.max(0, maxScenes - selectedProjectImages.length)));
        attachedLibraryImages = (result.addedLibraryImages || []).map((entry) => entry.image);
      }
      const selectedImages = [...selectedProjectImages, ...attachedLibraryImages].slice(0, maxScenes);
      if (selectedImages.length) { onAdd(selectedImages); onClose(); }
    } catch (addError) { setError(addError.message || "Could not add the selected library images."); }
    finally { setBusy(false); }
  };
  const uploadFiles = async (event, mediaType) => {
    const files = Array.from(event.target.files || []);
    event.target.value = "";
    if (!files.length) return;
    const limit = Math.min(maxScenes, 30, Math.max(0, 60 - images.length));
    if (files.length > limit) { setError(`Choose up to ${limit} ${mediaType === "video" ? "video clip" : "image"}${limit === 1 ? "" : "s"} for this project.`); return; }
    const invalid = files.find((file) => mediaType === "video"
      ? !/\.(mp4|mov|webm)$/i.test(file.name) || !["video/mp4", "video/quicktime", "video/webm"].includes(file.type) || file.size > 50 * 1024 * 1024
      : !/\.(jpe?g|png|webp)$/i.test(file.name) || !["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 20 * 1024 * 1024);
    if (invalid) { setError(mediaType === "video" ? `${invalid.name}: use MP4, MOV, or WEBM clips up to 50 MB.` : `${invalid.name}: use JPG, PNG, or WEBP images up to 20 MB.`); return; }
    setBusy(true); setError("");
    try {
      const result = await onUpload(files);
      onAdd(result.addedMedia || result.addedImages || []);
      onClose();
    } catch (uploadError) { setError(uploadError.message || "Could not upload these images."); }
    finally { setBusy(false); }
  };
  return <div className="fixed inset-0 z-[70] grid place-items-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm"><section role="dialog" aria-modal="true" aria-labelledby="add-scenes-title" className="my-auto w-full max-w-3xl rounded-2xl border border-white/10 bg-[#151823] p-5 shadow-2xl md:p-6"><header className="flex items-start justify-between gap-4"><div><h2 id="add-scenes-title" className="text-lg font-semibold text-white">Add visuals to timeline</h2><p className="mt-1 text-sm text-slate-400">Choose existing project or saved library images, or upload images and video clips. Each becomes a scene.</p></div><button type="button" onClick={onClose} disabled={busy} aria-label="Close" className="rounded-lg p-1 text-slate-400 hover:bg-white/5 hover:text-white disabled:opacity-50"><X size={18} /></button></header>
    <div className="mt-5 flex flex-wrap items-center justify-between gap-3"><div className="flex rounded-lg border border-white/10 bg-[#0B0D14] p-1"><button type="button" onClick={() => setSource("project")} className={`rounded-md px-3 py-2 text-xs ${source === "project" ? "bg-indigo-500/20 text-indigo-200" : "text-slate-400 hover:text-white"}`}>Project ({images.length})</button><button type="button" onClick={() => setSource("library")} className={`rounded-md px-3 py-2 text-xs ${source === "library" ? "bg-indigo-500/20 text-indigo-200" : "text-slate-400 hover:text-white"}`}>Saved library ({libraryLoading ? "…" : libraryImages.length})</button></div><div className="flex flex-wrap gap-2"><label className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border border-white/10 px-3 py-2.5 text-xs font-medium text-slate-200 hover:border-indigo-400/50 ${disabled || busy || maxScenes < 1 ? "cursor-not-allowed opacity-50" : ""}`}><Upload size={14} />{busy ? "Working…" : "Upload images"}<input type="file" multiple accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" className="sr-only" disabled={disabled || busy || maxScenes < 1} onChange={(event) => uploadFiles(event, "image")} /></label><label className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border border-white/10 px-3 py-2.5 text-xs font-medium text-slate-200 hover:border-indigo-400/50 ${disabled || busy || maxScenes < 1 ? "cursor-not-allowed opacity-50" : ""}`}><Film size={14} />{busy ? "Working…" : "Upload videos"}<input type="file" multiple accept=".mp4,.mov,.webm,video/mp4,video/quicktime,video/webm" className="sr-only" disabled={disabled || busy || maxScenes < 1} onChange={(event) => uploadFiles(event, "video")} /></label></div></div>
    <div className="mt-3 flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-slate-500">{source === "library" ? "Saved in Settings → Manage images" : "Project images and video clips already attached"}</p><label className="relative block w-full sm:w-64"><Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={`Search ${source === "library" ? "saved" : "project"} visuals`} className="w-full rounded-lg border border-white/10 bg-[#0B0D14] py-2.5 pl-9 pr-3 text-xs text-white outline-none placeholder:text-slate-500 focus:border-indigo-500" /></label></div>
    <div className="mt-4 max-h-[55vh] overflow-y-auto pr-1">{source === "library" && libraryLoading ? <p className="rounded-lg border border-dashed border-white/10 p-8 text-center text-sm text-slate-500">Loading saved images…</p> : matches.length ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{visibleImages.map((image) => { const active = selectedIds.includes(image.key); return <button key={image.key} type="button" onClick={() => toggle(image.key)} disabled={disabled || busy || selectedIds.length >= maxScenes && !active} className={`overflow-hidden rounded-lg border text-left transition ${active ? "border-indigo-400 ring-1 ring-indigo-400/60" : "border-white/10 hover:border-indigo-400/50"} disabled:cursor-not-allowed disabled:opacity-50`}>{image.mediaType === "video" ? <video src={image.url} muted loop autoPlay playsInline className="aspect-[4/3] w-full bg-black object-cover" /> : <img src={image.url} alt={image.displayName} className="aspect-[4/3] w-full object-cover" />}<span className="flex items-center gap-2 px-2 py-2 text-xs text-slate-200">{image.mediaType === "video" ? <Film size={13} className="shrink-0 text-indigo-300" /> : <ImagePlus size={13} className="shrink-0 text-indigo-300" />}<span className="truncate">{image.displayName}</span></span></button>; })}</div> : <p className="rounded-lg border border-dashed border-white/10 p-8 text-center text-sm text-slate-500">{query ? "No visuals match your search." : source === "library" ? "Your saved image library is empty. Add images in Settings → Manage images." : "No visuals are attached to this project yet. Upload images or videos to add scenes."}</p>}</div>
    {matches.length > 24 && <div className="mt-3 flex items-center justify-between text-xs text-slate-500"><span>Showing {(page - 1) * 24 + 1}–{Math.min(page * 24, matches.length)} of {matches.length}</span><div className="flex items-center gap-2"><button type="button" onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={page === 1} className="rounded border border-white/10 px-2.5 py-1.5 text-slate-300 disabled:opacity-40">Previous</button><span>{page}/{pageCount}</span><button type="button" onClick={() => setPage((value) => Math.min(pageCount, value + 1))} disabled={page === pageCount} className="rounded border border-white/10 px-2.5 py-1.5 text-slate-300 disabled:opacity-40">Next</button></div></div>}
    {error && <p role="alert" className="mt-3 rounded-lg border border-red-400/20 bg-red-400/10 p-3 text-xs text-red-200">{error}</p>}
    <footer className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/5 pt-4"><p className="text-xs text-slate-500">{scenesLabel(selectedIds.length, maxScenes)} · {images.length}/60 project visuals</p><div className="flex gap-2"><button type="button" onClick={onClose} disabled={busy} className="rounded-lg px-3 py-2 text-xs text-slate-400 hover:text-white">Cancel</button><button type="button" onClick={addSelected} disabled={disabled || busy || !selectedIds.length} className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"><Plus size={14} />Add {Math.min(selectedIds.length, maxScenes)} scene{Math.min(selectedIds.length, maxScenes) === 1 ? "" : "s"}</button></div></footer>
  </section></div>;
}

function scenesLabel(selected, maxScenes) { return `${selected} selected · ${maxScenes} scene${maxScenes === 1 ? "" : "s"} available`; }

function formatTime(seconds) { const value = Math.max(0, Math.floor(Number(seconds) || 0)); return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, "0")}`; }
