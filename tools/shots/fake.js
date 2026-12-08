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
    onMatches: on('matches'), onNextMatch: on('match:next'), onDeals: on('deals'), onEtkinlik: on('etkinlik'), onKyk: on('kyk'), onNamaz: on('namaz'), onClockBg: on('clock:bg'),
    ready: () => { window.__ready = true; },
    saveWall: (bytes) => { window.__wall = new Uint8Array(bytes); return ok(); },
    teamList: () => Promise.resolve({ ok: true, list: teams, selected: ['432', '436', '1895', '997'], max: 8 }),
    setCity: ok, setSetting: ok, setNote: ok, addDate: ok, removeDate: ok, addTodo: ok, toggleTodo: ok, removeTodo: ok, focus: ok,
    linkClaude: ok, setGrade: ok, addClass: ok, removeClass: ok, clearClasses: ok, setCalendar: ok, addEvent: ok, removeEvent: ok, setupDone: ok,
    toggleControl() {}, closeControl() {}, media() {}, feedCat() {}, openDeal() {}, openEtkinlik() {}, openShortcut() {}, addShortcut() {}, shortcutMenu() {},
    sendRects() {}, clockWake() {}, clockPreview() {}, weekParty() {},
    sendHangRect() {}, onHangIn: on('hang:in'), onHangOut: on('hang:out'),
    onControlCat: on('control:cat'), appDo() {},
    onHangNudge: on('hang:nudge'), layoutEdit() {}, onLayoutEdit: on('layout:edit'), chooserClose() {}, onFullIn: on('full:in'), onFullOut: on('full:out'),
    // Klasör bulucu: shots.js örnek klasörleri uygulamanın gerçek eşleştirmesiyle (store.rankFolders) sıralar.
    finderQuery: (text) => (window.__finderRank ? window.__finderRank(text) : Promise.resolve([])),
    finderOpen: ok, finderHide() {}, onFinderShow: on('finder:show'), finderAddRoot: ok, finderRemoveRoot: ok,
    poemNext: ok, postcardNow: ok, postcardOpen: ok, postcardSave: ok, starEtkinlik() {}, moodSet: ok,
    yearGet: () => Promise.resolve(window.__year || null),
    onShortcutIcons: on('shortcut:icons'), onPanoImages: on('pano:images'), panoOpen() {}, panoRemove() {}, panoClear() {},
  };
};
