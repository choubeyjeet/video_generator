export default function ScriptEditor({ value, onChange, disabled = false, maxLength = 10000 }) {
  return <section className="rounded-2xl border border-white/10 bg-[#151823] p-5 md:p-6">
    <div className="mb-3 flex items-center justify-between"><label htmlFor="video-script" className="font-semibold text-white">Video script</label><span className="text-xs text-slate-500">{value.length.toLocaleString()} / {maxLength.toLocaleString()}</span></div>
    <textarea id="video-script" value={value} onChange={(event) => onChange(event.target.value)} maxLength={maxLength} disabled={disabled} rows={8} placeholder="Paste your complete narration script here…" className="w-full resize-y rounded-xl border border-white/10 bg-[#0B0D14] p-4 text-sm leading-6 text-white outline-none placeholder:text-slate-600 focus:border-indigo-500 disabled:opacity-60" />
  </section>;
}
