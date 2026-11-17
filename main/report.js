// Hata raporu: Ayarlar → Genel → "Bir sorun mu var?". Kullanıcının yazdığı açıklama, sürüm, Windows ve ekran
// bilgisi, ayarlar, Masa'nın durumu ve günlüğün son satırları tek bir metin dosyasına; istenirse kartların ekran
// görüntüsü de yanına. İkisi İndirilenler'de tek .zip olur, dosya Gezgin'de seçili açılır. Hiçbir şey gönderilmez:
// kullanıcı dosyayı kendisi (WhatsApp, e-posta) yollar. Yollardaki kullanıcı adı silinir.
const { app, screen, shell } = require('electron');
const { execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const LOG_LINES = 400;
const MAX_TEXT = 2000;
const pad = (n) => String(n).padStart(2, '0');

// Kullanıcı klasörü ve kullanıcı adı rapordan çıkarılır (iki yol yazımı da).
function scrubber(home = os.homedir(), user = os.userInfo().username) {
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const homes = [home, home.replace(/\\/g, '/'), home.replace(/\\/g, '\\\\')].filter(Boolean).map(esc);
  const homeRe = new RegExp(homes.join('|'), 'gi');
  const userRe = user && user.length >= 3 ? new RegExp(`\\b${esc(user)}\\b`, 'gi') : null;
  return (text) => {
    let t = String(text).replace(homeRe, '%USERPROFILE%');
    if (userRe) t = t.replace(userRe, '<kullanıcı>');
    return t;
  };
}

function zip(srcDir, dest) {
  // PowerShell'in Compress-Archive'i; yollar ortam değişkeniyle gider (Türkçe harfli kullanıcı adları güvenli).
  return new Promise((resolve) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      'Compress-Archive -Path (Join-Path $env:MASA_SRC "*") -DestinationPath $env:MASA_DEST -Force'],
    { env: { ...process.env, MASA_SRC: srcDir, MASA_DEST: dest }, windowsHide: true, timeout: 30000 },
    (err) => resolve(!err && fs.existsSync(dest)));
  });
}

