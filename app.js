'use strict';

/* =========================================================
   Gelişim Takip — namaz, opsiyonel hedefler, program ve hedef takibi
   Tüm veriler cihazda (localStorage) saklanır.
   ========================================================= */

/* ---------- Sabitler ---------- */
const TIME_KEYS = ['imsak', 'gunes', 'ogle', 'ikindi', 'aksam', 'yatsi'];
const TIME_LABELS = { imsak: 'İmsak', gunes: 'Güneş', ogle: 'Öğle', ikindi: 'İkindi', aksam: 'Akşam', yatsi: 'Yatsı' };
const PRAYERS = [
  { name: 'Sabah', t: 'imsak' },
  { name: 'Öğle', t: 'ogle' },
  { name: 'İkindi', t: 'ikindi' },
  { name: 'Akşam', t: 'aksam' },
  { name: 'Yatsı', t: 'yatsi' },
];
// Her namazın vakti bir sonraki vakitte çıkar
const PRAYER_END = [
  { t: 'gunes', label: 'Güneş doğuşuna', from: 'Güneş doğuşundan' },
  { t: 'ikindi', label: 'İkindi ezanına', from: 'İkindi ezanından' },
  { t: 'aksam', label: 'Akşam ezanına', from: 'Akşam ezanından' },
  { t: 'yatsi', label: 'Yatsı ezanına', from: 'Yatsı ezanından' },
  { t: 'imsak', label: 'İmsak vaktine', from: 'İmsaktan', nextDay: true },
];
const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const WEEKDAYS_SHORT = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
const DAYS_LONG = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
const LEVEL_TEXT = ['Henüz kılınmadı', '1 vakit', '2 vakit', '3 vakit', '4 vakit', '5 vakit tamam 💜'];
const HABIT_SUGGESTIONS = ['Kur\'an oku', 'Kitap oku (20 sayfa)', 'Yürüyüş', 'Zikir / tesbih', '2 L su iç'];

const CITIES = [
  ['Adana', 37.0000, 35.3213], ['Ankara', 39.9334, 32.8597], ['Antalya', 36.8969, 30.7133],
  ['Balıkesir', 39.6484, 27.8826], ['Bursa', 40.1885, 29.0610], ['Denizli', 37.7765, 29.0864],
  ['Diyarbakır', 37.9144, 40.2306], ['Edirne', 41.6772, 26.5557], ['Elazığ', 38.6810, 39.2264],
  ['Erzurum', 39.9000, 41.2700], ['Eskişehir', 39.7767, 30.5206], ['Gaziantep', 37.0662, 37.3833],
  ['Hatay', 36.2028, 36.1606], ['İstanbul', 41.0082, 28.9784], ['İzmir', 38.4237, 27.1428],
  ['Kahramanmaraş', 37.5858, 36.9371], ['Kayseri', 38.7312, 35.4787], ['Kocaeli', 40.7654, 29.9408],
  ['Konya', 37.8746, 32.4932], ['Malatya', 38.3552, 38.3095], ['Manisa', 38.6191, 27.4289],
  ['Mersin', 36.8121, 34.6415], ['Ordu', 40.9839, 37.8764], ['Sakarya', 40.7569, 30.3781],
  ['Samsun', 41.2928, 36.3313], ['Sivas', 39.7477, 37.0179], ['Şanlıurfa', 37.1591, 38.7969],
  ['Tekirdağ', 40.9781, 27.5117], ['Trabzon', 41.0015, 39.7178], ['Van', 38.4891, 43.4089],
];

const STORE_KEY = 'gelisim_takip_v1';

/* ---------- Depolama (localStorage yoksa bellekte tutar) ---------- */
const memStore = {};
const store = {
  get(k) {
    try { const v = localStorage.getItem(k); if (v !== null) return v; } catch (e) { /* yok say */ }
    return k in memStore ? memStore[k] : null;
  },
  set(k, v) {
    memStore[k] = v;
    try { localStorage.setItem(k, v); } catch (e) { /* yok say */ }
  },
};

function defaultHabits(oldTimes) {
  const t = oldTimes || ['12:30', '22:00'];
  return [
    { id: 'spor1', name: 'Spor · 1. set', time: t[0] || '' },
    { id: 'spor2', name: 'Spor · 2. set', time: t[1] || '' },
  ];
}

function defaultState() {
  return {
    version: 2,
    days: {},                       // "2026-11-05": { p:[0,0,0,0,0], h:{habitId:1}, events:[], note:'' }
    habits: defaultHabits(),        // opsiyonel günlük hedefler (spor vb.) — eklenip çıkarılabilir
    goals: { week: {}, month: {} }, // "2026-W45": [{id,text,done}], "2026-11": [...]
    // auto: takvimde kaçırılan namazlar kazaya kendiliğinden eklenir / kılındı işaretlenince düşer
    // trackFrom: kaçırılanların hangi günden itibaren sayılacağı ('' = ilk işaretlenen gün)
    kaza: { counts: { sabah: 0, ogle: 0, ikindi: 0, aksam: 0, yatsi: 0, vitir: 0 }, vitir: true, dailyGoal: 0, log: [], imported: {}, auto: true, trackFrom: '' },
    settings: {
      city: 'İstanbul', lat: 41.0082, lng: 28.9784,
      notify: false,  // namaz bildirimleri
      // Namaz başına bildirim (0 = kapalı):
      //   pre = ezandan kaç dk önce "ezana X dk kaldı"
      //   end = vakit çıkmadan (sonraki ezandan) kaç dk önce "kıldın mı?"
      //   ask = "kıldın mı?" ne zaman: 'off' | 'after' (ezandan askMin dk sonra)
      //         | 'end' (sonraki vakitten askMin dk önce) | 'clock' (askTime saatinde)
      //   late = kılınmadıysa vakit çıkmadan kaç dk önce son hatırlatma (0 = kapalı)
      pn: [0, 1, 2, 3, 4].map(() => ({ pre: 30, ask: 'after', askMin: 60, askTime: '', late: 30 })),
      pre: 30,        // (eski genel ayar; geçiş için tutuluyor)
      check: 15,      // vakitten kaç dk sonra "kıldın mı?" (0 = kapalı)
      habitNotify: true,
      theme: 'light', // 'light' | 'dark' | 'system'
      lateVib: 'long', // son hatırlatma titreşimi: 'normal' | 'long' | 'xlong'
    },
  };
}

function loadState() {
  const def = defaultState();
  let s = null;
  try { s = JSON.parse(store.get(STORE_KEY)); } catch (e) { s = null; }
  if (!s || typeof s !== 'object') return def;
  const old = s.settings || {};
  const out = {
    ...def, ...s,
    version: 2,
    goals: { week: { ...(s.goals && s.goals.week) }, month: { ...(s.goals && s.goals.month) } },
    settings: { ...def.settings, ...old },
    days: s.days || {},
    habits: Array.isArray(s.habits) ? s.habits : defaultHabits(old.sportTimes),
  };
  // v1 → v2 geçişi: spor setleri artık opsiyonel hedef
  if ('sportNotify' in old && !('habitNotify' in old)) out.settings.habitNotify = old.sportNotify;
  // v2 → v3: genel önce/sonra ayarı her namaza ayrı ayrı taşınır
  if (!Array.isArray(old.pn) || old.pn.length !== 5) {
    out.settings.pn = [0, 1, 2, 3, 4].map(() => ({ pre: Number(out.settings.pre) || 0, check: Number(out.settings.check) || 0 }));
  }
  // v3 → v4: "kıldın mı?" artık vakitten sonra değil, vakit çıkmadan önce sorulur
  out.settings.pn = out.settings.pn.map(x => ('end' in x || 'ask' in x) ? x : { pre: Number(x.pre) || 0, end: Number(x.check) ? 30 : 0 });
  // v4 → v5: "kıldın mı?" istenen zamanda: ezandan sonra / vakit çıkmadan / belirli saatte
  out.settings.pn = out.settings.pn.map(x => ('ask' in x) ? x : {
    pre: Number(x.pre) || 0, ask: Number(x.end) ? 'end' : 'off', askMin: Number(x.end) || 30, askTime: '',
  });
  // v5 → v6: kılınmadıysa son hatırlatma
  out.settings.pn.forEach(x => { if (!('late' in x)) x.late = 30; });
  const kz = s.kaza || {};
  out.kaza = { ...def.kaza, ...kz, counts: { ...def.kaza.counts, ...(kz.counts || {}) },
    log: Array.isArray(kz.log) ? kz.log : [], imported: kz.imported || {} };
  delete out.settings.sportNotify; delete out.settings.sportTimes; delete out.settings.sportText; delete out.settings.before;
  for (const d of Object.values(out.days)) {
    if (!d.h) d.h = {};
    if (Array.isArray(d.s)) { if (d.s[0]) d.h.spor1 = 1; if (d.s[1]) d.h.spor2 = 1; delete d.s; }
    if (!Array.isArray(d.p)) d.p = [0, 0, 0, 0, 0];
    if (!Array.isArray(d.events)) d.events = [];
  }
  return out;
}

let state = loadState();
function save() { store.set(STORE_KEY, JSON.stringify(state)); }
save();

const ui = {
  viewYear: new Date().getFullYear(),
  viewMonth: new Date().getMonth(),
  openDay: null,
  sheet: null, // 'settings' | 'habits'
  goalTab: 'week',
  weekOffset: 0,
  monthOffset: 0,
  tab: 'takip', // 'takip' | 'kaza'
  kazaEdit: null,
  kazaRange: null,
};

/* ---------- Tarih yardımcıları ---------- */
const pad = n => String(n).padStart(2, '0');
const keyOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const todayKey = () => keyOf(new Date());
const hhmm = mins => `${pad(Math.floor(mins / 60) % 24)}:${pad(mins % 60)}`;
function atTime(date, str) {
  const [h, m] = str.split(':').map(Number);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), h, m, 0, 0);
}
function isoWeek(d) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = t.getUTCFullYear();
  const w = Math.ceil(((t - Date.UTC(y, 0, 1)) / 864e5 + 1) / 7);
  return `${y}-W${pad(w)}`;
}
function mondayOf(d) { const wd = (d.getDay() + 6) % 7; return addDays(d, -wd); }
function longDate(d) { return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()} ${DAYS_LONG[d.getDay()]}`; }
function hijri(d) {
  try {
    return new Intl.DateTimeFormat('tr-TR-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', year: 'numeric' })
      .format(d).replace(/\s*(AH|Hicri)$/i, '') + ' H.';
  } catch (e) { return ''; }
}
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);

/* ---------- Namaz vakti hesabı (çevrimdışı yedek) ----------
   Diyanet yöntemi: İmsak 18°, Yatsı 17°, İkindi Şafii (1 gölge boyu),
   temkin farkları: Güneş −7, Öğle +5, İkindi +4, Akşam +7 dk.
   Diyanet takviminden ±1-2 dk sapabilir. */
const PrayerCalc = (() => {
  const rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;
  const sin = d => Math.sin(rad(d)), cos = d => Math.cos(rad(d)), tan = d => Math.tan(rad(d));
  const asin = x => deg(Math.asin(x)), acos = x => deg(Math.acos(x));
  const atan2 = (y, x) => deg(Math.atan2(y, x)), acot = x => deg(Math.atan(1 / x));
  const fix = (a, b) => { a = a - b * Math.floor(a / b); return a < 0 ? a + b : a; };

  function julian(y, m, d) {
    if (m <= 2) { y -= 1; m += 12; }
    const A = Math.floor(y / 100), B = 2 - A + Math.floor(A / 4);
    return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5;
  }
  function sunPos(jd) {
    const D = jd - 2451545.0;
    const g = fix(357.529 + 0.98560028 * D, 360);
    const q = fix(280.459 + 0.98564736 * D, 360);
    const L = fix(q + 1.915 * sin(g) + 0.020 * sin(2 * g), 360);
    const e = 23.439 - 0.00000036 * D;
    const RA = fix(atan2(cos(e) * sin(L), cos(L)) / 15, 24);
    return { decl: asin(sin(e) * sin(L)), eqt: q / 15 - RA };
  }
  function compute(date, lat, lng, tz) {
    const jd = julian(date.getFullYear(), date.getMonth() + 1, date.getDate()) - lng / (15 * 24);
    const midDay = t => fix(12 - sunPos(jd + t).eqt, 24);
    const angleTime = (angle, t, ccw) => {
      const decl = sunPos(jd + t).decl;
      const x = (-sin(angle) - sin(decl) * sin(lat)) / (cos(decl) * cos(lat));
      const tt = acos(Math.max(-1, Math.min(1, x))) / 15;
      return midDay(t) + (ccw ? -tt : tt);
    };
    const asrTime = (f, t) => {
      const decl = sunPos(jd + t).decl;
      return angleTime(-acot(f + tan(Math.abs(lat - decl))), t);
    };
    const raw = {
      imsak: angleTime(18, 5 / 24, true),
      gunes: angleTime(0.833, 6 / 24, true),
      ogle: midDay(12 / 24),
      ikindi: asrTime(1, 13 / 24),
      aksam: angleTime(0.833, 18 / 24),
      yatsi: angleTime(17, 18 / 24),
    };
    const temkin = { imsak: 0, gunes: -7, ogle: 5, ikindi: 4, aksam: 7, yatsi: 0 };
    const out = {};
    for (const k of TIME_KEYS) {
      const h = fix(raw[k] + tz - lng / 15, 24);
      out[k] = hhmm((Math.round(h * 60) + temkin[k] + 1440) % 1440);
    }
    return out;
  }
  return { compute };
})();

/* ---------- Namaz vakitleri: önce çevrimiçi (Diyanet yöntemi), yoksa hesap ---------- */
const Times = {
  mem: {},
  pending: {},
  monthKey(y, m) {
    const s = state.settings;
    return `pt|${Number(s.lat).toFixed(3)}|${Number(s.lng).toFixed(3)}|${y}-${m}`;
  },
  get(date) {
    const y = date.getFullYear(), m = date.getMonth() + 1, k = this.monthKey(y, m);
    let month = this.mem[k];
    if (!month) {
      try { const raw = store.get(k); if (raw) month = this.mem[k] = JSON.parse(raw); } catch (e) { /* yok say */ }
    }
    if (!month) this.fetchMonth(y, m);
    const d = month && month.days[date.getDate()];
    if (d) return { ...d, src: 'online' };
    const s = state.settings;
    return { ...PrayerCalc.compute(date, Number(s.lat), Number(s.lng), -date.getTimezoneOffset() / 60), src: 'calc' };
  },
  async fetchMonth(y, m) {
    const k = this.monthKey(y, m);
    if (this.pending[k] || typeof fetch !== 'function') return;
    this.pending[k] = true;
    const s = state.settings;
    try {
      const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = ctrl && setTimeout(() => ctrl.abort(), 8000);
      const url = `https://api.aladhan.com/v1/calendar/${y}/${m}?latitude=${s.lat}&longitude=${s.lng}&method=13`;
      const res = await fetch(url, ctrl ? { signal: ctrl.signal } : undefined);
      if (timer) clearTimeout(timer);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const json = await res.json();
      const days = {};
      const c = v => String(v).slice(0, 5);
      for (const item of json.data) {
        const t = item.timings;
        days[parseInt(item.date.gregorian.day, 10)] = {
          imsak: c(t.Fajr), gunes: c(t.Sunrise), ogle: c(t.Dhuhr),
          ikindi: c(t.Asr), aksam: c(t.Maghrib), yatsi: c(t.Isha),
        };
      }
      const month = { days, fetched: Date.now() };
      this.mem[k] = month;
      store.set(k, JSON.stringify(month));
      onTimesUpdated();
    } catch (e) {
      // Çevrimdışı ya da erişilemiyor: hesaplanan vakitler kullanılmaya devam eder.
    }
  },
};

