import { Hash, X } from "lucide-react";

const MAX_TAGS = 15;

export default function TagInput({ tags, value, suggestions = [], onChange, onValueChange, disabled = false }) {
  const addTags = (candidates) => {
    const nextTags = [...tags];
    candidates.forEach((candidate) => {
      const tag = String(candidate).trim().toLowerCase().replace(/^#+/, "");
      if (!tag || tag.length > 30 || nextTags.includes(tag) || nextTags.length >= MAX_TAGS) return;
      nextTags.push(tag);
    });
    if (nextTags.length !== tags.length) onChange(nextTags);
    onValueChange("");
  };
  const addTag = (candidate) => addTags([candidate]);
  const removeTag = (tag) => onChange(tags.filter((item) => item !== tag));
  const visibleSuggestions = suggestions.filter((suggestion) => !tags.includes(suggestion.name)).filter((suggestion) => !value.trim() || suggestion.name.includes(value.trim().toLowerCase().replace(/^#/, ""))).slice(0, 6);
  const handlePaste = (event) => {
    const pastedText = event.clipboardData.getData("text");
    const pastedTags = pastedText.match(/#[\p{L}\p{N}_-]+/gu);
    if (!pastedTags?.length) return;
    event.preventDefault();
    addTags(pastedTags);
  };

  return <div>
    <div className="flex min-h-12 flex-wrap items-center gap-2 rounded-lg border border-white/10 bg-[#0B0D14] px-3 py-2 focus-within:border-indigo-500">
      {tags.map((tag) => <span key={tag} className="inline-flex items-center gap-1 rounded-md bg-indigo-500/15 px-2 py-1 text-xs font-medium text-indigo-300">#{tag}<button type="button" onClick={() => removeTag(tag)} disabled={disabled} aria-label={`Remove ${tag}`} className="rounded p-0.5 hover:bg-indigo-500/20"><X size={12} /></button></span>)}
      <div className="flex min-w-40 flex-1 items-center gap-2"><Hash size={15} className="text-slate-500" /><input value={value} onChange={(event) => onValueChange(event.target.value)} onPaste={handlePaste} onKeyDown={(event) => { if (["Enter", ","].includes(event.key)) { event.preventDefault(); addTag(value); } if (event.key === "Backspace" && !value && tags.length) removeTag(tags[tags.length - 1]); }} onBlur={() => { if (value.trim()) addTag(value); }} disabled={disabled || tags.length >= MAX_TAGS} placeholder={tags.length >= MAX_TAGS ? "Maximum tags reached" : "Add a tag and press Enter…"} aria-label="Add video tag" className="min-w-0 flex-1 bg-transparent py-1 text-sm text-white outline-none placeholder:text-slate-600" /></div>
    </div>
    {visibleSuggestions.length > 0 && <div className="mt-2 flex flex-wrap gap-2"><span className="text-xs text-slate-500">Suggestions:</span>{visibleSuggestions.map((suggestion) => <button key={suggestion.name} type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => addTag(suggestion.name)} className="rounded-md border border-white/10 px-2 py-1 text-xs text-slate-300 hover:border-indigo-400/40 hover:text-indigo-300">#{suggestion.name} <span className="text-slate-600">{suggestion.count}</span></button>)}</div>}
    <p className="mt-2 text-xs text-slate-500">Use up to {MAX_TAGS} tags, maximum 30 characters each. Tags are lowercase and searchable.</p>
  </div>;
}
