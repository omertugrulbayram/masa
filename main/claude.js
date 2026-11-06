// Claude Code limiti: Claude Code'un resmî durum çubuğu verisi (rate_limits). Masa giriş bilgilerine hiç dokunmaz;
// bağlanınca ~/.claude/settings.json'a küçük bir durum çubuğu betiği yazar, betik limiti bir dosyaya bırakır.
const fs = require('fs');
const os = require('os');
const path = require('path');

const claudeDir = () => path.join(os.homedir(), '.claude');
const claudeSettings = () => path.join(claudeDir(), 'settings.json');

function createClaude(ctx) {
  let limits = null;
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
  }

  function readLimits() {
    try {
      const j = JSON.parse(fs.readFileSync(limitFile(), 'utf8').replace(/^\ufeff/, ''));
      if (JSON.stringify(j) !== JSON.stringify(limits)) { limits = j; ctx.pushState(); }
    } catch (e) {
      if (e.code !== 'ENOENT') ctx.log(`Claude limiti okunamadı: ${e.message}`);
    }
  }

  return { link, readLimits, limits: () => limits };
}

module.exports = { createClaude };