function onTimesUpdated() {
  pushWidget();
  renderWidget();
  renderToday();
  if (ui.openDay) renderDayModal();
  scheduleNotifications();
}

/* ---------- Gün verisi ---------- */
function getDay(key, create) {
  let d = state.days[key];
  if (!d && create) d = state.days[key] = { p: [0, 0, 0, 0, 0], h: {}, events: [], note: '' };
  return d;
}
const prayerCount = key => { const d = state.days[key]; return d ? d.p.filter(Boolean).length : 0; };
// Yıldız = o gün tamamlanan opsiyonel hedef sayısı (sonradan silinen hedefler de geçmişte sayılır)
const starCount = key => { const d = state.days[key]; return d && d.h ? Object.values(d.h).filter(Boolean).length : 0; };
const starsText = n => n <= 0 ? '' : n <= 5 ? '★'.repeat(n) : `★×${n}`;

// İşaretleme: namazlarda ne zaman ve nereden işaretlendiği de kaydedilir (analiz için)
//   d.pt[i] = işaretlenme zamanı (ms), d.ps[i] = kaynak: 'app' | 'widget' | 'bildirim'
function setItem(key, kind, id, value, meta) {
  const d = getDay(key, true);
  if (kind === 'p') {
    const i = Number(id);
    const was = !!d.p[i];
    d.p[i] = value ? 1 : 0;
    if (!Array.isArray(d.pt)) d.pt = [0, 0, 0, 0, 0];
    if (!Array.isArray(d.ps)) d.ps = ['', '', '', '', ''];
    if (value && !was) { d.pt[i] = (meta && meta.at) || Date.now(); d.ps[i] = (meta && meta.src) || 'app'; }
    if (!value) { d.pt[i] = 0; d.ps[i] = ''; }
  } else { if (value) d.h[id] = 1; else delete d.h[id]; }
}

function toggleItem(key, kind, id) {
  if (key > todayKey()) { toast('İleri tarihli günler işaretlenemez.'); return; }
  const d = getDay(key, true);
  const was = kind === 'p' ? !!d.p[Number(id)] : !!d.h[id];
  const beforeP = prayerCount(key);
  setItem(key, kind, id, !was);
  save();
  if (kind === 'p' && prayerCount(key) === 5 && beforeP < 5) toast('Maşallah! 5 vakit tamam 💜', 'purple');
  else if (kind === 'h' && !was) toast(`+1 ★ · ${starCount(key)} yıldız`, 'gold');
  renderAll();
  scheduleNotifications();
}

/* ---------- Bileşenler ---------- */
function checklistHTML(key) {
  const d = getDay(key) || { p: [0, 0, 0, 0, 0], h: {} };
  const times = Times.get(parseKey(key));
  const future = key > todayKey();
  const pc = prayerCount(key), sc = starCount(key);
  const dis = future ? 'disabled' : '';
  const habits = state.habits;
  return `
    <div class="sec-title"><span>Namaz</span><span>${pc}/5</span></div>
    <div class="chips">
      ${PRAYERS.map((p, i) => `
        <button class="chip ${d.p[i] ? 'on' : ''}" data-act="toggle" data-kind="p" data-id="${i}" data-key="${key}" ${dis}>
          <span class="ck"></span><span class="chip-name">${p.name}</span><span class="chip-time">${times[p.t]}</span>
        </button>`).join('')}
    </div>
    <div class="progress lvl-${pc}"><div style="width:${pc * 20}%"></div></div>
    <div class="progress-label"><span>${future ? 'Bu gün henüz gelmedi' : LEVEL_TEXT[pc]}</span><span>${pc}/5</span></div>
    <div class="sec-title"><span>Opsiyonel hedefler <span class="star-inline">${starsText(sc)}</span></span>
      <button class="link-btn" data-act="open-habits">${habits.length ? 'Düzenle' : '＋ Ekle'}</button></div>
    ${habits.length ? `<div class="chips habits">
      ${habits.map(h => `
        <button class="chip star ${d.h && d.h[h.id] ? 'on' : ''}" data-act="toggle" data-kind="h" data-id="${esc(h.id)}" data-key="${key}" ${dis}>
          <span class="ck"></span><span class="chip-name">${esc(h.name)}</span><span class="chip-time">${h.time ? '🔔 ' + esc(h.time) : 'hatırlatma yok'}</span>
        </button>`).join('')}
    </div>` : '<div class="empty-note">Opsiyonel hedef yok. Spor, kitap okuma gibi günlük hedefler ekleyebilirsin; her biri günün üstünde ★ olur.</div>'}`;
}

function renderHeader() {
  const now = new Date();
  const h = hijri(now);
  document.getElementById('todayLabel').textContent = longDate(now) + (h ? ' · ' + h : '');
}

function nextPrayerInfo(now) {
  const t = Times.get(now);
  let current = null;
  for (const k of TIME_KEYS) {
    const at = atTime(now, t[k]);
    if (at > now) return { next: k, at, current, times: t };
    current = k;
  }
  const tm = addDays(now, 1);
  const t2 = Times.get(tm);
  return { next: 'imsak', at: atTime(tm, t2.imsak), current: 'yatsi', times: t, tomorrow: true };
}

function renderWidget() {
  const now = new Date();
  const info = nextPrayerInfo(now);
  const diff = Math.max(0, Math.floor((info.at - now) / 1000));
  const h = Math.floor(diff / 3600), m = Math.floor(diff % 3600 / 60), s = diff % 60;
  document.getElementById('pwLabel').textContent = `${TIME_LABELS[info.next]}${info.tomorrow ? ' (yarın)' : ''}`;
  document.getElementById('pwTime').textContent = hhmm(info.at.getHours() * 60 + info.at.getMinutes());
  document.getElementById('pwCount').textContent = h ? `${h} sa ${m} dk kaldı` : `${m} dk ${pad(s)} sn kaldı`;
  const pop = document.getElementById('timesPopover');
  if (!pop.hidden) renderPopover(info);
}

function renderPopover(info) {
  info = info || nextPrayerInfo(new Date());
  const s = state.settings;
  const pop = document.getElementById('timesPopover');
  pop.innerHTML = `
    <h3>${esc(s.city)} · Bugün</h3>
    <div class="src">${info.times.src === 'online' ? 'Diyanet hesaplama yöntemi (aladhan.com, canlı)' : 'Diyanet yöntemiyle cihazda hesaplandı (çevrimdışı)'}</div>
    <ul class="times-list">
      ${TIME_KEYS.map(k => `<li class="${k === info.current ? 'now' : ''} ${k === info.next && !info.tomorrow ? 'next' : ''}"><span>${TIME_LABELS[k]}</span><span>${info.times[k]}</span></li>`).join('')}
    </ul>
    <div class="hint" style="margin-top:8px">Şehri ayarlardan değiştirebilirsin.</div>`;
}

function renderCalendar() {
  const y = ui.viewYear, m = ui.viewMonth;
  document.getElementById('monthTitle').textContent = `${MONTHS[m]} ${y}`;
  document.getElementById('weekdays').innerHTML = WEEKDAYS_SHORT.map(w => `<div>${w}</div>`).join('');
  const first = new Date(y, m, 1);
  const lead = (first.getDay() + 6) % 7;
  const count = new Date(y, m + 1, 0).getDate();
  const tk = todayKey();
  let html = '';
  for (let i = 0; i < lead; i++) html += '<div class="cell empty"></div>';
  for (let day = 1; day <= count; day++) {
    const key = `${y}-${pad(m + 1)}-${pad(day)}`;
    const d = state.days[key];
    const pc = prayerCount(key), sc = starCount(key);
    const cls = ['cell', `lvl-${pc}`, key === tk ? 'today' : '', key > tk ? 'future' : ''].join(' ');
    const events = d && d.events ? [...d.events].sort((a, b) => (a.time || '').localeCompare(b.time || '')) : [];
    html += `
      <button class="${cls}" data-act="open-day" data-key="${key}" aria-label="${day} ${MONTHS[m]}: ${pc} vakit, ${sc} yıldız">
        <span class="num">${day}</span>
        ${sc ? `<span class="stars">${starsText(sc)}</span>` : ''}
        <div class="ev-list">${events.slice(0, 2).map(e => `<div>${e.time ? esc(e.time) + ' ' : ''}${esc(e.title)}</div>`).join('')}${events.length > 2 ? `<div>+${events.length - 2} daha</div>` : ''}</div>
        ${pc ? `<span class="pc">${pc}/5</span>` : ''}
        ${events.length ? `<span class="ev-badge">${events.length}</span>` : ''}
      </button>`;
  }
  document.getElementById('calGrid').innerHTML = html;
}

function renderToday() {
  const key = todayKey();
  const st = ui.nstatus;
  const warn = st && st.problems ? `<button class="warn" data-act="open-settings">⚠️ Bildirimler uygulama kapalıyken gelmeyebilir — ${st.problems} ayar eksik. <b>Düzelt</b></button>` : '';
  document.getElementById('todayCard').innerHTML = `${warn}
    <h3><span>Bugün</span><button class="pill-btn" data-act="open-day" data-key="${key}">Program & not</button></h3>
    ${checklistHTML(key)}`;
}

function goalPeriod() {
  const now = new Date();
  if (ui.goalTab === 'week') {
    const d = addDays(now, ui.weekOffset * 7);
    const mon = mondayOf(d), sun = addDays(mon, 6);
    const label = mon.getMonth() === sun.getMonth()
      ? `${mon.getDate()}–${sun.getDate()} ${MONTHS[sun.getMonth()]}`
      : `${mon.getDate()} ${MONTHS[mon.getMonth()]} – ${sun.getDate()} ${MONTHS[sun.getMonth()]}`;
    const rel = ui.weekOffset === 0 ? 'Bu hafta' : ui.weekOffset === -1 ? 'Geçen hafta' : ui.weekOffset === 1 ? 'Gelecek hafta' : '';
    return { bucket: 'week', key: isoWeek(d), label: rel ? `${rel} · ${label}` : label };
  }
  const d = new Date(now.getFullYear(), now.getMonth() + ui.monthOffset, 1);
  const rel = ui.monthOffset === 0 ? 'Bu ay · ' : '';
  return { bucket: 'month', key: `${d.getFullYear()}-${pad(d.getMonth() + 1)}`, label: `${rel}${MONTHS[d.getMonth()]} ${d.getFullYear()}` };
}

function renderGoals() {
  const per = goalPeriod();
  const list = state.goals[per.bucket][per.key] || [];
  const done = list.filter(g => g.done).length;
  document.getElementById('goalsCard').innerHTML = `
    <h3><span>Haftalık / aylık hedefler</span>
      <span class="tabs">
        <button class="${ui.goalTab === 'week' ? 'on' : ''}" data-act="goal-tab" data-tab="week">Haftalık</button>
        <button class="${ui.goalTab === 'month' ? 'on' : ''}" data-act="goal-tab" data-tab="month">Aylık</button>
      </span>
    </h3>
    <div class="period">
      <button class="icon-btn" data-act="goal-shift" data-d="-1" aria-label="Önceki">‹</button>
      <span>${per.label}${list.length ? ` · ${done}/${list.length}` : ''}</span>
      <button class="icon-btn" data-act="goal-shift" data-d="1" aria-label="Sonraki">›</button>
    </div>
    <ul class="items">
      ${list.length ? list.map(g => `
        <li class="${g.done ? 'done' : ''}">
          <input type="checkbox" ${g.done ? 'checked' : ''} data-act="goal-check" data-id="${g.id}">
          <span class="txt">${esc(g.text)}</span>
          <button class="del" data-act="goal-del" data-id="${g.id}" aria-label="Sil">×</button>
        </li>`).join('') : `<li class="empty-note" style="background:none;border:none">Henüz hedef yok. Örn: “${per.bucket === 'week' ? 'Mülk suresini oku' : 'Bir kitap bitir'}”</li>`}
    </ul>
    <form class="add-row" data-form="goal">
      <input name="text" placeholder="${per.bucket === 'week' ? 'Bu haftanın hedefi…' : 'Bu ayın hedefi…'}" maxlength="140" autocomplete="off">
      <button class="pill-btn primary" type="submit">Ekle</button>
    </form>`;
}

function streak() {
  let n = 0;
  let d = new Date();
  if (prayerCount(keyOf(d)) < 5) d = addDays(d, -1); // bugün henüz bitmediyse dünden say
  while (prayerCount(keyOf(d)) >= 5) { n++; d = addDays(d, -1); }
  return n;
}

function renderStats() {
  const y = ui.viewYear, m = ui.viewMonth;
  const count = new Date(y, m + 1, 0).getDate();
  const tk = todayKey();
  let full = 0, prayers = 0, stars = 0, elapsed = 0;
  for (let day = 1; day <= count; day++) {
    const key = `${y}-${pad(m + 1)}-${pad(day)}`;
    if (key > tk) break;
    elapsed++;
    const pc = prayerCount(key);
    if (pc >= 5) full++;
    prayers += pc;
    stars += starCount(key);
  }
  const pr = elapsed ? Math.round(prayers / (elapsed * 5) * 100) : 0;
  document.getElementById('statsCard').innerHTML = `
    <h3><span>${MONTHS[m]} özeti</span></h3>
    <div class="stats">
      <div class="stat"><b>${full}</b><span>gün 5 vakit 💜</span></div>
      <div class="stat"><b>${streak()}</b><span>gün üst üste 5 vakit</span></div>
      <div class="stat"><b>%${pr}</b><span>namaz (${prayers}/${elapsed * 5})</span></div>
      <div class="stat"><b>${stars} ★</b><span>opsiyonel hedef</span></div>
    </div>`;
}

