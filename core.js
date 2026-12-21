/* CYP EAT: the rules. The same text runs in the Google script (shared database), in the app (to show a change at once)
   and in the tests. Plain ES5 so it runs everywhere. */
var EAT_VERSION = 'beta 1.66';
var EAT_MEALS = ['Breakfast', 'Lunch', 'Dinner'];
/* the meals a centre can have now (20/11: breakfast is left out for now; old breakfast counts are still read) */
var EAT_MEALS_ON = ['Lunch', 'Dinner'];
var EAT_ROLES = ['Volunteer', 'Canteen', 'Educator'];
/* three accesses: entry (people and food), delivery (photos of the delivery notes), admin (overview) */
var EAT_MODES = ['entry', 'delivery', 'admin'];
/* how the store can count a food: in its own unit (kg, chickens, eggs…) or in a container, with how much one container holds */
var EAT_PACKS = ['bags', 'trays', 'cans', 'packs', 'pieces'];
/* beta 1.13 (Mauro, 27/11: "nelle unità di misura dei fagioli va aggiunto anche bucket"): a third unit for the food taken out of the day.
   How many kg one bucket holds is written with the quantities (data.ak) and kept for the next day at the same centre */
var EAT_ALT = { bea: { unit: 'buckets', one: 'bucket' } };
/* beta 1.13 (Mauro, 27/11: "today beans, and who does not want them eats vegetables"): "Other" next to the proteins of the menu of the day,
   with its name (data.meals[m].other). It has no quantity of its own; its portions are counted apart with the key below */
var EAT_OTHER = 'oth';
/* beta 1.32 (Mauro, 2/12: "a comment section in the leftovers, so they comment anything unusual at the end of the day"): dnote, the comment of the day of a centre */
var EAT_TYPES = ['people', 'menu', 'before', 'after', 'skip', 'received', 'endweek', 'note', 'startweek', 'dmenu', 'dbefore', 'dafter', 'dskip', 'plan', 'staff', 'dnote', 'dvalid', 'pantry'];
/* the types written for one meal; all the others are for a day, a week or a note, without a meal */
var EAT_MEAL_TYPES = ['people', 'menu', 'before', 'after', 'skip'];
/* what who counts writes for one day of a centre (taken out together by "undo the data of today") */
var EAT_DAY_TYPES = ['people', 'staff', 'dmenu', 'dbefore', 'dafter', 'dskip', 'dnote'];
/* the food is counted for the whole day: dmenu (all meals at once), dbefore (quantities for today), dafter (left at the end of the day), dskip.
   The old types menu, before, after, skip (one meal) are still read. */
/* protein of the day on the weekly canteen sheet: Sun..Sat */
var EAT_PLAN = ['chk', 'egg', 'chk', 'egg', 'fsh', 'bea', 'egg'];

function eatDefaultItems() {
  /* unit: how the store counts it; use: how the cooks take it out; per: how many "use" in one "unit" (0 = not set) */
  return [
    { id: 'mm', name: 'Mealie meal', unit: 'bags', use: 'kg', per: 25, stock: true },
    { id: 'chk', name: 'Chicken', unit: 'chickens', use: 'chickens', per: 1, stock: true, relish: true },
    { id: 'egg', name: 'Eggs', unit: 'trays', use: 'eggs', per: 30, stock: true, relish: true },
    { id: 'fsh', name: 'Fish', unit: 'kg', use: 'kg', per: 1, stock: true, relish: true },
    { id: 'bea', name: 'Beans', unit: 'bags', use: 'kg', per: 0, stock: true, relish: true }, /* bags: their weight is not the same yet (20/11) */
    { id: 'prk', name: 'Pork', unit: 'kg', use: 'kg', per: 1, stock: true, relish: true },
    { id: 'sau', name: 'Sausages', unit: 'sausages', use: 'sausages', per: 1, stock: true, relish: true },
    { id: 'veg', name: 'Vegetables', unit: 'kg', use: 'kg', per: 1, stock: false },
    { id: 'brd', name: 'Bread', unit: 'loaves', use: 'loaves', per: 1, stock: true }
  ];
}
function eatDefaultCentres() {
  return [
    /* fixed: a meal that always has the same number of plates and is not counted (dinner at Minsundu: 60) */
    { id: 'MIN', name: 'Minsundu', meals: ['Lunch', 'Dinner'], left: true, fixed: { Dinner: 60 } },
    { id: 'LUI', name: 'Luigi', meals: ['Lunch'] },
    { id: 'NKW', name: 'Nkwazi', meals: ['Lunch'] },
    { id: 'MCU', name: 'Mary Christine', meals: ['Lunch'] },
    /* Ukubalula: its meals are cooked at Minsundu (24/11/2026); a place without a canteen of its own */
    { id: 'UKU', name: 'Ukubalula', meals: [], left: false, place: true }
  ];
}
/* a database made before a new default item: add the item */
function eatUpgrade(db) {
  var d = eatDefaultItems(), changed = false;
  for (var i = 0; i < d.length; i++) if (!eatFind(db.items, d[i].id)) { d[i].rev = 0; db.items.push(d[i]); changed = true; }
  /* leftovers at the end of the day: counted only where food is cooked in advance (Minsundu, for dinner) */
  for (i = 0; i < db.centres.length; i++) if (typeof db.centres[i].left !== 'boolean') { db.centres[i].left = db.centres[i].id === 'MIN'; changed = true; }
  /* beta 1.3 (Mauro, 24/11): Mary Christine and Ukubalula are two places. The canteen keeps its id, its counts and its delivery notes, with the name
     Mary Christine; Ukubalula becomes a place without a canteen (its meals are cooked at Minsundu). Nothing else in the data changes. */
  var mcu = eatFind(db.centres, 'MCU');
  if (mcu && mcu.name === 'Mary Christine / Ukubalula') { mcu.name = 'Mary Christine'; db.rev++; mcu.rev = db.rev; changed = true; }
  var hasU = false; for (i = 0; i < db.centres.length; i++) if (!db.centres[i].off && db.centres[i].name.toLowerCase() === 'ukubalula') hasU = true;
  if (mcu && !hasU && !eatFind(db.centres, 'UKU')) { db.rev++; db.centres.push({ id: 'UKU', name: 'Ukubalula', meals: [], left: false, place: true, rev: db.rev }); changed = true; }
  return changed;
}
/* a quantity in the unit the person chose ('unit' = store unit, else use unit) -> {use, unit}; null when the size is not set */
function eatConv(it, q, u, k) {
  if (q == null) return { use: null, unit: null };
  if (u === 'alt' && EAT_ALT[it.id]) { var au = k > 0 ? Math.round(q * k * 1000) / 1000 : null; return { use: au, unit: au != null && it.per > 0 ? Math.round(au / it.per * 1000) / 1000 : (it.unit === it.use ? au : null) }; }
  if (it.unit === it.use) return { use: q, unit: q };
  if (u === 'unit') return { unit: q, use: it.per ? Math.round(q * it.per * 1000) / 1000 : null };
  return { use: q, unit: it.per ? Math.round(q / it.per * 1000) / 1000 : null };
}
function eatNewDb() {
  var db = { v: 1, rev: 0, settings: { rev: 0, entry: null, admin: null, fails: { entry: 0, admin: 0 }, lock: { entry: '', admin: '' } }, names: [], centres: eatDefaultCentres(), items: eatDefaultItems(), entries: [], comments: [], opIds: [] };
  for (var i = 0; i < db.centres.length; i++) db.centres[i].rev = 0;
  for (i = 0; i < db.items.length; i++) db.items[i].rev = 0;
  return db;
}

