const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createCache } = require('../main/cache');

test('önbellek: yazılan veri okunur, eskisi ve bozuğu okunmaz', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'masa-cache-'));
  const ctx = { userFile: (name) => path.join(dir, name) };
  try {
    const c = createCache(ctx, 'deneme', 60000);
    assert.equal(c.load(), null); // dosya yok
    c.save({ list: [1, 2], ad: 'İstanbul' });
    assert.deepEqual(c.load(), { list: [1, 2], ad: 'İstanbul' });
    assert.ok(fs.existsSync(path.join(dir, 'onbellek', 'deneme.json')));

    // maxAge'den eski kayıt okunmaz.
    const file = path.join(dir, 'onbellek', 'deneme.json');
    fs.writeFileSync(file, JSON.stringify({ at: Date.now() - 120000, data: { eski: true } }));
    assert.equal(c.load(), null);

    // Bozuk dosya ya da eksik alan: null, hata atmaz.
    fs.writeFileSync(file, '{bozuk');
    assert.equal(c.load(), null);
    fs.writeFileSync(file, JSON.stringify({ data: { x: 1 } }));
    assert.equal(c.load(), null);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
