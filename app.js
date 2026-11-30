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
      img: Array.isArray(x.img) ? x.img.map(String).filter(u => /^content\//.test(u)) : [], q: B.questions === false ? [] : Array.isArray(x.q) && x.q.length ? x.q.map(String) : genQ(x.title) });
const genQ = t => { t = String(t || '').trim(); if (t.length > 60) t = t.slice(0, 57) + '…'; return [(t ? `“${t}” bölümünde` : 'Bu bölümde') + ' anlatılan ana konu neydi? Kısaca özetler misin?', 'Metin bu bölümde bize hangi mesajı vermek istiyor?', 'Bölümde geçen bir bilgiyi, örneği ya da delili metindeki hâliyle anlatır mısın?'] };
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
const modeSeg = () => `<div class="seg mode" role="tablist"><button data-mode="grup" class="${solo() ? '' : 'on'}" aria-selected="${!solo()}">👥 Halka ile oku</button><button data-mode="tek" class="${solo() ? 'on' : ''}" aria-selected="${solo()}">👤 Tek başıma oku</button></div>`;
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
const ezanMode = () => { const m = ls.get('halka-ezan', 'acik'); return m === 'kapali' ? 'kapali' : 'acik' };
let LNp = null;
async function lnPlugin() { if (!isNative()) return null; if (!LNp) LNp = import('./cap-core.js').then(m => m.registerPlugin('LocalNotifications')).catch(e => { console.error(e); S.ezanErr = 'Bildirim modülü yüklenemedi: ' + (e.message || e); return null }); return LNp }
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
  return true
}
async function ezanPlanla(sor) {
  const LN = await lnPlugin(); if (!LN) return; if (sor) ls.set('halka-ezan-soruldu', true);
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
        list.push({ id: (d.getFullYear() % 100) * 100000 + (d.getMonth() + 1) * 1000 + d.getDate() * 10 + i, title: `${ad} vakti · ${V[i]} · ${sh}`, body: v.kisa, largeBody: v.uzun, summaryText: 'Okuma Halkası', channelId: KANAL, smallIcon: 'ic_stat_halka', iconColor: '#1d3485', schedule: { at, allowWhileIdle: true } })
      })
    }
    await LN.schedule({ notifications: list });
    const q = await LN.getPending(); S.ezanDurum.kurulu = (q.notifications || []).length; S.ezanDurum.ilk = list[0] ? list[0].title : '';
    ls.set('halka-ezan-plan', Date.now()); if (sor) toast(`${S.ezanDurum.kurulu} vakit bildirimi kuruldu (${sh}, 25 gün)`); render()
  } catch (e) { console.error(e); S.ezanErr = 'Bildirim kurulamadı: ' + (e.message || e); if (sor) toast(S.ezanErr); render() }
}
async function ezanDene() {
  const LN = await lnPlugin(); if (!LN) { toast(S.ezanErr || 'Bildirim sadece Android uygulamasında çalışır.'); return }
  try {
    if (!(await ezanHazirla(LN, true))) { toast('Bildirim izni yok.'); render(); return }
    const v = vecizeMetni(Math.floor(Math.random() * 1000));
    await LN.schedule({ notifications: [{ id: 1, title: 'Deneme bildirimi', body: v.kisa, largeBody: v.uzun, channelId: KANAL, smallIcon: 'ic_stat_halka', iconColor: '#1d3485', schedule: { at: new Date(Date.now() + 10000), allowWhileIdle: true } }] });
    toast('10 saniye içinde bildirim gelmeli. Uygulamayı kapatabilirsin.')
  } catch (e) { toast('Deneme başarısız: ' + (e.message || e)) }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.meUser && Date.now() - ls.get('halka-ezan-plan', 0) > 6 * 3600e3) ezanPlanla(false) });
