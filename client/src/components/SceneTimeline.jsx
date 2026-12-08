import { useState } from "react";
import { Film } from "lucide-react";
import SceneCard from "./SceneCard";

export default function SceneTimeline({ scenes, selectedId, onSelect, onScenesChange, disabled = false }) {
  const [dragIndex, setDragIndex] = useState(null);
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
    <header className="mb-4 flex items-center justify-between"><div className="flex items-center gap-2"><Film size={17} className="text-indigo-300" /><h2 className="font-semibold text-white">Scene timeline</h2><span className="rounded-full bg-white/5 px-2 py-0.5 text-xs text-slate-400">{scenes.length} scenes</span></div><p className="hidden text-xs text-slate-500 sm:block">Drag scenes to change playback order</p></header>
    <div className="flex gap-3 overflow-x-auto pb-2">{scenes.map((scene, index) => <SceneCard key={scene.id} scene={scene} index={index} selected={scene.id === selectedId} onSelect={() => onSelect(scene.id)} onDuplicate={() => duplicate(scene)} onDelete={() => remove(scene)} disabled={disabled || scenes.length <= 1} onDragStart={() => setDragIndex(index)} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); drop(index); }} />)}</div>
  </section>;
}
