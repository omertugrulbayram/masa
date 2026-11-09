# Katkı

Masa'ya katkı için kod bilmen şart değil.

- **Hata mı buldun?** Tepsideki Masa simgesi → Yardım → **Hata bildir**. Sürüm bilgin form açılınca hazır gelir.
- **Okulunun takvimini eklemek mi istiyorsun?** [Okul takvimi formunu](https://github.com/omertugrulbayram/masa/issues/new?template=takvim.yml) doldur. Üniversitenin resmî takvim bağlantısı yeterli.
- **Fikrin mi var?** [Öneri formu](https://github.com/omertugrulbayram/masa/issues/new?template=oneri.yml).

## Kod göndermek

Komutlar ve yapı README'nin [Geliştirme](README.md#geliştirme) bölümünde.

1. `npm install`, sonra `npm start`. Bu kopya kendi veri klasörünü kullanır, kurulu Masa'na dokunmaz.
2. Saf hesaplar `store.js`'e, testleri `test/store.test.js`'e.
3. Göndermeden önce `npm run lint`, `npm test` ve pencereye dokunduysan `npm run test:e2e`.
4. Arayüz metinleri Türkçe. Saat ve tarihten sonra ek getirme: "11:00'e kadar" yerine "son gün 15 Kasım".

Hazır takvim eklemek için `store.js` → `ACADEMIC_PRESETS`.