/* ---------- small helpers ---------- */
function eatText(x, max) { return String(x == null ? '' : x).replace(/\s+/g, ' ').trim().slice(0, max || 200); }
function eatFind(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }
function eatIsDate(s) { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s); }
function eatToday(iso) { var d = new Date(Date.parse(iso) + 2 * 3600000); return d.toISOString().slice(0, 10); } /* Ndola time, UTC+2 */
function eatAddDays(s, n) { var d = new Date(s + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function eatWeekday(s) { return new Date(s + 'T12:00:00Z').getUTCDay(); }
function eatMonday(s) { var w = eatWeekday(s); return eatAddDays(s, w === 0 ? -6 : 1 - w); }
function eatNum(x) {
  if (x === '' || x == null) return null;
  var n = typeof x === 'number' ? x : eatFrac(x);
  return n != null && isFinite(n) && n >= 0 ? Math.round(n * 1000) / 1000 : null;
}
/* "0.5", "0,5", "1/2", "1 1/2", "½", "1½", "¼", "¾" -> number; null when it is not a quantity */
function eatFrac(t) {
  t = String(t).trim().replace(/½/g, ' 1/2').replace(/¼/g, ' 1/4').replace(/¾/g, ' 3/4').replace(',', '.').replace(/\s+/g, ' ').trim();
  if (t === '') return null;
  var m = /^(\d+(?:\.\d+)?)$/.exec(t); if (m) return Number(m[1]);
  m = /^(?:(\d+) )?(\d+)\/(\d+)$/.exec(t);
  if (m && Number(m[3]) > 0) return (m[1] ? Number(m[1]) : 0) + Number(m[2]) / Number(m[3]);
  return null;
}
function eatKey(type, centre, date, meal) { return type + '|' + centre + '|' + date + '|' + (meal || ''); }
function eatPublicSettings(s) {
  return { rev: s.rev, entry: s.entry ? { salt: s.entry.salt } : null, admin: s.admin ? { salt: s.admin.salt } : null, delivery: s.delivery ? { salt: s.delivery.salt } : null };
}

/* ---------- reading entries ---------- */
function eatIndex(db) {
  /* key -> entry, kept on the db object and rebuilt when the count of entries changes */
  if (db._ix && db._ixN === db.entries.length && db._ixRev === db.rev) return db._ix;
  var ix = {};
  for (var i = 0; i < db.entries.length; i++) { var e = db.entries[i]; if (!e.del) ix[e.key] = e; }
  try { Object.defineProperty(db, '_ix', { value: ix, writable: true, enumerable: false, configurable: true }); Object.defineProperty(db, '_ixN', { value: db.entries.length, writable: true, enumerable: false, configurable: true }); Object.defineProperty(db, '_ixRev', { value: db.rev, writable: true, enumerable: false, configurable: true }); } catch (x) {}
  return ix;
}
function eatGet(db, type, centre, date, meal) { return eatIndex(db)[eatKey(type, centre, date, meal)] || null; }
function eatItemsOf(db) { return db.items; }
function eatItem(db, id) { return eatFind(db.items, id); }
function eatCentre(db, id) { return eatFind(db.centres, id); }
/* centres with a canteen (people and food are counted); places only receive deliveries */
/* The place written by hand on a delivery note ("Misundu Canteen", "S.S. Luigi Canteen") -> the id of the centre or place, or ''.
   Spelling slips are accepted: up to one letter in four. A group that eats at a centre (Holy Family) gives that centre. */
function eatPlaceNorm(t) {
  var w = String(t || '').toLowerCase().replace(/[^a-z ]/g, ' ').split(/\s+/), out = [];
  for (var i = 0; i < w.length; i++) if (w[i] && ['canteen', 'centre', 'center', 'ss', 's', 'kitchen', 'the', 'ms', 'm'].indexOf(w[i]) < 0) out.push(w[i]);
  return out.join(' ');
}
function eatLev(a, b) {
  var prev = [], cur, i, j; for (j = 0; j <= b.length; j++) prev[j] = j;
  for (i = 1; i <= a.length; i++) { cur = [i]; for (j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1)); prev = cur; }
  return prev[b.length];
}
function eatPlaceMatch(db, text) {
  var t = eatPlaceNorm(text), best = '', bestD = 99; if (!t) return '';
  var tw = t.split(' '), ps = eatPlaces(db);
  /* one word of a name against the words written: the smallest number of wrong letters, or 99 when too many */
  function word(w) { var lim = w.length < 4 ? 0 : (w.length < 8 ? 1 : 2), m = 99; for (var k = 0; k < tw.length; k++) m = Math.min(m, eatLev(w, tw[k])); return m <= lim ? m : 99; }
  for (var i = 0; i < ps.length; i++) {
    var names = ps[i].name.split('/').concat(ps[i].groups || []);
    for (var j = 0; j < names.length; j++) {
      var n = eatPlaceNorm(names[j]); if (!n) continue;
      var nw = n.split(' '), d = word(nw[0]);
      /* a long first word is enough (Minsundu, Chinika); a short one (Mary, Holy) needs the other words too */
      if (nw[0].length < 5) for (var x = 1; x < nw.length; x++) d += word(nw[x]);
      if (t === n) d = 0;
      if (d < bestD && d < 99) { best = ps[i].id; bestD = d; }
    }
  }
  return best;
}
/* the plates of one meal: the centre's own, and the groups that eat food cooked there (Luigi cooks for Holy Family) */
/* the fixed number of plates of a meal at a centre, or null when the meal is counted */
/* beta 1.41 (Mauro, 2/12: at Minsundu no menu of the week, and the staff said 56 at dinner): a meal nobody counts takes, in this order, the
   number written on that day (a people entry of that meal, finished), the number of the menu of the week, the fixed number of the centre */
/* beta 1.45 (Mauro, 4/12: "the app reads the comments of the day and, if there is valuable information, puts it in the data"): the photo reader
   (Gemini) reads the comment of the day and gives the numbers it states as facts of that day; the office sees them next to what is written
   and puts them in the data with one tap. Nothing is written here */
var EAT_NOTE_FIELDS = ['lunch', 'dinner', 'kitchen_staff', 'cooked', 'left', 'given', 'food'];
function eatNoteNow(db, centre, date) {
  var g = function (t, m) { var e = eatGet(db, t, centre, date, m || ''); return e && !e.del ? e : null; }, l = g('people', 'Lunch'), dn = eatFixedDay(db, centre, date, 'Dinner'),
    st = g('staff', ''), b = g('dbefore', ''), a = g('dafter', ''), q = {};
  if (b) for (var k in b.data.q || {}) if (b.data.q[k] != null) q[k] = b.data.q[k];
  return { lunch: l && !l.data.skip ? eatPlates(l) : null, dinner: dn ? dn.n : null, kitchen_staff: st ? st.data.n : null, cooked: b && b.data.pc != null ? b.data.pc : null,
    left: a && a.data.pr != null ? a.data.pr : null, given: a && a.data.gv ? a.data.gv : null, food: q };
}
function eatNotePrompt(db, centre, date) {
  var n = eatGet(db, 'dnote', centre, date, ''), c = eatCentre(db, centre); if (!n || !n.data.t || !c) return null;
  var its = db.items.filter(function (x) { return !x.gone; }).map(function (x) { return x.id + ' = ' + x.name + ' (in ' + x.use + ')'; }).join('; ');
  return 'You read the comment written at the end of the day by the person who counts the meals in the canteen "' + c.name + '", on ' + date + '. ' +
    'Give only the numbers that the comment states as facts of that day, for these fields: lunch (all the portions eaten at lunch), ' + (c.meals.indexOf('Dinner') >= 0 ? 'dinner (the portions of the dinner, sapa), ' : '') +
    'kitchen_staff (the kitchen staff who ate), cooked (the portions cooked), left (the portions left at the end of the day), given (portions given away to eat), ' +
    'food (food taken out of the store: "item" is one of these ids and "value" is in its unit: ' + its + '). ' +
    'Do not guess and do not add up numbers yourself. Leave out questions, plans, doubts and other days. ' +
    'The numbers already written in the app for that day are: ' + JSON.stringify(eatNoteNow(db, centre, date)) + '. ' +
    'Answer in JSON: {"facts":[{"field":"one of the fields","item":"the id, only for food","value":0,"quote":"the words of the comment that say it"}],"summary":"what else the office should know, in one short English sentence, or empty"}. ' +
    'The comment, between the two lines of dashes:\n-----\n' + n.data.t + '\n-----';
}
function eatNoteFacts(db, centre, raw) {
  var c = eatCentre(db, centre), out = [], fs = raw && raw.facts && raw.facts.length ? raw.facts : [];
  for (var i = 0; i < fs.length && out.length < 10; i++) {
    var f = fs[i] || {}, fd = String(f.field || ''), v = eatNum(f.value);
    if (EAT_NOTE_FIELDS.indexOf(fd) < 0 || v == null || v < 0 || v > 5000) continue;
    if (fd === 'dinner' && (!c || eatFixed(db, centre, 'Dinner') == null)) continue;
    var it = fd === 'food' ? eatItem(db, String(f.item || '')) : null; if (fd === 'food' && !it) continue;
    out.push({ field: fd, item: it ? it.id : '', value: fd === 'food' ? Math.round(v * 100) / 100 : Math.round(v), quote: eatText(f.quote, 200) });
  }
  return { facts: out, summary: eatText(raw && raw.summary, 300) };
}
/* beta 1.45: the validation of a day by the office: null, or { by, at, changed } (changed: something of the day written after it) */
function eatValid(db, centre, date) {
  var v = eatGet(db, 'dvalid', centre, date, ''); if (!v || !v.data.ok) return null;
  var ch = db.entries.some(function (e) { return !e.del && e.centre === centre && e.date === date && EAT_DAY_TYPES.indexOf(e.type) >= 0 && e.at && v.at && e.at > v.at; });
  return { by: v.byName || '', at: v.at || '', changed: ch };
}
function eatFixedDay(db, centre, date, meal) {
  var fx = eatFixed(db, centre, meal); if (fx == null) return null;
  var p = eatGet(db, 'people', centre, date, meal), day = eatPlanDay(db, centre, date), pn = day && day.p && day.p[meal] != null ? day.p[meal] : null;
  /* beta 1.43: "the same as the menu of the week" answered Yes on the day is the number of the menu */
  if (p && !p.data.skip && p.data.done) return { n: eatPlates(p), from: pn != null && eatPlates(p) === pn ? 'plan' : 'day' };
  if (pn != null) return { n: pn, from: 'plan' };
  return { n: fx, from: 'fixed' };
}
function eatFixed(db, centre, meal) { var c = eatCentre(db, centre), n = c && c.fixed ? c.fixed[meal] : null; return c && c.meals.indexOf(meal) >= 0 && n > 0 ? n : null; }
/* the plan of the week of a kitchen (beta 1.3): the paper the kitchen writes every week, with the people planned for each meal
   and for the other places it cooks for (at Minsundu: sapa, Chinika, Ukubalula), and the food for each day. One entry for a week:
   type plan, date the Monday. days: { '0' (Monday) .. '6' (Sunday): { p: { Lunch: 120, Dinner: 40 }, o: { Ukubalula: 10 }, q: { egg: 7 }, food: 'Eggs' } } */
function eatPlan(db, centre, date) { return eatGet(db, 'plan', centre, eatMonday(date), ''); }
function eatPlanDay(db, centre, date) { var p = eatPlan(db, centre, date), w = eatWeekday(date); if (!p) return null; var d = (p.data.days || {})[String(w === 0 ? 6 : w - 1)]; return d || null; }
/* the plates of the day cooked here for other places, from the plan; nobody counts them here */
/* the size of one portion of a food, in its own unit (kg, chicken, egg): set in the settings; a chicken is cut in 10 portions (Mauro, 24/11)
   until 13/12/2026 and in 8 from 14/12/2026 (beta 1.56: Mauro, 14/12, the rule of Maria Chiara; the days already saved keep 10);
   otherwise what the plan of the day gives to one person (1.5 bags of mealie meal for 170 people = 0.22 kg). null when nothing says it */
var EAT_CHK8 = '2026-12-14';
function eatChickenPieces(date) { return date && date < EAT_CHK8 ? 10 : 8; }
function eatPortionSize(db, centre, date, id) {
  var it = eatItem(db, id); if (!it) return null;
  if (it.portion > 0) return it.portion;
  if (id === 'chk') return eatChickenPieces(date) ? 1 / eatChickenPieces(date) : 0.1;
  var day = eatPlanDay(db, centre, date), q = day && day.q ? day.q[id] : null, t = 0, k;
  if (!(q > 0)) return null;
  for (k in (day.p || {})) t += day.p[k] || 0; for (k in (day.o || {})) t += day.o[k] || 0;
  var use = it.unit === it.use ? q : (it.per > 0 ? q * it.per : null);
  return t && use != null ? Math.round(use / t * 1000) / 1000 : null;
}
/* beta 1.56 (handover of Maria Chiara, 14/12; Mauro: "il piano ordini integrato col piano settimanale"): the reference quantities of the order.
   Pork 180 g a portion in every canteen, a chicken in 8 pieces. A food with "1 portion =" written in the settings takes that number.
   The size is in the store unit of the food (kg, chickens); null for a food without a reference (eggs, beans, mealie meal: not fixed yet) */
var EAT_REF = { prk: 0.18 };
function eatRefSize(db, id, date) {
  var it = eatItem(db, id); if (!it) return null;
  if (it.portion > 0 && id !== 'egg') return it.portion;
  if (id === 'chk') return 1 / eatChickenPieces(date);
  /* beta 1.61 (Mauro, 20/12: "tra 1 uovo e 1 uovo e mezzo"): 1 egg a portion at least, in trays (the store unit) */
  if (id === 'egg') return it.per > 0 ? (it.portion > 0 ? it.portion / it.per : 1 / it.per) : null;
  return EAT_REF[id] || null;
}
/* what the reference gives for the people of one day, from the foods of the menu of that day (q): pork alone, every portion has pork; chicken
   alone, every portion has chicken; pork and chicken together (Minsundu on Tuesday and Thursday: chicken for who does not eat pork), the chickens
   of the menu stay and the pork is for the other portions. Pork to the half kg, chickens whole. { prk: kg, chk: chickens } */
function eatRefNeed(db, date, people, q) {
  var out = {}, sp = eatRefSize(db, 'prk', date), sc = eatRefSize(db, 'chk', date), hp = q && q.prk > 0 && sp, hc = q && q.chk > 0 && sc;
  if (!(people > 0)) return out;
  if (hp && hc) { out.chk = q.chk; out.prk = Math.max(0, people - q.chk / sc) * sp; }
  else if (hp) out.prk = people * sp;
  else if (hc) out.chk = people * sc;
  if (out.prk != null) out.prk = Math.ceil((out.prk - 0.05) / 0.5) * 0.5;
  if (out.chk != null) out.chk = Math.ceil(out.chk - 0.05);
  return out;
}
/* the portions a canteen usually serves on the day of the week of a date: the mean of the last counted days (4 at most) of the same day of the
   week before the date, in the last 12 weeks, school days with school days and holidays with holidays (the numbers of the two are far apart).
   No such day: the mean of all the counted days of the same kind. { n, days, wd: true when from the same day of the week }; null when nothing is counted */
function eatUsualDays(db, centre, before) {
  var out = [], d = eatAddDays(before, -84);
  for (; d < before; d = eatAddDays(d, 1)) { if (!eatCountedDay(db, centre, d).counted) continue; var u = eatDayUse(db, centre, d); if (u.base != null && !u.skipped && u.base > 0) out.push({ d: d, n: u.base, wd: eatWeekday(d), hol: !!eatHoliday(d) }); }
  return out;
}
function eatUsual(list, date) {
  var hol = !!eatHoliday(date), w = eatWeekday(date), same = [], all = [], i;
  for (i = list.length - 1; i >= 0; i--) { if (list[i].hol !== hol || list[i].d >= date) continue; if (all.length < 20) all.push(list[i].n); if (list[i].wd === w && same.length < 4) same.push(list[i].n); }
  var a = same.length ? same : all; if (!a.length) return null;
  return { n: a.reduce(function (s, x) { return s + x; }, 0) / a.length, days: a.length, wd: !!same.length };
}
/* the order of a week, from the menu of the week (one plan for what is cooked, ordered and delivered). For each food of the menu:
   menu = what the menu of the week writes; ref = what the reference gives for the people of the menu; usual = what the reference gives for the
   portions usually counted; got = what the delivery notes of the week brought (null before the week starts).
   No menu saved for the week: the last menu before it (copied: its Monday). { has, monday, copied, rows: [{ id, menu, ref, usual, got }] } */
function eatOrder(db, centre, monday, today) {
  var out = { has: false, monday: monday, copied: '', rows: [] }, plan = eatPlan(db, centre, monday), i, e, w, id;
  if (!plan) { for (i = 0; i < db.entries.length; i++) { e = db.entries[i]; if (e.type === 'plan' && e.centre === centre && !e.del && e.date < monday && (!plan || e.date > plan.date)) plan = e; } if (plan) out.copied = plan.date; }
  if (!plan) return out;
  var before = monday <= today ? monday : eatAddDays(today, 1), list = eatUsualDays(db, centre, before), by = {}, order = [];
  for (w = 0; w < 7; w++) {
    var day = (plan.data.days || {})[String(w)]; if (!day || !day.q) continue;
    var date = eatAddDays(monday, w), people = 0, k; for (k in (day.p || {})) people += day.p[k] || 0; for (k in (day.o || {})) people += day.o[k] || 0;
    var us = eatUsual(list, date), nr = eatRefNeed(db, date, people, day.q), nu = us ? eatRefNeed(db, date, us.n, day.q) : {};
    for (id in day.q) {
      if (!(day.q[id] > 0) || !eatItem(db, id)) continue;
      if (!by[id]) { by[id] = { id: id, menu: 0, ref: null, usual: null, got: null, noUsual: false }; order.push(id); }
      var r = by[id]; r.menu += day.q[id];
      if (nr[id] != null) r.ref = (r.ref || 0) + nr[id];
      if (nr[id] != null && nu[id] == null) r.noUsual = true;
      if (nu[id] != null) r.usual = (r.usual || 0) + nu[id];
    }
  }
  var notes = monday <= today ? eatNotes(db, monday, eatAddDays(monday, 6), centre) : null;
  db.items.forEach(function (it) {
    var r2 = by[it.id]; if (!r2) return;
    if (r2.noUsual) r2.usual = null; delete r2.noUsual;
    if (notes) { r2.got = 0; notes.forEach(function (n) { r2.got += eatNoteQ(n, centre)[it.id] || 0; }); r2.got = Math.round(r2.got * 1000) / 1000; }
    r2.menu = Math.round(r2.menu * 1000) / 1000; out.rows.push(r2);
  });
  out.has = out.rows.length > 0;
  return out;
}
/* A centre setting (beta 1.5): the dinner is cooked with the leftovers of lunch and its food is not in the food used.
   Off everywhere since beta 1.6 (comment of Mauro, 24/11 17:14): the sapa eats the food taken out like lunch, and the leftovers
   are the food not served after the last meal, to keep for another day. The overview can still turn it on for a centre. */
/* ---------- the store room of dry food and cleaning (beta 1.62, handover of Maria Chiara; Mauro, 20/12) ----------
   The monthly shopping (Sumaria) is kept in the store room of Minsundu and given to the other centres. The app keeps one list:
   for each item the quantity to have at the start of a month (usual) and the last count (have). To order = usual - have.
   EAT_PANTRY is the first list: the order of October 2026 (quotations 07591 and 07592 of 28/09/2026), with the quantities of that order. */
var EAT_PANTRY_CENTRE = 'MIN';
var EAT_PANTRY = [
  ['Food', 'Cooking oil 20 l', 'cans', 5], ['Food', 'Cooking oil 750 ml', 'bottles', 8], ['Food', 'Sugar', 'bales', 8], ['Food', 'Salt 50 kg', 'bags', 1],
  ['Food', 'Bisto', 'boxes', 2], ['Food', 'Royco', 'boxes', 2], ['Food', 'Tea 250 g', 'boxes', 1], ['Food', 'Rajah', 'packs', 6], ['Food', 'Flour 10 kg', 'bags', 1],
  ['Cleaning', 'Tissue', 'rolls', 50], ['Cleaning', 'Mutton cloth', 'rolls', 1], ['Cleaning', 'Boom washing powder 500 g', 'boxes', 1],
  ['Cleaning', 'Domestos', 'boxes', 1], ['Cleaning', 'Dish wash (Boom paste)', 'pieces', 10]
];
function eatPantryStart() { return EAT_PANTRY.map(function (r) { return { g: r[0], n: r[1], u: r[2], usual: r[3], have: null }; }); }
/* the last count of the store room up to a day, or null */
function eatPantry(db, upTo) {
  var best = null;
  for (var i = 0; i < db.entries.length; i++) { var e = db.entries[i]; if (e.type !== 'pantry' || e.del || e.centre !== EAT_PANTRY_CENTRE || (upTo && e.date > upTo)) continue; if (!best || e.date > best.date) best = e; }
  return best;
}
/* to order for one row: null when the usual quantity or the count is not written */
function eatPantryNeed(r) { return r && r.usual != null && r.have != null ? Math.max(0, Math.round((r.usual - r.have) * 100) / 100) : null; }
/* the rows of a count with what to order; order = the rows to buy, open = the rows that cannot be worked out */
function eatPantryState(rows) {
  var out = { rows: [], order: 0, open: 0, enough: 0 };
  (rows || []).forEach(function (r) { var n = eatPantryNeed(r); out.rows.push({ g: r.g, n: r.n, u: r.u, usual: r.usual, have: r.have, need: n }); if (n == null) out.open++; else if (n > 0) out.order++; else out.enough++; });
  return out;
}
function eatDinLeft(db, centre) { var c = eatCentre(db, centre); if (!c || c.meals.indexOf('Dinner') < 0) return false; return c.dinLeft === true; }
function eatPlanOthers(day) { var t = 0; if (day && day.o) for (var k in day.o) t += day.o[k] || 0; return t; }
/* what the photo reader read on a plan, made into the data of a plan entry: kitchen, Monday of the week, days */
function eatPlanRead(db, r) {
  r = r || {}; var WDN = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'], days = {};
  function num(x) { var v = eatNum(x); return v == null || v < 0 ? null : v; }
  (r.days || []).forEach(function (x) {
    var w = WDN.indexOf(String(x.day || '').toLowerCase().trim()); if (w < 0 && x.day) w = WDN.map(function (d) { return d.slice(0, 3); }).indexOf(String(x.day).toLowerCase().trim().slice(0, 3)); if (w < 0) return;
    var p = {}, o = {}, q = {}; if (num(x.lunch) != null) p.Lunch = Math.round(num(x.lunch)); if (num(x.dinner) != null) p.Dinner = Math.round(num(x.dinner));
    /* a place of the app keeps the name the app gives it (ukubalula -> Ukubalula) */
    (x.other_places || []).forEach(function (y) { var nm = eatText(y.place, 40), v = num(y.people), pm = nm ? eatPlaceMatch(db, nm) : '', pc = pm ? eatCentre(db, pm) : null; if (pc && pc.place) nm = pc.name; if (nm && v != null) o[nm] = Math.round(v); });
    (x.items || []).forEach(function (y) { var it = eatItem(db, String(y.item || '')), v = num(y.quantity); if (it && v != null) q[it.id] = (q[it.id] || 0) + v; });
    days[String(w)] = { p: p, o: o, q: q, food: eatText(x.food, 60) };
  });
  var c = eatPlaceMatch(db, r.kitchen), cc = c ? eatCentre(db, c) : null;
  return { clear: r.readable !== false && Object.keys(days).length > 0, centre: cc && !cc.place ? c : '', placeText: eatText(r.kitchen, 60), week: eatIsDate(r.week_start) ? eatMonday(r.week_start) : '', days: days, remark: eatText(r.remark, 200) };
}
/* the plan against what happened on one day: people planned and counted for each meal; food planned and taken out, in the unit of the item */
function eatPlanCheck(db, centre, date) {
  var day = eatPlanDay(db, centre, date), out = { day: day, people: [], food: [] }; if (!day) return out;
  var c = eatCentre(db, centre), meals = c ? c.meals : [];
  for (var i = 0; i < meals.length; i++) {
    var m = meals[i], pl = day.p && day.p[m] != null ? day.p[m] : null, fx = eatFixed(db, centre, m), pe = fx == null ? eatGet(db, 'people', centre, date, m) : null;
    var fxd = fx != null ? eatFixedDay(db, centre, date, m) : null, cnt = fx != null ? (fxd.from === 'day' ? fxd.n : null) : (pe && !pe.data.skip ? eatPlates(pe) : null);
    if (pl != null || cnt != null) out.people.push({ meal: m, plan: pl, counted: cnt, fixed: fx != null });
  }
  var b = eatGet(db, 'dbefore', centre, date, ''), bq = b ? b.data.q || {} : {}, bnc = b ? b.data.nc || {} : {}, bu = b ? b.data.u || {} : {}, bak = b ? b.data.ak || {} : {}, seen = {};
  function one(id) {
    if (seen[id] || id === 'pcs') return; seen[id] = 1; var it = eatItem(db, id); if (!it) return;
    var pq = day.q && day.q[id] != null ? day.q[id] : null, tk = b && bq[id] != null && !bnc[id] ? eatConv(it, bq[id], bu[id], bak[id]).unit : null;
    out.food.push({ id: id, plan: pq, out: tk, before: !!b, diff: pq != null && tk != null ? Math.round((tk - pq) * 1000) / 1000 : null });
  }
  for (var id in (day.q || {})) one(id);
  for (id in bq) one(id);
  /* beta 1.9: the portions cooked against the portions of the plan (all meals and the other places) */
  var pp = 0; for (var pk in (day.p || {})) pp += day.p[pk] || 0; for (pk in (day.o || {})) pp += day.o[pk] || 0;
  out.portions = { plan: pp, cooked: b && b.data.pc != null ? b.data.pc : null, why: b && b.data.pcw ? b.data.pcw : '' }; if (b && b.data.pce) out.portions.est = true;
  return out;
}
function eatPlates(p) { var t = p.data.n || 0, g = p.data.g || {}; for (var k in g) t += g[k] || 0; return t; }
function eatCanteens(db) { var o = []; for (var i = 0; i < db.centres.length; i++) if (!db.centres[i].place && !db.centres[i].off) o.push(db.centres[i]); return o; }
function eatPlaces(db) { var o = []; for (var i = 0; i < db.centres.length; i++) if (!db.centres[i].off) o.push(db.centres[i]); return o; }

/* the food rows of a meal: what the menu says, else the day's plan */
function eatMenuOf(db, centre, date, meal) {
  var m = eatGet(db, 'menu', centre, date, meal);
  if (m) return { saved: true, mm: !!m.data.mm, bread: !!m.data.bread, relish: (m.data.relish || []).slice(), veg: m.data.veg || '' };
  if (meal === 'Breakfast') return { saved: false, mm: true, bread: false, relish: [], veg: '' };
  return { saved: false, mm: true, bread: false, relish: [EAT_PLAN[eatWeekday(date)]], veg: '' };
}
function eatRows(db, centre, date, meal) {
  var m = eatMenuOf(db, centre, date, meal), rows = [];
  if (m.mm) rows.push('mm');
  if (m.bread && eatItem(db, 'brd')) rows.push('brd');
  for (var i = 0; i < m.relish.length; i++) if (eatItem(db, m.relish[i]) && rows.indexOf(m.relish[i]) < 0) rows.push(m.relish[i]);
  if (m.veg) rows.push('veg');
  return rows;
}
function eatLaterMeal(db, centre, meal) {
  var c = eatCentre(db, centre); if (!c) return '';
  var i = EAT_MEALS.indexOf(meal);
  for (var j = i + 1; j < EAT_MEALS.length; j++) if (c.meals.indexOf(EAT_MEALS[j]) >= 0) return EAT_MEALS[j];
  return '';
}

/* what one meal used. used[item] is in "use" units, usedU[item] in store units; null = not counted or size not set. */
function eatMealUse(db, centre, date, meal) {
  var out = { skipped: false, hasBefore: false, hasAfter: false, used: {}, usedU: {}, pieces: null, plates: null, kept: null, base: null, left: {}, leftU: {}, leftPieces: null };
  var p = eatGet(db, 'people', centre, date, meal); if (p) out.plates = eatPlates(p);
  var sk = eatGet(db, 'skip', centre, date, meal);
  if (sk && sk.data.on) { out.skipped = true; return out; }
  var b = eatGet(db, 'before', centre, date, meal), a = eatGet(db, 'after', centre, date, meal);
  if (!b) return out;
  out.hasBefore = true; out.hasAfter = !!a;
  var bq = b.data.q || {}, bnc = b.data.nc || {}, bu = b.data.u || {}, bak = b.data.ak || {}, aq = a ? (a.data.q || {}) : {}, anc = a ? (a.data.nc || {}) : {}, au = a ? (a.data.u || {}) : {};
  function r3(x) { return x == null ? null : Math.max(0, Math.round(x * 1000) / 1000); }
  for (var id in bq) {
    if (id === 'pcs') continue;
    var it = eatItem(db, id);
    if (!it || bnc[id] || bq[id] == null || (a && anc[id])) { out.used[id] = null; out.usedU[id] = null; continue; }
    var tb = eatConv(it, bq[id], bu[id], bak[id]), ta = eatConv(it, a && aq[id] != null ? aq[id] : 0, au[id] || bu[id], bak[id]);
    out.used[id] = tb.use == null || ta.use == null ? null : r3(tb.use - ta.use);
    out.usedU[id] = tb.unit == null || ta.unit == null ? null : r3(tb.unit - ta.unit);
    if (a) { out.left[id] = ta.use == null ? null : r3(ta.use); out.leftU[id] = ta.unit == null ? null : r3(ta.unit); }
  }
  for (id in bnc) if (bnc[id] && id !== 'pcs') { out.used[id] = null; out.usedU[id] = null; }
  if (a && aq.pcs != null && !anc.pcs) out.leftPieces = aq.pcs;
  if (bq.pcs != null && !bnc.pcs) out.pieces = Math.max(0, bq.pcs - (a && aq.pcs != null && !anc.pcs ? aq.pcs : 0));
  if (a && a.data.kept != null && !a.data.keptNc) out.kept = a.data.kept;
  if (out.plates != null) out.base = out.plates + (out.kept || 0);
  out.closed = out.hasAfter;
  return out;
}
/* ---------- the food of a whole day ---------- */
function eatLeft(db, centre) { var c = eatCentre(db, centre); return !!(c && c.left); }
/* the menu of the day: what is saved, else the weekly plan for each meal of the centre */
function eatDayMenu(db, centre, date) {
  var e = eatGet(db, 'dmenu', centre, date, ''), c = eatCentre(db, centre), meals = c ? c.meals : ['Lunch'], out = { saved: !!e, meals: {}, cook: e && e.data.cook ? e.data.cook : '' };
  for (var i = 0; i < meals.length; i++) {
    var m = meals[i], x = e && e.data.meals ? e.data.meals[m] : null;
    if (m === 'Breakfast') out.meals[m] = x ? { mm: !!x.mm, other: x.other || '' } : { mm: true, other: '' };
    else out.meals[m] = x ? { mm: !!x.mm, relish: (x.relish || []).slice(), veg: x.veg || '', other: x.other || '' } : { mm: true, relish: [EAT_PLAN[eatWeekday(date)]], veg: '', other: '' };
  }
  return out;
}
/* the food rows of the day, from its menu */
function eatDayRows(db, centre, date) {
  var mn = eatDayMenu(db, centre, date), rows = [], veg = false;
  for (var m in mn.meals) { var x = mn.meals[m]; if (x.mm && rows.indexOf('mm') < 0) rows.push('mm'); }
  for (m in mn.meals) { x = mn.meals[m]; for (var i = 0; i < (x.relish || []).length; i++) if (eatItem(db, x.relish[i]) && rows.indexOf(x.relish[i]) < 0) rows.push(x.relish[i]); if (x.veg) veg = true; }
  if (veg && eatItem(db, 'veg')) rows.push('veg');
  return rows;
}
/* what one day used. Where the leftovers are not counted, everything taken out is used. */
function eatDayUse(db, centre, date) {
  var out = { day: true, skipped: false, hasBefore: false, hasAfter: false, closed: false, used: {}, usedU: {}, pieces: null, plates: null, base: null, peopleMissing: 0 };
  var c = eatCentre(db, centre), meals = c ? c.meals : [], pday = eatPlanDay(db, centre, date), pfo = null;
  for (var i = 0; i < meals.length; i++) {
    var fx = eatFixed(db, centre, meals[i]), p = fx == null ? eatGet(db, 'people', centre, date, meals[i]) : null;
    /* a meal nobody counts: the number written on the day, or of the plan of the week, or the fixed one */
    if (fx != null) fx = eatFixedDay(db, centre, date, meals[i]).n;
    if (fx != null) out.plates = (out.plates || 0) + fx; else if (p && !p.data.skip) out.plates = (out.plates || 0) + eatPlates(p); else { out.peopleMissing++; if (p) out.peopleSkipped = (out.peopleSkipped || 0) + 1; }
    if (p && !p.data.skip && p.data.pf) for (var pfk in p.data.pf) { pfo = pfo || {}; pfo[pfk] = (pfo[pfk] || 0) + p.data.pf[pfk]; }
    /* the dinner cooked with the leftovers of lunch (Minsundu, 24/11): its plates are served, but its food is in the leftovers, not in the food used */
    if (meals[i] === 'Dinner' && fx != null && eatDinLeft(db, centre)) out.onLeft = fx;
    else if (meals[i] === 'Dinner' && fx != null) out.dinner = fx;
  }
  out.cooked = eatPlanOthers(pday);
  /* the kitchen staff who ate (beta 1.6, Mauro 24/11: always ask how many eat at the kitchen) */
  var st = eatGet(db, 'staff', centre, date, ''); out.staff = st ? st.data.n : null;
  out.base = out.plates == null ? null : out.plates + out.cooked + (out.staff || 0) - (out.onLeft || 0);
  /* the people of the plan of the day (meals and other places): planned minus who ate = the portions that should be left */
  if (pday) { var pt0 = 0, anyp = false, pk; for (pk in (pday.p || {})) { pt0 += pday.p[pk] || 0; anyp = true; } for (pk in (pday.o || {})) { pt0 += pday.o[pk] || 0; anyp = true; } out.planned = anyp ? pt0 : null; } else out.planned = null;
  out.left = {}; out.leftU = {}; out.leftPieces = null;
  var sk = eatGet(db, 'dskip', centre, date, '');
  if (sk && sk.data.on) { out.skipped = true; return out; }
  var b = eatGet(db, 'dbefore', centre, date, ''), a = eatGet(db, 'dafter', centre, date, ''), left = eatLeft(db, centre);
  if (!b) { if (sk && sk.data.before) out.skipped = true; return out; }
  if (b.data.pc != null) { out.cookedP = b.data.pc; out.cookedWhy = b.data.pcw || ''; if (b.data.pce) out.cookedEst = true; }
  out.pp = b.data.pp || null;
  /* beta 1.11 (Letizia, 26/11: not enough of one protein, they complete with another; switch protein while counting the portions): the share of each protein
     in the portions counted goes to all the portions of the day (dinner and other places too) */
  if (!out.pp && pfo) { var pft = 0, pfk2; for (pfk2 in pfo) pft += pfo[pfk2]; if (pft > 0) { out.ppShare = {}; for (pfk2 in pfo) out.ppShare[pfk2] = pfo[pfk2] / pft; } }
  if (sk && sk.data.after && left && !a) out.afterSkipped = true;
  out.hasBefore = true; out.hasAfter = !!a; out.closed = !!a || !left;
  if (!left) a = null;
  var bq = b.data.q || {}, bnc = b.data.nc || {}, bu = b.data.u || {}, bak = b.data.ak || {}, aq = a ? (a.data.q || {}) : {}, anc = a ? (a.data.nc || {}) : {}, au = a ? (a.data.u || {}) : {};
  function r3(x) { return x == null ? null : Math.max(0, Math.round(x * 1000) / 1000); }
  /* beta 1.7 (Daniela, 26/11): the leftovers are the portions remained, not the food. All the food taken out made the portions served
     plus the portions remained, so a portion = food taken out / all the portions, and the leftovers = portions left x a portion.
     At Minsundu the portions remained after lunch feed the dinner of the plan first; what is beyond is left for another day. */
  if (a && a.data.pr != null) {
    /* counted after lunch: the dinner eats from these portions, what is beyond is left; counted at the end of the day (when 'end'):
       the dinner is already eaten, all these portions are left */
    /* beta 1.43: from 2/12/2026 always at the end of the day (Mauro wrote the 6 of that day after the dinner) */
    var atEnd = a.data.when === 'end' || date >= '2026-12-02', pr = a.data.pr, din = out.dinner || 0, dinEat = atEnd ? din : Math.min(din, pr);
    out.remained = pr; out.atEnd = atEnd; out.dinnerShort = din > dinEat ? din - dinEat : 0; out.leftPortions = atEnd ? pr : pr - dinEat;
    if (out.base != null) { out.base = out.base - din + dinEat; out.plates = out.plates - din + dinEat; }
    if (atEnd && out.onLeft && out.base != null) out.base += out.onLeft;
    /* beta 1.34: the portions given away after the meals are eaten: they leave the leftovers for the portions eaten (a portion stays the same) */
    var giv = Math.min(a.data.gv || 0, out.leftPortions); if (giv > 0) { out.given = giv; out.leftPortions -= giv; if (out.base != null) out.base += giv; }
    var tot = out.base == null ? null : out.base + out.leftPortions, prf2 = a.data.prf || null, shChk = null;
    out.portions = tot;
    for (var pid in bq) {
      if (pid === 'pcs') continue;
      var pit = eatItem(db, pid);
      if (!pit || bnc[pid] || bq[pid] == null || !tot) { out.used[pid] = null; out.usedU[pid] = null; continue; }
      var ptb = eatConv(pit, bq[pid], bu[pid], bak[pid]), sh = out.leftPortions / tot;
      /* beta 1.12 (Letizia, 26/11): a food with its own portions remained (10 nshima, 6 fish, 30 pork). The dinner eats them first, like the others;
         the food left is its portions left out of all the portions of that food */
      if (prf2 && prf2[pid] != null) {
        var fEat = Math.min(din, prf2[pid]), fLeft = prf2[pid] - fEat; fLeft -= Math.min(out.given || 0, fLeft); var own2 = (out.pp && out.pp[pid] > 0) || (out.ppShare && out.ppShare[pid] > 0);
        var fBase = own2 ? eatBaseOf(out, pid) : out.base - dinEat + fEat;
        sh = fBase + fLeft > 0 ? fLeft / (fBase + fLeft) : 0;
        out.leftF = out.leftF || {}; out.leftF[pid] = fLeft; out.remF = out.remF || {}; out.remF[pid] = prf2[pid];
        if (!own2 && fBase !== out.base) { out.baseF = out.baseF || {}; out.baseF[pid] = fBase; }
        if (pid === 'chk') shChk = sh;
      }
      out.left[pid] = ptb.use == null ? null : r3(ptb.use * sh); out.leftU[pid] = ptb.unit == null ? null : r3(ptb.unit * sh);
      out.used[pid] = ptb.use == null ? null : r3(ptb.use * (1 - sh)); out.usedU[pid] = ptb.unit == null ? null : r3(ptb.unit * (1 - sh));
    }
    if (bq.pcs != null && !bnc.pcs && tot) { out.leftPieces = Math.round(bq.pcs * (shChk != null ? shChk : out.leftPortions / tot) * 10) / 10; out.pieces = bq.pcs - out.leftPieces; }
    /* beta 1.14 (Mauro, 27/11: the option was missing at Luigi, quantities not counted): the portions remained of each food are kept
       also for a food without quantities of the day (and for "Other"); only the food left of it cannot be worked out */
    for (var rk in (prf2 || {})) if (!out.remF || out.remF[rk] == null) { out.remF = out.remF || {}; out.leftF = out.leftF || {}; out.remF[rk] = prf2[rk]; out.leftF[rk] = prf2[rk] - Math.min(din, prf2[rk]); out.leftF[rk] -= Math.min(out.given || 0, out.leftF[rk]); }
    return out;
  }
  for (var id in bq) {
    if (id === 'pcs') continue;
    var it = eatItem(db, id);
    if (!it || bnc[id] || bq[id] == null || (a && anc[id])) { out.used[id] = null; out.usedU[id] = null; continue; }
    var tb = eatConv(it, bq[id], bu[id], bak[id]), ta = eatConv(it, a && aq[id] != null ? aq[id] : 0, au[id] || bu[id], bak[id]);
    out.used[id] = tb.use == null || ta.use == null ? null : r3(tb.use - ta.use);
    out.usedU[id] = tb.unit == null || ta.unit == null ? null : r3(tb.unit - ta.unit);
    if (a) { out.left[id] = ta.use == null ? null : r3(ta.use); out.leftU[id] = ta.unit == null ? null : r3(ta.unit); }
  }
  for (id in bnc) if (bnc[id] && id !== 'pcs') { out.used[id] = null; out.usedU[id] = null; }
  if (a && aq.pcs != null && !anc.pcs) out.leftPieces = aq.pcs;
  if (bq.pcs != null && !bnc.pcs) out.pieces = Math.max(0, bq.pcs - (a && aq.pcs != null && !anc.pcs ? aq.pcs : 0));
  return out;
}
/* the uses of a day for the store: the day count when there is one, else the old counts by meal */
function eatUsesOfDay(db, centre, date) {
  var d = eatDayUse(db, centre, date);
  if (d.hasBefore || d.skipped) return [d];
  var c = eatCentre(db, centre), meals = c ? c.meals : EAT_MEALS, out = [];
  for (var m = 0; m < meals.length; m++) out.push(eatMealUse(db, centre, date, meals[m]));
  return out;
}
/* beta 1.11 (Mauro, 26/11: the overview must say whether the canteens do a good job, how the management goes, whether food disappears and how much).
   One canteen in one week, for accountability. Day states: done (menu, quantities, portions and, where they are counted, leftovers), part (something
   missing), none (nothing), skip (marked as not counted), absent (nobody of the team at the centre), today (not finished yet), future.
   Portions: eaten (counted + dinner and other places of the plan + kitchen staff), plan (menu of the week), cooked, left, not accounted (cooked − eaten − left).
   Food: delivered (notes of the week), plan, taken out (daily counts), a portion, and the store: expected, counted, missing, about how many portions. */
/* beta 1.12 (Mauro, 26/11: "there is always the warning, there's too much alarm and probably it will remain all the time"). The verdict speaks
   only of what the numbers say. The canteens have no scale, so a small difference is not a finding: food short in the fridge counts above 10% of
   what passed through the store in the week (20% when counted "about"), portions not accounted above 5% of the portions cooked. Food short is
   "missing" only when every day of the week has its daily count: food cooked on a day without a count shows as short too. Days not written,
   no menu of the week, fridge not counted are gaps, not findings: verdict part (not complete) or none (nothing written), in grey. */
var EAT_TOL = { store: 0.1, about: 0.2, portions: 0.05 };
/* beta 1.55 (Mauro, 9/12: "quando calcoli le medie è importante allinearsi con il calendario zambiano degli school term"): the school holidays.
   In the holidays the special school and Nkwazi community school close (Nkwazi centre and Luigi stay open), some children of Minsundu go home,
   only a few of Mary Christine come: the meals a day of the holidays are kept apart from those of the term.
   2026-12: the centres closed in early December and open again on Mon 11 Jan 2027 (Mauro; the start day is to be confirmed).
   2027: Ministry of Education calendar 2026-2030: term 1 Mon 11 Jan - Fri 9 Apr, term 3 opens Mon 6 Sep, 30 days of holiday each time;
   the end of the holidays of April (term 2 opening) and the December closing are worked out from the 30 days: to be confirmed */
var EAT_HOLIDAYS = [
  { from: '2026-12-05', to: '2027-01-10', name: 'Christmas holidays' },
  { from: '2027-04-10', to: '2027-05-09', name: 'April holidays' },
  { from: '2027-08-07', to: '2027-09-05', name: 'August holidays' },
  { from: '2027-12-18', to: '2028-01-09', name: 'Christmas holidays' }
];
function eatHoliday(d) { for (var i = 0; i < EAT_HOLIDAYS.length; i++) if (d >= EAT_HOLIDAYS[i].from && d <= EAT_HOLIDAYS[i].to) return EAT_HOLIDAYS[i]; return null; }
/* beta 1.50 (Mauro, 8/12: "2 polli a Nkwazi", "cerchiamo di creare un modello con tutte le conoscenze statistiche"): a fridge difference is a
   finding only beyond what the measures can miss without a scale. Errors taken: each count ± half a unit or 5% (± one unit or 20% when "about"), the food taken
   out ± 5%, the delivery notes ± 2%; the difference counts when it is above 1.96 times their combined error (95%). Nkwazi 4/12: 2.19 chickens on
   20 that passed, error 1.19, limit 2.34: not a finding. */
function eatShortTol(x) {
  if (!x) return 0;
  var ce = x.about ? Math.max(1, 0.2 * (x.counted || 0)) : Math.max(0.5, 0.05 * (x.counted || 0)), cs = Math.max(0.5, 0.05 * (x.start || 0)), cu = 0.05 * (x.used || 0), ci = 0.02 * (x.inn || 0);
  return 1.96 * Math.sqrt(ce * ce + cs * cs + cu * cu + ci * ci);
}
function eatShortBig(x) { return !!x && x.diff != null && x.diff < 0 && -x.diff > eatShortTol(x); }
/* beta 1.50: food a portion at a centre (in the unit the cooks take it out), mean, spread and number of counted days in the 4 weeks before 'to'.
   With fewer than 3 days of its own, it leans on the other canteens (weight n/(n+3)). */
function eatPortionStats(db, centre, id, to) {
  var from = eatAddDays(to, -28), own = [], all = [];
  db.centres.forEach(function (c) {
    for (var d = from; d <= to; d = eatAddDays(d, 1)) {
      if (!eatCountedDay(db, c.id, d).counted) continue;
      var u = eatDayUse(db, c.id, d); if (u.base == null || u.skipped || !(u.used[id] > 0)) continue;
      var b = eatBaseOf(u, id); if (!(b > 0)) continue;
      (c.id === centre ? own : all).push(u.used[id] / b);
    }
  });
  var st = function (a) { var n = a.length, m = 0, v = 0; a.forEach(function (x) { m += x; }); m = n ? m / n : null; a.forEach(function (x) { v += (x - m) * (x - m); }); return { n: n, mean: m, sd: n > 1 ? Math.sqrt(v / (n - 1)) : null }; };
  var o = st(own), p = st(own.concat(all)); if (!p.n) return null;
  var w = o.n / (o.n + 3), mean = o.n ? w * o.mean + (1 - w) * p.mean : p.mean, sd = (o.n > 2 ? o.sd : p.sd) || mean * 0.2;
  return { mean: mean, sd: sd, n: o.n };
}
/* beta 1.50: portions eaten on a day of a centre: the count when there is one, else the mean of the counted days in the 4 weeks before (with spread) */
function eatPortionsDay(db, centre, d) {
  var cs = eatCountedDay(db, centre, d), u = eatDayUse(db, centre, d);
  if (cs.counted && u.base != null) return { mean: u.base, sd: 0, counted: true };
  var a = []; for (var x = eatAddDays(d, -28); x < d; x = eatAddDays(x, 1)) { if (!eatCountedDay(db, centre, x).counted) continue; var v = eatDayUse(db, centre, x); if (v.base != null && !v.skipped && v.base > 0) a.push(v.base); }
  if (!a.length) return null;
  var m = a.reduce(function (s, y) { return s + y; }, 0) / a.length, sd = a.length > 1 ? Math.sqrt(a.reduce(function (s, y) { return s + (y - m) * (y - m); }, 0) / (a.length - 1)) : m * 0.15;
  return { mean: m, sd: sd, counted: false };
}
function eatUnaccBig(unacc, cooked) { return !!unacc && Math.abs(unacc) > EAT_TOL.portions * (cooked || 0); }
function eatAccount(db, centre, monday, today) {
  var cen = eatCentre(db, centre), meals = cen ? cen.meals : [], left = eatLeft(db, centre), sun = eatAddDays(monday, 6);
  var out = { centre: centre, days: [], plan: !!eatGet(db, 'plan', centre, monday, ''), past: 0, done: 0, part: 0, none: 0, skip: 0, absent: 0, off: 0,
    eaten: 0, eatenDays: 0, planP: 0, cooked: 0, cookedPlan: 0, cookedDays: 0, cookedOff: [], leftP: 0, unacc: 0, unaccDays: 0, food: {}, missing: [], notes: 0, fridge: '', fridgeAbout: false, ended: sun < today };
  function fo(id) { return out.food[id] || (out.food[id] = { inn: 0, plan: 0, planDays: 0, out: 0, outDays: 0, use: 0, base: 0, expected: null, counted: undefined, diff: null, about: false }); }
  for (var i = 0; i < 7; i++) {
    var d = eatAddDays(monday, i), x = { date: d, st: 'future', eaten: null, plan: null, cooked: null, why: '', left: null, unacc: null };
    out.days.push(x); if (d > today) continue;
    var sk = eatGet(db, 'dskip', centre, d, ''), b = eatGet(db, 'dbefore', centre, d, ''), a = eatGet(db, 'dafter', centre, d, ''), dm = eatGet(db, 'dmenu', centre, d, '');
    var cs = eatCountedDay(db, centre, d), counted = cs.counted, pskip = cs.skip;
    var u = eatDayUse(db, centre, d), k = eatPlanCheck(db, centre, d), any = !!(dm || b || a || counted || pskip || (sk && (sk.data.menu || sk.data.before || sk.data.after)));
    if (sk && sk.data.on && sk.data.absent) x.st = 'absent';
    else if (sk && sk.data.on) x.st = 'skip';
    else if (dm && b && counted && (a || !left)) x.st = 'done';
    else if (d === today) x.st = 'today';
    else x.st = any ? 'part' : 'none';
    /* beta 1.54 (Mauro, 9/12: "structurally the food count won't be done on saturdays and sundays. this does not have to be checked"):
       a Saturday or Sunday with nothing written is off, not a gap; a weekend day with something written is checked as any day */
    if (x.st === 'none' && (eatWeekday(d) === 6 || eatWeekday(d) === 0)) x.st = 'off';
    if (x.st === 'off') out.off++;
    else if (d < today || x.st === 'done') { out.past++; out[x.st === 'today' ? 'part' : x.st]++; }
    if (k.day) { x.plan = k.portions.plan; }
    if (u.base != null && counted) { x.eaten = u.base; out.eaten += u.base; out.eatenDays++; if (x.plan) out.planP += x.plan; }
    if (u.cookedP != null) { x.cooked = u.cookedP; x.why = u.cookedWhy || ''; out.cooked += u.cookedP; out.cookedDays++; if (x.plan) { out.cookedPlan += x.plan; if (x.plan !== u.cookedP) out.cookedOff.push({ date: d, cooked: u.cookedP, plan: x.plan, why: x.why }); } }
    if (u.remained != null) { x.left = u.leftPortions; out.leftP += u.leftPortions; }
    if (eatUnacc(u) != null) { x.unacc = eatUnacc(u); x.unaccBig = eatUnaccBig(x.unacc, u.cookedP); if (x.unacc) { out.unacc += x.unacc; out.unaccDays++; } }
    k.food.forEach(function (f) { var y = fo(f.id); if (f.plan != null) { y.plan += f.plan; y.planDays++; } if (f.out != null) { y.out += f.out; y.outDays++; } });
    if (u.closed && u.base) for (var id in u.used) { if (u.used[id] == null) continue; var y = fo(id); y.use += u.used[id]; y.base += eatBaseOf(u, id); }
  }
  var ns = eatNotes(db, monday, sun); for (var n = 0; n < ns.length; n++) { if (!eatNoteHas(ns[n], centre)) continue; out.notes++; var q = eatNoteQ(ns[n], centre); for (var qid in q) if (q[qid] != null && eatItem(db, qid)) fo(qid).inn += q[qid]; }
  var w = eatWeekCheck(db, centre, monday, today); out.fridge = w.endDate; out.storeStart = w.startDate; out.storeDays = w.days; out.storeDaysFood = w.daysFood; out.sure = !(w.noFood || []).some(function (d) { var k = eatWeekday(d); return k !== 6 && k !== 0; });   /* beta 1.54: a weekend day without the food taken out leaves the count sure (the weekend is estimated, beta 1.50) */ out.small = 0;
  /* beta 1.50 (Mauro, 8/12: "il food missing non tiene conto di un utilizzo nel weekend"): the days of the period without the food taken out
     (weekend, a day not written) can hold portions: about the mean of the counted days. A food short is "maybe used on the days not written" when
     the portions it makes (shortfall ÷ food a portion) fit in those days, one main food for all their portions and a second for up to a quarter;
     the biggest first. Only what does not fit stays short. And a delivery note of the last day of the period, or the day before, with the
     quantity short, maybe came after the count. */
  out.maybe = []; out.late = []; out.noFood = w.noFood || [];
  var capLo = 0, capHi = 0, capMean = 0, shorts = [];
  out.noFood.forEach(function (d) { var pd = eatPortionsDay(db, centre, d); if (!pd) return; capMean += pd.mean; capHi += pd.mean + 1.645 * pd.sd; capLo += Math.max(0, pd.mean - 1.645 * pd.sd); });
  capHi *= 1.25;
  for (var sid0 in w.items) { var s0 = w.items[sid0]; if (s0.diff != null && s0.diff < 0 && eatShortBig(s0)) shorts.push(sid0); }
  var lateNotes = eatNotes(db, eatAddDays(w.to, -1), w.to).filter(function (n) { return eatNoteHas(n, centre); });
  shorts.forEach(function (sid1) {
    var miss1 = -w.items[sid1].diff;
    lateNotes.forEach(function (n) { var q = eatNoteQ(n, centre)[sid1]; if (q > 0 && Math.abs(q - miss1) <= Math.max(0.5, 0.1 * q)) { out.late.push({ id: sid1, no: n.data.no, date: n.date, n: q }); w.items[sid1].late = true; } });
  });
  shorts.map(function (sid2) { var it = eatItem(db, sid2), ps = eatPortionStats(db, centre, sid2, w.to), miss = -w.items[sid2].diff, use = it.per ? miss * it.per : miss;
      return { id: sid2, miss: miss, ps: ps, need: ps && ps.mean > 0 ? use / ps.mean : null }; })
    .filter(function (x) { return !w.items[x.id].late; })
    .sort(function (x, y) { return (y.need || 0) - (x.need || 0); })
    .forEach(function (x) {
      if (x.need == null || capHi <= 0 || x.need > capHi) return;
      capHi -= x.need; w.items[x.id].maybe = true;
      out.maybe.push({ id: x.id, n: Math.round(x.miss * 100) / 100, portions: Math.round(x.need), days: out.noFood.slice() });
    });
  for (var sid in w.items) {
    var s = w.items[sid]; if (!s.start && !s.inn && !s.used && !s.counted) continue;
    var z = fo(sid); z.expected = s.expected; z.counted = s.counted; z.diff = s.diff; z.about = s.about; if (s.about) out.fridgeAbout = true;
    z.tol = Math.round(eatShortTol(s) * 100) / 100; z.maybe = !!s.maybe; z.late = !!s.late;
    z.big = eatShortBig(s) && !s.maybe && !s.late;
    if (s.diff != null && s.diff < 0 && !z.big) out.small++;
    if (z.big) {
      var it = eatItem(db, sid), miss = -s.diff, useMiss = eatConv(it, miss, 'unit').use, per = z.base ? z.use / z.base : null;
      out.missing.push({ id: sid, n: Math.round(miss * 100) / 100, unit: it.unit, about: s.about, portions: useMiss != null && per ? Math.round(useMiss / per) : null });
    }
  }
  for (var fid in out.food) { var f2 = out.food[fid]; f2.inn = Math.round(f2.inn * 100) / 100; f2.plan = Math.round(f2.plan * 100) / 100; f2.out = Math.round(f2.out * 100) / 100; f2.per = f2.base ? f2.use / f2.base : null; }
  out.unaccBig = eatUnaccBig(out.unacc, out.cooked);
  out.verdict = out.missing.length && out.sure ? 'danger' : (out.missing.length || out.unaccBig ? 'warn' : (!out.done && !out.part && !out.eatenDays && !out.fridge ? 'none' : (out.none || out.part ? 'part' : 'ok')));
  return out;
}
/* beta 1.60 (Mauro, 20/12: "l'overview è troppo tecnica, bisogna partire da qualcosa di più semplice: uno score per canteen e uno score
   generale basato su diversi indicatori. Chi guarda deve sapere esattamente qual è il problema"; the case: Minsundu, Thu 17/12, 350 portions
   cut from 39 kg of pork for about 150 people, 132 portions left). The score of a canteen for one week, 0 to 100, from five measures of 20
   points each. A measure without data is left out and the others count for 100.
   - protein: on each day with pork, chicken or eggs, the portions they give at the reference (pork 180 g, a chicken in 8 pieces, 1 egg) against
     the portions cooked. 90% or more: full; 60% or less: nothing.
   - left: the portions left at the end of the day, as a share of the portions cooked. 10% or less: full; 40% or more: nothing.
   - unacc: the portions cooked and neither eaten nor left, as a share of the portions cooked. 5% or less: full; 25% or more: nothing.
   - fridge: the weekly stock count. Counted and nothing short: full; food short that the days not written can explain: half; food missing:
     nothing; the week is over and nobody counted: nothing. A week still open and not counted is left out.
   - data: the days complete (menu, quantities, portions, leftovers) out of the days over (weekend without data left out).
   The day measures are the mean of the days. A day with the meat 70% of the reference or less, or 30% or more of the portions left, or food
   missing in the fridge, or fewer than half of the days complete, keeps the score under 60, so a serious day is never hidden by a good week; a day that loses 3 points or more keeps it under 80.
   problems: one line for each day with a measure under full, and the week ones, the most points lost first. */
var EAT_SCORE = { protein: [0.6, 0.9, 0.7], left: [0.4, 0.1, 0.3], unacc: [0.25, 0.05] };
function eatScoreLin(x, zero, full) { return zero < full ? Math.max(0, Math.min(1, (x - zero) / (full - zero))) : Math.max(0, Math.min(1, (zero - x) / (zero - full))); }
function eatScore(db, centre, monday, today) {
  var a = eatAccount(db, centre, monday, today), out = { centre: centre, score: null, eaten: 0, parts: {}, problems: [], acc: a };
  var P = { protein: [], left: [], unacc: [] }, cap = 100, R = EAT_SCORE;
  a.days.forEach(function (x) {
    if (x.st === 'future' || x.st === 'off' || x.st === 'absent' || x.st === 'skip' || x.date > today) return;
    var u = eatDayUse(db, centre, x.date); if (u.skipped) return;
    var cooked = u.cookedP != null ? u.cookedP : (u.base != null && u.remained != null ? u.base + u.leftPortions : (u.base != null ? u.base : null));
    var p = { date: x.date, cooked: cooked, cookedWritten: u.cookedP != null, why: u.cookedWhy || '', plan: x.plan, eaten: x.eaten, left: u.remained != null ? u.leftPortions : null, unacc: x.unacc, meat: [], lost: 0, level: 'warn' };
    if (x.eaten != null) out.eaten += x.eaten;
    /* the meat: what was taken out of the store (used + left), in portions at the reference */
    var refP = 0, anyMeat = false;
    for (var id in u.usedU) {
      var size = eatRefSize(db, id, x.date); if (!(size > 0) || u.usedU[id] == null) continue;
      var outQ = u.usedU[id] + ((u.leftU || {})[id] || 0); if (!(outQ > 0)) continue;
      anyMeat = true; refP += outQ / size; p.meat.push({ id: id, out: Math.round(outQ * 100) / 100, size: size });
    }
    if (anyMeat && cooked > 0) {
      var r = refP / cooked, s = eatScoreLin(r, R.protein[0], R.protein[1]); P.protein.push(s);
      p.ratio = r; p.refP = Math.round(refP);
      if (p.meat.length === 1) p.per = p.meat[0].out / cooked;
      if (s < 1) { p.lost += 20 * (1 - s); p.protein = true; }
      if (r <= R.protein[2]) { p.level = 'danger'; cap = Math.min(cap, 59); }
    }
    if (p.left != null && cooked > 0) {
      var l = p.left / cooked, s2 = eatScoreLin(l, R.left[0], R.left[1]); P.left.push(s2); p.leftPct = l;
      if (s2 < 1) { p.lost += 20 * (1 - s2); p.leftBad = true; }
      if (l >= R.left[2]) { p.level = 'danger'; cap = Math.min(cap, 59); }
    }
    if (x.unacc != null && cooked > 0) {
      var na = Math.abs(x.unacc) / cooked, s3 = eatScoreLin(na, R.unacc[0], R.unacc[1]); P.unacc.push(s3);
      if (s3 < 1) { p.lost += 20 * (1 - s3); p.unaccBad = true; }
    }
    /* a day that loses less than 3 points is noise of the counts: in the score, not in the list */
    if (p.lost >= 3 || p.level === 'danger') { out.problems.push(p); cap = Math.min(cap, p.level === 'danger' ? 59 : 79); }
  });
  var mean = function (l) { return l.length ? l.reduce(function (s, y) { return s + y; }, 0) / l.length : null; };
  out.parts.protein = mean(P.protein); out.parts.left = mean(P.left); out.parts.unacc = mean(P.unacc);
  /* the fridge */
  if (a.fridge) {
    var sure = a.missing.length && a.sure;
    out.parts.fridge = sure ? 0 : (a.missing.length ? 0.5 : 1);
    if (a.missing.length) { out.problems.push({ week: 'fridge', missing: a.missing, sure: !!a.sure, date: a.fridge, lost: 20 * (1 - out.parts.fridge), level: sure ? 'danger' : 'warn' }); cap = Math.min(cap, sure ? 59 : 79); }
  } else if (a.ended) { out.parts.fridge = 0; out.problems.push({ week: 'nofridge', lost: 20, level: 'warn' }); cap = Math.min(cap, 79); }
  /* the data */
  if (a.past) {
    out.parts.data = a.done / a.past;
    if (a.done < a.past) {
      var gaps = a.days.filter(function (x) { return (x.st === 'none' || x.st === 'part') && x.date < today; }).map(function (x) { return x.date; });
      /* more than half of the days not complete: the week cannot be judged on the few days written */
      if (gaps.length) { var half = out.parts.data < 0.5; out.problems.push({ week: 'data', days: gaps, done: a.done, past: a.past, lost: 20 * (1 - out.parts.data), level: half ? 'danger' : 'warn' }); cap = Math.min(cap, half ? 59 : 79); }
    }
  }
  var got = 0, n = 0; for (var k in out.parts) if (out.parts[k] != null) { got += out.parts[k]; n++; }
  if (!n || (!a.done && !a.part && !a.eatenDays && !a.fridge)) { out.score = null; out.problems = []; return out; }
  out.score = Math.min(cap, Math.round(100 * got / n));
  out.level = out.score >= 80 ? 'ok' : (out.score >= 60 ? 'warn' : 'danger');
  out.problems.sort(function (x, y) { return (x.level === 'danger' ? 0 : 1) - (y.level === 'danger' ? 0 : 1) || y.lost - x.lost; });
  return out;
}
/* the score of all the canteens: the mean of their scores, each weighed by the portions it served that week (a canteen with no portions counted
   weighs as the smallest one); null when no canteen has a score */
function eatScoreAll(list) {
  var w = 0, s = 0, has = list.filter(function (x) { return x.score != null; });
  if (!has.length) return null;
  var min = Math.max(1, Math.min.apply(null, has.map(function (x) { return x.eaten || Infinity; }).concat([Infinity])) === Infinity ? 1 : Math.min.apply(null, has.map(function (x) { return x.eaten || Infinity; })));
  has.forEach(function (x) { var k = x.eaten || min; w += k; s += k * x.score; });
  var sc = Math.round(s / w);
  return { score: sc, level: sc >= 80 ? 'ok' : (sc >= 60 ? 'warn' : 'danger'), n: has.length };
}
/* beta 1.50 (Mauro, 8/12: "overview più generale: come le canteen gestiscono gli avanzi, media di pasti al giorno e picchi, percentuale di utilizzo
   del cibo ordinato"): one canteen since its first count, all weeks together.
   meals: the counted days, mean, spread, lowest and highest, and the mean of each weekday (Sun..Sat);
   left: portions cooked, left at the end, not accounted, on the days with the three written;
   food: from the first fridge count to the last: in = start + delivered, traced = taken out + counted at the end, maybe = could be the days
   without the food written (as in eatAccount), and the rest not traced. */
function eatOverall(db, centre, today) {
  var out = { first: '', last: '', meals: { n: 0, mean: null, sd: null, min: null, max: null, minDay: '', maxDay: '', wd: [], hol: { n: 0, mean: null, sd: null, min: null, max: null, minDay: '', maxDay: '', wd: [] } }, left: { days: 0, cooked: 0, left: 0, unacc: 0, list: [] }, leftBy: { sch: { days: 0, cooked: 0, left: 0, unacc: 0, list: [] }, hol: { days: 0, cooked: 0, left: 0, unacc: 0, list: [] } }, food: {}, store: null, foodBy: { sch: null, hol: null } };
  var days = [], i, e, d;
  for (i = 0; i < db.entries.length; i++) { e = db.entries[i]; if (!e.del && e.centre === centre && (!out.first || e.date < out.first)) out.first = e.date; }
  if (!out.first) return out;
  /* beta 1.57 (Mauro, 14/12, comment on "All the weeks together": "dividiamolo in due colonne Holidays | school days"; "e molto diverso,
     dati e programmazione, nei giorni di holiday"): the school days and the holidays apart, each with the same numbers.
     meals = the school days (as before), meals.hol = the holidays; leftBy.sch and leftBy.hol = the leftovers of each (left = both) */
  var hdays = [];
  for (d = out.first; d <= today; d = eatAddDays(d, 1)) {
    if (!eatCountedDay(db, centre, d).counted) continue;
    var u = eatDayUse(db, centre, d); if (u.base == null || u.skipped || !(u.base > 0)) continue;
    var isHol = !!eatHoliday(d), na = eatUnacc(u);
    if (na != null) {
      out.left.days++; out.left.cooked += u.cookedP; out.left.left += u.leftPortions; out.left.unacc += na; if (na) out.left.list.push({ d: d, n: na, cooked: u.cookedP });
      var l2 = out.leftBy[isHol ? 'hol' : 'sch']; l2.days++; l2.cooked += u.cookedP; l2.left += u.leftPortions; l2.unacc += na; if (na) l2.list.push({ d: d, n: na, cooked: u.cookedP });
    }
    (isHol ? hdays : days).push({ d: d, n: u.base });
  }
  var stat = function (m, list) {
    m.n = list.length; if (!m.n) return;
    var wd = [[], [], [], [], [], [], []];
    m.mean = list.reduce(function (s2, x) { return s2 + x.n; }, 0) / m.n;
    m.sd = m.n > 1 ? Math.sqrt(list.reduce(function (s2, x) { return s2 + (x.n - m.mean) * (x.n - m.mean); }, 0) / (m.n - 1)) : 0;
    list.forEach(function (x) { wd[eatWeekday(x.d)].push(x.n); if (m.min == null || x.n < m.min) { m.min = x.n; m.minDay = x.d; } if (m.max == null || x.n > m.max) { m.max = x.n; m.maxDay = x.d; } });
    m.wd = wd.map(function (a) { return a.length ? { n: a.length, mean: a.reduce(function (s2, x) { return s2 + x; }, 0) / a.length } : null; });
  };
  stat(out.meals, days); stat(out.meals.hol, hdays);
  /* the store between two fridge counts: the first and the last of the canteen, and (beta 1.57) of its last school days and its last holidays */
  var cs = [];
  var anyQ = function (x) { for (var k in (x.data.q || {})) if (x.data.q[k] != null && !(x.data.nc || {})[k]) return true; return false; };
  for (i = 0; i < db.entries.length; i++) { e = db.entries[i]; if (!e.del && e.centre === centre && (e.type === 'endweek' || e.type === 'startweek') && anyQ(e)) cs.push({ e: e, k: eatCountKey(e, db), st: eatCountAtStart(db, e) }); }
  cs.sort(function (x, y) { return x.k < y.k ? -1 : (x.k > y.k ? 1 : 0); });
  /* the first day after a count, and the last day before it */
  cs.forEach(function (x) { x.from = x.st ? x.e.date : eatAddDays(x.e.date, 1); x.to = x.st ? eatAddDays(x.e.date, -1) : x.e.date; });
  var calc = function (a0, b0) {
    var from = a0.from, to = b0.to, food = {}, d2;
    if (to < from) return null;
    var st = { from: from, to: to, startDate: a0.e.date, endDate: b0.e.date, noFood: [] };
    db.items.forEach(function (it) { if (!it.stock) return; var q0 = a0.e.data.q || {}, q1 = b0.e.data.q || {};
      food[it.id] = { start: (a0.e.data.nc || {})[it.id] ? null : (q0[it.id] || 0), inn: 0, used: 0, end: (b0.e.data.nc || {})[it.id] ? null : (q1[it.id] || 0), usedOk: true, maybe: 0 }; });
    var ns = eatNotes(db, from, to); ns.forEach(function (n) { if (!eatNoteHas(n, centre)) return; var q = eatNoteQ(n, centre); for (var k in q) if (food[k] && q[k] > 0) food[k].inn += q[k]; });
    for (d2 = from; d2 <= to; d2 = eatAddDays(d2, 1)) {
      var uses = eatUsesOfDay(db, centre, d2), any = false;
      uses.forEach(function (x) { if (!x.hasBefore) return; any = true; for (var id in food) { if (!(id in x.used)) continue; if (x.usedU[id] == null) { food[id].usedOk = false; continue; } food[id].used += x.usedU[id]; } });
      if (!any) st.noFood.push(d2);
    }
    /* what the days without food written can hold, given to the foods not traced, the biggest first (as in eatAccount) */
    var cap = 0; st.noFood.forEach(function (x) { var pd = eatPortionsDay(db, centre, x); if (pd) cap += pd.mean + 1.645 * pd.sd; }); cap *= 1.25;
    var gaps = [], fid, f;
    for (fid in food) {
      f = food[fid]; var it2 = eatItem(db, fid); f.inn = Math.round(f.inn * 100) / 100; f.used = Math.round(f.used * 100) / 100;
      f.total = f.start == null ? null : f.start + f.inn; f.traced = f.end == null || !f.usedOk ? null : f.used + f.end;
      f.gap = f.total == null || f.traced == null ? null : Math.round((f.total - f.traced) * 100) / 100;
      if (f.gap > 0) { var ps = eatPortionStats(db, centre, fid, to); if (ps && ps.mean > 0) gaps.push({ id: fid, need: (it2.per ? f.gap * it2.per : f.gap) / ps.mean }); }
    }
    gaps.sort(function (x, y) { return y.need - x.need; }).forEach(function (g) { if (g.need <= cap) { cap -= g.need; food[g.id].maybe = food[g.id].gap; } });
    for (fid in food) { f = food[fid]; f.pct = f.total > 0 && f.traced != null ? Math.min(100, Math.round(100 * f.traced / f.total)) : null; f.pctMaybe = f.total > 0 && f.traced != null ? Math.min(100, Math.round(100 * (f.traced + f.maybe) / f.total)) : null; }
    return { store: st, food: food };
  };
  if (cs.length >= 2) { var all = calc(cs[0], cs[cs.length - 1]); if (all) { out.store = all.store; out.food = all.food; } }
  /* beta 1.57: the food traced in the school days and in the holidays apart. Each stretch between two counts in a row belongs to the kind of
     most of its days from Monday to Friday (a week counted on Monday 7/12 after school closed on Friday 4/12 is a school week); the food
     traced of a kind runs over its last stretches in a row */
  var kinds = [];
  for (i = 0; i + 1 < cs.length; i++) {
    var nh = 0, nsd = 0;
    for (d = cs[i].from; d <= cs[i + 1].to; d = eatAddDays(d, 1)) { var wk = eatWeekday(d); if (wk === 0 || wk === 6) continue; if (eatHoliday(d)) nh++; else nsd++; }
    kinds.push(nh + nsd === 0 ? (eatHoliday(cs[i].from) ? 'hol' : 'sch') : (nh > nsd ? 'hol' : 'sch'));
  }
  ['sch', 'hol'].forEach(function (kind) {
    var end = kinds.lastIndexOf(kind); if (end < 0) return;
    var start = end; while (start > 0 && kinds[start - 1] === kind) start--;
    out.foodBy[kind] = calc(cs[start], cs[end + 1]);
  });
  return out;
}
/* beta 1.51 (Mauro, 8/12: "grafici chiarissimi, collegali all'overview con una nuova home: deve essere facilissimo prendere una decisione"):
   what the Home and the Charts sheet of the Excel show, for each canteen: eatOverall (all the weeks together) and the meals a day week by week
   (the same days as eatOverall: a day with portions counted, up to today). weeks: the Mondays from the first week with data */
function eatSummary(db, ids, today) {
  var out = { weeks: [], c: {} }, first = '';
  ids.forEach(function (id) { var o = eatOverall(db, id, today); out.c[id] = { o: o, wk: {} }; if (o.meals.n && (!first || o.first < first)) first = o.first; });
  if (!first) return out;
  for (var w = eatMonday(first); w <= eatMonday(today); w = eatAddDays(w, 7)) out.weeks.push(w);
  ids.forEach(function (id) {
    out.weeks.forEach(function (w) {
      var s = 0, n = 0;
      for (var d = w; d <= eatAddDays(w, 6) && d <= today; d = eatAddDays(d, 1)) {
        if (!eatCountedDay(db, id, d).counted) continue;
        var u = eatDayUse(db, id, d); if (u.base == null || u.skipped || !(u.base > 0)) continue; s += u.base; n++;
      }
      out.c[id].wk[w] = n ? { mean: s / n, n: n } : null;
    });
  });
  /* the weeks before any canteen counted a day are left out */
  while (out.weeks.length && ids.every(function (id) { return !out.c[id].wk[out.weeks[0]]; })) out.weeks.shift();
  return out;
}
/* per plate needs the quantities after and the people count */
function eatPerPlate(use, id) {
  if (!use.closed || use.base == null || use.base <= 0 || use.used[id] == null) return null;
  return use.used[id] / eatBaseOf(use, id);
}
/* beta 1.10: the portions that ate one food. A food written with its own portions (pork for most, chicken for some) is shared by those portions only;
   the food taken out and the food left do not change, because the portions left are taken in the same share. pcs = the pieces of the chicken */
/* a day with portions counted at a centre: a meal counted by tapping (done, or some plates), not a meal taken from the menu of the week.
   skip: a meal marked not counted */
function eatCountedDay(db, centre, d) {
  var c = eatCentre(db, centre), meals = c ? c.meals : [], out = { counted: false, skip: false };
  for (var m = 0; m < meals.length; m++) { if (eatFixed(db, centre, meals[m]) != null) continue; var pe = eatGet(db, 'people', centre, d, meals[m]); if (pe && pe.data.skip) out.skip = true; else if (pe && (pe.data.done || eatPlates(pe) > 0)) out.counted = true; }
  return out;
}
/* beta 1.47 (Mauro, 7/12: "automatizzare la prevedibilità delle letture attraverso la conoscenza che man mano acquisisci"): what the
   delivery notes saved so far teach the photo reader and the office.
   eatNoteUsual: the quantities of one food on the last notes of a place (at most 12): { n, lo, hi }.
   eatNoteOdd: the quantities of a note well above the usual ones (more than 1.5 times the highest of at least 3 notes). Only above: in the
   holidays (Christmas, schools closed until 11 January) the deliveries get smaller, and smaller is no mistake.
   eatReaderLessons: the corrections of the office to the readings (date, place, number, food, quantity), the most frequent first.
   eatReaderKnow: both, as text for the prompt of the reader. */
function eatNoteUsual(db, centre, id, skipNo) {
  var vs = [];
  for (var i = db.entries.length - 1; i >= 0 && vs.length < 12; i--) { var e = db.entries[i];
    if (e.del || e.type !== 'note' || eatIsGift(e) || e.data.off || e.centre !== centre || e.data.no === skipNo || !(e.data.q && e.data.q[id] > 0)) continue; vs.push(e.data.q[id]); }
  if (!vs.length) return { n: 0, lo: null, hi: null };
  return { n: vs.length, lo: Math.min.apply(null, vs), hi: Math.max.apply(null, vs) };
}
function eatNoteOdd(db, centre, q, skipNo) {
  var out = [];
  for (var k in (q || {})) { var v = eatNum(q[k]); if (!(v > 0)) continue; var u = eatNoteUsual(db, centre, k, skipNo); if (u.n >= 3 && v > u.hi * 1.5) out.push({ id: k, v: v, lo: u.lo, hi: u.hi, n: u.n }); }
  return out;
}
function eatReaderLessons(db) {
  var c = {}, ord = [], add = function (k) { if (!c[k]) { c[k] = 0; ord.push(k); } c[k]++; }, sd = function (d) { return d.slice(8, 10) + '/' + d.slice(5, 7); };
  for (var i = db.entries.length - 1; i >= 0; i--) { var e = db.entries[i], r = e.data && e.data.read;
    if (e.del || e.type !== 'note' || !r) continue;
    if (r.date && r.date !== e.date) {
      var a = r.date.slice(8, 10), b = e.date.slice(8, 10);
      if (r.date.slice(0, 8) === e.date.slice(0, 8) && (a[0] === b[0]) !== (a[1] === b[1])) add('a day written ' + b + ' was read as ' + a);
      else if (r.date.slice(5, 7) === e.date.slice(8, 10) && r.date.slice(8, 10) === e.date.slice(5, 7)) add('a date written ' + sd(e.date) + ' was read with the day and the month swapped');
      else add('a date written ' + sd(e.date) + ' was read as ' + sd(r.date));
    }
    if (r.centre && r.centre !== e.centre) { var cr = eatCentre(db, r.centre), ce = eatCentre(db, e.centre); add('a note for ' + (ce ? ce.name : e.centre) + ' was read as for ' + (cr ? cr.name : r.centre)); }
    if (r.no && r.no !== e.data.no) add('a red number ' + e.data.no + ' was read as ' + r.no);
    var q = e.data.q || {}, rq = r.q || {};
    for (var k in rq) { var it = eatItem(db, k); if (!it) continue;
      if (!(q[k] > 0)) { var real = Object.keys(q).filter(function (x) { return !(rq[x] > 0); }).map(function (x) { var t = eatItem(db, x); return t ? t.name : x; });
        if (real.length) add(it.name + ' was read where the note says ' + real.join(', ')); }
      else if (rq[k] !== q[k]) add(it.name + ' ' + q[k] + ' ' + it.unit + ' was read as ' + rq[k]);
    }
  }
  return ord.sort(function (x, y) { return c[y] - c[x]; }).slice(0, 15).map(function (k) { return k + (c[k] > 1 ? ' (' + c[k] + ' times)' : ''); });
}
/* beta 1.47 (Mauro, 7/12: "rendiamolo proprio machine learning continuo"): the reader is measured on every note saved from a photo,
   and the photos it read wrong come back to it as examples with the right answer.
   eatReaderStats: on the last notes (at most 30), for each field, how often the reader was right: { n, f: { no, date, centre, food, qty: { ok, n } } }.
   A field the reader left empty counts as wrong when the note has it.
   eatReaderExamples: the photos of the last notes the reader got wrong (at most k, not the photo being read, saved before 'before'),
   each with all the notes saved from it: [{ photo, notes: [{ no, date, place, items }] }] */
function eatReaderStats(db, last) {
  var f = { no: { ok: 0, n: 0 }, date: { ok: 0, n: 0 }, centre: { ok: 0, n: 0 }, food: { ok: 0, n: 0 }, qty: { ok: 0, n: 0 } }, n = 0, mark = function (k, ok) { f[k].n++; if (ok) f[k].ok++; };
  for (var i = db.entries.length - 1; i >= 0 && n < (last || 30); i--) { var e = db.entries[i], r = e.data && e.data.read;
    if (e.del || e.type !== 'note' || e.data.off || !r) continue; n++;
    mark('no', r.no === e.data.no); mark('date', r.date === e.date); mark('centre', r.centre === e.centre);
    var q = e.data.q || {}, rq = r.q || {}, ks = Object.keys(q).sort(), rks = Object.keys(rq).filter(function (k) { return rq[k] > 0; }).sort();
    mark('food', ks.join() === rks.join());
    ks.forEach(function (k) { if (rq[k] > 0) mark('qty', rq[k] === q[k]); });
  }
  return { n: n, f: f };
}
function eatReaderWrong(e) {
  var r = e.data.read; if (!r) return false;
  if (r.no !== e.data.no || r.date !== e.date || r.centre !== e.centre) return true;
  var q = e.data.q || {}, rq = r.q || {}, k;
  for (k in q) if (rq[k] !== q[k]) return true;
  for (k in rq) if (rq[k] > 0 && !(q[k] > 0)) return true;
  return false;
}
function eatReaderExamples(db, k, skipPhoto, before) {
  var out = [], seen = {};
  for (var i = db.entries.length - 1; i >= 0 && out.length < (k || 2); i--) { var e = db.entries[i], ph = e.data && e.data.photo;
    if (e.del || e.type !== 'note' || e.data.off || !ph || ph === skipPhoto || seen[ph] || (before && e.at >= before) || !eatReaderWrong(e)) continue;
    seen[ph] = true;
    var notes = db.entries.filter(function (x) { return !x.del && x.type === 'note' && !x.data.off && x.data.photo === ph; }).map(function (x) {
      var c = eatCentre(db, x.centre), items = Object.keys(x.data.q || {}).map(function (id) { var it = eatItem(db, id); return { item: id, name: it ? it.name : id, quantity: x.data.q[id], unit: it ? it.unit : '' }; });
      return { note_number: x.data.no, date: x.date, place: c ? c.name : x.centre, items: items };
    });
    out.push({ photo: ph, notes: notes });
  }
  return out;
}
function eatReaderKnow(db) {
  var places = eatPlaces(db).map(function (pl) {
    var foods = db.items.filter(function (it) { return it.stock; }).map(function (it) { var u = eatNoteUsual(db, pl.id, it.id); return u.n ? it.name.toLowerCase() + ' ' + (u.lo === u.hi ? u.lo : u.lo + ' to ' + u.hi) + ' ' + it.unit : ''; }).filter(Boolean);
    var who = [];
    for (var i = db.entries.length - 1; i >= 0 && who.length < 4; i--) { var e = db.entries[i]; var rv = String(e.data.recv || '').trim(), rk = rv.toLowerCase(); if (!e.del && e.type === 'note' && !eatIsGift(e) && e.centre === pl.id && rv && who.map(function (w) { return w.toLowerCase(); }).indexOf(rk) < 0) who.push(rv.charAt(0).toUpperCase() + rv.slice(1).toLowerCase()); }
    return foods.length ? pl.name + ': ' + foods.join(', ') + (who.length ? ' (received by ' + who.join(', ') + ')' : '') : '';
  }).filter(Boolean);
  var ls = eatReaderLessons(db), out = '';
  if (places.length) out += 'What the last notes of each place carried, as a guide only (a quantity can be smaller, for example in the holidays): ' + places.join('; ') + '. ';
  if (ls.length) out += 'Mistakes of earlier readings, corrected by the office: ' + ls.join('; ') + '. Do not repeat them. ';
  return out;
}
/* beta 1.47 (Mauro, 7/12: "non si fa il conteggio sabato e domenica: cerchiamo di capire all'incirca quanti pasti"): on a day with food
   taken out and no portions counted, about how many meals: the pieces the cook wrote (less the portions left), else each relish taken out
   divided by the amount a portion ate in the 4 weeks before (eggs, pork, chicken...). null when nothing tells it.
   { n, from: 'pieces' | 'food', by: [{ id, v, per, n }] } */
function eatGuessMeals(db, centre, d) {
  if (eatCountedDay(db, centre, d).counted) return null;
  var u = eatDayUse(db, centre, d);
  if (u.cookedP != null && u.cookedP > 0) return { n: Math.max(0, Math.round(u.cookedP - (u.leftPortions || 0))), from: 'pieces', by: [] };
  var us = eatUsage(db, centre, eatAddDays(d, -28), eatAddDays(d, -1)), by = [], n = 0;
  Object.keys(u.used || {}).forEach(function (k) {
    var it = eatItem(db, k), f = us.food[k]; if (!it || !it.relish || !(u.used[k] > 0) || !f || !(f.v > 0) || !(f.p > 0)) return;
    var per = f.v / f.p, m = Math.round(u.used[k] / per); by.push({ id: k, v: u.used[k], per: Math.round(per * 1000) / 1000, n: m }); n += m;
  });
  return by.length ? { n: n, from: 'food', by: by } : null;
}
/* portions cooked and not accounted for (cooked − eaten − left), or null when one of the three is not written */
function eatUnacc(u) { return u.cookedP != null && u.remained != null && u.base != null ? u.cookedP - u.base - u.leftPortions : null; }
/* beta 1.21/1.22: what the counts say at a centre from one day to another (the overview, Mauro 1/12). On the days with portions counted:
   the portions eaten; the portions cooked, left and not accounted (days with all three written); for each food, the food used and the
   portions that ate it (food: { id: { v, p, d } }). A day with two proteins and the portions of each not counted (Nkwazi 26/11: pork and
   chicken) gives no figure for either protein: the portions that ate each are not known. */
function eatUsage(db, centre, from, to) {
  var out = { days: 0, eaten: 0, cooked: 0, left: 0, unacc: 0, food: {} };
  for (var d = from; d <= to; d = eatAddDays(d, 1)) {
    if (!eatCountedDay(db, centre, d).counted) continue;
    var u = eatDayUse(db, centre, d); if (u.base == null || u.skipped) continue;
    out.days++; out.eaten += u.base;
    var na = eatUnacc(u); if (na != null) { out.cooked += u.cookedP; out.left += u.leftPortions; out.unacc += na; }
    var rel = Object.keys(u.used).filter(function (k) { var it = eatItem(db, k); return it && it.relish && u.used[k] > 0; });
    for (var k in u.used) {
      var v = u.used[k], b = eatBaseOf(u, k);
      if (v == null || !(v > 0) || !(b > 0) || !eatItem(db, k)) continue;
      if (rel.length > 1 && rel.indexOf(k) >= 0 && b === u.base) continue;
      var a = out.food[k] = out.food[k] || { v: 0, p: 0, d: 0 }; a.v += v; a.p += b; a.d++;
    }
  }
  return out;
}
function eatBaseOf(use, id) {
  var k = id === 'pcs' ? 'chk' : id;
  if (use.pp && use.pp[k] > 0) return use.pp[k];
  if (use.ppShare && use.ppShare[k] > 0 && use.base) return Math.max(1, Math.round(use.base * use.ppShare[k]));
  if (use.baseF && use.baseF[k] != null) return use.baseF[k];
  return use.base;
}

/* stock of one centre. A count at the start of a day (startweek) comes before that day's deliveries and meals;
   a count at the end of a day (endweek) comes after them. atStart: the stock in the morning of upTo, before its count. */
/* beta 1.50 (Mauro, 8/12: "quando fai l'ordine, il cibo non arriva immediatamente"): a fridge count made in the morning, before the deliveries
   and the cooking of its day, is the stock at the start of that day. Said in the count (data.when 'start' or 'end'); for the counts without it,
   seen from the notes of the same day: the fridge holds less than half of what they bring, so they came after the count (Minsundu 30/11:
   0.5 chickens counted, 22 delivered that day and cooked the next) */
function eatCountAtStart(db, e) {
  if (!e) return false; if (e.type === 'startweek') return true; if (e.type !== 'endweek') return false;
  if (e.data.when === 'start') return true; if (e.data.when === 'end') return false;
  var before = 0, after = 0;
  for (var i = 0; i < db.entries.length; i++) { var n = db.entries[i]; if (n.del || n.type !== 'note' || n.data.off || n.date !== e.date || !eatNoteHas(n, e.centre)) continue;
    var q = eatNoteQ(n, e.centre); for (var k in q) { if (!(q[k] > 0) || !e.data.q || e.data.q[k] == null || (e.data.nc && e.data.nc[k])) continue; if (e.data.q[k] < q[k] * 0.5) before++; else after++; } }
  return before > 0 && before >= after;
}
function eatCountKey(e, db) { return e.type === 'startweek' ? e.date + '|0' : (e.type === 'endweek' ? e.date + (db && eatCountAtStart(db, e) ? '|0' : '|2') : ''); }
function eatStock(db, centre, upTo, atStart) {
  var lim = upTo + (atStart ? '|0' : '|2'), last = null, lastK = '', i, e, k;
  for (i = 0; i < db.entries.length; i++) {
    e = db.entries[i];
    if (e.del || e.centre !== centre) continue;
    k = eatCountKey(e, db); if (!k || k >= lim) continue;
    if (!last || k > lastK) { last = e; lastK = k; }
  }
  var first, lastDay = atStart ? eatAddDays(upTo, -1) : upTo, out = {}, items = db.items;
  var lastStart = eatCountAtStart(db, last);
  if (last) first = lastStart ? last.date : eatAddDays(last.date, 1);
  else { first = upTo; for (i = 0; i < db.entries.length; i++) { e = db.entries[i]; if (!e.del && e.centre === centre && e.date < first) first = e.date; } }
  for (i = 0; i < items.length; i++) {
    var it = items[i]; if (!it.stock) continue;
    var start = last ? (last.data.nc && last.data.nc[it.id] ? null : (last.data.q[it.id] != null ? last.data.q[it.id] : 0)) : 0;
    out[it.id] = { start: start, startDate: last ? last.date : '', startKind: last ? (lastStart ? 'start' : 'end') : '', inn: 0, used: 0, usedOk: true, expected: null };
  }
  for (i = 0; i < db.entries.length; i++) {
    e = db.entries[i];
    if (e.del || e.date < first || e.date > lastDay) continue;
    var id, nq = e.type === 'received' && e.centre === centre ? e.data.q : (e.type === 'note' && !e.data.off && eatNoteHas(e, centre) ? eatNoteQ(e, centre) : null);
    if (nq) for (id in nq) if (out[id] && nq[id] != null) out[id].inn += nq[id];
  }
  for (var d = first, guard = 0; d <= lastDay && guard < 400; d = eatAddDays(d, 1), guard++) {
    var uses = eatUsesOfDay(db, centre, d);
    for (var m = 0; m < uses.length; m++) {
      var u = uses[m];
      if (!u.hasBefore) continue;
      for (id in out) {
        if (!(id in u.used)) continue;
        if (u.usedU[id] == null) { out[id].usedOk = false; continue; }
        out[id].used += u.usedU[id];
      }
    }
  }
  for (id in out) {
    var s = out[id]; s.used = Math.round(s.used * 100) / 100; s.inn = Math.round(s.inn * 100) / 100;
    s.expected = s.start == null || !s.usedOk ? null : Math.round((s.start + s.inn - s.used) * 100) / 100;
  }
  return out;
}
/* the count of a week: the first start count, the last end count */
function eatWeekCount(db, centre, monday, type) {
  var sun = eatAddDays(monday, 6), hit = null;
  for (var i = 0; i < db.entries.length; i++) {
    var e = db.entries[i];
    if (e.del || e.type !== type || e.centre !== centre || e.date < monday || e.date > sun) continue;
    if (!hit || (type === 'startweek' ? e.date < hit.date : e.date > hit.date)) hit = e;
  }
  return hit;
}
/* the store of one centre in one week, to compare what should be there with what is there:
   start (the stock in the morning of Monday, carried from the last count; or a count at the start of this week on the old sheets)
   + delivered − cooked (from the daily counts) = expected; next to it the count at the end of the week, and the difference.
   Without a count at the end of the week it runs to today (Sunday at most). */
function eatWeekCheck(db, centre, monday, today) {
  /* beta 1.50: a count made in the morning (eatCountAtStart) starts the week it is in, and ends the week before when it is a Monday:
     the counts of Monday morning close the week that ended on Sunday */
  var sun = eatAddDays(monday, 6), nextMon = eatAddDays(monday, 7), cs = [], sw = null, end = null;
  for (var ci = 0; ci < db.entries.length; ci++) { var ce = db.entries[ci]; if (ce.del || ce.centre !== centre || (ce.type !== 'endweek' && ce.type !== 'startweek') || ce.date < monday || ce.date > nextMon) continue;
    cs.push({ e: ce, k: eatCountKey(ce, db), st: eatCountAtStart(db, ce) }); }
  cs.sort(function (x, y) { return x.k < y.k ? -1 : (x.k > y.k ? 1 : 0); });
  for (ci = 0; ci < cs.length; ci++) if (cs[ci].st && cs[ci].e.date <= sun) { sw = cs[ci]; break; }
  for (ci = cs.length - 1; ci >= 0; ci--) { var cc = cs[ci]; if (sw && cc.k <= sw.k) break; if ((!cc.st && cc.e.date <= sun) || (cc.st && cc.e.date > monday)) { end = cc; break; } }
  var endStart = !!(end && end.st); sw = sw ? sw.e : null; end = end ? end.e : null;
  var to = end ? (endStart ? eatAddDays(end.date, -1) : end.date) : (sun < today ? sun : today), from = sw ? sw.date : monday;
  var out = { from: from, to: to, endDate: end ? end.date : '', endAtStart: endStart, startDate: sw ? sw.date : '', startCounted: !!sw, days: 0, daysFood: 0, daysSkipped: 0, noFood: [], items: {} };
  var st = sw ? null : eatStock(db, centre, monday, true), i, e, id, x;
  function r2(v) { return Math.round(v * 100) / 100; }
  for (i = 0; i < db.items.length; i++) {
    var it = db.items[i]; if (!it.stock) continue;
    var start = sw ? (sw.data.nc && sw.data.nc[it.id] ? null : (sw.data.q[it.id] != null ? sw.data.q[it.id] : 0)) : (st[it.id] && st[it.id].startDate ? st[it.id].expected : null);
    if (!sw && st[it.id] && st[it.id].startDate && !out.startDate) out.startDate = st[it.id].startDate;
    out.items[it.id] = { start: start, inn: 0, used: 0, usedOk: true, expected: null, counted: end ? (end.data.nc && end.data.nc[it.id] ? null : (end.data.q[it.id] != null ? end.data.q[it.id] : 0)) : undefined, about: !!(end && end.data.ab && end.data.ab[it.id]), diff: null };
  }
  if (to < from) return out;
  for (i = 0; i < db.entries.length; i++) {
    e = db.entries[i];
    if (e.del || e.date < from || e.date > to) continue;
    var nq = e.type === 'received' && e.centre === centre ? e.data.q : (e.type === 'note' && !e.data.off && eatNoteHas(e, centre) ? eatNoteQ(e, centre) : null);
    if (nq) for (id in nq) if (out.items[id] && nq[id] != null) out.items[id].inn += nq[id];
  }
  for (var d = from, guard = 0; d <= to && guard < 8; d = eatAddDays(d, 1), guard++) {
    var uses = eatUsesOfDay(db, centre, d), food = false, skip = false;
    out.days++;
    for (var m = 0; m < uses.length; m++) {
      var u = uses[m];
      if (u.skipped) skip = true;
      if (!u.hasBefore) continue;
      food = true;
      for (id in out.items) {
        if (!(id in u.used)) continue;
        if (u.usedU[id] == null) { out.items[id].usedOk = false; continue; }
        out.items[id].used += u.usedU[id];
      }
    }
    if (food) out.daysFood++; else { out.noFood.push(d); if (skip) out.daysSkipped++; }
  }
  for (id in out.items) {
    x = out.items[id]; x.inn = r2(x.inn); x.used = r2(x.used);
    x.expected = x.start == null || !x.usedOk ? null : r2(x.start + x.inn - x.used);
    x.diff = x.expected == null || x.counted == null ? null : r2(x.counted - x.expected);
  }
  return out;
}
/* the last day a delivery should cover */
function eatNoteUntil(e) { var n = e && e.data ? e.data.days : null; return n ? eatAddDays(e.date, n - 1) : ''; }

/* ---------- delivery notes (from the Self Reliance books) ---------- */
function eatNoteNo(x) { var t = String(x == null ? '' : x).replace(/\D/g, ''); return t.length >= 1 && t.length <= 8 ? String(Number(t)) : ''; }
function eatNote(db, no) { no = eatNoteNo(no); return no ? eatIndex(db)['note|' + no] || null : null; }
/* beta 1.66: donations. A donation is an entry of type note with data.gift (who gave it), data.gid (its own id, the key is gift|gid),
   no number of the booklet; its foods of the app count in the food of the canteen like a delivery note; data.other holds the things
   given that the app does not count (name, n, unit), kept only to be accountable. Never in the missing numbers, the usual quantities
   of a booklet or the photo reader. */
function eatGiftId(x) { var t = String(x == null ? '' : x); return /^[A-Za-z0-9]{6,24}$/.test(t) ? t : ''; }
function eatIsGift(e) { return !!(e && e.type === 'note' && e.data && e.data.gift != null && e.data.gift !== ''); }
function eatGift(db, gid) { gid = eatGiftId(gid); return gid ? eatIndex(db)['gift|' + gid] || null : null; }
/* the donations from..to (both included, '' for no limit), not removed, the last first */
function eatGifts(db, from, to, centre) {
  return db.entries.filter(function (e) { return !e.del && eatIsGift(e) && !e.data.off && (!from || e.date >= from) && (!to || e.date <= to) && (!centre || eatNoteHas(e, centre)); })
    .sort(function (a, b) { return a.date !== b.date ? (a.date < b.date ? 1 : -1) : (String(a.saved || a.at) < String(b.saved || b.at) ? 1 : -1); });
}
/* beta 1.47 (comment of Mauro, 7/12: "improve ocr of dates"): the notes saved nearest to a number, a little before and a little after */
function eatNoteNear(db, no) {
  var n = Number(eatNoteNo(no)), out = { prev: null, next: null }; if (!n) return out;
  for (var k = 1; k <= 30 && !(out.prev && out.next); k++) {
    if (!out.prev && n - k > 0) { var a = eatNote(db, n - k); if (a && !a.data.off) out.prev = { no: String(n - k), date: a.date }; }
    if (!out.next) { var b = eatNote(db, n + k); if (b && !b.data.off) out.next = { no: String(n + k), date: b.date }; }
  }
  return out;
}
/* The date read on a note, checked with the day the photo was taken (shot). The clerk writes day/month/year by hand: 02 and 08 look
   alike. A note is written on the day of the delivery or later (a note written later carries an earlier date: "back dated"), never
   before: a date after the photo is wrong. Then the day and the month swapped are tried, else the day of the photo is taken.
   { date, was: the date read when it was changed, why: 'after' | 'old' | 'none' } */
function eatNoteDate(db, no, read, shot) {
  var ok = function (d) { return /^\d{4}-\d{2}-\d{2}$/.test(d || '') && !isNaN(Date.parse(d + 'T12:00:00Z')) && new Date(d + 'T12:00:00Z').toISOString().slice(0, 10) === d && d <= shot && d >= eatAddDays(shot, -60); };
  /* beta 1.47 (Mauro, 7/12: "una stima a seconda della posizione della bolla e della data"): the notes saved just before and after
     this number give the window of its date: lo = the date of the note before, hi = the date of the note after (when it is not earlier) */
  var nr = eatNoteNear(db, no), lo = nr.prev ? nr.prev.date : '', hi = nr.next && (!lo || nr.next.date >= lo) && nr.next.date <= shot ? nr.next.date : shot;
  var inWin = function (d) { return ok(d) && (!lo || d >= lo) && d <= hi; };
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(read || '');
  /* one digit of the day read wrong (02 read as 08, 12 read as 17): the day with one digit changed that falls in the window */
  var oneDigit = function () {
    if (!m) return '';
    for (var pos = 0; pos < 2; pos++) for (var dg = 0; dg <= 9; dg++) {
      var dd = pos === 0 ? dg + m[3][1] : m[3][0] + dg, c = m[1] + '-' + m[2] + '-' + dd; if (dd !== m[3] && inWin(c)) return c;
    }
    return '';
  };
  if (ok(read)) {
    /* a date well before the note saved just before: kept when nothing else fits (a note written later, "back dated") */
    if (lo && read < eatAddDays(lo, -7)) { var od = oneDigit(); if (od) return { date: od, was: read, why: 'order', from: 'order' }; }
    return { date: read, was: '', why: '', from: '' };
  }
  var why = !read ? 'none' : (read > shot ? 'after' : 'old');
  var sw = m && Number(m[3]) <= 12 ? m[1] + '-' + m[3] + '-' + m[2] : '';
  if (sw && sw !== read && ok(sw) && (!lo || sw >= eatAddDays(lo, -7))) return { date: sw, was: read, why: why, from: 'swap' };
  var od2 = oneDigit(); if (od2) return { date: od2, was: read, why: why, from: 'order' };
  /* nothing read that fits: the date of the note saved just after (the note is between the two), else the day of the photo */
  if (nr.next && hi === nr.next.date && hi < shot) return { date: hi, was: read || '', why: why, from: 'next', near: nr.next.no };
  return { date: shot, was: read || '', why: why, from: 'photo' };
}
/* beta 1.47 (Mauro, 7/12): a red number not read: the next number of the booklet used last, not yet saved (an estimate to check) */
function eatNoteNoGuess(db, shot) {
  var last = null;
  for (var i = 0; i < db.entries.length; i++) { var e = db.entries[i]; if (e.del || e.type !== 'note' || eatIsGift(e) || e.data.off || (shot && e.date > shot)) continue;
    if (!last || e.date > last.date || (e.date === last.date && Number(e.data.no) > Number(last.data.no))) last = e; }
  if (!last) return '';
  for (var n = Number(last.data.no) + 1; n < Number(last.data.no) + 50; n++) if (!eatNote(db, n)) return String(n);
  return '';
}
/* beta 1.47 (Mauro, 7/12: "una consegna su 2, Luigi: una stima secondo quello che è passato per la divisione"): the places named in a text
   ("Misundu and Luigi canteen"), and the part of a note for the second one, from the quantities of the last notes of each place */
function eatPlacesIn(db, text) {
  var out = []; String(text || '').split(/\s+and\s+|\s*&\s*|\s*\+\s*|\s*,\s*|\s*\/\s*/i).forEach(function (pc) { var id = eatPlaceMatch(db, pc); if (id && out.indexOf(id) < 0) out.push(id); });
  return out;
}
function eatPartGuess(db, centre, to, id, total) {
  var it = eatItem(db, id), t = eatNum(total); if (!it || !(t > 0)) return null;
  var avg = function (c) { var s2 = 0, k = 0; for (var i = db.entries.length - 1; i >= 0 && k < 12; i--) { var e = db.entries[i];
    if (e.del || e.type !== 'note' || e.data.off || !eatNoteHas(e, c)) continue; var q = eatNoteQ(e, c); if (q[id] > 0) { s2 += q[id]; k++; } } return k ? { v: s2 / k, n: k } : null; };
  var a = avg(centre), b = avg(to), share = a && b ? b.v / (a.v + b.v) : 0.5, step = it.unit === 'kg' ? 0.5 : 1;
  var n = Math.round(t * share / step) * step; if (n <= 0) n = step; if (n >= t) n = t - step;
  return n > 0 ? { n: n, a: a ? Math.round(a.v * 10) / 10 : null, b: b ? Math.round(b.v * 10) / 10 : null } : null;
}
/* notes with a date from..to (both included), not removed, by date then number */
/* A note can say that a part is for another place ("02 chickens for Chinika House"): data.parts = [{ to, name, q }].
   The quantities on the note are the whole delivery; the part is taken off the note's centre and counted for the other place. */
function eatNoteHas(e, centre) {
  if (e.centre === centre) return true;
  var ps = (e.data || {}).parts || []; for (var i = 0; i < ps.length; i++) if (ps[i].to === centre) return true;
  return false;
}
function eatNoteQ(e, centre) {
  var q = {}, ps = (e.data || {}).parts || [], id, i;
  if (e.centre === centre) {
    for (id in e.data.q) q[id] = e.data.q[id];
    for (i = 0; i < ps.length; i++) for (id in ps[i].q) if (q[id] != null) q[id] = Math.max(0, Math.round((q[id] - ps[i].q[id]) * 1000) / 1000);
  } else for (i = 0; i < ps.length; i++) if (ps[i].to === centre) for (id in ps[i].q) q[id] = (q[id] || 0) + ps[i].q[id];
  return q;
}
function eatNotes(db, from, to, centre) {
  var out = [];
  for (var i = 0; i < db.entries.length; i++) {
    var e = db.entries[i];
    if (e.del || e.type !== 'note' || e.data.off || e.date < from || e.date > to || (centre && !eatNoteHas(e, centre))) continue;
    out.push(e);
  }
  return out.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : Number(a.data.no) - Number(b.data.no); });
}
/* numbers missing in each book: numbers close to each other (less than 50 apart) are one book */
/* beta 1.65 (Mauro, 21/12: "ho per sbaglio cancellato una bolla ... devo avere una sorta di cestino da cui riabilitare le bolle"): the notes
   taken away (off), the most recent first, each with the last version that had its food (kept in the file with del), to put back.
   The phone drops the deleted copies, so it keeps the old versions of the notes apart (S.server.bin) and passes them as extra */
