// Claude Code limiti, iki kaynaktan (hangisi daha yeniyse o gösterilir):
// 1) Durum çubuğu: bağlanınca ~/.claude/settings.json'a küçük bir betik yazılır, Claude Code her çizimde limiti dosyaya
//    bırakır. Zaten özel bir durum çubuğu varsa ona dokunulmaz; o zaman yalnız 2. yol kullanılır.
// 2) Düzenli sorgu: 5 dk'da bir Claude Code'un /usage'ının kullandığı adres. Claude Code'un oturum anahtarı
//    (~/.claude/.credentials.json, CLAUDE_CONFIG_DIR varsa orası) yalnızca okunur; Masa onu yenilemez, saklamaz, başka
//    yere göndermez. Anahtar dosyası değişince (Claude Code oturumu yeniledi) beklemeden yeniden sorulur.
// Sorgu başarısız olursa sebep sınıflandırılır (store.claudeProblem): kartta ve ayarlarda ne yapılacağıyla görünür;
// geçici hatalarda bekleme artarak uzar (Retry-After'a uyulur), son iyi ölçüm silinmez.
const { net } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const store = require('../store');

const claudeDir = () => process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
const claudeSettings = () => path.join(claudeDir(), 'settings.json');
const credsFile = () => path.join(claudeDir(), '.credentials.json');
const USAGE_URL = 'https://api.anthropic.com/api/oauth/usage';
const POLL_MS = 5 * 60000;