function renderDayModal() {
  const key = ui.openDay;
  const modal = document.getElementById('dayModal');
  if (!key) { modal.hidden = true; return; }
  const date = parseKey(key);
  const d = getDay(key) || { events: [], note: '' };
  const events = [...(d.events || [])].sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
  const h = hijri(date);
  document.getElementById('daySheet').innerHTML = `
    <div class="sheet-head">
      <div>
        <h2>${longDate(date)}</h2>
        <div class="muted">${h}${key === todayKey() ? ' · Bugün' : ''}</div>
      </div>
      <div class="sheet-nav">
        <button class="icon-btn" data-act="day-shift" data-d="-1" aria-label="Önceki gün">‹</button>
        <button class="icon-btn" data-act="day-shift" data-d="1" aria-label="Sonraki gün">›</button>
        <button class="icon-btn" data-act="close" aria-label="Kapat">×</button>
      </div>
    </div>
    ${checklistHTML(key)}
    <div class="sec-title"><span>Program</span><span>${events.length || ''}</span></div>
    <ul class="items">
      ${events.length ? events.map(e => `
        <li>
          <span class="time">${e.time ? esc(e.time) : '—'}</span>
          <span class="txt">${esc(e.title)}</span>
          <button class="del" data-act="event-del" data-id="${e.id}" aria-label="Sil">×</button>
        </li>`).join('') : '<li class="empty-note" style="background:none;border:none">Bu gün için program yok.</li>'}
    </ul>
    <form class="add-row" data-form="event">
      <input type="time" name="time">
      <input name="title" placeholder="Program ekle (örn. Diş hekimi)" maxlength="120" autocomplete="off">
      <button class="pill-btn primary" type="submit">Ekle</button>
    </form>
    <div class="sec-title"><span>Not</span></div>
    <textarea class="field" id="dayNote" placeholder="Bu güne dair notun…">${esc(d.note || '')}</textarea>`;
  modal.hidden = false;
}

function renderHabits() {
  const list = state.habits;
  const unused = HABIT_SUGGESTIONS.filter(sug => !list.some(h => h.name === sug));
  document.getElementById('settingsSheet').innerHTML = `
    <div class="sheet-head">
      <div><h2>Opsiyonel hedefler</h2><div class="muted">Her gün yaptığın hedef, takvimde o günün üstüne bir ★ ekler.</div></div>
      <button class="icon-btn" data-act="close" aria-label="Kapat">×</button>
    </div>
    <ul class="items">
      ${list.length ? list.map(h => `
        <li class="habit-row">
          <input class="field" data-habit="${esc(h.id)}" data-field="name" value="${esc(h.name)}" maxlength="40" aria-label="Hedef adı">
          <input class="field" type="time" data-habit="${esc(h.id)}" data-field="time" value="${esc(h.time || '')}" aria-label="Hatırlatma saati" title="Hatırlatma saati (boş = hatırlatma yok)">
          <button class="del" data-act="habit-del" data-id="${esc(h.id)}" aria-label="Sil">×</button>
        </li>`).join('') : '<li class="empty-note" style="background:none;border:none">Hiç opsiyonel hedef yok.</li>'}
    </ul>
    <form class="add-row" data-form="habit">
      <input name="name" placeholder="Yeni hedef (örn. Spor, Kitap oku)" maxlength="40" autocomplete="off">
      <input type="time" name="time" title="Hatırlatma saati (isteğe bağlı)">
      <button class="pill-btn primary" type="submit">Ekle</button>
    </form>
    ${unused.length ? `<div class="sugs">${unused.map(sug => `<button class="pill-btn" data-act="habit-sug" data-name="${esc(sug)}">＋ ${esc(sug)}</button>`).join('')}</div>` : ''}
    <p class="hint">Saat girersen o saatte hatırlatılır (o gün yapmadıysan). Bir hedefi silmek geçmiş günlerdeki yıldızlarını silmez.</p>`;
}

function renderSettings() {
  const s = state.settings;
  const known = CITIES.some(c => c[0] === s.city);
  const perm = Native.LN ? 'telefon bildirimi' : typeof Notification === 'undefined' ? 'desteklenmiyor' :
    Notification.permission === 'granted' ? 'izin verildi' : Notification.permission === 'denied' ? 'engellendi' : 'izin istenmedi';
  const MINS = [0, 5, 10, 15, 20, 30, 45, 60, 90, 120];
  const opt = (vals, cur, label) => vals.map(v => `<option value="${v}" ${Number(cur) === v ? 'selected' : ''}>${label(v)}</option>`).join('');
  document.getElementById('settingsSheet').innerHTML = `
    <div class="sheet-head"><h2>Ayarlar</h2><button class="icon-btn" data-act="close" aria-label="Kapat">×</button></div>
    <div class="form-grid">
      <label>Tema
        <span class="tabs theme-pick">
          ${[['light', '☀️ Açık'], ['dark', '🌙 Koyu'], ['system', '📱 Sistem']].map(([v, l]) =>
            `<button type="button" class="${(s.theme || 'light') === v ? 'on' : ''}" data-act="theme" data-v="${v}">${l}</button>`).join('')}
        </span>
      </label>
      <hr class="sep">
      <label>Şehir (namaz vakitleri)
        <select class="field" id="setCity">
          ${CITIES.map(c => `<option ${c[0] === s.city ? 'selected' : ''}>${c[0]}</option>`).join('')}
          ${known ? '' : `<option selected>${esc(s.city)}</option>`}
        </select>
      </label>
      <div class="form-row">
        <button class="pill-btn" data-act="geo">📍 Konumumu kullan</button>
        <span class="hint">Şu an: ${Number(s.lat).toFixed(3)}, ${Number(s.lng).toFixed(3)}</span>
      </div>
      <hr class="sep">
      ${Native.LN ? `<div><div class="sec-title" style="margin-top:0"><span>Bildirim durumu</span></div>${nativeStatusHTML()}</div><hr class="sep">` : ''}
      <div class="switch"><span>Namaz bildirimleri<br><span class="hint">Durum: ${perm}</span></span><input type="checkbox" id="setNotify" ${s.notify ? 'checked' : ''}></div>
      ${Native.Rem ? `<label class="vib-box">📳 Son hatırlatma titreşimi
        <span class="form-row" style="flex-wrap:nowrap">
          <select class="field" id="setLateVib" style="flex:1">
            ${[['normal', 'Normal'], ['long', 'Uzun (~3 sn)'], ['xlong', 'Çok uzun (~6 sn)']].map(([v, l]) => `<option value="${v}" ${(s.lateVib || 'long') === v ? 'selected' : ''}>${l}</option>`).join('')}
          </select>
          <button type="button" class="pill-btn" data-act="vib-test">📳 Dene</button>
        </span>
        <span class="hint">“Henüz kılmadın” bildirimi bu titreşimle gelir. Telefon sessizdeyse de titrer (titreşim kapalı değilse).</span>
      </label>` : ''}
      <div class="pn-list">
        ${PRAYERS.map((p, i) => pnCardHTML(i)).join('')}
        ${pnCardHTML('all')}
        <p class="hint" style="margin:0">Hepsi isteğe bağlı. “Kıldın mı?” bildirimindeki <b>Kıldım ✅</b> düğmesi o günü otomatik işaretler. Kıldığın namaz için soru ya da son hatırlatma gelmez.</p>
      </div>
      <div class="switch"><span>Opsiyonel hedef hatırlatmaları<br><span class="hint">Saatleri “Opsiyonel hedefler”den ayarlanır</span></span><input type="checkbox" id="setHabitNotify" ${s.habitNotify ? 'checked' : ''}></div>
      <div class="form-row">
        <button class="pill-btn" data-act="open-habits">★ Opsiyonel hedefler</button>
        <button class="pill-btn" data-act="test-notify">🔔 Deneme bildirimi</button>
        ${Native.LN ? '<button class="pill-btn" data-act="test-closed">⏱️ Kapalıyken test (1 dk)</button>' : ''}
      </div>
      <p class="hint" style="margin:0">${Native.LN
        ? 'Bildirimler uygulama kapalıyken de gelir; her açılışta önümüzdeki 7 gün kurulur. “Kıldın mı?” bildirimindeki “Kıldım ✅” düğmesi uygulamayı açmadan namazı işaretler. Kıldığın namaz için soru gelmez.'
        : 'Bildirimler uygulama açıkken ya da arka planda açık dururken gelir. Kapalıyken bildirim için Android uygulamasını kullan.'}</p>
      <hr class="sep">
      <div class="form-row">
        <button class="pill-btn" data-act="open-analysis">📊 Detaylı analiz</button>
      </div>
      <p class="hint" style="margin:0">Kaçırılan namazlar, vakit çıkmasına kaç dk kala kılındığı ve aylık grafikler.</p>
      <hr class="sep">
      <div class="form-row">
        <button class="pill-btn" data-act="open-backup">📋 Yedek al</button>
        <button class="pill-btn" data-act="open-restore">♻️ Yedeği geri yükle</button>
      </div>
      <p class="hint" style="margin:0">Veriler sadece bu cihazda saklanır. Yedek bir metin olarak kopyalanır; onu kendine mesaj ya da not olarak kaydet, geri yüklerken yapıştır.</p>
      ${Native.isNative ? `<hr class="sep">
      <div class="form-row">
        <button class="pill-btn" data-act="check-update">🔄 Güncellemeleri denetle</button>
        <span class="hint">${codeVersionText()}</span>
      </div>
      <p class="hint" style="margin:0">Uygulama her açılışta yeni sürümü kendisi indirir; yeni APK gerekmez.</p>` : ''}
    </div>`;
}

const PRE_MINS = [0, 5, 10, 15, 20, 30, 45, 60];
const ASK_MINS = [5, 10, 15, 20, 30, 45, 60, 90, 120, 150, 180];
function pnCardHTML(i) {
  const all = i === 'all';
  const pn = all ? { pre: -1, ask: '', askMin: -1, askTime: '', late: -1 } : (state.settings.pn[i] || {});
  const opt = (vals, cur, label) => vals.map(v => `<option value="${v}" ${String(cur) === String(v) ? 'selected' : ''}>${label(v)}</option>`).join('');
  const ph = all ? '<option value="">Hepsine uygula…</option>' : '';
  let preview = '';
  if (!all) {
    const today = new Date();
    const t = Times.get(today);
    const q = askFor(today, i, t);
    const late = lateFor(today, i, t);
    const pre = Number(pn.pre) ? new Date(atTime(today, t[PRAYERS[i].t]) - pn.pre * 60000) : null;
    const f = d => `${d.getDate() !== today.getDate() ? 'ertesi gün ' : ''}${hhmm(d.getHours() * 60 + d.getMinutes())}`;
    const parts = [];
    if (pre) parts.push(`hatırlatma ${f(pre)}`);
    if (q) parts.push(`soru ${f(q.at)}`);
    if (late && !(q && Math.abs(q.at - late.at) < 60000)) parts.push(`son hatırlatma ${f(late.at)}`);
    preview = `<div class="pn-prev">Bugün: ezan ${t[PRAYERS[i].t]}${parts.length ? ' · ' + parts.join(' · ') : ' · bildirim yok'}</div>`;
  }
  const askSel = `<select class="field" data-pn="${i}" data-pf="ask">${ph}
      ${opt(['off', 'after', 'end', 'clock'], pn.ask, v => ({
        off: 'Sorma',
        after: all ? 'Kendi ezanından sonra' : `${PRAYERS[i].name} ezanından sonra`,
        end: all ? 'Sonraki vakitten önce' : `${PRAYER_END[i].from} önce`,
        clock: 'Belirli saatte',
      })[v])}</select>`;
  let askVal = '';
  if (all || pn.ask === 'after' || pn.ask === 'end') {
    const suffix = all ? 'dk' : pn.ask === 'after' ? 'dk sonra' : 'dk önce';
    askVal = `<select class="field" data-pn="${i}" data-pf="askMin">${ph}${opt(ASK_MINS, pn.askMin, v => `${v} ${suffix}`)}</select>`;
  } else if (pn.ask === 'clock') {
    askVal = `<input class="field" type="time" data-pn="${i}" data-pf="askTime" value="${esc(pn.askTime || '')}">`;
  }
  return `
    <div class="pn-card ${all ? 'all' : ''}">
      <div class="pn-name">${all ? 'Hepsine birden' : PRAYERS[i].name}</div>
      <div class="pn-row"><span>Ezandan önce</span>
        <select class="field" data-pn="${i}" data-pf="pre">${ph}${opt(PRE_MINS, pn.pre, v => v ? `${v} dk önce` : 'Hatırlatma yok')}</select></div>
      <div class="pn-row ask"><span>“Kıldın mı?” sorusu</span><div class="pn-ask">${askSel}${askVal}</div></div>
      <div class="pn-row ask"><span>Kılmadıysan son hatırlatma</span>
        <select class="field" data-pn="${i}" data-pf="late">${ph}${opt(PRE_MINS, pn.late, v => v ? `${all ? 'Vaktin çıkmasına' : PRAYER_END[i].label} ${v} dk kala` : 'Kapalı')}</select></div>
      ${preview}
    </div>`;
}

/* ---------- Detaylı analiz (ayrı ekran) ----------
   Her namaz için: vaktinde kılındı mı (işaretlenme zamanı vakit penceresinde mi), vakit çıkmasına
   kaç dk kala / ezandan kaç dk sonra kılındı, kaçırıldı mı. Takip, ilk işaretlenen günden başlar. */
const SRC_LABEL = { app: 'Uygulama', widget: 'Widget', bildirim: 'Bildirim' };

function prayerWindow(date, i, t) {
  t = t || Times.get(date);
  const start = atTime(date, t[PRAYERS[i].t]);
  const e = PRAYER_END[i];
  const endDate = e.nextDay ? addDays(date, 1) : date;
  const end = atTime(endDate, (e.nextDay ? Times.get(endDate) : t)[e.t]);
  return { start, end };
}

function trackStartKey() {
  let first = null;
  for (const [k, d] of Object.entries(state.days)) {
    if (d && Array.isArray(d.p) && d.p.some(Boolean) && (!first || k < first)) first = k;
  }
  return first;
}

// Bir namazın durumu: ontime | late | unknown | missed | open | untracked
function prayerStatus(key, i, now, startKey) {
  if (!startKey || key < startKey) return { st: 'untracked' };
  const date = parseKey(key);
  const w = prayerWindow(date, i);
  const d = state.days[key];
  if (d && d.p[i]) {
    const at = d.pt && d.pt[i];
    const src = (d.ps && d.ps[i]) || '';
    if (!at || at < w.start.getTime()) return { st: 'unknown', w, src };
    if (at <= w.end.getTime()) {
      return { st: 'ontime', w, at, src, left: Math.round((w.end - at) / 60000), after: Math.round((at - w.start) / 60000) };
    }
    return { st: 'late', w, at, src, lateBy: Math.round((at - w.end) / 60000) };
  }
  if (w.end < now) return { st: 'missed', w };
  return { st: 'open', w };
}

