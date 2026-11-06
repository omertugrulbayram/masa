# Masa

Windows masaüstüne cam kartlar koyan ve duvar kağıdını kendisi çizen bir masaüstü uygulaması.

- **Pixel oda:** gerçek saate ve havaya göre değişen pencere, müzikle baş sallayan bir kedi
- **Çalan müzik:** kapak, ses seviyesine göre ekolayzır, senkron şarkı sözleri (YouTube Music, Spotify, tarayıcı)
- **Sayaçlı tarihler:** sınav, doğum günü, teslim tarihi; 30/7/3/1 gün kala hatırlatma
- **Ekran süresi:** bugün ve bu hafta hangi uygulamada ne kadar
- **Hava durumu**, sistem (bellek, disk, sıcaklık, internet), döviz ve altın
- **Okul:** ders programı, günün dersleri, akademik takvim (vize/final haftaları), not ve "finalden kaç lazım" hesabı
- **Maçlar:** seçtiğin takımların bugünkü maçları, canlı skor ve dakika
- **Oyun fırsatları:** Epic'te bedava, Steam'de indirimdeki oyunlar
- **Odak zamanlayıcısı** (pomodoro), mola hatırlatıcısı, yapılacaklar, hızlı not, kısayollar
- **Kilit saati:** bilgisayara dokunmayınca sade tam ekran saat; dokununca Windows kilitlenir

## Kurulum

