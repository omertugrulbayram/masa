# Masa

Windows masaüstüne cam kartlar çizen ve duvar kağıdını kendisi üreten Electron uygulaması: saat ve pixel oda,
çalan müzik + senkron şarkı sözleri, sayaçlı tarihler, ekran süresi, hava durumu, sistem, ders programı ve not
hesabı, 4 büyüklerin maçları, oyun fırsatları, odak zamanlayıcısı, kilit saati.

## Geliştirme

```sh
npm install
npm start          # kaynaktan çalıştırır (geliştirme modu, aşağıya bak)
npm test           # store.js birim testleri
npm run test:e2e   # Masa'yı açıp kartları ve çökme toparlanmasını dener (birkaç saniye pencere görünür)
npm run lint
npm run pack       # dist/Masa-win32-x64/ altında paketlenmiş uygulama
```

**Geliştirme modu.** `npm start` ile açılan kopya `%APPDATA%\Masa-dev\` veri klasörünü kullanır (ilk açılışta kurulu
Masa'nın `veri.json`'unu kopyalar). Duvar kağıdına, kilit ekranına, kilit saatine ve Windows başlangıcına dokunmaz;
ayar penceresi kısayolu `Ctrl+Alt+Shift+M`. Kurulu Masa açıkken yanında çalışabilir.
`MASA_DATA_DIR=<klasör>` verilirse o klasör kullanılır ve aynı kısıtlar geçerlidir (testler bunu kullanır).

## Yapı

```
main.js            giriş: yaşam döngüsü, modüllerin kurulumu, zamanlayıcılar
main/              ana süreç, özellik başına bir modül
  context.js       ortak bağlam (ctx): veri, pencereler, günlük, bildirim, kayıt
  state.js         pencerelere giden durum nesnesi
  windows.js       duvar kağıdı / kartlar / ayar penceresi, tepsi
  guard.js         çökme koruması, günlük döndürme
  ipc.js           pencerelerden gelen istekler (tek yer)
  settings.js      ayar doğrulama
  sampler.js       helper/sampler.ps1: ekran süresi, işlemci, sıcaklık, duvar kağıdı uygulama
  media.js         helper/media.ps1: çalan müzik, kapak, ses seviyesi
  lyrics.js        LRCLIB şarkı sözleri
  matches.js       ESPN maçları      deals.js    Epic/Steam fırsatları
  feeds.js         hava, kur, sistem, internet
  shortcuts.js     kısayollar        claude.js   Claude Code limiti
  focus.js         odak + mola       reminders.js tarih hatırlatmaları, yatma vakti
  school.js        ders programı, notlar     lockclock.js kilit saati, kilit ekranı resmi
store.js           saf veri mantığı (Electron'a bağlı değil, test/store.test.js)
preload.js         sayfalara açılan window.masa köprüsü
ui/                sayfalar: scene (kartlar), index (ayarlar), wall (duvar kağıdı), clock (kilit saati)
helper/            PowerShell yardımcıları (UTF-8 BOM'lu, olduğu gibi saklanır)
```

Modüller birbirini `require` etmez; `ctx.media`, `ctx.matches` gibi `ctx` üzerinden ulaşır. Yeni özellik:
`main/<ad>.js` içinde `create<Ad>(ctx)`, `main.js`'de `ctx.<ad> = …`, gerekiyorsa `ipc.js`'e kanal ve
`preload.js`'e köprü. Saf hesaplar `store.js`'e, testleri `test/store.test.js`'e.

## Güvenlik kuralları

- Tüm pencereler `contextIsolation` + `sandbox`, sayfalarda sıkı CSP; sayfa başka adrese gidemez, pencere açamaz.
- Sayfa hiçbir zaman dosya yolu ya da URL göndermez, yalnızca id; yol/adres ana süreçteki veriden okunur.
- Dış adresler izin listesiyle açılır (ör. yalnızca `store.epicgames.com` / `store.steampowered.com`).

## Veri

`%APPDATA%\Masa\`: `veri.json` (atomik yazılır; bozuksa `veri.json.bozuk` olarak saklanıp varsayılanla açılır),
`yardimci.log` (1 MB'ta `yardimci.log.1`'e döner), `sozler.json`, `logolar\`, duvar kağıdı ve kilit resimleri.
