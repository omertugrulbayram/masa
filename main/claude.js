// Claude Code limiti, iki kaynaktan (hangisi daha yeniyse o gösterilir):
// 1) Durum çubuğu: bağlanınca ~/.claude/settings.json'a küçük bir betik yazılır, Claude Code her çizimde limiti dosyaya bırakır.
// 2) Düzenli sorgu: 5 dk'da bir Claude Code'un /usage'ının kullandığı adres. Claude Code'un oturum anahtarı
//    (~/.claude/.credentials.json) yalnızca okunur; Masa onu yenilemez, saklamaz, başka yere göndermez.
const { net } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const store = require('../store');

const claudeDir = () => path.join(os.homedir(), '.claude');
const claudeSettings = () => path.join(claudeDir(), 'settings.json');
const USAGE_URL = 'https://api.anthropic.com/api/oauth/usage';

function createClaude(ctx) {
  let limits = null;
  let backoffUntil = 0;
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
      return JSON.parse(fs.readFileSync(claudeSettings(), 'utf8').replace(/^\ufeff/, ''));
    } catch (e) {
      if (e.code === 'ENOENT') return {};
      throw new Error('Claude Code ayar dosyası okunamadı. Dosyaya dokunmadım.');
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

  function link(on) {
    const cfg = readSettings();
    const current = cfg.statusLine?.command || '';
    if (on) {
      if (cfg.statusLine && !current.includes('claude-durum.ps1')) {
        throw new Error('Claude Code\'da zaten özel bir durum çubuğun var. Üzerine yazmadım.');
      }
      writeStatusScript();
      cfg.statusLine = { type: 'command', command: statusCommand() };
      saveSettings(cfg);
    } else if (current.includes('claude-durum.ps1')) {
      delete cfg.statusLine;
      saveSettings(cfg);
    }
    ctx.data.settings.claudeLinked = !!on;
    if (on) { backoffUntil = 0; fetchUsage(); }
  }

  function readLimits() {
    try {
      accept(JSON.parse(fs.readFileSync(limitFile(), 'utf8').replace(/^\ufeff/, '')));
    } catch (e) {
      if (e.code !== 'ENOENT') ctx.log(`Claude limiti okunamadı: ${e.message}`);
    }
  }

  function accessToken() {
    try {
      const o = JSON.parse(fs.readFileSync(path.join(claudeDir(), '.credentials.json'), 'utf8').replace(/^\ufeff/, ''))?.claudeAiOauth;
      // Süresi geçmiş anahtarı Claude Code bir sonraki açılışta kendisi yeniler; o zamana kadar durum çubuğu verisi kalır.
      if (!o?.accessToken || (o.expiresAt && o.expiresAt < Date.now())) return null;
      return o.accessToken;
    } catch {
      return null;
    }
  }

  async function fetchUsage() {
    if (!ctx.data.settings.claudeLinked || Date.now() < backoffUntil) return;
    const token = accessToken();
    if (!token) { ctx.logOnce('Claude limiti: geçerli Claude Code oturumu yok, yalnız durum çubuğu verisi kullanılıyor'); return; }
    try {
      const res = await net.fetch(USAGE_URL, {
        cache: 'no-store',
        signal: AbortSignal.timeout(15000),
        headers: { Authorization: `Bearer ${token}`, 'anthropic-beta': 'oauth-2025-04-20', 'Content-Type': 'application/json' },
      });
      if (res.status === 429) { backoffUntil = Date.now() + 30 * 60000; throw new Error('HTTP 429'); }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      accept(store.parseClaudeUsage(await res.json()));
    } catch (e) {
      ctx.logOnce(`Claude limiti sorgulanamadı: ${e.message}`);
    }
  }

  return { link, readLimits, fetchUsage, limits: () => limits };
}

module.exports = { createClaude };
