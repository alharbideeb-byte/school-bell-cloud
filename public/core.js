// متصفحات صناديق التلفاز القديمة
if (!Array.prototype.flatMap) Array.prototype.flatMap = function (f, t) { return [].concat.apply([], this.map(f, t)) };
if (!Array.prototype.flat) Array.prototype.flat = function () { return [].concat.apply([], this) };
// النواة المشتركة بين لوحة التحكم والشاشات: الحالة، والوقت، والجدول، والمحتوى، والاتصال بالبرنامج.
'use strict';
var $ = id => document.getElementById(id);
var esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
var p2 = n => String(n).padStart(2, '0');
var toS = t => { const [a, b, c] = String(t || '0:0').split(':').map(Number); return (a || 0) * 3600 + (b || 0) * 60 + (c || 0) };
var hm = s => p2(Math.floor(((s % 86400) + 86400) % 86400 / 3600)) + ':' + p2(Math.floor(((s % 3600) + 3600) % 3600 / 60));
var dur = s => { s = Math.max(0, Math.ceil(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return h ? h + ':' + p2(m) + ':' + p2(x) : p2(m) + ':' + p2(x) };
var dOf = s => { const [y, m, x] = s.split('-').map(Number); return new Date(y, m - 1, x, 12) };
var ymd = d => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
var dDiff = (a, b) => Math.round((dOf(b) - dOf(a)) / 864e5);
var uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
var F = {
  day: new Intl.DateTimeFormat('ar-SA-u-nu-latn', { weekday: 'long' }),
  g: new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }),
  gs: new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'short' }),
  h: new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }),
  t: new Intl.DateTimeFormat('ar-SA-u-nu-latn', { hour: 'numeric', minute: '2-digit' })
};
var DAYS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
var TYPES = { les: 'حصة', brk: 'فسحة', pray: 'صلاة', act: 'نشاط' };
var KINDS = { holiday: 'إجازة', exam: 'اختبارات', special: 'جدول خاص', event: 'مناسبة' };
var TONES = { classic: 'جرس كلاسيكي', triple: 'رنين ثلاثي', soft: 'نغمة هادئة', short: 'تنبيه قصير' };
var ORD = ['', 'الأولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة'];
var PACK = [1, 2, 3, 4, 5].flatMap(n => [['start', 'بداية'], ['end', 'نهاية']].flatMap(([k, l]) => [
  { id: `pack:p${n}-${k}`, name: `${l} الحصة ${ORD[n]}` }, { id: `pack:p${n}-${k}-short`, name: `${l} الحصة ${ORD[n]} · قصير` }]));
var sndName = id => !id ? 'بدون' : id.startsWith('pack:') ? (PACK.find(p => p.id === id) || { name: id }).name
  : id.startsWith('tone:') ? TONES[id.slice(5)] || id : ((S.sounds || []).find(s => s.id === id) || { name: 'ملف محذوف' }).name;
var mediaURL = src => !src ? '' : src.startsWith('media:') ? 'media/' + src.slice(6) : /^(data:|https?:|blob:)/.test(src) ? src : '';

