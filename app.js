// Okuma Halkası — Firebase ile ortak oturum, cihazda kişiye özel notlar.
const FB_VER = '10.12.2';
const DEFAULT_PEOPLE = ['Adem', 'Devran', 'Engin'];
const COLORS = ['#1d3485', '#0f8f8a', '#d9534f', '#8a5a14', '#5b3f9e', '#2f7d32', '#b04a8c'];

const OWNER = 'kyarslan92@gmail.com';
const S = { books: [], cats: [], quran: null, pass: {}, loading: {}, meta: {}, user: null, authReady: false, denied: false, access: null, people: null, sess: {}, hist: {}, meUser: null, gid: null, group: null, members: [], admins: [], invites: [], qs: {}, tmap: null, loaded: false, anim: {}, seen: {}, demo: !window.HALKA_FIREBASE, fs: null };
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ls = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d } catch (e) { return d } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch (e) { } }
};
function toast(t) { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => el.hidden = true, 3200) }

/* ---------- yardımcılar ---------- */
const people = () => {
  if (S.demo) return S.people || DEFAULT_PEOPLE;
  const out = [], seen = new Set(), add = n => { n = String(n || '').trim(); const k = n.toLocaleLowerCase('tr'); if (n && !seen.has(k)) { seen.add(k); out.push(n) } };
  S.members.forEach(u => add(u.name)); ((S.group && S.group.people) || []).forEach(add); return out
};
const me = () => { if (!S.demo) return (S.meUser && S.meUser.name) || ''; const m = ls.get('halka-me', ''); return people().includes(m) ? m : '' };
const isAdmin = () => S.demo || !!(S.meUser && S.meUser.role === 'admin' && S.gid === (S.user && S.user.uid));
const hiddenB = () => new Set((S.group && S.group.hidden) || []);
const gdoc = (...p) => S.fs.doc(S.fs.db, 'groups', S.gid, ...p);
const pad3 = n => String(n).padStart(3, '0');
const arDigits = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
function getBook(id) {
  let m = /^sure-(\d{3})$/.exec(id);
  if (m && S.quran) { const su = S.quran.surahs[+m[1] - 1]; if (!su) return null; return { id, t: su.t + ' Sûresi', a: "Kur'an-ı Kerim · Arapça", questions: false, quranAr: su.n, q: 'ar', n: su.n, back: '#kuran' } }
  m = /^meal-([a-z0-9]+)-(\d{3})$/.exec(id);
  if (m && S.quran) { const su = S.quran.surahs[+m[2] - 1], ed = S.quran.meals.find(x => x.id === m[1]); if (!su || !ed) return null; return { id, t: su.t + ' Sûresi meali', a: ed.t, file: `content/quran/${m[1]}/${m[2]}.json`, q: 'meal', n: su.n, back: '#mealler-' + m[2] } }
  const b = S.books.find(x => x.id === id); return b ? { ...b, file: `${b.id}.json`, back: '#kat-' + b.cat } : null
}
const BK = () => new Proxy({}, { get: (_, id) => getBook(String(id)) || undefined });
function list(b) { if (!(b in S.pass)) loadBook(b); return S.pass[b] || [] }
async function loadBook(id) {
  if (S.loading[id]) return; const B = getBook(id); if (!B) return;
  if (B.remote && !S.demo && !S.fs) return;                       // Firebase hazır olunca tekrar denenir
  S.loading[id] = true;
  try {
    if (B.remote && !S.demo) {                                   // büyük kitaplar: önce sayı, sonra sadece gereken parça
      const { doc, getDoc } = S.fs, m = await getDoc(doc(S.fs.db, 'content', id));
      const meta = m.exists() ? m.data() : { count: 0, n: 80 }; S.meta[id] = { count: Number(meta.count) || 0, n: Number(meta.n) || 80, got: {} };
      S.pass[id] = new Array(S.meta[id].count); render(); return
    }
    let j;
    if (B.quranAr) { if (!S.quranAr) S.quranAr = fetch('quran-ar.json?v=' + VER).then(r => r.json()); j = { sections: (await S.quranAr)[B.quranAr] || [] }; loadSurah(B.quranAr) }
    else j = await (await fetch(B.file + '?v=' + VER)).json();
    S.pass[id] = (j.sections || []).map((x, i) => mapSec(B, id, x, i)).sort((a, c) => a.idx - c.idx)
  } catch (e) { console.error(e); S.pass[id] = [] }
  render()
}
// Kur'an: Arapça (KFGQPC Hafs), Türkçe okunuş, Diyanet meali — APK içinde q/NNN.json, web'de CDN
const QCDN = 'https://cdn.jsdelivr.net/gh/fawazahmed0/quran-api@1/editions/';
function loadSurah(n) {
  if (S.qs[n]) return S.qs[n]; const k = 'q-' + n;
  S.qs[n] = (async () => {
    try { const r = await fetch(`q/${n}.json`); if (r.ok) return await r.json() } catch (e) { }
    const cached = ls.get('halka-' + k, null); if (cached) return cached;
    const g = async e => (await (await fetch(QCDN + e + '/' + n + '.json')).json()).chapter.map(v => v.text);
    const [a, t, m] = await Promise.all([g('ara-quranuthmanihaf'), g('tur-latinalphabet1'), g('tur-diyanetisleri')]);
    const d = a.map((x, i) => [x, t[i] || '', m[i] || '']); ls.set('halka-' + k, d); return d
  })().then(d => { S.qs[n] = d; render(); return d }).catch(e => { console.error(e); delete S.qs[n]; return null });
  return null
}
const qdata = n => Array.isArray(S.qs[n]) ? S.qs[n] : (loadSurah(n), null);
const mapSec = (B, id, x, i) => ({ sure: B.quranAr || 0, id: id + '-' + (x.idx || i + 1), idx: Number(x.idx) || i + 1, title: x.title ? String(x.title) : '', text: String(x.text || ''),
      ayahs: Array.isArray(x.ayahs) ? x.ayahs.map(a => [Number(a[0]), String(a[1])]) : null, kind: B.q || '',
      items: Array.isArray(x.items) ? x.items.map(it => ({ ar: String(it.ar || ''), tl: String(it.tl || ''), tr: String(it.tr || '') })) : null,
      img: Array.isArray(x.img) ? x.img.map(String).filter(u => /^content\//.test(u)) : [], q: B.questions === false ? [] : Array.isArray(x.q) ? x.q.map(String) : [] });
async function ensureChunk(id, c) {
  const M = S.meta[id]; if (!M || M.got[c] || c < 0 || c * M.n >= M.count) return; M.got[c] = 1;
  try {
    const { doc, getDoc } = S.fs, d = await getDoc(doc(S.fs.db, 'content', id, 'chunks', String(c).padStart(4, '0'))), B = getBook(id);
    const secs = d.exists() && Array.isArray(d.data().sections) ? d.data().sections : [];
    const arr = S.pass[id].slice(); secs.forEach((x, k) => { const i = c * M.n + k; if (i < arr.length) arr[i] = mapSec(B, id, x, i) }); S.pass[id] = arr; render()
  } catch (e) { M.got[c] = 0; console.error(e) }
}
function need(id, i) { const M = S.meta[id]; if (M) { const c = Math.floor(i / M.n); ensureChunk(id, c); if ((i % M.n) > M.n - 5) ensureChunk(id, c + 1) } }
const VER = Date.now();
const sess = b => S.sess[b] || {};
const solo = () => ls.get('halka-mode', 'grup') === 'tek';
const soloPos = () => ls.get('halka-solo-pos', {});
// giriş/önsöz bölümleri okunmuş sayılır: kayıt yoksa kitap "start" bölümünden başlar
const startOf = b => Math.max(0, Number((getBook(b) || {}).start) || 0);
const gpos = b => { const v = sess(b).pos; return v == null ? startOf(b) : Math.max(0, Number(v) || 0) };
const pos = b => { if (!solo()) return gpos(b); const v = soloPos()[b]; return v == null ? startOf(b) : Math.max(0, Number(v) || 0) };
function setPos(b, n) { n = Math.max(0, n); if (solo()) { const P = soloPos(); P[b] = n; ls.set('halka-solo-pos', P); render(true) } else writeSess(b, { pos: n, reader: null, spin: 0, done: {} }) }
const modeSeg = () => `<div class="seg mode" role="tablist"><button data-mode="grup" class="${solo() ? '' : 'on'}" aria-selected="${!solo()}">Halka ile oku</button><button data-mode="tek" class="${solo() ? 'on' : ''}" aria-selected="${solo()}">Tek başıma oku</button></div>`;
const hist = b => S.hist[b] || {};
// grubun geçtiği bölümlerden bu kişinin okumadıkları (kaydı olan bölümler)
const missed = b => { const m = me(), H = hist(b), p = gpos(b); if (!m) return []; return Object.keys(H).map(Number).filter(i => i < p && Array.isArray(H[i]) && !H[i].includes(m)).sort((a, c) => a - c) };
function markRead(b, i, names) { if (!names.length) return; const H = { ...hist(b) }; H[i] = [...new Set([...(H[i] || []), ...names])]; S.hist = { ...S.hist, [b]: H }; render(true); enqueue(() => store.addHist(b, i, names)) }
const present = b => { const s = sess(b), all = people(); return Array.isArray(s.present) ? s.present.filter(n => all.includes(n)) : all };
const col = n => { let h = 0; for (const c of String(n)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return COLORS[h % COLORS.length] };
const av = n => `<span class="av" style="background:${col(n)}">${esc((String(n)[0] || '?').toLocaleUpperCase('tr'))}</span>`;
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
function assign(b, p) {
  const pr = present(b), r = rng(Number(sess(b).spin) || 1), order = [...pr];
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]] }
  const q = p.q || []; return order.map((n, i) => ({ n, q: q.length ? q[i % q.length] : '' }))
}
const notes = () => ls.get('halka-notes', {});
const noteKey = (b, idx) => b + '-' + idx;

function rosette(n) {
  const k = Math.max(n, 1), R = 88, r0 = 70, pet = [];
  for (let i = 0; i < k; i++) {
    const a0 = (i / k) * 2 * Math.PI - Math.PI / 2 + 0.06, a1 = ((i + 1) / k) * 2 * Math.PI - Math.PI / 2 - 0.06;
    const p = (a, rr) => `${(100 + rr * Math.cos(a)).toFixed(1)},${(100 + rr * Math.sin(a)).toFixed(1)}`;
    pet.push(`<path d="M${p(a0, r0)} A${r0},${r0} 0 0 1 ${p(a1, r0)} L${p(a1, R)} A${R},${R} 0 0 0 ${p(a0, R)} Z" fill="#3fd2ca"/>`)
  }
  const sq = 'M100,42 L158,100 L100,158 L42,100 Z';
  return `<svg class="rosette" viewBox="0 0 200 200" role="img" aria-label="Halkada ${n} kişi">${pet.join('')}<path d="${sq}" fill="none" stroke="#fff" stroke-opacity=".9" stroke-width="2"/><path d="${sq}" transform="rotate(45 100 100)" fill="none" stroke="#3fd2ca" stroke-width="2"/><circle cx="100" cy="100" r="30" fill="#16296b" stroke="#fff" stroke-opacity=".5"/><text x="100" y="98" text-anchor="middle" fill="#fff" font-family="Amiri,serif" font-size="26" font-weight="700">${n}</text><text x="100" y="116" text-anchor="middle" fill="#fff" fill-opacity=".8" font-family="Literata,serif" font-size="11">kişi</text></svg>`
}
function hijri() { try { return new Intl.DateTimeFormat('tr-TR-u-ca-islamic', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date()) } catch (e) { return '' } }
function topbar(href, label) { return `<div class="top"><div class="wrap"><a class="back" href="${href}"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M15 5l-7 7 7 7"/></svg>${esc(label)}</a></div></div>` }
const demoBar = () => S.demo ? `<div class="demo">Deneme modu: Firebase ayarı girilmediği için kayıtlar sadece bu cihazda tutuluyor.</div>` : '';


/* ---------- namaz vakitleri ve bildirim (Android) ---------- */
const ILLER = [["Adana", 37.0, 35.3213], ["Adıyaman", 37.7648, 38.2786], ["Afyonkarahisar", 38.7507, 30.5567], ["Aksaray", 38.3687, 34.037], ["Amasya", 40.6499, 35.8353], ["Ankara", 39.9334, 32.8597], ["Antalya", 36.8969, 30.7133], ["Ardahan", 41.1105, 42.7022], ["Artvin", 41.1828, 41.8183], ["Aydın", 37.856, 27.8416], ["Ağrı", 39.7191, 43.0503], ["Balıkesir", 39.6484, 27.8826], ["Bartın", 41.6344, 32.3375], ["Batman", 37.8812, 41.1351], ["Bayburt", 40.2552, 40.2249], ["Bilecik", 40.1506, 29.9792], ["Bingöl", 38.8847, 40.4939], ["Bitlis", 38.4006, 42.1095], ["Bolu", 40.7395, 31.6116], ["Burdur", 37.7203, 30.2908], ["Bursa", 40.1826, 29.0665], ["Çanakkale", 40.1553, 26.4142], ["Çankırı", 40.6013, 33.6134], ["Çorum", 40.5506, 34.9556], ["Denizli", 37.7765, 29.0864], ["Diyarbakır", 37.9144, 40.2306], ["Düzce", 40.8438, 31.1565], ["Edirne", 41.6818, 26.5623], ["Elazığ", 38.681, 39.2264], ["Erzincan", 39.75, 39.5], ["Erzurum", 39.9, 41.27], ["Eskişehir", 39.7767, 30.5206], ["Gaziantep", 37.0662, 37.3833], ["Giresun", 40.9128, 38.3895], ["Gümüşhane", 40.4386, 39.5086], ["Hakkari", 37.5833, 43.7333], ["Hatay", 36.2028, 36.16], ["Isparta", 37.7648, 30.5566], ["İstanbul", 41.0082, 28.9784], ["İzmir", 38.4237, 27.1428], ["Iğdır", 39.9237, 44.045], ["Kahramanmaraş", 37.5858, 36.9371], ["Karabük", 41.2061, 32.6204], ["Karaman", 37.1759, 33.2287], ["Kars", 40.6013, 43.0975], ["Kastamonu", 41.3887, 33.7827], ["Kayseri", 38.7312, 35.4787], ["Kilis", 36.7184, 37.1212], ["Kocaeli", 40.8533, 29.8815], ["Konya", 37.8667, 32.4833], ["Kütahya", 39.4167, 29.9833], ["Kırklareli", 41.7333, 27.2167], ["Kırıkkale", 39.8468, 33.5153], ["Kırşehir", 39.1425, 34.1709], ["Malatya", 38.3552, 38.3095], ["Manisa", 38.6191, 27.4289], ["Mardin", 37.3212, 40.7245], ["Mersin", 36.8, 34.6333], ["Muğla", 37.2153, 28.3636], ["Muş", 38.9462, 41.7539], ["Nevşehir", 38.6939, 34.6857], ["Niğde", 37.9667, 34.6833], ["Ordu", 40.9839, 37.8764], ["Osmaniye", 37.0742, 36.2478], ["Rize", 41.0201, 40.5234], ["Sakarya", 40.7569, 30.3781], ["Samsun", 41.2928, 36.3313], ["Siirt", 37.9333, 41.95], ["Sinop", 42.0231, 35.1531], ["Sivas", 39.7477, 37.0179], ["Şanlıurfa", 37.1591, 38.7969], ["Şırnak", 37.5164, 42.4611], ["Tekirdağ", 40.9833, 27.5167], ["Tokat", 40.3167, 36.55], ["Trabzon", 41.0015, 39.7178], ["Tunceli", 39.1079, 39.5401], ["Uşak", 38.6823, 29.4082], ["Van", 38.4891, 43.4089], ["Yalova", 40.65, 29.2667], ["Yozgat", 39.8181, 34.8147], ["Zonguldak", 41.4564, 31.7987]];

// Vakitler (Diyanet yöntemi: fecr 18°, işa 17°, Şafii ikindi, temkin: güneş -7, öğle +5, ikindi +4, akşam +7)
function vakitler(y, m, d, lat = sehir()[1], lng = sehir()[2], tz = 3) {
  const D = Math.PI / 180, sin = x => Math.sin(x * D), cos = x => Math.cos(x * D), tan = x => Math.tan(x * D);
  const asin = x => Math.asin(x) / D, acos = x => Math.acos(x) / D, atan2 = (a, b) => Math.atan2(a, b) / D, fix = (a, b) => { a = a - b * Math.floor(a / b); return a < 0 ? a + b : a };
  if (m <= 2) { y -= 1; m += 12 } const A = Math.floor(y / 100), B = 2 - A + Math.floor(A / 4);
  const jd0 = Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5 - lng / 360;
  const sun = t => { const j = jd0 + t / 24 - 2451545, g = fix(357.529 + 0.98560028 * j, 360), q = fix(280.459 + 0.98564736 * j, 360), L = fix(q + 1.915 * sin(g) + 0.020 * sin(2 * g), 360), e = 23.439 - 0.00000036 * j, RA = fix(atan2(cos(e) * sin(L), cos(L)) / 15, 24); return { decl: asin(sin(e) * sin(L)), eqt: q / 15 - RA } };
  const noon = t => fix(12 - sun(t).eqt, 24), at = (ang, t, ccw) => { const s = sun(t), z = noon(t), v = acos((-sin(ang) - sin(s.decl) * sin(lat)) / (cos(s.decl) * cos(lat))) / 15; return z + (ccw ? -v : v) };
  const asr = t => { const s = sun(t); return at(-Math.atan(1 / (1 + tan(Math.abs(lat - s.decl)))) / D, t) };
  let T = [5, 6, 12, 13, 18, 18].map(h => h / 24);
  for (let k = 0; k < 2; k++) T = [at(18, T[0] * 24, 1), at(0.833, T[1] * 24, 1), noon(T[2] * 24), asr(T[3] * 24), at(0.833, T[4] * 24), at(17, T[5] * 24)].map(h => h / 24);
  const adj = [0, -7, 5, 4, 7, 0];
  return T.map((t, i) => { const mins = Math.round((t * 24 + tz - lng / 15) * 60 + adj[i]); return String(Math.floor(mins / 60)).padStart(2, '0') + ':' + String(mins % 60).padStart(2, '0') })
}
const sehir = () => ILLER.find(x => x[0] === ls.get('halka-sehir', 'Isparta')) || ILLER.find(x => x[0] === 'Isparta');
const VAKIT = ['İmsak', 'Güneş', 'Öğle', 'İkindi', 'Akşam', 'Yatsı'];
const bugunVakit = () => { const t = new Date(); return vakitler(t.getFullYear(), t.getMonth() + 1, t.getDate()) };
const isNative = () => !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
const ezanMode = () => { const m = ls.get('halka-ezan', 'ezan'); return ['kapali', 'acik', 'ezan'].includes(m) ? m : 'ezan' };
const KANAL_EZAN = 'ezan-sesli';
let LNp = null;
// Not: Capacitor eklenti nesneleri bir Promise içinden döndürülemez (proxy 'then' çağrısını yerel metot sanıyor); bu yüzden { p } kutusu içinde taşınıyor
const CAPP = {};
function capPlugin(name) { if (!isNative()) return Promise.resolve(null); if (!CAPP[name]) CAPP[name] = import('./cap-core.js').then(m => ({ p: m.registerPlugin(name) })).catch(e => { console.error(e); return { p: null, e } }); return CAPP[name] }
async function lnPlugin() { const w = await capPlugin('LocalNotifications'); if (w && w.e) S.ezanErr = 'Bildirim modülü yüklenemedi: ' + (w.e.message || w.e); return w && w.p ? w : null }
async function loadVecize() {
  if (S.demo || !S.fs) return; try { const { doc, getDoc } = S.fs, d = await getDoc(doc(S.fs.db, 'content', '_vecize')); if (d.exists() && Array.isArray(d.data().items)) ls.set('halka-vecize', d.data().items) } catch (e) { console.error(e) }
}
function vecizeMetni(i) {
  const P = ls.get('halka-vecize', []); if (!P.length) return { kisa: 'Namaz vakti girdi.', uzun: 'Namaz vakti girdi.' };
  const x = P[i % P.length], bas = x.y === 'a' ? 'Âyet-i kerîme' : 'Hadîs-i şerîf';
  return { kisa: `“${x.t}”`, uzun: `“${x.t}”\n— ${bas} (${x.k})` }
}
const KANAL = 'ezan-vakti';
async function ezanHazirla(LN, sor) {
  let perm = await LN.checkPermissions(); if (perm.display !== 'granted' && sor) perm = await LN.requestPermissions();
  S.ezanDurum = { izin: perm.display };
  if (perm.display !== 'granted') return false;
  try { const ex = await LN.checkExactNotificationSetting(); S.ezanDurum.tam = ex.exact_alarm; if (ex.exact_alarm !== 'granted' && sor) await LN.changeExactNotificationSetting() } catch (e) { }
  try { await LN.deleteChannel({ id: 'ezan-ney' }) } catch (e) { } try { await LN.deleteChannel({ id: 'ezan-normal' }) } catch (e) { }
  await LN.createChannel({ id: KANAL, name: 'Namaz vakitleri', description: 'Vakit girince bildirim', importance: 5, vibration: true, visibility: 1 });
  try { await LN.createChannel({ id: KANAL_EZAN, name: 'Namaz vakitleri (ezan sesi)', description: 'Vakit girince ezan sesiyle bildirim', importance: 5, vibration: true, visibility: 1, sound: 'ezan.mp3' }); S.ezanKanalOk = true } catch (e) { S.ezanKanalOk = false; console.error(e) }
  return true
}
async function ezanPlanla(sor) {
  const LN = ((await lnPlugin()) || {}).p; if (!LN) return; if (sor) ls.set('halka-ezan-soruldu', true);
  try {
    const p = await LN.getPending(); if (p.notifications && p.notifications.length) await LN.cancel({ notifications: p.notifications.filter(n => n.id !== 1).map(n => ({ id: n.id })) });
    if (ezanMode() === 'kapali') { S.ezanDurum = { kapali: true }; render(); return }
    if (!(await ezanHazirla(LN, sor))) { if (sor) toast('Bildirim izni verilmedi; telefon ayarlarından açabilirsin.'); render(); return }
    const P = ls.get('halka-vecize', []), ord = P.map((_, i) => i), r = rng(Date.now() & 0x7fffffff), sh = sehir()[0];
    for (let i = ord.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [ord[i], ord[j]] = [ord[j], ord[i]] }
    const list = [], now = Date.now(); let k = 0;
    for (let g = 0; g < 25; g++) {
      const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + g);
      const V = vakitler(d.getFullYear(), d.getMonth() + 1, d.getDate());
      [0, 2, 3, 4, 5].forEach(i => {
        const [h, m] = V[i].split(':').map(Number), at = new Date(d); at.setHours(h, m, 0, 0); if (+at <= now + 30000) return;
        const v = vecizeMetni(ord.length ? ord[k++ % ord.length] : 0), ad = i === 0 ? 'Sabah (İmsak)' : VAKIT[i];
        list.push({ id: (d.getFullYear() % 100) * 100000 + (d.getMonth() + 1) * 1000 + d.getDate() * 10 + i, title: `${ad} vakti · ${V[i]} · ${sh}`, body: 'Ezan duası: ' + EZAN_DUA.tr, largeBody: `Ezan duası:\n${EZAN_DUA.tr}\n\n${EZAN_DUA.ml}\n\n${v.uzun}`, summaryText: 'Okuma Halkası', extra: { sayfa: 'ezan-duasi' }, channelId: ezanMode() === 'ezan' && S.ezanKanalOk ? KANAL_EZAN : KANAL, smallIcon: 'ic_stat_halka', iconColor: '#1d3485', schedule: { at, allowWhileIdle: true } })
      })
    }
    await LN.schedule({ notifications: list });
    const q = await LN.getPending(); S.ezanDurum.kurulu = (q.notifications || []).length; S.ezanDurum.ilk = list[0] ? list[0].title : '';
    ls.set('halka-ezan-plan', Date.now()); if (sor) toast(`${S.ezanDurum.kurulu} vakit bildirimi kuruldu (${sh}, 25 gün)`); render()
  } catch (e) { console.error(e); S.ezanErr = 'Bildirim kurulamadı: ' + (e.message || e); if (sor) toast(S.ezanErr); render() }
}
async function ezanDene() {
  const LN = ((await lnPlugin()) || {}).p; if (!LN) { toast(S.ezanErr || 'Bildirim sadece Android uygulamasında çalışır.'); return }
  try {
    if (!(await ezanHazirla(LN, true))) { toast('Bildirim izni yok.'); render(); return }
    const v = vecizeMetni(Math.floor(Math.random() * 1000));
    await LN.schedule({ notifications: [{ id: 1, title: 'Deneme bildirimi', body: 'Ezan duası: ' + EZAN_DUA.tr, largeBody: `Ezan duası:\n${EZAN_DUA.tr}\n\n${EZAN_DUA.ml}\n\n${v.uzun}`, extra: { sayfa: 'ezan-duasi' }, channelId: ezanMode() === 'ezan' && S.ezanKanalOk ? KANAL_EZAN : KANAL, smallIcon: 'ic_stat_halka', iconColor: '#1d3485', schedule: { at: new Date(Date.now() + 10000), allowWhileIdle: true } }] });
    toast('10 saniye içinde bildirim gelmeli. Uygulamayı kapatabilirsin.')
  } catch (e) { toast('Deneme başarısız: ' + (e.message || e)) }
}
lnPlugin().then(w => w && w.p.addListener('localNotificationActionPerformed', e => { const s = e && e.notification && e.notification.extra && e.notification.extra.sayfa; location.hash = '#' + (s || 'ezan-duasi') })).catch(() => { });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.meUser && Date.now() - ls.get('halka-ezan-plan', 0) > 6 * 3600e3) ezanPlanla(false) });
function ezanKart() {
  const V = bugunVakit(), m = ezanMode(), sh = sehir()[0], D = S.ezanDurum || {};
  const il = [...ILLER].sort((a, b) => a[0].localeCompare(b[0], 'tr'));
  let h = `<section><div class="card"><div class="row"><h3>Namaz vakitleri</h3><select id="sehir" style="margin-left:auto;width:auto">${il.map(x => `<option${x[0] === sh ? ' selected' : ''}>${esc(x[0])}</option>`).join('')}</select></div>
  <div class="vakit">${V.map((t, i) => `<div><small>${VAKIT[i]}</small><b>${t}</b></div>`).join('')}</div>
  <p class="msg" style="margin:12px 0 4px">Bugün kıldıklarım (dokunarak işaretle)</p>${namazSatir(zDay())}<div class="row" style="margin-top:8px"><a class="btnl" href="#kaza">Kaza namazlarım</a><a class="btnl" href="#ajanda">Ajanda</a></div>`;
  if (isNative()) {
    h += `<p class="msg" style="margin:10px 0 4px">Vakit girince bildirim (bir âyet ya da hadis ile)</p><div class="seg ezan">${[['ezan', 'Ezan sesi'], ['acik', 'Normal'], ['kapali', 'Kapalı']].map(([k, t]) => `<button data-ezan="${k}" class="${m === k ? 'on' : ''}">${t}</button>`).join('')}</div>`;
    h += `<div class="row" style="margin-top:8px"><button class="small" id="ezandene">Deneme bildirimi gönder</button><span class="msg">${D.kapali ? 'Bildirimler kapalı' : D.izin && D.izin !== 'granted' ? '⚠ Bildirim izni yok' : D.kurulu != null ? `${D.kurulu} bildirim kurulu${D.tam && D.tam !== 'granted' ? ' · ⚠ tam zamanlı alarm izni yok' : ''}` : ''}${S.ezanErr ? ' · ' + esc(S.ezanErr) : ''}</span></div>`;
  } else h += `<p class="msg" style="margin:10px 0 0">Vakit bildirimleri Android uygulamasında çalışır.</p>`;
  return h + `</div></section>`
}

