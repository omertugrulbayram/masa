// Sahne saati: pixel oda gerçek saati Date ile okur. Sitedeki "Saat" kaydırıcısı için Date'e bir kayma eklenir
// (window.MasaClock.set(dk)). Yalnız bu sayfada; Masa uygulamasında yok. Uygulama kodundan önce yüklenir.
(function () {
  const Real = Date;
  let off = 0;
  function D(...a) {
    if (!new.target) return new Real(Real.now() + off).toString();
    return a.length ? new Real(...a) : new Real(Real.now() + off);
  }
  D.prototype = Real.prototype;
  D.now = () => Real.now() + off;
  D.UTC = Real.UTC;
  D.parse = Real.parse;
  window.Date = D;
  window.MasaClock = {
    real: () => new Real(),
    // Sahne saatini günün belirli bir dakikasına getirir (saniyeler gerçek akmaya devam eder).
    set(min) { const n = new Real(); off = (min - (n.getHours() * 60 + n.getMinutes())) * 60000; },
    reset() { off = 0; },
    minute: () => { const n = new Real(Real.now() + off); return n.getHours() * 60 + n.getMinutes(); },
  };
})();
