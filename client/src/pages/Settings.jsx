import { useEffect, useMemo, useState } from "react";
import { AudioLines, ImagePlus, LoaderCircle, Music2, Search, Trash2, Upload } from "lucide-react";
import toast from "react-hot-toast";
import { deleteLibraryAsset, getCloudflareUsage, getMediaLibrary, getSarvamSpeechAccounts, uploadLibraryAsset } from "../services/videoService";

const tagsFrom = (value) => value.split(",").map((tag) => tag.trim()).filter(Boolean);
const formatSize = (size) => size < 1024 * 1024 ? `${Math.round(size / 1024)} KB` : `${(size / 1024 / 1024).toFixed(1)} MB`;
const EFFECTS_KEY = "video-generator-effects-v1";
const effectDefaults = [{ id: "snow", name: "Gentle snowfall", type: "snow", size: 1, speed: 1, density: 34, color: "#ffffff" }, { id: "rain", name: "Soft rain", type: "rain", size: 1, speed: 1, density: 34, color: "#d3e6ff" }, { id: "sparkles", name: "Golden sparkles", type: "sparkles", size: 1, speed: 1, density: 34, color: "#ffd370" }];

export default function Settings() {
  const [library, setLibrary] = useState({ sounds: [], images: [] });
  const [tab, setTab] = useState("sounds");
  const [settingsTab, setSettingsTab] = useState("library");
  const [cloudflareUsage, setCloudflareUsage] = useState([]);
  const [sarvamAccounts, setSarvamAccounts] = useState([]);
  const [usageLoading, setUsageLoading] = useState(false);
  const [usageError, setUsageError] = useState("");
  const [sarvamQuota, setSarvamQuota] = useState(() => { try { return JSON.parse(localStorage.getItem("sarvam-quota-status") || "{}"); } catch { return {}; } });
  const [page, setPage] = useState(1);
  const [effectPage, setEffectPage] = useState(1);
  const [search, setSearch] = useState("");
  const [file, setFile] = useState(null);
  const [name, setName] = useState("");
  const [tags, setTags] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [removingId, setRemovingId] = useState("");
  const [selectedAssetIds, setSelectedAssetIds] = useState([]);
  const [deletingSelected, setDeletingSelected] = useState(false);
  const [effects, setEffects] = useState(() => { try { return JSON.parse(localStorage.getItem(EFFECTS_KEY)) || effectDefaults; } catch { return effectDefaults; } });
  const [draftEffect, setDraftEffect] = useState({ name: "", type: "snow", symbol: "❄", size: 1, speed: 1, density: 34, color: "#ffffff" });
  const isSound = tab === "sounds";
  const assets = library[tab] || [];
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return query ? assets.filter((asset) => `${asset.name} ${asset.description || ""} ${(asset.tags || []).join(" ")} ${asset.category || ""}`.toLowerCase().includes(query)) : assets;
  }, [assets, search]);
  const pageSize = 9;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visibleAssets = filtered.slice((page - 1) * pageSize, page * pageSize);
  const effectPageSize = 6;
  const effectPageCount = Math.max(1, Math.ceil(effects.length / effectPageSize));
  const visibleEffects = effects.slice((effectPage - 1) * effectPageSize, effectPage * effectPageSize);

  const reload = async () => setLibrary(await getMediaLibrary());
  useEffect(() => { reload().catch((error) => toast.error(error.message)).finally(() => setLoading(false)); }, []);
  const refreshUsage = async () => {
    setUsageLoading(true); setUsageError("");
    try {
      const [cloudflare, sarvam] = await Promise.all([getCloudflareUsage(), getSarvamSpeechAccounts()]);
      setCloudflareUsage(cloudflare); setSarvamAccounts(sarvam);
    } catch (error) { setUsageError(error.message || "Could not load usage information."); }
    finally { setUsageLoading(false); }
  };
  useEffect(() => {
    if (settingsTab === "usage") refreshUsage();
  }, [settingsTab]);
  useEffect(() => {
    const update = () => { try { setSarvamQuota(JSON.parse(localStorage.getItem("sarvam-quota-status") || "{}")); } catch { setSarvamQuota({}); } };
    window.addEventListener("sarvam-quota-status-change", update);
    window.addEventListener("storage", update);
    return () => { window.removeEventListener("sarvam-quota-status-change", update); window.removeEventListener("storage", update); };
  }, []);
  useEffect(() => { setFile(null); setName(""); setTags(""); setSearch(""); setPage(1); setSelectedAssetIds([]); }, [tab]);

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
    if (deletingSelected) return;
    setRemovingId(asset.id);
    try {
      await deleteLibraryAsset(isSound ? "sounds" : "images", asset.id);
      setSelectedAssetIds((current) => current.filter((id) => id !== asset.id));
      await reload();
      toast.success(`${isSound ? "Sound" : "Image"} removed from the library.`);
    } catch (error) { toast.error(error.message || "Could not remove this item."); }
    finally { setRemovingId(""); }
  };
  const toggleSelectAll = () => {
    const visibleIds = filtered.map((asset) => asset.id);
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedAssetIds.includes(id));
    setSelectedAssetIds((current) => allSelected ? current.filter((id) => !visibleIds.includes(id)) : [...new Set([...current, ...visibleIds])]);
  };
  const removeSelected = async () => {
    if (!selectedAssetIds.length || deletingSelected) return;
    setDeletingSelected(true);
    try {
      const idsToDelete = [...selectedAssetIds];
      const deleted = [];
      const failed = [];
      for (const id of idsToDelete) {
        try { await deleteLibraryAsset(isSound ? "sounds" : "images", id); deleted.push(id); }
        catch { failed.push(id); }
      }
      setSelectedAssetIds((current) => current.filter((id) => !deleted.includes(id)));
      await reload();
      if (failed.length) toast.error(`${deleted.length} removed; ${failed.length} could not be deleted.`);
      else toast.success(`${deleted.length} ${isSound ? "sounds" : "images"} removed from the library.`);
    } catch (error) { toast.error(error.message || "Could not delete selected items."); }
    finally { setDeletingSelected(false); }
  };
  const saveEffects = (next) => { setEffects(next); setEffectPage((current) => Math.min(current, Math.max(1, Math.ceil(next.length / effectPageSize)))); localStorage.setItem(EFFECTS_KEY, JSON.stringify(next)); };
  const saveEffect = (event) => { event.preventDefault(); if (!draftEffect.name.trim()) return; saveEffects([...effects, { ...draftEffect, name: draftEffect.name.trim(), id: `custom-${Date.now()}` }]); setDraftEffect({ name: "", type: "snow", symbol: "❄", size: 1, speed: 1, density: 34, color: "#ffffff" }); toast.success("Effect saved."); };

  return <main className="mx-auto w-full max-w-6xl p-6 md:p-9 lg:p-11">
    <header className="mb-8"><span className="text-[11px] font-semibold tracking-[0.18em] text-indigo-400">WORKSPACE SETTINGS</span><h1 className="mt-2 text-[30px] font-bold tracking-tight text-white">Settings</h1><p className="mt-2 text-sm text-slate-400">Manage reusable media and visual effects for your videos.</p></header>
    <div className="mb-6 flex gap-2 border-b border-white/10 pb-3">{[{id:"library",label:"Media library"},{id:"effects",label:"Manage effects"},{id:"usage",label:"Usage & quota"}].map((item)=><button key={item.id} type="button" onClick={()=>setSettingsTab(item.id)} className={`rounded-lg px-4 py-2.5 text-sm font-medium ${settingsTab===item.id?"bg-indigo-500/15 text-indigo-200":"text-slate-400 hover:bg-white/5 hover:text-white"}`}>{item.label}</button>)}</div>
    {settingsTab === "usage" && <section className="space-y-5">
      <div className="flex items-center justify-between gap-3"><div><h2 className="font-semibold text-white">Account usage</h2><p className="mt-1 text-xs text-slate-500">Refresh to check the configured provider accounts.</p></div><button type="button" onClick={refreshUsage} disabled={usageLoading} className="rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-200 hover:bg-white/5 disabled:opacity-50">{usageLoading ? "Refreshing…" : "Refresh usage"}</button></div>
      {usageError && <p className="rounded-lg border border-red-400/20 bg-red-500/5 p-3 text-sm text-red-200">{usageError}</p>}
      <article className="rounded-2xl border border-white/10 bg-[#151823] p-5"><h3 className="font-semibold text-white">Cloudflare · Workers AI billable usage</h3><p className="mt-1 text-xs leading-5 text-slate-400">This endpoint reports billable overage for the current billing period. It does not report usage inside the free daily allocation or remaining neurons. Cloudflare’s Workers AI dashboard is the source for daily neuron usage.</p><a href="https://dash.cloudflare.com/?to=/:account/workers-ai" target="_blank" rel="noreferrer" className="mt-2 inline-block text-xs text-indigo-300 hover:text-indigo-200">Open Workers AI dashboard ↗</a><div className="mt-4 space-y-3">{cloudflareUsage.map((account)=><div key={account.id} className="rounded-xl border border-white/5 bg-[#0B0D14] p-3"><p className="text-sm font-medium text-white">{account.label}</p>{!account.ok ? <p className="mt-1 text-xs text-amber-200">{account.message}</p> : account.records.length ? account.records.map((row,index)=><p key={index} className="mt-1 text-xs text-slate-300">{row.service}: {row.quantity ?? "—"} {row.unit} · billable cost {row.cost == null ? "not provided" : `$${Number(row.cost).toFixed(4)}`}</p>) : <p className="mt-1 text-xs text-slate-400">No billable Workers AI overage was returned. This is expected when usage stays within the free allocation; this panel cannot calculate remaining daily neurons.</p>}</div>)}{!usageLoading && !cloudflareUsage.length && <p className="text-xs text-slate-500">No Cloudflare accounts are configured.</p>}</div></article>
      <article className="rounded-2xl border border-white/10 bg-[#151823] p-5"><h3 className="font-semibold text-white">Sarvam · last speech request</h3><p className="mt-1 text-xs leading-5 text-slate-400">Sarvam’s live credit balance is available in its Billing dashboard. Here we show the last request result per configured API key; credits may be shared at organization level.</p><div className="mt-4 space-y-3">{sarvamAccounts.map((account)=>{const record=sarvamQuota[account.id];return <div key={account.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/5 bg-[#0B0D14] p-3"><p className="text-sm font-medium text-white">{account.label} · {account.accountHint}</p><p className={`text-xs ${record?.status === "exhausted" ? "text-red-300" : record?.status === "available" ? "text-emerald-300" : "text-slate-400"}`}>{record?.status === "exhausted" ? "Out of credits reported by last request" : record?.status === "available" ? "Last speech request succeeded" : "Not checked yet"}{record?.checkedAt ? ` · ${new Date(record.checkedAt).toLocaleString()}` : ""}</p></div>})}{!usageLoading && !sarvamAccounts.length && <p className="text-xs text-slate-500">No Sarvam accounts are configured.</p>}</div></article>
    </section>}
    {settingsTab === "effects" && <section className="mb-7 rounded-2xl border border-white/10 bg-[#151823] p-5 md:p-6"><div className="mb-5"><h2 className="font-semibold text-white">Manage effects</h2><p className="mt-1 text-xs text-slate-500">Create reusable effect profiles. Profiles are saved in this browser and appear in video creation.</p></div>
      <form onSubmit={saveEffect} className="grid gap-4 lg:grid-cols-[1fr_1.4fr]"><div className="grid gap-3 sm:grid-cols-2"><input value={draftEffect.name} onChange={(e) => setDraftEffect({ ...draftEffect, name: e.target.value })} maxLength={40} required placeholder="Effect name" className="rounded-lg border border-white/10 bg-[#0B0D14] px-3 py-2.5 text-sm text-white"/><select value={draftEffect.type} onChange={(e) => { const type=e.target.value; setDraftEffect({ ...draftEffect, type, symbol: type==='snow'?'❄':type==='petals'?'✿':type==='fireflies'?'●':type==='rain'?'│':'✦' }); }} className="rounded-lg border border-white/10 bg-[#0B0D14] px-3 py-2.5 text-sm text-white"><option value="snow">Snow</option><option value="rain">Rain</option><option value="sparkles">Sparkles</option><option value="starsDown">Stars</option><option value="petals">Petals</option><option value="fireflies">Fireflies</option></select><label className="text-xs text-slate-400">Particle / symbol<input value={draftEffect.symbol} onChange={(e)=>setDraftEffect({...draftEffect,symbol:e.target.value.slice(0,4)})} maxLength={4} className="mt-1 w-full rounded-lg border border-white/10 bg-[#0B0D14] px-3 py-2 text-base text-white" placeholder="✦"/></label>
      {[['size','Size',0.5,5,0.1],['speed','Speed',0.3,2,0.1],['density','Density',8,80,1]].map(([key,label,min,max,step])=><label key={key} className="text-xs text-slate-400">{label}: {draftEffect[key]}<input type="range" min={min} max={max} step={step} value={draftEffect[key]} onChange={(e)=>setDraftEffect({...draftEffect,[key]:Number(e.target.value)})} className="mt-2 w-full accent-indigo-500"/></label>)}<label className="text-xs text-slate-400">Color<input type="color" value={draftEffect.color} onChange={(e)=>setDraftEffect({...draftEffect,color:e.target.value})} className="mt-2 h-9 w-full rounded bg-[#0B0D14]"/></label><button className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white">Save custom effect</button></div><EffectPreview effect={draftEffect}/></form>
      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{visibleEffects.map((effect)=><article key={effect.id} className="rounded-xl border border-white/10 bg-[#0B0D14] p-4"><div className="flex items-center justify-between"><div><h3 className="text-sm font-semibold text-white">{effect.name}</h3><p className="mt-1 text-xs capitalize text-slate-500">{effect.type} · size {effect.size} · speed {effect.speed} · density {effect.density}</p></div><input type="color" aria-label={`${effect.name} color`} value={effect.color} onChange={(e)=>saveEffects(effects.map((item)=>item.id===effect.id?{...item,color:e.target.value}:item))} className="h-9 w-12 rounded bg-transparent"/></div><EffectPreview effect={effect}/><label className="mt-2 block text-[10px] text-slate-500">Particle symbol<input value={effect.symbol||""} maxLength={4} onChange={(e)=>saveEffects(effects.map((item)=>item.id===effect.id?{...item,symbol:e.target.value}:item))} className="mt-1 w-full rounded border border-white/10 bg-[#151823] px-2 py-1 text-sm text-white"/></label><div className="mt-3 flex gap-2">{[['size',0.5,5],['speed',0.3,2],['density',8,80]].map(([key,min,max])=><label key={key} className="flex-1 text-[10px] text-slate-500">{key}<input type="range" min={min} max={max} step={key==='density'?1:0.1} value={effect[key]} onChange={(e)=>saveEffects(effects.map((item)=>item.id===effect.id?{...item,[key]:Number(e.target.value)}:item))} className="block w-full accent-indigo-500"/></label>)}</div><button type="button" onClick={()=>saveEffects(effects.filter((item)=>item.id!==effect.id))} className="mt-2 text-xs text-red-300">Delete profile</button></article>)}</div>
      {effectPageCount > 1 && <div className="mt-5 flex items-center justify-between border-t border-white/5 pt-4"><span className="text-xs text-slate-500">Page {effectPage} of {effectPageCount}</span><div className="flex gap-2"><button type="button" onClick={()=>setEffectPage((p)=>Math.max(1,p-1))} disabled={effectPage===1} className="rounded-md border border-white/10 px-3 py-1.5 text-xs text-slate-300 disabled:opacity-40">Previous</button><button type="button" onClick={()=>setEffectPage((p)=>Math.min(effectPageCount,p+1))} disabled={effectPage===effectPageCount} className="rounded-md border border-white/10 px-3 py-1.5 text-xs text-slate-300 disabled:opacity-40">Next</button></div></div>}
    </section>}
    {settingsTab === "library" && <>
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
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4"><div><h2 className="font-semibold text-white">Your {isSound ? "sounds" : "images"}</h2><p className="mt-1 text-xs text-slate-500">Search by name, category, or tag.</p></div><div className="flex w-full flex-wrap items-center gap-2 sm:w-auto"><button type="button" onClick={toggleSelectAll} disabled={!filtered.length || deletingSelected} className="rounded-lg border border-white/10 px-3 py-2.5 text-xs text-slate-200 hover:bg-white/5 disabled:opacity-40">{filtered.length && filtered.every((asset) => selectedAssetIds.includes(asset.id)) ? "Clear selection" : `Select all${search ? " results" : ""}`}</button>{selectedAssetIds.length > 0 && <button type="button" onClick={removeSelected} disabled={deletingSelected} className="inline-flex items-center gap-2 rounded-lg bg-red-500/15 px-3 py-2.5 text-xs font-semibold text-red-200 hover:bg-red-500/25 disabled:opacity-50">{deletingSelected ? <LoaderCircle size={14} className="animate-spin" /> : <Trash2 size={14} />}{deletingSelected ? "Deleting…" : `Delete selected (${selectedAssetIds.length})`}</button>}<label className="relative block w-full sm:w-72"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" /><input type="search" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder={`Search ${isSound ? "sounds" : "images"}…`} className="w-full rounded-lg border border-white/10 bg-[#0B0D14] py-2.5 pl-9 pr-3 text-sm text-white outline-none placeholder:text-slate-600 focus:border-indigo-500" /></label></div></div>
      {loading ? <div className="py-12 text-center text-sm text-slate-400"><LoaderCircle className="mr-2 inline animate-spin" size={16} />Loading library…</div> : !filtered.length ? <div className="rounded-xl border border-dashed border-white/10 py-12 text-center text-sm text-slate-400">{search ? "No items match your search." : `No ${isSound ? "sounds" : "images"} in the library yet.`}</div> : <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{visibleAssets.map((asset) => <article key={asset.id} className="relative overflow-hidden rounded-xl border border-white/10 bg-[#0B0D14]">
        <label className="absolute z-10 m-2 inline-flex cursor-pointer items-center gap-1 rounded bg-black/75 p-1.5 text-xs text-white"><input type="checkbox" checked={selectedAssetIds.includes(asset.id)} onChange={() => setSelectedAssetIds((current) => current.includes(asset.id) ? current.filter((id) => id !== asset.id) : [...current, asset.id])} aria-label={`Select ${asset.name}`} className="accent-indigo-500" /></label>
        {isSound ? <div className="p-4"><div className="mb-3 flex items-start justify-between gap-3"><div><h3 className="text-sm font-semibold text-white">{asset.name}</h3><p className="mt-1 text-xs text-slate-500">{asset.category || asset.filename} {asset.builtin ? "· built-in" : "· uploaded"}</p></div><button type="button" onClick={() => remove(asset)} disabled={removingId === asset.id || deletingSelected} aria-label={`Remove ${asset.name}`} className="rounded-lg p-2 text-slate-400 hover:bg-red-500/10 hover:text-red-300 disabled:opacity-50"><Trash2 size={15} /></button></div><audio controls preload="none" src={asset.url} className="h-9 w-full" /></div> : <><img src={asset.url} alt={asset.name} className="aspect-[4/3] w-full object-cover" /><div className="p-3"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><h3 className="truncate text-sm font-semibold text-white">{asset.name}</h3><p className="mt-1 truncate text-xs text-slate-500">{asset.filename}</p></div><button type="button" onClick={() => remove(asset)} disabled={removingId === asset.id || deletingSelected} aria-label={`Delete ${asset.name}`} className="rounded-lg p-2 text-slate-400 hover:bg-red-500/10 hover:text-red-300 disabled:opacity-50"><Trash2 size={15} /></button></div></div></>}
        {!!asset.tags?.length && <div className="flex flex-wrap gap-1.5 border-t border-white/5 px-3 py-2.5">{asset.tags.map((tag) => <span key={tag} className="rounded-md bg-indigo-500/10 px-2 py-1 text-[10px] text-indigo-200">{tag}</span>)}</div>}
      </article>)}</div>}
      {pageCount > 1 && <div className="mt-5 flex items-center justify-between border-t border-white/5 pt-4"><span className="text-xs text-slate-500">Showing {(page-1)*pageSize+1}–{Math.min(page*pageSize,filtered.length)} of {filtered.length}</span><div className="flex items-center gap-2"><button type="button" onClick={()=>setPage((p)=>Math.max(1,p-1))} disabled={page===1} className="rounded-md border border-white/10 px-3 py-1.5 text-xs text-slate-300 disabled:opacity-40">Previous</button><span className="text-xs text-slate-400">{page} / {pageCount}</span><button type="button" onClick={()=>setPage((p)=>Math.min(pageCount,p+1))} disabled={page===pageCount} className="rounded-md border border-white/10 px-3 py-1.5 text-xs text-slate-300 disabled:opacity-40">Next</button></div></div>}
    </section></>}
  </main>;
}

function EffectPreview({ effect }) {
  const count = Math.max(8, Math.min(40, Number(effect.density) || 20));
  const duration = `${Math.max(0.8, 5 / (Number(effect.speed) || 1))}s`;
  return <div className="relative mt-3 h-24 overflow-hidden rounded-lg border border-white/10 bg-gradient-to-b from-slate-900 to-[#070910]" aria-label={`Live ${effect.name || effect.type} preview`}><style>{"@keyframes effect-fall { from { transform: translateY(-24px) translateX(0) rotate(0); } to { transform: translateY(120px) translateX(18px) rotate(220deg); } } @keyframes effect-float { 0%,100% { transform: translate(0,0) scale(.8); opacity:.35 } 50% { transform: translate(10px,-8px) scale(1.25); opacity:1 } }"}</style>{Array.from({length:count},(_,i)=><span key={i} className="absolute" style={{left:`${(i*47+11)%96+2}%`,top:`${(i*29)%95}%`,color:effect.color||"#fff",fontSize:`${(9+(i%5)*3)*(Number(effect.size)||1)}px`,lineHeight:1,textShadow:`0 0 10px ${effect.color||"#fff"}`,animation:`${effect.type==='fireflies'?'effect-float':'effect-fall'} ${duration} ${(i%13)/10}s infinite linear`}}>{effect.symbol||({snow:"❄",rain:"│",sparkles:"✦",starsDown:"★",petals:"✿",fireflies:"●"}[effect.type]||"✦")}</span>)}</div>;
}