/* ---------- tecvid renklendirme (Hafs / KFGQPC yazımına göre kurala dayalı) ---------- */
const TJ = [['med', 'Med', '#c62828'], ['gun', 'Ğunne / İdğam-ı meal-ğunne', '#2e7d32'], ['ihf', 'İhfâ', '#e65100'], ['ikl', 'İklâb', '#7b1fa2'], ['idg', 'İdğam-ı bilâ-ğunne', '#78909c'], ['kal', 'Kalkale', '#1565c0']];
const tjOn = () => ls.get('halka-tecvid', true);
const TJM = /[ً-ٰٟۖ-ࣰۭ-ࣿ]/;
function tecvid(s) {
  s = String(s || ''); if (!tjOn()) return esc(s);
  const cl = []; for (const ch of s) { if (cl.length && TJM.test(ch) && cl[cl.length - 1].b !== ' ') cl[cl.length - 1].m += ch; else cl.push({ b: ch, m: '' }) }
  const isL = c => /[ء-يٱ]/.test(c.b), sil = c => 'اىٱ'.includes(c.b) && !/[َ-ّ]/.test(c.m);
  const nxt = i => { for (let j = i + 1; j < cl.length; j++) { const c = cl[j]; if (!isL(c) || sil(c)) continue; return c } return null };
  let o = '';
  cl.forEach((c, i) => {
    const m = c.m.replace(/[ۖ-ۜ۞]/g, ''); let k = '';
    if (m.includes('ٓ')) k = 'med';
    else if ('نم'.includes(c.b) && m.includes('ّ')) k = 'gun';
    else if (/[ۭۢ]/.test(m)) k = 'ikl';
    else if ('قطبجد'.includes(c.b) && /[ْۡ]/.test(m)) k = 'kal';
    else if ((c.b === 'ن' && !m) || /[ࣰ-ࣲ]/.test(m)) { const n = nxt(i); if (n) k = 'يمنو'.includes(n.b) ? 'gun' : 'رل'.includes(n.b) ? 'idg' : n.b === 'ب' ? 'ikl' : 'ءأإآاهعحغخ'.includes(n.b) ? '' : 'ihf' }
    else if (c.b === 'م' && !m) { const n = nxt(i); if (n && n.b === 'ب') k = 'ihf' }
    const t = esc(c.b + c.m); o += k ? `<span class="tj-${k}">${t}</span>` : t
  });
  return o
}
const tjBar = () => `<div class="tjbar"><button id="tjtog" class="small ${tjOn() ? 'primary' : ''}">Tecvid ${tjOn() ? 'açık' : 'kapalı'}</button>${tjOn() ? `<div class="tjleg">${TJ.map(([k, t]) => `<span><i class="tj-${k}">●</i>${t}</span>`).join('')}</div>` : ''}</div>`;

/* ---------- yazı boyutu (tüm uygulama) ---------- */
const FSV = [0.85, 1, 1.15, 1.3, 1.5, 1.75];
const fsIdx = () => { const i = FSV.indexOf(ls.get('halka-fs', 1)); return i < 0 ? 1 : i };
function fsUygula() {
  document.documentElement.style.zoom = FSV[fsIdx()];
  let b = document.getElementById('fsbar');
  if (!b) { b = document.createElement('div'); b.id = 'fsbar'; b.innerHTML = `<button data-fs="-1" aria-label="Yazıyı küçült">A−</button><span id="fsv"></span><button data-fs="1" aria-label="Yazıyı büyüt">A+</button>`; document.body.appendChild(b); b.querySelectorAll('[data-fs]').forEach(x => x.onclick = () => { const i = Math.max(0, Math.min(FSV.length - 1, fsIdx() + +x.dataset.fs)); ls.set('halka-fs', FSV[i]); fsUygula() }) }
  b.querySelector('#fsv').textContent = Math.round(FSV[fsIdx()] * 100) + '%'
}

/* ---------- namaz takibi ve kaza ---------- */
const NV = [['sabah', 'Sabah'], ['ogle', 'Öğle'], ['ikindi', 'İkindi'], ['aksam', 'Akşam'], ['yatsi', 'Yatsı']];
const KV = [...NV, ['vitir', 'Vitir']];
const nmz = () => ls.get('halka-namaz', {});
const kaza = () => { const k = ls.get('halka-kaza', null) || {}; k.borc = k.borc || {}; k.log = k.log || {}; k.eklendi = k.eklendi || {}; return k };
function namazTik(d, v) { const N = nmz(), g = N[d] = N[d] || {}; g[v] = g[v] ? 0 : 1; if (!g[v]) delete g[v]; if (!Object.keys(g).length) delete N[d]; ls.set('halka-namaz', N) }
const namazSatir = d => { const g = nmz()[d] || {}; return `<div class="nmz">${NV.map(([k, t]) => `<button data-nmz="${k}" data-gun="${d}" class="${g[k] ? 'on' : ''}" aria-pressed="${!!g[k]}">${g[k] ? '✓ ' : ''}${t}</button>`).join('')}</div>` };
function kazaView() {
  const K = kaza(), top = KV.reduce((t, [k]) => t + (K.borc[k] || 0), 0), bu = K.log[zDay()] || {};
  let h = topbar('#ana', 'Ana sayfa') + `<div class="wrap"><section><h2>Kaza namazlarım</h2><p class="sub">Sadece bu telefonda tutulur. Kıldıkça “Kıldım”a dokun; borç bir azalır, ajandaya işlenir.</p>
  <div class="card kzt"><b>${top}</b><span>toplam kaza borcu</span></div>`;
  h += KV.map(([k, t]) => `<div class="kz"><div><b>${t}</b><small>Borç: <span>${K.borc[k] || 0}</span>${bu[k] ? ` · bugün ${bu[k]} kılındı` : ''}</small></div><button data-kgeri="${k}" class="small" ${bu[k] ? '' : 'disabled'} aria-label="${t} geri al">−1</button><button data-kil="${k}" class="primary" ${(K.borc[k] || 0) > 0 ? '' : 'disabled'}>Kıldım</button></div>`).join('');
  h += `</section><section><h2>Borcu düzenle</h2><form id="kform" class="zf"><div class="kgrid">${KV.map(([k, t]) => `<label>${t}<input type="number" min="0" max="99999" inputmode="numeric" id="kb-${k}" value="${K.borc[k] || 0}"></label>`).join('')}</div>
  <button class="primary">Kaydet</button></form>
  <form id="kgun" class="zf" style="margin-top:14px"><label>Gün olarak ekle (her vakte aynı sayı eklenir; örn. 1 yıl ≈ 354 gün)<input type="number" min="1" max="36500" inputmode="numeric" id="kgn" placeholder="Gün sayısı"></label><button class="small">Her vakte ekle</button></form>
  <p class="msg" style="margin-top:12px"><a href="#ajanda">Ajandada gör</a></p></section></div>`;
  return h
}

/* ---------- ajanda ---------- */
const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
function gunOzet(d) {
  const g = nmz()[d] || {}, kl = kaza().log[d] || {}, z = zSt().say, zs = zList().map(x => [x, (z[x.id] || {})[d] || 0]).filter(([, n]) => n > 0);
  const O = orucSt(); return { n: NV.filter(([k]) => g[k]).length, k: Object.values(kl).reduce((a, b) => a + b, 0), kl, zs, zt: zs.reduce((a, [, n]) => a + n, 0), o: O.gun[d] === 't' ? 'O' : O.klog[d] ? 'K' : O.gun[d] === 'b' ? '×' : '', h: kadinAcik() && hayizGunu(d) }
}
function ajandaView(arg) {
  const now = new Date(), m = /^(\d{4})-(\d{2})$/.exec(arg || ''), y = m ? +m[1] : now.getFullYear(), mo = m ? +m[2] - 1 : now.getMonth();
  const first = new Date(y, mo, 1), off = (first.getDay() + 6) % 7, nd = new Date(y, mo + 1, 0).getDate(), today = zDay();
  const sel = S.ajGun && S.ajGun.startsWith(`${y}-${String(mo + 1).padStart(2, '0')}`) ? S.ajGun : (y === now.getFullYear() && mo === now.getMonth() ? today : zDay(first));
  const pm = new Date(y, mo - 1, 1), nm = new Date(y, mo + 1, 1), ym = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  let h = topbar('#ana', 'Ana sayfa') + `<div class="wrap"><section><h2>Ajanda</h2><p class="sub">Kılınan namazlar, kaza namazları ve zikirler gün gün.</p>
  <div class="row ajnav"><a class="btnl" href="#ajanda-${ym(pm)}">←</a><b>${AYLAR[mo]} ${y}</b><a class="btnl" href="#ajanda-${ym(nm)}">→</a></div>
  <div class="ajg">${['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'].map(x => `<small>${x}</small>`).join('')}${'<span></span>'.repeat(off)}`;
  for (let i = 1; i <= nd; i++) {
    const d = zDay(new Date(y, mo, i)), o = gunOzet(d), fut = d > today;
    h += `<button data-ajg="${d}" class="${d === sel ? 'sel' : ''}${d === today ? ' bug' : ''}${fut ? ' fut' : ''}"><b>${i}</b>${o.n ? `<i class="${o.n === 5 ? 'tam' : ''}">${o.n}/5</i>` : ''}${o.k ? `<em>K${o.k}</em>` : ''}${o.zt ? '<u>Z</u>' : ''}${o.o ? `<u class="o">${o.o}</u>` : ''}${o.h ? '<u class="h">•</u>' : ''}</button>`
  }
  h += `</div><p class="msg ajlej"><i class="tam">5/5</i> kılınan vakit · <em>K</em> kaza · <u>Z</u> zikir · <u class="o">O</u> oruç${kadinAcik() ? ' · <u class="h">•</u> hayız' : ''}</p></section>`;
  const o = gunOzet(sel), [yy, mm, dd] = sel.split('-').map(Number), K = kaza(), past = sel < today;
  h += `<section><h2>${dd} ${AYLAR[mm - 1]} ${yy}</h2><h3 class="zg">Namazlar</h3>${sel > today ? '<p class="msg">Gelecek gün.</p>' : namazSatir(sel)}`;
  if (past) { const eksik = NV.filter(([k]) => !(nmz()[sel] || {})[k]); if (eksik.length) h += K.eklendi[sel] ? `<p class="msg">Kılınmayanlar kazaya eklendi (${K.eklendi[sel]}).</p>` : `<button id="ajkaza" class="small">Kılınmayan ${eksik.length} vakti kaza borcuna ekle</button>` }
  if (sel <= today) h += `<h3 class="zg">Oruç${ramazanMi(sel) ? ' (Ramazan)' : ''}</h3>${orucSatir(sel)}`;
  if (kadinAcik() && hayizGunu(sel)) h += `<p class="msg">Hayız günü.</p>`;
  h += `<h3 class="zg">Kaza</h3>${o.k ? `<p>${KV.filter(([k]) => o.kl[k]).map(([k, t]) => `${t}: <b>${o.kl[k]}</b>`).join(' · ')}</p>` : '<p class="msg">Kaza kılınmadı.</p>'}`;
  h += `<h3 class="zg">Zikirler</h3>${o.zs.length ? o.zs.map(([x, n]) => `<a class="card zc" href="#zikir-${esc(x.id)}"><div class="row"><b>${esc(x.ad)}</b><span class="msg">${n}${n >= x.gunluk ? ' ✓' : ` / ${x.gunluk}`}</span></div></a>`).join('') : '<p class="msg">Zikir yok.</p>'}</section></div>`;
  S.ajGun = sel; return h
}

/* ---------- rastgele âyet ve hadis ---------- */
const H7 = /(Buh[aâ]r[iî]|M[uü]slim|Eb[uû] ?D[aâ]v[uû]d|Tirmiz[iî]|Nes[aâ][iî]|[İI]bn[ -]?M[aâ]ce|Ahmed|M[aâ]lik|Muvatta)/i;
function rAyetSec() { if (!S.quran) return; const T = S.quran.surahs.reduce((t, x) => t + x.ayat, 0); let r = Math.floor(Math.random() * T); for (const x of S.quran.surahs) { if (r < x.ayat) { S.rAyet = { n: x.n, a: r + 1 }; return } r -= x.ayat } }
async function rHadisSec() {
  S.rHadis = { yuk: true }; render(true);
  try {
    list('riyaz'); for (let w = 0; w < 40 && !(S.meta.riyaz || (S.pass.riyaz && S.pass.riyaz.length)); w++) await new Promise(r => setTimeout(r, 250));
    for (let deneme = 0; deneme < 8; deneme++) {
      const M = S.meta.riyaz, N = M ? M.count : (S.pass.riyaz || []).length; if (!N) break;
      const i = Math.floor(Math.random() * N); if (M) await ensureChunk('riyaz', Math.floor(i / M.n));
      const sec = (S.pass.riyaz || [])[i]; if (!sec || !sec.text) continue;
      const P = sec.text.split(/\n+/).map(x => x.trim()).filter(x => /^\d+\s*[:.\-]?\s/.test(x) && x.length < 1600);
      const H = P.map(p => { const mm = /\(([^()]{3,80})\)\s*$/.exec(p); return mm && H7.test(mm[1]) ? { t: p.replace(/^\d+\s*[:.\-]?\s*/, '').replace(/\s*\([^()]{3,80}\)\s*$/, ''), k: mm[1], b: sec.title } : null }).filter(Boolean);
      if (H.length) { S.rHadis = H[Math.floor(Math.random() * H.length)]; render(true); return }
    }
    S.rHadis = { hata: 'Hadis bulunamadı, tekrar dene.' }
  } catch (e) { console.error(e); S.rHadis = { hata: 'Hadis yüklenemedi (internet gerekebilir).' } }
  render(true)
}
function ayetKart() {
  if (!S.rAyet) rAyetSec(); if (!S.rAyet) return `<div class="card">Yükleniyor…</div>`;
  const { n, a } = S.rAyet, D = qdata(n), su = S.quran.surahs[n - 1];
  if (!D) return `<div class="card rk"><h3>Âyet</h3><p class="msg">Yükleniyor…</p></div>`;
  const v = D[a - 1] || ['', '', '']; let s = a, e = a; while (s > 1 && D[s - 2] && D[s - 2][2] === v[2]) s--; while (D[e] && D[e][2] === v[2]) e++;
  const ayr = s === e ? `${a}` : `${s}-${e}`, ars = []; for (let i = s; i <= e; i++) ars.push(`${tecvid(D[i - 1][0])} <span class="an">${arDigits(i)}</span>`);
  return `<div class="card rk"><div class="row"><h3>Âyet</h3><span class="msg" style="margin-left:auto">${esc(su.t)} ${ayr}</span></div><p class="zar rka" dir="rtl" lang="ar">${ars.join(' ')}</p>
  <p class="okn"><small>Türkçe okunuşu</small>${esc(Array.from({ length: e - s + 1 }, (_, k) => D[s - 1 + k][1]).join(' '))}</p><p class="ml"><small>Diyanet İşleri meali</small>${esc(v[2])}</p>
  <div class="row"><button id="rayet" class="small">Başka âyet</button><a class="btnl" href="#kaynak-sure-${pad3(n)}" style="margin-left:auto">Sûreyi aç</a></div></div>`
}
function hadisKart() {
  const H = S.rHadis;
  if (!H || H.yuk) { if (!H) setTimeout(rHadisSec, 0); return `<div class="card rk"><h3>Hadis</h3><p class="msg">Yükleniyor…</p></div>` }
  if (H.hata) return `<div class="card rk"><h3>Hadis</h3><p class="msg">${esc(H.hata)}</p><button id="rhadis" class="small">Tekrar dene</button></div>`;
  return `<div class="card rk"><h3>Hadis</h3><p class="rht">${esc(H.t)}</p><p class="msg">(${esc(H.k)}) · Riyâzü's-Sâlihîn${H.b ? ', ' + esc(H.b) : ''}</p><button id="rhadis" class="small">Başka hadis</button></div>`
}
const rastgeleView = () => topbar('#ana', 'Ana sayfa') + `<div class="wrap"><section><h2>Rastgele âyet ve hadis</h2><p class="sub">Âyet: Arapça (tecvidli), Türkçe okunuş ve Diyanet meali. Hadis: Riyâzü's-Sâlihîn'den; Buhârî, Müslim, Ebû Dâvûd, Tirmizî, Nesâî, İbn Mâce ve Ahmed b. Hanbel rivayetleri.</p>${tjBar()}${ayetKart()}${hadisKart()}</section></div>`;