function analyzeRange(fromDate, toDate, now, startKey) {
  const r = { done: 0, missed: 0, ontime: 0, late: 0, unknown: 0, leftSum: 0, leftN: 0,
    perPrayer: PRAYERS.map(() => ({ missed: 0, done: 0, leftSum: 0, leftN: 0 })), days: [] };
  for (let d = new Date(fromDate); d <= toDate; d = addDays(d, 1)) {
    const key = keyOf(d);
    const day = { key, leftSum: 0, leftN: 0, missed: 0, done: 0 };
    for (let i = 0; i < 5; i++) {
      const s = prayerStatus(key, i, now, startKey);
      const pp = r.perPrayer[i];
      if (s.st === 'missed') { r.missed++; pp.missed++; day.missed++; }
      if (s.st === 'ontime' || s.st === 'late' || s.st === 'unknown') { r.done++; pp.done++; day.done++; }
      if (s.st === 'ontime') { r.ontime++; r.leftSum += s.left; r.leftN++; pp.leftSum += s.left; pp.leftN++; day.leftSum += s.left; day.leftN++; }
      if (s.st === 'late') r.late++;
      if (s.st === 'unknown') r.unknown++;
    }
    r.days.push(day);
  }
  return r;
}

const fmtMin = m => {
  if (m === null || m === undefined || isNaN(m)) return '—';
  m = Math.round(m);
  return m >= 60 ? `${Math.floor(m / 60)} sa ${m % 60} dk` : `${m} dk`;
};

// Tek serili çubuk grafik (SVG). values: sayı ya da null (veri yok)
function barChartSVG(labels, values, opts) {
  const W = chartW(), H = 200, padL = opts.minutes ? 46 : 30, padR = 6, padT = 14, padB = 28;
  const max = Math.max(1, ...values.filter(v => v !== null));
  const nice = axisMax(max, opts);
  const n = labels.length;
  const slot = (W - padL - padR) / n;
  const bw = Math.min(46, slot * 0.62);
  const y = v => padT + (H - padT - padB) * (1 - v / nice);
  let g = '';
  for (let k = 0; k <= 4; k++) {
    const v = nice * k / 4, yy = y(v);
    g += `<line x1="${padL}" x2="${W - padR}" y1="${yy}" y2="${yy}" class="ch-grid"/>`;
    g += `<text x="${padL - 6}" y="${yy + 4}" class="ch-ax" text-anchor="end">${opts.minutes ? minAxis(v) : Math.round(v)}</text>`;
  }
  let bars = '', xl = '';
  labels.forEach((lab, idx) => {
    const cx = padL + slot * idx + slot / 2;
    const v = values[idx];
    if (v !== null && v > 0) {
      const top = y(v), bot = y(0), x = cx - bw / 2, r = Math.min(4, (bot - top) / 2);
      bars += `<path d="M${x},${bot} V${top + r} Q${x},${top} ${x + r},${top} H${x + bw - r} Q${x + bw},${top} ${x + bw},${top + r} V${bot} Z" class="ch-bar"/>`;
    }
    const tip = `${opts.tipLabel ? opts.tipLabel(idx) : lab}: ${v === null ? 'veri yok' : opts.fmt(v)}`;
    bars += `<rect x="${cx - slot / 2}" y="${padT}" width="${slot}" height="${H - padT - padB}" class="ch-hit" data-tip="${esc(tip)}"/>`;
    if (!opts.labelEvery || idx % opts.labelEvery === 0) xl += `<text x="${cx}" y="${H - 10}" class="ch-ax" text-anchor="middle">${esc(lab)}</text>`;
  });
  return `<svg viewBox="0 0 ${W} ${H}" class="chart-svg" role="img" aria-label="${esc(opts.title)}">${g}<line x1="${padL}" x2="${W - padR}" y1="${y(0)}" y2="${y(0)}" class="ch-base"/>${bars}${xl}</svg>`;
}

// Tek serili çizgi grafik; null değerlerde çizgi kesilir
function lineChartSVG(labels, values, opts) {
  const W = chartW(), H = 200, padL = 46, padR = 10, padT = 14, padB = 28;
  const vals = values.filter(v => v !== null);
  const nice = axisMax(Math.max(1, ...vals), opts);
  const n = labels.length;
  const x = idx => padL + (W - padL - padR) * (n === 1 ? 0.5 : idx / (n - 1));
  const y = v => padT + (H - padT - padB) * (1 - v / nice);
  let g = '';
  for (let k = 0; k <= 4; k++) {
    const v = nice * k / 4, yy = y(v);
    g += `<line x1="${padL}" x2="${W - padR}" y1="${yy}" y2="${yy}" class="ch-grid"/>`;
    g += `<text x="${padL - 6}" y="${yy + 4}" class="ch-ax" text-anchor="end">${opts.minutes ? minAxis(v) : Math.round(v)}</text>`;
  }
  let path = '', pen = false, dots = '', hits = '', xl = '';
  values.forEach((v, idx) => {
    if (v === null) { pen = false; } else {
      path += `${pen ? 'L' : 'M'}${x(idx).toFixed(1)},${y(v).toFixed(1)} `;
      pen = true;
      dots += `<circle cx="${x(idx)}" cy="${y(v)}" r="4" class="ch-dot"/>`;
    }
    const slot = (W - padL - padR) / Math.max(1, n - 1);
    hits += `<rect x="${x(idx) - slot / 2}" y="${padT}" width="${slot}" height="${H - padT - padB}" class="ch-hit" data-tip="${esc(`${opts.tipLabel(idx)}: ${v === null ? 'veri yok' : opts.fmt(v)}`)}"/>`;
    if (idx % (opts.labelEvery || 1) === 0) xl += `<text x="${x(idx)}" y="${H - 10}" class="ch-ax" text-anchor="middle">${esc(labels[idx])}</text>`;
  });
  return `<svg viewBox="0 0 ${W} ${H}" class="chart-svg" role="img" aria-label="${esc(opts.title)}">${g}<line x1="${padL}" x2="${W - padR}" y1="${y(0)}" y2="${y(0)}" class="ch-base"/><path d="${path}" class="ch-line"/>${dots}${hits}${xl}</svg>`;
}

