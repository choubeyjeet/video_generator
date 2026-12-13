import { useMemo, useState } from "react";
import { AlertCircle, Check, Circle, Lightbulb, Sparkles } from "lucide-react";

const clean = (value) => value.trim().replace(/[.!?]+$/, "");
const getSentences = (script) => script.match(/[^.!?]+[.!?]+|[^.!?]+$/g)?.map((part) => part.trim()).filter(Boolean) || [];

export function ScriptCoach({ script, onChange, disabled, videoType, sceneCount }) {
  const [hooks, setHooks] = useState([]);
  const [hookError, setHookError] = useState("");
  const analysis = useMemo(() => {
    const words = script.trim().match(/\b[\w’'-]+\b/g) || [];
    const sentences = getSentences(script);
    const longSentences = sentences.filter((sentence) => (sentence.match(/\b[\w’'-]+\b/g) || []).length > 24);
    const wpm = 145;
    const estimatedSeconds = words.length ? Math.ceil(words.length / wpm * 60) : 0;
    const expectedScenes = Math.max(1, Math.ceil(estimatedSeconds / (videoType === "shorts" ? 5 : 8)));
    return { wordCount: words.length, sentences, longSentences, estimatedSeconds, expectedScenes, coverage: sceneCount ? Math.min(100, Math.round(sceneCount / expectedScenes * 100)) : 0 };
  }, [script, videoType, sceneCount]);

  const generateHooks = () => {
    const first = clean(analysis.sentences[0] || "");
    const topic = clean(analysis.sentences.slice(0, 2).join(" "));
    if (!first) { setHookError("Add a few lines to your script first."); setHooks([]); return; }
    const shortTopic = topic.length > 105 ? `${topic.slice(0, 102).trimEnd()}…` : topic;
    const lowerFirst = first.charAt(0).toLowerCase() + first.slice(1);
    setHooks([
      `What if ${lowerFirst}?`,
      `Most people miss this: ${first}.`,
      `Stay with me: ${shortTopic}.`,
    ]);
    setHookError("");
  };

  const useHook = (hook) => {
    const sentences = getSentences(script);
    const body = sentences.slice(1).join(" ");
    changeScript([hook, body].filter(Boolean).join("\n\n"));
    setHooks([]);
  };

  const changeScript = (value) => { setHooks([]); setHookError(""); onChange(value); };

  const formatDuration = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  return <section className="rounded-xl border border-white/10 bg-[#151823] p-5 shadow-sm md:p-6">
    <div className="mb-4 flex items-start justify-between gap-3"><div><h2 className="flex items-center gap-2 font-semibold text-white"><Lightbulb size={17} className="text-amber-300" />Script coach</h2><p className="mt-1 text-xs text-slate-500">Shape the opening and check pacing before you build scenes.</p></div><button type="button" onClick={generateHooks} disabled={disabled} className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-amber-300/20 bg-amber-300/10 px-3 py-2 text-xs font-semibold text-amber-100 hover:bg-amber-300/15 disabled:opacity-50"><Sparkles size={14} />Suggest hooks</button></div>
    {hookError && <p role="status" className="mb-3 text-xs text-amber-200">{hookError}</p>}
    {hooks.length > 0 && <div className="mb-4 grid gap-2">{hooks.map((hook) => <div key={hook} className="flex items-start justify-between gap-3 rounded-lg border border-white/5 bg-[#0B0D14] p-3"><p className="text-sm leading-5 text-slate-200">{hook}</p><button type="button" onClick={() => useHook(hook)} disabled={disabled} className="shrink-0 rounded-md bg-indigo-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-indigo-200 hover:bg-indigo-500/25">Use opening</button></div>)}</div>}
    <div className="grid gap-3 sm:grid-cols-3"><Metric label="Script length" value={`${analysis.wordCount} words`} /><Metric label="Estimated narration" value={formatDuration(analysis.estimatedSeconds)} /><Metric label="Visual coverage" value={`${sceneCount} / ~${analysis.expectedScenes} scenes`} /></div>
    {analysis.longSentences.length > 0 && <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-300/15 bg-amber-300/5 p-3 text-xs leading-5 text-amber-100/90"><AlertCircle size={15} className="mt-0.5 shrink-0" /><span>{analysis.longSentences.length} sentence{analysis.longSentences.length === 1 ? " is" : "s are"} over 24 words. Consider splitting for clearer narration.</span></div>}
    {analysis.wordCount > 0 && analysis.estimatedSeconds > (videoType === "shorts" ? 90 : 900) && <p className="mt-3 text-xs text-amber-200">This script may be long for the selected video type. Check the timing against your target.</p>}
    {analysis.wordCount > 0 && sceneCount > 0 && analysis.coverage < 70 && <p className="mt-3 text-xs text-amber-200">Consider adding more visuals for consistent scene changes.</p>}
  </section>;
}

export function PreExportChecklist({ title, script, audio, sceneCount, thumbnail, watermarkText, videoType }) {
  const checks = [
    { label: "Video title added", done: Boolean(title.trim()) },
    { label: "Script ready", done: Boolean(script.trim()) },
    { label: "Narration audio added", done: Boolean(audio) },
    { label: "At least one visual added", done: sceneCount > 0 },
    { label: "Thumbnail selected (optional)", done: Boolean(thumbnail), optional: true },
    { label: "Watermark configured (optional)", done: Boolean(watermarkText.trim()), optional: true },
  ];
  const requiredDone = checks.filter((item) => !item.optional && item.done).length;
  return <section className="rounded-xl border border-white/10 bg-[#151823] p-5 shadow-sm md:p-6">
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-semibold text-white">Before you continue</h2><p className="mt-1 text-xs text-slate-500">Quick quality check for this {videoType === "shorts" ? "Short" : "long video"} project.</p></div><span className="rounded-full bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-200">{requiredDone}/4 required ready</span></div>
    <ul className="grid gap-2 sm:grid-cols-2">{checks.map((item) => <li key={item.label} className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs ${item.done ? "bg-emerald-500/5 text-emerald-200" : item.optional ? "bg-white/[.02] text-slate-500" : "bg-amber-500/5 text-amber-100"}`}>{item.done ? <Check size={15} /> : <Circle size={15} />}{item.label}</li>)}</ul>
  </section>;
}

function Metric({ label, value }) {
  return <div className="rounded-lg border border-white/5 bg-[#0B0D14] px-3 py-2.5"><p className="text-[10px] uppercase tracking-wider text-slate-500">{label}</p><p className="mt-1 text-sm font-semibold text-slate-200">{value}</p></div>;
}