function mod2Bind(v) {
  $('#tjtog') && ($('#tjtog').onclick = () => { ls.set('halka-tecvid', !tjOn()); render(true) });
  document.querySelectorAll('[data-nmz]').forEach(el => el.onclick = () => { namazTik(el.dataset.gun, el.dataset.nmz); render(true) });
  $('#rayet') && ($('#rayet').onclick = () => { rAyetSec(); render(true) });
  $('#rhadis') && ($('#rhadis').onclick = () => rHadisSec());
  $('#qgor') && document.querySelectorAll('[data-qg]').forEach(el => el.onclick = () => { const G = qGor(); G[el.dataset.qg] = !G[el.dataset.qg]; ls.set('halka-qgor', G); render(true) });
  if (v === 'kaza') {
    const yaz = (k, d) => { const K = kaza(), t = zDay(), L = K.log[t] = K.log[t] || {}; if (d > 0 && !(K.borc[k] > 0)) return; if (d < 0 && !(L[k] > 0)) return; K.borc[k] = (K.borc[k] || 0) - d; L[k] = (L[k] || 0) + d; if (!L[k]) delete L[k]; ls.set('halka-kaza', K); render(true); if (d > 0) toast('Kaza kılındı ✓') };
    document.querySelectorAll('[data-kil]').forEach(el => el.onclick = () => yaz(el.dataset.kil, 1));
    document.querySelectorAll('[data-kgeri]').forEach(el => el.onclick = () => yaz(el.dataset.kgeri, -1));
    $('#kform').onsubmit = e => { e.preventDefault(); const K = kaza(); KV.forEach(([k]) => K.borc[k] = Math.max(0, Math.min(99999, parseInt($('#kb-' + k).value) || 0))); ls.set('halka-kaza', K); document.activeElement && document.activeElement.blur(); render(true); toast('Kaza borcu kaydedildi') };
    $('#kgun').onsubmit = e => { e.preventDefault(); const n = Math.max(0, Math.min(36500, parseInt($('#kgn').value) || 0)); if (!n) return; const K = kaza(); KV.forEach(([k]) => K.borc[k] = (K.borc[k] || 0) + n); ls.set('halka-kaza', K); document.activeElement && document.activeElement.blur(); render(true); toast(`Her vakte ${n} eklendi`) };
  }
  if (v === 'ajanda' || v.startsWith('ajanda-')) {
    document.querySelectorAll('[data-ajg]').forEach(el => el.onclick = () => { S.ajGun = el.dataset.ajg; render(true) });
    $('#ajkaza') && ($('#ajkaza').onclick = () => { const d = S.ajGun, eksik = NV.filter(([k]) => !(nmz()[d] || {})[k]), K = kaza(); eksik.forEach(([k]) => K.borc[k] = (K.borc[k] || 0) + 1); K.eklendi[d] = eksik.length; ls.set('halka-kaza', K); render(true); toast(`${eksik.length} vakit kaza borcuna eklendi`) });
  }
}
const qGor = () => ls.get('halka-qgor', null) || { okn: true, ml: true };

/* ---------- ortak yardımcılar (mod3) ---------- */
const dkey = d => zDay(d);
const gunEkle = (s, n) => { const [y, m, d] = s.split('-').map(Number); return dkey(new Date(y, m - 1, d + n)) };
const gunFark = (a, b) => Math.round((new Date(b + 'T12:00') - new Date(a + 'T12:00')) / 864e5);
function hicri(s) { try { const p = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { day: 'numeric', month: 'numeric' }).formatToParts(new Date(s + 'T12:00')); return { m: +p.find(x => x.type === 'month').value, d: +p.find(x => x.type === 'day').value } } catch (e) { return null } }
const ramazanMi = s => { const h = hicri(s); return !!h && h.m === 9 };
const tarihTr = s => { const [y, m, d] = s.split('-').map(Number); return `${d} ${AYLAR[m - 1]} ${y}` };
// vakitleri Date olarak (gün başı + HH:MM)
function vakitDate(s) { const [y, m, d] = s.split('-').map(Number); return vakitler(y, m, d).map(t => { const [h, mi] = t.split(':').map(Number); return new Date(y, m - 1, d, h, mi, 0, 0) }) }
// kerahat (yaklaşık): güneş doğduktan sonra 45 dk, öğleden önce 10 dk, akşamdan önce 45 dk
function kerahatler(s) { const V = vakitDate(s); return [[+V[1], +V[1] + 45 * 6e4, 'Güneş doğarken'], [+V[2] - 10 * 6e4, +V[2], 'Güneş tepedeyken'], [+V[4] - 45 * 6e4, +V[4], 'Güneş batarken']] }
function sonrakiVakit(now = Date.now()) { for (let g = 0; g < 2; g++) { const s = gunEkle(dkey(new Date()), g), V = vakitDate(s); for (let i = 0; i < 6; i++) if (+V[i] > now) return { ad: VAKIT[i], t: +V[i] } } return null }
function kerahatDurum(now = Date.now()) { for (let g = 0; g < 2; g++) for (const [a, b, ad] of kerahatler(gunEkle(dkey(new Date()), g))) { if (now >= a && now < b) return { simdi: true, a, b, ad }; if (a > now) return { simdi: false, a, b, ad } } return null }
const saatS = t => new Date(t).toTimeString().slice(0, 5);
const kalanS = ms => { const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' : '') + String(m).padStart(h ? 2 : 1, '0') + ':' + String(x).padStart(2, '0') };

/* ---------- panel / widget özellikleri ---------- */
const POZ = [['vakit', 'Sonraki namaz vakti ve kalan süre'], ['kerahat', 'Kerahat vakti'], ['ayet', 'Namazla ilgili âyet / hadis'], ['gorev', 'Günlük görevler']];
const pOpt = () => ({ vakit: true, kerahat: true, ayet: true, gorev: true, ...(ls.get('halka-panel', {}) || {}) });
// namazla ilgili âyetler (meal Diyanet verisinden okunur)
const NAMAZ_AYET = [[2, 45], [2, 153], [2, 238], [4, 103], [11, 114], [14, 40], [17, 78], [20, 14], [20, 132], [23, 2], [29, 45], [62, 9], [70, 23], [98, 5], [107, 5], [2, 3], [22, 77], [31, 17]];
function namazSoz(s = dkey(new Date())) {
  const n = Math.floor(new Date(s + 'T12:00') / 864e5), H = (ls.get('halka-vecize', []) || []).filter(x => x.y !== 'a' && /namaz/i.test(x.t));
  const havuz = [...NAMAZ_AYET.map(r => ({ r })), ...H.map(x => ({ h: x }))], p = havuz[n % havuz.length];
  if (p.h) return { t: p.h.t, k: p.h.k, tur: 'Hadîs-i şerîf' };
  const [su, ay] = p.r, D = qdata(su); if (!D) return { yuk: su };
  const sr = S.quran ? S.quran.surahs[su - 1].t : su; return { t: (D[ay - 1] || [])[2] || '', k: `${sr} ${ay}`, tur: 'Âyet-i kerîme' }
}
/* günlük görevler */
const gorevSt = () => { const g = ls.get('halka-gorev', null) || {}; g.list = g.list || []; g.done = g.done || {}; return g };
function gorevler(s = dkey(new Date())) {
  const G = gorevSt(), out = [], N = (nmz()[s] || {}), n = NV.filter(([k]) => N[k]).length;
  out.push({ t: 'Beş vakit namaz', d: `${n}/5`, ok: n === 5, href: '#ana' });
  for (const x of zList()) { if (!x.bas) continue; const gn = gunFark(x.bas, s) + 1; if (gn < 1 || gn > x.gun) continue; const v = ((zSt().say[x.id] || {})[s]) || 0; out.push({ t: x.ad, d: `${v}/${x.gunluk}`, ok: v >= x.gunluk, href: '#zikir-' + x.id }) }
  for (const x of G.list) out.push({ id: x.id, t: x.t, ok: (G.done[s] || []).includes(x.id) });
  return out
}
function panelHtml() {
  const O = pOpt(); let h = '';
  if (O.vakit) { const v = sonrakiVakit(); if (v) h += `<div class="pv"><span>${esc(sehir()[0])} · sıradaki</span><b>${v.ad} ${saatS(v.t)}</b><em id="pkalan" data-t="${v.t}">${kalanS(v.t - Date.now())}</em></div>` }
  if (O.kerahat) { const k = kerahatDurum(); if (k) h += `<p class="pk${k.simdi ? ' on' : ''}">${k.simdi ? `Şu an kerahat vakti (${esc(k.ad.toLowerCase())}) · ${saatS(k.b)}'e kadar` : `Sıradaki kerahat: ${saatS(k.a)}–${saatS(k.b)} (${esc(k.ad.toLowerCase())})`}</p>` }
  if (O.ayet) { const a = namazSoz(); h += a.yuk ? `<p class="pa msg">Yükleniyor…</p>` : `<p class="pa">“${esc(a.t)}”<small>${esc(a.tur)} · ${esc(a.k)}</small></p>` }
  if (O.gorev) { const G = gorevler(); h += `<div class="pg"><b>Günlük görevler</b>${G.map(x => x.id ? `<button class="pgi${x.ok ? ' ok' : ''}" data-gorev="${esc(x.id)}"><i>${x.ok ? '✓' : ''}</i>${esc(x.t)}</button>` : `<a class="pgi${x.ok ? ' ok' : ''}" href="${x.href}"><i>${x.ok ? '✓' : ''}</i>${esc(x.t)}<span>${esc(x.d)}</span></a>`).join('')}</div>` }
  return h ? `<section><div class="card panel">${h}<a class="msg pset" href="#ayarlar">Paneli düzenle</a></div></section>` : ''
}
let PTimer = null;
function panelSayac() { clearInterval(PTimer); PTimer = setInterval(() => { const e = document.getElementById('pkalan'); if (!e) { clearInterval(PTimer); return } const t = +e.dataset.t - Date.now(); if (t <= 0) { render(true); return } e.textContent = kalanS(t) }, 1000) }

/* ---------- Android ana ekran widget'ı ---------- */
let WGp = null, WGson = '', WGt = null;
function widgetYaz() {
  if (!isNative()) return; clearTimeout(WGt);
  WGt = setTimeout(async () => {
    try {
      const O = pOpt(), v = [], k = [], bugun = dkey(new Date());
      for (let g = 0; g < 30; g++) { const s = gunEkle(bugun, g), V = vakitDate(s); V.forEach((t, i) => v.push([+t, VAKIT[i]])); kerahatler(s).forEach(([a, b, ad]) => k.push([a, b, ad])) }
      const a = namazSoz(), G = gorevler();
      const data = JSON.stringify({ sehir: sehir()[0], opt: O, v, k, ayet: a.yuk ? '' : `“${a.t}” (${a.k})`, gorev: G.map(x => `${x.ok ? '✓' : '○'} ${x.t}${x.d ? ' ' + x.d : ''}`).join('\n') });
      if (data === WGson) return; const w = await capPlugin('HalkaWidget'); if (!w || !w.p) { S.wgDurum = 'Widget modülü yüklenemedi'; return }
      await w.p.set({ data }); WGson = data; S.wgDurum = 'Widget güncellendi: ' + new Date().toTimeString().slice(0, 5)
    } catch (e) { console.error('widget', e); S.wgDurum = 'Widget hatası: ' + (e.message || e) }
  }, 1500)
}

/* ---------- ezan duası ---------- */
const EZAN_DUA = { ar: 'اللَّهُمَّ رَبَّ هَذِهِ الدَّعْوَةِ التَّامَّةِ وَالصَّلَاةِ الْقَائِمَةِ آتِ مُحَمَّدًا الْوَسِيلَةَ وَالْفَضِيلَةَ وَابْعَثْهُ مَقَامًا مَحْمُودًا الَّذِي وَعَدْتَهُ', tr: "Allâhümme Rabbe hâzihi'd-da'veti't-tâmmeti ve's-salâti'l-kâimeti âti Muhammedeni'l-vesîlete ve'l-fadîlete ve'b'ashü makâmen mahmûdeni'llezî vaadteh.", ml: "Allah'ım! Ey bu eksiksiz davetin ve kılınacak namazın Rabbi! Muhammed'e vesîleyi ve fazileti ver. Onu, kendisine vaat ettiğin Makâm-ı Mahmûd'a ulaştır.", k: 'Buhârî, Ezân, 8' };
const ezanDuasiView = () => { const v = sonrakiVakit(); return topbar('#ana', 'Ana sayfa') + `<div class="wrap"><section class="zone"><p class="msg">${esc(sehir()[0])}${v ? ` · sıradaki: ${v.ad} ${saatS(v.t)}` : ''}</p><h2>Ezan duası</h2><p class="zar big1" dir="rtl" lang="ar">${esc(EZAN_DUA.ar)}</p><p class="okn" style="font-style:italic">${esc(EZAN_DUA.tr)}</p><p>${esc(EZAN_DUA.ml)}</p><p class="msg">(${esc(EZAN_DUA.k)})</p></section></div>` };

/* ---------- oruç ---------- */
const orucSt = () => { const o = ls.get('halka-oruc', null) || {}; o.gun = o.gun || {}; o.borc = o.borc || 0; o.klog = o.klog || {}; return o };
function orucIsaretle(s, durum) { const O = orucSt(), es = O.gun[s]; if (es === 'b' && durum !== 'b') O.borc = Math.max(0, O.borc - 1); if (durum === 'b' && es !== 'b') O.borc++; if (es === durum) delete O.gun[s]; else O.gun[s] = durum; ls.set('halka-oruc', O) }
const orucSatir = s => { const O = orucSt(), x = O.gun[s]; return `<div class="nmz o3"><button data-oruc="t" data-gun="${s}" class="${x === 't' ? 'on' : ''}">${x === 't' ? '✓ ' : ''}Tuttum</button><button data-oruc="b" data-gun="${s}" class="${x === 'b' ? 'on' : ''}">${x === 'b' ? '✓ ' : ''}Tutamadım (kazaya)</button><button data-okaza="${s}" class="${O.klog[s] ? 'on' : ''}">${O.klog[s] ? '✓ ' : ''}Kaza tuttum</button></div>` };
function orucView() {
  const O = orucSt(), s = dkey(new Date()), h = hicri(s), H = hayizSt();
  const ekl = H.list.reduce((t, p) => t + (p.ekl || 0), 0);
  return topbar('#ana', 'Ana sayfa') + `<div class="wrap"><section><h2>Oruç</h2><p class="sub">${ramazanMi(s) ? `Ramazan'ın ${h.d}. günü (Ümmü'l-Kurâ takvimine göre; Diyanet takvimiyle bir gün fark edebilir).` : 'Bugün için işaretle; ajandada gün gün görünür.'}</p>
  <h3 class="zg">Bugün</h3>${orucSatir(s)}
  <div class="card kzt" style="margin-top:16px"><b>${O.borc}</b><span>gün oruç kaza borcu</span></div>
  ${ekl ? `<p class="msg">Bunun ${ekl} günü kadın takviminden (Ramazan'a denk gelen hayız günleri) eklendi.</p>` : ''}
  <form id="oform" class="zf"><label>Kaza borcunu düzenle (gün)<input type="number" id="obrc" min="0" max="36500" inputmode="numeric" value="${O.borc}"></label><button class="small">Kaydet</button></form>
  <p class="msg" style="margin-top:12px">“Kaza tuttum” işaretlenince borç bir azalır. <a href="#ajanda">Ajandada gör</a></p></section></div>`
}

/* ---------- kadın takvimi (hayız) ---------- */
const hayizSt = () => { const h = ls.get('halka-hayiz', null) || {}; h.list = h.list || []; return h };
const kadinAcik = () => !!ls.get('halka-kadin', false);
const hayizGunu = s => hayizSt().list.some(p => s >= p.bas && s <= (p.bit || dkey(new Date())));
function hayizKapat(p) {
  // dönem kapanınca Ramazan'a denk gelen günler oruç kazasına eklenir (namazın kazası yoktur)
  let n = 0; for (let s = p.bas; s <= p.bit; s = gunEkle(s, 1)) if (ramazanMi(s)) n++;
  const O = orucSt(); O.borc = Math.max(0, O.borc - (p.ekl || 0) + n); ls.set('halka-oruc', O); p.ekl = n
}
function kadinView() {
  const H = hayizSt(), acik = H.list.find(p => !p.bit), bugun = dkey(new Date());
  let h = topbar('#ana', 'Ana sayfa') + `<div class="wrap"><section><h2>Kadın takvimi</h2><p class="sub">Sadece bu telefonda tutulur, kimseyle paylaşılmaz.</p>`;
  if (acik) { const g = gunFark(acik.bas, bugun) + 1; h += `<div class="card"><b>Hayız devam ediyor</b><p class="msg">${tarihTr(acik.bas)}'den beri · ${g}. gün</p><form id="hbit" class="zf"><label>Bitiş günü<input type="date" id="hbt" value="${bugun}" min="${acik.bas}" max="${bugun}"></label><button class="primary">Bitti</button></form></div>` }
  else h += `<form id="hbas" class="zf card"><label>Başlangıç günü<input type="date" id="hbs" value="${bugun}" max="${bugun}"></label><button class="primary">Hayız başladı</button></form>`;
  h += `<div class="card bilgi"><b>Bilgi</b><p>Hayız günlerinde kılınmayan namazların kazası yoktur; bu yüzden kaza namazlarına eklenmez. Tutulamayan Ramazan oruçları ise kaza edilir; dönem kapanınca Ramazan'a denk gelen günler oruç kaza borcuna otomatik eklenir.</p><p class="msg">Hanefî mezhebine göre hayız en az 3, en çok 10 gündür. Süre bunun dışındaysa ya da emin olamadığın bir durum varsa bir din görevlisine danış.</p></div>`;
  const L = [...H.list].sort((a, b) => b.bas.localeCompare(a.bas));
  if (L.length) h += `<h3 class="zg">Geçmiş</h3>` + L.map(p => { const g = gunFark(p.bas, p.bit || bugun) + 1; return `<div class="kz"><div><b>${tarihTr(p.bas)}${p.bit ? ' – ' + tarihTr(p.bit) : ''}</b><small>${g} gün${p.ekl ? ` · ${p.ekl} gün Ramazan orucu kazaya eklendi` : ''}${p.bit && (g < 3 || g > 10) ? ' · süre 3–10 gün dışında' : ''}</small></div><span></span><button class="small" data-hsil="${p.bas}">Sil</button></div>` }).join('');
  return h + `</section></div>`
}

/* ---------- zekât ---------- */
const ZK_ALAN = [['altin', 'Altın (24 ayar, gram)'], ['bilezik', 'Bilezik / takı (22 ayar, gram)'], ['gumus', 'Gümüş (gram)'], ['nakit', 'Nakit ve banka (TL)'], ['doviz', 'Döviz (TL karşılığı)'], ['alacak', 'Tahsili umulan alacaklar (TL)'], ['ticari', 'Ticaret malı (TL)'], ['borc', 'Borçlar (TL)'], ['fiyat', 'Gram altın fiyatı (TL)'], ['gfiyat', 'Gram gümüş fiyatı (TL)']];
function zekatHesap(Z) {
  const n = k => Math.max(0, parseFloat(String(Z[k] || '').replace(',', '.')) || 0), f = n('fiyat');
  const varlik = n('altin') * f + n('bilezik') * f * 0.916 + n('gumus') * n('gfiyat') + n('nakit') + n('doviz') + n('alacak') + n('ticari');
  const net = varlik - n('borc'), nisab = 80.18 * f;
  return { varlik, net, nisab, f, zekat: f && net >= nisab ? net * 0.025 : 0 }
}
const tl = x => x.toLocaleString('tr-TR', { maximumFractionDigits: 2 }) + ' TL';
function zekatView() {
  const Z = ls.get('halka-zekat', {}), R = zekatHesap(Z);
  return topbar('#ana', 'Ana sayfa') + `<div class="wrap"><section><h2>Zekât hesaplama</h2><p class="sub">Nisap: 80,18 gram altın değeri. Temel ihtiyaçlar ve borçlar düşüldükten sonra, üzerinden bir kamerî yıl geçen malın %2,5'i (40'ta 1).</p>
  <form id="zkform" class="zf"><div class="kgrid z2">${ZK_ALAN.map(([k, t]) => `<label>${t}<input type="number" step="any" min="0" inputmode="decimal" id="zk-${k}" value="${esc(Z[k] || '')}"></label>`).join('')}</div><button class="primary">Hesapla</button></form>
  ${R.f ? `<div class="card zsonuc"><div class="row"><span>Toplam varlık</span><b>${tl(R.varlik)}</b></div><div class="row"><span>Borçlar düşülünce</span><b>${tl(R.net)}</b></div><div class="row"><span>Nisap (80,18 g altın)</span><b>${tl(R.nisab)}</b></div><div class="row big"><span>Verilecek zekât</span><b>${R.zekat ? tl(R.zekat) : 'Nisaba ulaşmıyor'}</b></div></div>` : '<p class="msg">Hesap için gram altın fiyatını yaz.</p>'}
  <p class="msg">Kullanılan eşyalar, ev ve araç gibi temel ihtiyaçlar zekâta dahil edilmez. Bu hesap bilgi amaçlıdır; özel durumlar için bir din görevlisine danışabilirsin.</p></section></div>`
}

/* ---------- kıble pusulası ---------- */
const KABE = [21.4225, 39.8262];
function kibleAci(lat, lng) { const D = Math.PI / 180, f1 = lat * D, f2 = KABE[0] * D, dl = (KABE[1] - lng) * D; return (Math.atan2(Math.sin(dl), Math.cos(f1) * Math.tan(f2) - Math.sin(f1) * Math.cos(dl)) / D + 360) % 360 }
const YON = a => ['Kuzey', 'Kuzeydoğu', 'Doğu', 'Güneydoğu', 'Güney', 'Güneybatı', 'Batı', 'Kuzeybatı'][Math.round(a / 45) % 8];
function kibleView() {
  const K = S.konum || { ad: sehir()[0], lat: sehir()[1], lng: sehir()[2] }, a = kibleAci(K.lat, K.lng);
  return topbar('#ana', 'Ana sayfa') + `<div class="wrap"><section class="zone"><h2>Kıble yönü</h2><p class="msg">${esc(K.ad)} için kıble: <b>${Math.round(a)}°</b> (${YON(a)})</p>
  <div class="pusula" id="pusula" data-k="${a}"><div class="kadran" id="kadran"><span class="n">K</span><span class="e">D</span><span class="s">G</span><span class="w">B</span><i class="kok" style="transform:rotate(${a}deg)"><b></b></i></div><div class="ust"></div></div>
  <p id="pdurum" class="msg">Pusulayı başlatmak için dokun.</p>
  <div class="row" style="justify-content:center;gap:8px"><button id="pbas" class="primary">Pusulayı başlat</button><button id="pkonum" class="small">Konumumu kullan</button></div>
  <p class="msg" style="margin-top:12px">Telefonu düz tut, metal eşyalardan uzak dur. Yön şaşıyorsa telefonu havada 8 çizerek kalibre et. Yeşil ok kıbleyi gösterir; telefonun üst kenarı oka bakınca kıbleye dönmüş olursun.</p></section></div>`
}
let PUS = null;
function pusulaBasla() {
  const set = h => { const k = $('#kadran'); if (!k) { window.removeEventListener('deviceorientationabsolute', PUS); window.removeEventListener('deviceorientation', PUS); return } k.style.transform = `rotate(${-h}deg)`; const d = $('#pdurum'), a = +$('#pusula').dataset.k, fark = Math.abs(((a - h + 540) % 360) - 180); d.textContent = fark < 5 ? 'Kıbleye dönüksün ✓' : `Telefonun yönü ${Math.round(h)}° · kıble ${Math.round(a)}°`; $('#pusula').classList.toggle('tam', fark < 5) };
  PUS = e => { let h = null; if (e.webkitCompassHeading != null) h = e.webkitCompassHeading; else if (e.absolute && e.alpha != null) h = 360 - e.alpha; if (h != null) set(h) };
  const ekle = () => { if ('ondeviceorientationabsolute' in window) window.addEventListener('deviceorientationabsolute', PUS); else window.addEventListener('deviceorientation', PUS); $('#pdurum').textContent = 'Telefonu yavaşça çevir…' };
  if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) DeviceOrientationEvent.requestPermission().then(r => r === 'granted' ? ekle() : toast('Pusula izni verilmedi')).catch(() => toast('Pusula izni alınamadı'));
  else ekle()
}

/* ---------- sohbet konuları ---------- */
const SOHBET0 = ['İhlâs: ameli sadece Allah rızası için yapmak', 'Namazda huşû nasıl artırılır?', 'Sabır ve şükür', 'Tevekkül ile tedbir arasındaki denge', 'Anne babaya iyilik', 'Komşu hakkı', 'Kul hakkı ve helalleşme', 'Gıybet ve dil âfetleri', 'Tövbe ve istiğfar', 'Ölümü hatırlamak ve hazırlık', 'Peygamberimizin (s.a.v.) ahlâkı', 'Sıla-i rahim: akrabayı ziyaret', 'Helal kazanç', 'İsrâf ve kanaat', 'Emanete riayet ve sözünde durmak', 'Kur\'an okumanın âdâbı', 'Zikir ve kalbin huzuru', 'Dua etmenin âdâbı', 'Kibir ve tevazu', 'Haset ve kıskançlık', 'Affetmek ve öfkeyi yenmek', 'Gençlik ve vaktin kıymeti', 'İlim öğrenmenin fazileti', 'Sadaka ve infak', 'Zekâtın hikmeti', 'Orucun insana kazandırdıkları', 'Hac ve umrenin mânâsı', 'Cuma gününün önemi', 'Ahiret inancının hayata etkisi', 'Kader ve insanın sorumluluğu', 'Güzel ahlâk ve tebessüm', 'Yetim ve muhtaç gözetmek', 'Aile içinde merhamet', 'Çocuk terbiyesi', 'Arkadaş seçimi', 'Doğruluk ve yalandan sakınma', 'Haramdan sakınma (takvâ)', 'Selamlaşmanın âdâbı', 'Misafirlik âdâbı', 'Hastayı ziyaret'];
function sohbetListe() { const D = S.sohbet || ls.get('halka-sohbet', {}) || {}; return Object.entries(D).filter(([k, v]) => k.startsWith('k_') && v && v.t).map(([k, v]) => ({ id: k.slice(2), ...v })).sort((a, b) => (b.at || 0) - (a.at || 0)) }
function sohbetView() {
  const L = sohbetListe(), havuz = [...SOHBET0, ...L.filter(x => !x.done).map(x => x.t)];
  if (S.sKonu == null || !havuz.includes(S.sKonu)) S.sKonu = havuz[Math.floor(Math.random() * havuz.length)];
  return topbar('#ana', 'Ana sayfa') + `<div class="wrap"><section><h2>Sohbet</h2><p class="sub">${S.gid && !S.demo ? 'Halkanın konuları; eklediğin konu herkeste görünür.' : 'Konular bu telefonda tutulur.'}</p>
  <div class="card skonu"><small>Bugünün konusu</small><b>${esc(S.sKonu)}</b><button id="sbaska" class="small">Başka konu</button></div>
  <form id="sform" class="zf"><label>Konu ekle<input type="text" id="sekle" maxlength="140" placeholder="Örn. Sabrın çeşitleri"></label><button class="primary">Ekle</button></form>
  ${L.length ? `<h3 class="zg">Eklenen konular</h3>` + L.map(x => `<div class="kz"><div><b${x.done ? ' style="text-decoration:line-through;opacity:.6"' : ''}>${esc(x.t)}</b><small>${esc(x.by || '')}</small></div><button class="small" data-sdone="${esc(x.id)}">${x.done ? 'Geri al' : 'Konuşuldu'}</button><button class="small" data-ssil="${esc(x.id)}">Sil</button></div>`).join('') : ''}</section></div>`
}
async function sohbetYaz(patch) {
  if (S.gid && !S.demo && S.fs) { const { setDoc } = S.fs; S.sohbet = { ...(S.sohbet || {}), ...patch }; for (const k in patch) if (patch[k] === null) delete S.sohbet[k]; render(true); enqueue(() => setDoc(gdoc('sessions', '_sohbet'), Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, v === null ? S.fs.deleteField() : v])), { merge: true })) }
  else { const D = ls.get('halka-sohbet', {}) || {}; for (const k in patch) { if (patch[k] === null) delete D[k]; else D[k] = patch[k] } ls.set('halka-sohbet', D); render(true) }
}

