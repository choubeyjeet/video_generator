import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Headphones, MonitorPlay, Pause, Play } from "lucide-react";

export default function VideoPreview({ scene, sceneNumber, sceneCount, onPrevious, onNext, canPrevious, canNext, videoType = "shorts", startTime = 0, watermarkText = "", watermarkSettings = {}, onListenFromScene }) {
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [previewProgress, setPreviewProgress] = useState(0);
  const duration = Math.max(1, Number(scene?.duration) || 1);
  useEffect(() => { setPreviewPlaying(false); setPreviewProgress(0); }, [scene?.id]);
  useEffect(() => {
    if (!previewPlaying || !scene) return undefined;
    const startedAt = performance.now() - previewProgress * duration * 1000;
    const timer = window.setInterval(() => {
      const next = Math.min(1, (performance.now() - startedAt) / (duration * 1000));
      setPreviewProgress(next);
      if (next >= 1) setPreviewPlaying(false);
    }, 50);
    return () => window.clearInterval(timer);
  }, [previewPlaying, duration, scene?.id]);
  if (!scene) return null;
  const subtitlePosition = { top: "justify-start pt-[12%]", center: "justify-center", bottom: "justify-end pb-[12%]" }[scene.subtitle.position] || "justify-end pb-[12%]";
  let scale = Number(scene.imageSettings.zoom) || 1;
  let panX = 0; let panY = 0;
  if (previewPlaying && scene.animation === "slowZoomIn") scale *= 1.02 + 0.12 * previewProgress;
  else if (previewPlaying && scene.animation === "slowZoomOut") scale *= 1.14 - 0.12 * previewProgress;
  else if (previewPlaying && scene.animation?.startsWith("pan")) scale *= 1.08;
  if (previewPlaying && scene.animation === "panLeft") panX = 3.5 * previewProgress;
  if (previewPlaying && scene.animation === "panRight") panX = -3.5 * previewProgress;
  if (previewPlaying && scene.animation === "panUp") panY = 3.5 * previewProgress;
  if (previewPlaying && scene.animation === "panDown") panY = -3.5 * previewProgress;

  const togglePreview = () => {
    if (previewPlaying) { setPreviewPlaying(false); return; }
    if (previewProgress >= 1) setPreviewProgress(0);
    setPreviewPlaying(true);
  };
  return <section className="rounded-2xl border border-white/10 bg-[#151823] p-5">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="flex items-center gap-2 font-semibold text-white"><MonitorPlay size={17} className="text-indigo-300" /> Preview monitor</h2><p className="mt-1 text-xs text-slate-500">Scene {sceneNumber} · {videoType === "long" ? "16:9 landscape" : "9:16 vertical"}</p></div><div className="flex flex-wrap gap-2"><button type="button" onClick={togglePreview} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-500">{previewPlaying ? <Pause size={14} /> : <Play size={14} />}{previewPlaying ? "Pause preview" : "Play scene"}</button><button type="button" onClick={onListenFromScene} className="inline-flex items-center gap-2 rounded-lg border border-indigo-400/20 bg-indigo-500/10 px-3 py-2 text-xs font-medium text-indigo-200 hover:bg-indigo-500/15"><Headphones size={15} />Listen from {formatTime(startTime)}</button></div></div>
    <div className={`mx-auto w-full ${videoType === "long" ? "max-w-[760px]" : "max-w-[300px]"}`}><div className={`relative ${videoType === "long" ? "aspect-video" : "aspect-[9/16]"} overflow-hidden rounded-2xl border border-white/10 bg-black`}>{scene.image.mediaType === "video" ? <video src={scene.image.url} muted loop autoPlay playsInline className="absolute inset-0 h-full w-full" style={{ objectFit: scene.imageSettings.fit, objectPosition: `${scene.imageSettings.horizontal}% ${scene.imageSettings.vertical}%`, transform: `scale(${scale}) translate(${panX}%, ${panY}%)`, filter: `saturate(${scene.imageSettings.saturation ?? 1.2}) brightness(${scene.imageSettings.brightness ?? 1}) contrast(1.06)` }} /> : <img src={scene.image.url} alt={scene.image.filename} className="absolute inset-0 h-full w-full" style={{ objectFit: scene.imageSettings.fit, objectPosition: `${scene.imageSettings.horizontal}% ${scene.imageSettings.vertical}%`, transform: `scale(${scale}) translate(${panX}%, ${panY}%)`, filter: `saturate(${scene.imageSettings.saturation ?? 1.2}) brightness(${scene.imageSettings.brightness ?? 1}) contrast(1.06)` }} />}<PreviewAtmosphere effect={scene.atmosphere} progress={previewProgress} settings={scene.atmosphereSettings} /><div className={`absolute inset-0 flex flex-col items-center px-[8%] text-center ${subtitlePosition}`}><span className="max-w-full whitespace-pre-wrap break-words leading-tight" style={{ color: scene.subtitle.color, fontSize: `min(${scene.subtitle.fontSize}px, ${videoType === "long" ? "4vw" : "8vw"})`, backgroundColor: scene.subtitle.background ? "rgba(0,0,0,.65)" : "transparent", padding: scene.subtitle.background ? "0.35em 0.55em" : 0, borderRadius: "0.4em", textShadow: scene.subtitle.background ? "none" : "0 1px 5px #000" }}>{scene.subtitle.text}</span></div>{watermarkText?.trim() && <div style={{ top: `${Math.max(0, Number(watermarkSettings.top ?? 54) / (videoType === "long" ? 1080 : 1920) * 100)}%`, right: `${Math.max(0, Number(watermarkSettings.right ?? 48) / (videoType === "long" ? 1920 : 1080) * 100)}%`, color: watermarkSettings.color || "#ffe18a", opacity: Number(watermarkSettings.opacity ?? 85) / 100, fontSize: `${Math.max(8, Math.min(18, Number(watermarkSettings.size ?? 34) / 2))}px` }} className="absolute max-w-[55%] truncate rounded-full border border-amber-200/50 bg-gradient-to-r from-amber-500/25 to-fuchsia-500/25 px-2.5 py-1 font-bold shadow-lg">{watermarkText}</div>}<div className="absolute bottom-3 left-3 rounded-md bg-black/60 px-2 py-1 text-xs text-white">Scene {sceneNumber} · {formatTime(startTime)} · {Number(scene.duration).toFixed(1)}s</div></div>
      <input aria-label="Scene preview position" type="range" min="0" max="1" step="0.001" value={previewProgress} onChange={(event) => { setPreviewProgress(Number(event.target.value)); setPreviewPlaying(false); }} className="mt-3 w-full accent-indigo-500" />
      <div className="mt-3 flex items-center justify-between"><button type="button" onClick={onPrevious} disabled={!canPrevious} className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300 hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-40"><ChevronLeft size={15} /> Previous</button><span className="text-xs text-slate-500">{sceneNumber} / {sceneCount}</span><button type="button" onClick={onNext} disabled={!canNext} className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300 hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-40">Next <ChevronRight size={15} /></button></div>
    </div>
  </section>;
}

