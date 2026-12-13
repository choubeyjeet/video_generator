import { useEffect, useMemo, useState } from "react";
import { AlertCircle, ArrowRight, FileText, ImagePlus, LoaderCircle, Sparkles, Tags, UploadCloud, BookmarkPlus, Trash2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import ScriptEditor from "../components/ScriptEditor";
import AudioUploader from "../components/AudioUploader";
import SarvamAudioGenerator from "../components/SarvamAudioGenerator";
import SoundBrowser from "../components/SoundBrowser";
import StoryImages from "../components/StoryImages";
import TagInput from "../components/TagInput";
import { PreExportChecklist, ScriptCoach } from "../components/CreateVideoAssistant";
import { getMediaLibrary, getVideoTags, uploadVideoAssets } from "../services/videoService";

export default function CreateVideo() {
  const navigate = useNavigate();
  const [script, setScript] = useState("");
  const [title, setTitle] = useState("");
  const [videoType, setVideoType] = useState("shorts");
  const [atmosphere, setAtmosphere] = useState("none");
  const [effectTab, setEffectTab] = useState("effect");
  const [effectSettings, setEffectSettings] = useState({ size: 1, speed: 1, density: 34, color: "#ffffff", symbol: "❄" });
  const [effectProfiles, setEffectProfiles] = useState(() => { try { return JSON.parse(localStorage.getItem("video-generator-effects-v1")) || []; } catch { return []; } });
  const [tags, setTags] = useState([]);
  const [tagInput, setTagInput] = useState("");
  const [tagSuggestions, setTagSuggestions] = useState([]);
  const [audio, setAudio] = useState(null);
  const [music, setMusic] = useState(null);
  const [soundId, setSoundId] = useState("");
  const [musicVolume, setMusicVolume] = useState(0.2);
  const [soundLibrary, setSoundLibrary] = useState([]);
  const [libraryImages, setLibraryImages] = useState([]);
  const [savedBranding] = useState(() => { try { return JSON.parse(localStorage.getItem("video-generator-branding-v1") || "{}"); } catch { return {}; } });
  const [watermarkText, setWatermarkText] = useState(() => savedBranding.watermarkText ?? "Bhakti Aradhna");
  const [watermarkSettings, setWatermarkSettings] = useState(() => ({ color: "#ffe18a", size: 34, opacity: 85, top: 54, right: 48, ...(savedBranding.watermarkSettings || {}) }));
  const [progressBarSettings, setProgressBarSettings] = useState(() => ({ enabled: true, position: "top", margin: 8, padding: 0, height: 14, style: "gradient", color: "#a78bfa", accentColor: "#22d3ee", ...(savedBranding.progressBarSettings || {}) }));
  const [brandPresets, setBrandPresets] = useState(() => { try { return JSON.parse(localStorage.getItem("video-generator-brand-presets-v1") || "[]"); } catch { return []; } });
  const [presetName, setPresetName] = useState("");
  const [soundSearch, setSoundSearch] = useState("");
  const [showAllSounds, setShowAllSounds] = useState(false);
  const [storyImages, setStoryImages] = useState([]);
  const [thumbnail, setThumbnail] = useState(null);
  const [thumbnailPreview, setThumbnailPreview] = useState("");
  const [audioError, setAudioError] = useState("");
  const [musicError, setMusicError] = useState("");
  const [imageError, setImageError] = useState("");
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const canContinue = Boolean(title.trim() && title.trim().length <= 120 && script.trim() && audio && storyImages.length > 0);
  const visibleSounds = useMemo(() => {
    const query = soundSearch.trim().toLowerCase();
    const matches = query ? soundLibrary.filter((sound) => `${sound.name} ${sound.category} ${sound.description} ${(sound.tags || []).join(" ")}`.toLowerCase().includes(query)) : soundLibrary;
    return query || showAllSounds ? matches : matches.slice(0, 4);
  }, [soundLibrary, soundSearch, showAllSounds]);

  useEffect(() => {
    getVideoTags().then(setTagSuggestions).catch(() => setTagSuggestions([]));
    getMediaLibrary().then((library) => { setSoundLibrary(library.sounds || []); setLibraryImages(library.images || []); }).catch(() => { setSoundLibrary([]); setLibraryImages([]); });
  }, []);
  useEffect(() => {
    try { localStorage.setItem("video-generator-branding-v1", JSON.stringify({ watermarkText, watermarkSettings, progressBarSettings })); } catch { /* Storage may be unavailable in private browsing. */ }
  }, [watermarkText, watermarkSettings, progressBarSettings]);
  useEffect(() => {
    if (!thumbnail) { setThumbnailPreview(""); return undefined; }
    const url = URL.createObjectURL(thumbnail);
    setThumbnailPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [thumbnail]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!canContinue || uploading) return;
    setUploading(true); setError(""); setProgress(0);
    try {
      let uploadedImageIndex = 0;
      let uploadedVideoIndex = 0;
      const imageOrder = storyImages.map((item) => item.kind === "upload" ? `upload:${uploadedImageIndex++}` : item.kind === "videoUpload" ? `video:${uploadedVideoIndex++}` : `library:${item.image.id}`);
      const images = storyImages.filter((item) => item.kind === "upload").map((item) => item.file);
      const videos = storyImages.filter((item) => item.kind === "videoUpload").map((item) => item.file);
      const libraryImageIds = storyImages.filter((item) => item.kind === "library").map((item) => item.image.id);
      const selectedProfile = effectProfiles.find((effect) => effect.id === atmosphere);
      const project = await uploadVideoAssets({ title: title.trim(), videoType, atmosphere: selectedProfile?.type || atmosphere, atmosphereSettings: { ...(selectedProfile || {}), ...effectSettings }, tags, script: script.trim(), audio, music, soundId, musicVolume, images, videos, libraryImageIds, imageOrder, watermarkText, watermarkSettings, progressBarSettings, thumbnail }, setProgress);
      toast.success("Project uploaded successfully.");
      navigate(`/video/${project.projectId}`, { state: { project } });
    } catch (uploadError) { toast.error(uploadError.message || "Upload failed. Please try again."); setError(uploadError.message || "Upload failed. Please try again."); }
    finally { setUploading(false); }
  };

  const saveBrandPreset = () => {
    if (!presetName.trim()) { toast.error("Enter a name for this brand preset."); return; }
    const preset = { id: `brand-${Date.now()}`, name: presetName.trim().slice(0, 40), watermarkText, watermarkSettings, progressBarSettings, atmosphere, effectSettings };
    const next = [...brandPresets.filter((item) => item.name.toLowerCase() !== preset.name.toLowerCase()), preset].slice(-20);
    setBrandPresets(next); setPresetName("");
    try { localStorage.setItem("video-generator-brand-presets-v1", JSON.stringify(next)); toast.success("Brand preset saved."); }
    catch { toast.error("Could not save this preset in browser storage."); }
  };
  const applyBrandPreset = (preset) => {
    setWatermarkText(preset.watermarkText ?? "");
    if (preset.watermarkSettings) setWatermarkSettings({ ...watermarkSettings, ...preset.watermarkSettings });
    if (preset.progressBarSettings) setProgressBarSettings({ ...progressBarSettings, ...preset.progressBarSettings });
    if (preset.atmosphere) setAtmosphere(preset.atmosphere);
    if (preset.effectSettings) setEffectSettings({ ...effectSettings, ...preset.effectSettings });
    toast.success(`Applied “${preset.name}”.`);
  };
  const deleteBrandPreset = (id) => {
    const next = brandPresets.filter((item) => item.id !== id);
    setBrandPresets(next);
    try { localStorage.setItem("video-generator-brand-presets-v1", JSON.stringify(next)); } catch { /* Keep the current screen usable if storage is unavailable. */ }
  };

  return <main className="mx-auto w-full max-w-5xl p-6 md:p-9 lg:p-11">
    <header className="mb-9"><span className="text-[11px] font-semibold tracking-[0.18em] text-indigo-400">NEW PROJECT</span><h1 className="mt-2 text-[30px] font-bold tracking-tight text-white">Create a video</h1><p className="mt-2 text-sm text-slate-400">Add narration, images or video clips, and your script to get started.</p></header>
    <form onSubmit={handleSubmit} className="space-y-6">
      <section className="rounded-xl border border-white/10 bg-[#151823] p-5 shadow-sm md:p-6">
        <div className="mb-3 flex items-center gap-3"><span className="grid size-10 place-items-center rounded-lg bg-indigo-500/10 text-indigo-300"><FileText size={19} /></span><div><label htmlFor="project-title" className="font-semibold text-white">Project title</label><p className="text-xs text-slate-500">Give your video a clear name so you can find it later.</p></div></div>
        <input id="project-title" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} required disabled={uploading} placeholder="e.g. 7 surprising facts about space" className="w-full rounded-lg border border-white/10 bg-[#0B0D14] px-4 py-3 text-sm text-white outline-none placeholder:text-slate-600 focus:border-indigo-500 disabled:opacity-60" />
        <div className="mt-2 flex justify-between text-xs"><span className={title.length > 120 ? "text-red-300" : "text-slate-500"}>{title.length > 120 ? "Title is too long" : "Required"}</span><span className="text-slate-500">{title.length}/120</span></div>
      </section>
      <section className="rounded-xl border border-white/10 bg-[#151823] p-5 shadow-sm md:p-6">
        <div className="mb-4"><h2 className="font-semibold text-white">Video type</h2><p className="mt-1 text-xs text-slate-500">Choose the frame shape for your video. The editor preview and final export will use it.</p></div>
        <div className="grid gap-3 sm:grid-cols-2">
          {[{ id: "shorts", title: "YouTube Shorts", detail: "Vertical · 9:16 · 1080 × 1920" }, { id: "long", title: "YouTube long video", detail: "Landscape · 16:9 · 1920 × 1080" }].map((option) => <button key={option.id} type="button" onClick={() => setVideoType(option.id)} disabled={uploading} aria-pressed={videoType === option.id} className={`flex items-center gap-4 rounded-xl border p-4 text-left transition ${videoType === option.id ? "border-indigo-400 bg-indigo-500/10 ring-1 ring-indigo-400/30" : "border-white/10 hover:border-white/25"}`}><span className="grid h-14 w-14 shrink-0 place-items-center rounded-lg bg-[#0B0D14]"><span className={`block rounded border-2 ${option.id === "shorts" ? "h-10 w-7" : "h-7 w-12"} ${videoType === option.id ? "border-indigo-300" : "border-slate-500"}`} /></span><span><span className="block text-sm font-semibold text-white">{option.title}</span><span className="mt-1 block text-xs text-slate-400">{option.detail}</span></span></button>)}
        </div>
      </section>
      <section className="rounded-xl border border-white/10 bg-[#151823] p-5 shadow-sm md:p-6"><div className="mb-4 flex items-center gap-3"><span className="grid size-10 place-items-center rounded-lg bg-indigo-500/10 text-indigo-300"><Sparkles size={19} /></span><div><h2 className="font-semibold text-white">Visual effects</h2><p className="mt-1 text-xs text-slate-500">Choose a profile, then tune its motion and shape for this video.</p></div></div><div className="mb-4 flex gap-2 border-b border-white/10 pb-2">{[{id:"effect",label:"Effect"},{id:"shapes",label:"Shapes"}].map((item)=><button key={item.id} type="button" onClick={()=>setEffectTab(item.id)} className={`rounded-lg px-3 py-2 text-xs font-semibold ${effectTab===item.id?"bg-indigo-500/15 text-indigo-200":"text-slate-400 hover:bg-white/5"}`}>{item.label}</button>)}</div><label className="block text-xs font-medium text-slate-400">Default scene effect<select value={atmosphere} onChange={(event) => { const value=event.target.value; setAtmosphere(value); const profile=effectProfiles.find((item)=>item.id===value); if(profile) setEffectSettings({size:profile.size,speed:profile.speed,density:profile.density,color:profile.color,symbol:profile.symbol||"❄"}); }} disabled={uploading} className="mt-2 w-full rounded-lg border border-white/10 bg-[#0B0D14] px-3 py-3 text-sm text-white outline-none focus:border-indigo-500"><option value="none">No effect</option><option value="snow">Gentle snowfall</option><option value="rain">Soft rain</option><option value="sunlight">Warm sunlight rays</option><option value="starsDown">Stars drifting down</option><option value="starsUp">Stars floating up</option><option value="sparkles">Golden sparkles</option><option value="petals">Falling petals</option><option value="fireflies">Glowing fireflies</option><option value="mist">Drifting mist</option>{effectProfiles.map((effect)=><option key={effect.id} value={effect.id}>{effect.name} (custom)</option>)}</select></label>
      {effectTab==="shapes" ? <div className="mt-4"><p className="mb-3 text-xs text-slate-400">Choose particle shape or enter your own symbol.</p><div className="grid grid-cols-4 gap-2">{["❄","✦","★","●","♥","◆","▲","✿"].map((shape)=><button key={shape} type="button" onClick={()=>setEffectSettings({...effectSettings,symbol:shape})} className={`rounded-lg border p-3 text-2xl ${effectSettings.symbol===shape?"border-indigo-400 bg-indigo-500/15":"border-white/10 bg-[#0B0D14]"}`}>{shape}</button>)}</div><label className="mt-3 block text-xs text-slate-400">Custom shape / symbol<input value={effectSettings.symbol} maxLength={4} onChange={(e)=>setEffectSettings({...effectSettings,symbol:e.target.value})} placeholder="Paste an emoji or symbol" className="mt-2 w-full rounded-lg border border-white/10 bg-[#0B0D14] px-3 py-2.5 text-sm text-white"/></label></div> : <div className="mt-4 grid gap-3 sm:grid-cols-2">{[["size","Size",0.5,5,0.1],["speed","Speed",0.3,2,0.1],["density","Density",8,80,1]].map(([key,label,min,max,step])=><label key={key} className="text-xs text-slate-400">{label}: {effectSettings[key]}<input type="range" min={min} max={max} step={step} value={effectSettings[key]} onChange={(e)=>setEffectSettings({...effectSettings,[key]:Number(e.target.value)})} className="mt-2 w-full accent-indigo-500"/></label>)}<label className="text-xs text-slate-400">Particle color<input type="color" value={effectSettings.color} onChange={(e)=>setEffectSettings({...effectSettings,color:e.target.value})} className="mt-2 h-9 w-full rounded bg-[#0B0D14]"/></label></div>}<CreationEffectPreview effect={atmosphere} settings={effectSettings}/></section>
      <section className="rounded-xl border border-white/10 bg-[#151823] p-5 shadow-sm md:p-6">
        <div className="mb-3 flex items-center gap-3"><span className="grid size-10 place-items-center rounded-lg bg-indigo-500/10 text-indigo-300"><Tags size={19} /></span><div><h2 className="font-semibold text-white">Video tags</h2><p className="text-xs text-slate-500">Help organize your videos and find them quickly later.</p></div></div>
        <TagInput tags={tags} value={tagInput} suggestions={tagSuggestions} onChange={setTags} onValueChange={setTagInput} disabled={uploading} />
      </section>
      <section className="rounded-xl border border-white/10 bg-[#151823] p-5 shadow-sm md:p-6">
        <div className="mb-3 flex items-center gap-3"><span className="grid size-10 place-items-center rounded-lg bg-indigo-500/10 text-indigo-300"><ImagePlus size={19} /></span><div><h2 className="font-semibold text-white">Video thumbnail <span className="font-normal text-slate-500">(optional)</span></h2><p className="text-xs text-slate-500">Choose the cover image used for this project and future publishing.</p></div></div>
        <label className="flex cursor-pointer items-center gap-4 rounded-lg border border-dashed border-white/15 bg-[#0B0D14] p-4 transition hover:border-indigo-400/50">
          <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-lg bg-[#151823]">{thumbnailPreview ? <img src={thumbnailPreview} alt="Thumbnail preview" className="h-full w-full object-cover" /> : <ImagePlus className="text-indigo-300" size={24} />}</div>
          <div><p className="text-sm font-medium text-white">{thumbnail ? thumbnail.name : "Upload a thumbnail"}</p><p className="mt-1 text-xs text-slate-500">JPG, PNG, or WEBP · maximum 5 MB</p><input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={uploading} onChange={(event) => setThumbnail(event.target.files?.[0] || null)} /></div>
        </label>
      </section>
      <ScriptEditor value={script} onChange={setScript} disabled={uploading} />
      <ScriptCoach script={script} onChange={setScript} disabled={uploading} videoType={videoType} sceneCount={storyImages.length} />
      <section className="rounded-xl border border-white/10 bg-[#151823] p-5 shadow-sm md:p-6"><div className="mb-3"><h2 className="font-semibold text-white">Brand presets</h2><p className="mt-1 text-xs text-slate-500">Save a reusable look with watermark, progress bar, and default visual effect.</p></div><div className="flex flex-col gap-2 sm:flex-row"><input value={presetName} onChange={(event) => setPresetName(event.target.value)} maxLength={40} placeholder="Preset name, e.g. Daily Shorts" disabled={uploading} className="min-w-0 flex-1 rounded-lg border border-white/10 bg-[#0B0D14] px-3 py-2.5 text-sm text-white placeholder:text-slate-600"/><button type="button" onClick={saveBrandPreset} disabled={uploading || !presetName.trim()} className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-3 py-2.5 text-xs font-semibold text-white disabled:opacity-50"><BookmarkPlus size={15}/>Save current look</button></div>{brandPresets.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{brandPresets.map((preset)=><div key={preset.id} className="inline-flex items-center overflow-hidden rounded-lg border border-white/10 bg-[#0B0D14]"><button type="button" onClick={()=>applyBrandPreset(preset)} disabled={uploading} className="px-3 py-2 text-xs text-slate-200 hover:bg-white/5">{preset.name}</button><button type="button" onClick={()=>deleteBrandPreset(preset.id)} disabled={uploading} aria-label={`Delete ${preset.name} preset`} className="border-l border-white/10 px-2 py-2 text-slate-500 hover:bg-red-500/10 hover:text-red-300"><Trash2 size={13}/></button></div>)}</div>}</section>
      <section className="rounded-xl border border-white/10 bg-[#151823] p-5 shadow-sm md:p-6"><div className="mb-3 flex items-center justify-between gap-4"><div><h2 className="font-semibold text-white">Channel watermark</h2><p className="mt-1 text-xs text-slate-500">Set the label text, color, size, visibility, and top/right spacing. These preferences are reused for new videos.</p></div><span style={{color:watermarkSettings.color,fontSize:`${Math.min(watermarkSettings.size,28)}px`,opacity:watermarkSettings.opacity/100}} className="max-w-[50%] truncate rounded-full border border-white/15 bg-black/40 px-3 py-1.5 font-bold">{watermarkText.trim() || "Preview"}</span></div><input value={watermarkText} onChange={(event) => setWatermarkText(event.target.value)} maxLength={40} placeholder="Bhakti Aradhna" disabled={uploading} className="w-full rounded-lg border border-white/10 bg-[#0B0D14] px-4 py-3 text-sm text-white outline-none placeholder:text-slate-500 focus:border-amber-400/60" /><div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5"><label className="text-xs text-slate-400">Text color<input type="color" value={watermarkSettings.color} onChange={(e)=>setWatermarkSettings({...watermarkSettings,color:e.target.value})} disabled={uploading} className="mt-2 h-9 w-full rounded bg-[#0B0D14]"/></label>{[['size','Size',16,64,'px'],['opacity','Opacity',20,100,'%'],['top','Top margin',0,240,'px'],['right','Right margin',0,240,'px']].map(([key,label,min,max,unit])=><label key={key} className="text-xs text-slate-400">{label}: {watermarkSettings[key]}{unit}<input type="range" min={min} max={max} step={key==='size'?1:2} value={watermarkSettings[key]} onChange={(e)=>setWatermarkSettings({...watermarkSettings,[key]:Number(e.target.value)})} disabled={uploading} className="mt-3 w-full accent-indigo-500"/></label>)}</div><p className="mt-2 text-right text-[11px] text-slate-500">{watermarkText.length}/40</p></section>
      <section className="rounded-xl border border-white/10 bg-[#151823] p-5 shadow-sm md:p-6"><div className="mb-4 flex items-center justify-between gap-4"><div><h2 className="font-semibold text-white">Video progress bar</h2><p className="mt-1 text-xs text-slate-500">Choose a bar style and save these preferences for future videos.</p></div><label className="flex items-center gap-2 text-xs text-slate-300"><input type="checkbox" checked={progressBarSettings.enabled} onChange={(e)=>setProgressBarSettings({...progressBarSettings,enabled:e.target.checked})} disabled={uploading} className="accent-indigo-500"/>Show bar</label></div><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"><label className="text-xs text-slate-400">Position<select value={progressBarSettings.position} onChange={(e)=>setProgressBarSettings({...progressBarSettings,position:e.target.value})} disabled={uploading} className="mt-2 w-full rounded-lg border border-white/10 bg-[#0B0D14] px-3 py-2.5 text-sm text-white"><option value="top">Top (default)</option><option value="bottom">Bottom</option></select></label><label className="text-xs text-slate-400">Style<select value={progressBarSettings.style} onChange={(e)=>setProgressBarSettings({...progressBarSettings,style:e.target.value})} disabled={uploading} className="mt-2 w-full rounded-lg border border-white/10 bg-[#0B0D14] px-3 py-2.5 text-sm text-white"><option value="gradient">Gradient glow</option><option value="neon">Neon</option><option value="solid">Solid</option><option value="segmented">Segmented</option></select></label>{[["margin","Edge margin",0,160],["padding","Side padding",0,240],["height","Thickness",4,32]].map(([key,label,min,max])=><label key={key} className="text-xs text-slate-400">{label}: {progressBarSettings[key]} px<input type="range" min={min} max={max} step={2} value={progressBarSettings[key]} onChange={(e)=>setProgressBarSettings({...progressBarSettings,[key]:Number(e.target.value)})} disabled={uploading} className="mt-2 w-full accent-indigo-500"/></label>)}<label className="text-xs text-slate-400">Gradient start<input type="color" value={progressBarSettings.color} onChange={(e)=>setProgressBarSettings({...progressBarSettings,color:e.target.value})} disabled={uploading} className="mt-2 h-9 w-full rounded bg-[#0B0D14]"/></label><label className="text-xs text-slate-400">Gradient end<input type="color" value={progressBarSettings.accentColor} onChange={(e)=>setProgressBarSettings({...progressBarSettings,accentColor:e.target.value})} disabled={uploading} className="mt-2 h-9 w-full rounded bg-[#0B0D14]"/></label></div><div className="relative mx-auto mt-4 aspect-[9/16] max-h-64 overflow-hidden rounded-xl border border-white/10 bg-gradient-to-br from-indigo-950 via-slate-900 to-fuchsia-950"><div className="absolute inset-0 bg-[radial-gradient(ellipse_at_55%_40%,rgba(255,255,255,.15),transparent_45%)]"/>{progressBarSettings.enabled&&<div className="absolute z-10 overflow-hidden rounded-full bg-black/50 shadow-[0_0_22px_rgba(99,102,241,.45)]" style={{top:progressBarSettings.position==="top"?progressBarSettings.margin:"auto",bottom:progressBarSettings.position==="bottom"?progressBarSettings.margin:"auto",left:progressBarSettings.padding,right:progressBarSettings.padding,height:Math.max(4,progressBarSettings.height)}}><div className="h-full w-[64%] rounded-full shadow-[0_0_16px_rgba(255,255,255,.5)]" style={{background:`linear-gradient(90deg,${progressBarSettings.color},${progressBarSettings.accentColor})`}}/></div>}<span className="absolute bottom-3 right-3 rounded-md bg-black/40 px-2 py-1 text-[10px] text-white/80">Preview · 64%</span></div></section>
      <div className="grid gap-5 lg:grid-cols-2"><div className="space-y-5"><SarvamAudioGenerator script={script} disabled={uploading} librarySounds={soundLibrary} onLibraryChanged={async () => { const library = await getMediaLibrary(); setSoundLibrary(library.sounds || []); }} onGenerated={(file) => { setAudio(file); setAudioError(""); }} /><AudioUploader file={audio} onChange={setAudio} disabled={uploading} error={audioError} onError={setAudioError} /><SoundBrowser sounds={visibleSounds} totalCount={soundLibrary.length} query={soundSearch} onQueryChange={(value) => { setSoundSearch(value); setShowAllSounds(false); }} showAll={showAllSounds} onShowAll={() => setShowAllSounds((shown) => !shown)} selectedId={soundId} onSelect={(id) => { setSoundId(id); setMusic(null); }} disabled={uploading} /><AudioUploader file={music} onChange={(file) => { setMusic(file); if (file) setSoundId(""); }} disabled={uploading} error={musicError} onError={setMusicError} title="Upload your own music (optional)" description="MP3, WAV, or M4A · max 50 MB" />{(music || soundId) && <label className="block rounded-xl border border-white/10 bg-[#151823] p-5 text-sm text-slate-200">Background sound volume <span className="float-right text-indigo-300">{Math.round(musicVolume * 100)}%</span><input type="range" min="5" max="40" step="1" value={Math.round(musicVolume * 100)} onChange={(event) => setMusicVolume(Number(event.target.value) / 100)} disabled={uploading} className="mt-3 w-full accent-indigo-500" /><span className="text-xs text-slate-500">Narration stays at full volume. Default: 20%.</span></label>}</div><StoryImages items={storyImages} onChange={setStoryImages} libraryImages={libraryImages} disabled={uploading} onError={setImageError} error={imageError} onLibraryImagesRefresh={async () => { const library = await getMediaLibrary(); setLibraryImages(library.images || []); }} /></div>
      <PreExportChecklist title={title} script={script} audio={audio} sceneCount={storyImages.length} thumbnail={thumbnail} watermarkText={watermarkText} videoType={videoType} />
      {error && <div role="alert" className="flex items-start gap-3 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300"><AlertCircle size={18} className="mt-0.5 shrink-0" />{error}</div>}
      {uploading && <div className="rounded-xl border border-white/10 bg-[#151823] p-4"><div className="mb-2 flex justify-between text-xs text-slate-300"><span>Uploading your assets…</span><span>{progress}%</span></div><div className="h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-indigo-500 transition-[width]" style={{ width: `${progress}%` }} /></div></div>}
      <footer className="flex flex-col-reverse items-stretch justify-between gap-4 border-t border-white/5 pt-6 sm:flex-row sm:items-center"><p className="text-xs text-slate-500">{!canContinue ? "Add a title, script, one audio file, and at least one image or video clip to continue." : "Drag the story visual cards to set their order."}</p><button type="submit" disabled={!canContinue || uploading} className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-950/20 transition hover:-translate-y-0.5 hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50">{uploading ? <><LoaderCircle size={18} className="animate-spin" /> Uploading {progress}%</> : <> <UploadCloud size={18} /> Continue to Scene Editor <ArrowRight size={17} /></>}</button></footer>
    </form>
  </main>;
}

function CreationEffectPreview({ effect, settings }) {
  const symbols = { snow: "❄", rain: "│", sparkles: "✦", starsDown: "★", starsUp: "★", petals: "✿", fireflies: "●" };
  const count = effect === "none" ? 0 : Math.min(36, Number(settings.density) || 24);
  const duration = `${Math.max(0.8, 5 / (Number(settings.speed) || 1))}s`;
  return <div className="relative mt-4 h-32 overflow-hidden rounded-xl border border-white/10 bg-gradient-to-b from-slate-900 to-[#070910]"><p className="absolute left-3 top-2 z-10 text-[10px] uppercase tracking-wider text-slate-400">Live preview</p><style>{"@keyframes create-effect-fall { from { transform: translateY(-24px) rotate(0); } to { transform: translateY(150px) rotate(240deg); } } @keyframes create-effect-float { 0%,100% { transform: translate(0,0) scale(.8); opacity:.35 } 50% { transform: translate(10px,-8px) scale(1.25); opacity:1 } }"}</style>{Array.from({length:count},(_,i)=><span key={i} className="absolute" style={{left:`${(i*47+11)%96+2}%`,top:`${(i*29)%85}%`,color:settings.color,fontSize:`${(10+(i%5)*3)*(Number(settings.size)||1)}px`,lineHeight:1,textShadow:`0 0 10px ${settings.color}`,animation:`${effect==='fireflies'?'create-effect-float':'create-effect-fall'} ${duration} ${(i%13)/10}s infinite linear`}}>{settings.symbol||symbols[effect]||"✦"}</span>)}</div>;
}