function eatNoteTrash(db, extra) {
  var prev = {}, out = [], i, e, all = db.entries.concat(extra || []); /* extra: the old versions the phone keeps apart (S.server.bin) */
  for (i = 0; i < all.length; i++) { e = all[i]; if (e.type !== 'note' || !e.del || !e.data || e.data.off) continue; var k = e.key; if (!prev[k] || String(e.saved || e.at) > String(prev[k].saved || prev[k].at)) prev[k] = e; }
  for (i = 0; i < db.entries.length; i++) { e = db.entries[i]; if (e.del || e.type !== 'note' || !e.data || !e.data.off) continue; var p = prev[e.key] || null; out.push({ no: e.data.no, gid: e.data.gid || '', gift: e.data.gift != null ? e.data.gift : null, off: e, prev: p && String(p.saved || p.at) <= String(e.saved || e.at) ? p : null }); }
  return out.sort(function (a, b) { return String(b.off.saved || b.off.at) < String(a.off.saved || a.off.at) ? -1 : 1; });
}
function eatNoteGaps(db) {
  var nos = [], i, gaps = [];
  for (i = 0; i < db.entries.length; i++) { var e = db.entries[i]; if (!e.del && e.type === 'note' && !eatIsGift(e) && nos.indexOf(Number(e.data.no)) < 0) nos.push(Number(e.data.no)); }
  nos.sort(function (a, b) { return a - b; });
  for (i = 1; i < nos.length; i++) { var d = nos[i] - nos[i - 1]; if (d > 1 && d < 50) gaps.push({ from: nos[i - 1] + 1, to: nos[i] - 1 }); }
  return gaps;
}