function ezanKart() {
  const V = bugunVakit(), m = ezanMode(), sh = sehir()[0], D = S.ezanDurum || {};
  const il = [...ILLER].sort((a, b) => a[0].localeCompare(b[0], 'tr'));
  let h = `<section><div class="card"><div class="row"><h3>🕌 Namaz vakitleri</h3><select id="sehir" style="margin-left:auto;width:auto">${il.map(x => `<option${x[0] === sh ? ' selected' : ''}>${esc(x[0])}</option>`).join('')}</select></div>
  <div class="vakit">${V.map((t, i) => `<div><small>${VAKIT[i]}</small><b>${t}</b></div>`).join('')}</div>`;
  if (isNative()) {
    h += `<p class="msg" style="margin:10px 0 4px">Vakit girince bildirim (bir âyet ya da hadis ile)</p><div class="seg ezan">${[['acik', '🔔 Açık'], ['kapali', 'Kapalı']].map(([k, t]) => `<button data-ezan="${k}" class="${m === k ? 'on' : ''}">${t}</button>`).join('')}</div>`;
    h += `<div class="row" style="margin-top:8px"><button class="small" id="ezandene">Deneme bildirimi gönder</button><span class="msg">${D.kapali ? 'Bildirimler kapalı' : D.izin && D.izin !== 'granted' ? '⚠ Bildirim izni yok' : D.kurulu != null ? `${D.kurulu} bildirim kurulu${D.tam && D.tam !== 'granted' ? ' · ⚠ tam zamanlı alarm izni yok' : ''}` : ''}${S.ezanErr ? ' · ' + esc(S.ezanErr) : ''}</span></div>`;
  } else h += `<p class="msg" style="margin:10px 0 0">Vakit bildirimleri Android uygulamasında çalışır.</p>`;
  return h + `</div></section>`
}

