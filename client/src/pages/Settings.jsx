import { useEffect, useMemo, useState } from "react";
import { AudioLines, ImagePlus, LoaderCircle, Music2, Search, Trash2, Upload } from "lucide-react";
import toast from "react-hot-toast";
import { deleteLibraryAsset, getMediaLibrary, uploadLibraryAsset } from "../services/videoService";

const tagsFrom = (value) => value.split(",").map((tag) => tag.trim()).filter(Boolean);
const formatSize = (size) => size < 1024 * 1024 ? `${Math.round(size / 1024)} KB` : `${(size / 1024 / 1024).toFixed(1)} MB`;

export default function Settings() {
  const [library, setLibrary] = useState({ sounds: [], images: [] });
  const [tab, setTab] = useState("sounds");
  const [search, setSearch] = useState("");
  const [file, setFile] = useState(null);
  const [name, setName] = useState("");
  const [tags, setTags] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [removingId, setRemovingId] = useState("");
  const isSound = tab === "sounds";
  const assets = library[tab] || [];
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return query ? assets.filter((asset) => `${asset.name} ${asset.description || ""} ${(asset.tags || []).join(" ")} ${asset.category || ""}`.toLowerCase().includes(query)) : assets;
  }, [assets, search]);

  const reload = async () => setLibrary(await getMediaLibrary());
  useEffect(() => { reload().catch((error) => toast.error(error.message)).finally(() => setLoading(false)); }, []);
  useEffect(() => { setFile(null); setName(""); setTags(""); setSearch(""); }, [tab]);

  const chooseFile = (candidate) => {
    if (!candidate) return;
    setFile(candidate);
    if (!name.trim()) setName(candidate.name.replace(/\.[^.]+$/, ""));
  };
  const upload = async (event) => {
    event.preventDefault();
    if (!file || !name.trim() || saving) return;
    setSaving(true);
    try {
      await uploadLibraryAsset(tab === "sounds" ? "sounds" : "images", { file, name: name.trim(), tags });
      setFile(null); setName(""); setTags("");
      await reload();
      toast.success(`${isSound ? "Sound" : "Image"} added to your library.`);
    } catch (error) { toast.error(error.message || "Upload failed."); }
    finally { setSaving(false); }
  };
  const remove = async (asset) => {
    setRemovingId(asset.id);
    try {
      await deleteLibraryAsset(isSound ? "sounds" : "images", asset.id);
      await reload();
      toast.success(`${isSound ? "Sound" : "Image"} removed from the library.`);
    } catch (error) { toast.error(error.message || "Could not remove this item."); }
    finally { setRemovingId(""); }
  };

  return <main className="mx-auto w-full max-w-6xl p-6 md:p-9 lg:p-11">
    <header className="mb-8"><span className="text-[11px] font-semibold tracking-[0.18em] text-indigo-400">WORKSPACE SETTINGS</span><h1 className="mt-2 text-[30px] font-bold tracking-tight text-white">Media library</h1><p className="mt-2 text-sm text-slate-400">Upload, tag, search, and reuse your sounds and images across videos.</p></header>
    <div className="mb-6 flex gap-2 border-b border-white/10 pb-3">
      {[{ id: "sounds", label: "Sounds", Icon: AudioLines }, { id: "images", label: "Images", Icon: ImagePlus }].map(({ id, label, Icon }) => <button key={id} type="button" onClick={() => setTab(id)} className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium ${tab === id ? "bg-indigo-500/15 text-indigo-200" : "text-slate-400 hover:bg-white/5 hover:text-white"}`}><Icon size={17} />{label}<span className="rounded-full bg-white/5 px-2 py-0.5 text-[11px]">{library[id].length}</span></button>)}
    </div>
    <section className="mb-7 rounded-2xl border border-white/10 bg-[#151823] p-5 md:p-6">
      <div className="mb-4 flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-indigo-500/10 text-indigo-300">{isSound ? <Music2 size={20} /> : <ImagePlus size={20} />}</span><div><h2 className="font-semibold text-white">Add {isSound ? "a sound" : "an image"}</h2><p className="text-xs text-slate-500">{isSound ? "MP3, WAV, or M4A · up to 50 MB" : "JPG, PNG, or WEBP · up to 20 MB"}</p></div></div>
      <form onSubmit={upload} className="grid gap-4 md:grid-cols-2">
        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-white/15 bg-[#0B0D14] p-4 text-sm text-slate-300 hover:border-indigo-400/60"><Upload size={18} className="text-indigo-300" /><span className="min-w-0 flex-1 truncate">{file?.name || `Choose ${isSound ? "an audio file" : "an image"}`}</span><input type="file" accept={isSound ? ".mp3,.wav,.m4a,audio/mpeg,audio/wav,audio/mp4" : ".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"} className="sr-only" onChange={(event) => { chooseFile(event.target.files?.[0]); event.target.value = ""; }} /></label>
        <input value={name} onChange={(event) => setName(event.target.value)} maxLength={120} placeholder="Name this library item" required className="rounded-xl border border-white/10 bg-[#0B0D14] px-4 py-3 text-sm text-white outline-none placeholder:text-slate-500 focus:border-indigo-500" />
        <input value={tags} onChange={(event) => setTags(event.target.value)} placeholder="Tags, separated by commas" className="rounded-xl border border-white/10 bg-[#0B0D14] px-4 py-3 text-sm text-white outline-none placeholder:text-slate-500 focus:border-indigo-500" />
        <button type="submit" disabled={!file || !name.trim() || saving} className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50">{saving ? <><LoaderCircle size={16} className="animate-spin" />Adding…</> : <><Upload size={16} />Add to library</>}</button>
      </form>
      {file && <p className="mt-3 text-xs text-slate-500">{formatSize(file.size)} · {tagsFrom(tags).length} tags</p>}
    </section>
    <section className="rounded-2xl border border-white/10 bg-[#151823] p-5 md:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4"><div><h2 className="font-semibold text-white">Your {isSound ? "sounds" : "images"}</h2><p className="mt-1 text-xs text-slate-500">Search by name, category, or tag.</p></div><label className="relative block w-full sm:w-72"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" /><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={`Search ${isSound ? "sounds" : "images"}…`} className="w-full rounded-lg border border-white/10 bg-[#0B0D14] py-2.5 pl-9 pr-3 text-sm text-white outline-none placeholder:text-slate-500 focus:border-indigo-500" /></label></div>
      {loading ? <div className="py-12 text-center text-sm text-slate-400"><LoaderCircle className="mr-2 inline animate-spin" size={16} />Loading library…</div> : !filtered.length ? <div className="rounded-xl border border-dashed border-white/10 py-12 text-center text-sm text-slate-400">{search ? "No items match your search." : `No ${isSound ? "sounds" : "images"} in the library yet.`}</div> : <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{filtered.map((asset) => <article key={asset.id} className="overflow-hidden rounded-xl border border-white/10 bg-[#0B0D14]">
        {isSound ? <div className="p-4"><div className="mb-3 flex items-start justify-between gap-3"><div><h3 className="text-sm font-semibold text-white">{asset.name}</h3><p className="mt-1 text-xs text-slate-500">{asset.category || asset.filename} {asset.builtin ? "· built-in" : "· uploaded"}</p></div><button type="button" onClick={() => remove(asset)} disabled={removingId === asset.id} aria-label={`Remove ${asset.name}`} className="rounded-lg p-2 text-slate-400 hover:bg-red-500/10 hover:text-red-300 disabled:opacity-50"><Trash2 size={15} /></button></div><audio controls preload="none" src={asset.url} className="h-9 w-full" /></div> : <><img src={asset.url} alt={asset.name} className="aspect-[4/3] w-full object-cover" /><div className="p-3"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><h3 className="truncate text-sm font-semibold text-white">{asset.name}</h3><p className="mt-1 truncate text-xs text-slate-500">{asset.filename}</p></div><button type="button" onClick={() => remove(asset)} disabled={removingId === asset.id} aria-label={`Delete ${asset.name}`} className="rounded-lg p-2 text-slate-400 hover:bg-red-500/10 hover:text-red-300 disabled:opacity-50"><Trash2 size={15} /></button></div></div></>}
        {!!asset.tags?.length && <div className="flex flex-wrap gap-1.5 border-t border-white/5 px-3 py-2.5">{asset.tags.map((tag) => <span key={tag} className="rounded-md bg-indigo-500/10 px-2 py-1 text-[10px] text-indigo-200">{tag}</span>)}</div>}
      </article>)}</div>}
    </section>
  </main>;
}