function chartW() {
  const el = document.getElementById('settingsSheet');
  return Math.round(Math.min(800, Math.max(300, ((el && el.clientWidth) || 600) - 58)));
}
// Eksen üst sınırı: sayılarda 4'e bölünen tam sayı, dakikalarda saatin katı
function axisMax(max, opts) {
  if (opts.minutes) {
    if (max <= 60) return Math.max(20, Math.ceil(max / 20) * 20);
    return Math.ceil(max / 120) * 120;
  }
  if (opts.integer) return Math.max(4, Math.ceil(max / 4) * 4);
  return niceMax(max);
}
const minAxis = v => v >= 60 ? `${+(v / 60).toFixed(1)} sa` : `${Math.round(v)} dk`;
function niceMax(v) {
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

function chartCard(title, sub, svg) {
  return `<div class="an-card"><div class="an-title">${title}</div>${sub ? `<div class="an-sub">${sub}</div>` : ''}<div class="chart-wrap">${svg}<div class="ch-tip" hidden></div></div></div>`;
}

function renderAnalysis() {
  const now = new Date();
  const startKey = trackStartKey();
  const base = new Date(now.getFullYear(), now.getMonth() + (ui.anMonth || 0), 1);
  const y = base.getFullYear(), m = base.getMonth();
  const monthEnd = new Date(y, m + 1, 0);
  const lastDay = monthEnd < now ? monthEnd : new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const r = lastDay >= base ? analyzeRange(base, lastDay, now, startKey) : analyzeRange(base, addDays(base, -1), now, startKey);
  const total = r.done + r.missed;
  const pct = total ? Math.round(r.done / total * 100) : null;
  const ontimePct = r.done ? Math.round(r.ontime / r.done * 100) : null;

  // Haftalık kaçırılan (ayın haftaları, Pazartesi başlangıçlı)
  const weeks = [];
  for (const d of r.days) {
    const mon = keyOf(mondayOf(parseKey(d.key)));
    let w = weeks.find(x => x.mon === mon);
    if (!w) { w = { mon, from: d.key, to: d.key, missed: 0 }; weeks.push(w); }
    w.to = d.key; w.missed += d.missed;
  }
  const wLabel = w => `${parseKey(w.from).getDate()}–${parseKey(w.to).getDate()}`;

  // Son 6 ay
  const months = [];
  for (let k = 5; k >= 0; k--) {
    const b = new Date(y, m - k, 1);
    const e = new Date(b.getFullYear(), b.getMonth() + 1, 0);
    const last = e < now ? e : new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const rr = last >= b ? analyzeRange(b, last, now, startKey) : null;
    months.push({ label: MONTHS[b.getMonth()].slice(0, 3), full: `${MONTHS[b.getMonth()]} ${b.getFullYear()}`, missed: rr && (rr.done + rr.missed) ? rr.missed : null });
  }

  // Kayıtlar (bu ay, yeniden eskiye)
  const rows = [];
  for (const d of [...r.days].reverse()) {
    for (let i = 4; i >= 0; i--) {
      const s = prayerStatus(d.key, i, now, startKey);
      if (s.st === 'untracked' || s.st === 'open') continue;
      rows.push({ key: d.key, i, s });
    }
  }
  const stText = s => ({
    ontime: `Vaktinde · ${fmtMin(s.left)} kala`,
    late: `Vakit çıktıktan ${fmtMin(s.lateBy)} sonra işaretlendi`,
    unknown: 'Kılındı (saat kaydı yok)',
    missed: '✕ Kaçırıldı',
  })[s.st];
  const hm = ms => { const d = new Date(ms); return hhmm(d.getHours() * 60 + d.getMinutes()); };

  const perMissed = r.perPrayer.map(p => p.missed);
  const perLeft = r.perPrayer.map(p => (p.leftN ? p.leftSum / p.leftN : null));
  const dayLeft = r.days.map(d => (d.leftN ? d.leftSum / d.leftN : null));
  const empty = !startKey || total === 0;

  document.getElementById('settingsSheet').innerHTML = `
    <div class="sheet-head">
      <div><h2>📊 Detaylı analiz</h2><div class="muted">Namaz kayıtları · vakit penceresine göre</div></div>
      <button class="icon-btn" data-act="back-settings" aria-label="Geri">‹</button>
    </div>
    <div class="period">
      <button class="icon-btn" data-act="an-shift" data-d="-1" aria-label="Önceki ay">‹</button>
      <span>${MONTHS[m]} ${y}</span>
      <button class="icon-btn" data-act="an-shift" data-d="1" aria-label="Sonraki ay" ${ui.anMonth >= 0 ? 'disabled' : ''}>›</button>
    </div>
    ${empty ? `<div class="empty-note">Bu ay için kayıt yok. Analiz, ilk işaretlediğin günden${startKey ? ` (${parseKey(startKey).getDate()} ${MONTHS[parseKey(startKey).getMonth()]})` : ''} itibaren tutulur.</div>` : `
    <div class="an-kpis">
      <div class="stat"><b>${r.done}</b><span>kılınan</span></div>
      <div class="stat"><b>${r.missed}</b><span>kaçırılan</span></div>
      <div class="stat"><b>${pct === null ? '—' : '%' + pct}</b><span>kılma oranı</span></div>
      <div class="stat"><b>${r.leftN ? fmtMin(r.leftSum / r.leftN) : '—'}</b><span>vakit çıkmasına ort. kalan</span></div>
    </div>
    <p class="hint" style="margin:8px 0 0">Vaktinde: ${r.ontime} · Vakit çıktıktan sonra işaretlenen: ${r.late} · Saat kaydı olmayan: ${r.unknown}${ontimePct === null ? '' : ` · Kılınanların %${ontimePct}'i vaktinde işaretlendi`}</p>
    ${chartCard('Haftalık kaçırılan namaz', 'Pazartesi başlayan haftalar', barChartSVG(weeks.map(wLabel), weeks.map(w => w.missed), { title: 'Haftalık kaçırılan namaz', integer: true, fmt: v => `${v} namaz`, tipLabel: i => `${wLabel(weeks[i])} ${MONTHS[m]}` }))}
    ${chartCard('Namaz başına kaçırılan', 'Bu ay', barChartSVG(PRAYERS.map(p => p.name), perMissed, { title: 'Namaz başına kaçırılan', integer: true, fmt: v => `${v} kez` }))}
    ${chartCard('Vakit çıkmasına ortalama kaç dk kala kılındı', 'Namaz başına, yalnızca vaktinde işaretlenenler', barChartSVG(PRAYERS.map(p => p.name), perLeft, { title: 'Vakit çıkmasına ortalama kalan süre', minutes: true, fmt: fmtMin }))}
    ${chartCard('Günlere göre ortalama kalan süre', 'O günün namazlarında vakit çıkmasına kalan ortalama dk', lineChartSVG(r.days.map(d => String(parseKey(d.key).getDate())), dayLeft, { title: 'Günlük ortalama kalan süre', minutes: true, fmt: fmtMin, labelEvery: r.days.length > 16 ? 5 : 2, tipLabel: i => `${parseKey(r.days[i].key).getDate()} ${MONTHS[m]}` }))}
    `}
    ${chartCard('Son 6 ay: kaçırılan namaz', 'Takip başlamadan önceki aylar boş görünür', barChartSVG(months.map(x => x.label), months.map(x => x.missed), { title: 'Son 6 ay kaçırılan', integer: true, fmt: v => `${v} namaz`, tipLabel: i => months[i].full }))}
    ${empty ? '' : `<div class="an-card"><div class="an-title">Kayıtlar · ${MONTHS[m]}</div>
      <div class="an-table-wrap"><table class="an-table">
        <thead><tr><th>Gün</th><th>Namaz</th><th>Durum</th><th>Saat</th><th>Kaynak</th></tr></thead>
        <tbody>${rows.slice(0, 200).map(({ key, i, s }) => `<tr class="st-${s.st}">
          <td>${parseKey(key).getDate()} ${MONTHS[parseKey(key).getMonth()].slice(0, 3)}</td>
          <td>${PRAYERS[i].name}</td>
          <td>${stText(s)}</td>
          <td>${s.at ? hm(s.at) : '—'}</td>
          <td>${SRC_LABEL[s.src] || '—'}</td></tr>`).join('')}</tbody>
      </table></div></div>`}
    <p class="hint">“Vakit çıkması”: Sabah için güneş doğuşu, Öğle için İkindi ezanı, İkindi için Akşam ezanı, Akşam için Yatsı ezanı, Yatsı için İmsak. Süre, namazı işaretlediğin ana göre hesaplanır; sonradan işaretlenen namazlar “vakit çıktıktan sonra işaretlendi” sayılır. Bu özellikten önceki işaretlerin saati bilinmez.</p>`;
}

// Grafiklerde dokununca/üzerine gelince değer göster
document.addEventListener('pointerover', e => showChartTip(e));
document.addEventListener('click', e => showChartTip(e));
function showChartTip(e) {
  const hit = e.target.closest && e.target.closest('.ch-hit');
  document.querySelectorAll('.ch-tip').forEach(t => { if (!hit || !t.parentNode.contains(hit)) t.hidden = true; });
  if (!hit) return;
  const wrap = hit.closest('.chart-wrap');
  const tip = wrap.querySelector('.ch-tip');
  tip.textContent = hit.dataset.tip;
  tip.hidden = false;
  const wr = wrap.getBoundingClientRect(), hr = hit.getBoundingClientRect();
  const left = Math.min(Math.max(hr.left + hr.width / 2 - wr.left, 60), wr.width - 60);
  tip.style.left = left + 'px';
}

/* ---------- Kaza namazı ----------
   state.kaza.counts: her vakit için kalan kaza sayısı. "Kıldım" bir düşer; her işlem kayda geçer (geri alınabilir).
   Borç; elle, tarih aralığından ya da takipte kaçırılan namazlardan eklenebilir. */
const KAZA = [
  { k: 'sabah', name: 'Sabah', rekat: '2 rekât farz' },
  { k: 'ogle', name: 'Öğle', rekat: '4 rekât farz' },
  { k: 'ikindi', name: 'İkindi', rekat: '4 rekât farz' },
  { k: 'aksam', name: 'Akşam', rekat: '3 rekât farz' },
  { k: 'yatsi', name: 'Yatsı', rekat: '4 rekât farz' },
  { k: 'vitir', name: 'Vitir', rekat: '3 rekât vacip' },
];
const KAZA_BY_PRAYER = ['sabah', 'ogle', 'ikindi', 'aksam', 'yatsi'];
const kazaKeys = () => KAZA.filter(x => x.k !== 'vitir' || state.kaza.vitir);
const kazaName = k => (KAZA.find(x => x.k === k) || {}).name || k;
const kazaTotal = () => kazaKeys().reduce((a, x) => a + (state.kaza.counts[x.k] || 0), 0);

function kazaLog(entry) {
  state.kaza.log.push({ at: Date.now(), ...entry });
  if (state.kaza.log.length > 3000) state.kaza.log.splice(0, state.kaza.log.length - 3000);
}

function kazaDone(k, quiet) {
  const c = state.kaza.counts;
  if (!(c[k] > 0)) { if (!quiet) toast(`${kazaName(k)} için kaza borcu yok`); return false; }
  c[k]--;
  kazaLog({ k, d: -1 });
  if (!quiet) toast(`${kazaName(k)} kazası kılındı ✅ · kalan ${c[k]}`);
  return true;
}

// Toplu ekleme tek kayıt olur, tek "geri al" ile tamamı geri gelir
function kazaAdd(map, src, extra) {
  let total = 0;
  const add = {};
  for (const [k, n] of Object.entries(map)) {
    if (!(n > 0)) continue;
    state.kaza.counts[k] = (state.kaza.counts[k] || 0) + n;
    add[k] = n;
    total += n;
  }
  if (total) kazaLog({ add, d: total, src, ...(extra || {}) });
  return total;
}

function kazaUndo() {
  const last = state.kaza.log[state.kaza.log.length - 1];
  if (!last) return;
  if (last.src === 'takip' && state.kaza.auto) {
    toast('Bu kayıt takvimden otomatik geldi. Değiştirmek için o namazı takvimde işaretle ya da otomatik eklemeyi kapat.');
    return;
  }
  const e = state.kaza.log.pop();
  const c = state.kaza.counts;
  if (e.sub) {
    Object.entries(e.sub).forEach(([k, n]) => { c[k] = (c[k] || 0) + n; });
    (e.unimported || []).forEach(id => { state.kaza.imported[id] = 1; });
  } else if (e.add) Object.entries(e.add).forEach(([k, n]) => { c[k] = Math.max(0, (c[k] || 0) - n); });
  else if (e.set !== undefined) c[e.k] = e.from;
  else c[e.k] = Math.max(0, (c[e.k] || 0) - e.d);
  if (e.imported) e.imported.forEach(id => { delete state.kaza.imported[id]; });
  save(); renderKaza();
  toast('Son işlem geri alındı ↩️');
}

const kazaStartKey = () => state.kaza.trackFrom || trackStartKey();

// Takipte kaçırılan ve henüz kazaya eklenmemiş namazlar
function missedForKaza() {
  const now = new Date();
  const startKey = kazaStartKey();
  const out = { ids: [], map: {} };
  if (!startKey) return out;
  for (let d = parseKey(startKey); d <= now; d = addDays(d, 1)) {
    const key = keyOf(d);
    for (let i = 0; i < 5; i++) {
      const id = `${key}|${i}`;
      if (state.kaza.imported[id]) continue;
      if (prayerStatus(key, i, now, startKey).st !== 'missed') continue;
      out.ids.push(id);
      out.map[KAZA_BY_PRAYER[i]] = (out.map[KAZA_BY_PRAYER[i]] || 0) + 1;
    }
  }
  return out;
}

// Otomatik eşitleme: yeni kaçırılanları ekle; sonradan kılındı işaretlenen (ya da başlangıç
// tarihinden önce kalan) namazları kazadan düşür. Değişiklik varsa true döner.
function syncKaza() {
  const kz = state.kaza;
  if (!kz.auto) return false;
  let changed = false;
  const now = new Date();
  const startKey = kazaStartKey();
  // 1) Artık kaçırılmış sayılmayanlar
  const sub = {}, gone = [];
  for (const id of Object.keys(kz.imported)) {
    const [key, idx] = id.split('|');
    const i = Number(idx);
    if (startKey && prayerStatus(key, i, now, startKey).st === 'missed') continue;
    const k = KAZA_BY_PRAYER[i];
    if ((kz.counts[k] || 0) > 0) { kz.counts[k]--; sub[k] = (sub[k] || 0) + 1; }
    delete kz.imported[id];
    gone.push(id);
  }
  if (gone.length) {
    const n = Object.values(sub).reduce((a, b) => a + b, 0);
    if (n) kazaLog({ sub, d: -n, src: 'takip', unimported: gone });
    changed = true;
  }
  // 2) Yeni kaçırılanlar
  const m = missedForKaza();
  if (m.ids.length) {
    kazaAdd(m.map, 'takip', { imported: m.ids });
    m.ids.forEach(id => { kz.imported[id] = 1; });
    changed = true;
  }
  if (changed) save();
  return changed;
}

function kazaStats() {
  const log = state.kaza.log;
  const tk = todayKey();
  let today = 0, last30 = 0, first = null;
  const since = addDays(new Date(), -29).setHours(0, 0, 0, 0);
  for (const e of log) {
    if (e.d !== -1 || !e.k) continue; // yalnızca "kıldım" kayıtları
    if (keyOf(new Date(e.at)) === tk) today++;
    if (e.at >= since) last30++;
    if (!first || e.at < first) first = e.at;
  }
  const days = first ? Math.min(30, Math.max(1, Math.round((Date.now() - Math.max(first, since)) / 864e5) + 1)) : 0;
  return { today, pace: days ? last30 / days : 0 };
}

function finishText(total, perDay) {
  if (!total) return 'Borç kalmadı 🎉';
  if (!(perDay > 0)) return '—';
  const days = Math.ceil(total / perDay);
  const d = addDays(new Date(), days);
  const span = days >= 365 ? `${(days / 365).toFixed(1)} yıl` : days >= 60 ? `${Math.round(days / 30)} ay` : `${days} gün`;
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()} · ~${span}`;
}

function renderKaza() {
  const el = document.getElementById('kazaView');
  if (!el) return;
  const kz = state.kaza;
  const keys = kazaKeys();
  const total = kazaTotal();
  const st = kazaStats();
  const goal = Number(kz.dailyGoal) || 0;
  const missed = missedForKaza();
  const missedN = missed.ids.length;
  const impN = Object.keys(kz.imported).length;
  const startKey = kazaStartKey();
  // Takvimdeki kaçırılanlar: aylara göre ve liste (yeniden eskiye)
  const allMissed = [];
  if (startKey) {
    const now = new Date();
    for (let d = new Date(); keyOf(d) >= startKey; d = addDays(d, -1)) {
      const key = keyOf(d);
      for (let i = 4; i >= 0; i--) if (prayerStatus(key, i, now, startKey).st === 'missed') allMissed.push({ key, i });
      if (allMissed.length > 5000) break;
    }
  }
  const months = [];
  for (const x of allMissed) {
    const dd = parseKey(x.key), label = `${MONTHS[dd.getMonth()]} ${dd.getFullYear()}`;
    let mm = months.find(z => z.label === label);
    if (!mm) { mm = { label, n: 0, per: [0, 0, 0, 0, 0] }; months.push(mm); }
    mm.n++; mm.per[x.i]++;
  }
  const r = ui.kazaRange || { from: '', to: '' };
  const rangeDays = r.from && r.to && r.to >= r.from ? Math.round((parseKey(r.to) - parseKey(r.from)) / 864e5) + 1 : 0;
  const hm = ms => { const d = new Date(ms); return `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)} ${hhmm(d.getHours() * 60 + d.getMinutes())}`; };
  const logText = e => e.set !== undefined ? `${kazaName(e.k)} sayısı ${e.from} → ${e.to} olarak düzeltildi`
    : e.sub ? `−${-e.d} takvimde kılındı işaretlendi, kazadan düşüldü: ${Object.entries(e.sub).map(([k, n]) => `${kazaName(k)} ${n}`).join(', ')}`
    : e.d < 0 ? `${kazaName(e.k)} kazası kılındı`
    : e.add ? `+${e.d.toLocaleString('tr-TR')} borç eklendi${e.src === 'aralik' ? ' (tarih aralığı)' : e.src === 'takip' ? ' (takvimde kaçırılan)' : ''}: ${Object.entries(e.add).map(([k, n]) => `${kazaName(k)} ${n}`).join(', ')}`
    : `${kazaName(e.k)} +${e.d} borç eklendi`;

  el.innerHTML = `
    <section class="card kz-hero">
      <div>
        <div class="muted">Toplam kalan kaza</div>
        <div class="kz-total">${total.toLocaleString('tr-TR')}</div>
      </div>
      <div class="kz-hero-side">
        <div><b>${st.today}</b>${goal ? ` / ${goal}` : ''} <span class="muted">bugün kılınan</span></div>
        ${goal ? `<div class="progress ${st.today >= goal ? 'lvl-5' : ''}"><div style="width:${Math.min(100, st.today / goal * 100)}%"></div></div>` : ''}
        <div class="muted">Bu tempoyla bitiş: <b>${finishText(total, st.pace)}</b>${st.pace ? ` <span class="hint">(son 30 gün: günde ${st.pace.toFixed(1)})</span>` : ''}</div>
        ${goal ? `<div class="muted">Hedefle bitiş: <b>${finishText(total, goal)}</b></div>` : ''}
      </div>
    </section>

    <section class="card">
      <h3><span>Vakitler</span><button class="pill-btn primary" data-act="kz-day">Bir günlük kaza kıldım</button></h3>
      <div class="kz-grid">
        ${keys.map(x => `
          <div class="kz-item">
            <div class="kz-name">${x.name} <span class="hint">${x.rekat}</span></div>
            <div class="kz-count">${(kz.counts[x.k] || 0).toLocaleString('tr-TR')}</div>
            <div class="kz-btns">
              <button class="pill-btn primary" data-act="kz-done" data-k="${x.k}" ${kz.counts[x.k] > 0 ? '' : 'disabled'}>✓ Kıldım</button>
              <button class="icon-btn" data-act="kz-edit" data-k="${x.k}" title="Sayıyı düzelt" aria-label="${x.name} sayısını düzelt">✎</button>
            </div>
            ${ui.kazaEdit === x.k ? `<form class="add-row" data-form="kz-set" data-k="${x.k}">
              <input type="number" name="n" min="0" inputmode="numeric" value="${kz.counts[x.k] || 0}" aria-label="Yeni sayı">
              <button class="pill-btn primary" type="submit">Kaydet</button></form>` : ''}
          </div>`).join('')}
      </div>
      <p class="hint" style="margin:8px 0 0">“Bir günlük kaza” her vakitten birer tane düşer. Yanlış basarsan aşağıdaki kayıtlardan geri alabilirsin.</p>
    </section>

    <section class="card">
      <h3><span>Borç ekle</span></h3>
      <div class="kz-add">
        <div class="kz-add-box">
          <div class="an-title">Takvimde kaçırılan namazlar</div>
          ${kz.auto ? `<div class="hint">Otomatik ekleniyor. Takvimden ${impN} namaz şu an kaza borcunda.</div>`
            : `<div class="hint">${missedN ? `Kazaya eklenmemiş ${missedN} kaçırılan namaz var: ${Object.entries(missed.map).map(([k, n]) => `${kazaName(k)} ${n}`).join(', ')}` : 'Kazaya eklenmemiş kaçırılan namaz yok.'}</div>
          ${missedN ? `<button class="pill-btn primary" data-act="kz-import" style="margin-top:8px">＋ ${missedN} namazı ekle</button>` : ''}`}
        </div>
        <div class="kz-add-box">
          <div class="an-title">Tarih aralığından hesapla</div>
          <div class="hint">Kılmadığın dönemi seç; o dönemin her günü için her vakte birer kaza eklenir${kz.vitir ? ' (vitir dahil)' : ''}.</div>
          <div class="form-row" style="margin-top:8px">
            <label class="kz-date">Başlangıç<input type="date" class="field" id="kzFrom" value="${esc(r.from)}"></label>
            <label class="kz-date">Bitiş<input type="date" class="field" id="kzTo" value="${esc(r.to)}"></label>
          </div>
          ${rangeDays ? `<div class="hint" style="margin-top:6px">${rangeDays.toLocaleString('tr-TR')} gün → her vakte +${rangeDays.toLocaleString('tr-TR')}, toplam +${(rangeDays * keys.length).toLocaleString('tr-TR')}</div>
            <button class="pill-btn primary" data-act="kz-range" style="margin-top:8px">＋ Ekle</button>` : ''}
        </div>
      </div>
      <div class="switch" style="margin-top:12px"><span>Vitir namazını da takip et<br><span class="hint">Hanefî mezhebinde vitir vacip olduğu için kaza edilir</span></span>
        <input type="checkbox" id="kzVitir" ${kz.vitir ? 'checked' : ''}></div>
      <label style="display:grid;gap:5px;margin-top:10px;font-size:13px;font-weight:600">Günlük hedef (kaç kaza)
        <input type="number" class="field" id="kzGoal" min="0" max="60" inputmode="numeric" value="${goal || ''}" placeholder="ör. 6 = günde bir günlük kaza">
      </label>
    </section>

    <section class="card">
      <h3><span>Takvimden gelen geçmiş</span></h3>
      <div class="switch"><span>Kaçırılanları otomatik kazaya ekle<br><span class="hint">Takvimde kılınmamış görünen namazlar borca eklenir; sonradan takvimde işaretlersen kazadan düşer.</span></span>
        <input type="checkbox" id="kzAuto" ${kz.auto ? 'checked' : ''}></div>
      <label class="kz-date" style="margin-top:10px;max-width:260px">Şu günden itibaren say
        <input type="date" class="field" id="kzTrackFrom" value="${esc(startKey || '')}">
      </label>
      <div class="hint" style="margin-top:4px">${kz.trackFrom ? 'Senin seçtiğin gün.' : 'Varsayılan: takvimde ilk namaz işaretlediğin gün.'} Bu günden önceki boş günler sayılmaz.${kz.trackFrom ? ' <button class="link-btn" data-act="kz-track-reset">İlk işaretlenen güne dön</button>' : ''}</div>
      ${months.length ? `<div class="an-table-wrap"><table class="an-table">
        <thead><tr><th>Ay</th><th>Kaçırılan</th><th>Vakitler</th></tr></thead>
        <tbody>${months.map(mm => `<tr><td>${mm.label}</td><td><b>${mm.n}</b></td><td>${PRAYERS.map((p, i) => mm.per[i] ? `${p.name} ${mm.per[i]}` : '').filter(Boolean).join(', ')}</td></tr>`).join('')}</tbody>
      </table></div>
      <details class="kz-details"><summary>Kaçırılan namazların listesi (${allMissed.length})</summary>
        <ul class="items">${allMissed.slice(0, 120).map(x => `<li><span class="time">${parseKey(x.key).getDate()} ${MONTHS[parseKey(x.key).getMonth()].slice(0, 3)}</span><span class="txt">${PRAYERS[x.i].name}</span><button class="pill-btn" data-act="kz-mark-day" data-key="${x.key}">Takvimde aç</button></li>`).join('')}</ul>
        ${allMissed.length > 120 ? '<div class="hint">İlk 120 gösteriliyor.</div>' : ''}
      </details>` : '<div class="empty-note">Takvimde kaçırılmış görünen namaz yok.</div>'}
    </section>

    <section class="card">
      <h3><span>Kayıtlar</span>${kz.log.length ? '<button class="pill-btn" data-act="kz-undo">↩️ Son işlemi geri al</button>' : ''}</h3>
      ${kz.log.length ? `<ul class="items">${kz.log.slice(-30).reverse().map(e => `
        <li><span class="time">${hm(e.at)}</span><span class="txt">${logText(e)}</span></li>`).join('')}</ul>`
        : '<div class="empty-note">Henüz kayıt yok. Önce borcunu ekle ya da sayıları ✎ ile gir.</div>'}
    </section>`;
}

function renderTabs() {
  const tab = ui.tab || 'takip';
  document.querySelectorAll('#tabbar [data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  const main = document.querySelector('main.layout');
  const kv = document.getElementById('kazaView');
  if (main) main.hidden = tab !== 'takip';
  if (kv) { kv.hidden = tab !== 'kaza'; if (tab === 'kaza') renderKaza(); }
}

/* ---------- Yedek al / geri yükle ---------- */
function renderBackup() {
  const txt = JSON.stringify(state);
  const days = Object.keys(state.days).length;
  document.getElementById('settingsSheet').innerHTML = `
    <div class="sheet-head">
      <div><h2>Yedek al</h2><div class="muted">${days} günlük kayıt, hedefler ve ayarlar</div></div>
      <button class="icon-btn" data-act="back-settings" aria-label="Geri">‹</button>
    </div>
    <ol class="steps">
      <li><b>Kopyala</b>'ya bas.</li>
      <li>Kopyalanan metni kendine WhatsApp'tan gönder ya da Notlar'a / Keep'e yapıştır.</li>
      <li>Geri yüklerken: Ayarlar → <b>Yedeği geri yükle</b> → metni yapıştır.</li>
    </ol>
    <textarea class="field backup-text" id="backupText" readonly>${esc(txt)}</textarea>
    <div class="form-row" style="margin-top:10px">
      <button class="pill-btn primary" data-act="backup-copy">📋 Kopyala</button>
      ${Native.isNative ? '' : '<button class="pill-btn" data-act="export">⬇️ Dosya olarak indir</button>'}
    </div>`;
}

function renderRestore() {
  document.getElementById('settingsSheet').innerHTML = `
    <div class="sheet-head">
      <div><h2>Yedeği geri yükle</h2><div class="muted">Bu cihazdaki kayıtların yerine yedektekiler geçer.</div></div>
      <button class="icon-btn" data-act="back-settings" aria-label="Geri">‹</button>
    </div>
    <ol class="steps">
      <li>Kaydettiğin yedek metnini (mesaj ya da not) aç, tamamını kopyala.</li>
      <li>Aşağıdaki kutuya basılı tut → <b>Yapıştır</b>.</li>
      <li><b>Geri yükle</b>'ye bas.</li>
    </ol>
    <textarea class="field backup-text" id="restoreText" placeholder='{"version":2,"days":{…}} ile başlayan yedek metni buraya yapıştır'></textarea>
    <div class="form-row" style="margin-top:10px">
      <button class="pill-btn primary" data-act="restore-apply">♻️ Geri yükle</button>
      <label class="pill-btn" style="display:inline-block;font-weight:400">📄 Dosyadan seç<input type="file" accept=".json,.txt,application/json,text/plain" id="importFile" hidden></label>
    </div>`;
}

function applyBackupText(txt) {
  try {
    const raw = String(txt || '').trim();
    const a = raw.indexOf('{'), b = raw.lastIndexOf('}');
    if (a < 0 || b <= a) throw new Error('boş');
    const s = JSON.parse(raw.slice(a, b + 1));
    if (!s || typeof s.days !== 'object') throw new Error('geçersiz');
    store.set(STORE_KEY, JSON.stringify(s));
    state = loadState();
    save(); applyTheme(); renderAll(); scheduleNotifications(); pushWidget();
    ui.sheet = null; renderSheet();
    toast(`Yedek yüklendi ✅ (${Object.keys(state.days).length} gün)`);
    return true;
  } catch (e) {
    toast('Bu metin geçerli bir yedek değil. Metnin tamamını kopyaladığından emin ol.');
    return false;
  }
}

function renderSheet() {
  const modal = document.getElementById('settingsModal');
  if (!ui.sheet) { modal.hidden = true; return; }
  document.getElementById('settingsSheet').classList.toggle('wide', ui.sheet === 'analysis');
  if (ui.sheet === 'habits') renderHabits();
  else if (ui.sheet === 'backup') renderBackup();
  else if (ui.sheet === 'restore') renderRestore();
  else if (ui.sheet === 'analysis') renderAnalysis();
  else renderSettings();
  modal.hidden = false;
}

function renderAll() {
  syncKaza();
  if (!widgetConsuming) pushWidget();
  renderHeader();
  renderCalendar();
  renderToday();
  renderGoals();
  renderStats();
  renderTabs();
  if (ui.openDay) renderDayModal();
}

/* ---------- Tema ---------- */
const darkQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
function applyTheme() {
  const pref = state.settings.theme || 'light';
  const dark = pref === 'dark' || (pref === 'system' && darkQuery && darkQuery.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', dark ? '#11161a' : '#1f6b52');
}
if (darkQuery) {
  const onSys = () => { if (state.settings.theme === 'system') applyTheme(); };
  if (darkQuery.addEventListener) darkQuery.addEventListener('change', onSys); else if (darkQuery.addListener) darkQuery.addListener(onSys);
}
applyTheme();

/* ---------- Bildirimler ---------- */
let swReg = null;
let timers = [];

// Android uygulaması (Capacitor) içinde çalışıyorsak yerel bildirim eklentisi
const Native = (() => {
  const C = window.Capacitor;
  const isNative = !!(C && typeof C.isNativePlatform === 'function' && C.isNativePlatform());
  const P = isNative && C.Plugins ? C.Plugins : {};
  return { isNative, LN: P.LocalNotifications || null, Bat: P.Battery || null, Widget: P.HomeWidget || null, Rem: P.Reminders || null };
})();
const CHANNEL = 'hatirlatma';
const TEST_IDS = [9998, 9999]; // test bildirimleri yeniden planlamada silinmesin

const NATIVE_DAYS = 7; // kaç günlük bildirim önceden kurulsun

// Bir gün için kurulacak hatırlatmalar (hem telefon hem web aynı listeyi kullanır)
function remindersFor(date, dayIndex, now) {
  const s = state.settings;
  const key = keyOf(date);
  const day = getDay(key);
  const out = [];
  if (s.notify) {
    const t = Times.get(date);
    PRAYERS.forEach((p, i) => {
      if (day && day.p[i]) return; // kılındıysa hiç hatırlatma yok
      const vakit = atTime(date, t[p.t]);
      const pn = s.pn[i] || { pre: 0, ask: 'off' };
      if (Number(pn.pre)) {
        out.push({
          id: dayIndex * 100 + i * 2 + 1,
          at: new Date(vakit - Number(pn.pre) * 60000),
          title: `${p.name} ezanına ${pn.pre} dk kaldı`,
          body: `Vakit ${t[p.t]}. Hazırlanma zamanı 🕌`,
          pre: i,
        });
      }
      const q = askFor(date, i, t);
      if (q) {
        out.push({
          id: dayIndex * 100 + i * 2 + 2,
          at: q.at,
          title: `${p.name} namazını kıldın mı?`,
          body: q.body,
          action: 'PRAYER_CHECK',
          extra: { key, kind: 'p', id: String(i), label: `${p.name} namazı` },
        });
      }
      const late = lateFor(date, i, t);
      if (late && !(q && Math.abs(q.at - late.at) < 60000)) {
        out.push({
          id: dayIndex * 100 + 60 + i,
          at: late.at,
          title: `${p.name} namazını henüz kılmadın`,
          body: late.body,
          vib: state.settings.lateVib || 'long',
          action: 'PRAYER_CHECK',
          extra: { key, kind: 'p', id: String(i), label: `${p.name} namazı` },
        });
      }
    });
    // Aynı dakikaya düşen "X ezanına kaldı" ile önceki namazın "kıldın mı?" sorusunu tek bildirimde birleştir
    for (const q of out.filter(r => r.action === 'PRAYER_CHECK')) {
      const dup = out.find(r => r.pre !== undefined && Math.abs(r.at - q.at) < 60000);
      if (dup) { q.body = `${dup.title} (${t[PRAYERS[dup.pre].t]}). ${q.title.includes('henüz') ? 'Vakit çıkmadan kıl 🕌' : 'Kıldıysan işaretle ✅'}`; out.splice(out.indexOf(dup), 1); }
    }
  }
  if (s.habitNotify) {
    state.habits.forEach((h, j) => {
      if (!h.time || (day && day.h && day.h[h.id])) return;
      out.push({
        id: dayIndex * 100 + 20 + j,
        at: atTime(date, h.time),
        title: `★ ${h.name}`,
        body: 'Bugünkü opsiyonel hedefin. Yaptıysan işaretle!',
        action: 'HABIT_CHECK',
        extra: { key, kind: 'h', id: h.id, label: h.name },
      });
    });
  }
  return out.filter(r => r.at > now);
}

let nativeChain = Promise.resolve();
function nativeSchedule() {
  const LN = Native.LN;
  if (!LN) return;
  nativeChain = nativeChain.then(async () => {
    const pending = await LN.getPending();
    const old = (pending && pending.notifications || []).filter(n => !TEST_IDS.includes(Number(n.id)));
    if (old.length) await LN.cancel({ notifications: old.map(n => ({ id: n.id })) });
    const now = new Date();
    const base = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const list = [];
    const rem = []; // düğmeli bildirimler: yerel hatırlatıcı ("Kıldım" uygulamayı açmaz)
    for (let d = 0; d < NATIVE_DAYS; d++) {
      for (const r of remindersFor(addDays(base, d), d, now)) {
        if (r.action && Native.Rem) {
          const x = r.extra || {};
          rem.push({ id: r.id, at: r.at.getTime(), title: r.title, body: r.body, kind: x.kind, date: x.key,
            i: x.kind === 'p' ? Number(x.id) : -1, hid: x.kind === 'h' ? x.id : '', label: x.label || '', vib: r.vib || '' });
          continue;
        }
        const n = { id: r.id, title: r.title, body: r.body, channelId: CHANNEL, schedule: { at: r.at, allowWhileIdle: true } };
        if (r.action) { n.actionTypeId = r.action; n.extra = r.extra; }
        list.push(n);
      }
    }
    if (Native.Rem) await Native.Rem.schedule({ list: JSON.stringify(rem) });
    if (list.length) await LN.schedule({ notifications: list });
  }).catch(() => { /* izin yoksa sessizce geç */ }).then(refreshNativeStatus);
}

function markFromNotification(extra) {
  if (!extra || !extra.key) return;
  setItem(extra.key, extra.kind, extra.id, true, { src: 'bildirim' });
  save();
  renderAll();
  scheduleNotifications();
  toast(`${extra.label} işaretlendi ✅`);
}

function initNativeActions() {
  const LN = Native.LN;
  if (!LN) return;
  // Yüksek öncelikli kanal: sesli + titreşimli, ekranın üstünde görünür
  nativeChain = nativeChain.then(() => LN.createChannel({
    id: CHANNEL, name: 'Namaz ve hedef hatırlatmaları', description: 'Ezan öncesi, kıldın mı ve opsiyonel hedef hatırlatmaları',
    importance: 5, visibility: 1, vibration: true, lights: true,
  })).catch(() => {});
  // İlk açılış: bildirimleri varsayılan aç ve izinleri iste
  if (!state.settings.nativeSetup) {
    state.settings.nativeSetup = true;
    state.settings.notify = true;
    save();
    setTimeout(() => enableNotifications(), 800);
  }
  try {
    LN.registerActionTypes({
      types: [
        { id: 'PRAYER_CHECK', actions: [{ id: 'done', title: 'Kıldım ✅' }, { id: 'later', title: 'Henüz değil' }] },
        { id: 'HABIT_CHECK', actions: [{ id: 'done', title: 'Yaptım ★' }] },
      ],
    }).catch(() => {});
    LN.addListener('localNotificationActionPerformed', ev => {
      if (ev && ev.actionId === 'done') markFromNotification(ev.notification && ev.notification.extra);
    });
  } catch (e) { /* eski sürüm: düğmesiz bildirim */ }
}

function toast(msg, kind) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className = 'toast' + (kind ? ' ' + kind : '');
  el.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { el.hidden = true; }, 3500);
}

function beep() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = new AC();
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.connect(g); g.connect(ctx.destination);
    o.frequency.value = 660; g.gain.value = 0.08;
    o.start(); o.stop(ctx.currentTime + 0.35);
  } catch (e) { /* ses yoksa sorun değil */ }
}

function notify(title, body, tag) {
  toast(`🔔 ${title} — ${body}`);
  beep();
  if (Native.LN) {
    Native.LN.schedule({ notifications: [{ id: 9999, title, body, channelId: CHANNEL, schedule: { at: new Date(Date.now() + 1500), allowWhileIdle: true } }] }).catch(() => {});
    return;
  }
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  const opts = { body, tag, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', renotify: true };
  try {
    if (swReg) swReg.showNotification(title, opts);
    else new Notification(title, opts);
  } catch (e) { /* yok say */ }
}

function scheduleNotifications() {
  timers.forEach(clearTimeout);
  timers = [];
  if (Native.LN) { nativeSchedule(); return; }
  const now = new Date();
  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  for (const r of [...remindersFor(base, 0, now), ...remindersFor(addDays(base, 1), 1, now)]) {
    const ms = r.at - now;
    if (ms > 0 && ms < 864e5 * 2) {
      timers.push(setTimeout(() => {
        // bu arada işaretlendiyse gösterme
        if (r.extra && r.extra.kind === 'p') { const d = getDay(r.extra.key); if (d && d.p[Number(r.extra.id)]) return; }
        if (r.extra && r.extra.kind === 'h') { const d = getDay(r.extra.key); if (d && d.h && d.h[r.extra.id]) return; }
        notify(r.title, r.body, 'r' + r.id);
      }, ms));
    }
  }
}

async function enableNotifications() {
  if (Native.LN) {
    try {
      const r = await Native.LN.requestPermissions();
      if (r.display === 'granted') {
        toast('Bildirimler açık ✅');
        scheduleNotifications();
      } else toast('Bildirim izni verilmedi. Ayarlar → Bildirim durumu bölümünden açabilirsin.');
    } catch (e) { toast('Bildirim izni alınamadı.'); }
    refreshNativeStatus();
    return;
  }
  if (typeof Notification === 'undefined') {
    toast('Bu tarayıcı bildirimleri desteklemiyor. Uygulama içi uyarı kullanılacak.');
    return;
  }
  try {
    const p = await Notification.requestPermission();
    if (p !== 'granted') toast('Bildirim izni verilmedi. Uygulama açıkken ekranda uyarı gösterilir.');
    else toast('Bildirimler açık ✅');
  } catch (e) {
    toast('Bildirim izni alınamadı.');
  }
}

// Android 12+: vaktinde (gecikmesiz) bildirim için "Alarm ve hatırlatıcı" izni
async function nativeExactCheck(open) {
  const LN = Native.LN;
  if (!LN || typeof LN.checkExactNotificationSetting !== 'function') return;
  try {
    const r = await LN.checkExactNotificationSetting();
    if (r.exact_alarm !== 'granted') {
      if (open) await LN.changeExactNotificationSetting();
      else refreshNativeStatus();
    } else if (open) toast('Tam zamanında bildirim izni zaten açık ✅');
  } catch (e) { /* yok say */ }
}

/* ---------- "Kıldın mı?" zamanı ---------- */
// Bir gün ve namaz için sorunun saati ve açıklaması (kapalıysa null)
function askFor(date, i, t) {
  const pn = state.settings.pn[i] || {};
  const p = PRAYERS[i];
  t = t || Times.get(date);
  const vakit = atTime(date, t[p.t]);
  const min = Number(pn.askMin) || 0;
  if (pn.ask === 'after' && min) {
    return { at: new Date(vakit.getTime() + min * 60000), body: `${p.name} vakti girdi (${t[p.t]}), ${min} dk geçti. Kıldıysan işaretle ✅` };
  }
  if (pn.ask === 'end' && min) {
    const e = PRAYER_END[i];
    const endDate = e.nextDay ? addDays(date, 1) : date;
    const endStr = (e.nextDay ? Times.get(endDate) : t)[e.t];
    const at = new Date(atTime(endDate, endStr) - min * 60000);
    if (at <= vakit) return null;
    return { at, body: `${e.label} ${min} dk kaldı (${endStr}). Kıldıysan işaretle ✅` };
  }
  if (pn.ask === 'clock' && /^\d\d:\d\d$/.test(pn.askTime || '')) {
    let at = atTime(date, pn.askTime);
    if (at <= vakit) at = atTime(addDays(date, 1), pn.askTime); // vakitten önceki saat → gece yarısından sonra
    return { at, body: `${p.name} vakti girdi (${t[p.t]}). Kıldıysan işaretle ✅` };
  }
  return null;
}

// Kılınmadıysa vakit çıkmadan son hatırlatma
function lateFor(date, i, t) {
  const min = Number((state.settings.pn[i] || {}).late) || 0;
  if (!min) return null;
  t = t || Times.get(date);
  const e = PRAYER_END[i];
  const endDate = e.nextDay ? addDays(date, 1) : date;
  const endStr = (e.nextDay ? Times.get(endDate) : t)[e.t];
  const at = new Date(atTime(endDate, endStr) - min * 60000);
  if (at <= atTime(date, t[PRAYERS[i].t])) return null;
  return { at, body: `${e.label} ${min} dk kaldı (${endStr}). Vakit çıkmadan kıl 🕌` };
}

/* ---------- Telefon bildirim durumu (teşhis) ---------- */
ui.nstatus = null;
async function refreshNativeStatus() {
  const LN = Native.LN;
  if (!LN) return;
  const st = { perm: 'unknown', exact: 'unknown', battery: null, manufacturer: '', pending: 0, next: null };
  try { st.perm = (await LN.checkPermissions()).display; } catch (e) { /* yok say */ }
  try { if (LN.checkExactNotificationSetting) st.exact = (await LN.checkExactNotificationSetting()).exact_alarm; } catch (e) { /* yok say */ }
  try { if (Native.Bat) { const b = await Native.Bat.status(); st.battery = !!b.ignoring; st.manufacturer = b.manufacturer || ''; } } catch (e) { /* yok say */ }
  try {
    const p = await LN.getPending();
    const list = (p && p.notifications || []).filter(n => !TEST_IDS.includes(Number(n.id)));
    st.pending = list.length;
    let best = null;
    for (const n of list) {
      const at = n.schedule && n.schedule.at ? new Date(n.schedule.at) : null;
      if (at && !isNaN(at) && (!best || at < best.at)) best = { at, title: n.title };
    }
    if (Native.Rem) {
      try {
        const rs = await Native.Rem.status();
        st.pending += rs.count || 0;
        if (rs.nextAt && (!best || rs.nextAt < best.at.getTime())) best = { at: new Date(rs.nextAt), title: rs.nextTitle };
      } catch (e) { /* yok say */ }
    }
    st.next = best;
  } catch (e) { /* yok say */ }
  st.problems = (st.perm !== 'granted' ? 1 : 0) + (st.exact !== 'granted' && st.exact !== 'unknown' ? 1 : 0) + (st.battery === false ? 1 : 0);
  ui.nstatus = st;
  renderToday();
  if (ui.sheet === 'settings') renderSettings();
}

function brandHint(man) {
  const m = (man || '').toLowerCase();
  if (/xiaomi|redmi|poco/.test(m)) return 'Xiaomi/Redmi/POCO: “Otomatik başlatma”yı aç; Pil tasarrufu → “Kısıtlama yok” seç; son uygulamalarda uygulamayı aşağı çekip 🔒 kilitle.';
  if (/samsung/.test(m)) return 'Samsung: Ayarlar → Pil → Arka plan kullanım sınırları → “Uyku modundaki uygulamalar”dan bu uygulamayı çıkar, “Hiç uyumayan uygulamalar”a ekle.';
  if (/huawei|honor/.test(m)) return 'Huawei/Honor: Uygulama başlatma → bu uygulama için “Otomatik yönet”i kapat, üç izni de aç.';
  if (/oppo|realme|oneplus/.test(m)) return 'Oppo/Realme/OnePlus: Otomatik başlatmaya izin ver; Pil → bu uygulama → “Arka planda etkinliğe izin ver”.';
  if (/vivo|iqoo/.test(m)) return 'Vivo: Arka planda yüksek güç tüketimine izin ver ve otomatik başlatmayı aç.';
  return 'Uygulamayı son kullanılanlardan kaydırıp kapatma; pil tasarrufu modunda bildirimler gecikebilir.';
}

function nativeStatusHTML() {
  const st = ui.nstatus;
  if (!Native.LN) return '';
  if (!st) return '<p class="hint">Durum kontrol ediliyor…</p>';
  const row = (ok, label, btn) => `<li class="${ok ? 'ok' : 'bad'}"><span>${ok ? '✅' : '⚠️'}</span><span class="txt">${label}</span>${ok || !btn ? '' : btn}</li>`;
  const fmt = d => `${DAYS_LONG[d.getDay()]} ${hhmm(d.getHours() * 60 + d.getMinutes())}`;
  return `
    <ul class="items status">
      ${row(st.perm === 'granted', 'Bildirim izni', '<button class="pill-btn primary" data-act="fix-perm">Aç</button>')}
      ${st.exact === 'unknown' ? '' : row(st.exact === 'granted', 'Tam zamanında bildirim (alarm izni)', '<button class="pill-btn primary" data-act="exact">Aç</button>')}
      ${st.battery === null ? '' : row(st.battery, 'Pil kısıtlaması yok', '<button class="pill-btn primary" data-act="battery">Kaldır</button>')}
      ${Native.Bat ? `<li><span>🚀</span><span class="txt">Otomatik başlatma / arka plan izni</span><button class="pill-btn" data-act="autostart">Ayarı aç</button></li>` : ''}
    </ul>
    <p class="hint" style="margin:6px 0 0">${st.pending ? `Kurulu ${st.pending} bildirim var.${st.next ? ` Sıradaki: <b>${fmt(st.next.at)}</b> · ${esc(st.next.title)}` : ''}` : 'Kurulu bildirim yok — namaz bildirimlerini aç ya da izin ver.'}</p>
    <p class="hint" style="margin:6px 0 0">${esc(brandHint(st.manufacturer))}</p>`;
}

/* ---------- Ana ekran widget'ı ---------- */
// Bugün ve yarının vakitleri + işaretleri widget'a gider; widget'ta yapılan işaretler geri alınır.
let widgetTimer = null;
function pushWidget() {
  if (!Native.Widget) return;
  clearTimeout(widgetTimer);
  widgetTimer = setTimeout(() => {
    const now = new Date();
    const base = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const days = {};
    for (let d = 0; d < 2; d++) {
      const date = addDays(base, d);
      const key = keyOf(date);
      const t = Times.get(date);
      const day = getDay(key);
      days[key] = {
        times: { imsak: t.imsak, gunes: t.gunes, ogle: t.ogle, ikindi: t.ikindi, aksam: t.aksam, yatsi: t.yatsi },
        p: day ? day.p.map(x => (x ? 1 : 0)) : [0, 0, 0, 0, 0],
        stars: starCount(key),
      };
    }
    const data = { days, city: state.settings.city || '', theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light' };
    Native.Widget.update({ data: JSON.stringify(data) }).catch(() => {});
  }, 300);
}

let widgetConsuming = null;
function consumeWidget() {
  if (!Native.Widget) return Promise.resolve();
  if (widgetConsuming) return widgetConsuming;
  widgetConsuming = Native.Widget.consume().then(r => {
    const items = (r && r.items) || [];
    for (const it of items) {
      if (!it || !it.date) continue;
      const meta = { at: Number(it.at) || 0, src: it.src || 'widget' };
      if ((it.kind || 'p') === 'p' && it.i >= 0 && it.i <= 4) setItem(it.date, 'p', String(it.i), !!it.val, meta);
      else if (it.kind === 'h' && it.id) setItem(it.date, 'h', String(it.id), !!it.val, meta);
    }
    if (items.length) { save(); renderAll(); scheduleNotifications(); }
  }).catch(() => {}).then(() => { widgetConsuming = null; pushWidget(); });
  return widgetConsuming;
}

/* ---------- Kod sürümü (otomatik güncelleme) ---------- */
function codeVersionText() {
  const c = window.__codeInfo || {};
  if (c.source === 'github' && c.sha) {
    const d = new Date(c.at);
    return `Sürüm ${c.sha.slice(0, 7)} · ${d.getDate()} ${MONTHS[d.getMonth()]} ${hhmm(d.getHours() * 60 + d.getMinutes())}`;
  }
  return 'APK içindeki sürüm';
}

/* ---------- Opsiyonel hedef yönetimi ---------- */
function addHabit(name, time) {
  name = String(name || '').trim().slice(0, 40);
  if (!name) return;
  state.habits.push({ id: 'h' + uid(), name, time: time || '' });
  save(); renderSheet(); renderAll(); scheduleNotifications();
}

/* ---------- Olaylar ---------- */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  const pop = document.getElementById('timesPopover');
  if (!e.target.closest('#prayerWidget') && !e.target.closest('#timesPopover')) pop.hidden = true;
  if (!el) {
    if (e.target.classList.contains('overlay')) closeModals();
    return;
  }
  const act = el.dataset.act;
  switch (act) {
    case 'toggle': toggleItem(el.dataset.key, el.dataset.kind, el.dataset.id); break;
    case 'open-day': ui.openDay = el.dataset.key; renderDayModal(); break;
    case 'day-shift': ui.openDay = keyOf(addDays(parseKey(ui.openDay), Number(el.dataset.d))); renderDayModal(); break;
    case 'close':
      if (el.closest('#settingsSheet')) { ui.sheet = null; renderSheet(); } else closeModals();
      break;
    case 'open-habits': ui.sheet = 'habits'; renderSheet(); break;
    case 'habit-del':
      state.habits = state.habits.filter(h => h.id !== el.dataset.id);
      save(); renderSheet(); renderAll(); scheduleNotifications(); break;
    case 'habit-sug': addHabit(el.dataset.name, ''); break;
    case 'goal-tab': ui.goalTab = el.dataset.tab; renderGoals(); break;
    case 'goal-shift':
      if (ui.goalTab === 'week') ui.weekOffset += Number(el.dataset.d); else ui.monthOffset += Number(el.dataset.d);
      renderGoals(); break;
    case 'goal-del': {
      const per = goalPeriod();
      state.goals[per.bucket][per.key] = (state.goals[per.bucket][per.key] || []).filter(g => g.id !== el.dataset.id);
      save(); renderGoals(); break;
    }
    case 'event-del': {
      const d = getDay(ui.openDay);
      if (d) d.events = d.events.filter(x => x.id !== el.dataset.id);
      save(); renderAll(); break;
    }
    case 'geo': useLocation(); break;
    case 'exact': nativeExactCheck(true); break;
    case 'fix-perm': enableNotifications(); break;
    case 'tab':
      ui.tab = el.dataset.tab; state.settings.tab = ui.tab; save(); renderTabs(); window.scrollTo(0, 0); break;
    case 'kz-done': if (kazaDone(el.dataset.k)) { save(); renderKaza(); } break;
    case 'kz-day': {
      let n = 0;
      for (const x of kazaKeys()) if (kazaDone(x.k, true)) n++;
      if (n) { save(); renderKaza(); toast(`Bir günlük kaza: ${n} vakit düşüldü ✅`); } else toast('Düşülecek kaza borcu yok');
      break;
    }
    case 'kz-edit': ui.kazaEdit = ui.kazaEdit === el.dataset.k ? null : el.dataset.k; renderKaza(); {
      const inp = document.querySelector('[data-form="kz-set"] input'); if (inp) { inp.focus(); inp.select(); } }
      break;
    case 'kz-undo': kazaUndo(); break;
    case 'kz-track-reset': state.kaza.trackFrom = ''; save(); syncKaza(); renderKaza(); break;
    case 'kz-mark-day': ui.openDay = el.dataset.key; renderDayModal(); break;
    case 'kz-import': {
      const m = missedForKaza();
      if (!m.ids.length) break;
      const n = kazaAdd(m.map, 'takip', { imported: m.ids });
      m.ids.forEach(id => { state.kaza.imported[id] = 1; });
      save(); renderKaza(); toast(`${n} kaçırılan namaz kazaya eklendi`);
      break;
    }
    case 'kz-range': {
      const r = ui.kazaRange || {};
      if (!r.from || !r.to || r.to < r.from) break;
      const days = Math.round((parseKey(r.to) - parseKey(r.from)) / 864e5) + 1;
      const map = {}; kazaKeys().forEach(x => { map[x.k] = days; });
      const n = kazaAdd(map, 'aralik');
      ui.kazaRange = null; save(); renderKaza(); toast(`${days} gün için toplam ${n.toLocaleString('tr-TR')} kaza eklendi`);
      break;
    }
    case 'vib-test':
      if (Native.Rem && Native.Rem.test) {
        Native.Rem.test({ vib: state.settings.lateVib || 'long' }).then(() => toast('Deneme bildirimi gönderildi 📳')).catch(() => toast('Denenemedi — bildirim iznini kontrol et.'));
      }
      break;
    case 'theme': state.settings.theme = el.dataset.v; save(); applyTheme(); renderSheet(); pushWidget(); break;
    case 'check-update':
      if (typeof window.__checkUpdate !== 'function') { toast('Güncelleme yalnızca telefon uygulamasında.'); break; }
      toast('Denetleniyor…');
      window.__checkUpdate(true)
        .then(r => { if (r === 'guncel') toast('En güncel sürümü kullanıyorsun ✅'); })
        .catch(() => toast('Güncelleme denetlenemedi — internet bağlantını kontrol et.'));
      break;
    case 'battery': if (Native.Bat) Native.Bat.request().catch(() => {}); break;
    case 'autostart': if (Native.Bat) Native.Bat.openAutostart().catch(() => {}); break;
    case 'open-settings': ui.sheet = 'settings'; renderSheet(); refreshNativeStatus(); break;
    case 'test-closed':
      if (Native.LN) {
        Native.LN.schedule({ notifications: [{ id: 9998, title: 'Test bildirimi ✅', body: 'Uygulama kapalıyken geldiyse ayarların tamam.', channelId: CHANNEL, schedule: { at: new Date(Date.now() + 60000), allowWhileIdle: true } }] })
          .then(() => toast('1 dk sonra bildirim gelecek. Şimdi uygulamadan çık (ana ekrana dön) ve bekle.'))
          .catch(() => toast('Test kurulamadı — önce bildirim iznini aç.'));
      }
      break;
    case 'test-notify': notify('Deneme', 'Bildirimler çalışıyor 🎉', 'test'); break;
    case 'export': exportData(); break;
    case 'open-backup': ui.sheet = 'backup'; renderSheet(); break;
    case 'open-analysis': ui.sheet = 'analysis'; ui.anMonth = 0; renderSheet(); document.getElementById('settingsSheet').scrollTop = 0; break;
    case 'an-shift': ui.anMonth = Math.min(0, (ui.anMonth || 0) + Number(el.dataset.d)); renderSheet(); break;
    case 'open-restore': ui.sheet = 'restore'; renderSheet(); break;
    case 'back-settings': ui.sheet = 'settings'; renderSheet(); break;
    case 'restore-apply': applyBackupText((document.getElementById('restoreText') || {}).value); break;
    case 'backup-copy': {
      const ta = document.getElementById('backupText');
      const done = () => toast('Yedek kopyalandı 📋 Şimdi kendine mesaj ya da not olarak kaydet.');
      const fallback = () => {
        try { ta.removeAttribute('readonly'); ta.focus(); ta.select(); ta.setSelectionRange(0, ta.value.length); document.execCommand('copy'); ta.setAttribute('readonly', ''); done(); }
        catch (e) { toast('Kopyalanamadı — kutudaki metni basılı tutup “Tümünü seç → Kopyala” yap.'); }
      };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(ta.value).then(done, fallback);
      else fallback();
      break;
    }
  }
});

document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.act === 'goal-check') {
    const per = goalPeriod();
    const g = (state.goals[per.bucket][per.key] || []).find(x => x.id === t.dataset.id);
    if (g) { g.done = t.checked; save(); renderGoals(); if (g.done) toast('Hedef tamamlandı 🎯'); }
    return;
  }
  if (t.dataset.pn) {
    const f = t.dataset.pf;
    if (t.value === '' && f !== 'askTime') return;
    const v = (f === 'pre' || f === 'askMin' || f === 'late') ? Number(t.value) : t.value;
    const targets = t.dataset.pn === 'all' ? state.settings.pn : [state.settings.pn[Number(t.dataset.pn)]];
    targets.forEach(x => {
      x[f] = v;
      if (f === 'ask' && v === 'clock' && !x.askTime) x.askTime = '23:00';
      if (f === 'ask' && (v === 'after' || v === 'end') && !Number(x.askMin)) x.askMin = 30;
    });
    save(); scheduleNotifications();
    const sheet = document.getElementById('settingsSheet');
    const y = sheet.scrollTop;
    renderSheet();
    sheet.scrollTop = y;
    if (t.dataset.pn === 'all') toast('Tüm namazlara uygulandı ✅');
    return;
  }
  if (t.dataset.habit) {
    const h = state.habits.find(x => x.id === t.dataset.habit);
    if (!h) return;
    if (t.dataset.field === 'name') { const v = t.value.trim(); if (v) h.name = v.slice(0, 40); else t.value = h.name; }
    else h.time = t.value || '';
    save(); renderAll(); scheduleNotifications();
    return;
  }
  const s = state.settings;
  switch (t.id) {
    case 'setCity': {
      const c = CITIES.find(x => x[0] === t.value);
      if (c) { s.city = c[0]; s.lat = c[1]; s.lng = c[2]; }
      save(); onTimesUpdated(); renderSheet(); break;
    }
    case 'setNotify':
      s.notify = t.checked; save();
      if (t.checked) enableNotifications().then(() => { renderSheet(); scheduleNotifications(); });
      else scheduleNotifications();
      break;
    case 'kzFrom': case 'kzTo':
      ui.kazaRange = { ...(ui.kazaRange || {}), [t.id === 'kzFrom' ? 'from' : 'to']: t.value }; renderKaza(); break;
    case 'kzAuto':
      state.kaza.auto = t.checked; save();
      if (t.checked) { const before = kazaTotal(); syncKaza(); const n = kazaTotal() - before; if (n > 0) toast(`${n} kaçırılan namaz kazaya eklendi`); }
      renderKaza(); break;
    case 'kzTrackFrom':
      if (t.value && t.value <= todayKey()) { state.kaza.trackFrom = t.value; save(); syncKaza(); renderKaza(); toast('Başlangıç günü güncellendi'); }
      break;
    case 'kzVitir': state.kaza.vitir = t.checked; save(); renderKaza(); break;
    case 'kzGoal': state.kaza.dailyGoal = Math.max(0, Math.min(60, Number(t.value) || 0)); save(); renderKaza(); break;
    case 'setLateVib': s.lateVib = t.value; save(); scheduleNotifications(); break;
    case 'setHabitNotify':
      s.habitNotify = t.checked; save();
      if (t.checked && (Native.LN || (typeof Notification !== 'undefined' && Notification.permission === 'default'))) enableNotifications();
      scheduleNotifications(); break;
    case 'importFile': importData(t.files && t.files[0]); break;
  }
});

let noteTimer = null;
document.addEventListener('input', e => {
  if (e.target.id !== 'dayNote' || !ui.openDay) return;
  const val = e.target.value;
  const key = ui.openDay;
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => { getDay(key, true).note = val; save(); }, 300);
});

document.addEventListener('submit', e => {
  const f = e.target;
  e.preventDefault();
  if (f.dataset.form === 'goal') {
    const text = f.text.value.trim();
    if (!text) return;
    const per = goalPeriod();
    (state.goals[per.bucket][per.key] = state.goals[per.bucket][per.key] || []).push({ id: uid(), text, done: false });
    save(); renderGoals();
    const inp = document.querySelector('[data-form="goal"] input');
    if (inp) inp.focus();
  } else if (f.dataset.form === 'event') {
    const title = f.title.value.trim();
    if (!title) return;
    getDay(ui.openDay, true).events.push({ id: uid(), time: f.time.value || '', title });
    save(); renderAll();
    const inp = document.querySelector('[data-form="event"] input[name=title]');
    if (inp) inp.focus();
  } else if (f.dataset.form === 'kz-set') {
    const k = f.dataset.k, to = Math.max(0, Math.floor(Number(f.n.value) || 0)), from = state.kaza.counts[k] || 0;
    if (to !== from) { state.kaza.counts[k] = to; kazaLog({ k, set: true, from, to, d: to - from }); save(); toast(`${kazaName(k)}: ${to}`); }
    ui.kazaEdit = null; renderKaza();
  } else if (f.dataset.form === 'habit') {
    addHabit(f.name.value, f.time.value);
    const inp = document.querySelector('[data-form="habit"] input[name=name]');
    if (inp) inp.focus();
  }
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { closeModals(); document.getElementById('timesPopover').hidden = true; }
});

function closeModals() {
  ui.openDay = null;
  ui.sheet = null;
  document.getElementById('dayModal').hidden = true;
  document.getElementById('settingsModal').hidden = true;
}

function useLocation() {
  if (!navigator.geolocation) { toast('Konum desteklenmiyor.'); return; }
  navigator.geolocation.getCurrentPosition(pos => {
    const s = state.settings;
    s.lat = +pos.coords.latitude.toFixed(4);
    s.lng = +pos.coords.longitude.toFixed(4);
    s.city = 'Konumum';
    save(); onTimesUpdated(); renderSheet();
    toast('Konum alındı 📍');
  }, () => toast('Konum alınamadı. Listeden şehir seçebilirsin.'), { timeout: 10000 });
}

function exportData() {
  if (Native.isNative) {
    const txt = JSON.stringify(state);
    (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject())
      .then(() => toast('Yedek panoya kopyalandı. Kendine mesaj/not olarak kaydet 📋'))
      .catch(() => toast('Yedek kopyalanamadı.'));
    return;
  }
  try {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `gelisim-takip-yedek-${todayKey()}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  } catch (e) { toast('Yedek indirilemedi.'); }
}

