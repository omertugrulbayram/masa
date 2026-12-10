// Çentik (Nectar) köprüsü: Nectar'ın Tauri komutları Masa'nın verisine doğru çevriliyor mu (main/notch.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

const load = Module._load;
Module._load = function (req, ...rest) {
  if (req === 'electron') return { BrowserWindow: class {}, screen: {}, shell: { openExternal() {} }, powerMonitor: { isOnBatteryPower: () => false } };
  return load.call(this, req, ...rest);
};
const { createNotch } = require('../main/notch');
Module._load = load;

function setup(media = null) {
  const calls = [];
  const ctx = {
    data: { settings: { lang: 'tr', city: { name: 'Sakarya', lat: 40.77, lon: 30.39 } } },
    flags: {}, persisted: 0,
    persist() { this.persisted++; }, log() {}, logOnce() {},
    media: { current: () => media, command: (w) => calls.push(['media', w]) },
    mixer: { set: (w) => calls.push(['mixer', w]) },
    sampler: { live: { cpuTotal: 17.4 }, command: () => {} },
    windows: { openControl: (c) => calls.push(['open', c]) },
    win: {}, file: (...p) => p.join('/'),
  };
  return { ctx, calls, n: createNotch(ctx) };
}

test('ayarlar: Masa\'nın şehri, dili ve 24 saat; kaydedilen değer veri.json\'a gider', () => {
  const { ctx, n } = setup();
  const s = n.invoke('load_settings');
  assert.equal(s['nectar-weather-city'], 'Sakarya');
  assert.equal(s['nectar-weather-lat'], '40.77');
  assert.equal(s['nectar-language'], 'tr');
  assert.equal(s['nectar-time-format-24h'], 'true');
  assert.equal(s['nectar-notch-mode'], 'smart');
  n.invoke('save_setting', { key: 'nectar-notch-mode', value: 'fixed' });
  assert.equal(ctx.data.nectar['nectar-notch-mode'], 'fixed');
  assert.equal(n.invoke('get_notch_mode_for_window'), 'fixed');
  assert.equal(ctx.persisted, 1);
  n.invoke('save_setting', { key: 'nectar-notch-mode', value: null });
  assert.equal(n.invoke('get_notch_mode_for_window'), 'smart');
});

test('müzik: Masa medya satırı → Nectar MediaInfo; komutlar Masa\'nın müzik komutlarına', () => {
  const { n, calls } = setup({ app: 'Spotify', title: 'Şarkı', artist: 'Sanatçı', status: 'Playing', pos: 12.5, dur: 200, at: 5 });
  const m = n.invoke('get_media_info');
  assert.deepEqual([m.title, m.artist, m.is_playing, m.has_media, m.position_ms, m.duration_ms, m.source_id], ['Şarkı', 'Sanatçı', true, true, 12500, 200000, 'Spotify']);
  n.invoke('media_play_pause'); n.invoke('media_next'); n.invoke('media_previous');
  n.invoke('set_volume', { volume: 0.3 });
  assert.deepEqual(calls, [['media', 'toggle'], ['media', 'next'], ['media', 'prev'], ['mixer', { kind: 'master', v: 0.3 }]]);
});

test('müzik yokken has_media false', () => {
  const { n } = setup(null);
  assert.equal(n.invoke('get_media_info').has_media, false);
});

test('bilinmeyen ve Masa\'da olmayan komutlar hata vermez', () => {
  const { n } = setup();
  assert.equal(n.invoke('wifi_connect', { ssid: 'x' }), null);
  assert.deepEqual(n.invoke('bluetooth_devices'), []);
  assert.equal(n.invoke('__proto__'), null);
  assert.equal(n.invoke('save_setting', { key: 'x'.repeat(200), value: 1 }), null);
});

test('sistem: işlemci Masa\'nın ölçümünden', () => {
  const { n } = setup();
  assert.equal(n.invoke('get_system_metrics').cpu, 17);
});

test('ayar anahtarı prototipi kirletemez', () => {
  const { ctx, n } = setup();
  n.invoke('save_setting', { key: '__proto__', value: { polluted: true } });
  n.invoke('save_setting', { key: 'a b', value: 1 });
  assert.equal(({}).polluted, undefined);
  assert.deepEqual(Object.keys(ctx.data.nectar || {}), []);
});

test('Claude Code: Masa durumu → Nectar ajan durumu', () => {
  const { agentActivity } = require('../main/notch');
  assert.deepEqual(agentActivity([{ state: 'onay', project: 'masa', text: 'Bash için onayını bekliyor' }, { state: 'calisiyor', project: 'x' }]),
    { state: 'needs_input', name: 'Claude Code', project: 'masa', detail: 'Bash için onayını bekliyor' });
  assert.equal(agentActivity([{ state: 'calisiyor', project: 'p', text: 'Düşünüyor' }]).state, 'working');
  assert.equal(agentActivity([{ state: 'bitti', project: 'p' }]).state, 'done');
  assert.equal(agentActivity([{ state: 'durdu', project: 'p' }]), null);
  assert.equal(agentActivity(null), null);
});
