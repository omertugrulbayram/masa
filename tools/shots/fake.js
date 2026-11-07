// Sayfalara (ve iframe'lere) eklenen başlatma betiği: sabit saat + sahte window.masa köprüsü.
// window.__emit(kanal, veri) ile betik sayfaya olay gönderir; saveWall'ın baytları window.__wall'da tutulur.
module.exports = function fakeInit({ time, teams }) {
  const RealDate = Date;
  const offset = time - RealDate.now();
  class FakeDate extends RealDate {
    constructor(...a) { super(...(a.length ? a : [RealDate.now() + offset])); }
    static now() { return RealDate.now() + offset; }
  }
  window.Date = FakeDate;
  const subs = {};
  const on = (ch) => (cb) => { (subs[ch] ||= []).push(cb); };
  window.__emit = (ch, v) => (subs[ch] || []).forEach((cb) => cb(v));
  const ok = () => Promise.resolve({ ok: true });
  window.masa = {
    onState: on('state'), onRedraw: on('redraw'), onArt: on('media:art'), onLevel: on('media:level'), onLyrics: on('media:lyrics'),
    onMatches: on('matches'), onDeals: on('deals'), onClockBg: on('clock:bg'),
    ready: () => { window.__ready = true; },
    saveWall: (bytes) => { window.__wall = new Uint8Array(bytes); return ok(); },
    teamList: () => Promise.resolve({ ok: true, list: teams, selected: ['432', '436', '1895', '997'], max: 8 }),
    setCity: ok, setSetting: ok, setNote: ok, addDate: ok, removeDate: ok, addTodo: ok, toggleTodo: ok, removeTodo: ok, focus: ok,
    linkClaude: ok, setGrade: ok, addClass: ok, removeClass: ok, clearClasses: ok, setCalendar: ok, addEvent: ok, removeEvent: ok, setupDone: ok,
    toggleControl() {}, closeControl() {}, media() {}, feedCat() {}, openDeal() {}, openShortcut() {}, addShortcut() {}, shortcutMenu() {},
    sendRects() {}, clockWake() {}, clockPreview() {}, weekParty() {},
    // Klasör bulucu: örnek klasörler, yazılana göre basitçe süzülür.
    finderQuery: (text) => {
      const all = [['Ders Notları', 'Masaüstü › Okul'], ['Ders Notları Eski', 'Masaüstü › Okul › Arşiv'], ['Vize Soruları', 'Belgeler › Okul'], ['Notlar', 'Belgeler'], ['İndirilenler', '']];
      const q = String(text || '').toLocaleLowerCase('tr').replace(/klasörünü|klasörü|aç/g, '').trim().split(/\s+/).filter(Boolean);
      const hit = all.filter(([n]) => q.every((w) => n.toLocaleLowerCase('tr').split(' ').some((t) => t.startsWith(w.slice(0, 4)))));
      return Promise.resolve((q.length ? hit : all.slice(0, 2)).map(([name, where], i) => ({ id: String(i), name, where })));
    },
    finderOpen: ok, finderHide() {}, onFinderShow: on('finder:show'), finderAddRoot: ok, finderRemoveRoot: ok,
  };
};
