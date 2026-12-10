import { builtinSoundUrl } from "../services/videoService";

export default function SoundBrowser({ sounds, totalCount, query, onQueryChange, showAll, onShowAll, selectedId, onSelect, disabled }) {
  return <section className="rounded-xl border border-white/10 bg-[#151823] p-5 shadow-sm md:p-6">
    <h2 className="font-semibold text-white">Choose a background sound <span className="font-normal text-slate-500">(optional)</span></h2>
    <p className="mt-1 text-xs text-slate-500">Search the library, preview a sound, then select it for your video.</p>
    <input type="search" value={query} onChange={(event) => onQueryChange(event.target.value)} placeholder="Search rain, flute, water, forest…" aria-label="Search background sounds" className="mt-4 w-full rounded-lg border border-white/10 bg-[#0B0D14] px-3 py-2.5 text-sm text-white outline-none placeholder:text-slate-500 focus:border-indigo-500" />
    <div className="mt-3 grid max-h-[460px] gap-3 overflow-y-auto pr-1 sm:grid-cols-2">
      {sounds.map((sound) => <div key={sound.id} className={`rounded-xl border p-3 ${selectedId === sound.id ? "border-indigo-400 bg-indigo-500/10" : "border-white/10 bg-[#0B0D14]"}`}>
        <div className="flex items-start justify-between gap-2"><div><p className="text-sm font-medium text-white">{sound.name}</p><p className="mt-1 text-xs text-slate-500">{sound.description}</p><span className="mt-2 inline-block rounded bg-white/5 px-1.5 py-0.5 text-[10px] text-slate-400">{sound.category}</span></div>
          <button type="button" onClick={() => onSelect(sound.id)} disabled={disabled} className="shrink-0 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-50">{selectedId === sound.id ? "Selected" : "Select"}</button>
        </div>
        <audio controls preload="none" src={builtinSoundUrl(sound.id)} className="mt-3 h-9 w-full" />
      </div>)}
      {!sounds.length && <p className="col-span-full rounded-lg border border-white/5 p-4 text-sm text-slate-400">No sounds match “{query}”. Try another search.</p>}
    </div>
    {!query.trim() && totalCount > 4 && <button type="button" onClick={onShowAll} className="mt-3 text-xs font-medium text-indigo-300 hover:text-indigo-200">{showAll ? "Show fewer sounds" : `Browse all ${totalCount} sounds`}</button>}
  </section>;
}
