// İnternetten gelen verilerin son hâli (userData\onbellek\<ad>.json): Masa yeniden açılınca ya da kaynak site cevap
// vermeyince kart boş kalmasın, eldeki veriyle dursun. Yalnız başarılı alınan veri yazılır; çok eskiyse okunmaz.
const fs = require('fs');
const path = require('path');

function createCache(ctx, name, maxAgeMs) {
  const file = () => ctx.userFile(path.join('onbellek', `${name}.json`));
  return {
    // Veri ya da null (dosya yok, bozuk ya da maxAgeMs'den eski).
    load() {
      try {
        const c = JSON.parse(fs.readFileSync(file(), 'utf8'));
        if (!c || typeof c.at !== 'number' || Date.now() - c.at > maxAgeMs || c.data == null) return null;
        return c.data;
      } catch { return null; }
    },
    save(data) {
      try {
        fs.mkdirSync(path.dirname(file()), { recursive: true });
        fs.writeFileSync(file(), JSON.stringify({ at: Date.now(), data }));
      } catch { /* önbellek yazılamadı: bir sonraki başarılı alışta yine denenir */ }
    },
  };
}

module.exports = { createCache };