/* ---------- halka zikri (ortak sayaç) ---------- */
const hzListe = () => { const D = S.hz || {}; return Object.entries(D).filter(([k, v]) => k.startsWith('z_') && v && v.ad).map(([k, v]) => { const id = k.slice(2); return { id, ...v, top: (Number(D['c_' + id]) || 0) + (HZbek[id] || 0), kisi: D['p_' + id] || {} } }).sort((a, b) => (a.at || 0) - (b.at || 0)) };
const HZbek = {}; let HZt = null;
function hzFlush() {
  clearTimeout(HZt); HZt = setTimeout(() => {
    const ids = Object.keys(HZbek).filter(k => HZbek[k]); if (!ids.length || !S.fs) return; const { setDoc, increment } = S.fs, patch = {}, uid = S.user.uid;
    for (const id of ids) { const n = HZbek[id]; patch['c_' + id] = increment(n); patch['p_' + id] = { [uid]: increment(n) }; S.hz['c_' + id] = (Number(S.hz['c_' + id]) || 0) + n; const p = S.hz['p_' + id] = { ...(S.hz['p_' + id] || {}) }; p[uid] = (Number(p[uid]) || 0) + n; HZbek[id] = 0 }
    enqueue(() => setDoc(gdoc('sessions', '_zikir'), patch, { merge: true }))
  }, 1500)
}
function hzBolum() {
  if (!S.gid || S.demo) return ''; const L = hzListe();
  let h = `<h3 class="zg">Halka zikirleri</h3><p class="msg">Herkesin okuduğu toplanır.</p>` + (L.length ? L.map(x => `<a class="card zc" href="#hzikir-${esc(x.id)}"><div class="row"><b>${esc(x.ad)}</b><span class="msg">${x.top.toLocaleString('tr-TR')}${x.hedef ? ' / ' + Number(x.hedef).toLocaleString('tr-TR') : ''}</span></div>${x.hedef ? zBar(x.top, x.hedef) : ''}</a>`).join('') : '<p class="msg">Henüz halka zikri yok.</p>');
  if (isAdmin()) h += `<form id="hzform" class="zf"><div class="row"><label>Halka zikri adı<input type="text" id="hzad" maxlength="60" placeholder="Örn. Ramazan salavatı" required></label><label>Hedef<input type="number" id="hzhd" min="0" max="100000000" inputmode="numeric" placeholder="10000"></label></div><button class="small">Halka zikri başlat</button></form>`;
  return h
}
function hzOne(id) {
  const x = hzListe().find(q => q.id === id); if (!x) return topbar('#zikir', 'Zikirmatik') + `<div class="wrap"><div class="empty">Halka zikri bulunamadı.</div></div>`;
  const ben = Number(x.kisi[S.user.uid] || 0) + (HZbek[id] || 0), ad = uid => { const m = (S.members || []).find(q => q.id === uid); return m ? m.name || m.email : 'Üye' };
  return topbar('#zikir', 'Zikirmatik') + `<div class="wrap"><section class="zone"><h2>${esc(x.ad)}</h2><p class="msg">Halka zikri · herkesin okuduğu toplanır</p>
  <button id="hztap" class="ztap"><b id="hzn">${x.top.toLocaleString('tr-TR')}</b><small>${x.hedef ? '/ ' + Number(x.hedef).toLocaleString('tr-TR') : 'toplam'}</small></button>
  <p>Senin katkın: <b id="hzben">${ben.toLocaleString('tr-TR')}</b></p>${x.hedef ? zBar(x.top, x.hedef) : ''}
  <div class="zst">${Object.entries(x.kisi).sort((a, b) => b[1] - a[1]).map(([u, n]) => `<div><span>${esc(ad(u))}</span><b>${Number(n).toLocaleString('tr-TR')}</b></div>`).join('')}</div>
  ${isAdmin() ? `<div class="row zbtn"><button id="hzsil" class="small">Halka zikrini kaldır</button></div>` : ''}</section></div>`
}

/* ---------- istatistik (sadece sahip) ---------- */
async function istatYukle() {
  if (!S.fs || !isOwner()) return; S.istat = { yuk: true }; render(true);
  try {
    const { collection, getDocs, getDoc, doc, db } = { ...S.fs, db: S.fs.db }, G = await getDocs(collection(db, 'groups')), U = await getDocs(collection(db, 'users'));
    const us = U.docs.map(d => d.data()), rows = [];
    for (const g of G.docs) {
      const x = g.data(), uy = us.filter(u => u.group === g.id), ek = (x.people || []).filter(n => !uy.some(u => (u.name || '') === n));
      let z = 0, zl = []; try { const d = await getDoc(doc(db, 'groups', g.id, 'sessions', '_zikir')); if (d.exists()) { const D = d.data(); for (const k in D) if (k.startsWith('c_')) { const n = Number(D[k]) || 0; z += n; const zz = D['z_' + k.slice(2)]; zl.push([zz ? zz.ad : '?', n]) } } } catch (e) { }
      rows.push({ ad: x.name || 'Halka', email: x.email || '', hesap: uy.length, ek: ek.length, z, zl })
    }
    S.istat = { rows, halka: rows.length, hesap: us.length, ek: rows.reduce((t, r) => t + r.ek, 0), z: rows.reduce((t, r) => t + r.z, 0), at: Date.now() }
  } catch (e) { console.error(e); S.istat = { hata: 'İstatistik okunamadı: ' + (e.code || e.message) } }
  render(true)
}
function istatView() {
  if (!isOwner()) return topbar('#ana', 'Ana sayfa') + `<div class="wrap"><div class="empty">Bu sayfa sadece uygulama sahibine açık.</div></div>`;
  const I = S.istat; if (!I) { setTimeout(istatYukle, 0); return topbar('#ana', 'Ana sayfa') + `<div class="wrap"><p class="msg">Yükleniyor…</p></div>` }
  let h = topbar('#ana', 'Ana sayfa') + `<div class="wrap"><section><h2>İstatistik</h2>`;
  if (I.yuk) return h + `<p class="msg">Yükleniyor…</p></section></div>`; if (I.hata) return h + `<p class="msg">${esc(I.hata)}</p><button id="iyenile" class="small">Tekrar dene</button></section></div>`;
  h += `<div class="istat"><div><b>${I.halka}</b><span>halka</span></div><div><b>${I.hesap + I.ek}</b><span>kişi</span></div><div><b>${I.z.toLocaleString('tr-TR')}</b><span>halka zikri</span></div></div><p class="msg">${I.hesap} hesaplı kişi + ${I.ek} isimle eklenen kişi</p>`;
  h += I.rows.map(r => `<div class="card"><div class="row"><b>${esc(r.ad)}</b><span class="msg" style="margin-left:auto">${r.hesap + r.ek} kişi</span></div><p class="msg">${esc(r.email)} · ${r.hesap} hesap${r.ek ? ` + ${r.ek} isim` : ''}</p>${r.zl.length ? r.zl.map(([a, n]) => `<p class="msg">${esc(a)}: <b>${n.toLocaleString('tr-TR')}</b></p>`).join('') : ''}</div>`).join('');
  return h + `<button id="iyenile" class="small">Yenile</button></section></div>`
}

/* ---------- Kur'an (sadece Arapça) ---------- */
function mushafView(n) {
  const su = S.quran && S.quran.surahs[n - 1]; if (!su) return topbar('#mushaf', 'Sûreler') + `<div class="wrap"><div class="empty">Sûre bulunamadı.</div></div>`;
  ls.set('halka-son-mushaf', n); const D = qdata(n);
  let h = topbar('#mushaf', 'Sûreler') + `<div class="wrap"><section class="mushaf"><h2 class="msb" lang="ar">${esc(su.ar)}</h2><p class="msg" style="text-align:center">${esc(su.t)} · ${su.ayat} âyet · ${esc(su.yer)}</p>${tjBar()}`;
  if (!D) return h + `<p class="msg">Yükleniyor…</p></section></div>`;
  if (n !== 1 && n !== 9) h += `<p class="besmele" dir="rtl" lang="ar">بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ</p>`;
  h += `<div class="msm" dir="rtl" lang="ar">${D.map((v, i) => `${tecvid(v[0])} <span class="an">${arDigits(i + 1)}</span>`).join(' ')}</div>`;
  h += `<div class="row" style="justify-content:space-between;margin-top:16px">${n < 114 ? `<a class="btnl" href="#mushaf-${n + 1}">← ${esc(S.quran.surahs[n].t)}</a>` : '<span></span>'}${n > 1 ? `<a class="btnl" href="#mushaf-${n - 1}">${esc(S.quran.surahs[n - 2].t)} →</a>` : ''}</div>`;
  return h + `</section></div>`
}
function mushafListe() {
  if (!S.quran) return topbar('#ana', 'Ana sayfa') + `<div class="wrap"><p class="msg">Yükleniyor…</p></div>`;
  const son = ls.get('halka-son-mushaf', 0), ss = son && S.quran.surahs[son - 1];
  return topbar('#ana', 'Ana sayfa') + `<div class="qhero"><div class="wrap"><p class="qb" lang="ar">القرآن الكريم</p><h2>Kur'an-ı Kerim (Arapça)</h2><p>Sadece Arapça Mushaf yazısı, isteğe bağlı tecvid renkleriyle.</p><div class="row">${ss ? `<a class="qbtn" href="#mushaf-${son}">Kaldığın yer: ${esc(ss.t)}</a>` : ''}<a class="qbtn" href="#kuran">Okunuş ve mealli</a></div></div></div><div class="wrap"><section><input type="text" id="mfilter" placeholder="Sûre ara (ad ya da numara)">${S.quran.surahs.map(x => `<a class="srow" data-ms="${esc((x.n + ' ' + x.t).toLocaleLowerCase('tr'))}" href="#mushaf-${x.n}"><span class="num"><i>${x.n}</i></span><span><b>${esc(x.t)}</b><small><em class="${/Med/i.test(x.yer) ? 'med' : 'mek'}">${esc(x.yer)}</em> ${x.ayat} âyet</small></span><span class="arn" lang="ar">${esc(x.ar)}</span></a>`).join('')}</section></div>`
}

