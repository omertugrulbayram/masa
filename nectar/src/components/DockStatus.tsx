// Masa 3.91: dock'un sağ ucundaki durum köşesi. Görev çubuğu gizliyken Wi-Fi/ses/pil ve saat burada görünür.
// Wi-Fi/ses/pil → Windows hızlı ayarlar (Win+A), saat → bildirim + takvim (Win+N).
import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { setVisibleInterval } from "../hooks/visibleInterval";
import { useT, dateLocale } from "../i18n";

type Net = { kind: "wifi" | "lan" | "none"; on: boolean };
type Battery = { level: number; charging: boolean } | null;
type BatteryManagerLike = EventTarget & { level: number; charging: boolean };

const S = { width: 17, height: 17, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

function NetIcon({ net }: { net: Net }) {
  if (net.kind === "lan") return (
    <svg {...S}><rect x="9" y="2" width="6" height="6" rx="1" /><rect x="2" y="16" width="6" height="6" rx="1" /><rect x="16" y="16" width="6" height="6" rx="1" /><path d="M5 16v-3h14v3M12 8v5" /></svg>
  );
  if (net.kind === "wifi") return (
    <svg {...S}><path d="M2 8.8a15 15 0 0 1 20 0" /><path d="M5 12.5a10 10 0 0 1 14 0" /><path d="M8.5 16a5 5 0 0 1 7 0" /><circle cx="12" cy="19.5" r="0.8" fill="currentColor" /></svg>
  );
  return (
    <svg {...S} opacity={0.6}><path d="M2 8.8a15 15 0 0 1 4.2-2.9M10.7 5.1A15 15 0 0 1 22 8.8" /><path d="M8.5 16a5 5 0 0 1 7 0" /><circle cx="12" cy="19.5" r="0.8" fill="currentColor" /><path d="M3 3l18 18" /></svg>
  );
}

function VolumeIcon({ v, muted }: { v: number; muted: boolean }) {
  return (
    <svg {...S}>
      <path d="M11 5 6 9H3v6h3l5 4V5z" fill="currentColor" stroke="none" />
      {muted || v <= 0.001 ? <path d="M16 9l5 6M21 9l-5 6" /> : <>
        <path d="M15.5 9.5a4 4 0 0 1 0 5" />
        {v > 0.5 && <path d="M18.5 6.5a8 8 0 0 1 0 11" />}
      </>}
    </svg>
  );
}

function BatteryIcon({ b }: { b: NonNullable<Battery> }) {
  const w = Math.max(1, Math.round(13 * b.level));
  return (
    <svg {...S} width={21} viewBox="0 0 28 24">
      <rect x="2" y="7" width="20" height="10" rx="2.5" />
      <path d="M25 10.5v3" />
      <rect x="5" y="10" width={w} height="4" rx="1" fill="currentColor" stroke="none" opacity={b.level < 0.15 && !b.charging ? 0.55 : 1} />
      {b.charging && <path d="M13 8.5l-2.5 4h3l-2.5 4" stroke="var(--dock-status-bg, #222)" strokeWidth={1.6} />}
    </svg>
  );
}

export function DockStatus() {
  const t = useT();
  const [net, setNet] = useState<Net>({ kind: "none", on: false });
  const [vol, setVol] = useState<{ v: number; muted: boolean }>({ v: 0.5, muted: false });
  const [bat, setBat] = useState<Battery>(null);
  const [now, setNow] = useState(() => new Date());

  // Ağ: önce kablo, yoksa Wi-Fi (yardımcıya soru; 10 sn'de bir).
  useEffect(() => {
    let dead = false;
    const poll = async () => {
      try {
        const lan = await invoke<{ connected: boolean }>("get_lan_status");
        if (lan?.connected) { if (!dead) setNet({ kind: "lan", on: true }); return; }
        const w = await invoke<{ enabled: boolean; connected: boolean }>("get_wifi_status");
        if (!dead) setNet(w?.connected ? { kind: "wifi", on: true } : { kind: "none", on: !!w?.enabled });
      } catch { /* yardımcı hazır değil */ }
    };
    poll();
    const id = setVisibleInterval(poll, 10000);
    return () => { dead = true; clearInterval(id); };
  }, []);

  // Ses: değişince olay gelir; arada bir de yeniden sorulur.
  useEffect(() => {
    let off: (() => void) | undefined;
    const ask = () => invoke<{ volume: number; is_muted: boolean }>("get_volume_state").then((s) => s && setVol({ v: s.volume, muted: s.is_muted })).catch(() => {});
    ask();
    listen<{ volume: number; is_muted: boolean }>("volume-change", (e) => setVol({ v: e.payload.volume, muted: e.payload.is_muted })).then((u) => { off = u; });
    const id = setVisibleInterval(ask, 15000);
    return () => { off?.(); clearInterval(id); };
  }, []);

  // Pil: masaüstünde pil yoksa hiç gösterilmez.
  useEffect(() => {
    const nav = navigator as Navigator & { getBattery?: () => Promise<BatteryManagerLike> };
    if (!nav.getBattery) return;
    let mgr: BatteryManagerLike | null = null;
    const read = () => {
      if (!mgr) return;
      const desktop = mgr.charging && mgr.level >= 1 && !("chargingTime" in mgr && (mgr as unknown as { chargingTime: number }).chargingTime > 0);
      setBat(desktop ? null : { level: mgr.level, charging: mgr.charging });
    };
    nav.getBattery().then((m) => {
      mgr = m; read();
      m.addEventListener("levelchange", read);
      m.addEventListener("chargingchange", read);
    }).catch(() => {});
    return () => { mgr?.removeEventListener("levelchange", read); mgr?.removeEventListener("chargingchange", read); };
  }, []);

  // Saat: dakika başında güncellenir.
  useEffect(() => {
    let id: number;
    const tick = () => { setNow(new Date()); id = window.setTimeout(tick, 60000 - (Date.now() % 60000) + 50); };
    id = window.setTimeout(tick, 60000 - (Date.now() % 60000) + 50);
    return () => clearTimeout(id);
  }, []);

  const loc = dateLocale();
  const time = now.toLocaleTimeString(loc, { hour: "2-digit", minute: "2-digit" });
  const date = now.toLocaleDateString(loc, { day: "numeric", month: "short" });
  const netLabel = net.kind === "lan" ? t("dock.status.lan") : net.kind === "wifi" ? t("dock.status.wifi") : net.on ? t("dock.status.noNet") : t("dock.status.wifiOff");
  const volLabel = vol.muted ? t("dock.status.muted") : `${t("dock.status.volume")} %${Math.round(vol.v * 100)}`;
  const batLabel = bat ? ` · ${t("dock.status.battery")} %${Math.round(bat.level * 100)}${bat.charging ? ` (${t("dock.status.charging")})` : ""}` : "";

  return (
    <div className="dock-status" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        className="dock-status-group"
        title={`${netLabel} · ${volLabel}${batLabel}`}
        onClick={() => invoke("open_quick_settings").catch(() => {})}
      >
        <NetIcon net={net} />
        <VolumeIcon v={vol.v} muted={vol.muted} />
        {bat && <BatteryIcon b={bat} />}
      </button>
      <button
        type="button"
        className="dock-status-group dock-status-clock"
        title={now.toLocaleDateString(loc, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
        onClick={() => invoke("open_notification_center").catch(() => {})}
      >
        <span className="dock-status-time">{time}</span>
        <span className="dock-status-date">{date}</span>
      </button>
    </div>
  );
}