/* ---------- ana menü ---------- */
function home() {
  const P = people(), m = me(), d = new Date().toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' });
  let h = demoBar() + `<div class="hero"><div class="wrap"><div><h1>Okuma Halkası</h1><p>${esc(d)}${hijri() ? ' · ' + esc(hijri()) : ''}</p><p>${P.map(esc).join(', ')}</p>
  ${S.demo ? `<label class="me">Bu telefon:<select id="mesel"><option value="">Seç</option>${P.map(n => `<option${n === m ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label>` : `<p class="me">Sen: <b>${esc(m)}</b>${S.group && S.group.name ? ' · ' + esc(S.group.name) : ''}</p>`}</div>${rosette(P.length)}${modeSeg()}</div></div><div class="wrap">`;
  const active = Object.keys(S.sess).filter(id => sess(id).reader && getBook(id)).slice(0, 4);
  if (active.length && !solo()) h += `<section><h2>Şu an okunanlar</h2><p class="sub">Okuyucusu seçilmiş, devam eden bölümler</p>${active.map(id => `<a class="card" href="#kaynak-${esc(id)}"><div class="row"><span class="chip">${esc(getBook(id).t)}</span><span class="msg">Okuyan: ${esc(sess(id).reader)}</span></div></a>`).join('')}</section>`;
  const miss = solo() ? [] : Object.keys(S.hist).map(id => [id, missed(id)]).filter(([id, M]) => M.length && getBook(id));
  if (miss.length) h += `<section><h2>Eksiklerim</h2><p class="sub">Halkada olmadığın gün okunan bölümler</p>${miss.map(([id, M]) => `<a class="card" href="#telafi-${esc(id)}-${M[0]}"><div class="row"><span class="chip">${esc(getBook(id).t)}</span><span class="msg no" style="font-weight:700">❗ ${M.length} bölüm</span></div></a>`).join('')}</section>`;
  h += ezanKart();
  h += `<section><h2>Başlıklar</h2><p class="sub">${solo() ? 'Tek başına okuyorsun; ilerlemen sadece bu telefonda tutulur.' : 'Herkes aynı yeri açar; kaldığınız bölüm oradadır.'}</p><div class="cats">${S.cats.filter(c => !hiddenB().has('cat:' + c.id)).map((c, i) => `<a class="cat" style="background:${CATCOL[i % CATCOL.length]}" href="${c.id === 'kuran' ? '#kuran' : '#kat-' + esc(c.id)}"><h3>${esc(c.t)}</h3><p>${esc(c.a)}</p></a>`).join('')}</div></section>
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
  return topbar(back, 'Geri') + `<div class="wrap"><section><h2>${esc(title)}</h2><p class="sub">${esc(sub)}</p><input type="text" id="qfilter" placeholder="Sûre ara (ad ya da numara)" value="${esc(S.qfilter || '')}">
  <div>${rows.map(x => { const id = hrefFor(x), sid = id.replace('#kaynak-', ''), ps = pos(sid);
    return `<a class="srow" href="${id}"><span class="num">${x.n}</span><span><b>${esc(x.t)}</b><small>${x.ayat} âyet · ${x.yer} · ${x.bolum} bölüm${ps ? ` · ${Math.min(ps, x.bolum)} okundu` : ''}</small></span><span class="arn" lang="ar">${esc(x.ar)}</span></a>` }).join('')}</div></section></div>`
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
    h += `<p class="msg" style="margin:8px 0 0">👤 Tek başına okuma · ilerlemen sadece bu telefonda</p>` + body(cur);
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
      if (x.ayahs[0][0] === 1 && x.sure !== 1 && x.sure !== 9) h += `<p class="besmele" dir="rtl" lang="ar">بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ</p>`;
      h += x.ayahs.map(([n]) => {
        const v = D[n - 1] || ['', '', '']; let a = n, b = n; while (a > 1 && D[a - 2] && D[a - 2][2] === v[2]) a--; while (D[b] && D[b][2] === v[2]) b++;
        const meal = a === n ? `<p class="ml"><small>Diyanet İşleri meali</small>${esc(v[2])}${b > a ? ` <b>(${a}-${b})</b>` : ''}</p>` : `<p class="ml"><small>Diyanet İşleri meali</small><i>${a}. âyetle birlikte verildi.</i></p>`;
        return `<div class="ayah"><p class="ar" dir="rtl" lang="ar">${esc(v[0])} <span class="an">${arDigits(n)}</span></p><p class="ref">${esc(nm)} ${n}</p><p class="okn"><small>Türkçe okunuşu</small>${esc(v[1])}</p>${meal}</div>`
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
  if (!force && a && (a.id === 'uname' || a.id === 'note' || a.id === 'qfilter' || a.id === 'acmail' || a.id === 'myname' || a.id === 'gname')) return;
  const y = window.scrollY; let h;
  if (!S.demo && (!S.authReady)) { $('#app').innerHTML = `<div class="hero"><div class="wrap"><div><h1>Okuma Halkası</h1><p>Yükleniyor…</p></div></div></div>`; return }
  if (!S.demo && (!S.user || S.needVerify || S.denied)) { if (!force && a && /^(aemail|apass|jcode|jname)$/.test(a.id)) return; $('#app').innerHTML = loginView(); bindLogin(); return }
  if (!S.demo && !S.meUser) { $('#app').innerHTML = `<div class="hero"><div class="wrap"><div><h1>Okuma Halkası</h1><p>Halka açılıyor…</p></div></div></div>`; return }
  if (v.startsWith('oku-')) h = browseView(v.slice(4)); else if (v.startsWith('telafi-')) h = catchupView(v.slice(7)); else if (v.startsWith('kaynak-')) h = sessionView(v.slice(7)); else if (v.startsWith('icerik-')) h = contentsView(v.slice(7));
  else if (v === 'kuran') h = quranView(); else if (v === 'mealler' || v.startsWith('mealler-')) h = mealView(v.slice(8));
  else if (v.startsWith('kat-')) h = catView(v.slice(4));
  else if (v === 'kisiler') h = usersView(); else if (v === 'yukle') h = uploadView(); else if (v === 'notlar') h = notesView(); else h = home();
  $('#app').innerHTML = h; window.scrollTo(0, y); bind()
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
    $('#greset2') && ($('#greset2').onclick = () => enqueue(async () => { const q = await getDocs(collection(db, 'groups', S.gid, 'sessions')); for (const d of q.docs) await deleteDoc(d.ref); toast('İlerleme sıfırlandı') }));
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
    const m = {}; const H = {}; snap.forEach(d => { const x = d.data() || {}; if (d.id.startsWith('_h_')) { const o = {}; for (const k in x) if (Array.isArray(x[k])) o[k] = x[k].map(String); H[d.id.slice(3)] = o; return } m[d.id] = { pos: Number(x.pos) || 0, present: Array.isArray(x.present) ? x.present.map(String) : undefined, reader: x.reader ? String(x.reader) : null, spin: Number(x.spin) || 0, done: x.done && typeof x.done === 'object' ? x.done : {} } });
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