1. [Releases](https://github.com/omertugrulbayram/masa/releases/latest) sayfasından `Masa-Setup-<sürüm>.exe`'yi indir.
2. Çalıştır. Kurulum yönetici izni istemez, `%LOCALAPPDATA%\Programs\Masa`'ya kurar ve Masa'yı açar.
   - Kurulum dosyası imzalı değil, Windows **"Windows bilgisayarınızı korudu"** diyebilir:
     **Ek bilgi → Yine de çalıştır**.
3. İlk açılışta birkaç soru gelir (şehir, öğrenci misin, takımlar, hangi kartlar). Hepsi sonra
   **Ayarlar**'dan değişir.

Ayar penceresi: masaüstündeki ayar düğmesi, tepsi simgesi ya da **Ctrl+Alt+M**.
Yeni sürüm çıkınca Masa kendisi indirir, bir sonraki açılışta kurar (tepsiden hemen de kurulabilir).

**Gereksinim:** Windows 10/11, 64 bit.

## Kaldırma

**Ayarlar → Uygulamalar → Masa → Kaldır.** Masa'dan önceki duvar kağıdın ve kilit ekranın geri gelir,
Windows başlangıç kaydı silinir. Verin (`%APPDATA%\Masa`) silinmez; tamamen temizlemek için o klasörü sil.

## Gizlilik

Masa hesap açtırmaz, hiçbir veriyi bir sunucuya göndermez. Tüm veri bilgisayarında, `%APPDATA%\Masa\` içinde durur.
Kartları doldurmak için şu açık servislerden yalnızca **okuma** isteği yapar (anahtarsız):

| Servis | Ne için | Giden bilgi |
| --- | --- | --- |
| open-meteo.com | hava durumu, şehir arama | şehrin koordinatı / adı |
| ESPN (site.api.espn.com) | maçlar, takım logoları | takım numaraları |
| lrclib.net | şarkı sözleri | çalan şarkının adı ve sanatçısı |
| Epic Games, Steam | oyun fırsatları | — |
| finans.truncgil.com | döviz ve altın | — |
| 1.1.1.1 (ping), google.com/generate_204 | internet var mı | — |
| GitHub | güncelleme denetimi | Masa sürümü |

Ekran süresi, öndeki pencerenin uygulama adından ölçülür; pencere içeriği okunmaz. Kapattığın kartın servisine
istek gitmez (maçlar, oyunlar, müzik, şarkı sözleri).

## Geliştirme

```sh
npm install
npm start          # kaynaktan çalıştırır (geliştirme modu, aşağıya bak)
npm test           # store.js birim testleri
npm run test:e2e   # Masa'yı açıp dener: kartlar, çökme toparlanması, ilk açılış sihirbazı (birkaç saniye pencere görünür)
npm run lint
npm run pack       # dist/win-unpacked/ altında paketlenmiş uygulama
npm run dist       # dist/Masa-Setup-<sürüm>.exe
```

**Sürüm çıkarma:** `npm version 3.x.y` → `git push --follow-tags`. `v*` etiketi gelince GitHub Actions Windows'ta
testleri çalıştırır, kurulum dosyasını üretip Releases'a yükler; kurulu Masa'lar oradan güncellenir.

**Geliştirme modu.** `npm start` ile açılan kopya `%APPDATA%\Masa-dev\` veri klasörünü kullanır (ilk açılışta kurulu
Masa'nın `veri.json`'unu kopyalar). Duvar kağıdına, kilit ekranına, kilit saatine ve Windows başlangıcına dokunmaz,
otomatik güncelleme kapalı; ayar penceresi kısayolu `Ctrl+Alt+Shift+M`. Kurulu Masa açıkken yanında çalışabilir.
`MASA_DATA_DIR=<klasör>` verilirse o klasör kullanılır ve aynı kısıtlar geçerlidir (testler bunu kullanır).

### Yapı

```
main.js            giriş: yaşam döngüsü, modüllerin kurulumu, zamanlayıcılar
main/              ana süreç, özellik başına bir modül
  context.js       ortak bağlam (ctx): veri, pencereler, günlük, bildirim, kayıt
  state.js         pencerelere giden durum nesnesi
  windows.js       duvar kağıdı / kartlar / ayar penceresi, tepsi
  guard.js         çökme koruması, günlük döndürme
  updater.js       otomatik güncelleme (GitHub Releases)
  ipc.js           pencerelerden gelen istekler (tek yer)
  settings.js      ayar doğrulama
  sampler.js       helper/sampler.ps1: ekran süresi, işlemci, sıcaklık, duvar kağıdı uygulama
  media.js         helper/media.ps1: çalan müzik, kapak, ses seviyesi
  lyrics.js        LRCLIB şarkı sözleri
  matches.js       ESPN maçları, takım listesi      deals.js    Epic/Steam fırsatları
  feeds.js         hava, kur, sistem, internet
  shortcuts.js     kısayollar        claude.js   Claude Code limiti
  focus.js         odak + mola       reminders.js tarih hatırlatmaları, yatma vakti
  school.js        ders programı, akademik takvim, notlar     lockclock.js kilit saati, kilit ekranı resmi
store.js           saf veri mantığı ve veri taşıma (Electron'a bağlı değil, test/store.test.js)
preload.js         sayfalara açılan window.masa köprüsü
ui/                sayfalar: scene (kartlar), index (ayarlar + ilk açılış), wall (duvar kağıdı), clock (kilit saati)
helper/            PowerShell yardımcıları (UTF-8 BOM'lu, olduğu gibi saklanır)
build/installer.nsh  kaldırınca: başlangıç kaydı, duvar kağıdı, kilit ekranı geri
```

Modüller birbirini `require` etmez; `ctx.media`, `ctx.matches` gibi `ctx` üzerinden ulaşır. Yeni özellik:
`main/<ad>.js` içinde `create<Ad>(ctx)`, `main.js`'de `ctx.<ad> = …`, gerekiyorsa `ipc.js`'e kanal ve
`preload.js`'e köprü. Saf hesaplar `store.js`'e, testleri `test/store.test.js`'e. Veri biçimi değişirse
`store.DATA_VERSION`'ı artır ve `store.migrate`'e taşıma ekle.

**Hazır akademik takvim eklemek:** `store.js` → `ACADEMIC_PRESETS`'e `{ name, source, events }` (dönemler
`kind: 'term'` ve benzersiz `id` ile). Resmi tatiller `TR_HOLIDAYS`'te, yıl yıl uzatılmalı.

### Güvenlik kuralları

- Tüm pencereler `contextIsolation` + `sandbox`, sayfalarda sıkı CSP; sayfa başka adrese gidemez, pencere açamaz.
- Sayfa hiçbir zaman dosya yolu ya da URL göndermez, yalnızca id; yol/adres ana süreçteki veriden okunur.
- Dış adresler izin listesiyle açılır (ör. yalnızca `store.epicgames.com` / `store.steampowered.com`).
- Sayfadan gelen her girdi ana süreçte doğrulanır (`store.addClass`, `addEvent`, `cleanTeams`, ayar aralıkları).

### Veri

`%APPDATA%\Masa\`: `veri.json` (atomik yazılır; bozuksa `veri.json.bozuk` olarak saklanıp varsayılanla açılır),
`yardimci.log` (1 MB'ta `yardimci.log.1`'e döner), `sozler.json`, `logolar\`, duvar kağıdı ve kilit resimleri.
