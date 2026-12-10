// Masa: çentiğin "Şu an" sayfası. Nectar'ın takvim/zamanlayıcı sayfasının yerine (takvim Masa'da zaten var).
// Veri ana süreçten (main/baglam.js masa_context), sayfa açıkken 1,5 sn'de bir.
import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { startDrag } from "@crabnebula/tauri-plugin-drag";
import { Check, Clipboard, Download, ExternalLink, FolderOpen, Link2, Mail, Pause, Pin, Play, Sparkles, Timer, X } from "lucide-react";
import { useT } from "../i18n";

type Ctx = {
  app: { name: string; title: string; browser: boolean; icon: string | null; secs: number } | null;
  today: number;
  top: { name: string; secs: number }[];
  claude: { pct: number; resetsAt: number | null } | null;
  focus: { phase: string; running: boolean; left: number } | null;
  focusMin: number;
  clips: { id: number; text: string; kind: "link" | "mail" | "text"; at: number }[];
  downloads: { path: string; name: string; at: number; size: number; icon: string | null }[];
};

const dur = (s: number, t: ReturnType<typeof useT>) => {
  const m = Math.floor(s / 60);
  if (m < 1) return t("now.lessMin");
  const h = Math.floor(m / 60);
  return h ? t("now.hm", { h, m: m % 60 }) : t("now.m", { m });
};
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const ago = (at: number, t: ReturnType<typeof useT>) => {
  const m = Math.floor((Date.now() - at) / 60000);
  if (m < 1) return t("now.justNow");
  if (m < 60) return t("now.minAgo", { m });
  const h = Math.floor(m / 60);
  return h < 24 ? t("now.hourAgo", { h }) : t("now.dayAgo", { d: Math.floor(h / 24) });
};
const size = (b: number) => (b > 1e9 ? `${(b / 1e9).toFixed(1)} GB` : b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`);

export function MasaNow({ onDragOutStart, onDragOutEnd }: { onDragOutStart?: () => void; onDragOutEnd?: () => void }) {
  const t = useT();
  const [c, setC] = useState<Ctx | null>(null);
  const [copied, setCopied] = useState<number | null>(null);
  const [pinned, setPinned] = useState<number | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () => invoke<Ctx>("masa_context").then((v) => { if (alive && v) setC(v); }).catch(() => {});
    load();
    const id = setInterval(load, 1500);
    return () => { alive = false; clearInterval(id); };
  }, []);

  if (!c) return <div className="masa-now" />;
  const downloadsFirst = !!c.app?.browser; // tarayıcıdayken indirilenler önce
  const resetIn = c.claude?.resetsAt ? Math.max(0, Math.round((c.claude.resetsAt - Date.now()) / 1000)) : null;

  const drag = async (e: React.DragEvent, path: string, icon: string | null) => {
    e.preventDefault();
    onDragOutStart?.();
    try { await startDrag({ item: [path], icon: icon ?? "", mode: "copy" }); } catch { /* vazgeçildi */ }
    onDragOutEnd?.();
  };
  const copy = async (id: number) => {
    if (await invoke<boolean>("clip_copy", { id })) { setCopied(id); setTimeout(() => setCopied((v) => (v === id ? null : v)), 1200); }
  };
  const pin = async (id: number) => {
    if (await invoke<boolean>("clip_pin", { id })) { setPinned(id); setTimeout(() => setPinned((v) => (v === id ? null : v)), 1500); }
  };

  const downloads = (
    <section className="mn-sec" key="dl">
      <h4><Download size={12} /> {t("now.downloads")}</h4>
      {c.downloads.length === 0 && <p className="mn-empty">{t("now.noDownloads")}</p>}
      {c.downloads.slice(0, downloadsFirst ? 3 : 2).map((d) => (
        <div key={d.path} className="mn-row mn-file" draggable onDragStart={(e) => drag(e, d.path, d.icon)} onClick={() => invoke("dl_open", { path: d.path })} title={t("now.dragHint")}>
          {d.icon ? <img src={d.icon} alt="" draggable={false} /> : <Download size={16} />}
          <span className="mn-main"><b>{d.name}</b><small>{ago(d.at, t)} · {size(d.size)}</small></span>
          <button className="mn-btn" title={t("now.showInFolder")} onClick={(e) => { e.stopPropagation(); invoke("dl_show", { path: d.path }); }}><FolderOpen size={13} /></button>
        </div>
      ))}
    </section>
  );
  const clips = (
    <section className="mn-sec" key="clip">
      <h4><Clipboard size={12} /> {t("now.clips")}{c.clips.length > 0 && <button className="mn-link" onClick={() => invoke("clip_clear")}>{t("now.clear")}</button>}</h4>
      {c.clips.length === 0 && <p className="mn-empty">{t("now.noClips")}</p>}
      {c.clips.slice(0, downloadsFirst ? 2 : 3).map((x) => (
        <div key={x.id} className="mn-row mn-clip" onClick={() => copy(x.id)} title={t("now.copyHint")}>
          {x.kind === "link" ? <Link2 size={14} /> : x.kind === "mail" ? <Mail size={14} /> : <Clipboard size={14} />}
          <span className="mn-main"><b>{x.text.replace(/\s+/g, " ")}</b></span>
          {copied === x.id ? <Check size={13} className="mn-ok" /> : (
            <>
              {x.kind === "link" && <button className="mn-btn" title={t("now.open")} onClick={(e) => { e.stopPropagation(); invoke("clip_open", { id: x.id }); }}><ExternalLink size={13} /></button>}
              <button className="mn-btn" title={t("now.pin")} onClick={(e) => { e.stopPropagation(); pin(x.id); }}>{pinned === x.id ? <Check size={13} className="mn-ok" /> : <Pin size={13} />}</button>
              <button className="mn-btn" title={t("now.remove")} onClick={(e) => { e.stopPropagation(); invoke("clip_remove", { id: x.id }); }}><X size={13} /></button>
            </>
          )}
        </div>
      ))}
    </section>
  );

  return (
    <div className="masa-now">
      <div className="mn-left">
        {c.app ? (
          <div className="mn-app">
            {c.app.icon ? <img src={c.app.icon} alt="" draggable={false} /> : <Sparkles size={22} />}
            <span className="mn-main"><b>{c.app.name}</b><small>{c.app.title || " "}</small></span>
          </div>
        ) : <div className="mn-app"><Sparkles size={22} /><span className="mn-main"><b>Masa</b><small>{t("now.noApp")}</small></span></div>}
        <div className="mn-stat">
          <span><small>{t("now.inThisApp")}</small><b>{c.app ? dur(c.app.secs, t) : "—"}</b></span>
          <span><small>{t("now.screenToday")}</small><b>{dur(c.today, t)}</b></span>
        </div>
        {c.claude && (
          <div className="mn-meter" title={t("now.claudeHint")}>
            <span><small>Claude · {t("now.fiveHour")}</small><b>%{c.claude.pct}{resetIn != null && <em>{t("now.resetsIn", { t: dur(resetIn, t) })}</em>}</b></span>
            <i><u style={{ width: `${Math.min(100, c.claude.pct)}%` }} className={c.claude.pct >= 85 ? "hot" : ""} /></i>
          </div>
        )}
        <button className={`mn-focus${c.focus?.running ? " on" : ""}`} onClick={() => invoke("focus_toggle")}>
          {c.focus?.running ? <Pause size={14} /> : c.focus ? <Play size={14} /> : <Timer size={14} />}
          <span>{c.focus
            ? `${c.focus.phase === "break" ? t("now.break") : c.focus.phase === "done" ? t("now.focusDone") : t("now.focus")} · ${clock(c.focus.left)}`
            : t("now.startFocus", { m: c.focusMin })}</span>
        </button>
      </div>
      <div className="mn-right">{downloadsFirst ? [downloads, clips] : [clips, downloads]}</div>
    </div>
  );
}