/* ---------- writing: one function for the server and the phone ---------- */
/* mode: 'entry' (people who count) or 'admin' (overview). Returns {ok, error}. */
function eatApply(db, mode, op, nowIso, info) {
  info = info || { entries: [], audit: [], comments: [] };
  var k = op.kind, i;
  function bump(o) { db.rev++; o.rev = db.rev; }
  function admin() { return mode === 'admin'; }
  if (mode === 'delivery' && !(k === 'comment' || (k === 'entry' && op.e && op.e.type === 'note'))) return { ok: false, error: 'rights' };
  if (k === 'entry') {
    var e = op.e || {};
    if (EAT_TYPES.indexOf(e.type) < 0 || !eatCentre(db, e.centre) || !eatIsDate(e.date)) return { ok: false, error: 'fields' };
    if (e.type !== 'note' && eatCentre(db, e.centre).place) return { ok: false, error: 'place' };
    if (e.type === 'plan' && eatMonday(e.date) !== e.date) return { ok: false, error: 'fields' };
    /* the store room is counted by the office, for the centre that keeps it */
    if (e.type === 'pantry' && (mode !== 'admin' || e.centre !== EAT_PANTRY_CENTRE)) return { ok: false, error: 'rights' };
    if (e.date > (e.type === 'plan' ? eatAddDays(eatToday(nowIso), 7) : eatToday(nowIso))) return { ok: false, error: 'future' };
    var meal = e.meal || '';
    if (EAT_MEAL_TYPES.indexOf(e.type) >= 0 && EAT_MEALS.indexOf(meal) < 0) return { ok: false, error: 'meal' };
    if (EAT_MEAL_TYPES.indexOf(e.type) < 0) meal = '';
    var key = eatKey(e.type, e.centre, e.date, meal);
    /* a delivery note is one paper note: its number is the key, whatever the centre or the date */
    /* beta 1.66 (Mauro, 21/12: bread and breakfast meal given to a canteen, "per essere accountable"): a donation is a note with no
       number of the booklet; its key is its own id (gid) and it carries who gave it (gift) */
    if (e.type === 'note' && (e.data || {}).gift != null) { if (mode === 'entry') return { ok: false, error: 'rights' }; /* Mauro, 21/12: the office and the Deliveries access, not the canteens */
      var gid = eatGiftId(e.data.gid); if (!gid || !eatText(e.data.gift)) return { ok: false, error: 'fields' }; key = 'gift|' + gid; }
    else if (e.type === 'note') { var no = eatNoteNo((e.data || {}).no); if (!no) return { ok: false, error: 'note_no' }; key = 'note|' + no; }
    var old = eatIndex(db)[key] || null;
    /* two phones on the same meal: the later save stays */
    if (old && old.at && e.at && old.at > e.at) return { ok: true, older: true };
    var rec = { id: String(op.id), key: key, type: e.type, centre: e.centre, date: e.date, meal: meal, data: eatClean(db, e.type, e.data || {}), by: eatText(e.by, 40), byName: eatText(e.byName, 60), at: eatText(e.at, 30) || nowIso, saved: nowIso, mode: mode };
    if (old) { old.del = true; bump(old); }
    bump(rec); db.entries.push(rec);
    info.entries.push(rec);
    return { ok: true };
  }
  if (k === 'comment') {
    var c = op.c || {};
    if (!eatText(c.text)) return { ok: false, error: 'fields' };
    if (eatFind(db.comments, String(op.id))) return { ok: true };
    var cm = { id: String(op.id), text: eatText(c.text, 1000), screen: eatText(c.screen, 60), byName: eatText(c.byName, 60), centre: eatText(c.centre, 10), at: nowIso, done: false, version: eatText(c.version, 20), mode: mode };
    bump(cm); db.comments.push(cm); info.comments.push(cm);
    info.audit.push({ time: nowIso, who: cm.byName, action: 'Comment', detail: cm.screen + ': ' + cm.text.slice(0, 80) });
    return { ok: true };
  }
  /* beta 1.7 (Daniela, 26/11: "put option to undo the data entered during the day"): who counts can take out what was written
     today at a centre (portions, kitchen staff, menu, quantities, leftovers, marks). Only today; the stock count and the notes stay.
     Like day_clean, nothing is erased from the file. */
  if (k === 'day_undo') {
    if (mode !== 'entry' && mode !== 'admin') return { ok: false, error: 'rights' };
    /* beta 1.37 (QA, 2/12): done without internet on its day and sent the next day, it is still that day's undo (at most a week late);
       it takes out only what was written before it */
    var uat = eatText(op.at, 30), uday = uat && !isNaN(Date.parse(uat)) ? eatToday(uat) : '';
    var uc = eatCentre(db, op.centre), uok = op.date === eatToday(nowIso) || (uday === op.date && op.date >= eatAddDays(eatToday(nowIso), -7));
    if (!uc || uc.place || !uok) return { ok: false, error: 'fields' };
    var ut = EAT_DAY_TYPES.concat(['dvalid']), ugone = [];
    for (i = 0; i < db.entries.length; i++) { var ue = db.entries[i]; if (ue.del || ue.centre !== op.centre || ue.date !== op.date || ut.indexOf(ue.type) < 0) continue; if (uday && ue.at && ue.at > uat) continue; ue.del = true; bump(ue); ugone.push(ue); }
    if (ugone.length) { info.gone = (info.gone || []).concat(ugone); info.audit.push({ time: nowIso, who: eatText(op.byName, 60) || 'Enter data', action: 'Day undone', detail: uc.name + ' ' + op.date + ': ' + ugone.length + ' entries' }); }
    return { ok: true, removed: ugone.length };
  }
  if (!admin()) return { ok: false, error: 'rights' };
  /* before the real use starts: what was written while trying the app is taken out (people, menus, quantities, leftovers,
     stock counts, marks). The delivery notes stay: they are real paper notes. Nothing is erased from the file: the entries
     are marked as removed, like an entry that was replaced, so the phones drop them at their next sync. */
  if (k === 'start_clean') {
    if (op.confirm !== 'START') return { ok: false, error: 'fields' };
    var until = eatText(op.until, 30) || nowIso, gone = 0, kept = 0;
    for (var si = 0; si < db.entries.length; si++) {
      var se = db.entries[si];
      if (se.del) continue;
      if (se.type === 'note') { kept++; continue; }
      if ((se.saved || '') > until) continue;
      se.del = true; bump(se); gone++;
    }
    info.clean = true;
    info.audit.push({ time: nowIso, who: 'Overview', action: 'Start clean', detail: gone + ' test entries removed, ' + kept + ' delivery notes kept' });
    return { ok: true, removed: gone, kept: kept };
  }
  /* the counts of one day at one centre are taken out: a day counted to try the app, or counted on the wrong day.
     The overview chooses what goes (plates, menu, quantities, leftovers, marks, stock count); the delivery notes are never touched.
     Like start_clean, nothing is erased from the file: the entries are marked as removed and the phones drop them at their next sync. */
  if (k === 'day_clean') {
    var dc = eatCentre(db, op.centre), dts = op.types || [], dgone = [];
    if (!dc || dc.place || !eatIsDate(op.date) || !dts.length) return { ok: false, error: 'fields' };
    for (i = 0; i < dts.length; i++) if (dts[i] === 'note' || dts[i] === 'plan' || EAT_TYPES.indexOf(dts[i]) < 0) return { ok: false, error: 'fields' };
    for (i = 0; i < db.entries.length; i++) {
      var de = db.entries[i];
      if (de.del || de.type === 'note' || de.centre !== op.centre || de.date !== op.date || dts.indexOf(de.type) < 0) continue;
      de.del = true; bump(de); dgone.push(de);
    }
    if (dgone.length) {
      info.gone = (info.gone || []).concat(dgone);
      var dby = {}; for (i = 0; i < dgone.length; i++) dby[dgone[i].type] = (dby[dgone[i].type] || 0) + 1;
      var dwords = []; for (var dk in dby) dwords.push(dk + ' ' + dby[dk]);
      info.audit.push({ time: nowIso, who: 'Overview', action: 'Day removed', detail: dc.name + ' ' + op.date + ': ' + dwords.join(', ') });
    }
    return { ok: true, removed: dgone.length };
  }
  if (k === 'comment_done') {
    var cd = eatFind(db.comments, op.cid); if (!cd) return { ok: false, error: 'id' };
    cd.done = !!op.done; bump(cd); info.comments.push(cd); return { ok: true };
  }
  if (k === 'name_add') {
    var nm = eatText(op.name, 60), role = EAT_ROLES.indexOf(op.role) >= 0 ? op.role : 'Volunteer';
    if (!nm) return { ok: false, error: 'fields' };
    for (i = 0; i < db.names.length; i++) if (db.names[i].active && db.names[i].name.toLowerCase() === nm.toLowerCase()) return { ok: false, error: 'same' };
    var n = { id: String(op.nid || op.id), name: nm, role: role, active: true };
    bump(n); db.names.push(n);
    info.audit.push({ time: nowIso, who: 'Overview', action: 'Name added', detail: nm + ' (' + role + ')' });
    return { ok: true };
  }
  if (k === 'name_edit') {
    var ne = eatFind(db.names, op.nid), nn2 = eatText(op.name, 60); if (!ne || !ne.active) return { ok: false, error: 'id' };
    if (!nn2) return { ok: false, error: 'fields' };
    for (i = 0; i < db.names.length; i++) if (db.names[i] !== ne && db.names[i].active && db.names[i].name.toLowerCase() === nn2.toLowerCase()) return { ok: false, error: 'same' };
    var was = ne.name + ' (' + ne.role + ')';
    ne.name = nn2; if (EAT_ROLES.indexOf(op.role) >= 0) ne.role = op.role; bump(ne);
    info.audit.push({ time: nowIso, who: 'Overview', action: 'Name changed', detail: was + ' -> ' + ne.name + ' (' + ne.role + ')' });
    return { ok: true };
  }
  if (k === 'name_off') {
    var no = eatFind(db.names, op.nid); if (!no) return { ok: false, error: 'id' };
    no.active = false; bump(no);
    info.audit.push({ time: nowIso, who: 'Overview', action: 'Name removed', detail: no.name });
    return { ok: true };
  }
  if (k === 'centre_meals') {
    var ce = eatCentre(db, op.cid); if (!ce) return { ok: false, error: 'id' };
    var ms = []; for (i = 0; i < EAT_MEALS.length; i++) if ((op.meals || []).indexOf(EAT_MEALS[i]) >= 0) ms.push(EAT_MEALS[i]);
    if (!ms.length) return { ok: false, error: 'fields' };
    ce.meals = ms; bump(ce);
    info.audit.push({ time: nowIso, who: 'Overview', action: 'Meals changed', detail: ce.name + ': ' + ms.join(', ') });
    return { ok: true };
  }
  if (k === 'place_add') {
    var pn = eatText(op.name, 60); if (!pn) return { ok: false, error: 'fields' };
    for (i = 0; i < db.centres.length; i++) if (!db.centres[i].off && db.centres[i].name.toLowerCase() === pn.toLowerCase()) return { ok: false, error: 'same' };
    var pid = 'P' + (db.centres.length + 1); while (eatCentre(db, pid)) pid += 'x';
    var pl = { id: pid, name: pn, meals: [], left: false, place: true };
    bump(pl); db.centres.push(pl);
    info.audit.push({ time: nowIso, who: 'Overview', action: 'Place added', detail: pn });
    return { ok: true };
  }
  if (k === 'place_off') {
    var po = eatCentre(db, op.cid); if (!po || !po.place) return { ok: false, error: 'id' };
    po.off = true; bump(po);
    info.audit.push({ time: nowIso, who: 'Overview', action: 'Place removed', detail: po.name });
    return { ok: true };
  }
  if (k === 'centre_groups') {
    var cg = eatCentre(db, op.cid); if (!cg || cg.place) return { ok: false, error: 'id' };
    var gs = []; for (i = 0; i < (op.groups || []).length && gs.length < 4; i++) { var gt = eatText(op.groups[i], 40); if (gt && gs.indexOf(gt) < 0 && gt !== cg.name) gs.push(gt); }
    cg.groups = gs; bump(cg);
    info.audit.push({ time: nowIso, who: 'Overview', action: 'Groups', detail: cg.name + ': ' + (gs.join(', ') || 'none') });
    return { ok: true };
  }
  /* a meal with always the same number of plates (n), not counted; n empty or 0: the meal is counted again */
  if (k === 'centre_fixed') {
    var cf = eatCentre(db, op.cid); if (!cf) return { ok: false, error: 'id' };
    if (EAT_MEALS.indexOf(op.meal) < 0) return { ok: false, error: 'meal' };
    var fn = op.n == null || op.n === '' ? 0 : Math.round(Number(op.n));
    if (!isFinite(fn) || fn < 0 || fn > 5000) return { ok: false, error: 'fields' };
    var fxd = {}; for (var fk in (cf.fixed || {})) if (fk !== op.meal) fxd[fk] = cf.fixed[fk];
    if (fn > 0) fxd[op.meal] = fn;
    cf.fixed = fxd; bump(cf);
    info.audit.push({ time: nowIso, who: 'Overview', action: 'Fixed plates', detail: cf.name + ', ' + op.meal + ': ' + (fn > 0 ? fn + ' plates every day, not counted' : 'counted') });
    return { ok: true };
  }
  if (k === 'centre_dinleft') {
    var cdl = eatCentre(db, op.cid); if (!cdl) return { ok: false, error: 'id' };
    cdl.dinLeft = !!op.on; bump(cdl);
    info.audit.push({ time: nowIso, who: 'Overview', action: 'Dinner from the leftovers', detail: cdl.name + ': ' + (cdl.dinLeft ? 'yes' : 'no') });
    return { ok: true };
  }
  if (k === 'centre_left') {
    var cl = eatCentre(db, op.cid); if (!cl) return { ok: false, error: 'id' };
    cl.left = !!op.on; bump(cl);
    info.audit.push({ time: nowIso, who: 'Overview', action: 'Leftovers', detail: cl.name + (cl.left ? ': counted at the end of the day' : ': not counted') });
    return { ok: true };
  }
  /* the unit of a food in the store: its own unit (kg, chickens…) or a container (bags, trays, cans, packs) and how much one holds */
  if (k === 'item_unit') {
    var iu = eatItem(db, op.iid); if (!iu) return { ok: false, error: 'id' };
    var un = String(op.unit || '');
    if (un === iu.use) { iu.unit = iu.use; iu.per = 1; }
    else if (EAT_PACKS.indexOf(un) >= 0) { var pr = eatNum(op.per); iu.unit = un; iu.per = pr == null ? 0 : pr; }
    else return { ok: false, error: 'fields' };
    bump(iu);
    info.audit.push({ time: nowIso, who: 'Overview', action: 'Unit changed', detail: iu.name + ': counted in ' + iu.unit + (iu.unit !== iu.use ? ', 1 ' + iu.unit.replace(/s$/, '') + ' = ' + (iu.per || '?') + ' ' + iu.use : '') });
    return { ok: true };
  }
  /* the size of one portion of a food, in its own unit; empty or 0: from the plan of the day */
  if (k === 'item_portion') {
    var ip = eatItem(db, op.iid); if (!ip) return { ok: false, error: 'id' };
    var ps = op.v == null || op.v === '' ? 0 : eatNum(op.v); if (ps == null || ps < 0 || ps > 100) return { ok: false, error: 'fields' };
    ip.portion = ps; bump(ip);
    info.audit.push({ time: nowIso, who: 'Overview', action: 'Portion', detail: ip.name + ': ' + (ps ? '1 portion = ' + ps + ' ' + ip.use : 'from the plan') });
    return { ok: true };
  }
  if (k === 'item_per') {
    var it = eatItem(db, op.iid); if (!it) return { ok: false, error: 'id' };
    var per = eatNum(op.per); if (per == null) return { ok: false, error: 'fields' };
    it.per = per; bump(it);
    info.audit.push({ time: nowIso, who: 'Overview', action: 'Unit changed', detail: it.name + ': 1 ' + it.unit + ' = ' + per + ' ' + it.use });
    return { ok: true };
  }
  if (k === 'pin_set') {
    if (EAT_MODES.indexOf(op.which) < 0) return { ok: false, error: 'fields' };
    if (!op.salt || !op.cred) return { ok: false, error: 'fields' };
    db.settings[op.which] = { salt: String(op.salt), cred: String(op.cred) };
    db.settings.rev = ++db.rev;
    info.audit.push({ time: nowIso, who: 'Overview', action: 'PIN changed', detail: op.which === 'entry' ? 'Data entry PIN' : (op.which === 'delivery' ? 'Deliveries PIN' : 'Overview PIN') });
    return { ok: true };
  }
  return { ok: false, error: 'kind' };
}
/* keep only numbers and known fields */
function eatClean(db, type, d) {
  /* beta 1.56 (Mauro, 14/12): ask = "The kitchen asks for a change", ticked by who writes the Daily for the head cook; ans = the office marked it answered */
  if (type === 'dnote') { var dn = { t: eatText(d.t, 600) }; if (d.ask === true && dn.t) { dn.ask = true; if (d.ans === true) dn.ans = true; } return dn; }
  /* beta 1.45 (Mauro, 3/12, comment from the Overview: "here I need to take over and validate"): the office says the day of a centre is right */
  if (type === 'dvalid') return { ok: d.ok !== false };
  /* beta 1.62 (Mauro, 20/12: the store room of dry food and cleaning, "what should be there and what to order"): one count of the
     store room. Each row: name, unit, the quantity the centre keeps for a month (usual) and the quantity counted (have) */
  if (type === 'pantry') {
    var pr = [], pnn = function (x) { var v = eatNum(x); return v == null || v < 0 ? null : Math.min(100000, v); };
    (d.rows || []).forEach(function (r) { var rn = eatText(r && r.n, 60); if (rn && pr.length < 80) pr.push({ n: rn, u: eatText(r.u, 24), g: eatText(r.g, 24), usual: pnn(r.usual), have: pnn(r.have) }); });
    return { rows: pr, shop: eatText(d.shop, 60), remark: eatText(d.remark, 200) };
  }
  function qs(q) { var o = {}; if (!q) return o; for (var id in q) { if (id !== 'pcs' && !eatItem(db, id)) continue; var n = eatNum(q[id]); o[id] = n; } return o; }
  function ncs(nc) { var o = {}; if (!nc) return o; for (var id in nc) if (nc[id]) o[id] = true; return o; }
  if (type === 'people') {
    var pn = function (x) { return Math.max(0, Math.min(5000, Math.round(Number(x) || 0))); }, pg = {}, gi = 0;
    for (var gk in (d.g || {})) { var gn = eatText(gk, 40); if (gn && gi < 4) { pg[gn] = pn(d.g[gk]); gi++; } }
    var pd = gi ? { n: pn(d.n), g: pg } : { n: pn(d.n) }; if (d.done) pd.done = true;
    /* beta 1.11: the portions counted with each protein, when the day has two or more */
    var pfc = {}, pfa = false; for (var pfi in (d.pf || {})) { var pit = eatItem(db, pfi); if ((pit && pit.relish) || pfi === EAT_OTHER) { pfc[pfi] = pn(d.pf[pfi]); if (pfc[pfi] > 0) pfa = true; } }
    if (pfa && !d.skip) pd.pf = pfc;
    /* skip: the person says the people were not counted for this meal (no number, not finished) */
    if (d.skip) { pd.n = 0; for (var sk0 in (pd.g || {})) pd.g[sk0] = 0; delete pd.done; pd.skip = true; }
    return pd;
  }
  if (type === 'menu') { var r = []; for (var i = 0; i < (d.relish || []).length; i++) { var it = eatItem(db, d.relish[i]); if (it && it.relish && r.indexOf(it.id) < 0) r.push(it.id); } var br = !!d.bread && !!eatItem(db, 'brd'); return { mm: !!d.mm, bread: br, relish: r, veg: eatText(d.veg, 60) }; }
  function us(u) { var o = {}; if (!u) return o; for (var id in u) { var it = eatItem(db, id); if (it && (it.unit !== it.use || EAT_ALT[id]) && (u[id] === 'unit' || u[id] === 'use' || (u[id] === 'alt' && EAT_ALT[id]))) o[id] = u[id]; } return o; }
  if (type === 'before' || type === 'after') { var o = { q: qs(d.q), nc: ncs(d.nc), u: us(d.u) }; if (type === 'after') { o.kept = eatNum(d.kept); o.keptNc = !!d.keptNc; } return o; }
  /* on: the food of the whole day not counted (old button). menu, before, after: that step alone is marked as not done,
     and anyone can still fill it in later; a step that is filled in counts, whatever the mark says */
  if (type === 'skip' || type === 'dskip') { var so = { on: !!d.on }; if (type === 'dskip') { if (d.menu) so.menu = true; if (d.before) so.before = true; if (d.after) so.after = true; if (d.on && d.absent) so.absent = true; } return so; }
  /* leftovers written in portions (beta 1.4): pz = the portions written, ps = the size of one portion used; q is already in the unit of the item */
  /* beta 1.7 (Daniela, 26/11): the leftovers are one number, the portions remained */
  if (type === 'dafter' && d.pr != null) {
    var pro = { pr: Math.max(0, Math.min(5000, Math.round(Number(d.pr) || 0))), q: {}, nc: {}, u: {} };
    /* beta 1.12 (Letizia, 26/11: "the option to encode each meal quantity in portions: ex: 10 nshima, 6 fish, 30 pork"): the portions remained of each food, when they are not the same */
    var prf = {}, anyPrf = false; for (var prk in (d.prf || {})) { var prn = eatNum(d.prf[prk]); if ((eatItem(db, prk) || prk === EAT_OTHER) && prn != null && prn >= 0) { prf[prk] = Math.min(5000, Math.round(prn)); anyPrf = true; } }
    if (anyPrf) pro.prf = prf;
    /* beta 1.34 (Michelle, Luigi 1/12: "we had 3 leftovers ... she gives it to the luigi kids or the guard for the night shift. So it's not wasted"):
       the portions remained given to eat the same day (children, the guard), so they are eaten, not left */
    var gvn = eatNum(d.gv); if (gvn != null && gvn > 0) pro.gv = Math.min(5000, Math.round(gvn));
    /* beta 1.42 (Mauro, 2/12: 56 at dinner written, 6 remained at the end of the day, and still 66 not accounted): when the portions remained
       were counted. 'end' = at the end of the day, after the dinner; missing = after lunch (the dinner still in the pot), as before */
    if (d.when === 'end') pro.when = 'end';
    return pro;
  }
  if (type === 'dafter' && (d.pz || d.ps)) return { q: qs(d.q), nc: ncs(d.nc), u: us(d.u), pz: qs(d.pz), ps: qs(d.ps) };
  /* beta 1.9 (Mauro, 26/11): the portions cooked for the day, and why they are not the portions of the menu of the week */
  if (type === 'dbefore') {
    var pco = { q: qs(d.q), nc: ncs(d.nc), u: us(d.u) };
    /* beta 1.13: the kg in one bucket, for the foods written in buckets */
    var ako = {}, anyAk = false; for (var akk in (d.ak || {})) { var akn = eatNum(d.ak[akk]); if (EAT_ALT[akk] && pco.u[akk] === 'alt' && akn != null && akn > 0) { ako[akk] = Math.min(100, akn); anyAk = true; } }
    if (anyAk) pco.ak = ako;
    if (d.pc != null && eatNum(d.pc) != null) { pco.pc = Math.max(0, Math.min(5000, Math.round(eatNum(d.pc)))); var pw = eatText(d.pcw, 300); if (pw) pco.pcw = pw; if (d.pce === true) pco.pce = true; }
    /* beta 1.10 (Daniela, 26/11: pork today, chicken for who does not eat pork): the portions that had each food, when not everyone had all */
    var ppo = {}, anyPp = false; for (var ppk in (d.pp || {})) { var ppn = eatNum(d.pp[ppk]); if (eatItem(db, ppk) && ppn != null && ppn > 0) { ppo[ppk] = Math.min(5000, Math.round(ppn)); anyPp = true; } }
    if (anyPp) pco.pp = ppo;
    return pco;
  }
  if (type === 'dafter') return { q: qs(d.q), nc: ncs(d.nc), u: us(d.u) };
  if (type === 'dmenu') {
    var ms = {}, src = d.meals || {};
    for (var mi = 0; mi < EAT_MEALS.length; mi++) {
      var mk = EAT_MEALS[mi], x = src[mk]; if (!x) continue;
      if (mk === 'Breakfast') { ms[mk] = { mm: !!x.mm, other: eatText(x.other, 60) }; continue; }
      var rr = []; for (var ri = 0; ri < (x.relish || []).length; ri++) { var ri2 = eatItem(db, x.relish[ri]); if (ri2 && ri2.relish && rr.indexOf(ri2.id) < 0) rr.push(ri2.id); }
      ms[mk] = { mm: !!x.mm, relish: rr, veg: eatText(x.veg, 60) }; var oth = eatText(x.other, 60); if (oth) ms[mk].other = oth;
    }
    return { meals: ms, cook: eatText(d.cook, 60) };
  }
  if (type === 'received') return { q: qs(d.q) };
  if (type === 'staff') return { n: Math.max(0, Math.min(200, Math.round(Number(d.n) || 0))) };
  if (type === 'plan') {
    var pnum = function (x) { var v = Math.round(Number(x)); return x === '' || x == null || !isFinite(v) || v < 0 ? null : Math.min(5000, v); }, days = {};
    for (var wd = 0; wd < 7; wd++) {
      var sd = (d.days || {})[String(wd)]; if (!sd) continue;
      var pp2 = {}, oo = {}, on2 = 0, any2 = false;
      for (var mi2 = 0; mi2 < EAT_MEALS.length; mi2++) { var pv = pnum((sd.p || {})[EAT_MEALS[mi2]]); if (pv != null) { pp2[EAT_MEALS[mi2]] = pv; any2 = true; } }
      for (var ok2 in (sd.o || {})) { var onm = eatText(ok2, 40), ov = pnum(sd.o[ok2]); if (onm && ov != null && on2 < 4) { oo[onm] = ov; on2++; any2 = true; } }
      var pq3 = qs(sd.q), q3 = {}; for (var k3 in pq3) if (k3 !== 'pcs' && pq3[k3] != null && pq3[k3] >= 0) { q3[k3] = pq3[k3]; any2 = true; }
      var fd = eatText(sd.food, 60); if (fd) any2 = true;
      /* something different for some people (comment of Mauro, 24/11): who, and what they eat; at most 4 */
      var xx = []; (sd.x || []).forEach(function (y) { var xw = eatText(y && y.who, 40), xf = eatText(y && y.food, 60); if ((xw || xf) && xx.length < 4) xx.push({ who: xw, food: xf }); });
      if (xx.length) any2 = true;
      if (any2) days[String(wd)] = xx.length ? { p: pp2, o: oo, q: q3, food: fd, x: xx } : { p: pp2, o: oo, q: q3, food: fd };
    }
    return { days: days, photo: /^[A-Za-z0-9_\-]{10,80}$/.test(String(d.photo || '')) ? String(d.photo) : '', remark: eatText(d.remark, 200) };
  }
  if (type === 'endweek' || type === 'startweek') {
    /* beta 1.8 (Mauro, 26/11: the canteens have no scale, the count of the fridge must be flexible): a food can be marked "about",
       and written as the cook sees it: chicken in cut pieces, kg foods in bags of about so many kg. q stays in the store unit;
       alt keeps what was written (n, u: pieces, bags or loose, k: kg in one bag or pieces in one chicken, w: whole units counted too) */
    var cw = { q: qs(d.q), nc: ncs(d.nc) }, cab = ncs(d.ab), calt = {}, anyAlt = false, asrc = d.alt || {};
    for (var ak in asrc) {
      var av = asrc[ak] || {}, an = eatNum(av.n), au = av.u === 'pieces' || av.u === 'bags' || av.u === 'loose' ? av.u : '';
      if (!eatItem(db, ak) || !au || an == null || an < 0 || cw.nc[ak]) continue;
      var ao = { n: Math.round(an * 1000) / 1000, u: au };
      /* beta 1.10 (Mauro, 26/11: "they count whole chickens too ... be flexible with the units"): w = what was counted in the store unit
         next to the pieces, bags or loose; k = kg in one bag, or pieces in one chicken (small chickens are cut in 8) */
      var aw = eatNum(av.w); if (aw != null && aw > 0) ao.w = Math.round(aw * 1000) / 1000;
      if (au === 'bags' || au === 'pieces') { var akg = eatNum(av.k); if (au === 'bags' && !(akg > 0)) continue; if (akg > 0) ao.k = Math.round(akg * 1000) / 1000; }
      calt[ak] = ao; anyAlt = true;
    }
    for (var abk in cab) { if (cw.nc[abk] || !eatItem(db, abk)) delete cab[abk]; }
    for (abk in cab) { cw.ab = cab; break; }
    if (anyAlt) cw.alt = calt;
    if (type === 'endweek' && (d.when === 'start' || d.when === 'end')) cw.when = d.when;   /* beta 1.50: counted in the morning or in the evening */
    return cw;
  }
  if (type === 'note') { var nq = qs(d.q), q2 = {}; for (var k2 in nq) if (k2 !== 'pcs' && nq[k2] != null && nq[k2] > 0) q2[k2] = nq[k2]; var dy = Math.round(Number(d.days)); var parts = [], psrc = d.parts || [];
    for (var pi = 0; pi < psrc.length && parts.length < 4; pi++) {
      var pp = psrc[pi] || {}, pq = qs(pp.q), pq2 = {}, pany = false, pto = eatCentre(db, pp.to) ? String(pp.to) : '', pname = eatText(pp.name, 60) || (pto ? eatCentre(db, pto).name : '');
      for (var pk in pq) if (q2[pk] && pq[pk] > 0) { pq2[pk] = Math.min(pq[pk], q2[pk]); pany = true; }
      if (pany && pname) parts.push({ to: pto, name: pname, q: pq2 });
    }
    if (d.gift != null) { var oth = [], osrc = d.other || [];
      for (var oi = 0; oi < osrc.length && oth.length < 12; oi++) { var oo = osrc[oi] || {}, onm = eatText(oo.name, 60), on = eatNum(oo.n); if (onm && on != null && on > 0) oth.push({ name: onm, n: Math.round(on * 1000) / 1000, unit: eatText(oo.unit, 20) }); }
      var gd = { no: '', gift: eatText(d.gift, 80), gid: eatGiftId(d.gid), q: q2, remark: eatText(d.remark, 200), recv: eatText(d.recv, 60), off: !!d.off, photo: /^[A-Za-z0-9_\-]{10,80}$/.test(String(d.photo || '')) ? String(d.photo) : '' };
      if (oth.length) gd.other = oth; return gd; }
    var nd = { no: eatNoteNo(d.no), q: q2, days: isFinite(dy) && dy >= 1 && dy <= 60 ? dy : null, remark: eatText(d.remark, 200), recv: eatText(d.recv, 60), off: !!d.off, photo: /^[A-Za-z0-9_\-]{10,80}$/.test(String(d.photo || '')) ? String(d.photo) : '' }; if (parts.length) nd.parts = parts;
    /* beta 1.47: what the photo reader read, kept with the note: the corrections of the office teach the reader */
    var rr = d.read; if (rr && typeof rr === 'object') { var rq = qs(rr.q), rq2 = {}; for (var rk in rq) if (eatItem(db, rk) && rq[rk] != null && rq[rk] >= 0) rq2[rk] = rq[rk];
      nd.read = { no: eatNoteNo(rr.no), date: /^\d{4}-\d{2}-\d{2}$/.test(String(rr.date || '')) ? String(rr.date) : '', centre: eatCentre(db, rr.centre) ? String(rr.centre) : '', q: rq2 }; }
    return nd; }
  return {};
}

