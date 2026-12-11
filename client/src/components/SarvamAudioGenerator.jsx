import { useEffect, useState } from "react";
import { AudioLines, LoaderCircle, Save, Sparkles } from "lucide-react";
import { builtinSoundUrl, generateSarvamSpeech, getLibraryAudioFile, getSarvamSpeechAccounts, saveGeneratedAudio } from "../services/videoService";

const voices = [
  ["mani_hi_devotional", "Mani · devotional"],
  ["ishita_hi_devotional", "Ishita · devotional"],
  ["shubh_hi_devotional", "Shubh · devotional"],
  ["nachiket_hi_devotional", "Nachiket · devotional"],
  ["ratan_hi_devotional", "Ratan · devotional"],
];

export default function SarvamAudioGenerator({ script, onGenerated, disabled = false, librarySounds = [], onLibraryChanged }) {
  const [speaker, setSpeaker] = useState(voices[0][0]);
  const [accounts, setAccounts] = useState([]);
  const [accountIndex, setAccountIndex] = useState(() => window.localStorage.getItem("sarvam-speech-account") || "1");
  const [accountsLoading, setAccountsLoading] = useState(true);
  const [accountError, setAccountError] = useState("");
  const [pace, setPace] = useState(1.7);
  const [pitch, setPitch] = useState(0.1);
  const [generating, setGenerating] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [generatedFile, setGeneratedFile] = useState(null);
  const [audioName, setAudioName] = useState("");
  const [saving, setSaving] = useState(false);
  const [loadingSound, setLoadingSound] = useState("");
  const [generatedUrl, setGeneratedUrl] = useState("");
  const scriptLength = Array.from(script.trim()).length;
  const tooLong = scriptLength > 10_000;

  useEffect(() => {
    if (!generatedFile) { setGeneratedUrl(""); return undefined; }
    const url = URL.createObjectURL(generatedFile);
    setGeneratedUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [generatedFile]);

  useEffect(() => {
    let active = true;
    getSarvamSpeechAccounts().then((configuredAccounts) => {
      if (!active) return;
      setAccounts(configuredAccounts);
      setAccountIndex((current) => configuredAccounts.some((account) => account.id === current) ? current : configuredAccounts[0]?.id || "1");
      if (!configuredAccounts.length) setAccountError("No Sarvam accounts are configured on the server.");
    }).catch((loadError) => { if (active) setAccountError(loadError.message || "Could not load Sarvam accounts."); })
      .finally(() => { if (active) setAccountsLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (accounts.some((account) => account.id === accountIndex)) window.localStorage.setItem("sarvam-speech-account", accountIndex);
  }, [accountIndex, accounts]);

  const handleGenerate = async () => {
    if (!script.trim() || tooLong || generating || disabled || accountsLoading || accountError || !accounts.length) return;
    setGenerating(true); setError(""); setMessage("");
    const saveQuotaState = (status) => {
      try {
        const key = "sarvam-quota-status";
        const current = JSON.parse(localStorage.getItem(key) || "{}");
        current[accountIndex] = { status, checkedAt: new Date().toISOString() };
        localStorage.setItem(key, JSON.stringify(current));
        window.dispatchEvent(new Event("sarvam-quota-status-change"));
      } catch { /* quota indicator is best effort */ }
    };
    try {
      const blob = await generateSarvamSpeech({ text: script.trim(), speaker, pace, pitch, accountIndex });
      saveQuotaState("available");
      const file = new File([blob], "sarvam-narration.wav", { type: "audio/wav" });
      setGeneratedFile(file);
      setAudioName(script.trim().slice(0, 48).replace(/\s+/g, " ") || "Sarvam narration");
      onGenerated(file);
      setMessage("Narration generated and selected. You can still upload a different audio file below.");
    } catch (generationError) {
      if (generationError.code === "insufficient_credits" || generationError.status === 402) saveQuotaState("exhausted");
      setError(generationError.message || "Could not generate narration.");
    }
    finally { setGenerating(false); }
  };

  const saveNarration = async () => {
    if (!generatedFile || !audioName.trim() || saving) return;
    setSaving(true); setError("");
    try {
      await saveGeneratedAudio(generatedFile, audioName.trim());
      await onLibraryChanged?.();
      setMessage(`“${audioName.trim()}” saved to your narration library.`);
    } catch (saveError) { setError(saveError.message || "Could not save narration."); }
    finally { setSaving(false); }
  };

  const selectSavedNarration = async (sound) => {
    if (loadingSound) return;
    setLoadingSound(sound.id); setError("");
    try { onGenerated(await getLibraryAudioFile(sound)); setMessage(`“${sound.name}” selected as narration.`); }
    catch (loadError) { setError(loadError.message || "Could not load saved narration."); }
    finally { setLoadingSound(""); }
  };

  const savedNarrations = librarySounds.filter((sound) => (sound.tags || []).includes("sarvam") && (sound.tags || []).includes("narration"));

  return <section className="rounded-xl border border-indigo-400/20 bg-gradient-to-br from-indigo-500/10 via-[#151823] to-fuchsia-500/5 p-5">
    <div className="mb-4 flex items-center gap-3"><span className="grid size-10 place-items-center rounded-lg bg-gradient-to-br from-indigo-500/20 to-fuchsia-500/20 text-indigo-200"><AudioLines size={19} /></span><div><h2 className="font-semibold text-white">Generate narration from script</h2><p className="mt-0.5 text-xs text-slate-400">Hindi · Sarvam Bulbul v4 Flash · 44.1 kHz</p></div></div>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="text-xs text-slate-400">Sarvam account<select value={accountIndex} onChange={(event) => setAccountIndex(event.target.value)} disabled={disabled || generating || accountsLoading || accounts.length < 2} className="mt-1.5 w-full rounded-lg border border-white/10 bg-[#0B0D14] px-3 py-2.5 text-sm text-white outline-none focus:border-indigo-400 disabled:opacity-60">{accounts.map((account) => <option key={account.id} value={account.id}>{account.label} · {account.accountHint}</option>)}</select></label>
      <label className="text-xs text-slate-400">Voice<select value={speaker} onChange={(event) => setSpeaker(event.target.value)} disabled={disabled || generating} className="mt-1.5 w-full rounded-lg border border-white/10 bg-[#0B0D14] px-3 py-2.5 text-sm text-white outline-none focus:border-indigo-400">{voices.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label className="text-xs text-slate-400">Pace <span className="float-right text-indigo-300">{Number(pace).toFixed(1)}×</span><input type="range" min="0.5" max="2" step="0.1" value={pace} onChange={(event) => setPace(Number(event.target.value))} disabled={disabled || generating} className="mt-3 w-full accent-indigo-500" /></label>
      <label className="text-xs text-slate-400">Pitch <span className="float-right text-indigo-300">{Number(pitch).toFixed(1)}</span><input type="range" min="-0.5" max="0.5" step="0.1" value={pitch} onChange={(event) => setPitch(Number(event.target.value))} disabled={disabled || generating} className="mt-3 w-full accent-indigo-500" /></label>
      <div className="flex items-end justify-between gap-3"><button type="button" onClick={handleGenerate} disabled={!script.trim() || tooLong || generating || disabled || accountsLoading || Boolean(accountError) || !accounts.length} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-fuchsia-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-950/30 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50">{generating ? <><LoaderCircle size={16} className="animate-spin" /> Generating…</> : accountsLoading ? <><LoaderCircle size={16} className="animate-spin" /> Loading accounts…</> : <><Sparkles size={16} /> Generate audio</>}</button></div>
    </div>
    {tooLong && <p role="alert" className="mt-3 text-xs text-rose-300">Shorten the script to 10,000 characters to generate narration.</p>}
    {error && <p role="alert" className="mt-3 text-xs text-rose-300">{error}</p>}
    {accountError && <p role="alert" className="mt-3 rounded-lg border border-amber-400/20 bg-amber-400/5 p-3 text-xs text-amber-200">{accountError} Add SARVAM_API_KEY to server/.env, or SARVAM_API_KEY2, SARVAM_API_KEY3, and so on for additional accounts, then restart the server.</p>}
    {message && <p role="status" className="mt-3 text-xs text-emerald-300">{message}</p>}
    {generatedFile && <div className="mt-4 rounded-lg border border-white/10 bg-[#0B0D14]/70 p-3"><label className="text-xs text-slate-400">Save generated narration<input value={audioName} onChange={(event) => setAudioName(event.target.value)} maxLength={120} disabled={saving} className="mt-1.5 w-full rounded-md border border-white/10 bg-[#151823] px-3 py-2 text-sm text-white outline-none focus:border-indigo-400" /></label><audio controls preload="metadata" src={generatedUrl} className="mt-3 h-9 w-full" /><button type="button" onClick={saveNarration} disabled={!audioName.trim() || saving} className="mt-2 inline-flex items-center gap-2 rounded-md border border-indigo-400/30 px-3 py-2 text-xs font-medium text-indigo-200 hover:bg-indigo-500/10 disabled:opacity-50">{saving ? <LoaderCircle size={14} className="animate-spin" /> : <Save size={14} />} Save to narration library</button></div>}
    <div className="mt-4 border-t border-white/10 pt-4"><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Saved Sarvam narrations</h3>{savedNarrations.length ? <div className="max-h-64 space-y-2 overflow-y-auto">{savedNarrations.map((sound) => <div key={sound.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-white/10 bg-[#0B0D14]/60 p-2.5"><span className="min-w-0 flex-1 truncate text-sm text-slate-200">{sound.name}</span><audio controls preload="none" src={builtinSoundUrl(sound.id)} className="h-8 max-w-36" /><button type="button" onClick={() => selectSavedNarration(sound)} disabled={disabled || Boolean(loadingSound)} className="rounded-md bg-indigo-500/15 px-3 py-1.5 text-xs font-medium text-indigo-200 hover:bg-indigo-500/25 disabled:opacity-50">{loadingSound === sound.id ? "Loading…" : "Use narration"}</button></div>)}</div> : <p className="text-xs text-slate-500">Generated narrations you save will appear here for playback and reuse.</p>}</div>
  </section>;
}