// ===== نصائح الطلاب (المرحلة المتوسطة بنين — جدة) =====
var TIP_CAT = {
  study: { l: 'نصيحة دراسية', c: '#38BDF8', i: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5M8 7h7M8 11h5"/>' },
  health: { l: 'صحتك أولاً', c: '#34D399', i: '<path d="M20.8 5.6a5.5 5.5 0 0 0-7.8 0L12 6.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 22l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z"/>' },
  safety: { l: 'سلامتك', c: '#FB923C', i: '<path d="M12 2l8 4v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6z"/><path d="M9 12l2 2 4-4"/>' },
  digital: { l: 'أمانك الرقمي', c: '#A78BFA', i: '<rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M11 18h2"/><rect x="9" y="9" width="6" height="5" rx="1"/>' },
  manners: { l: 'أخلاقنا', c: '#F472B6', i: '<path d="M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.4 6.8 19.1l1-5.8L3.5 9.2l5.9-.9z"/>' },
  future: { l: 'طموحك', c: '#FBBF24', i: '<path d="M5 21l2-6M19 21l-2-6M12 3l3 8H9z"/><circle cx="12" cy="15" r="3"/>' }
};
var TIPS = [
  ['study', 'ابدأ مذاكرتك بالمادة الأصعب وأنت في كامل تركيزك، واترك الأسهل لآخر الجلسة.'],
  ['study', 'راجع درس اليوم في اليوم نفسه ولو عشر دقائق؛ المراجعة القريبة تحفظ المعلومة أطول.'],
  ['study', 'قسّم مذاكرتك إلى جلسات قصيرة (25 دقيقة) تتخللها استراحة قصيرة.'],
  ['study', 'حين لا تفهم فاكتب سؤالك واسأل معلمك في الحصة التالية؛ لا يوجد سؤال سخيف.'],
  ['study', 'جهّز حقيبتك وزيّك من الليل، فيبدأ صباحك بهدوء ودون تأخر.'],
  ['study', 'تابع واجباتك ودروسك على منصة «مدرستي» أولاً بأول، ولا تؤجلها إلى آخر الأسبوع.'],
  ['study', 'بعد المذاكرة أغلق الكتاب واشرح الدرس بصوتك كأنك المعلم؛ هكذا تعرف ما فهمته فعلاً.'],
  ['health', 'جدة حارة ورطبة أغلب العام: احمل قارورة ماء واشرب بين الحصص، ولا تنتظر العطش.'],
  ['health', 'الفطور يمنحك تركيز الحصص الأولى: بيض أو لبن أو تمر أو شطيرة، بدل الحلويات والمشروبات الغازية.'],
  ['health', 'نم مبكراً: يحتاج طالب المرحلة المتوسطة إلى نحو 9 ساعات نوم ليركّز ويتذكّر.'],
  ['health', 'اجلس معتدلاً، وخفّف حقيبتك بأخذ ما يحتاجه يومك فقط.'],
  ['health', 'تحرّك كل يوم نصف ساعة على الأقل؛ الرياضة تنشّط العقل كما تنشّط الجسم.'],
  ['health', 'اغسل يديك قبل الأكل وبعد دورات المياه؛ عادة بسيطة تحميك وتحمي زملاءك.'],
  ['safety', 'عند بوابة المدرسة لا تعبر بين السيارات، وانتظر حتى تقف سيارة أهلك تماماً.'],
  ['safety', 'اربط حزام الأمان في كل مشوار، مهما كانت المسافة قصيرة.'],
  ['safety', 'اعرف نقطة التجمع في مدرستك، واتبع معلمك بهدوء عند سماع صفارة الإخلاء.'],
  ['safety', 'لا تركض في الممرات والسلالم؛ أغلب إصابات المدارس سببها الاستعجال.'],
  ['digital', 'لا تشارك كلمة مرورك ولا رمز التحقق مع أي أحد، حتى لو قال إنه من المدرسة.'],
  ['digital', 'قبل أن تنشر شيئاً اسأل نفسك: هل أقبل أن يراه أهلي ومعلمي؟'],
  ['digital', 'إن أزعجك أحد في الألعاب أو المحادثات فلا ترد عليه، وأخبر والدك أو المرشد الطلابي.'],
  ['digital', 'حدّد وقتاً للشاشات، وأبعد الجوال عن سريرك قبل النوم بساعة.'],
  ['manners', 'قال ﷺ: «والكلمة الطيبة صدقة» (متفق عليه). ابدأ زملاءك ومعلميك بالسلام.'],
  ['manners', 'إن رأيت زميلاً يتعرّض للتنمّر فلا تكن متفرجاً؛ أبلغ معلمك أو المرشد الطلابي.'],
  ['manners', 'حافظ على نظافة فصلك ودورات المياه؛ المدرسة بيتنا الثاني.'],
  ['manners', 'احترم دورك في الطابور والمقصف؛ النظام يوفّر وقت الجميع.'],
  ['manners', 'صلاة الظهر جماعة في مصلّى المدرسة تنظّم يومك وتريح قلبك.'],
  ['manners', 'بِرّ والديك يبدأ بأشياء صغيرة: احكِ لهما عن يومك وما تعلّمته.'],
  ['future', 'اكتشف موهبتك: انضم إلى نشاط أو نادٍ في المدرسة يقرّبك من شغفك.'],
  ['future', 'ضع لنفسك هدفاً صغيراً كل أسبوع، واحتفل حين تحققه.'],
  ['future', 'الخطأ جزء من التعلّم؛ المهم أن تعرف سببه ولا تكرره.']
].map(([c, t], i) => ({ id: 't' + (i + 1), cat: c, text: t }));

// أنواع المحتوى: إعلانات المدرسة ونشاطها، وشرائح الترحيب
var CTYPES = {
  image: { l: 'صورة', g: 'ad' }, video: { l: 'فيديو', g: 'ad' }, text: { l: 'إعلان نصي', g: 'ad' },
  ach: { l: 'إنجاز', g: 'ach' }, event: { l: 'حدث', g: 'event' }, guide: { l: 'تعليمات', g: 'guide' },
  tip: { l: 'نصيحة', g: 'tip' }, value: { l: 'رسالة اليوم', g: 'value' }, honor: { l: 'لوحة الشرف', g: 'honor' }, lajna: { l: 'لجنة اختبار', g: 'lajna' }
};
// عناصر تلقائية يمكن وضعها في قوائم العرض
var NOW_SPOTS = [{ n: 'طريق المدينة', lat: 21.5640, lng: 39.1960, z: 15 }, { n: 'طريق الحرمين', lat: 21.4980, lng: 39.2330, z: 15 }, { n: 'طريق الملك عبدالعزيز', lat: 21.5330, lng: 39.1750, z: 15 }];
var AUTO = { '@now': 'الساعة والحصة والطقس والمرور', '@welcome': 'الترحيب والتاريخ', '@schedule': 'أوقات الحصص', '@value': 'قيمة الأسبوع', '@events': 'الأحداث القادمة', '@cal': 'التقويم الدراسي (الشهر)',
  '@guide': 'التعليمات (بالتناوب)', '@tip': 'نصيحة للطلاب', '@honor': 'لوحة الشرف', '@exam': 'عدّاد الاختبارات', '@heat': 'تنبيه الحر', '@weather': 'حالة الطقس' };
var VKINDS = { value: 'قيمة الأسبوع', fact: 'هل تعلم؟', nat: 'هويتنا الوطنية' };
// ما يمكن أن تعرضه كل شاشة
var SHOWS = [['welcome', 'الترحيب والتاريخ'], ['schedule', 'أوقات الحصص'], ['value', 'رسالة اليوم'], ['ad', 'الإعلانات'],
  ['ach', 'الإنجازات'], ['honor', 'لوحة الشرف'], ['event', 'الأحداث'], ['cal', 'التقويم الدراسي'], ['now', 'الساعة والطقس والمرور'], ['exam', 'عدّاد الاختبارات'], ['weather', 'حالة الطقس'], ['guide', 'التعليمات'], ['tip', 'نصائح الطلاب']];
var THEMES = [['digital', 'إلكترونية', 'ساعة رقمية كبيرة'], ['analog', 'عقارب', 'ساعة بعقارب كلاسيكية'], ['flip', 'بطاقات', 'أرقام على بطاقات'], ['ring', 'حلقة', 'ساعة رقمية داخل حلقة تقدّم الحصة'], ['split', 'عقارب جانبية', 'ساعة عقارب بجانب بيانات الحصة'], ['aez', 'يا مال العز', 'ملصق «يا مال العز» كاملاً مع ساعة رقمية'], ['aez2', 'يا مال العز (عقارب)', 'ملصق «يا مال العز» كاملاً مع ساعة عقارب']];
var SKINS = [['emerald', 'زمردي', '#0D6B57', '#E3C27A'], ['ocean', 'محيط', '#0B3C5D', '#7DD3FC'], ['royal', 'ملكي', '#2A1B5E', '#C4B5FD'], ['sunset', 'غروب', '#5A2418', '#FDBA74'], ['sand', 'رمال', '#4A3A22', '#F0CD73'], ['night', 'ليلي', '#0A0F1C', '#38BDF8']];
var SCREEN_DEF = () => ({ name: '', theme: '', skin: '', layout: 'main', every: 12, trans: 'mix', vol: 0.9, adsEvery: 3, adsWhen: 'breaks',
  show: { welcome: true, schedule: true, value: true, ad: true, ach: true, honor: true, event: true, cal: true, now: true, exam: true, weather: true, guide: true, tip: true, lajna: true }, slots: [] });

// ===== الحالة =====
var BOOT = window.BELL_SERVER || null;
var LOCAL = !BOOT; // معاينة بلا برنامج: الحفظ في المتصفح
var S = null;
var SRV_OFF = BOOT && BOOT.now ? BOOT.now - Date.now() : 0;
// معاينة وقت آخر: ?at=2026-12-08T09:40 (للعرض فقط، لا يغيّر الجرس)
(function () { const a = new URLSearchParams(location.search).get('at'); if (a && !isNaN(Date.parse(a))) SRV_OFF = Date.parse(a) - Date.now() })();
function loadLocal() { try { return JSON.parse(localStorage.getItem('bell2')) } catch (e) { return null } }
S = BOOT && BOOT.state ? BOOT.state : (loadLocal() || (window.BELL_DEMO && JSON.parse(JSON.stringify(window.BELL_DEMO))) || {});

function migrate(s) {
  if (s.v >= 2) return s;
  const cp = x => JSON.parse(JSON.stringify(x || null));
  // كل جدول يحمل فتراته
  if (!s.profiles || !s.profiles.length) s.profiles = [{ id: 'main', name: 'الجدول المعتاد', periods: s.periods || [] }];
  if (s.active && s.periods && s.periods.length) { const p = s.profiles.find(x => x.id === s.active); if (p && !(p.periods && p.periods.length)) p.periods = s.periods }
  s.profiles.forEach(p => { if (!p.periods) p.periods = [] });
  s.periods = []; s.active = '';
  const C = [], base = o => Object.assign({ id: uid(), on: true, days: [], from: '', to: '', tFrom: '', tTo: '', screens: 'all', dur: 0 }, o);
  (s.ads || []).forEach(a => C.push(base({ id: a.id, type: a.kind === 'image' ? 'image' : a.kind === 'video' ? 'video' : 'text', title: a.title || '', text: a.text || '',
    src: a.src || '', color: a.color || '#38BDF8', mute: !!a.mute, dur: +a.dur || 0, on: a.on !== false, days: a.days || [], from: a.from || '', to: a.to || '', tFrom: a.tFrom || '', tTo: a.tTo || '' })));
  ((s.vals && s.vals.items) || []).forEach(m => C.push(m.kind === 'achieve'
    ? base({ id: m.id, type: 'ach', title: m.title, text: [m.text, m.who].filter(Boolean).join('\n'), on: m.on !== false, from: m.from || '', to: m.to || '' })
    : base({ id: m.id, type: 'value', kind: VKINDS[m.kind] ? m.kind : 'value', title: m.title, text: m.text, on: m.on !== false, from: m.from || '', to: m.to || '' })));
  const W = s.wel || {};
  (W.ach || []).forEach(a => C.push(base({ id: a.id, type: 'ach', title: a.title, text: a.text, img: a.img || '', date: a.date || '', on: !!a.on })));
  (W.events || []).forEach(e => C.push(base({ id: e.id, type: 'event', title: e.title, text: e.text || '', date: e.date || '', on: !!e.on })));
  (W.guide || []).forEach(g => C.push(base({ id: g.id, type: 'guide', title: g.title, text: g.items || '', on: !!g.on })));
  (W.tips || []).forEach(t => C.push(base({ id: t.id, type: 'tip', cat: t.cat || 'manners', text: t.text, on: !!t.on })));
  if (!W.guide) GUIDE_DEF().forEach(g => C.push(base(g)));
  C.forEach((c, i) => { if (!c.id) c.id = 'm' + i });
  s.content = C;
  s.tipsOff = W.tipsOff || [];
  s.welTitle = W.title || 'أهلاً وسهلاً بكم في';
  s.motto = W.motto || 'نتعلّم بشغف… ونبني المستقبل';
  s.bg = cp(s.dispBg) || { img: '', dim: 0.65 };
  if (s.vals) s.trans = s.trans || { on: true, min: 2, pre: 2, snd: '' };
  s.screens = {};
  ['ads', 'adOn', 'adEvery', 'adPer', 'adWhen', 'vals', 'wel', 'dispBg', 'pe', 'classes', 'msg', 'sim', 'simDate', 'simStart', 'simAnchor',
    'lastAuto', 'autoProfile', 'host', 'bellAt', 'att', 'vNow'].forEach(k => delete s[k]);
  s.v = 2;
  return s;
}
function GUIDE_DEF() {
  return [
    { id: 'g1', type: 'guide', title: 'الاصطفاف الصباحي', text: 'احضر قبل الساعة 7:15 صباحاً\nقف في صف فصلك بهدوء وانتظام\nاستمع للإذاعة المدرسية وشارك فيها\nالتزم بالزي المدرسي كاملاً' },
    { id: 'g2', type: 'guide', title: 'آداب الفسحة', text: 'احترم الطابور عند المقصف\nضع المخلفات في سلة النفايات\nلا تركض في الممرات والسلالم\nعُد إلى فصلك فور سماع الجرس' },
    { id: 'g3', type: 'guide', title: 'سلامتك في المدرسة', text: 'اعرف نقطة التجمع وطريق الخروج من فصلك\nلا تعبث بطفايات الحريق وأجهزة الإنذار\nأبلغ معلمك فوراً عند أي إصابة\nانتبه للسيارات عند بوابة المدرسة' },
    { id: 'g4', type: 'guide', title: 'داخل الفصل', text: 'أحضر كتبك وأدواتك كاملة\nاستأذن قبل الكلام وقبل الخروج\nالتزم بتعليمات المدرسة بشأن الجوال\nشارك واسأل؛ مشاركتك جزء من تعلّمك' }];
}
function normalize() {
  if (!S || typeof S !== 'object') S = {};
  migrate(S);
  S.school = S.school || 'مجمع أبحر التعليمي'; if (S.school === 'مجمع أبحر المتوسط') S.school = 'مجمع أبحر التعليمي'; S.theme = S.theme || 'aez2';
  S.profiles = S.profiles && S.profiles.length ? S.profiles : [{ id: 'main', name: 'الجدول المعتاد', periods: [] }];
  S.profiles.forEach(p => (p.periods || (p.periods = [])).forEach(x => { if (!x.snd) x.snd = { start: '', end: '', warn: '', warnMin: 0 } }));
  S.weekMap = S.weekMap || {}; S.weekend = S.weekend || [5, 6]; S.cal = S.cal || []; S.alarms = S.alarms || []; S.sounds = S.sounds || [];
  S.content = S.content || []; S.tipsOff = S.tipsOff || []; S.screens = S.screens || {};
  S.trans = S.trans || { on: true, min: 2, pre: 2, snd: '' };
  S.bg = S.bg || { img: '', dim: 0.65 };
  S.ticker = S.ticker || { on: true, speed: 70, items: [] };
  S.playlists = S.playlists || [];
  if (S.occasion === undefined) S.occasion = null;
  S.prayer = Object.assign({ on: false, offset: 0, snd: 'tone:soft', show: true, lat: 21.5433, lon: 39.1728 }, S.prayer || {});
  S.heat = Object.assign({ mode: 'auto', limit: 40 }, S.heat || {});
  S.wx = Object.assign({ alerts: true }, S.wx || {});
  S.now = Object.assign({ area: 'البساتين', key: '', spots: [] }, S.now || {});
  if (!Array.isArray(S.now.spots) || S.now.spots.length !== 3) S.now.spots = NOW_SPOTS.map(x => Object.assign({}, x));
  S.flash = Object.assign({ on: true, alarm: true }, S.flash || {});
  if (S.volume == null) S.volume = 0.9;
  if (S.calMute == null) S.calMute = true;
  S.welTitle = S.welTitle || 'أهلاً وسهلاً بكم في'; if (S.motto == null) S.motto = '';
  Object.keys(S.screens).forEach(k => { S.screens[k] = Object.assign(SCREEN_DEF(), S.screens[k]); S.screens[k].show = Object.assign(SCREEN_DEF().show, S.screens[k].show); S.screens[k].slots = S.screens[k].slots || [] });
}
var MIGRATED = !(S && S.v >= 2); // الحالة جاءت بصيغة الإصدار السابق
normalize();

var getNow = () => S.paused && S.pauseAt ? new Date(S.pauseAt) : new Date(Date.now() + SRV_OFF);

// ===== اليوم والجدول =====
var prof = id => S.profiles.find(p => p.id === id);
var OFF = x => (+x.off || 0) * 60, SS = p => toS(p.start) + OFF(p), SE = p => toS(p.end) + OFF(p);
function dayInfo(d) {
  const ds = ymd(d), wd = d.getDay(), m = S.cal.filter(e => e.from && e.from <= ds && ds <= (e.to || e.from)), pk = k => m.find(e => e.kind === k);
  const wp = S.weekMap[wd] && prof(S.weekMap[wd]) ? S.weekMap[wd] : '';
  const h = pk('holiday'); if (h) return { off: true, kind: 'holiday', label: h.title };
  const x = pk('exam'), sp = pk('special'), ev = pk('event');
  if (S.weekend.includes(wd) && !x && !sp) return { off: true, kind: 'weekend', label: 'عطلة نهاية الأسبوع' };
  if (x) return { off: false, kind: 'exam', label: x.title, exam: true, profile: prof(x.profile) ? x.profile : prof('exam') ? 'exam' : wp };
  if (sp) return { off: false, kind: 'special', label: sp.title, profile: prof(sp.profile) ? sp.profile : wp };
  return { off: false, kind: 'school', label: ev ? ev.title : 'يوم دراسي', profile: wp };
}
function profileFor(d) {
  const m = S.manualProfile; if (m && m.date === ymd(d) && prof(m.id)) return m.id;
  const p = dayInfo(d).profile; return p || S.profiles[0].id;
}
function dayShift(d) { const x = S.todayShift; return x && x.date === ymd(d) && Math.abs(+x.min || 0) <= 120 ? +x.min || 0 : 0 }
var periodsFor = d => { const sh = dayShift(d), L = [...(prof(profileFor(d)) || S.profiles[0]).periods].filter(p => /^\d/.test(p.start) && /^\d/.test(p.end)); return (sh ? L.map(p => Object.assign({}, p, { off: (+p.off || 0) + sh })) : L).sort((a, b) => SS(a) - SS(b)) };
function daysBack(d) { for (let i = 1; i < 240; i++) { const n = new Date(d); n.setDate(n.getDate() + i); if (!dayInfo(n).off) return i } return 0 }
var WK = {};
function weekNo(d) {
  if (!S.term || !S.term.start) return 0; const n = dDiff(S.term.start, ymd(d)); if (n < 0) return 0;
  const cw = Math.floor(n / 7), key = S.term.start + '|' + cw + '|' + S.cal.length + '|' + S.weekend.join();
  if (WK[key] == null) {
    let c = 0; for (let k = 0; k <= cw; k++) {
      const b = dOf(S.term.start); b.setDate(b.getDate() + k * 7); let sch = false;
      for (let i = 0; i < 7 && !sch; i++) { const x = new Date(b); x.setDate(x.getDate() + i); if (!dayInfo(x).off) sch = true } if (sch) c++
    } WK[key] = c
  }
  return WK[key] <= (S.term.weeks || 18) ? WK[key] : 0;
}
function status(d) {
  const t = d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds() + d.getMilliseconds() / 1000, di = dayInfo(d);
  if (di.off) return { t, ps: [], cur: null, nx: null, rem: 0, tot: 1, title: di.label, type: 'off', off: true, back: daysBack(d), di };
  const ps = periodsFor(d), cur = ps.find(p => SS(p) <= t && t < SE(p)), nx = ps.find(p => SS(p) > t);
  if (cur) return { t, ps, cur, nx, rem: SE(cur) - t, tot: SE(cur) - SS(cur), title: cur.name, type: cur.type, di };
  if (nx) {
    const prev = [...ps].reverse().find(p => SE(p) <= t), a = prev ? SE(prev) : SS(nx) - 3600;
    return { t, ps, cur: null, nx, rem: SS(nx) - t, tot: Math.max(1, SS(nx) - a), title: prev ? 'استراحة بين الفترات' : 'قبل بداية اليوم الدراسي', type: 'gap', di };
  }
  return { t, ps, cur: null, nx: null, rem: 0, tot: 1, title: ps.length ? 'انتهى اليوم الدراسي' : 'لا حصص اليوم', type: 'done', di };
}
// دقائق الانتقال: أول دقائق الحصة، ودقائق ما قبلها بعد الفسحة والاصطفاف
function transInfo(st) {
  const T = S.trans; if (!T || !T.on || st.off || S.paused) return null;
  if (st.cur && st.cur.type === 'les') { const tot = (+T.min || 0) * 60, el = st.t - SS(st.cur); if (tot > 0 && el >= 0 && el < tot) return { mode: 'in', rem: tot - el, tot, name: st.cur.name } }
  if ((!st.cur || st.cur.type !== 'les') && st.nx && st.nx.type === 'les') { const pre = (+T.pre || 0) * 60, r = SS(st.nx) - st.t; if (pre > 0 && r > 0 && r <= pre) return { mode: 'pre', rem: r, tot: pre, name: st.nx.name } }
  return null;
}

// ===== المحتوى =====
// هل يظهر العنصر الآن على هذه الشاشة؟
function itemLive(it, d, screenId) {
  if (!it.on) return false;
  const ds = ymd(d), t = d.getHours() * 60 + d.getMinutes();
  if (it.from && ds < it.from) return false;
  if (it.to && ds > it.to) return false;
  if (it.days && it.days.length && !it.days.includes(d.getDay())) return false;
  if (it.tFrom && t < toS(it.tFrom) / 60) return false;
  if (it.tTo && t >= toS(it.tTo) / 60) return false;
  if (screenId && it.screens !== 'all' && !(Array.isArray(it.screens) && it.screens.includes(screenId))) return false;
  if (it.type === 'event' && it.date && it.date < ds) return false;
  if (it.type === 'image' && !it.src) return false;
  if (it.type === 'video' && !it.src) return false;
  return true;
}
// رسالة اليوم: قيمة الأسبوع بالتناوب حسب رقم الأسبوع، والقيمة المؤرخة تحل محلها
function weekValue(d, screenId) {
  const L = S.content.filter(m => m.type === 'value' && (m.kind || 'value') === 'value' && itemLive(m, d, screenId));
  const dated = L.filter(m => m.from || m.to); if (dated.length) return dated[0];
  return L.length ? L[((weekNo(d) || 1) - 1) % L.length] : null;
}
function tipsLive() { const off = new Set(S.tipsOff); return [...TIPS.filter(t => !off.has(t.id)), ...S.content.filter(t => t.type === 'tip' && t.on && t.text)] }
function upcomingEvents(d, screenId) {
  const ds = ymd(d), L = ymd(new Date(d.getTime() + 75 * 864e5)), out = [];
  S.cal.filter(e => e.from && (e.to || e.from) >= ds && e.from <= L).forEach(e => out.push({ title: e.title, date: e.from < ds ? ds : e.from, now: e.from <= ds, kind: e.kind }));
  S.content.filter(e => e.type === 'event' && e.title && e.date && itemLive(e, d, screenId)).forEach(e => out.push({ title: e.title, date: e.date, text: e.text, kind: 'custom' }));
  return out.sort((a, b) => a.date < b.date ? -1 : 1).slice(0, 5);
}

// ===== الاتصال بالبرنامج =====
var PIN = ''; try { PIN = localStorage.getItem('bellPin') || '' } catch (e) { }
var hdr = json => { const h = {}; if (json) h['Content-Type'] = 'application/json'; if (PIN) h['X-Bell-Pin'] = PIN; return h };
var onNeedPin = null; // تعرّفه لوحة التحكم
async function api(url, opt) {
  opt = opt || {}; let r = await fetch(url, opt);
  if (r.status === 401 && onNeedPin) { await onNeedPin(); opt.headers = Object.assign({}, opt.headers, { 'X-Bell-Pin': PIN }); r = await fetch(url, opt) }
  return r;
}
var post = (url, body) => api(url, { method: 'POST', headers: hdr(!!body), body: body ? JSON.stringify(body) : undefined });
function connect(handlers, query) {
  if (LOCAL || !window.EventSource) return null;
  const es = new EventSource('api/events' + (query || ''));
  Object.keys(handlers).forEach(k => es.addEventListener(k, e => { let v = null; try { v = JSON.parse(e.data) } catch (x) { v = e.data } handlers[k](v) }));
  return es;
}


// ===== الإصدار 2.1 =====
var WEATHER = BOOT ? BOOT.weather || null : (window.BELL_DEMO_WEATHER || null);
// وقت الظهر: زوال الشمس بمعادلة الوقت لموقع المدرسة (يطابق محرك البرنامج)
function dhuhrSec(d) {
  const P = S.prayer, lon = +P.lon || 39.1728, n = Math.floor((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(d.getFullYear(), 0, 0)) / 864e5);
  const g = 2 * Math.PI / 365 * (n - 1), eot = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const tz = -d.getTimezoneOffset();
  return Math.round(720 - 4 * lon - eot + tz + (+P.offset || 0)) * 60;
}
function prayerNow(d, st) { if (!S.prayer.on || !S.prayer.show || st.off) return false; const t = st.t, a = dhuhrSec(d); return t >= a && t < a + 15 * 60 }
// أقرب اختبارات خلال 21 يوماً
function examSoon(d) {
  const ds = ymd(d), e = S.cal.filter(x => x.kind === 'exam' && x.from >= ds).sort((a, b) => a.from < b.from ? -1 : 1)[0];
  if (!e) return null; const n = dDiff(ds, e.from); return n <= 21 ? { title: e.title, days: n, date: e.from } : null;
}

// ===== الطقس وتنبيهات المركز الوطني للأرصاد =====
var WXL = { red: { c: '#DC2626', l: 'الإنذار الأحمر' }, orange: { c: '#EA580C', l: 'الإنذار البرتقالي' }, yellow: { c: '#CA8A04', l: 'الإنذار الأصفر' } };
// التنبيهات السارية الآن أو التي تبدأ خلال 24 ساعة
function wxAlerts(d) {
  if (!WEATHER || !S.wx || S.wx.alerts === false) return [];
  const t = (d || getNow()).getTime();
  return (WEATHER.alerts || []).filter(a => (!a.to || a.to > t) && (!a.from || a.from - t < 864e5));
}
function wxOn(a, d) { return !a.from || a.from <= (d || getNow()).getTime() }
var wxT = ms => new Date(ms).toLocaleTimeString('ar-SA-u-nu-latn', { hour: 'numeric', minute: '2-digit' });
function wxSpan(a, d) {
  const now = d || getNow(), same = x => new Date(x).toDateString() === now.toDateString(), day = x => same(x) ? '' : new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn', { weekday: 'long' }).format(new Date(x)) + ' ';
  if (!a.from && !a.to) return '';
  if (wxOn(a, now)) return a.to ? 'حتى ' + day(a.to) + wxT(a.to) : 'ساري الآن';
  const sd = a.to && new Date(a.from).toDateString() === new Date(a.to).toDateString();
  return 'من ' + day(a.from) + wxT(a.from) + (a.to ? ' إلى ' + (sd ? '' : day(a.to)) + wxT(a.to) : '');
}
function wxIcon(code, cond, night) {
  const c = cond || '';
  if (night && !/رعد|مطر|أمطار|رذاذ|زخات|غبار|أترب|رمل|ضباب|شبورة|تدني|رياح/.test(c) && !(code >= 45)) return code === 3 || /^غائم$/.test(c) ? '☁️' : '🌙';
  if (/رعد/.test(c) || code >= 95) return '⛈️';
  if (/مطر|أمطار|رذاذ|زخات/.test(c) || (code >= 51 && code <= 82)) return '🌧️';
  if (/غبار|أترب|رمل/.test(c)) return '🌪️';
  if (/ضباب|شبورة|تدني/.test(c) || code === 45 || code === 48) return '🌫️';
  if (/رياح/.test(c)) return '💨';
  if (/غائم جزئ|سحب متفرقة/.test(c) || code === 2) return '⛅';
  if (/غائم|سحب/.test(c) || code === 3) return '☁️';
  if (code === 1) return '🌤️';
  return '☀️';
}
// إرشادات مدرسية بحسب نوع التنبيه
function wxAdvice(ev) {
  const e = ev || '';
  if (/سيول|أمطار|مطر|رعد|برد/.test(e)) return ['ابتعد عن مجاري السيول وتجمعات المياه', 'انتظر داخل المبنى حتى يأذن المعلم بالخروج', 'لا تقترب من أعمدة الكهرباء وأسلاكها'];
  if (/غبار|أترب|رمل/.test(e)) return ['ابقَ داخل الفصل وأغلق النوافذ', 'من لديه ربو يخبر معلمه ويحمل بخّاخه', 'غطِّ أنفك وفمك إن اضطررت للخروج'];
  if (/ضباب|رؤية/.test(e)) return ['انتبه للسيارات عند بوابة المدرسة', 'لا تعبر الطريق إلا مع المرور أو المعلم'];
  if (/رياح|أمواج/.test(e)) return ['ابتعد عن اللوحات والأشياء القابلة للسقوط', 'لا تقترب من البحر والشواطئ', 'انتبه عند البوابة والطرق'];
  if (/حار|حرار/.test(e)) return ['اشرب الماء في كل فسحة وبين الحصص', 'ابقَ في الظل وتجنّب الشمس المباشرة'];
  if (/رياح|أمواج/.test(e)) return ['ابتعد عن اللوحات والأشياء القابلة للسقوط', 'لا تقترب من البحر والشواطئ', 'انتبه عند البوابة والطرق'];
  return ['اتبع تعليمات المعلمين', 'تابع إعلانات المدرسة'];
}
function wxNight(d) { const h = (d || getNow()).getHours(); return h < 6 || h >= 18 }
function wxSrc() { return WEATHER && WEATHER.src === 'ncm' ? 'المركز الوطني للأرصاد' : 'Open-Meteo' }
function heatActive() { const H = S.heat; if (H.mode === 'on') return true; if (H.mode !== 'auto' || !WEATHER) return false; return (WEATHER.max || 0) >= +H.limit || (WEATHER.feels || 0) >= +H.limit + 4 }
function tickerLive(d) { if (!S.ticker.on) return []; const ds = ymd(d); return S.ticker.items.filter(x => x.on && x.text && (!x.until || x.until >= ds)).map(x => x.text) }
// قائمة العرض الفعالة لشاشة: وضع المناسبة أولاً، ثم مواعيد الشاشة
function occasionLive(d) { const O = S.occasion; return O && O.pl && (!O.until || d.getTime() < O.until) && S.playlists.find(p => p.id === O.pl) ? O : null }
function playlistFor(id, d) {
  const O = occasionLive(d); if (O && (O.screens === 'all' || !O.screens || (Array.isArray(O.screens) && O.screens.includes(id)))) return { pl: S.playlists.find(p => p.id === O.pl), occ: O };
  const c = S.screens[id]; if (!c || !c.slots) return null; const t = d.getHours() * 60 + d.getMinutes(), wd = d.getDay();
  const sl = c.slots.find(x => x.pl && x.from && x.to && toS(x.from) / 60 <= t && t < toS(x.to) / 60 && (!x.days || !x.days.length || x.days.includes(wd)));
  const pl = sl && S.playlists.find(p => p.id === sl.pl); return pl ? { pl } : null;
}