/* ---------- the shared database: one request at a time ---------- */
function eatHandle(req, store) {
  if (!req || !store.key() || req.key !== store.key()) return { ok: false, error: 'key' };
  var db = store.load() || eatNewDb(), now = store.now(), a = req.action, s = db.settings, i;
  var upgraded = eatUpgrade(db);
  function pub() { return { settings: eatPublicSettings(s), names: db.names, centres: db.centres, items: db.items }; }
  if (a === 'hello') { var h = pub(); h.ok = true; h.empty = !s.entry || !s.admin; h.now = now; h.version = EAT_VERSION; return h; }
  if (a === 'setup') {
    if (s.entry && s.admin) return { ok: false, error: 'not_empty' };
    if (!req.entry || !req.admin || !req.entry.salt || !req.entry.cred || !req.admin.salt || !req.admin.cred) return { ok: false, error: 'fields' };
    s.entry = { salt: String(req.entry.salt), cred: String(req.entry.cred) };
    s.admin = { salt: String(req.admin.salt), cred: String(req.admin.cred) };
    s.rev = ++db.rev;
    store.save(db, { entries: [], comments: [], audit: [{ time: now, who: 'Setup', action: 'PINs set', detail: '' }] });
    return { ok: true };
  }
  var mode = EAT_MODES.indexOf(req.mode) >= 0 ? req.mode : 'entry';
  if (!s.fails) s.fails = {}; if (!s.lock) s.lock = {};
  if (!s[mode]) return { ok: false, error: mode === 'delivery' ? 'no_pin' : 'empty' };
  if (s.lock[mode] && now < s.lock[mode]) return { ok: false, error: 'locked', until: s.lock[mode] };
  if (!req.cred || req.cred !== s[mode].cred) {
    s.fails[mode] = (s.fails[mode] || 0) + 1;
    if (s.fails[mode] >= 5) { s.fails[mode] = 0; s.lock[mode] = new Date(Date.parse(now) + 60000).toISOString(); }
    store.save(db, null);
    return { ok: false, error: 'pin' };
  }
  var dirty = upgraded;
  if (s.fails[mode] || s.lock[mode]) { s.fails[mode] = 0; s.lock[mode] = ''; dirty = true; }
  if (a === 'login') { if (dirty) store.save(db, null); return { ok: true, now: now }; }
  /* beta 1.15 (Mauro, 30/11: an old phone with poor internet; the person who takes the pictures must have nothing else to do). A phone keeps
     each picture and sends it when there is internet (photo_put): it is only saved, in the photos to check. The office opens the next photo
     to check (inbox_read: the photo reader reads it then, once), saves the note with the usual form, and the photo leaves the list (inbox_done).
     Nothing is written in the database here: the note is saved by the usual sync. */
  if (a === 'photo_put' || a === 'inbox_list' || a === 'inbox_read' || a === 'inbox_done') {
    if (mode === 'entry') return { ok: false, error: 'rights' };
    if (!store.inbox) return { ok: false, error: 'no_inbox' };
    try {
      if (a === 'photo_put') {
        var pid = String(req.id || ''), pim = String(req.image || ''), pat = String(req.at || '');
        if (!/^[A-Za-z0-9]{6,40}$/.test(pid)) return { ok: false, error: 'id' };
        if (!pim || pim.length > 6000000 || !/^[A-Za-z0-9+\/=]+$/.test(pim)) return { ok: false, error: 'image' };
        return store.inbox.put(pid, pim, /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(pat) && pat <= now ? pat : now);
      }
      if (a === 'inbox_list') return { ok: true, items: store.inbox.list() };
      if (a === 'inbox_read') return store.inbox.read(String(req.photo || ''), db, req.part === 'image' || req.part === 'reads' ? req.part : '');
      return store.inbox.done(String(req.photo || ''), !!req.discard);
    } catch (errI) { return { ok: false, error: 'inbox', detail: String(errI).slice(0, 200) }; }
  }
  /* beta 1.66: the photo of a donation, saved on Drive with the delivery photos; the answer is its id, kept with the donation */
  if (a === 'gift_photo') {
    if (mode === 'entry') return { ok: false, error: 'rights' };
    if (!store.photoSave) return { ok: false, error: 'no_photo' };
    var gim = String(req.image || '');
    if (!gim || gim.length > 6000000 || !/^[A-Za-z0-9+\/=]+$/.test(gim)) return { ok: false, error: 'image' };
    try { return store.photoSave(gim, 'donation'); } catch (errG) { return { ok: false, error: 'photo', detail: String(errG).slice(0, 200) }; }
  }
  /* the photo of a delivery note: saved on Drive and read by the photo reader; nothing is written in the database here */
  if (a === 'read') {
    if (req.kind === 'plan' ? mode === 'delivery' : mode === 'entry') return { ok: false, error: 'rights' };
    if (!store.read || !(store.readerOn && store.readerOn())) return { ok: false, error: 'no_reader' };
    var img = String(req.image || '');
    if (!img || img.length > 6000000 || !/^[A-Za-z0-9+\/=]+$/.test(img)) return { ok: false, error: 'image' };
    if (req.kind === 'plan') { if (!store.readPlan) return { ok: false, error: 'no_reader' }; try { return store.readPlan(img, db); } catch (err2) { return { ok: false, error: 'reader', detail: String(err2).slice(0, 200) }; } }
    try { return store.read(img, db); } catch (err) { return { ok: false, error: 'reader', detail: String(err).slice(0, 200) }; }
  }
  if (a === 'note_read') {
    if (mode !== 'admin') return { ok: false, error: 'rights' };
    var np = eatNotePrompt(db, String(req.centre || ''), String(req.date || '')); if (!np) return { ok: false, error: 'no_note' };
    if (!store.readText || !(store.readerOn && store.readerOn())) return { ok: false, error: 'no_reader' };
    try { var nr = store.readText(np); if (!nr || !nr.ok) return nr || { ok: false, error: 'reader' }; var nf = eatNoteFacts(db, String(req.centre), nr.json); return { ok: true, facts: nf.facts, summary: nf.summary }; }
    catch (errN) { return { ok: false, error: 'reader', detail: String(errN).slice(0, 200) }; }
  }
  if (a === 'reader_key') {
    if (mode !== 'admin' || !store.setReaderKey) return { ok: false, error: 'rights' };
    store.setReaderKey(String(req.value || '').trim());
    return { ok: true, reader: !!(store.readerOn && store.readerOn()), who: store.readerWho ? store.readerWho() : '' };
  }
  if (a !== 'sync') return { ok: false, error: 'action' };
  var results = [], info = { entries: [], audit: [], comments: [] }, ops = req.ops || [];
  for (i = 0; i < ops.length; i++) {
    var op = ops[i], res;
    if (!op || !op.id) { results.push({ id: '', ok: false, error: 'op' }); continue; }
    if (db.opIds.indexOf(op.id) >= 0) { results.push({ id: op.id, ok: true, again: true }); continue; }
    try { res = eatApply(db, mode, op, now, info); } catch (err) { res = { ok: false, error: 'server', detail: String(err) }; }
    res.id = op.id; results.push(res);
    db.opIds.push(op.id); if (db.opIds.length > 5000) db.opIds.splice(0, db.opIds.length - 5000);
    dirty = true;
  }
  if (dirty) store.save(db, info);
  var since = Number(req.since) || 0, out = pub();
  out.ok = true; out.results = results; out.rev = db.rev; out.now = now; out.full = since === 0; out.reader = !!(store.readerOn && store.readerOn()); out.who = store.readerWho ? store.readerWho() : ''; if (mode === 'admin' && store.backupInfo) out.backup = store.backupInfo();
  out.entries = [];
  for (i = 0; i < db.entries.length; i++) if (db.entries[i].rev > since) out.entries.push(db.entries[i]);
  out.comments = [];
  for (i = 0; i < db.comments.length; i++) if (db.comments[i].rev > since && (mode === 'admin')) out.comments.push(db.comments[i]);
  return out;
}
if (typeof module !== 'undefined') module.exports = { eatGiftId: eatGiftId, eatIsGift: eatIsGift, eatGift: eatGift, eatGifts: eatGifts, eatNoteTrash: eatNoteTrash, eatPantry: eatPantry, eatPantryNeed: eatPantryNeed, eatPantryState: eatPantryState, eatPantryStart: eatPantryStart, EAT_PANTRY: EAT_PANTRY, eatScore: eatScore, eatScoreAll: eatScoreAll, EAT_SCORE: EAT_SCORE, eatOrder: eatOrder, eatRefNeed: eatRefNeed, eatRefSize: eatRefSize, eatUsual: eatUsual, eatUsualDays: eatUsualDays, eatChickenPieces: eatChickenPieces, eatNotePrompt: eatNotePrompt, eatNoteFacts: eatNoteFacts, eatNoteNow: eatNoteNow, eatValid: eatValid, eatFixedDay: eatFixedDay, eatCountedDay: eatCountedDay, eatUnacc: eatUnacc, eatUsage: eatUsage, EAT_ALT: EAT_ALT, EAT_OTHER: EAT_OTHER, eatDinLeft: eatDinLeft, eatPortionSize: eatPortionSize, eatPlanRead: eatPlanRead, eatPlanDay: eatPlanDay, eatPlanCheck: eatPlanCheck, eatPlanOthers: eatPlanOthers, eatNewDb: eatNewDb, eatApply: eatApply, eatHandle: eatHandle, eatMealUse: eatMealUse, eatNote: eatNote, eatOverall: eatOverall, eatSummary: eatSummary, eatHoliday: eatHoliday, EAT_HOLIDAYS: EAT_HOLIDAYS, eatShortTol: eatShortTol, eatPortionStats: eatPortionStats, eatPortionsDay: eatPortionsDay, eatCountAtStart: eatCountAtStart, eatNoteNoGuess: eatNoteNoGuess, eatPlacesIn: eatPlacesIn, eatPartGuess: eatPartGuess, eatReaderStats: eatReaderStats, eatReaderExamples: eatReaderExamples, eatReaderWrong: eatReaderWrong, eatNoteUsual: eatNoteUsual, eatNoteOdd: eatNoteOdd, eatReaderLessons: eatReaderLessons, eatReaderKnow: eatReaderKnow, eatGuessMeals: eatGuessMeals, eatNoteNear: eatNoteNear, eatNoteDate: eatNoteDate, eatNotes: eatNotes, eatNoteGaps: eatNoteGaps, eatNoteNo: eatNoteNo, eatUpgrade: eatUpgrade, eatConv: eatConv, eatStock: eatStock, eatWeekCheck: eatWeekCheck, eatFixed: eatFixed, EAT_MEALS_ON: EAT_MEALS_ON, EAT_PACKS: EAT_PACKS, eatPlaceMatch: eatPlaceMatch, eatNoteQ: eatNoteQ, eatNoteHas: eatNoteHas, eatPlates: eatPlates, eatCanteens: eatCanteens, eatPlaces: eatPlaces, eatDayUse: eatDayUse, eatDayMenu: eatDayMenu, eatDayRows: eatDayRows, eatUsesOfDay: eatUsesOfDay, eatNum: eatNum, eatLeft: eatLeft, eatWeekCount: eatWeekCount, eatNoteUntil: eatNoteUntil, eatPerPlate: eatPerPlate, eatBaseOf: eatBaseOf, eatAccount: eatAccount, eatShortBig: eatShortBig, eatUnaccBig: eatUnaccBig, EAT_TOL: EAT_TOL, eatRows: eatRows, eatMenuOf: eatMenuOf, eatGet: eatGet, eatKey: eatKey, eatMonday: eatMonday, eatAddDays: eatAddDays, eatToday: eatToday, eatWeekday: eatWeekday, EAT_VERSION: EAT_VERSION };