/* ---------- ayarlar ---------- */
function ayarlarView() {
  const O = pOpt(), em = ezanMode();
  return topbar('#ana', 'Ana sayfa') + `<div class="wrap"><section><h2>Ayarlar</h2>
  <h3 class="zg">Panel ve ana ekran widget'ı</h3><p class="msg">Seçtiklerin ana sayfadaki panelde${isNative() ? ' ve telefonun ana ekranına eklediğin “Okuma Halkası” widget\'ında' : ''} görünür.</p>
  <div class="toggles">${POZ.map(([k, t]) => `<button class="tg${O[k] ? ' on' : ''}" data-popt="${k}">${O[k] ? '✓ ' : ''}${t}</button>`).join('')}</div>
  ${isNative() ? `<p class="msg">${esc(S.wgDurum || 'Widget henüz güncellenmedi')}</p><p class="msg">Widget eklemek için: ana ekranda boş bir yere basılı tut → Widget'lar → Okuma Halkası.</p>` : ''}
  <h3 class="zg">Kendi görevlerin</h3><p class="msg">Her gün yeniden işaretlenir.</p>${gorevSt().list.map(x => `<div class="kz"><div><b>${esc(x.t)}</b></div><span></span><button class="small" data-gsil="${esc(x.id)}">Sil</button></div>`).join('')}
  <form id="gform" class="zf"><label>Görev ekle<input type="text" id="gekle" maxlength="60" placeholder="Örn. 1 sayfa Kur'an"></label><button class="small">Ekle</button></form>
  ${isNative() ? `<h3 class="zg">Ezan vakti bildirimi</h3><div class="seg ezan">${[['ezan', 'Ezan sesiyle'], ['acik', 'Normal ses'], ['kapali', 'Kapalı']].map(([k, t]) => `<button data-ezan="${k}" class="${em === k ? 'on' : ''}">${t}</button>`).join('')}</div><p class="msg">Bildirimde ezan duası yazar; dokununca ezan duası sayfası açılır.</p>` : ''}
  <h3 class="zg">Kadın takvimi</h3><div class="toggles"><button class="tg${kadinAcik() ? ' on' : ''}" id="kadintog">${kadinAcik() ? '✓ ' : ''}Ana sayfada göster</button></div>
  </section></div>`
}

function mod3Bind(v) {
  if (v === 'ana') panelSayac();
  document.querySelectorAll('[data-gorev]').forEach(el => el.onclick = () => { const G = gorevSt(), s = dkey(new Date()), L = G.done[s] = G.done[s] || [], i = L.indexOf(el.dataset.gorev); i < 0 ? L.push(el.dataset.gorev) : L.splice(i, 1); for (const k in G.done) if (k < gunEkle(s, -60)) delete G.done[k]; ls.set('halka-gorev', G); render(true) });
  document.querySelectorAll('[data-oruc]').forEach(el => el.onclick = () => { orucIsaretle(el.dataset.gun, el.dataset.oruc); render(true) });
  document.querySelectorAll('[data-okaza]').forEach(el => el.onclick = () => { const O = orucSt(), s = el.dataset.okaza; if (O.klog[s]) { delete O.klog[s]; O.borc++ } else { if (O.borc <= 0) { toast('Oruç kaza borcu yok'); return } O.klog[s] = 1; O.borc-- } ls.set('halka-oruc', O); render(true) });
  if (v === 'oruc') $('#oform').onsubmit = e => { e.preventDefault(); const O = orucSt(); O.borc = Math.max(0, Math.min(36500, parseInt($('#obrc').value) || 0)); ls.set('halka-oruc', O); document.activeElement && document.activeElement.blur(); render(true); toast('Kaydedildi') };
  if (v === 'kadin') {
    $('#hbas') && ($('#hbas').onsubmit = e => { e.preventDefault(); const s = $('#hbs').value; if (!s) return; const H = hayizSt(); if (H.list.some(p => !p.bit)) return; H.list.push({ bas: s, bit: null }); ls.set('halka-hayiz', H); render(true) });
    $('#hbit') && ($('#hbit').onsubmit = e => { e.preventDefault(); const H = hayizSt(), p = H.list.find(q => !q.bit), s = $('#hbt').value; if (!p || !s || s < p.bas) return; p.bit = s; hayizKapat(p); ls.set('halka-hayiz', H); render(true); toast(p.ekl ? `${p.ekl} gün Ramazan orucu kazaya eklendi` : 'Kaydedildi') });
    document.querySelectorAll('[data-hsil]').forEach(el => el.onclick = () => { if (!confirmTwice(`[data-hsil="${el.dataset.hsil}"]`)) return; const H = hayizSt(), p = H.list.find(q => q.bas === el.dataset.hsil); if (p && p.ekl) { const O = orucSt(); O.borc = Math.max(0, O.borc - p.ekl); ls.set('halka-oruc', O) } H.list = H.list.filter(q => q !== p); ls.set('halka-hayiz', H); render(true) });
  }
  if (v === 'zekat') $('#zkform').onsubmit = e => { e.preventDefault(); const Z = {}; ZK_ALAN.forEach(([k]) => Z[k] = $('#zk-' + k).value); ls.set('halka-zekat', Z); document.activeElement && document.activeElement.blur(); render(true) };
  if (v === 'kible') {
    $('#pbas').onclick = () => pusulaBasla();
    $('#pkonum').onclick = () => { if (!navigator.geolocation) { toast('Konum desteklenmiyor'); return } navigator.geolocation.getCurrentPosition(p => { S.konum = { ad: 'Bulunduğun konum', lat: p.coords.latitude, lng: p.coords.longitude }; render(true) }, () => toast('Konum alınamadı; şehir seçimine göre gösteriliyor.'), { timeout: 15000 }) };
  }
  if (v === 'sohbet') {
    $('#sbaska').onclick = () => { S.sKonu = null; render(true) };
    $('#sform').onsubmit = e => { e.preventDefault(); const t = $('#sekle').value.trim().slice(0, 140); if (!t) return; const id = Date.now().toString(36); $('#sekle').value = ''; document.activeElement && document.activeElement.blur(); sohbetYaz({ ['k_' + id]: { t, by: me() || '', at: Date.now(), done: false } }) };
    document.querySelectorAll('[data-sdone]').forEach(el => el.onclick = () => { const x = sohbetListe().find(q => q.id === el.dataset.sdone); if (x) sohbetYaz({ ['k_' + x.id]: { t: x.t, by: x.by || '', at: x.at || 0, done: !x.done } }) });
    document.querySelectorAll('[data-ssil]').forEach(el => el.onclick = () => { if (!confirmTwice(`[data-ssil="${el.dataset.ssil}"]`)) return; sohbetYaz({ ['k_' + el.dataset.ssil]: null }) });
  }
  if (v === 'istatistik') $('#iyenile') && ($('#iyenile').onclick = () => istatYukle());
  if (v === 'ayarlar') {
    document.querySelectorAll('[data-popt]').forEach(el => el.onclick = () => { const O = pOpt(); O[el.dataset.popt] = !O[el.dataset.popt]; ls.set('halka-panel', O); render(true) });
    $('#gform').onsubmit = e => { e.preventDefault(); const t = $('#gekle').value.trim().slice(0, 60); if (!t) return; const G = gorevSt(); G.list.push({ id: Date.now().toString(36), t }); ls.set('halka-gorev', G); render(true) };
    document.querySelectorAll('[data-gsil]').forEach(el => el.onclick = () => { const G = gorevSt(); G.list = G.list.filter(x => x.id !== el.dataset.gsil); ls.set('halka-gorev', G); render(true) });
    $('#kadintog').onclick = () => { ls.set('halka-kadin', !kadinAcik()); render(true) };
  }
  if (v === 'mushaf') { const f = $('#mfilter'); f && (f.oninput = () => { const q = f.value.toLocaleLowerCase('tr').trim(); document.querySelectorAll('[data-ms]').forEach(a => a.style.display = !q || a.dataset.ms.includes(q) ? '' : 'none') }) }
  if (v === 'zikir' && $('#hzform')) $('#hzform').onsubmit = e => { e.preventDefault(); const ad = $('#hzad').value.trim().slice(0, 60); if (!ad) return; const hd = Math.max(0, parseInt($('#hzhd').value) || 0), id = Date.now().toString(36), { setDoc } = S.fs; S.hz = { ...(S.hz || {}), ['z_' + id]: { ad, hedef: hd, at: Date.now() } }; render(true); enqueue(() => setDoc(gdoc('sessions', '_zikir'), { ['z_' + id]: { ad, hedef: hd, at: Date.now() } }, { merge: true })) };
  if (v.startsWith('hzikir-')) {
    const id = v.slice(7);
    $('#hztap') && ($('#hztap').onclick = () => { HZbek[id] = (HZbek[id] || 0) + 1; vib(20); const x = hzListe().find(q => q.id === id); if (x) { $('#hzn').textContent = x.top.toLocaleString('tr-TR'); $('#hzben').textContent = (Number(x.kisi[S.user.uid] || 0) + HZbek[id]).toLocaleString('tr-TR') } hzFlush() });
    $('#hzsil') && ($('#hzsil').onclick = () => { if (!confirmTwice('#hzsil')) return; const { setDoc, deleteField } = S.fs; enqueue(() => setDoc(gdoc('sessions', '_zikir'), { ['z_' + id]: deleteField(), ['c_' + id]: deleteField(), ['p_' + id]: deleteField() }, { merge: true })); delete S.hz['z_' + id]; location.hash = '#zikir' });
  }
}

/* ---------- zikirmatik (sadece bu telefonda) ---------- */
const EBC = { 'ا': 1, 'أ': 1, 'إ': 1, 'آ': 1, 'ء': 1, 'ٱ': 1, 'ب': 2, 'ج': 3, 'د': 4, 'ه': 5, 'ة': 5, 'و': 6, 'ؤ': 6, 'ز': 7, 'ح': 8, 'ط': 9, 'ي': 10, 'ى': 10, 'ئ': 10, 'ك': 20, 'ل': 30, 'م': 40, 'ن': 50, 'س': 60, 'ع': 70, 'ف': 80, 'ص': 90, 'ق': 100, 'ر': 200, 'ش': 300, 'ت': 400, 'ث': 500, 'خ': 600, 'ذ': 700, 'ض': 800, 'ظ': 900, 'غ': 1000 };
const ebced = s => [...String(s || '')].reduce((t, c) => t + (EBC[c] || 0), 0);
const ebcedAd = s => ebced(String(s || '').replace(/[\u064B-\u0652\u0670]/g, '').trim().replace(/^يا\s+/, '')); // baştaki “yâ” sayılmaz
// e: ebced hesabına giren yazılış (harekesiz). n verilmişse adet sabittir.
const ZK0 = [
  { id: 'salavat', g: 'Salavât', ad: 'Salavât-ı Şerîfe', ar: 'اللَّهُمَّ صَلِّ عَلَى سَيِّدِنَا مُحَمَّدٍ وَعَلَى آلِ سَيِّدِنَا مُحَمَّدٍ', tr: 'Allâhümme salli alâ seyyidinâ Muhammedin ve alâ âli seyyidinâ Muhammed', n: 100 },
  { id: 'fatih', g: 'Salavât', ad: "Salâtü'l-Fâtih", ar: 'اللَّهُمَّ صَلِّ عَلَى سَيِّدِنَا مُحَمَّدٍ الْفَاتِحِ لِمَا أُغْلِقَ وَالْخَاتِمِ لِمَا سَبَقَ نَاصِرِ الْحَقِّ بِالْحَقِّ وَالْهَادِي إِلَى صِرَاطِكَ الْمُسْتَقِيمِ وَعَلَى آلِهِ حَقَّ قَدْرِهِ وَمِقْدَارِهِ الْعَظِيمِ', tr: "Allâhümme salli alâ seyyidinâ Muhammedini'l-fâtihi limâ uğlika ve'l-hâtimi limâ sebaka nâsıri'l-hakkı bi'l-hakkı ve'l-hâdî ilâ sırâtıke'l-müstakîm ve alâ âlihî hakka kadrihî ve mikdârihi'l-azîm", n: 100 },
  { id: 'celal', g: 'İsm-i Âzam', ad: 'Allah (İsm-i Celâl)', ar: 'اللَّه', e: 'الله', tr: 'Allah' },
  { id: 'hayy', g: 'İsm-i Âzam', ad: 'Yâ Hayy', ar: 'يَا حَيُّ', e: 'حي', tr: 'Yâ Hayy' },
  { id: 'kayyum', g: 'İsm-i Âzam', ad: 'Yâ Kayyûm', ar: 'يَا قَيُّومُ', e: 'قيوم', tr: 'Yâ Kayyûm' },
  { id: 'latif', g: 'Esmâ-ül Hüsnâ', ad: 'Yâ Latîf', ar: 'يَا لَطِيفُ', e: 'لطيف', tr: 'Yâ Latîf' },
  { id: 'fettah', g: 'Esmâ-ül Hüsnâ', ad: 'Yâ Fettâh', ar: 'يَا فَتَّاحُ', e: 'فتاح', tr: 'Yâ Fettâh' },
  { id: 'rezzak', g: 'Esmâ-ül Hüsnâ', ad: 'Yâ Rezzâk', ar: 'يَا رَزَّاقُ', e: 'رزاق', tr: 'Yâ Rezzâk' },
  { id: 'vedud', g: 'Esmâ-ül Hüsnâ', ad: 'Yâ Vedûd', ar: 'يَا وَدُودُ', e: 'ودود', tr: 'Yâ Vedûd' },
  { id: 'rahman', g: 'Esmâ-ül Hüsnâ', ad: 'Yâ Rahmân', ar: 'يَا رَحْمَٰنُ', e: 'رحمن', tr: 'Yâ Rahmân' },
  { id: 'rahim', g: 'Esmâ-ül Hüsnâ', ad: 'Yâ Rahîm', ar: 'يَا رَحِيمُ', e: 'رحيم', tr: 'Yâ Rahîm' },
  { id: 'kerim', g: 'Esmâ-ül Hüsnâ', ad: 'Yâ Kerîm', ar: 'يَا كَرِيمُ', e: 'كريم', tr: 'Yâ Kerîm' },
  { id: 'selam', g: 'Esmâ-ül Hüsnâ', ad: 'Yâ Selâm', ar: 'يَا سَلَامُ', e: 'سلام', tr: 'Yâ Selâm' },
  { id: 'hafiz', g: 'Esmâ-ül Hüsnâ', ad: 'Yâ Hafîz', ar: 'يَا حَفِيظُ', e: 'حفيظ', tr: 'Yâ Hafîz' },
  { id: 'safi', g: 'Esmâ-ül Hüsnâ', ad: 'Yâ Şâfî', ar: 'يَا شَافِي', e: 'شافي', tr: 'Yâ Şâfî' },
  { id: 'mucib', g: 'Esmâ-ül Hüsnâ', ad: 'Yâ Mucîb', ar: 'يَا مُجِيبُ', e: 'مجيب', tr: 'Yâ Mucîb' },
  { id: 'nur', g: 'Esmâ-ül Hüsnâ', ad: 'Yâ Nûr', ar: 'يَا نُورُ', e: 'نور', tr: 'Yâ Nûr' },
  { id: 'sabur', g: 'Esmâ-ül Hüsnâ', ad: 'Yâ Sabûr', ar: 'يَا صَبُورُ', e: 'صبور', tr: 'Yâ Sabûr' },
  { id: 'gaffar', g: 'Esmâ-ül Hüsnâ', ad: 'Yâ Gaffâr', ar: 'يَا غَفَّارُ', e: 'غفار', tr: 'Yâ Gaffâr' },
  { id: 'tevhid', g: 'Diğer', ad: 'Kelime-i Tevhîd', ar: 'لَا إِلَٰهَ إِلَّا اللَّهُ', e: 'لا اله الا الله', tr: 'Lâ ilâhe illallah' },
  { id: 'istigfar', g: 'Diğer', ad: 'İstiğfâr', ar: 'أَسْتَغْفِرُ اللَّهَ', tr: 'Estağfirullah', n: 100 },
  { id: 'subhan', g: 'Tesbîhât', ad: 'Sübhânallah', ar: 'سُبْحَانَ اللَّهِ', tr: 'Sübhânallah', n: 33 },
  { id: 'hamd', g: 'Tesbîhât', ad: 'Elhamdülillah', ar: 'الْحَمْدُ لِلَّهِ', tr: 'Elhamdülillah', n: 33 },
  { id: 'tekbir', g: 'Tesbîhât', ad: 'Allâhu Ekber', ar: 'اللَّهُ أَكْبَرُ', tr: 'Allâhu ekber', n: 33 }
];
const ZGUN = 40;
const vib = ms => { try { if (isNative()) { capPlugin('Haptics').then(w => w && w.p && w.p.vibrate({ duration: ms })).catch(() => { }) } else if (navigator.vibrate) navigator.vibrate(ms) } catch (e) { } };
const zDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const zSt = () => { const z = ls.get('halka-zikir', null) || {}; z.ayar = z.ayar || {}; z.ozel = z.ozel || []; z.say = z.say || {}; z.gizli = z.gizli || []; return z };
const zSave = z => ls.set('halka-zikir', z);
const zList = () => { const z = zSt(); return [...ZK0.map(x => ({ ...x, adet: x.n || ebced(x.e), ozel: false })), ...z.ozel.map(x => ({ ...x, ozel: true }))].map(x => { const a = z.ayar[x.id] || {}; return { ...x, gunluk: a.gunluk || x.gunluk || x.adet || 100, gun: a.gun || x.gun || ZGUN, bas: a.bas || null, gizli: z.gizli.includes(x.id) } }) };
const zGet = id => zList().find(x => x.id === id);
function zStats(x) {
  const S0 = zSt().say[x.id] || {}, today = zDay(), d = new Date(), wd = (d.getDay() + 6) % 7;
  const wk = new Set(Array.from({ length: wd + 1 }, (_, i) => zDay(new Date(d.getFullYear(), d.getMonth(), d.getDate() - i))));
  let hafta = 0, top = 0; for (const [k, v] of Object.entries(S0)) { if (x.bas && k < x.bas) continue; top += v; if (wk.has(k)) hafta += v }
  const gunNo = x.bas ? Math.floor((new Date(today) - new Date(x.bas)) / 864e5) + 1 : 0;
  return { bugun: S0[today] || 0, hafta, top, gunNo }
}
const zBar = (v, t) => `<div class="bar"><i style="width:${t ? Math.min(100, Math.round(v / t * 100)) : 0}%"></i></div>`;
function zikirView() {
  const L = zList(), z = zSt(), showG = S.zGizli; let h = topbar('#ana', 'Ana sayfa') + `<div class="wrap"><section><h2>Zikirmatik</h2><p class="sub">Sayaçlar sadece bu telefonda tutulur. Adetler ebced değerine göre gelir; istersen değiştirebilirsin.</p>`;
  h += hzBolum();
  const grs = [...new Set(L.map(x => x.ozel ? 'Benim zikirlerim' : x.g))];
  for (const g of grs) {
    const xs = L.filter(x => (x.ozel ? 'Benim zikirlerim' : x.g) === g && (showG || !x.gizli)); if (!xs.length) continue;
    h += `<h3 class="zg">${esc(g)}</h3>` + xs.map(x => { const s = zStats(x); return `<a class="card zc${x.gizli ? ' gz' : ''}" href="#zikir-${esc(x.id)}"><div class="row"><b>${esc(x.ad)}</b><span class="msg">${s.bugun}/${x.gunluk}${s.bugun >= x.gunluk ? ' ✓' : ''}</span></div><p class="zar" dir="rtl">${esc(x.ar || '')}</p>${zBar(s.bugun, x.gunluk)}</a>` }).join('');
  }
  const nG = L.filter(x => x.gizli).length;
  if (nG) h += `<button id="zgizli" class="small">${showG ? 'Gizlenenleri sakla' : `Gizlenenleri göster (${nG})`}</button>`;
  h += `</section><section><h2>Zikir ekle</h2><form id="zform" class="zf">
  <label>Adı<input type="text" id="zad" maxlength="60" placeholder="Örn. Yâ Vehhâb" required></label>
  <label>Arapça yazılışı (isteğe bağlı)<input type="text" id="zar" dir="rtl" maxlength="300" placeholder="يا وهاب"></label>
  <p class="msg" id="zeb"></p>
  <label>Okunuşu (isteğe bağlı)<input type="text" id="ztr" maxlength="300"></label>
  <div class="row"><label>Günlük adet<input type="number" id="zgl" min="1" max="100000" inputmode="numeric" value="100"></label><label>Kaç gün<input type="number" id="zgn" min="1" max="3650" inputmode="numeric" value="${ZGUN}"></label></div>
  <button class="primary big">Ekle</button></form></section></div>`;
  return h
}
function zikirOne(id) {
  const x = zGet(id); if (!x) return topbar('#zikir', 'Zikirmatik') + `<div class="wrap"><div class="empty">Zikir bulunamadı.</div></div>`;
  const s = zStats(x), hf = x.gunluk * 7, tt = x.gunluk * x.gun;
  return topbar('#zikir', 'Zikirmatik') + `<div class="wrap"><section class="zone"><h2>${esc(x.ad)}</h2>${x.ar ? `<p class="zar big1" dir="rtl">${esc(x.ar)}</p>` : ''}${x.tr ? `<p class="msg">${esc(x.tr)}</p>` : ''}
  <button id="ztap" class="ztap${s.bugun >= x.gunluk ? ' ok' : ''}" aria-label="Say"><b id="zn">${s.bugun}</b><small>/ ${x.gunluk}</small></button>
  <div class="row zbtn"><button id="zgeri" class="small">−1 geri al</button><button id="zsifir" class="small">Bugünü sıfırla</button></div>
  <div class="zst">
   <div><span>Bugün</span><b id="zs1">${s.bugun} / ${x.gunluk}</b>${zBar(s.bugun, x.gunluk)}</div>
   <div><span>Bu hafta</span><b id="zs2">${s.hafta} / ${hf}</b>${zBar(s.hafta, hf)}</div>
   <div><span>Toplam</span><b id="zs3">${s.top} / ${tt}</b>${zBar(s.top, tt)}</div>
   <div><span>Gün</span><b>${x.bas ? `${Math.min(s.gunNo, x.gun)}. gün / ${x.gun}` : `${x.gun} gün (ilk saymada başlar)`}</b>${zBar(x.bas ? s.gunNo : 0, x.gun)}</div>
  </div></section>
  <section><h2>Hedefler</h2><form id="zhed" class="zf">${x.adet ? `<p class="msg">Önerilen günlük adet: <b>${x.adet}</b>${x.e ? ' (ebced değeri)' : ''}</p>` : ''}
  <div class="row"><label>Günlük adet<input type="number" id="hgl" min="1" max="100000" inputmode="numeric" value="${x.gunluk}"></label><label>Kaç gün<input type="number" id="hgn" min="1" max="3650" inputmode="numeric" value="${x.gun}"></label></div>
  <p class="msg">Haftalık hedef günlük × 7, toplam hedef günlük × gün olarak hesaplanır.</p>
  <button class="primary">Kaydet</button></form>
  <div class="row zbtn"><button id="zyeni" class="small">Yeniden başlat (sayım bugünden)</button>${x.ozel ? `<button id="zsil" class="small">Zikri sil</button>` : `<button id="zgiz" class="small">${x.gizli ? 'Listede göster' : 'Listeden gizle'}</button>`}</div></section></div>`
}
function zikirBind(v) {
  if (v === 'zikir') {
    $('#zgizli') && ($('#zgizli').onclick = () => { S.zGizli = !S.zGizli; render(true) });
    const ar = $('#zar'), upd = () => { const e = ebcedAd(ar.value); $('#zeb').textContent = e ? `Ebced değeri: ${e}${/^\s*يَ?ا\s/.test(ar.value) ? ' (“yâ” hariç)' : ''}` : ''; if (e && !$('#zgl').dataset.el) $('#zgl').value = e };
    if (ar) { ar.oninput = upd; $('#zgl').oninput = () => { $('#zgl').dataset.el = '1' } }
    $('#zform') && ($('#zform').onsubmit = e => {
      e.preventDefault(); const ad = $('#zad').value.trim().slice(0, 60); if (!ad) return; const z = zSt(), id = 'o' + Date.now().toString(36);
      const gl = Math.max(1, Math.min(100000, parseInt($('#zgl').value) || 100)), gn = Math.max(1, Math.min(3650, parseInt($('#zgn').value) || ZGUN));
      z.ozel.push({ id, ad, ar: $('#zar').value.trim().slice(0, 300), tr: $('#ztr').value.trim().slice(0, 300), gunluk: gl, gun: gn, adet: ebcedAd($('#zar').value) || null, e: ebcedAd($('#zar').value) ? 1 : 0 });
      zSave(z); location.hash = '#zikir-' + id
    });
    return
  }
  const id = v.slice(6), x = zGet(id); if (!x) return;
  const yaz = d => {
    const z = zSt(), k = zDay(), S0 = z.say[id] = z.say[id] || {}; if (d > 0 && !(z.ayar[id] || {}).bas) z.ayar[id] = { ...(z.ayar[id] || {}), bas: k };
    S0[k] = Math.max(0, (S0[k] || 0) + d); zSave(z); const y = zGet(id), s = zStats(y), hf = y.gunluk * 7, tt = y.gunluk * y.gun;
    if (d > 0 && s.bugun === y.gunluk) { toast('Günlük hedef tamam ✓'); vib(400) } else if (d > 0) vib(20)
    if (d < 0 || s.top <= 1 || s.bugun === y.gunluk || s.bugun === y.gunluk - 1) { render(true); return }
    $('#zn').textContent = s.bugun; $('#zs1').textContent = `${s.bugun} / ${y.gunluk}`; $('#zs2').textContent = `${s.hafta} / ${hf}`; $('#zs3').textContent = `${s.top} / ${tt}`;
    const bars = document.querySelectorAll('.zst .bar i'); [[s.bugun, y.gunluk], [s.hafta, hf], [s.top, tt]].forEach(([a, b], i) => bars[i].style.width = Math.min(100, Math.round(a / b * 100)) + '%')
  };
  $('#ztap').onclick = () => yaz(1);
  $('#zgeri').onclick = () => yaz(-1);
  $('#zsifir').onclick = () => { if (!confirmTwice('#zsifir')) return; const z = zSt(); (z.say[id] = z.say[id] || {})[zDay()] = 0; zSave(z); render(true); toast('Bugünkü sayım sıfırlandı') };
  $('#zhed').onsubmit = e => {
    e.preventDefault(); const z = zSt(), gl = Math.max(1, Math.min(100000, parseInt($('#hgl').value) || x.gunluk)), gn = Math.max(1, Math.min(3650, parseInt($('#hgn').value) || x.gun));
    if (x.ozel) { const o = z.ozel.find(q => q.id === id); o.gunluk = gl; o.gun = gn } z.ayar[id] = { ...(z.ayar[id] || {}), gunluk: gl, gun: gn };
    zSave(z); document.activeElement && document.activeElement.blur(); render(true); toast('Hedefler kaydedildi')
  };
  $('#zyeni').onclick = () => { if (!confirmTwice('#zyeni')) return; const z = zSt(); z.ayar[id] = { ...(z.ayar[id] || {}), bas: zDay() }; z.say[id] = {}; zSave(z); render(true); toast('Bugünden yeniden başladı') };
  $('#zgiz') && ($('#zgiz').onclick = () => { const z = zSt(); z.gizli = z.gizli.includes(id) ? z.gizli.filter(q => q !== id) : [...z.gizli, id]; zSave(z); render(true) });
  $('#zsil') && ($('#zsil').onclick = () => { if (!confirmTwice('#zsil')) return; const z = zSt(); z.ozel = z.ozel.filter(q => q.id !== id); delete z.ayar[id]; delete z.say[id]; zSave(z); location.hash = '#zikir' });
}
// ilk dokunuşta "Emin misin?" yazar, ikinci dokunuşta işler
function confirmTwice(sel) { const b = $(sel); if (b.dataset.ok) return true; b.dataset.ok = '1'; b.dataset.t = b.textContent; b.textContent = 'Emin misin? Tekrar dokun'; setTimeout(() => { if (b.isConnected) { delete b.dataset.ok; b.textContent = b.dataset.t } }, 3500); return false }

/* ---------- ana menü ---------- */
function home() {
  const P = people(), m = me(), d = new Date().toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' });
  let h = demoBar() + `<div class="hero"><div class="wrap"><div><h1>Okuma Halkası</h1><p>${esc(d)}${hijri() ? ' · ' + esc(hijri()) : ''}</p><p>${P.map(esc).join(', ')}</p>
  ${S.demo ? `<label class="me">Bu telefon:<select id="mesel"><option value="">Seç</option>${P.map(n => `<option${n === m ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label>` : `<p class="me">Sen: <b>${esc(m)}</b>${S.group && S.group.name ? ' · ' + esc(S.group.name) : ''}</p>`}</div>${rosette(P.length)}${modeSeg()}</div></div><div class="wrap">`;
  const active = Object.keys(S.sess).filter(id => sess(id).reader && getBook(id)).slice(0, 4);
  if (active.length && !solo()) h += `<section><h2>Şu an okunanlar</h2><p class="sub">Okuyucusu seçilmiş, devam eden bölümler</p>${active.map(id => `<a class="card" href="#kaynak-${esc(id)}"><div class="row"><span class="chip">${esc(getBook(id).t)}</span><span class="msg">Okuyan: ${esc(sess(id).reader)}</span></div></a>`).join('')}</section>`;
  const miss = solo() ? [] : Object.keys(S.hist).map(id => [id, missed(id)]).filter(([id, M]) => M.length && getBook(id));
  if (miss.length) h += `<section><h2>Eksiklerim</h2><p class="sub">Halkada olmadığın gün okunan bölümler</p>${miss.map(([id, M]) => `<a class="card" href="#telafi-${esc(id)}-${M[0]}"><div class="row"><span class="chip">${esc(getBook(id).t)}</span><span class="msg no" style="font-weight:700">❗ ${M.length} bölüm</span></div></a>`).join('')}</section>`;
  h += panelHtml() + ezanKart();
  h += `<section><h2>Başlıklar</h2><p class="sub">${solo() ? 'Tek başına okuyorsun; ilerlemen sadece bu telefonda tutulur.' : 'Herkes aynı yeri açar; kaldığınız bölüm oradadır.'}</p><div class="cats">${S.cats.filter(c => !hiddenB().has('cat:' + c.id)).map((c, i) => `<a class="cat" style="background:${CATCOL[i % CATCOL.length]}" href="${c.id === 'kuran' ? '#kuran' : '#kat-' + esc(c.id)}"><h3>${esc(c.t)}</h3><p>${esc(c.a)}</p></a>`).join('')}</div></section>
  <section><h2>Araçlar</h2><div class="tiles">${[['#mushaf', "Kur'an-ı Kerim (Arapça)", 'Sadece Mushaf yazısı'], ['#rastgele', 'Rastgele âyet ve hadis', 'Tecvidli, okunuş ve meal'], ['#zikir', 'Zikirmatik', 'Kişisel ve halka zikirleri'], ['#ajanda', 'Ajanda', 'Namaz, oruç, zikir'], ['#kaza', 'Kaza namazları', `${KV.reduce((t, [k]) => t + (kaza().borc[k] || 0), 0)} vakit borç`], ['#oruc', 'Oruç', `${orucSt().borc} gün kaza`], ...(kadinAcik() ? [['#kadin', 'Kadın takvimi', 'Hayız günleri']] : []), ['#zekat', 'Zekât hesaplama', 'Nisap 80,18 g altın'], ['#kible', 'Kıble pusulası', 'Yön ve derece'], ['#sohbet', 'Sohbet', 'Konu seç, konu ekle'], ...(isOwner() ? [['#istatistik', 'İstatistik', 'Tüm halkalar']] : []), ['#ayarlar', 'Ayarlar', 'Panel, widget, ezan']].map(([hr, t, a]) => `<a class="tile" href="${hr}"><b>${t}</b><span>${a}</span></a>`).join('')}</div></section>
  <section><a class="card" href="#notlar"><h3>Notlarım</h3><p class="msg">${Object.keys(notes()).length} not · sadece bu telefonda, kimse göremez</p></a>
  <a class="card" href="#kisiler"><div class="row"><span class="avs">${P.map(av).join('')}</span><h3 style="margin-left:4px">${isAdmin() ? 'Halkamı yönet' : 'Halkam'}</h3></div><p class="msg">${isAdmin() ? 'Davet kodu, üyeler, kitaplar, ayarlar' : 'Halkadakiler ve hesabın'}</p></a></section>
  <p class="msg" style="margin:24px 0 36px">Okuyucu seçimi ve işaretler herkesin ekranında aynı anda görünür.</p></div>`;
  return h
}

const CATCOL = ['#1d3485', '#0f7f7a', '#7a4a12', '#4d3590'];
const emblem = (ar, c, big) => `<span class="emb${big ? ' big' : ''}" style="background:${/^#[0-9a-f]{6}$/i.test(c || '') ? c : '#1d3485'}" lang="ar">${esc(ar || '')}</span>`;
function catView(c) {
  const C = S.cats.find(x => x.id === c); if (!C) return home();
  const items = S.books.filter(b => b.cat === c && !hiddenB().has(b.id));
  let h = topbar('#ana', 'Ana sayfa') + `<div class="wrap"><section><h2>${esc(C.t)}</h2><p class="sub">${esc(C.a)}</p><div class="grid">`;
  for (const b0 of items) {
    const b = b0.alias && getBook(b0.alias) ? { ...b0, id: b0.alias } : b0;
    const L = list(b.id), p = Math.min(pos(b.id), L.length), s = sess(b.id), cur = L[p];
    const st = !(b.id in S.pass) ? 'Yükleniyor…' : !L.length ? 'Metin henüz eklenmedi' : p >= L.length ? 'Tamamlandı' : s.reader && !solo() ? `Okuyan: ${s.reader}` : `${cur ? cur.idx : p + 1}. bölüm sırada`;
    h += `<a class="book" href="#kaynak-${esc(b.id)}">${emblem(b0.ar, b0.c)}<h3>${esc(b.t)}</h3><small>${esc(b.a)}</small><small style="color:var(--lapis2);font-weight:600">${esc(st)}</small>${L.length ? `<small>${p}/${L.length} bölüm</small>` : ''}${!solo() && missed(b.id).length ? `<small class="no" style="font-weight:700">❗ ${missed(b.id).length} eksik bölümün var</small>` : ''}<div class="bar"><i style="width:${L.length ? Math.round(p / L.length * 100) : 0}%"></i></div></a>`
  }
  if (!items.length) h += `<div class="empty">Bu başlığın içeriği henüz eklenmedi.</div>`;
  return h + `</div></section></div>`
}

function surahList(hrefFor, title, sub, back) {
  if (!S.quran) return topbar(back, 'Geri') + `<div class="wrap"><section><div class="empty">Yükleniyor…</div></section></div>`;
  const qv = (S.qfilter || '').toLocaleLowerCase('tr');
  const rows = S.quran.surahs.filter(x => !qv || x.t.toLocaleLowerCase('tr').includes(qv) || String(x.n) === qv);
  const son = ls.get('halka-son-sure', 0), ss = son && S.quran.surahs[son - 1];
  return topbar(back, 'Geri') + `<div class="qhero"><div class="wrap"><p class="qb" lang="ar">القرآن الكريم</p><h2>${esc(title)}</h2><p>${esc(sub)}</p><div class="row">${ss ? `<a class="qbtn" href="${hrefFor(ss)}">↩ Kaldığın yer: ${esc(ss.t)}</a>` : ''}<a class="qbtn" href="#rastgele">Rastgele âyet</a><a class="qbtn" href="#mushaf">Sadece Arapça</a></div></div></div><div class="wrap"><section><input type="text" id="qfilter" placeholder="Sûre ara (ad ya da numara)" value="${esc(S.qfilter || '')}">
  <div>${rows.map(x => { const id = hrefFor(x), sid = id.replace('#kaynak-', ''), ps = pos(sid);
    return `<a class="srow" href="${id}"><span class="num"><i>${x.n}</i></span><span><b>${esc(x.t)}</b><small><em class="${/Med/i.test(x.yer) ? 'med' : 'mek'}">${esc(x.yer)}</em> ${x.ayat} âyet · ${x.bolum} bölüm${ps ? ` · ${Math.min(ps, x.bolum)} okundu` : ''}</small>${ps ? `<span class="sbar"><i style="width:${Math.round(Math.min(ps, x.bolum) / x.bolum * 100)}%"></i></span>` : ''}</span><span class="arn" lang="ar">${esc(x.ar)}</span></a>` }).join('')}</div></section></div>`
}
const quranView = () => surahList(x => '#kaynak-sure-' + pad3(x.n), "Kur'an-ı Kerim", 'Bir sûre seçin. Her âyetin altında Türkçe okunuşu ve meali var; üstteki bağlantılarla aynı sûrenin tefsirine geçebilirsiniz.', '#ana');
const TEFS = [['elmalili', 'Elmalılı'], ['ruhulbeyan', "Rûhu'l-Beyân"], ['safvet', 'Safvet']];
const tefsirLinks = (n, p) => TEFS.filter(([id]) => !hiddenB().has(id)).map(([id, t]) => { const A = S.tayet && S.tayet[id] && S.tayet[id][n - 1], i = A && A[p] != null ? A[p] : S.tmap && S.tmap[id] ? S.tmap[id][n - 1] : null; return i == null ? '' : `<a href="#oku-${id}-${i}-${n}">${t}</a>` }).join('');
function browseView(arg) {
  const m = /^([a-z_]+)-(\d+)(?:-(\d+))?$/.exec(arg); if (!m) return home();
  const b = m[1], i = +m[2], sn = m[3] ? +m[3] : 0, B = BK()[b]; if (!B) return home();
  const L = list(b); need(b, i); const cur = L[i], back = sn ? '#kaynak-sure-' + pad3(sn) : '#kaynak-' + b;
  let h = topbar(back, sn ? 'Kur’an’a dön' : B.t) + `<div class="wrap"><section style="padding-top:18px"><div class="row"><span class="chip">${esc(B.t)}</span><span class="msg">${cur ? cur.idx + '. bölüm' : ''} · göz atma (halkanın yerini değiştirmez)</span></div>`;
  h += cur ? body(cur) : `<div class="empty" style="margin-top:16px">Yükleniyor…</div>`;
  return h + `<div class="row" style="margin:22px 0 40px">${i > 0 ? `<a class="btnl" href="#oku-${b}-${i - 1}${sn ? '-' + sn : ''}">← Önceki</a>` : ''}${i < L.length - 1 ? `<a class="btnl" href="#oku-${b}-${i + 1}${sn ? '-' + sn : ''}" style="margin-left:auto">Sonraki →</a>` : ''}</div></section></div>`
}
function mealView(arg) {
  if (!S.quran) return surahList(() => '', 'Mealler', '', '#ana');
  if (arg && /^\d{3}$/.test(arg)) { const su = S.quran.surahs[+arg - 1];
    return topbar('#kaynak-sure-' + arg, su ? su.t + ' Sûresi' : 'Geri') + `<div class="wrap"><section><h2>${esc(su ? su.t : '')} Sûresi meali</h2><p class="sub">Okumak istediğiniz meali seçin</p>${S.quran.meals.map(m => `<a class="card" href="#kaynak-meal-${m.id}-${arg}"><h3>${esc(m.t)}</h3></a>`).join('')}</section></div>` }
  if (arg && S.quran.meals.some(m => m.id === arg)) { const m = S.quran.meals.find(x => x.id === arg); return surahList(x => `#kaynak-meal-${arg}-${pad3(x.n)}`, 'Mealler', m.t, '#mealler') }
  return topbar('#ana', 'Ana sayfa') + `<div class="wrap"><section><h2>Mealler</h2><p class="sub">Önce meali, sonra sûreyi seçin</p>${S.quran.meals.map(m => `<a class="card" href="#mealler-${m.id}"><h3>${esc(m.t)}</h3></a>`).join('')}
  <p class="msg">Mealler Tanzil ve qurandatabase arşivlerinden alındı. Hangi baskıyla karşılaştırıldığına dair not için ayarlar dosyasına bakın.</p></section></div>`
}

/* ---------- giriş ---------- */
function loginView() {
  const u = S.user, mode = S.amode || (S.joinCode ? 'davet' : 'giris');
  let h = `<div class="hero"><div class="wrap"><div><h1>Okuma Halkası</h1><p>Yalnızca davet edilen kişiler girebilir.</p></div>${rosette(3)}</div></div><div class="wrap"><section>`;
  if (u && S.needVerify) {
    h += `<h2>E-postanı doğrula</h2><p class="sub">${esc(u.email)} adresine bir doğrulama bağlantısı gönderdik. Bağlantıya tıkladıktan sonra aşağıdaki düğmeye bas. Gelmediyse gereksiz (spam) klasörüne bak.</p>
    <button id="vcheck" class="big primary">Doğruladım, devam et</button><button id="vsend" class="small" style="margin-top:10px">Bağlantıyı yeniden gönder</button><button id="logout" class="small" style="margin:10px 0 0 8px">Çıkış yap</button>
    <p class="msg" style="margin-top:18px">Davet koduyla katılıyorsan doğrulama gerekmez: çıkış yapıp “Davet koduyla katıl” bölümünü kullan.</p>`
  } else if (u && S.denied) {
    h += `<h2>Henüz bir halkada değilsin</h2><p class="sub">${esc(u.email)} hesabı bir halkaya bağlı değil. Halka yöneticisinden <b>davet kodu</b> iste ve aşağıya yaz.</p>
    <form id="jform"><input type="text" id="jcode" placeholder="Davet kodu (ör. K7M2QX)" autocapitalize="characters" value="${esc(S.joinCode || '')}" style="margin-bottom:8px"><input type="text" id="jname" placeholder="Adın (halkada görünecek)" maxlength="30" value="${esc(S.joinName || '')}"><button class="big primary" type="submit" style="margin-top:10px">Halkaya katıl</button></form>
    <p class="msg" id="amsg">${esc(S.amsg || '')}</p><button id="recheck" class="small">Tekrar dene</button> <button id="logout" class="small">Çıkış yap</button>`
  } else {
    const tabs = [['giris', 'Giriş yap'], ['davet', 'Davet koduyla katıl'], ['kayit', 'Yönetici kaydı']];
    h += `<div class="seg" role="tablist" style="margin-bottom:14px">${tabs.map(([k, t]) => `<button data-amode="${k}" class="${mode === k ? 'on' : ''}">${t}</button>`).join('')}</div>`;
    h += `<p class="sub">${mode === 'davet' ? 'Halka yöneticisinin verdiği kodu yaz; kendine bir e-posta ve şifre belirle. E-posta doğrulaması gerekmez.' : mode === 'kayit' ? 'Yalnızca yönetici olarak eklenen e-posta adresleri içindir. Kayıttan sonra e-postanı doğrulaman gerekir.' : 'E-posta adresin ve şifrenle giriş yap.'}</p>
    <form id="aform">${mode === 'davet' ? `<input type="text" id="jcode" placeholder="Davet kodu" autocapitalize="characters" value="${esc(S.joinCode || '')}" style="margin-bottom:8px">` : ''}${mode !== 'giris' ? `<input type="text" id="jname" placeholder="Adın (halkada görünecek)" maxlength="30" value="${esc(S.joinName || '')}" style="margin-bottom:8px">` : ''}
    <input type="text" id="aemail" inputmode="email" autocomplete="email" placeholder="E-posta" style="margin-bottom:8px">
    <input type="password" id="apass" autocomplete="${mode === 'giris' ? 'current-password' : 'new-password'}" placeholder="Şifre (en az 6 karakter)">
    <button class="big primary" type="submit" style="margin-top:12px">${mode === 'davet' ? 'Halkaya katıl' : mode === 'kayit' ? 'Kaydol' : 'Giriş yap'}</button></form>
    <p class="msg" id="amsg">${esc(S.amsg || '')}</p>${mode === 'giris' ? '<button id="areset" class="small">Şifremi unuttum</button>' : ''}`
  }
  return h + `</section></div>`
}
const AERR = { 'davet/yok': 'Bu davet kodu geçersiz ya da silinmiş.', 'davet/ad': 'Adını yaz.', 'auth/invalid-credential': 'E-posta ya da şifre hatalı.', 'auth/wrong-password': 'Şifre hatalı.', 'auth/user-not-found': 'Bu e-postayla hesap yok; önce kaydol.', 'auth/email-already-in-use': 'Bu e-postayla zaten hesap var; giriş yap.', 'auth/weak-password': 'Şifre en az 6 karakter olmalı.', 'auth/invalid-email': 'E-posta adresi geçersiz.', 'auth/too-many-requests': 'Çok fazla deneme yapıldı; biraz sonra tekrar dene.', 'auth/network-request-failed': 'İnternet bağlantısı yok.' };
const aerr = e => AERR[e && e.code] || 'İşlem yapılamadı. ' + ((e && e.code) || '');

/* ---------- kullanıcılar ---------- */
function usersView() {
  if (S.demo) return topbar('#ana', 'Ana sayfa') + `<div class="wrap"><section><h2>Halkam</h2><div class="empty">Deneme modunda yönetim yok.</div></section></div>`;
  const A = isAdmin(), G = S.group || {}, inv = S.invites[0], link = inv ? `${location.origin}${location.pathname}#davet-${inv.id}` : '';
  let h = topbar('#ana', 'Ana sayfa') + `<div class="wrap"><section><h2>${esc(G.name || 'Halkam')}</h2><p class="sub">Sen: <b>${esc(me())}</b> · ${A ? 'yönetici' : 'üye'}</p>`;
  h += `<form id="nform" class="row" style="flex-wrap:nowrap"><input type="text" id="myname" value="${esc(me())}" maxlength="30" placeholder="Adın" style="margin:0"><button class="small" type="submit">Adımı kaydet</button></form>`;
  h += `<h2 style="margin-top:26px">Halkadakiler</h2><p class="sub">Uygulamayı kullananlar ve ${A ? 'senin eklediğin' : 'yöneticinin eklediği'} isimler. Okuyucu seçimi bu listeye göre yapılır.</p>`;
  h += S.members.map(u => `<div class="urow">${av(u.name)}<b>${esc(u.name)}</b><small class="msg">${u.role === 'admin' ? 'yönetici' : 'üye'}</small>${A && u.id !== S.user.uid ? `<button class="small" data-mdel="${esc(u.id)}">Çıkar</button><button class="small warn" data-mdelok="${esc(u.id)}" hidden>Eminim</button>` : ''}</div>`).join('');
  h += ((G.people) || []).map((n, i) => `<div class="urow">${av(n)}<b>${esc(n)}</b><small class="msg">isim</small>${A ? `<button class="small" data-del="${i}">Çıkar</button><button class="small warn" data-delok="${i}" hidden>Eminim</button>` : ''}</div>`).join('');
  if (A) h += `<form id="uform" class="row" style="margin-top:10px;flex-wrap:nowrap"><input type="text" id="uname" placeholder="Uygulamayı kullanmayan birinin adı" maxlength="30" style="margin:0"><button class="primary" type="submit">Ekle</button></form>`;
  if (A) {
    h += `<h2 style="margin-top:26px">Davet</h2><p class="sub">Bu kodu ya da bağlantıyı gönderdiğin kişiler kendi e-posta ve şifreleriyle kaydolup senin halkana katılır.</p>`;
    h += inv ? `<div class="card"><div class="code">${esc(inv.id)}</div><p class="msg" style="word-break:break-all">${esc(link)}</p><div class="row"><button class="primary" id="ishare">Paylaş</button><button class="small" id="icopy">Bağlantıyı kopyala</button><button class="small" id="inew">Yeni kod</button></div></div>` : `<button class="big primary" id="inew">Davet kodu oluştur</button>`;
    h += `<h2 style="margin-top:26px">Kitaplar</h2><p class="sub">Halkanda görünmesini istemediklerini kapat.</p><div class="toggles">`;
    const hid = hiddenB();
    h += S.cats.map(c => `<label class="tg"><input type="checkbox" data-hide="cat:${esc(c.id)}" ${hid.has('cat:' + c.id) ? '' : 'checked'}> <b>${esc(c.t)}</b></label>` + S.books.filter(b => b.cat === c.id).map(b => `<label class="tg sub1"><input type="checkbox" data-hide="${esc(b.id)}" ${hid.has(b.id) ? '' : 'checked'}> ${esc(b.t)}</label>`).join('')).join('');
    h += `</div><h2 style="margin-top:26px">Halka adı</h2><form id="gform" class="row" style="flex-wrap:nowrap"><input type="text" id="gname" value="${esc(G.name || '')}" maxlength="40" style="margin:0"><button class="small" type="submit">Kaydet</button></form>`;
    h += `<h2 style="margin-top:26px">İlerleme</h2><button class="small warn" id="greset">Halkanın tüm ilerlemesini sıfırla</button><button class="small warn" id="greset2" hidden>Eminim, sıfırla</button>`;
  }
  if (isOwner()) {
    h += `<h2 style="margin-top:30px">Yöneticiler</h2><p class="sub">Bu e-postalar “Yönetici kaydı” ile kaydolup e-postalarını doğrulayınca kendi halkalarını kurar ve kendi davet kodlarını dağıtır.</p>`;
    h += S.admins.map(e => `<div class="urow"><b style="font-weight:400">${esc(e)}</b><button class="small" data-adel="${esc(e)}">Kaldır</button></div>`).join('') || '<div class="empty">Henüz yönetici eklenmedi.</div>';
    h += `<form id="acform" class="row" style="margin-top:10px;flex-wrap:nowrap"><input type="text" id="acmail" inputmode="email" placeholder="yonetici@ornek.com" style="margin:0"><button class="primary" type="submit">Ekle</button></form><p class="msg" style="margin-top:16px"><a href="#yukle">İçerik yükle</a></p>`;
  }
  return h + `<p class="msg" style="margin-top:28px">Giriş: ${esc(S.user.email)} · <a href="#" id="logout2">Çıkış yap</a></p></section></div>`
}

/* ---------- ortak okuma ekranı ---------- */
function sessionView(b) {
  const B = BK()[b]; if (!B) return home();
  const L = list(b), p = Math.min(pos(b), L.length), cur = L[p], s = sess(b), pr = present(b), all = people(), m = me();
  if (!(b in S.pass)) return topbar(B.back || '#ana', 'Geri') + `<div class="wrap"><section><div class="empty">Yükleniyor…</div></section></div>`;
  let h = topbar(B.back || '#ana', 'Geri') + (B.q === 'ar' ? `<div class="wrap"><div class="tefs"><span>Bu âyetlerin tefsiri:</span>${tefsirLinks(B.n, p)}</div></div>` : '') + `<div class="wrap">${modeSeg()}</div><div class="wrap"><section style="padding-top:6px"><div class="row"><span class="chip">${esc(B.t)}</span><span class="msg">${cur ? cur.idx + '. bölüm' : ''} · ${p}/${L.length}</span><a class="msg" style="margin-left:auto" href="#icerik-${esc(b)}">Tüm bölümler</a></div>${B.q === 'meal' ? `<p class="msg" style="margin:6px 0 0">${esc(B.a)}</p>` : ''}`;
  if (!cur && p < L.length) { need(b, p); return h + `<div class="empty" style="margin-top:16px">Bölüm yükleniyor…</div></section></div>` }
  need(b, p);
  if (!cur) return h + `<div class="empty" style="margin-top:16px">${L.length ? 'Bu kaynağın tüm bölümleri okundu. Allah kabul etsin.' : 'Bu kaynağa henüz metin eklenmedi.'}</div>${p > 0 ? `<button id="prev" class="small" style="margin-top:12px">← Son bölüme geri dön</button>` : ''}</section></div>`;
  if (solo()) {
    h += `<p class="msg" style="margin:8px 0 0">Tek başına okuma · ilerlemen sadece bu telefonda</p>` + body(cur);
    if (B.questions !== false && cur.q && cur.q.length) h += `<div class="step" style="margin-top:22px"><i>?</i>Kendine sor</div><ol class="qa">${cur.q.map(q => `<li>${esc(q)}</li>`).join('')}</ol>`;
    const nk = noteKey(b, cur.idx), mine = (notes()[nk] || {}).t || '';
    h += `<div class="step" style="margin-top:24px"><i>✎</i>Not ekle <span class="msg">(sadece sen görürsün)</span></div><textarea id="note" placeholder="Bu bölümden aklında kalan, sonra dönmek istediğin…">${esc(mine)}</textarea><button id="savenote" class="small" style="margin-top:8px">Notu kaydet</button>`;
    h += `<button id="next" class="big primary" style="margin-top:20px">Okudum, sıradakine geç</button>`;
    return h + `<div class="row" style="margin:26px 0 40px">${p > 0 ? `<button id="prev" class="small">← Önceki bölüme dön</button>` : ''}</div></section></div>`
  }
  const done = s.done && typeof s.done === 'object' ? s.done : {}, allDone = pr.length > 0 && pr.every(n => done[n]);
  const noQ = B.questions === false, st = !s.reader ? 1 : allDone ? 3 : 2, an = S.anim[b];
  h += missBanner(b);
  const stepH = (k, t) => `<div class="step ${st === k ? 'cur' : ''}"><i>${k}</i>${t}</div>`;
  h += stepH(1, 'Kimler burada?') + `<div class="people">${all.map(n => `<button data-pres="${esc(n)}" class="${pr.includes(n) ? 'on' : 'off'}" aria-pressed="${pr.includes(n)}">${av(n)}${esc(n)}</button>`).join('')}</div>`;
  h += `<div class="slot ${an ? 'spin' : ''}"><small>${s.reader || an ? 'Bugün okuyan' : 'Okuyucu henüz seçilmedi'}</small><b id="slotname">${esc(an ? an.show : (s.reader || '—'))}</b></div>`;
  h += `<button id="pick" class="big ${s.reader ? '' : 'primary'}" ${pr.length ? '' : 'disabled'}>${s.reader ? 'Yeniden rastgele seç' : 'Rastgele okuyucu seç'}</button>`;
  if (s.reader && !an) {
    h += stepH(2, `${esc(s.reader)} okuyor, herkes takip ediyor`) + body(cur);
    h += `<p class="sub" style="margin-top:14px">Okuma bitince herkes kendi adına dokunsun</p><div class="people">${pr.map(n => `<button data-done="${esc(n)}" class="${done[n] ? 'on' : ''}" aria-pressed="${!!done[n]}">${av(n)}${esc(n)} ${done[n] ? '✓' : ''}</button>`).join('')}</div>`;
    if (!allDone) h += `<button id="alldone" class="small">Hepsi tamamladı</button>`;
    if (allDone && !noQ) {
      const qa = assign(b, cur);
      h += stepH(3, 'Herkes kendi sorusunu cevaplasın') + (cur.q && cur.q.length
        ? `<ol class="qa">${qa.map(x => `<li class="${x.n === m ? 'mine' : ''}"><div class="who">${av(x.n)}${esc(x.n)}${x.n === m ? ' (sen)' : ''}</div>${esc(x.q)}</li>`).join('')}</ol>${pr.length > cur.q.length ? `<p class="msg">Kişi sayısı soru sayısından fazla olduğu için bazı sorular tekrar edildi.</p>` : ''}`
        : `<div class="empty">Bu bölüm için soru yok.</div>`);
    }
    const nk = noteKey(b, cur.idx), mine = (notes()[nk] || {}).t || '';
    h += `<div class="step" style="margin-top:24px"><i>✎</i>Not ekle <span class="msg">(sadece sen görürsün)</span></div><textarea id="note" placeholder="Bu bölümden aklında kalan, sonra dönmek istediğin…">${esc(mine)}</textarea><button id="savenote" class="small" style="margin-top:8px">Notu kaydet</button>`;
    if (allDone) h += `<button id="next" class="big primary" style="margin-top:20px">Bölümü bitir, sıradakine geç</button>`;
  }
  h += `<div class="row" style="margin:26px 0 40px">${p > 0 ? `<button id="prev" class="small">← Önceki bölüme dön</button>` : ''}</div></section></div>`;
  return h
}

function missBanner(b) {
  if (!me()) return Object.keys(hist(b)).length ? `<div class="miss">Okumadığın bölümleri görmek için ana sayfadaki <b>Bu telefon</b> kısmından adını seç.</div>` : '';
  const M = missed(b); if (!M.length) return '';
  return `<a class="miss" href="#telafi-${esc(b)}-${M[0]}">❗ Bu kitapta okumadığın <b>${M.length} bölüm</b> var · Şimdi oku →</a>`
}
function catchupView(arg) {
  const k = arg.lastIndexOf('-'), b = arg.slice(0, k), i = +arg.slice(k + 1), B = BK()[b]; if (!B || !(i >= 0)) return home();
  const L = list(b); need(b, i); const cur = L[i], m = me(), M = missed(b), rest = M.filter(x => x !== i);
  let h = topbar('#kaynak-' + b, B.t) + `<div class="wrap"><section style="padding-top:18px"><div class="row"><span class="chip">${esc(B.t)}</span><span class="msg">${cur ? cur.idx + '. bölüm' : ''} · eksik okuma</span></div>`;
  if (!cur) return h + `<div class="empty" style="margin-top:16px">Bölüm yükleniyor…</div></section></div>`;
  const H = hist(b)[i] || [];
  h += `<p class="msg" style="margin:8px 0 0">Halkada okuyanlar: ${H.length ? H.map(esc).join(', ') : '—'}</p>` + body(cur);
  if (B.questions !== false && cur.q && cur.q.length) h += `<div class="step" style="margin-top:22px"><i>?</i>Kendine sor</div><ol class="qa">${cur.q.map(q => `<li>${esc(q)}</li>`).join('')}</ol>`;
  const nk = noteKey(b, cur.idx), mine = (notes()[nk] || {}).t || '';
  h += `<div class="step" style="margin-top:24px"><i>✎</i>Not ekle <span class="msg">(sadece sen görürsün)</span></div><textarea id="note" placeholder="Bu bölümden aklında kalan, sonra dönmek istediğin…">${esc(mine)}</textarea><button id="savenote" class="small" style="margin-top:8px">Notu kaydet</button>`;
  h += H.includes(m) ? `<div class="empty" style="margin-top:20px">✓ Bu bölümü okudun.</div>` : `<button id="caught" class="big primary" style="margin-top:20px" ${m ? '' : 'disabled'}>✓ Okudum${rest.length ? ', sıradaki eksiğe geç' : ''}</button>`;
  return h + `<p class="msg" style="margin:14px 0 40px">${rest.length ? `Kalan eksik: ${rest.length} bölüm` : 'Başka eksiğin yok.'}</p></section></div>`
}
function contentsView(b) {
  const B = BK()[b]; if (!B) return home();
  const L = list(b), p = pos(b); need(b, p);
  let h = topbar('#kaynak-' + b, B.t) + `<div class="wrap"><section><h2>${esc(B.t)}</h2><p class="sub">${esc(B.a)} · ${L.length} bölüm · ${Math.min(p, L.length)} bölüm okundu</p>${solo() ? '' : missBanner(b)}<div class="list">`;
  const H = hist(b), m = me(), tick = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6"><path d="M5 12l5 5 9-10"/></svg>';
  L.forEach((x, i) => {
    const rec = !solo() && Array.isArray(H[i]) ? H[i] : null, miss = rec && m && !rec.includes(m) && i < p;
    const mark = i >= p ? '' : miss ? '<b class="bang">!</b>' : tick;
    h += `<a href="${miss ? `#telafi-${esc(b)}-${i}` : `#kaynak-${esc(b)}`}" ${miss ? '' : `data-goto="${i}"`}><span class="num">${x.idx}</span><span class="t">${i === p ? '<span class="here">Sıradaki bölüm</span>' : ''}<div>${esc(x.title || x.text || (x.items && x.items[0] && x.items[0].tr) || '')}</div>${rec ? `<small class="who">Okuyanlar: ${rec.map(esc).join(', ') || '—'}</small>` : ''}</span><span class="${miss ? 'no' : 'ok'}">${mark}</span></a>`
  });
  if (S.meta[b]) h += `<p class="msg">Büyük kitaplarda yalnızca kaldığınız yerin çevresindeki bölümler listelenir.</p>`;
  return h + `</div><p class="msg" style="margin:14px 0 40px">${solo() ? 'Bir bölüme dokunursan sen o bölümden devam edersin (sadece bu telefonda).' : '❗ olan bölümler senin okumadıklarındır; dokunup okuyabilirsin. Diğer bölümlere dokunursan halka o bölümden devam eder (herkeste değişir).'}</p></section></div>`
}

function isOwner() { return !!(S.user && S.user.emailVerified && S.user.email === OWNER) }
function uploadView() {
  return topbar('#kisiler', 'Geri') + `<div class="wrap"><section><h2>İçerik yükle</h2><p class="sub">Claude'un hazırladığı kitap dosyalarını (ör. riyaz.json) seçin. Metinler herkese açık sitede değil, yalnızca uygulamanın ortak kaydında (Firebase) tutulur.</p>
  ${S.demo ? '<div class="empty">Önce Firebase ayarı girilmeli.</div>' : `<input type="file" id="upf" accept=".json,application/json" multiple><button id="upgo" class="big primary" style="margin-top:12px">Yükle</button><p class="msg" id="upmsg">${esc(S.upmsg || '')}</p>`}</section></div>`
}
async function uploadFiles(files) {
  const msg = { set textContent(t) { S.upmsg = t; const e = $('#upmsg'); if (e) e.textContent = t } }, { doc, writeBatch } = S.fs, ids = new Set(S.books.map(b => b.id));
  for (const f of files) {
    const id = f.name.replace(/\.json$/i, '');
    if (!ids.has(id)) { msg.textContent = `${f.name}: bilinmeyen kitap adı, atlandı.`; continue }
    let j; try { j = JSON.parse(await f.text()) } catch (e) { msg.textContent = `${f.name}: dosya okunamadı.`; continue }
    const secs = Array.isArray(j.sections) ? j.sections : []; const N = 80, chunks = Math.ceil(secs.length / N);
    for (let k = 0; k < chunks; k += 10) {
      const batch = writeBatch(S.fs.db);
      for (let c = k; c < Math.min(chunks, k + 10); c++) batch.set(doc(S.fs.db, 'content', id, 'chunks', String(c).padStart(4, '0')), { sections: secs.slice(c * N, (c + 1) * N) });
      await batch.commit(); msg.textContent = `${f.name}: ${Math.min(chunks, k + 10)}/${chunks} parça yüklendi…`
    }
    { const batch = writeBatch(S.fs.db); batch.set(doc(S.fs.db, 'content', id), { count: secs.length, n: N, at: Date.now() }); await batch.commit() }
    delete S.pass[id]; delete S.loading[id]; delete S.meta[id]; msg.textContent = `${f.name}: ${secs.length} bölüm yüklendi.`
  }
}

function notesView() {
  const N = notes(), B = BK(), keys = Object.keys(N).sort((a, b) => (N[b].at || 0) - (N[a].at || 0));
  let h = topbar('#ana', 'Ana sayfa') + `<div class="wrap"><section><h2>Notlarım</h2><p class="sub">Notlar sadece bu telefonda saklanır; kimse göremez. Uygulamayı silersen notlar da silinir, bu yüzden ara sıra kopyalayıp saklayabilirsin.</p>`;
  if (!keys.length) h += `<div class="empty">Henüz not yok. Okuma ekranındaki “Not ekle” ile yazabilirsin.</div>`;
  for (const k of keys) { const n = N[k]; h += `<div class="note"><b>${esc((B[n.book] || {}).t || n.book)} · ${esc(n.idx)}. bölüm</b>${esc(n.t)}</div>` }
  if (keys.length) h += `<button id="copynotes" class="small" style="margin-top:10px">Tüm notları kopyala</button>`;
  return h + `</section></div>`
}

function body(x) {
  let h = `<div class="text">${x.title ? `<h3 style="margin-bottom:12px">${esc(x.title)}</h3>` : ''}`;
  if (x.ayahs && x.kind === 'ar') {
    const D = qdata(x.sure), su = S.quran && S.quran.surahs[x.sure - 1], nm = su ? su.t : '';
    if (!D) h += `<p class="ayet" dir="rtl" lang="ar">${x.ayahs.map(([n, t]) => `${esc(t)} <span class="no">﴿${arDigits(n)}﴾</span>`).join(' ')}</p><p class="msg">Okunuş ve meal yükleniyor…</p>`;
    else {
      const G = qGor(); h += tjBar() + `<div class="qgor" id="qgor"><button data-qg="okn" class="small ${G.okn ? 'on' : ''}">${G.okn ? '✓ ' : ''}Okunuş</button><button data-qg="ml" class="small ${G.ml ? 'on' : ''}">${G.ml ? '✓ ' : ''}Meal</button></div>`;
      if (x.ayahs[0][0] === 1 && x.sure !== 1 && x.sure !== 9) h += `<p class="besmele" dir="rtl" lang="ar">بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ</p>`;
      h += x.ayahs.map(([n]) => {
        const v = D[n - 1] || ['', '', '']; let a = n, b = n; while (a > 1 && D[a - 2] && D[a - 2][2] === v[2]) a--; while (D[b] && D[b][2] === v[2]) b++;
        const meal = a === n ? `<p class="ml"><small>Diyanet İşleri meali</small>${esc(v[2])}${b > a ? ` <b>(${a}-${b})</b>` : ''}</p>` : `<p class="ml"><small>Diyanet İşleri meali</small><i>${a}. âyetle birlikte verildi.</i></p>`;
        return `<div class="ayah"><p class="ar" dir="rtl" lang="ar">${tecvid(v[0])} <span class="an">${arDigits(n)}</span></p><p class="ref">${esc(nm)} · ${n}. âyet</p>${G.okn ? `<p class="okn"><small>Türkçe okunuşu</small>${esc(v[1])}</p>` : ''}${G.ml ? meal : ''}</div>`
      }).join('')
    }
  }
  else if (x.ayahs) h += `<div class="meal">${x.ayahs.map(([n, t]) => `<p><b>${n}.</b> ${esc(t)}</p>`).join('')}</div>`;
  if (x.items) h += x.items.map(it => `<div class="dua">${it.ar ? `<p class="ayet" dir="rtl" lang="ar">${esc(it.ar)}</p>` : ''}${it.tl ? `<p class="okunus">${esc(it.tl)}</p>` : ''}${it.tr ? `<p class="meal1">${esc(it.tr)}</p>` : ''}</div>`).join('');
  if (x.text) h += String(x.text).split(/\n+/).map(t => `<p dir="auto">${esc(t)}</p>`).join('');
  if (x.img.length) h += x.img.map((u, i) => `<img src="${esc(u)}" alt="${esc(x.title || 'Sayfa')} ${i + 1}" loading="lazy" style="display:block;width:100%;height:auto;margin:0 0 12px;border-radius:8px">`).join('');
  return h + `</div>`
}

/* ---------- seçim animasyonu ---------- */
function animate(b, names) {
  if (S.anim[b]) return; const pool = names.length ? names : ['—']; let k = 0; const t0 = Date.now();
  S.anim[b] = { show: pool[0] }; render(true);
  const tick = () => {
    k++; S.anim[b].show = pool[k % pool.length]; const el = $('#slotname'); if (el) el.textContent = S.anim[b].show;
    const dt = Date.now() - t0; if (dt < 2200) setTimeout(tick, 60 + dt / 14); else { delete S.anim[b]; render(true) }
  }; setTimeout(tick, 60)
}

/* ---------- kayıt katmanı (Firebase ya da deneme modu) ---------- */
const store = {
  async setSess(b, full) { if (S.demo) { S.sess[b] = full; ls.set('halka-demo-sess', S.sess); render(true); return } await S.fs.setDoc(gdoc('sessions', b), full) },
  async setDone(b, n, v) { if (S.demo) { const s = sess(b); S.sess[b] = { ...s, done: { ...(s.done || {}), [n]: v } }; ls.set('halka-demo-sess', S.sess); render(true); return } const { updateDoc, FieldPath } = S.fs; await updateDoc(gdoc('sessions', b), new FieldPath('done', n), v) },
  async addHist(b, i, names) { if (S.demo) { ls.set('halka-demo-hist', S.hist); return } const { setDoc, arrayUnion } = S.fs; await setDoc(gdoc('sessions', '_h_' + b), { [String(i)]: arrayUnion(...names) }, { merge: true }) },
  async setPeople(P) { if (S.demo) { S.people = P; ls.set('halka-demo-people', P); render(true); return } await S.fs.updateDoc(gdoc(), { people: P }) },
  async setGroup(o) { S.group = { ...(S.group || {}), ...o }; render(true); if (!S.demo) await S.fs.updateDoc(gdoc(), o) }
};
let wq = Promise.resolve();
const enqueue = fn => (wq = wq.then(fn).catch(e => { console.error(e); toast('Kaydedilemedi; internet bağlantını kontrol et.') }));
const full = (b, data) => ({ pos: gpos(b), present: present(b), reader: sess(b).reader || null, spin: Number(sess(b).spin) || 0, done: sess(b).done || {}, ...data });
function writeSess(b, data) { const f = full(b, data); S.sess = { ...S.sess, [b]: f }; render(true); enqueue(() => store.setSess(b, f)) }

/* ---------- çizim ve olaylar ---------- */
const view = () => (location.hash || '#ana').slice(1);
function render(force) {
  const v = view(), a = document.activeElement;
  if (!force && a && (a.id === 'uname' || a.id === 'note' || a.id === 'qfilter' || a.id === 'acmail' || a.id === 'myname' || a.id === 'gname' || /^(zad|zar|ztr|zgl|zgn|hgl|hgn|kgn|kb-\w+|obrc|hbs|hbt|zk-\w+|sekle|gekle|hzad|hzhd|mfilter)$/.test(a.id))) return;
  const y = window.scrollY; let h;
  if (!S.demo && (!S.authReady)) { $('#app').innerHTML = `<div class="hero"><div class="wrap"><div><h1>Okuma Halkası</h1><p>Yükleniyor…</p></div></div></div>`; return }
  if (!S.demo && (!S.user || S.needVerify || S.denied)) { if (!force && a && /^(aemail|apass|jcode|jname)$/.test(a.id)) return; $('#app').innerHTML = loginView(); bindLogin(); return }
  if (!S.demo && !S.meUser) { $('#app').innerHTML = `<div class="hero"><div class="wrap"><div><h1>Okuma Halkası</h1><p>Halka açılıyor…</p></div></div></div>`; return }
  if (v.startsWith('kaynak-sure-')) ls.set('halka-son-sure', +v.slice(12));
  if (v.startsWith('oku-')) h = browseView(v.slice(4)); else if (v.startsWith('telafi-')) h = catchupView(v.slice(7)); else if (v.startsWith('kaynak-')) h = sessionView(v.slice(7)); else if (v.startsWith('icerik-')) h = contentsView(v.slice(7));
  else if (v === 'kuran') h = quranView(); else if (v === 'mealler' || v.startsWith('mealler-')) h = mealView(v.slice(8));
  else if (v.startsWith('kat-')) h = catView(v.slice(4));
  else if (v === 'oruc') h = orucView(); else if (v === 'kadin') h = kadinView(); else if (v === 'zekat') h = zekatView(); else if (v === 'kible') h = kibleView(); else if (v === 'sohbet') h = sohbetView(); else if (v === 'istatistik') h = istatView(); else if (v === 'ayarlar') h = ayarlarView(); else if (v === 'ezan-duasi') h = ezanDuasiView();
  else if (v === 'mushaf') h = mushafListe(); else if (v.startsWith('mushaf-')) h = mushafView(+v.slice(7)); else if (v.startsWith('hzikir-')) h = hzOne(v.slice(7));
  else if (v === 'kaza') h = kazaView(); else if (v === 'ajanda' || v.startsWith('ajanda-')) h = ajandaView(v.slice(7)); else if (v === 'rastgele') h = rastgeleView();
  else if (v === 'zikir' || v.startsWith('zikir-')) h = v === 'zikir' ? zikirView() : zikirOne(v.slice(6));
  else if (v === 'kisiler') h = usersView(); else if (v === 'yukle') h = uploadView(); else if (v === 'notlar') h = notesView(); else h = home();
  $('#app').innerHTML = h; window.scrollTo(0, y); bind(); widgetYaz()
}
function bind() {
  const v = view();
  const qf = $('#qfilter'); if (qf) qf.oninput = () => { S.qfilter = qf.value; const pos0 = qf.selectionStart; render(true); const n = $('#qfilter'); n.focus(); n.setSelectionRange(pos0, pos0) };
  document.querySelectorAll('[data-ezan]').forEach(el => el.onclick = () => { ls.set('halka-ezan', el.dataset.ezan); render(true); ezanPlanla(true) });
  $('#ezandene') && ($('#ezandene').onclick = () => ezanDene());
  $('#sehir') && ($('#sehir').onchange = e => { ls.set('halka-sehir', e.target.value); render(true); ezanPlanla(false) });
  document.querySelectorAll('[data-mode]').forEach(el => el.onclick = () => { ls.set('halka-mode', el.dataset.mode); render(true) });
  $('#mesel') && ($('#mesel').onchange = e => { ls.set('halka-me', e.target.value); render(true) });
  if (v.startsWith('kaynak-')) {
    const b = v.slice(7), L = list(b), cur = L[Math.min(pos(b), L.length)];
    document.querySelectorAll('[data-pres]').forEach(el => el.onclick = () => { const n = el.dataset.pres, pr = new Set(present(b)); pr.has(n) ? pr.delete(n) : pr.add(n); writeSess(b, { present: people().filter(x => pr.has(x)) }) });
    $('#pick') && ($('#pick').onclick = () => {
      const pr = present(b); if (!pr.length) return; const s = sess(b);
      const cand = pr.length > 1 && s.reader ? pr.filter(n => n !== s.reader) : pr, r = cand[Math.floor(Math.random() * cand.length)], spin = Date.now();
      S.seen[b] = spin; const f = full(b, { reader: r, spin, done: {}, present: pr }); S.sess = { ...S.sess, [b]: f };
      animate(b, pr); enqueue(() => store.setSess(b, f))
    });
    document.querySelectorAll('[data-done]').forEach(el => el.onclick = () => { const n = el.dataset.done, val = !(sess(b).done || {})[n]; const s = sess(b); S.sess = { ...S.sess, [b]: { ...s, done: { ...(s.done || {}), [n]: val } } }; render(true); enqueue(() => store.setDone(b, n, val)) });
    $('#alldone') && ($('#alldone').onclick = () => writeSess(b, { done: Object.fromEntries(present(b).map(n => [n, true])) }));
    $('#next') && ($('#next').onclick = () => { if (!solo()) { const d = sess(b).done || {}; markRead(b, pos(b), present(b).filter(n => d[n])) } setPos(b, pos(b) + 1); window.scrollTo(0, 0) });
    $('#prev') && ($('#prev').onclick = () => setPos(b, pos(b) - 1));
    $('#savenote') && cur && ($('#savenote').onclick = () => {
      const t = ($('#note').value || '').trim(), N = notes(), k = noteKey(b, cur.idx);
      if (t) N[k] = { t: t.slice(0, 4000), at: Date.now(), book: b, idx: cur.idx }; else delete N[k];
      ls.set('halka-notes', N); $('#note').blur(); toast(t ? 'Not kaydedildi' : 'Not silindi')
    });
  }
  if (v.startsWith('telafi-')) {
    const a = v.slice(7), k = a.lastIndexOf('-'), b = a.slice(0, k), i = +a.slice(k + 1), cur = list(b)[i];
    $('#caught') && ($('#caught').onclick = () => { const m = me(); if (!m) return; markRead(b, i, [m]); const r = missed(b); location.hash = r.length ? `#telafi-${b}-${r[0]}` : `#kaynak-${b}`; toast('İşaretlendi ✓') });
    $('#savenote') && cur && ($('#savenote').onclick = () => { const t = ($('#note').value || '').trim(), N = notes(), nk = noteKey(b, cur.idx); if (t) N[nk] = { t: t.slice(0, 4000), at: Date.now(), book: b, idx: cur.idx }; else delete N[nk]; ls.set('halka-notes', N); $('#note').blur(); toast(t ? 'Not kaydedildi' : 'Not silindi') });
  }
  mod2Bind(v); mod3Bind(v);
  if (v === 'zikir' || v.startsWith('zikir-')) zikirBind(v);
  if (v.startsWith('icerik-')) { const b = v.slice(7); document.querySelectorAll('[data-goto]').forEach(el => el.onclick = () => setPos(b, +el.dataset.goto)) }
  if (v === 'notlar' && $('#copynotes')) $('#copynotes').onclick = async () => {
    const N = notes(), B = BK(); const txt = Object.values(N).map(n => `${(B[n.book] || {}).t || n.book} — ${n.idx}. bölüm\n${n.t}`).join('\n\n');
    try { await navigator.clipboard.writeText(txt); toast('Notlar kopyalandı') } catch (e) { toast('Kopyalanamadı') }
  };
  if (v === 'yukle' && $('#upgo')) $('#upgo').onclick = async () => { const f = $('#upf').files; if (!f.length) { toast('Dosya seçin.'); return } $('#upgo').disabled = true; try { await uploadFiles([...f]) } catch (e) { console.error(e); $('#upmsg').textContent = 'Yükleme durdu: ' + (e.code || e.message) } $('#upgo').disabled = false };
  if (v === 'kisiler' && !S.demo) {
    const { doc, setDoc, deleteDoc, updateDoc, getDocs, collection, writeBatch } = S.fs, db = S.fs.db;
    $('#logout2') && ($('#logout2').onclick = e => { e.preventDefault(); S.authApi.signOut(S.authApi.auth) });
    $('#nform') && ($('#nform').onsubmit = e => { e.preventDefault(); const n = $('#myname').value.trim().replace(/\s+/g, ' ').slice(0, 30); if (!n) return; S.meUser = { ...S.meUser, name: n }; $('#myname').blur(); render(true); enqueue(() => updateDoc(doc(db, 'users', S.user.uid), { name: n })); toast('Kaydedildi') });
    document.querySelectorAll('[data-del]').forEach(el => el.onclick = () => { el.hidden = true; $(`[data-delok="${el.dataset.del}"]`).hidden = false });
    document.querySelectorAll('[data-delok]').forEach(el => el.onclick = () => { const P = [...(S.group.people || [])]; P.splice(+el.dataset.delok, 1); enqueue(() => store.setGroup({ people: P })) });
    document.querySelectorAll('[data-mdel]').forEach(el => el.onclick = () => { el.hidden = true; $(`[data-mdelok="${el.dataset.mdel}"]`).hidden = false });
    document.querySelectorAll('[data-mdelok]').forEach(el => el.onclick = () => { const id = el.dataset.mdelok; S.members = S.members.filter(u => u.id !== id); render(true); enqueue(() => deleteDoc(doc(db, 'users', id))) });
    $('#uform') && ($('#uform').onsubmit = e => {
      e.preventDefault(); const n = $('#uname').value.trim().replace(/\s+/g, ' ').slice(0, 30); if (!n) return;
      if (people().some(x => x.toLocaleLowerCase('tr') === n.toLocaleLowerCase('tr'))) { toast('Bu isim zaten listede.'); return }
      $('#uname').value = ''; $('#uname').blur(); enqueue(() => store.setGroup({ people: [...(S.group.people || []), n] }))
    });
    const mk = () => { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let c = ''; const r = crypto.getRandomValues(new Uint32Array(6)); for (const x of r) c += A[x % A.length]; return c };
    $('#inew') && ($('#inew').onclick = () => enqueue(async () => { for (const i of S.invites) await deleteDoc(doc(db, 'invites', i.id)); const c = mk(); await setDoc(doc(db, 'invites', c), { gid: S.gid, by: S.user.uid, at: Date.now() }); S.invites = [{ id: c }]; render(true) }));
    const link = () => `${location.origin}${location.pathname}#davet-${S.invites[0].id}`;
    $('#icopy') && ($('#icopy').onclick = async () => { try { await navigator.clipboard.writeText(link()); toast('Kopyalandı') } catch (e) { toast('Kopyalanamadı') } });
    $('#ishare') && ($('#ishare').onclick = async () => { const t = `Okuma Halkası'na katıl: ${link()}  (Davet kodu: ${S.invites[0].id})`; try { if (navigator.share) await navigator.share({ title: 'Okuma Halkası daveti', text: t }); else { await navigator.clipboard.writeText(t); toast('Kopyalandı; mesajla gönderebilirsin') } } catch (e) { } });
    document.querySelectorAll('[data-hide]').forEach(el => el.onchange = () => { const H = new Set(hiddenB()); el.checked ? H.delete(el.dataset.hide) : H.add(el.dataset.hide); enqueue(() => store.setGroup({ hidden: [...H] })) });
    $('#gform') && ($('#gform').onsubmit = e => { e.preventDefault(); const n = $('#gname').value.trim().slice(0, 40); $('#gname').blur(); enqueue(() => store.setGroup({ name: n })); toast('Kaydedildi') });
    $('#greset') && ($('#greset').onclick = () => { $('#greset').hidden = true; $('#greset2').hidden = false });
    $('#greset2') && ($('#greset2').onclick = () => enqueue(async () => { const q = await getDocs(collection(db, 'groups', S.gid, 'sessions')); for (const d of q.docs) if (!['_zikir', '_sohbet'].includes(d.id)) await deleteDoc(d.ref); toast('İlerleme sıfırlandı') }));
    document.querySelectorAll('[data-adel]').forEach(el => el.onclick = () => { const e = el.dataset.adel; S.admins = S.admins.filter(x => x !== e); render(true); enqueue(() => deleteDoc(doc(db, 'admins', e))) });
    $('#acform') && ($('#acform').onsubmit = e => { e.preventDefault(); const m = ($('#acmail').value || '').trim().toLowerCase(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m)) { toast('Geçerli bir e-posta yaz.'); return } S.admins = [...new Set([...S.admins, m])]; $('#acmail').value = ''; $('#acmail').blur(); render(true); enqueue(() => setDoc(doc(db, 'admins', m), { at: Date.now(), by: S.user.email })) });
  }
}
function bindLogin() {
  const A = S.authApi, val = id => ($('#' + id) ? $('#' + id).value : '').trim();
  document.querySelectorAll('[data-amode]').forEach(el => el.onclick = () => { S.amode = el.dataset.amode; S.amsg = ''; render(true) });
  $('#areset') && ($('#areset').onclick = async () => { const em = val('aemail'); if (!em) { S.amsg = 'Önce e-posta adresini yaz.'; render(true); return } try { await A.sendPasswordResetEmail(A.auth, em); S.amsg = 'Şifre sıfırlama bağlantısı gönderildi.' } catch (e) { S.amsg = aerr(e) } render(true) });
  $('#aform') && ($('#aform').onsubmit = async e => {
    e.preventDefault(); const mode = S.amode || (S.joinCode ? 'davet' : 'giris'), em = val('aemail').toLowerCase(), pw = $('#apass').value || '';
    if (mode !== 'giris') { S.joinName = val('jname').replace(/\s+/g, ' ').slice(0, 30); if (!S.joinName) { S.amsg = AERR['davet/ad']; render(true); return } }
    if (mode === 'davet') { S.joinCode = val('jcode').toUpperCase(); if (!S.joinCode) { S.amsg = 'Davet kodunu yaz.'; render(true); return } }
    S.amsg = 'Bekleyin…'; $('#amsg').textContent = S.amsg;
    try {
      if (mode === 'giris') await A.signInWithEmailAndPassword(A.auth, em, pw);
      else { S.joining = mode; const c = await A.createUserWithEmailAndPassword(A.auth, em, pw); if (mode === 'kayit') await A.sendEmailVerification(c.user) }
      S.amsg = ''
    } catch (err) { S.joining = null; S.amsg = aerr(err); render(true) }
  });
  $('#jform') && ($('#jform').onsubmit = e => { e.preventDefault(); S.joinCode = val('jcode').toUpperCase(); S.joinName = val('jname').replace(/\s+/g, ' ').slice(0, 30); if (!S.joinName) { S.amsg = AERR['davet/ad']; render(true); return } S.joining = 'davet'; afterLogin() });
  $('#vsend') && ($('#vsend').onclick = async () => { try { await A.sendEmailVerification(A.auth.currentUser); toast('Bağlantı tekrar gönderildi') } catch (e) { toast(aerr(e)) } });
  $('#vcheck') && ($('#vcheck').onclick = async () => { await A.auth.currentUser.reload(); await A.auth.currentUser.getIdToken(true); S.user = A.auth.currentUser; if (!S.user.emailVerified) { toast('Henüz doğrulanmamış görünüyor.'); render(true) } else afterLogin() });
  $('#recheck') && ($('#recheck').onclick = () => afterLogin());
  $('#logout') && ($('#logout').onclick = () => A.signOut(A.auth));
}

const davetHash = () => { const m = /^#davet-([A-Z0-9]{4,12})$/i.exec(location.hash); if (m) { S.joinCode = m[1].toUpperCase(); S.amode = 'davet'; history.replaceState(null, '', location.pathname + '#ana') } };
davetHash();
addEventListener('hashchange', () => { davetHash(); render(true); window.scrollTo(0, 0) });

/* ---------- açılış ---------- */
async function loadContent() {
  const j = await (await fetch('books.json?v=' + VER)).json();
  S.cats = j.cats || []; S.books = j.books || [];
  try { S.quran = await (await fetch('quran-index.json?v=' + VER)).json() } catch (e) { S.quran = null }
  try { S.tmap = await (await fetch('tefsir-map.json?v=' + VER)).json() } catch (e) { S.tmap = null }
  try { S.tayet = await (await fetch('tefsir-ayet.json?v=' + VER)).json() } catch (e) { S.tayet = null }
}
let unsubs = [];
async function startFirebase() {
  const base = `https://www.gstatic.com/firebasejs/${FB_VER}/`;
  const [{ initializeApp }, fs, au] = await Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-firestore.js'), import(base + 'firebase-auth.js')]);
  const app = initializeApp(window.HALKA_FIREBASE);
  const auth = au.getAuth(app); S.authApi = { ...au, auth };
  const db = fs.getFirestore(app); S.fs = { ...fs, db };
  au.onAuthStateChanged(auth, u => { S.user = u; S.authReady = true; S.denied = false; S.needVerify = false; S.meUser = null; S.gid = null; unsubs.forEach(f => f()); unsubs = []; S.sess = {}; S.hist = {}; S.pass = {}; S.loading = {}; S.meta = {}; if (u) afterLogin(); else render(true) });
}
async function afterLogin() {
  const { db, ...fs } = S.fs, uid = S.user.uid, em = (S.user.email || '').toLowerCase(); S.denied = false; S.needVerify = false; S.amsg = '';
  try {
    let u = await fs.getDoc(fs.doc(db, 'users', uid));
    if (!u.exists()) {
      if (S.joining === 'davet' && S.joinCode) {
        const inv = await fs.getDoc(fs.doc(db, 'invites', S.joinCode));
        if (!inv.exists()) { S.denied = true; S.amsg = AERR['davet/yok']; render(true); return }
        await fs.setDoc(fs.doc(db, 'users', uid), { email: em, name: S.joinName || em.split('@')[0], group: inv.data().gid, role: 'member', invite: S.joinCode, at: Date.now() });
      } else {
        if (!S.user.emailVerified) { S.needVerify = true; render(true); return }
        let adm = isOwner(); if (!adm) { try { adm = (await fs.getDoc(fs.doc(db, 'admins', em))).exists() } catch (e) { adm = false } }
        if (!adm) { S.denied = true; render(true); return }
        const g = { owner: uid, email: em, name: 'Halkam', people: [], hidden: [], at: Date.now() };
        if (isOwner()) { // eski tek halkalı yapıdan taşı
          try { const pp = await fs.getDoc(fs.doc(db, 'group', 'people')); if (pp.exists()) g.people = (pp.data().names || []).filter(n => n !== 'Yasin') } catch (e) { }
        }
        await fs.setDoc(fs.doc(db, 'groups', uid), g);
        await fs.setDoc(fs.doc(db, 'users', uid), { email: em, name: S.joinName || (isOwner() ? 'Yasin' : em.split('@')[0]), group: uid, role: 'admin', at: Date.now() });
        if (isOwner()) { try { const old = await fs.getDocs(fs.collection(db, 'sessions')); for (const d of old.docs) { await fs.setDoc(fs.doc(db, 'groups', uid, 'sessions', d.id), d.data()); await fs.deleteDoc(d.ref) } } catch (e) { console.error(e) } }
      }
      u = await fs.getDoc(fs.doc(db, 'users', uid));
    }
    S.joining = null; S.meUser = { id: uid, ...u.data() }; S.gid = S.meUser.group;
  } catch (e) { console.error(e); S.denied = true; S.amsg = aerr(e); render(true); return }
  unsubs.forEach(f => f()); unsubs = [];
  unsubs.push(fs.onSnapshot(fs.doc(db, 'users', uid), d => { if (!d.exists()) { S.meUser = null; S.denied = true; S.amsg = 'Halkadan çıkarıldın; yeni bir davet koduyla katılabilirsin.'; render(true) } else { S.meUser = { id: uid, ...d.data() }; render() } }, e => console.error(e)));
  unsubs.push(fs.onSnapshot(fs.doc(db, 'groups', S.gid), d => { S.group = d.exists() ? d.data() : {}; render() }, e => console.error(e)));
  unsubs.push(fs.onSnapshot(fs.query(fs.collection(db, 'users'), fs.where('group', '==', S.gid)), q => { S.members = q.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.at || 0) - (b.at || 0)); render() }, e => console.error(e)));
  unsubs.push(fs.onSnapshot(fs.collection(db, 'groups', S.gid, 'sessions'), snap => {
    const m = {}; const H = {}; snap.forEach(d => { const x = d.data() || {}; if (d.id === '_zikir') { S.hz = x; return } if (d.id === '_sohbet') { S.sohbet = x; return } if (d.id.startsWith('_h_')) { const o = {}; for (const k in x) if (Array.isArray(x[k])) o[k] = x[k].map(String); H[d.id.slice(3)] = o; return } m[d.id] = { pos: Number(x.pos) || 0, present: Array.isArray(x.present) ? x.present.map(String) : undefined, reader: x.reader ? String(x.reader) : null, spin: Number(x.spin) || 0, done: x.done && typeof x.done === 'object' ? x.done : {} } });
    const fresh = []; for (const b in m) { const sp = m[b].spin; if (sp && m[b].reader && S.seen[b] !== undefined && S.seen[b] !== sp) fresh.push(b); S.seen[b] = sp }
    S.sess = m; S.hist = H; render(); for (const b of fresh) if (view() === 'kaynak-' + b) animate(b, present(b))
  }, e => console.error(e)));
  if (isAdmin()) unsubs.push(fs.onSnapshot(fs.query(fs.collection(db, 'invites'), fs.where('gid', '==', uid)), q => { S.invites = q.docs.map(d => ({ id: d.id, ...d.data() })); render() }, e => console.error(e)));
  if (isOwner()) unsubs.push(fs.onSnapshot(fs.collection(db, 'admins'), q => { S.admins = q.docs.map(d => d.id).sort(); render() }, e => console.error(e)));
  loadVecize().then(() => ezanPlanla(!ls.get('halka-ezan-soruldu', false)));
  render(true)
}
(async () => {
  render(true);
  try { await loadContent() } catch (e) { toast('Metinler yüklenemedi; internet bağlantını kontrol et.') }
  if (S.demo) { S.hist = ls.get('halka-demo-hist', {}); S.sess = ls.get('halka-demo-sess', {}); S.people = ls.get('halka-demo-people', null) }
  S.loaded = true; render(true);
  if (!S.demo) { try { await startFirebase() } catch (e) { console.error(e); S.authReady = true; toast('Firebase bağlantısı kurulamadı; internet bağlantını kontrol et.'); render(true) } }
})();
fsUygula();
