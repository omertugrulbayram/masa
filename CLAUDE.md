# Masa — Claude için notlar

Yapı ve komutlar: README.md. Proje geçmişi ve kararlar: `Downloads\Claude-Beyin-v2\Projeler\Masa.md`.

## Çalışma kuralları
- Her değişiklikten sonra `npm run lint && npm test`; pencere/ana süreç değiştiyse `npm run test:e2e` da.
- Denemeyi `npm start` (geliştirme modu, `%APPDATA%\Masa-dev`) ile yap; kurulu Masa'yı (`Downloads\Masa-Windows (1)\…`) kapatma, üzerine yazma.
- Görsel kontrol: Playwright ile sahte `window.masa` + ekran görüntüsü, ya da gerçek pencereye `PrintWindow`.
- Ömer'in müziğine (oynat/duraklat/ileri) ve PC'sini kilitleyecek akışlara sormadan komut gönderme.
- Kart/yerleşim isteğinde "nereye" dediyse tam oraya koy; başka yer icat etme, önce sor.

## Tuzaklar
- Panel penceresi `focusable: true` kalmalı; `false` olursa Windows tıklamayı yutar, ayar düğmesi çalışmaz.
- `helper/*.ps1` UTF-8 **BOM'lu**; PowerShell 5.1 Türkçe yolları BOM'suz bozar. Git bunları olduğu gibi saklar (`-text`).
- PowerShell `-File` ile stdin'e komut yazmak güvenilir değil → komutlar dosyayla.
- Sayfalar sandbox'ta: `store.js`'i kullanamaz, gereken hesap ana süreçte yapılıp state'e konur.
- CSP inline stile izin vermez; Playwright önizlemede `addStyleTag` yerine CSSOM.
- Türkçe ek: saat/tarihten sonra "'e kadar" yazma (11:00'e / 19:00'a) → "son gün 15 Kasım", "son bugün 19:00".
