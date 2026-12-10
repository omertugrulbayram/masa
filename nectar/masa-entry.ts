// Masa'nın çentik girişi: Nectar'ın kendi turu Masa'da olmayan özellikleri (Wi-Fi, Bluetooth, parlaklık) anlattığı
// için kapalı; Masa'nın rehberi çentiği kendisi tanıtır.
localStorage.setItem('nectar-tour-seen', '1');
// Masa'nın varsayılanları (kullanıcı Nectar ayarından değiştirirse onunki kalır): 24 saat, vurgu Masa temasından,
// raftakiler kalıcı.
for (const [k, v] of [['nectar-time-format-24h', 'true'], ['nectar-theme-accent', 'system'], ['nectar-shelf-persist', 'true']]) {
  if (localStorage.getItem(k) == null) localStorage.setItem(k, v);
}
import './src/main';
import './masa.css';
