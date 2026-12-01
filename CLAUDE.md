# Masa — Claude için notlar

Yapı ve komutlar: README.md. Proje geçmişi ve kararlar: `Downloads\Claude-Beyin-v2\Projeler\Masa.md`.

## Çalışma kuralları
- Her değişiklikten sonra `npm run lint && npm test`; pencere/ana süreç değiştiyse `npm run test:e2e` da.
- Denemeyi `npm start` (geliştirme modu, `%APPDATA%\Masa-dev`) ile yap; `dist\win-unpacked\Masa.exe`'yi gerçek veriyle çalıştırma.
- Ömer'in kalıcı izni (2026-11-10): her değişiklik bitince, testler geçtiyse, **sormadan** kur. Sırası: commit → `npm version` → `npm run dist` → çalışan Masa'yı kapat → `dist\Masa-Setup-<sürüm>.exe /S` → `%LOCALAPPDATA%\Programs\Masa\Masa.exe`'yi başlat, sürümü doğrula → `git push --follow-tags`. Testler geçmezse kurma.
- Genel hata ayıklayıcı: `npm run debug` (tools/debug.js, `-- <klasör> --hizli`). Geçici veriyle gerçek Electron'u açar; kurulum, kartlar, Düzen modu, ayarların her bölümü, odak, kilit saati, klasör bulucu, yerleştirici ve bütün görünüm seçeneklerini gezer; konsol/sayfa/ana süreç hatalarını, ekran dışına taşan, üst üste binen, kesilen kartları/yazıları raporlar (rapor.txt + ekran görüntüleri). Arayüz değişikliğinden sonra çalıştır, "Sorun bulunmadı" görmeden kurma.
- İngilizce (3.64): arayüze yeni yazı eklersen İngilizcesini `ui/i18n-en.js`'e ekle (tam yazı → PAIRS; sayılı/adlı yazı → PATTERNS). `node tools/i18n/extract.js` çevrilmemişleri listeler; `npm run debug`'ın english oturumu ekranda Türkçe kalan yazıyı raporlar. Yeni sürümün notu hem `CHANGELOG.md`'ye hem `CHANGELOG.en.md`'ye (Yenilikler penceresi bunlardan okur; yama sürümünde not yoksa pencere açılmaz).
- Tanıtım sitesi `docs/` (GitHub Pages): Masa'nın çizim kodunu tarayıcıda çalıştırır (`docs/app/`, `npm run site` ui/'dan kopyalar + sayıları yazar). flow.js, pixel.js ya da sahneler değişince `npm run site`.
- e2e makine yükteyken (oyun başlatıcıları açık vb.) zamanlamadan düşebilir; o zaman `node --test --test-force-exit --test-concurrency=1 "test/e2e/*.test.js"` ile sırayla çalıştır (değişikliksiz kodda da düşüyorsa sebep yüktür).
- Güvenlik (3.67): IPC yalnız ui/ dosyalarından açılmış sayfalardan işlenir (main/ipc.js trusted); izin istekleri ve yeni pencere/gezinme main.js'te genel olarak kapalı. Yeni pencere ya da IPC kanalı eklerken `test/e2e/security.test.js` geçmeli; yan etkili yeni çağrıyı oradaki SKIP listesine ekle.
- Görsel kontrol: Playwright ile sahte `window.masa` + ekran görüntüsü, ya da gerçek pencereye `PrintWindow`.
- Ömer'in müziğine (oynat/duraklat/ileri) ve PC'sini kilitleyecek akışlara sormadan komut gönderme.
- Kart/yerleşim isteğinde "nereye" dediyse tam oraya koy; başka yer icat etme, önce sor.

## Tuzaklar
- Panel penceresi `focusable: true` kalmalı; `false` olursa Windows tıklamayı yutar, ayar düğmesi çalışmaz.
- Panel penceresinin sahibi masaüstüdür (`sampler.ps1` `AttachToDesktop`, `GWLP_HWNDPARENT` = Progman ya da DefView'li WorkerW). `HWND_BOTTOM` ile z-sırası oynatma: pencere masaüstünün arkasına düşer, kartlar görünmez. Explorer yeniden başlarsa pencere kapanabilir; `windows.js` yeniden kurar.
- Tek PowerShell yardımcısı (3.30.0): `sampler.ps1` müzik betiğini (`media.ps1 -Shared`) kendi runspace'inde çalıştırır; bütün satırlar `[MasaSampler]::Line` kilidinden geçer (kapak satırları yüzlerce KB). Kart penceresi tutamacı `pencere.txt`'ten okunur: pencere yeniden kurulunca yardımcıyı yeniden başlatma, `sampler.attach()`. Müzik aç/kapa yardımcıyı yeniden başlatır.
- `helper/*.ps1` UTF-8 **BOM'lu**; PowerShell 5.1 Türkçe yolları BOM'suz bozar. Git bunları olduğu gibi saklar (`-text`).
- PowerShell `-File` ile stdin'e komut yazmak güvenilir değil → komutlar dosyayla.
- Sayfalar sandbox'ta: `store.js`'i kullanamaz, gereken hesap ana süreçte yapılıp state'e konur.
- CSP inline stile izin vermez; Playwright önizlemede `addStyleTag` yerine CSSOM.
- Türkçe ek: saat/tarihten sonra "'e kadar" yazma (11:00'e / 19:00'a) → "son gün 15 Kasım", "son bugün 19:00".
