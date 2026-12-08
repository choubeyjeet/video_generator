import { Settings2 } from "lucide-react";

const inputClass = "mt-1 w-full rounded-lg border border-white/10 bg-[#0B0D14] px-3 py-2 text-sm text-white outline-none focus:border-indigo-500";
const labelClass = "block text-xs font-medium text-slate-400";

export default function SceneProperties({ scene, index, onChange, disabled = false }) {
  if (!scene) return null;
  const update = (key, value) => onChange({ ...scene, [key]: value });
  const updateNested = (key, value) => update(key, { ...scene[key], ...value });
  return <section className="rounded-2xl border border-white/10 bg-[#151823] p-5">
    <h2 className="mb-5 flex items-center gap-2 font-semibold text-white"><Settings2 size={17} className="text-indigo-300" /> Scene {index + 1} properties</h2>
    <div className="space-y-5">
      <label className={labelClass}>Duration <span className="text-slate-600">(seconds)</span><input type="number" min="1" max="600" step="0.1" value={scene.duration} disabled={disabled} onChange={(e) => update("duration", e.target.value === "" ? "" : Math.max(1, Number(e.target.value)))} onBlur={() => update("duration", Math.max(1, Number(scene.duration) || 1))} className={inputClass} /></label>
      <div className="border-t border-white/5 pt-4"><h3 className="mb-3 text-sm font-medium text-slate-200">Subtitle</h3><label className={labelClass}>Text<textarea rows="3" maxLength="2000" value={scene.subtitle.text} disabled={disabled} onChange={(e) => updateNested("subtitle", { text: e.target.value })} placeholder="Text shown over this scene" className={`${inputClass} resize-y`} /></label>
        <div className="mt-3 grid grid-cols-2 gap-3"><label className={labelClass}>Font size<input type="number" min="12" max="120" value={scene.subtitle.fontSize} disabled={disabled} onChange={(e) => updateNested("subtitle", { fontSize: Number(e.target.value) || 12 })} className={inputClass} /></label><label className={labelClass}>Text color<input type="color" value={scene.subtitle.color} disabled={disabled} onChange={(e) => updateNested("subtitle", { color: e.target.value })} className={`${inputClass} h-10 p-1`} /></label></div>
        <div className="mt-3 grid grid-cols-2 gap-3"><label className={labelClass}>Position<select value={scene.subtitle.position} disabled={disabled} onChange={(e) => updateNested("subtitle", { position: e.target.value })} className={inputClass}><option value="top">Top</option><option value="center">Center</option><option value="bottom">Bottom</option></select></label><label className="flex items-center gap-2 self-end pb-2 text-xs text-slate-300"><input type="checkbox" checked={scene.subtitle.background} disabled={disabled} onChange={(e) => updateNested("subtitle", { background: e.target.checked })} className="accent-indigo-500" /> Dark background</label></div>
      </div>
      <div className="border-t border-white/5 pt-4"><h3 className="mb-3 text-sm font-medium text-slate-200">Image settings</h3><label className={labelClass}>Fit mode<select value={scene.imageSettings.fit} disabled={disabled} onChange={(e) => updateNested("imageSettings", { fit: e.target.value })} className={inputClass}><option value="cover">Cover</option><option value="contain">Contain</option></select></label>
        <RangeControl label="Horizontal position" value={scene.imageSettings.horizontal} min="0" max="100" onChange={(value) => updateNested("imageSettings", { horizontal: Number(value) })} disabled={disabled} />
        <RangeControl label="Vertical position" value={scene.imageSettings.vertical} min="0" max="100" onChange={(value) => updateNested("imageSettings", { vertical: Number(value) })} disabled={disabled} />
        <RangeControl label={`Zoom · ${Number(scene.imageSettings.zoom).toFixed(1)}×`} value={scene.imageSettings.zoom} min="0.5" max="3" step="0.1" onChange={(value) => updateNested("imageSettings", { zoom: Number(value) })} disabled={disabled} />
      </div>
      <div className="border-t border-white/5 pt-4"><h3 className="mb-3 text-sm font-medium text-slate-200">Motion & transition</h3><label className={labelClass}>Animation<select value={scene.animation} disabled={disabled} onChange={(e) => update("animation", e.target.value)} className={inputClass}><option value="none">None</option><option value="slowZoomIn">Slow zoom in</option><option value="slowZoomOut">Slow zoom out</option><option value="panLeft">Pan left</option><option value="panRight">Pan right</option><option value="panUp">Pan up</option><option value="panDown">Pan down</option></select></label><label className={`${labelClass} mt-3`}>Transition<select value={scene.transition} disabled={disabled} onChange={(e) => update("transition", e.target.value)} className={inputClass}><option value="none">None</option><option value="fade">Fade</option><option value="slideLeft">Slide left</option><option value="slideRight">Slide right</option></select></label></div>
    </div>
  </section>;
}

function RangeControl({ label, value, min, max, step = 1, onChange, disabled }) {
  return <label className={`${labelClass} mt-3 flex items-center justify-between gap-3`}>{label}<input type="range" min={min} max={max} step={step} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} className="w-1/2 accent-indigo-500" /></label>;
}
