// Arka plan ölçüm yardımcısı (helper/sampler.ps1): öndeki uygulama (ekran süresi), işlemci, sıcaklık,
// "biri ekranı açık tutuyor mu" bilgisi. Ayrıca Masa'nın duvar kağıdını uygular, kapanışta eskisini geri koyar.
const { powerMonitor } = require('electron');
const { spawn, execFile } = require('child_process');
const fs = require('fs');
const readline = require('readline');
const store = require('../store');

const IDLE_LIMIT = 300;

function createSampler(ctx) {
  let helper = null;
  let fails = 0;
  let lastCount = Date.now();
  let busy = { exec: 0, quns: 0 };
  const live = { top: [], cpuTotal: 0, temp: null, gpuTemp: null, status: 'starting' };
  const heat = store.heatWatcher();

  function writeRestore() {
    try { fs.writeFileSync(ctx.userFile('geri.txt'), ctx.data.originalWallpaper || ''); } catch (e) { ctx.log(`geri yazılamadı: ${e.message}`); }
  }

  function applyWallpaper(file) {
    fs.writeFileSync(ctx.userFile('hedef.txt'), file);
  }

  function checkHeat() {
    const readings = [live.temp?.value, live.gpuTemp].filter((v) => v != null);
    const max = readings.length ? Math.max(...readings) : null;
    if (heat(max, ctx.data.settings.tempLimit, Date.now())) {
      ctx.notify('Bilgisayar çok ısındı', `Sıcaklık ${Math.round(max)}°C. Ağır uygulamaları kapatıp soğumasını bekle.`);
    }
  }

  function onSample(s) {
    const { data } = ctx;
    if ('wallpaper' in s) {
      // Masa'nın kendi resmi değilse kullanıcının duvar kağıdıdır, kapanışta geri konur.
      if (!/masa-duvar/i.test(s.wallpaper)) {
        data.originalWallpaper = s.wallpaper;
        writeRestore();
        ctx.persist();
      }
      return;
    }
    const now = Date.now();
    const secs = Math.min((now - lastCount) / 1000, 10);
    lastCount = now;
    live.status = 'ok';
    fails = 0;
    if (s.busy) busy = s.busy;
    if (s.fg && s.fg.exe !== 'Masa' && !ctx.flags.locked && powerMonitor.getSystemIdleTime() < IDLE_LIMIT) {
      store.addUsage(data, s.fg.name, secs);
    }
    if (s.top) { live.top = s.top; live.cpuTotal = s.cpuTotal; }
    if ('temp' in s) { live.temp = s.temp; checkHeat(); }
    ctx.pushState();
  }

  function stop() {
    const old = helper;
    helper = null;
    if (old) try { old.kill(); } catch {}
  }

  function start() {
    stop();
    if (process.platform !== 'win32') {
      helper = require('../mock')(onSample);
      return;
    }
    const hwnd = ctx.win.panels.getNativeWindowHandle().readBigUInt64LE(0).toString();
    // Geliştirme kopyasında hedef/geri dosyası verilmez: yardımcı duvar kağıdına hiç dokunmaz.
    const child = spawn('powershell.exe', [
      '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', ctx.file('helper', 'sampler.ps1'),
      '-ParentPid', String(process.pid), '-Target', ctx.dev ? '' : ctx.userFile('hedef.txt'), '-Restore', ctx.dev ? '' : ctx.userFile('geri.txt'),
      '-Hwnd', hwnd,
    ], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    helper = child;
    readline.createInterface({ input: child.stdout }).on('line', (line) => {
      try { onSample(JSON.parse(line)); } catch { ctx.log(`okunamayan satır: ${line.slice(0, 200)}`); }
    });
    child.stderr.on('data', (d) => ctx.log(String(d).trim()));
    child.on('error', (e) => ctx.log(`başlatılamadı: ${e.message}`));
    child.on('exit', (code) => {
      if (helper !== child || ctx.flags.quitting) return;
      ctx.log(`yardımcı kapandı: ${code}`);
      fails++;
      if (fails >= 3) {
        live.status = 'failed';
        ctx.pushState();
        ctx.notify('Masa ölçüm yapamıyor', 'Arka plan yardımcısı başlamadı. Antivirüs engellemiş olabilir.');
      }
      setTimeout(() => { if (helper === child) start(); }, Math.min(5000 * fails, 60000));
    });
  }

  function pollGpu() {
    if (process.platform !== 'win32') return;
    const timer = setInterval(() => {
      execFile('nvidia-smi', ['--query-gpu=temperature.gpu', '--format=csv,noheader,nounits'], { windowsHide: true, timeout: 3000 }, (err, out) => {
        if (err) {
          if (err.code === 'ENOENT') clearInterval(timer);
          return;
        }
        const v = Number.parseInt(out, 10);
        if (Number.isFinite(v)) { live.gpuTemp = v; checkHeat(); }
      });
    }, 10000);
  }

  return {
    live,
    get busy() { return busy; },
    start,
    stop,
    pollGpu,
    writeRestore,
    applyWallpaper,
    resetCount: () => { lastCount = Date.now(); },
  };
}

module.exports = { createSampler };