function createReport(ctx) {
  const scrub = scrubber();
  const outDir = () => process.env.MASA_REPORT_DIR || app.getPath('downloads');

  function settingsView() {
    const s = JSON.parse(JSON.stringify(ctx.data.settings || {}));
    if (s.city) s.city = s.city.name || '';
    if (Array.isArray(s.finderRoots)) s.finderRoots = `${s.finderRoots.length} klasör`;
    delete s.claudeNote;
    return s;
  }

  function memory() {
    const byType = {};
    for (const m of app.getAppMetrics()) byType[m.type] = (byType[m.type] || 0) + Math.round((m.memory?.privateBytes || m.memory?.workingSetSize || 0) / 1024);
    return Object.entries(byType).map(([k, v]) => `${k} ${v} MB`).join(', ');
  }

  function logTail() {
    try {
      const lines = fs.readFileSync(ctx.userFile('yardimci.log'), 'utf8').split(/\r?\n/).filter(Boolean);
      return lines.slice(-LOG_LINES).join('\n');
    } catch { return '(günlük okunamadı)'; }
  }

  function text(note, now) {
    const d = ctx.data;
    const safe = (fn) => { try { return fn(); } catch (e) { return `(okunamadı: ${e.message})`; } };
    const displays = safe(() => screen.getAllDisplays().map((x) => {
      const main = x.id === screen.getPrimaryDisplay().id ? ' (ana)' : '';
      return `  ${x.bounds.width}×${x.bounds.height} @${x.scaleFactor}x, konum ${x.bounds.x},${x.bounds.y}, çalışma alanı ${x.workArea.width}×${x.workArea.height}${main}`;
    }).join('\n'));
    const cpu = os.cpus();
    const lines = [
      'MASA HATA RAPORU',
      `Tarih: ${now.toLocaleString('tr-TR')}`,
      '',
      'NE OLDU',
      note || '(açıklama yazılmadı)',
      '',
      'SÜRÜM',
      `Masa ${app.getVersion()} · Electron ${process.versions.electron} · Chrome ${process.versions.chrome} · Node ${process.versions.node}`,
      `Kurulu: ${app.isPackaged ? 'evet' : 'hayır (geliştirme)'} · ${process.execPath}`,
      '',
      'BİLGİSAYAR',
      `Windows ${safe(() => os.version())} (${os.release()}, ${os.arch()}) · dil ${app.getLocale()}`,
      `İşlemci: ${cpu[0]?.model || '?'} × ${cpu.length}`,
      `Bellek: ${(os.totalmem() / 2 ** 30).toFixed(1)} GB, boş ${(os.freemem() / 2 ** 30).toFixed(1)} GB`,
      `Ekranlar:\n${displays}`,
      `Masa'nın belleği: ${safe(memory)}`,
      '',
      'MASA DURUMU',
      `Kurulum bitti: ${d.onboarded ? 'evet' : 'hayır'} · yardımcı çalışıyor: ${safe(() => (ctx.sampler.running() ? (ctx.sampler.native() ? 'evet (exe)' : 'evet (PowerShell)') : 'hayır'))}`,
      `İnternet: ${safe(() => JSON.stringify(ctx.feeds.state.net))}`,
      `Hava: ${safe(() => (ctx.feeds.state.weather ? 'geliyor' : 'yok'))} · müzik: ${safe(() => (ctx.media.current()?.title ? 'çalıyor' : 'yok'))}`,
      `Claude: ${safe(() => ctx.claude.problem()?.code || 'sorun yok')}`,
      `Pencereler: ${Object.entries(ctx.win).filter(([, w]) => w && !w.isDestroyed()).map(([k, w]) => `${k}${w.isVisible() ? '' : ' (gizli)'}`).join(', ')}`,
      `Kısayol: ${d.shortcuts?.length || 0} · tarih: ${d.dates?.length || 0} · ders: ${d.schedule?.length || 0}`,
      '',
      'AYARLAR',
      JSON.stringify(settingsView(), null, 1),
      '',
      `GÜNLÜK (son ${LOG_LINES} satır)`,
      logTail(),
    ];
    return scrub(lines.join('\n'));
  }

  async function build({ note = '', shot = true } = {}) {
    const now = new Date();
    const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
    const name = `Masa-hata-raporu-${stamp}`;
    const work = path.join(app.getPath('temp'), `${name}-${process.pid}`);
    try {
      fs.rmSync(work, { recursive: true, force: true });
      fs.mkdirSync(work, { recursive: true });
      fs.writeFileSync(path.join(work, 'rapor.txt'), `\uFEFF${text(String(note).slice(0, MAX_TEXT).trim(), now)}`);
      const panels = ctx.win.panels;
      if (shot && panels && !panels.isDestroyed()) {
        try { fs.writeFileSync(path.join(work, 'kartlar.png'), (await panels.webContents.capturePage()).toPNG()); } catch (e) { ctx.log(`rapor görüntüsü alınamadı: ${e.message}`); }
      }
      const dest = path.join(outDir(), `${name}.zip`);
      let out = dest;
      if (!(await zip(work, dest))) {
        // Sıkıştırılamazsa klasör olarak bırakılır.
        out = path.join(outDir(), name);
        fs.cpSync(work, out, { recursive: true });
      }
      ctx.log(`hata raporu hazırlandı: ${path.basename(out)}`);
      if (!ctx.dev || process.env.MASA_REPORT_SHOW === '1') shell.showItemInFolder(out);
      return { ok: true, name: path.basename(out) };
    } catch (e) {
      ctx.log(`hata raporu hazırlanamadı: ${e.message}`);
      return { ok: false, error: 'Rapor hazırlanamadı. Günlük dosyasını elle gönderebilirsin.' };
    } finally {
      fs.rmSync(work, { recursive: true, force: true });
    }
  }

  return { build, text };
}

module.exports = { createReport, scrubber };