function formatTime(seconds) { const value = Math.max(0, Math.floor(Number(seconds) || 0)); return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, "0")}`; }

function PreviewAtmosphere({ effect, progress, settings = {} }) {
  if (!effect || effect === "none") return null;
  const size = Math.max(0.5, Math.min(5, Number(settings.size) || 1));
  const speed = Math.max(0.3, Math.min(2, Number(settings.speed) || 1));
  const count = Math.max(8, Math.min(80, Number(settings.density) || 30));
  const particleColor = settings.color || "#ffffff";
  const symbol = settings.symbol || "";
  if (effect === "sunlight") return <div className="pointer-events-none absolute inset-0 overflow-hidden mix-blend-screen" style={{ opacity: 0.78 + Math.sin(progress * Math.PI * 2) * 0.12, background: "radial-gradient(ellipse at 8% 0%, rgba(255,220,135,.42), transparent 42%), linear-gradient(112deg, transparent 12%, rgba(255,235,180,.16) 18%, transparent 26%), linear-gradient(122deg, transparent 25%, rgba(255,220,145,.12) 32%, transparent 40%)" }} />;
  if (effect === "mist") return <div className="pointer-events-none absolute inset-0 overflow-hidden" style={{ opacity: 0.68 }}><div className="absolute -inset-x-1/5 top-[32%] bottom-[12%] blur-2xl" style={{ transform: `translateX(${Math.sin(progress * Math.PI * 2) * 7}%)`, background: "radial-gradient(ellipse at 20% 70%, rgba(218,228,255,.24), transparent 48%), radial-gradient(ellipse at 72% 62%, rgba(206,221,255,.2), transparent 52%)" }} /><div className="absolute -inset-x-1/5 top-1/2 -bottom-2 blur-3xl" style={{ transform: `translateX(${-Math.sin(progress * Math.PI * 2) * 7}%)`, background: "radial-gradient(ellipse at 40% 35%, rgba(235,240,255,.18), transparent 55%), radial-gradient(ellipse at 86% 42%, rgba(210,222,255,.16), transparent 48%)" }} /></div>;
  const isSnow = effect === "snow";
  const isSparkle = effect === "sparkles";
  if (effect === "rain") return <div className="pointer-events-none absolute inset-0 overflow-hidden">{Array.from({ length: count }, (_, index) => { const x = (index * 47 + 13) % 97 + 1; const y = (index * 67 + 19) % 101; const rainSpeed = 0.28 + ((index * 7) % 10) / 10; const top = (y + progress * rainSpeed * speed * 300 + 120) % 112 - 8; return <span key={index} className="absolute" style={{ left: `${x}%`, top: `${top}%`, color: particleColor, fontSize: `${14 * size}px`, transform: "rotate(18deg)", opacity: 0.55 + (index % 5) * 0.08 }}>{symbol || "│"}</span>; })}</div>;
  if (effect === "petals") return <div className="pointer-events-none absolute inset-0 overflow-hidden">{Array.from({ length: Math.min(count, 24) }, (_, index) => { const x = (index * 47 + 13) % 97 + 1; const y = (index * 67 + 19) % 101; const petalSpeed = (0.28 + ((index * 7) % 10) / 10) * speed; const phase = progress * petalSpeed * 70 + index * 1.73; const top = (y + progress * petalSpeed * 70 + 120) % 112 - 8; return <span key={index} className="absolute" style={{ left: `${x + Math.sin(phase * 0.08) * 3}%`, top: `${top}%`, transform: `rotate(${phase * 42}deg)`, color: particleColor, opacity: 0.58 + (index % 4) * 0.08, fontSize: (14 + index % 5 * 3) * size, lineHeight: 1, textShadow: `0 0 7px ${particleColor}` }}>{symbol || "✿"}</span>; })}</div>;
  if (effect === "fireflies") return <div className="pointer-events-none absolute inset-0 overflow-hidden">{Array.from({ length: Math.min(count, 40) }, (_, index) => { const x = (index * 47 + 13) % 97 + 1; const y = (index * 67 + 19) % 101; const phase = progress * Math.PI * 2 * speed + index * 1.73; const glow = 0.25 + (Math.sin(phase * 1.8) + 1) * 0.32; return <span key={index} className="absolute rounded-full" style={{ left: `${x + Math.sin(phase) * 3.5}%`, top: `${y + Math.cos(phase * 0.7) * 4}%`, width: (4 + index % 5) * size, height: (4 + index % 5) * size, backgroundColor: particleColor, color: particleColor, fontSize: `${12 * size}px`, opacity: glow, boxShadow: `0 0 6px 2px ${particleColor}` }}>{symbol && symbol !== "●" ? symbol : null}</span>; })}</div>;
  return <div className="pointer-events-none absolute inset-0 overflow-hidden">{Array.from({ length: count }, (_, index) => {
    const x = (index * 47 + 13) % 97 + 1;
    const y = (index * 67 + 19) % 101;
    const phase = index * 1.73;
    const direction = effect === "starsUp" ? -1 : 1;
    const top = (y + direction * progress * speed * 90 + 200) % 112 - 6;
    const opacity = 0.38 + (Math.sin(progress * Math.PI * 4 + phase) + 1) * 0.28;
    return <span key={index} className="absolute" style={{ left: `${x + Math.sin(progress * Math.PI * 2 + phase) * (isSnow ? 1.8 : 1)}%`, top: `${top}%`, opacity, color: particleColor, fontSize: (isSnow ? 12 + index % 5 : 14 + index % 5) * size, lineHeight: 1, textShadow: isSnow ? "0 0 7px rgba(255,255,255,.8)" : "0 0 9px rgba(255,195,70,.9)" }}>{symbol || (isSnow ? "❄" : isSparkle ? "✦" : "★")}</span>;
  })}</div>;
}
