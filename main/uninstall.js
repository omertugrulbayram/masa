// Tam kaldırma (3.78.1, Ayarlar → Genel → "Masa'yı tamamen kaldır"): tek tuşla Masa ve bütün verisi silinir.
// 1) Masaüstü toplandıysa simgeler geri taşınır, klasör/Geri Dönüşüm Kutusu simgeleri Windows'unkine döner.
// 2) Veri klasörüne tam-kaldir.txt işareti yazılır; 3) kaldırıcı sessiz (/S) başlatılır, Masa kapanır.
// Kaldırıcı (build/installer.nsh customUnInstall) duvar kağıdını, kilit ekranını ve başlangıç kaydını geri alır;
// işareti görünce %APPDATA%\Masa'yı ve güncelleme önbelleğini de siler. Geliştirme kopyasında çalışmaz.
const fs = require('fs');
const path = require('path');
const { app } = require('electron');
const { spawn } = require('child_process');

function createUninstall(ctx) {
  const uninstaller = () => path.join(path.dirname(process.execPath), 'Uninstall Masa.exe');
  const available = () => process.platform === 'win32' && app.isPackaged && !ctx.dev && fs.existsSync(uninstaller());

  function run() {
    if (!available()) return { ok: false, error: 'Bu kopya buradan kaldırılamaz (geliştirme kopyası ya da kaldırıcı bulunamadı).' };
    try {
      const st = ctx.desk.status();
      if (st.allowed && st.undo) ctx.desk.undo();
      if (st.allowed && (ctx.data.settings.deskIcons || 'windows') !== 'windows') ctx.desk.setIcons('windows');
    } catch (e) { ctx.log(`tam kaldırma: masaüstü geri alınamadı: ${e.message}`); }
    try { fs.writeFileSync(ctx.userFile('tam-kaldir.txt'), new Date().toISOString()); } catch (e) { return { ok: false, error: `Kaldırma hazırlanamadı: ${e.message}` }; }
    ctx.log('tam kaldırma başlatıldı');
    try {
      spawn(uninstaller(), ['/S'], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
    } catch (e) {
      try { fs.unlinkSync(ctx.userFile('tam-kaldir.txt')); } catch { /* yok */ }
      return { ok: false, error: `Kaldırıcı başlatılamadı: ${e.message}` };
    }
    // Kaldırıcı Masa'yı kendisi de kapatır; önce biz düzgün kapanalım (duvar kağıdı yardımcıda geri konur).
    setTimeout(() => { ctx.flags.quitting = true; app.quit(); }, 400);
    return { ok: true };
  }

  return { available, run };
}

module.exports = { createUninstall };
