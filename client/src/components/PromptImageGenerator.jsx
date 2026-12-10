import { useEffect, useState } from "react";
import { Check, FileSpreadsheet, ImagePlus, LoaderCircle, Sparkles, Upload } from "lucide-react";
import { readSheet } from "read-excel-file/browser";
import { generateLibraryImage, getCloudflareImageAccounts } from "../services/videoService";

const MAX_PROMPTS = 20;
const MAX_PROMPT_LENGTH = 2048;
const MAX_SHEET_SIZE = 5 * 1024 * 1024;
const normalizeHeader = (value) => String(value || "").trim().toLowerCase().replace(/[_-]+/g, " ");

function parseCsv(text) {
  const rows = []; let row = []; let cell = ""; let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (character === '"' && quoted && text[index + 1] === '"') { cell += '"'; index += 1; }
    else if (character === '"') quoted = !quoted;
    else if (character === "," && !quoted) { row.push(cell); cell = ""; }
    else if ((character === "\n" || character === "\r") && !quoted) {
      if (character === "\r" && text[index + 1] === "\n") index += 1;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += character;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  if (rows[0]?.[0]) rows[0][0] = rows[0][0].replace(/^\uFEFF/, "");
  return rows;
}

export default function PromptImageGenerator({ onAddImages, disabled = false, availableSlots = 30 }) {
  const [prompts, setPrompts] = useState([]);
  const [results, setResults] = useState([]);
  const [selected, setSelected] = useState([]);
  const [filename, setFilename] = useState("");
  const [accounts, setAccounts] = useState([]);
  const [accountIndex, setAccountIndex] = useState(() => window.localStorage.getItem("cloudflare-image-account") || "1");
  const [accountsLoading, setAccountsLoading] = useState(true);
  const [accountError, setAccountError] = useState("");
  const [parsing, setParsing] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    getCloudflareImageAccounts().then((configuredAccounts) => {
      if (!active) return;
      setAccounts(configuredAccounts);
      setAccountIndex((current) => configuredAccounts.some((account) => account.id === current) ? current : configuredAccounts[0]?.id || "1");
      if (!configuredAccounts.length) setAccountError("No Cloudflare accounts are configured on the server.");
    }).catch((loadError) => {
      if (active) setAccountError(loadError.message || "Could not load Cloudflare accounts.");
    }).finally(() => { if (active) setAccountsLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (accounts.some((account) => account.id === accountIndex)) window.localStorage.setItem("cloudflare-image-account", accountIndex);
  }, [accountIndex, accounts]);

  const importSheet = async (file) => {
    if (!file) return;
    setParsing(true); setError(""); setPrompts([]); setResults([]); setSelected([]); setFilename(file.name);
    try {
      if (file.size > MAX_SHEET_SIZE) throw new Error("Spreadsheet files must be 5 MB or smaller.");
      const rows = /\.csv$/i.test(file.name) ? parseCsv(await file.text()) : await readSheet(file);
      if (rows.length > MAX_PROMPTS + 1 || rows.some((row) => row.length > 10)) throw new Error(`Keep the first worksheet to ${MAX_PROMPTS} prompt rows and 10 columns or fewer.`);
      if (rows.length < 2) throw new Error("Add a header row and at least one image prompt.");
      const headers = rows[0].map(normalizeHeader);
      const promptColumn = headers.findIndex((header) => ["prompt", "image prompt", "description"].includes(header));
      if (promptColumn < 0) throw new Error("Add a column named ‘prompt’ (or ‘image prompt’) in the first row.");
      const nameColumn = headers.findIndex((header) => ["name", "image name", "title"].includes(header));
      const tagsColumn = headers.findIndex((header) => ["tags", "tag"].includes(header));
      const parsed = rows.slice(1).map((row, index) => ({
        id: `${index}-${String(row[promptColumn]).slice(0, 24)}`,
        rowNumber: index + 2,
        prompt: String(row[promptColumn] || "").trim(),
        name: String(nameColumn >= 0 ? row[nameColumn] || "" : "").trim(),
        tags: String(tagsColumn >= 0 ? row[tagsColumn] || "" : "").split(",").map((tag) => tag.trim()).filter(Boolean),
      })).filter((row) => row.prompt);
      if (!parsed.length) throw new Error("No prompts found. Fill in the ‘prompt’ column.");
      if (parsed.length > MAX_PROMPTS) throw new Error(`This batch has ${parsed.length} prompts. Import up to ${MAX_PROMPTS} rows at a time.`);
      const invalid = parsed.find((row) => row.prompt.length > MAX_PROMPT_LENGTH);
      if (invalid) throw new Error(`Prompt in spreadsheet row ${invalid.rowNumber} exceeds ${MAX_PROMPT_LENGTH} characters.`);
      setPrompts(parsed);
      setResults(parsed.map((row) => ({ ...row, status: "pending", asset: null, error: "" })));
    } catch (parseError) { setError(parseError.message || "Could not read this spreadsheet. Use an .xlsx or .csv file."); }
    finally { setParsing(false); }
  };

  const generateAll = async () => {
    if (generating || !prompts.length || disabled || accountsLoading || accountError) return;
    setGenerating(true); setError("");
    for (const prompt of prompts) {
      const current = results.find((result) => result.id === prompt.id);
      if (current?.asset) continue;
      setResults((items) => items.map((item) => item.id === prompt.id ? { ...item, status: "generating", error: "" } : item));
      try {
        const asset = await generateLibraryImage({ prompt: prompt.prompt, name: prompt.name || `Prompt ${prompt.rowNumber}`, tags: prompt.tags, accountIndex });
        setResults((items) => items.map((item) => item.id === prompt.id ? { ...item, status: "done", asset } : item));
        setSelected((items) => items.includes(asset.id) ? items : [...items, asset.id]);
      } catch (generationError) {
        setResults((items) => items.map((item) => item.id === prompt.id ? { ...item, status: "error", error: generationError.message || "Generation failed." } : item));
      }
    }
    setGenerating(false);
  };

  const toggleSelected = (assetId) => setSelected((items) => items.includes(assetId) ? items.filter((id) => id !== assetId) : [...items, assetId]);
  const completed = results.filter((result) => result.asset);
  const rowsToGenerate = results.filter((result) => !result.asset).length;
  const addSelected = () => {
    const assets = completed.filter((result) => selected.includes(result.asset.id)).map((result) => result.asset).slice(0, availableSlots);
    if (assets.length) onAddImages(assets);
  };

  return <section className="mt-5 rounded-xl border border-indigo-400/20 bg-gradient-to-br from-indigo-500/[0.08] to-fuchsia-500/[0.04] p-4 md:p-5">
    <div className="mb-4 flex items-start gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-lg bg-indigo-500/15 text-indigo-200"><Sparkles size={18} /></span><div><h3 className="font-semibold text-white">Generate images from Excel prompts</h3><p className="mt-1 text-xs leading-5 text-slate-400">Use columns <code className="text-indigo-200">prompt</code> (required), <code className="text-indigo-200">name</code>, and <code className="text-indigo-200">tags</code>. Generated images are saved to your image library.</p></div></div>
    <div className="mt-4 flex flex-wrap items-end gap-3"><label className="grid gap-1.5 text-[11px] font-medium text-slate-400"><span>Cloudflare account</span><select value={accountIndex} onChange={(event) => setAccountIndex(event.target.value)} disabled={disabled || generating || accountsLoading || accounts.length < 2} className="min-w-56 rounded-lg border border-white/10 bg-[#0B0D14] px-3 py-2.5 text-xs text-white outline-none focus:border-indigo-500 disabled:opacity-60">{accounts.map((account) => <option key={account.id} value={account.id}>{account.label} · {account.accountHint}</option>)}</select></label><label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-white/15 bg-[#0B0D14] px-3 py-2.5 text-xs font-medium text-slate-200 hover:border-indigo-400/50"><FileSpreadsheet size={16} className="text-emerald-300" />{parsing ? "Reading spreadsheet…" : filename || "Choose Excel or CSV"}<input type="file" accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" className="sr-only" disabled={disabled || parsing || generating} onChange={(event) => { void importSheet(event.target.files?.[0]); event.target.value = ""; }} /></label><a href={`data:text/csv;charset=utf-8,${encodeURIComponent("prompt,name,tags\nA cinematic devotional scene of Lord Shiva in the Himalayas,Shiva in Himalayas,devotional")}`} download="image-prompts-template.csv" className="text-xs text-indigo-300 hover:text-indigo-200">Download template</a>{prompts.length > 0 && <span className="text-xs text-slate-500">{prompts.length} prompts loaded · up to {MAX_PROMPTS} per batch</span>}</div>
    {accountError && <p className="mt-3 rounded-lg border border-amber-400/20 bg-amber-400/5 p-3 text-xs text-amber-200">{accountError}</p>}
    {prompts.length > 0 && <><div className="mt-4 flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-slate-400">Each prompt is generated separately and saved automatically.</p><button type="button" onClick={generateAll} disabled={disabled || generating || accountsLoading || Boolean(accountError) || !accounts.length || !rowsToGenerate} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50">{generating ? <><LoaderCircle size={14} className="animate-spin" />Generating…</> : <><Sparkles size={14} />Generate {rowsToGenerate} images</>}</button></div>
      {generating && <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full animate-pulse rounded-full bg-gradient-to-r from-indigo-500 to-fuchsia-500" style={{ width: `${Math.max(8, ((completed.length + results.filter((item) => item.status === "error").length) / prompts.length) * 100)}%` }} /></div>}
      {results.length > 0 && <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{results.map((result) => <article key={result.id} className={`overflow-hidden rounded-lg border ${result.asset && selected.includes(result.asset.id) ? "border-indigo-400/50 bg-indigo-500/[0.06]" : "border-white/10 bg-[#0B0D14]/70"}`}>
        {result.asset ? <button type="button" onClick={() => toggleSelected(result.asset.id)} aria-pressed={selected.includes(result.asset.id)} className="relative block w-full text-left"><img src={result.asset.url} alt={result.name || `Generated from row ${result.rowNumber}`} className="aspect-[4/3] w-full object-cover" /><span className={`absolute right-2 top-2 grid size-6 place-items-center rounded-full ${selected.includes(result.asset.id) ? "bg-indigo-500 text-white" : "bg-black/70 text-slate-300"}`}>{selected.includes(result.asset.id) ? <Check size={14} /> : <ImagePlus size={14} />}</span><span className="block truncate px-2.5 py-2 text-xs font-medium text-slate-200">{result.asset.name}</span></button> : <div className="p-3"><div className="flex items-center justify-between gap-2"><span className="text-xs font-medium text-slate-300">Row {result.rowNumber} · {result.name || "Generated image"}</span>{result.status === "generating" && <LoaderCircle size={14} className="animate-spin text-indigo-300" />}{result.status === "pending" && <span className="text-[10px] text-slate-500">Ready</span>}</div><p className="mt-2 line-clamp-3 text-[11px] leading-4 text-slate-500">{result.prompt}</p>{result.error && <p role="alert" className="mt-2 text-[11px] text-rose-300">{result.error}</p>}</div>}
      </article>)}</div>}
      {completed.length > 0 && <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4"><p className="text-xs text-slate-400">{selected.length} selected · {completed.length} generated and saved</p><button type="button" onClick={addSelected} disabled={disabled || generating || !selected.length || availableSlots <= 0} className="inline-flex items-center gap-2 rounded-lg border border-indigo-400/30 bg-indigo-500/10 px-3.5 py-2 text-xs font-semibold text-indigo-200 hover:bg-indigo-500/15 disabled:opacity-50"><Upload size={14} />Add selected to story ({Math.min(selected.length, availableSlots)} available)</button></div>}
    </>}
    {error && <p role="alert" className="mt-3 text-xs text-rose-300">{error}</p>}
  </section>;
}
