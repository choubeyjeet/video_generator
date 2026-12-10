import { useMemo, useState } from "react";
import { Check, Search } from "lucide-react";

export default function LibraryImagePicker({ images, selectedIds, onChange, maxSelectable = 30 }) {
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);
  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    const matches = term ? images.filter((image) => `${image.name} ${(image.tags || []).join(" ")}`.toLowerCase().includes(term)) : images;
    return term || showAll ? matches : matches.slice(0, 6);
  }, [images, query, showAll]);
  const toggle = (id) => {
    if (selectedIds.includes(id)) onChange(selectedIds.filter((selected) => selected !== id));
    else if (selectedIds.length < maxSelectable) onChange([...selectedIds, id]);
  };

  return <section className="rounded-xl border border-white/10 bg-[#151823] p-5 shadow-sm md:p-6">
    <div className="mb-4"><h2 className="font-semibold text-white">Reuse library images <span className="text-slate-500">({selectedIds.length} selected)</span></h2><p className="mt-1 text-xs text-slate-500">Select images you tagged in Settings. They’ll be added after uploaded images.</p></div>
    {images.length > 0 && <label className="relative mb-4 block"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" /><input type="search" value={query} onChange={(event) => { setQuery(event.target.value); setShowAll(false); }} placeholder="Search library images and tags…" className="w-full rounded-lg border border-white/10 bg-[#0B0D14] py-2.5 pl-9 pr-3 text-sm text-white outline-none placeholder:text-slate-500 focus:border-indigo-500" /></label>}
    {!images.length ? <p className="rounded-lg border border-dashed border-white/10 p-5 text-center text-xs text-slate-500">Your image library is empty. Add tagged images in Settings.</p> : <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{visible.map((image) => {
      const selected = selectedIds.includes(image.id);
      const disabled = !selected && selectedIds.length >= maxSelectable;
      return <button key={image.id} type="button" onClick={() => toggle(image.id)} disabled={disabled} aria-pressed={selected} className={`relative overflow-hidden rounded-xl border text-left transition ${selected ? "border-indigo-400 ring-2 ring-indigo-500/30" : "border-white/10 hover:border-indigo-400/50"} disabled:cursor-not-allowed disabled:opacity-40`}><img src={image.url} alt={image.name} className="aspect-[4/3] w-full object-cover" /><span className="block truncate px-2.5 py-2 text-xs text-slate-200">{image.name}</span>{selected && <span className="absolute right-2 top-2 grid size-6 place-items-center rounded-full bg-indigo-500 text-white"><Check size={14} /></span>}</button>;
    })}{!visible.length && <p className="col-span-full py-6 text-center text-xs text-slate-500">No library images match your search.</p>}</div>}
    {!query && images.length > 6 && <button type="button" onClick={() => setShowAll((shown) => !shown)} className="mt-3 text-xs font-medium text-indigo-300 hover:text-indigo-200">{showAll ? "Show fewer images" : `Browse all ${images.length} images`}</button>}
  </section>;
}
