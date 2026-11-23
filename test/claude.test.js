// main/claude.js: yanlış alarm vermeden limit sorgusu (sahte electron.net, geçici Claude klasörü).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Module = require('module');

const fake = { handler: null };
const origLoad = Module._load;
Module._load = function load(req, ...rest) {
  if (req === 'electron') return { net: { fetch: (...a) => fake.handler(...a) } };
  return origLoad.call(this, req, ...rest);
};
const { createClaude } = require('../main/claude');

const USAGE = { five_hour: { utilization: 12, resets_at: '2026-11-23T15:00:00Z' }, seven_day: { utilization: 30, resets_at: '2026-11-28T10:00:00Z' } };
const ok = () => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => USAGE, text: async () => '' });
const status = (n) => ({ ok: false, status: n, headers: { get: () => null }, json: async () => ({}), text: async () => 'revoked' });
const netErr = (msg) => () => { throw new Error(msg); };

function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'masa-claude-'));
  const claudeDir = path.join(dir, 'claude');
  fs.mkdirSync(claudeDir);
  process.env.CLAUDE_CONFIG_DIR = claudeDir;
  const writeCreds = (token, expiresAt = Date.now() + 3600000) => fs.writeFileSync(path.join(claudeDir, '.credentials.json'),
    JSON.stringify({ claudeAiOauth: { accessToken: token, expiresAt } }));
  const logs = [];
  const ctx = {
    data: { settings: { claudeLinked: true } },
    userFile: (n) => path.join(dir, n),
    log: (t) => logs.push(t), logOnce: (t) => logs.push(t), pushState: () => {},
  };
  const c = createClaude(ctx);
  return { c, dir, writeCreds, logs };
}

test('uyku kesintisi (ERR_NETWORK_IO_SUSPENDED) kartta hata göstermez', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.now() });
  const { c, writeCreds } = setup();
  writeCreds('a');
  fake.handler = netErr('net::ERR_NETWORK_IO_SUSPENDED');
  await c.refresh();
  assert.equal(c.problem(), null);
  fake.handler = ok;
  t.mock.timers.tick(30000); // 30 sn sonra kendiliğinden yeniden
  await new Promise(setImmediate);
  await new Promise(setImmediate);
  assert.equal(c.limits()?.limits.five_hour.used_percentage, 12);
});

test('gerçek kopukluk ancak art arda 3 kez olursa görünür, sonra kendiliğinden düzelir', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.now() });
  const { c, writeCreds } = setup();
  writeCreds('a');
  fake.handler = netErr('net::ERR_INTERNET_DISCONNECTED');
  c.wake(); await new Promise(setImmediate);
  assert.equal(c.problem(), null);
  t.mock.timers.tick(30000); await new Promise(setImmediate);
  assert.equal(c.problem(), null);
  t.mock.timers.tick(60000); await new Promise(setImmediate);
  assert.equal(c.problem()?.code, 'offline');
  fake.handler = ok;
  t.mock.timers.tick(120000); await new Promise(setImmediate); await new Promise(setImmediate);
  assert.equal(c.problem(), null);
  assert.ok(c.limits());
});

test('anahtar sorgu sırasında yenilendiyse (401 revoked) yeni anahtarla bir kez daha denenir', async () => {
  const { c, writeCreds } = setup();
  writeCreds('eski');
  const seen = [];
  fake.handler = async (url, opts) => {
    const tok = opts.headers.Authorization;
    seen.push(tok);
    if (tok === 'Bearer eski') { writeCreds('yeni'); return status(401); }
    return ok();
  };
  await c.refresh();
  assert.deepEqual(seen, ['Bearer eski', 'Bearer yeni']);
  assert.equal(c.problem(), null);
  assert.ok(c.limits());
});

test('durum çubuğundan yeni ölçüm gelince eski uyarı kalkar; o sırada sorgu hatası gösterilmez', async () => {
  const { c, dir, writeCreds } = setup();
  writeCreds('a', Date.now() - 1000); // süresi geçmiş
  await c.refresh();
  assert.equal(c.problem()?.code, 'expired');
  assert.equal(c.problem()?.soft, true);
  const at = Math.floor(Date.now() / 1000);
  fs.writeFileSync(path.join(dir, 'claude-limit.json'), JSON.stringify({ limits: { five_hour: { used_percentage: 40, resets_at: at + 3600 } }, at }));
  c.readLimits();
  assert.equal(c.problem(), null);
  assert.equal(c.limits().limits.five_hour.used_percentage, 40);
  // Durum çubuğu tazeyken düzenli sorgu yine "süresi geçmiş" bulsa da kartta uyarı çıkmaz.
  await c.wake();
  assert.equal(c.problem(), null);
});

test('anahtar dosyası değişince (Claude Code yeniledi) beklemeden yeniden sorulur', async () => {
  const { c, writeCreds } = setup();
  writeCreds('a', Date.now() - 1000);
  fake.handler = ok;
  c.readLimits(); // ilk görülen değişme zamanı
  await c.refresh();
  assert.equal(c.problem()?.code, 'expired');
  await new Promise((r) => setTimeout(r, 20));
  writeCreds('b');
  const f = path.join(process.env.CLAUDE_CONFIG_DIR, '.credentials.json');
  const t2 = new Date(Date.now() + 5000);
  fs.utimesSync(f, t2, t2);
  c.readLimits();
  await new Promise(setImmediate); await new Promise(setImmediate);
  assert.equal(c.problem(), null);
  assert.ok(c.limits());
});
