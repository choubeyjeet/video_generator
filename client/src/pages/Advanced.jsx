import { useEffect, useMemo, useState } from "react";
import { AlertCircle, Clock3, ExternalLink, Globe2, LoaderCircle, Play, Square } from "lucide-react";
import toast from "react-hot-toast";
import { getBrowserTestStatus, startBrowserTest, stopBrowserTest } from "../services/videoService";

const remainingSeconds = (session, now) => session ? Math.max(0, Math.ceil((new Date(session.closesAt).getTime() - now) / 1000)) : 0;
const formatTime = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

export default function Advanced() {
  const [url, setUrl] = useState("");
  const [durationSeconds, setDurationSeconds] = useState(60);
  const [repeatCount, setRepeatCount] = useState(1);
  const [session, setSession] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [starting, setStarting] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    getBrowserTestStatus().then((status) => {
      if (active) setSession(status.active ? status : null);
      if (active && status.error) setError(status.error);
    }).catch((statusError) => { if (active) setError(statusError.message); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!session) return undefined;
    let active = true;
    const refresh = async () => {
      try {
        const status = await getBrowserTestStatus();
        if (!active) return;
        setSession(status.active ? status : null);
        if (status.error) setError(status.error);
      } catch (statusError) { if (active) setError(statusError.message); }
    };
    const poll = window.setInterval(refresh, 30_000);
    return () => { active = false; window.clearInterval(poll); };
  }, [session?.startedAt, session?.currentIteration, session?.closesAt]);

  useEffect(() => {
    const tick = window.setInterval(() => {
      const timestamp = Date.now();
      setNow(timestamp);
      if (session && session.currentIteration >= session.repeatCount && remainingSeconds(session, timestamp) === 0) setSession(null);
    }, 1000);
    return () => window.clearInterval(tick);
  }, [session?.currentIteration, session?.repeatCount, session?.closesAt]);

  const remaining = useMemo(() => remainingSeconds(session, now), [session, now]);
  const start = async (event) => {
    event.preventDefault(); setStarting(true); setError("");
    try {
      const result = await startBrowserTest({ url, durationSeconds: Number(durationSeconds), repeatCount: Number(repeatCount) });
      setSession(result); setNow(Date.now());
      toast.success("Playwright opened the link in its local browser.");
    } catch (startError) { setError(startError.message || "Could not open this link."); }
    finally { setStarting(false); }
  };
  const stop = async () => {
    setStopping(true); setError("");
    try { await stopBrowserTest(); setSession(null); toast.success("Test tab closed."); }
    catch (stopError) { setError(stopError.message || "Could not close the test tab."); }
    finally { setStopping(false); }
  };

  return <main className="mx-auto w-full max-w-5xl p-5 md:p-7 lg:p-8">
    <header className="mb-7"><div className="mb-2 flex items-center gap-2 text-[11px] font-semibold tracking-[0.18em] text-indigo-300"><Globe2 size={15} /> ADVANCED TOOLS</div><h1 className="text-3xl font-bold tracking-tight text-white">Timed link test</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">Open your project page in the local Playwright browser, keep it open for a chosen duration, then close it and repeat. No buttons are clicked.</p></header>
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <form onSubmit={start} className="rounded-2xl border border-white/10 bg-[#151823] p-5 md:p-6">
        <div className="mb-5 flex items-start gap-3"><span className="grid size-10 place-items-center rounded-xl bg-indigo-500/10 text-indigo-300"><ExternalLink size={19} /></span><div><h2 className="font-semibold text-white">Open a test link</h2><p className="mt-1 text-xs leading-5 text-slate-500">Use an HTTP or HTTPS URL, including your local development address.</p></div></div>
        <label className="block text-xs font-medium text-slate-300">Link<input type="url" value={url} onChange={(event) => setUrl(event.target.value)} required maxLength={2048} placeholder="http://localhost:5173" disabled={starting || Boolean(session)} className="mt-2 w-full rounded-lg border border-white/10 bg-[#0B0D14] px-3 py-3 text-sm text-white outline-none placeholder:text-slate-600 focus:border-indigo-500 disabled:opacity-50" /></label>
        <label className="mt-5 block max-w-xs text-xs font-medium text-slate-300">Open duration <span className="text-slate-500">(seconds)</span><input type="number" min="5" max="1800" step="1" value={durationSeconds} onChange={(event) => setDurationSeconds(event.target.value)} required disabled={starting || Boolean(session)} className="mt-2 w-full rounded-lg border border-white/10 bg-[#0B0D14] px-3 py-3 text-sm text-white outline-none focus:border-indigo-500 disabled:opacity-50" /><span className="mt-1.5 block font-normal text-slate-500">Choose 5–1,800 seconds.</span></label>
        <label className="mt-5 block max-w-xs text-xs font-medium text-slate-300">Repeat count<input type="number" min="1" max="1000" step="1" value={repeatCount} onChange={(event) => setRepeatCount(event.target.value)} required disabled={starting || Boolean(session)} className="mt-2 w-full rounded-lg border border-white/10 bg-[#0B0D14] px-3 py-3 text-sm text-white outline-none focus:border-indigo-500 disabled:opacity-50" /><span className="mt-1.5 block font-normal text-slate-500">1–1,000 runs. Each run opens and closes one tab.</span></label>
        {error && <p role="alert" className="mt-5 flex items-start gap-2 rounded-lg border border-red-400/20 bg-red-400/10 p-3 text-xs leading-5 text-red-200"><AlertCircle size={15} className="mt-0.5 shrink-0" />{error}</p>}
        <div className="mt-6 flex flex-wrap gap-3">{session ? <button type="button" onClick={stop} disabled={stopping} className="inline-flex items-center gap-2 rounded-lg border border-red-400/20 bg-red-500/10 px-4 py-2.5 text-sm font-semibold text-red-200 hover:bg-red-500/15 disabled:opacity-50">{stopping ? <LoaderCircle size={16} className="animate-spin" /> : <Square size={15} fill="currentColor" />}{stopping ? "Closing…" : "Stop repeat and close tab"}</button> : <button type="submit" disabled={starting || !url.trim()} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50">{starting ? <LoaderCircle size={16} className="animate-spin" /> : <Play size={16} fill="currentColor" />}{starting ? "Opening browser…" : `Start ${repeatCount || 0} run${Number(repeatCount) === 1 ? "" : "s"}`}</button>}</div>
      </form>
      <aside className="rounded-2xl border border-white/10 bg-[#151823] p-5"><div className="flex items-center gap-2 text-sm font-semibold text-white"><Clock3 size={17} className="text-indigo-300" />Session</div>{session ? <><p className="mt-5 text-4xl font-bold tabular-nums text-white">{formatTime(remaining)}</p><p className="mt-2 text-xs font-medium text-indigo-200">Run {session.currentIteration} of {session.repeatCount}</p><p className="mt-2 text-xs text-slate-400">This tab closes when the countdown reaches zero, then the next run starts.</p><p className="mt-4 truncate text-xs text-indigo-300" title={session.url}>{session.url}</p></> : <><p className="mt-5 text-sm font-medium text-slate-200">No active test</p><p className="mt-2 text-xs leading-5 text-slate-500">The local Playwright browser opens after you start a test.</p></>}<div className="mt-5 border-t border-white/5 pt-4"><p className="text-[11px] leading-5 text-slate-500">Playwright reuses its local browser profile between runs. YouTube links and redirects to YouTube are blocked.</p></div></aside>
    </div>
  </main>;
}