function importData(file) {
  if (!file) return;
  const r = new FileReader();
  r.onload = () => applyBackupText(r.result);
  r.readAsText(file);
}

/* ---------- Başlangıç ---------- */
document.getElementById('prevMonth').onclick = () => { const d = new Date(ui.viewYear, ui.viewMonth - 1, 1); ui.viewYear = d.getFullYear(); ui.viewMonth = d.getMonth(); renderCalendar(); renderStats(); };
document.getElementById('nextMonth').onclick = () => { const d = new Date(ui.viewYear, ui.viewMonth + 1, 1); ui.viewYear = d.getFullYear(); ui.viewMonth = d.getMonth(); renderCalendar(); renderStats(); };
document.getElementById('todayBtn').onclick = () => { const n = new Date(); ui.viewYear = n.getFullYear(); ui.viewMonth = n.getMonth(); renderCalendar(); renderStats(); };
document.getElementById('settingsBtn').onclick = () => { ui.sheet = 'settings'; renderSheet(); refreshNativeStatus(); };
document.getElementById('prayerWidget').onclick = () => {
  const pop = document.getElementById('timesPopover');
  pop.hidden = !pop.hidden;
  if (!pop.hidden) renderPopover();
};

let lastDayKey = todayKey();
setInterval(() => {
  renderWidget();
  const k = todayKey();
  if (k !== lastDayKey) { lastDayKey = k; renderAll(); scheduleNotifications(); }
}, 1000);

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    consumeWidget();
    renderAll(); renderWidget(); scheduleNotifications(); refreshNativeStatus();
    // Uygulama arka plandan öne gelince de güncelleme denetle (en fazla 10 dk'da bir)
    if (typeof window.__checkUpdate === 'function' && Date.now() - (window.__lastUpdateCheck || 0) > 10 * 60000) {
      window.__lastUpdateCheck = Date.now();
      window.__checkUpdate(false).catch(() => { /* internet yoksa sorun değil */ });
    }
  }
});

if (!Native.isNative && 'serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  navigator.serviceWorker.register('sw.js').then(reg => { swReg = reg; }).catch(() => { /* önizlemede SW yok */ });
}

ui.tab = state.settings.tab === 'kaza' ? 'kaza' : 'takip';
initNativeActions();
consumeWidget();
window.__appBooted = true; // yükleyici: kod sorunsuz açıldı
window.__lastUpdateCheck = Date.now(); // açılışta yükleyici zaten denetliyor
renderAll();
renderWidget();
scheduleNotifications();