function createClaude(ctx) {
  let limits = null;
  let problem = null; // { code, text, fix, at }
  let backoffUntil = 0;
  let fails = 0;
  let credsSeen = 0; // anahtar dosyasının son görülen değişme zamanı
  let inflight = null;
  let lastTry = 0;
  const limitFile = () => ctx.userFile('claude-limit.json');
  const statusScript = () => ctx.userFile('claude-durum.ps1');

  function writeStatusScript() {
    const target = limitFile().replace(/'/g, "''");
    const body = `$raw = [Console]::In.ReadToEnd()
try {
  $data = $raw | ConvertFrom-Json
  $limits = $data.rate_limits
  if ($limits) {
    $tmp = '${target}.tmp'
    $json = @{ limits = $limits; at = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds() } | ConvertTo-Json -Depth 5 -Compress
    [IO.File]::WriteAllText($tmp, $json)
    Move-Item -LiteralPath $tmp -Destination '${target}' -Force
    $parts = @()
    if ($limits.five_hour) { $parts += '5s %' + [math]::Round($limits.five_hour.used_percentage) }
    if ($limits.seven_day) { $parts += '7g %' + [math]::Round($limits.seven_day.used_percentage) }
    Write-Output ($parts -join ' | ')
  }
} catch { }
`;
    fs.writeFileSync(statusScript(), `\ufeff${body}`);
  }

  const statusCommand = () => `powershell -NoProfile -ExecutionPolicy Bypass -File "${statusScript().replace(/\\/g, '/')}"`;

  function readSettings() {
    try {
      return JSON.parse(fs.readFileSync(claudeSettings(), 'utf8').replace(/^\uFEFF/, ''));
    } catch (e) {
      if (e.code === 'ENOENT') return {};
      throw new Error('Claude Code ayar dosyası (settings.json) okunamadı, bozuk olabilir. Dosyaya dokunmadım.');
    }
  }

  function saveSettings(obj) {
    fs.mkdirSync(claudeDir(), { recursive: true });
    const file = claudeSettings();
    if (fs.existsSync(file)) fs.copyFileSync(file, `${file}.masa-yedek`);
    fs.writeFileSync(file, `${JSON.stringify(obj, null, 2)}\n`);
  }

  // Daha yeni bir ölçümü alır; eskisi (ya da aynısı) gelirse yok sayar.
  function accept(j) {
    if (!j?.limits || !Number.isFinite(j.at) || (limits && j.at <= limits.at)) return;
    limits = j;
    ctx.pushState();
  }

  function setProblem(p) {
    const next = p ? { ...p, at: Date.now() } : null;
    if (JSON.stringify(next && { ...next, at: 0 }) === JSON.stringify(problem && { ...problem, at: 0 })) return;
    problem = next;
    if (p) ctx.log(`Claude limiti: ${p.code} (${p.detail || p.text})`);
    ctx.pushState();
  }

  // Açınca: durum çubuğu bağlanmaya çalışılır; başka bir durum çubuğu varsa dokunulmaz, yalnız sorgu çalışır.
  // Dönen not ayarlarda gösterilir.
  function link(on) {
    let note = '';
    if (on) {
      let cfg = null;
      try { cfg = readSettings(); } catch (e) { note = e.message; }
      const current = cfg?.statusLine?.command || '';
      if (cfg && cfg.statusLine && !current.includes('claude-durum.ps1')) {
        note = 'Claude Code\'da zaten özel bir durum çubuğun var, ona dokunmadım. Limit 5 dakikada bir sorularak gelir.';
      } else if (cfg) {
        writeStatusScript();
        cfg.statusLine = { type: 'command', command: statusCommand() };
        saveSettings(cfg);
      }
    } else {
      const cfg = readSettings();
      if ((cfg.statusLine?.command || '').includes('claude-durum.ps1')) { delete cfg.statusLine; saveSettings(cfg); }
      setProblem(null);
    }
    ctx.data.settings.claudeLinked = !!on;
    ctx.data.settings.claudeNote = note;
    if (on) { backoffUntil = 0; fails = 0; fetchUsage(true); }
  }

  function readLimits() {
    try {
      accept(JSON.parse(fs.readFileSync(limitFile(), 'utf8').replace(/^\uFEFF/, '')));
    } catch (e) {
      if (e.code !== 'ENOENT') ctx.log(`Claude limiti okunamadı: ${e.message}`);
    }
    // Claude Code oturumu yeniledi (anahtar dosyası değişti): süresi dolmuş/geçersiz hatası varsa hemen yeniden sor.
    try {
      const m = fs.statSync(credsFile()).mtimeMs;
      if (credsSeen && m !== credsSeen && problem && ['expired', 'auth', 'scope', 'nocreds'].includes(problem.code)) { backoffUntil = 0; fails = 0; fetchUsage(true); }
      credsSeen = m;
    } catch { /* dosya yok */ }
  }

  // Anahtar: yoksa ya da süresi geçmişse sebebiyle birlikte.
  function credentials() {
    let raw;
    try { raw = fs.readFileSync(credsFile(), 'utf8'); } catch (e) {
      return { problem: e.code === 'ENOENT' ? 'nocreds' : 'credsread', detail: e.code || e.message };
    }
    let o;
    try { o = JSON.parse(raw.replace(/^\uFEFF/, '')); } catch { return { problem: 'credsread', detail: 'JSON değil' }; }
    const a = o?.claudeAiOauth;
    if (!a?.accessToken) return { problem: 'apikey' };
    if (a.expiresAt && a.expiresAt < Date.now()) return { problem: 'expired' };
    return { token: a.accessToken };
  }

  // force: bekleme süresini yok say (kullanıcı istedi, ya da oturum yenilendi). Aynı anda tek sorgu.
  async function fetchUsage(force = false) {
    if (!ctx.data.settings.claudeLinked) return;
    if (inflight) return inflight;
    if (!force && Date.now() < backoffUntil) return;
    if (force && Date.now() - lastTry < 15000) return; // art arda tıklama
    lastTry = Date.now();
    inflight = (async () => {
      const c = credentials();
      if (!c.token) { setProblem(store.claudeProblem({ code: c.problem, detail: c.detail })); return; }
      let res;
      try {
        res = await net.fetch(USAGE_URL, {
          cache: 'no-store',
          signal: AbortSignal.timeout(15000),
          headers: { Authorization: `Bearer ${c.token}`, 'anthropic-beta': 'oauth-2025-04-20', 'Content-Type': 'application/json' },
        });
      } catch (e) {
        return fail(store.claudeProblem({ code: e.name === 'TimeoutError' ? 'timeout' : 'offline', detail: e.message }));
      }
      if (!res.ok) {
        let body = '';
        try { body = (await res.text()).slice(0, 300); } catch { /* yok */ }
        return fail(store.claudeProblem({ status: res.status, retryAfter: res.headers.get('retry-after'), detail: body }));
      }
      let parsed = null;
      try { parsed = store.parseClaudeUsage(await res.json()); } catch { /* aşağıda */ }
      if (!parsed) return fail(store.claudeProblem({ code: 'format' }));
      fails = 0;
      backoffUntil = 0;
      setProblem(null);
      accept(parsed);
    })().finally(() => { inflight = null; });
    return inflight;
  }

  // Geçici hatalarda bekleme 5, 10, 20… dk (en çok 60), Retry-After daha uzunsa o. Kalıcı hatalarda (giriş yok,
  // süre dolmuş) düzenli sorgu sürer ama anahtar dosyası değişince hemen denenir.
  function fail(p) {
    fails++;
    const wait = Math.max(p.retryMs || 0, Math.min(60 * 60000, POLL_MS * 2 ** Math.min(fails - 1, 4)));
    backoffUntil = Date.now() + wait;
    setProblem(p);
  }

  return {
    link, readLimits, fetchUsage: () => fetchUsage(false), refresh: () => fetchUsage(true),
    limits: () => limits, problem: () => problem,
  };
}

module.exports = { createClaude };
