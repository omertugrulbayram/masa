// Masa'nın çentik girişi: Nectar'ın kendi turu Masa'da olmayan özellikleri (Wi-Fi, Bluetooth, parlaklık) anlattığı
// için kapalı; Masa'nın rehberi çentiği kendisi tanıtır.
localStorage.setItem('nectar-tour-seen', '1');
if (localStorage.getItem('nectar-time-format-24h') == null) localStorage.setItem('nectar-time-format-24h', 'true');
import './src/main';
