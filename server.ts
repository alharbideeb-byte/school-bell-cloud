// الجرس المدرسي — الخادم السحابي (Bun + Postgres). يقدّم لوحة الإدارة والشاشات وصفحة النشر
// بلا جهاز المدرسة. الحالة والصور تُحفظ في قاعدة البيانات. الرنين الصوتي ليس هنا.
import { join } from "node:path";
import { timingSafeEqual } from "node:crypto";

const APP = "cloud-1.0";
const PORT = Number(Bun.env.PORT || 8080);
const PUB = join(import.meta.dir, "public");
const enc = new TextEncoder();

// ===== التخزين =====
interface Store {
  get(k: string): Promise<string | null>;
  set(k: string, v: string): Promise<void>;
  putMedia(name: string, ct: string, data: Uint8Array): Promise<void>;
  mediaInfo(name: string): Promise<{ ct: string; size: number } | null>;
  mediaData(name: string, start?: number, len?: number): Promise<Uint8Array | null>;
}
class MemStore implements Store {
  kv = new Map<string, string>();
  md = new Map<string, { ct: string; data: Uint8Array }>();
  async get(k: string) { return this.kv.get(k) ?? null; }
  async set(k: string, v: string) { this.kv.set(k, v); }
  async putMedia(n: string, ct: string, d: Uint8Array) { this.md.set(n, { ct, data: d }); }
  async mediaInfo(n: string) { const m = this.md.get(n); return m ? { ct: m.ct, size: m.data.length } : null; }
  async mediaData(n: string, s = 0, l?: number) { const m = this.md.get(n); return m ? m.data.subarray(s, l === undefined ? undefined : s + l) : null; }
}
async function pgStore(url: string): Promise<Store> {
  const { SQL } = await import("bun");
  const db = new SQL(url);
  await db`create table if not exists kv (k text primary key, v text not null)`;
  await db`create table if not exists media (name text primary key, ct text not null, size int not null, data bytea not null, at timestamptz default now())`;
  return {
    async get(k) { const r = await db`select v from kv where k=${k}`; return r.length ? r[0].v : null; },
    async set(k, v) { await db`insert into kv(k,v) values (${k},${v}) on conflict (k) do update set v=excluded.v`; },
    async putMedia(name, ct, data) { await db`insert into media(name,ct,size,data) values (${name},${ct},${data.length},${data}) on conflict (name) do update set ct=excluded.ct,size=excluded.size,data=excluded.data,at=now()`; },
    async mediaInfo(name) { const r = await db`select ct,size from media where name=${name}`; return r.length ? { ct: r[0].ct, size: Number(r[0].size) } : null; },
    async mediaData(name, s = 0, l) {
      if (l === undefined) { const r = await db`select data from media where name=${name}`; return r.length ? new Uint8Array(r[0].data).subarray(s) : null; }
      const r = await db`select substring(data from ${s + 1} for ${l}) as d from media where name=${name}`;
      return r.length ? new Uint8Array(r[0].d) : null;
    },
  };
}
const dbUrl = Bun.env.DATABASE_URL || Bun.env.POSTGRES_URL || "";
const store: Store = dbUrl ? await pgStore(dbUrl) : new MemStore();
if (!dbUrl) console.warn("تحذير: لا DATABASE_URL، التخزين في الذاكرة فقط");

type Sub = { c: ReadableStreamDefaultController; screen: string; t: any };
const subs = new Set<Sub>();

// ===== الحالة =====
const defaultState = await Bun.file(join(PUB, "default-state.json")).text();
let stateRaw = (await store.get("state")) || defaultState;
let version = Number((await store.get("version")) || 1);
async function saveState(raw: string): Promise<number> {
  stateRaw = raw; version++;
  await store.set("state", raw);
  await store.set("version", String(version));
  publish("state", JSON.stringify({ version }));
  return version;
}

// ترقية لمرة واحدة: جدول اختبارات الفترة الأولى 1448 (7:30–9:30 مع نغمة منتصف الوقت)
if (!(await store.get("mig:exam1448"))) {
  try {
    const st = JSON.parse(stateRaw);
    const mk = (id: string, name: string, type: string, start: string, end: string, snd: any) => ({ id, name, type, start, end, snd });
    const per = [
      mk("p0", "دخول الطلاب إلى اللجان", "act", "07:00", "07:30", { start: "tone:triple", end: "", warn: "", warnMin: 0 }),
      mk("p1", "الاختبار — النصف الأول", "les", "07:30", "08:30", { start: "pack:p1-start", end: "", warn: "", warnMin: 0 }),
      mk("p2", "الاختبار — النصف الثاني", "les", "08:30", "09:30", { start: "tone:soft", end: "pack:p1-end-short", warn: "tone:short", warnMin: 10 }),
    ];
    st.profiles = (st.profiles || []).filter((p: any) => p.id !== "exam");
    st.profiles.push({ id: "exam", name: "جدول الاختبارات — الفترة الأولى 1448", periods: per });
    st.cal = (st.cal || []).filter((e: any) => e.id !== "c6");
    st.cal.push({ id: "c6", title: "اختبارات نهاية الفترة الدراسية الأولى", kind: "exam", from: "2027-01-03", to: "2027-01-06", profile: "exam" });
    await saveState(JSON.stringify(st));
    await store.set("mig:exam1448", "1");
  } catch (e) { console.error("exam migration failed", e); }
}

// ترقية لمرة واحدة: اختبار الرياضيات ساعتان ونصف (الأحد 3 يناير 2027)
if (!(await store.get("mig:exam1448b"))) {
  try {
    const st = JSON.parse(stateRaw);
    const mk = (id: string, name: string, type: string, start: string, end: string, snd: any) => ({ id, name, type, start, end, snd });
    st.profiles = (st.profiles || []).filter((p: any) => p.id !== "examMath");
    st.profiles.push({ id: "examMath", name: "اختبار الرياضيات — ساعتان ونصف", periods: [
      mk("p0", "دخول الطلاب إلى اللجان", "act", "07:00", "07:30", { start: "tone:triple", end: "", warn: "", warnMin: 0 }),
      mk("p1", "الاختبار — النصف الأول", "les", "07:30", "08:45", { start: "pack:p1-start", end: "", warn: "", warnMin: 0 }),
      mk("p2", "الاختبار — النصف الثاني", "les", "08:45", "10:00", { start: "tone:soft", end: "pack:p1-end-short", warn: "tone:short", warnMin: 10 }),
    ] });
    st.cal = (st.cal || []).filter((e: any) => e.id !== "c6" && e.id !== "c6a" && e.id !== "c6b");
    st.cal.push({ id: "c6a", title: "اختبار الرياضيات", kind: "exam", from: "2027-01-03", to: "2027-01-03", profile: "examMath" });
    st.cal.push({ id: "c6b", title: "اختبارات نهاية الفترة الدراسية الأولى", kind: "exam", from: "2027-01-04", to: "2027-01-06", profile: "exam" });
    await saveState(JSON.stringify(st));
    await store.set("mig:exam1448b", "1");
  } catch (e) { console.error("exam migration b failed", e); }
}

// ترقية لمرة واحدة: العلوم ساعتان ونصف (الثلاثاء 5 يناير 2027)
if (!(await store.get("mig:exam1448c"))) {
  try {
    const st = JSON.parse(stateRaw);
    const m = (st.profiles || []).find((p: any) => p.id === "examMath");
    if (m) m.name = "اختبار ساعتان ونصف (الرياضيات والعلوم)";
    st.cal = (st.cal || []).filter((e: any) => !["c6a", "c6b", "c6c", "c6d"].includes(e.id));
    st.cal.push({ id: "c6a", title: "اختبار الرياضيات", kind: "exam", from: "2027-01-03", to: "2027-01-03", profile: "examMath" });
    st.cal.push({ id: "c6b", title: "اختبار لغتي", kind: "exam", from: "2027-01-04", to: "2027-01-04", profile: "exam" });
    st.cal.push({ id: "c6c", title: "اختبار العلوم", kind: "exam", from: "2027-01-05", to: "2027-01-05", profile: "examMath" });
    st.cal.push({ id: "c6d", title: "اختبار اللغة الإنجليزية", kind: "exam", from: "2027-01-06", to: "2027-01-06", profile: "exam" });
    await saveState(JSON.stringify(st));
    await store.set("mig:exam1448c", "1");
  } catch (e) { console.error("exam migration c failed", e); }
}

// ترقية لمرة واحدة: دخول اللجان يبدأ 7:15
if (!(await store.get("mig:exam1448d"))) {
  try {
    const st = JSON.parse(stateRaw);
    for (const p of st.profiles || []) if (p.id === "exam" || p.id === "examMath") { const x = (p.periods || []).find((q: any) => q.id === "p0"); if (x) x.start = "07:15"; }
    await saveState(JSON.stringify(st));
    await store.set("mig:exam1448d", "1");
  } catch (e) { console.error("exam migration d failed", e); }
}

// ترقية لمرة واحدة: إعلان جدول الاختبارات على الشاشات
if (!(await store.get("mig:examAd1448"))) {
  try {
    const st = JSON.parse(stateRaw);
    const item = { id: "adExam1448", kind: "text", type: "text", title: "جدول اختبارات نهاية الفترة الأولى ١٤٤٨هـ", color: "#E3C27A", dur: 25, on: true, days: [0, 1, 2, 3, 4], from: "2026-12-27", to: "2027-01-06", tFrom: "", tTo: "", screens: "all",
      text: "الأحد ٢٥/٧ — رياضيات — ٧:٣٠ إلى ١٠:٠٠\nالاثنين ٢٦/٧ — لغتي — ٧:٣٠ إلى ٩:٣٠\nالثلاثاء ٢٧/٧ — علوم — ٧:٣٠ إلى ١٠:٠٠\nالأربعاء ٢٨/٧ — لغة إنجليزية — ٧:٣٠ إلى ٩:٣٠\nدخول اللجان ٧:١٥ والاختبار يبدأ ٧:٣٠ تماماً\nأحضر قلم حبر وقلم رصاص HB2 وأدواتك" };
    const key = Array.isArray(st.content) ? "content" : "ads";
    st[key] = (st[key] || []).filter((x: any) => x.id !== item.id).concat([item]);
    await saveState(JSON.stringify(st));
    await store.set("mig:examAd1448", "1");
  } catch (e) { console.error("exam ad migration failed", e); }
}

// ترقية لمرة واحدة: لجان الاختبارات (17 لجنة، دون أسماء)
if (!(await store.get("mig:lajan1448"))) {
  try {
    const st = JSON.parse(stateRaw);
    const ar = (n: number | string) => String(n).replace(/[0-9]/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);
    // [رقم، مقر، أول، ثاني، ثالث، العدد]
    const rows: [number, string, number, number, number, number][] = [
      [1, "1 / 1", 11, 9, 11, 31], [2, "1 / 2", 11, 9, 11, 31], [3, "1 / 3", 11, 9, 11, 31], [4, "1 / 4", 11, 9, 11, 31], [5, "1 / 5", 11, 9, 11, 31],
      [6, "1 / 6", 10, 9, 10, 29], [7, "2 / 1", 10, 9, 10, 29], [8, "2 / 2", 10, 9, 10, 29], [9, "3 / 1", 10, 9, 10, 29],
      [10, "2 / 4", 10, 10, 10, 30], [11, "2 / 5", 10, 10, 10, 30], [12, "2 / 3", 10, 10, 10, 30],
      [13, "3 / 2", 10, 10, 10, 30], [14, "3 / 3", 10, 10, 10, 30], [15, "3 / 4", 10, 10, 10, 30], [16, "3 / 5", 10, 10, 10, 30],
    ];
    const base = { type: "lajna", on: true, days: [] as number[], from: "2027-01-03", to: "2027-01-06", tFrom: "", tTo: "", screens: "all", dur: 0 };
    const items: any[] = rows.map(([n, v, a, b, c, tot]) => ({ ...base, id: "lj" + String(n).padStart(2, "0"), title: "اللجنة " + ar(n), color: "#818CF8",
      text: [ar(v), "أول متوسط " + ar(a) + " · ثاني متوسط " + ar(b) + " · ثالث متوسط " + ar(c), "العدد في اللجنة: " + ar(tot) + " طالباً"].join("\n") }));
    items.push({ ...base, id: "lj17", title: "اللجنة " + ar(17), color: "#818CF8",
      text: ["معمل الحاسب", "صعوبات تعلم: أول ١٣ · ثاني ٧ · ثالث ٥", "انتساب: ثاني ١ · ثالث ٢", ].join("\n") });
    const key = Array.isArray(st.content) ? "content" : "ads";
    st[key] = (st[key] || []).filter((x: any) => !/^lj\d\d$/.test(x.id)).concat(items);
    await saveState(JSON.stringify(st));
    await store.set("mig:lajan1448", "1");
  } catch (e) { console.error("lajan migration failed", e); }
}

// ترقية لمرة واحدة: المقر = الصف / الفصل
if (!(await store.get("mig:lajan1448b"))) {
  try {
    const st = JSON.parse(stateRaw);
    const key = Array.isArray(st.content) ? "content" : "ads";
    const ar = (n: string) => n.replace(/[0-9]/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);
    const V: Record<string, string> = { "1 / 1": "", };
    const venues = ["1 / 1", "1 / 2", "1 / 3", "1 / 4", "1 / 5", "1 / 6", "2 / 1", "2 / 2", "3 / 1", "2 / 4", "2 / 5", "2 / 3", "3 / 2", "3 / 3", "3 / 4", "3 / 5"];
    const GR = ["", "أول متوسط", "ثاني متوسط", "ثالث متوسط"];
    for (const x of st[key] || []) {
      const m = /^lj(\d\d)$/.exec(x.id || ""); if (!m) continue;
      const n = Number(m[1]); if (n < 1 || n > 16) continue;
      const [g, c] = venues[n - 1].split(" / ");
      const L = String(x.text || "").split("\n"); L[0] = GR[Number(g)] + " / فصل " + ar(c); x.text = L.join("\n");
    }
    await saveState(JSON.stringify(st));
    await store.set("mig:lajan1448b", "1");
  } catch (e) { console.error("lajan migration b failed", e); }
}

// ترقية لمرة واحدة: المقر بالكلمات (أولى / أول)
if (!(await store.get("mig:lajan1448c"))) {
  try {
    const st = JSON.parse(stateRaw);
    const key = Array.isArray(st.content) ? "content" : "ads";
    const venues = ["1 / 1", "1 / 2", "1 / 3", "1 / 4", "1 / 5", "1 / 6", "2 / 1", "2 / 2", "3 / 1", "2 / 4", "2 / 5", "2 / 3", "3 / 2", "3 / 3", "3 / 4", "3 / 5"];
    const G = ["", "أولى", "ثانية", "ثالثة"], C = ["", "أول", "ثاني", "ثالث", "رابع", "خامس", "سادس"];
    for (const x of st[key] || []) {
      const m = /^lj(\d\d)$/.exec(x.id || ""); if (!m) continue;
      const n = Number(m[1]); if (n < 1 || n > 16) continue;
      const [g, c] = venues[n - 1].split(" / ");
      const L = String(x.text || "").split("\n"); L[0] = G[Number(g)] + " / " + C[Number(c)]; x.text = L.join("\n");
    }
    await saveState(JSON.stringify(st));
    await store.set("mig:lajan1448c", "1");
  } catch (e) { console.error("lajan migration c failed", e); }
}

// ترقية لمرة واحدة: عرض شرائح اللجان من اليوم (30 ديسمبر 2026) بدل بداية الاختبارات
if (!(await store.get("mig:lajan1448d"))) {
  try {
    const st = JSON.parse(stateRaw);
    const key = Array.isArray(st.content) ? "content" : "ads";
    for (const x of st[key] || []) if (/^lj\d\d$/.test(x.id || "")) x.from = "2026-12-30";
    await saveState(JSON.stringify(st));
    await store.set("mig:lajan1448d", "1");
  } catch (e) { console.error("lajan migration d failed", e); }
}

// ترقية لمرة واحدة: لغتي ساعتان ونصف، والعلوم ساعتان
if (!(await store.get("mig:exam1448e"))) {
  try {
    const st = JSON.parse(stateRaw);
    const key = Array.isArray(st.content) ? "content" : "ads";
    for (const e of st.cal || []) { if (e.id === "c6b") e.profile = "examMath"; if (e.id === "c6c") e.profile = "exam"; }
    for (const p of st.profiles || []) {
      if (p.id === "examMath") p.name = "اختبار ساعتان ونصف (الرياضيات ولغتي)";
      if (p.id === "exam") p.name = "اختبار ساعتان (العلوم والإنجليزي)";
    }
    for (const x of st[key] || []) if (x.id === "adExam1448" && typeof x.text === "string") {
      x.text = x.text.replace(/الاثنين ٢٦\/٧ — لغتي — [^\n]*/, "الاثنين ٢٦/٧ — لغتي — ٧:٣٠ إلى ١٠:٠٠").replace(/الثلاثاء ٢٧\/٧ — علوم — [^\n]*/, "الثلاثاء ٢٧/٧ — علوم — ٧:٣٠ إلى ٩:٣٠");
    }
    await saveState(JSON.stringify(st));
    await store.set("mig:exam1448e", "1");
  } catch (e) { console.error("exam migration e failed", e); }
}

async function editContent(fn: (l: any[]) => any[]) {
  const st = JSON.parse(stateRaw);
  st.content = fn(Array.isArray(st.content) ? st.content : []);
  await saveState(JSON.stringify(st));
}

// ===== الإعدادات =====
function rnd(n: number, alpha = "abcdefghjkmnpqrstuvwxyz23456789") {
  const a = crypto.getRandomValues(new Uint8Array(n));
  return [...a].map((x) => alpha[x % alpha.length]).join("");
}
type PostCfg = { code: string; approve: boolean; pairAuto: boolean };
let postCfg: PostCfg = JSON.parse((await store.get("postcfg")) || "null") || { code: rnd(10), approve: false, pairAuto: true };
await store.set("postcfg", JSON.stringify(postCfg));
let pinOverride = (await store.get("pin")) || "";
const getPin = () => pinOverride || (Bun.env.ADMIN_PIN || "").trim();

function eq(a: string, b: string) {
  const x = enc.encode(a), y = enc.encode(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
const fails = new Map<string, { n: number; until: number }>();
function ipOf(req: Request, server: any): string {
  return req.headers.get("x-real-ip") || (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || server.requestIP(req)?.address || "0.0.0.0";
}
function locked(ip: string) { const f = fails.get(ip); return !!f && f.until > Date.now(); }
function fail(ip: string) {
  const f = fails.get(ip) || { n: 0, until: 0 };
  if (f.until && f.until < Date.now()) { f.n = 0; f.until = 0; }
  if (++f.n >= 8) { f.until = Date.now() + 15 * 60000; f.n = 0; }
  fails.set(ip, f);
}
// "admin" | "post" | "" (بلا صلاحية) | "locked"
function authOf(req: Request, ip: string, u: URL): "admin" | "post" | "" | "locked" {
  const pin = req.headers.get("x-bell-pin") || "", pc = req.headers.get("x-bell-post") || "";
  if (!pin && !pc) return "";
  if (locked(ip)) return "locked";
  const P = getPin();
  if (pin && P && eq(pin, P)) return "admin";
  if (pc && eq(pc.toLowerCase(), postCfg.code)) return "post";
  fail(ip);
  return "";
}

// ===== البث =====
function publish(ev: string, data: string) {
  const msg = enc.encode(`event: ${ev}\ndata: ${data}\n\n`);
  for (const s of subs) { try { s.c.enqueue(msg); } catch { subs.delete(s); } }
}

// ===== الشاشات =====
type Scr = { id: string; ip: string; ua: string; size: string; showing: string; since: number; seen: number; conns: number; ack?: number; live?: boolean; err?: string; caps?: string; cur?: string; kind?: string; saved?: number };
const screens = new Map<string, Scr>();
const SID = /^[0-9]{4}$/;
// القائمة تُحفظ في القاعدة: تبقى الشاشات (غير متصلة) بعد كل تحديث للخادم بدل أن تُمحى
try {
  const reg = JSON.parse((await store.get("scrreg")) || "{}");
  for (const [k, v] of Object.entries<any>(reg)) if (SID.test(k)) screens.set(k, { id: k, ip: String(v.ip || ""), ua: String(v.ua || ""), size: String(v.size || ""), showing: "", since: +v.since || Date.now(), seen: +v.seen || 0, conns: 0, caps: v.caps, kind: v.kind, saved: Date.now() });
} catch {}
let regT: any = null;
function saveReg() {
  clearTimeout(regT);
  regT = setTimeout(() => { const o: any = {}; for (const [k, s] of screens) o[k] = { ip: s.ip, ua: s.ua, size: s.size, since: s.since, seen: s.seen, caps: s.caps, kind: s.kind }; store.set("scrreg", JSON.stringify(o)).catch(() => {}); }, 4000);
}
function scrTouch(id: string, ip: string, ua: string): Scr {
  let s = screens.get(id);
  if (!s) { s = { id, ip, ua: ua.slice(0, 160), size: "", showing: "", since: Date.now(), seen: Date.now(), conns: 0 }; screens.set(id, s); saveReg(); }
  s.ip = ip; s.ua = ua.slice(0, 160); s.seen = Date.now();
  if (!s.saved || s.seen - s.saved > 120000) { s.saved = s.seen; saveReg(); }
  return s;
}
const isOn = (s: Scr) => s.conns > 0 || Date.now() - s.seen < 75000;
function screensJSON() {
  return JSON.stringify([...screens.values()].map((s) => ({ id: s.id, ip: s.ip, ua: s.ua, size: s.size, showing: s.showing, since: s.since, seen: s.seen, kind: s.kind, online: isOn(s), ack: s.ack, live: s.live, err: s.err, caps: s.caps, cur: s.cur }))
    .sort((a, b) => (Number(b.online) - Number(a.online)) || a.id.localeCompare(b.id)));
}
type Cmd = { seq: number; to: string; cmd: string; item?: any; secs?: number; at: number };
let cmdSeq = Math.floor(Date.now() / 1000);
const cmds: Cmd[] = [];
function pushCmd(c: Omit<Cmd, "seq" | "at">): number {
  const x: Cmd = { ...c, seq: ++cmdSeq, at: Date.now() };
  cmds.push(x);
  while (cmds.length > 100 || (cmds[0] && Date.now() - cmds[0].at > 600000)) cmds.shift();
  publish("cmd", JSON.stringify(x));
  return [...screens.values()].filter((s) => isOn(s) && (c.to === "all" || c.to === s.id)).length;
}

// ===== الطقس (Open-Meteo) =====
let weather: any = null;
const WMO: Record<number, string> = { 0: "صافٍ", 1: "صافٍ غالباً", 2: "غائم جزئياً", 3: "غائم", 45: "ضباب", 48: "ضباب", 51: "رذاذ خفيف", 53: "رذاذ", 55: "رذاذ كثيف", 61: "مطر خفيف", 63: "مطر", 65: "مطر غزير", 80: "زخات مطر", 81: "زخات مطر", 82: "زخات غزيرة", 95: "عاصفة رعدية", 96: "عاصفة رعدية", 99: "عاصفة رعدية" };
async function loadWeather() {
  try {
    const r = await fetch("https://api.open-meteo.com/v1/forecast?latitude=21.5433&longitude=39.1728&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,weather_code&timezone=auto&forecast_days=6", { signal: AbortSignal.timeout(10000) });
    if (!r.ok) return;
    const j: any = await r.json();
    const days = (j.daily.time as string[]).map((t, i) => ({ date: t, min: j.daily.temperature_2m_min[i], max: j.daily.temperature_2m_max[i], code: j.daily.weather_code[i] ?? -1 }));
    const today = days.shift()!;
    weather = { temp: j.current.temperature_2m, feels: j.current.apparent_temperature, hum: j.current.relative_humidity_2m, max: today.max, min: today.min, wind: j.current.wind_speed_10m, cond: WMO[j.current.weather_code] || "—", code: j.current.weather_code, src: "om", at: Date.now(), days, alerts: [], place: "جدة", alertAt: 0 };
    publish("weather", JSON.stringify(weather));
  } catch {}
}
if (!Bun.env.NO_WEATHER) { loadWeather(); setInterval(loadWeather, 30 * 60000); }

// ===== مساعدات =====
const json = (o: any, status = 200, extra: Record<string, string> = {}) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra } });
const err = (msg: string, status = 400) => json({ error: msg }, status);
const MEDIA_NAME = /^[a-z0-9]{6,40}\.[a-z0-9]{2,5}$/;
const MIME: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime", m4v: "video/mp4", svg: "image/svg+xml" };
const clip = (x: any, n: number) => String(x ?? "").trim().slice(0, n);
const stNow = () => { try { return JSON.parse(stateRaw); } catch { return {}; } };
const origin = (u: URL, req: Request) => (req.headers.get("x-forwarded-proto") || u.protocol.replace(":", "")) + "://" + u.host;
async function file(name: string, ct: string) {
  const f = Bun.file(join(PUB, name));
  if (!(await f.exists())) return new Response("not found", { status: 404 });
  return new Response(f, { headers: { "content-type": ct, "cache-control": "no-cache" } });
}
const pending = new Map<string, { parts: Uint8Array[]; size: number }>();
const NEEDS_DEVICE = () => err("هذه الميزة تحتاج جهاز الجرس في المدرسة (الرنين الصوتي)", 501);

function bootJSON(): string {
  return `{"state":${stateRaw},"version":${version},"now":${Date.now()},"queue":{"current":null,"pending":[]},"emergency":null,"local":false,"app":${JSON.stringify(APP)},"weather":${JSON.stringify(weather)},"urls":[],"port":${PORT}}`;
}

// ===== الخادم =====
const server = Bun.serve({
  port: PORT,
  idleTimeout: 0,
  maxRequestBodySize: 70 << 20,
  async fetch(req, server) {
    const u = new URL(req.url);
    const p = u.pathname, m = req.method;
    const ip = ipOf(req, server);
    const auth = authOf(req, ip, u);
    if (auth === "locked") return err("محاولات خاطئة كثيرة. حاول بعد 15 دقيقة", 429);
    const admin = auth === "admin";
    const need = (ok: boolean) => (ok ? null : err("رمز الدخول مطلوب", 401));

    // ---- صفحات ----
    if (m === "GET" || m === "HEAD") {
      if (p === "/") {
        const ua = req.headers.get("user-agent") || "";
        const tv = /TV|Bravia|AFT|CrKey|Tizen|webOS|X96|H96|SmartTV|HbbTV/i.test(ua) || (/Android/i.test(ua) && !/Mobile|Tablet/i.test(ua));
        if (tv && !u.searchParams.has("admin")) return new Response(null, { status: 302, headers: { location: "/screen?kiosk=1" } });
        return file("index.html", "text/html; charset=utf-8");
      }
      if (p === "/t" || p === "/1") return new Response(null, { status: 302, headers: { location: "/screen?kiosk=1" } });
      if (p === "/wall" || p === "/w") return file("wall.html", "text/html; charset=utf-8");
      if (p === "/screen" || p === "/display" || p === "/welcome") return file("screen.html", "text/html; charset=utf-8");
      if (p === "/post") return file("post.html", "text/html; charset=utf-8");
      if (p === "/tv" || p.startsWith("/s/")) return new Response(null, { status: 302, headers: { location: "/screen?kiosk=1" } });
      if (p === "/admin") return new Response(null, { status: 302, headers: { location: "/" } });
      if (p === "/core.js") return file("core.js", "application/javascript; charset=utf-8");
      if (p === "/qr.js") return file("qr.js", "application/javascript; charset=utf-8");
      if (p === "/manifest.json") return file("manifest.json", "application/manifest+json");
      if (p === "/boot.js") return new Response("window.BELL_SERVER=" + bootJSON() + ";", { headers: { "content-type": "application/javascript; charset=utf-8", "cache-control": "no-store" } });
      if (p === "/healthz") return json({ ok: true, app: APP, version, screens: [...screens.values()].filter(isOn).length, db: !!dbUrl });
    }

    // ---- الحالة ----
    if (p === "/api/state") {
      if (m === "GET") return new Response(bootJSON(), { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
      if (m === "PUT") {
        const d = need(admin); if (d) return d;
        const body = await req.text();
        if (body.length > 8 << 20) return err("حجم الحالة كبير");
        try { const o = JSON.parse(body); if (!o || typeof o !== "object" || Array.isArray(o)) throw 0; } catch { return err("بيانات غير صالحة"); }
        return json({ version: await saveState(body) });
      }
      return err("طريقة غير مسموحة", 405);
    }
    if (p === "/api/pin-check" && m === "POST") { const d = need(admin); return d || json({ ok: true }); }
    if (p === "/api/pin-set" && m === "PUT") {
      const d = need(admin); if (d) return d;
      const b: any = await req.json().catch(() => ({}));
      if (!/^\d{6}$/.test(String(b.pin || ""))) return err("الرمز 6 أرقام");
      pinOverride = String(b.pin); await store.set("pin", pinOverride);
      return json({ ok: true });
    }
    if (p === "/api/info") return json({ name: "SchoolBell", version: APP, clients: subs.size, status: "سحابي — يعمل بلا جهاز المدرسة" });
    if (p === "/api/log") return json([]);
    if (p === "/api/drills") return json([]);
    if (p === "/api/cast" || p === "/api/pair/list") return json([]);
    if (p === "/api/pair/approve" || p === "/api/pair/reject") return json({ ok: true });
    if (p === "/api/tunnel") return json({ mode: "token", state: "on", url: origin(u, req), fixedURL: origin(u, req), hasToken: true, hasKey: false });
    if (p === "/api/notify") return json({});
    if (p === "/api/weather/conf") return json({ city: "", url: "", header: "", hasKey: false, place: "جدة", src: weather?.src || "om", at: weather?.at || 0, ncmErr: "" });
    if (p === "/api/weather/refresh" && m === "POST") { const d = need(admin); if (d) return d; await loadWeather(); return json({ city: "", hasKey: false, place: "جدة", src: weather?.src || "om", at: weather?.at || 0 }); }
    if (p === "/api/weather") return json(weather || {});
    if (["/api/bell", "/api/play", "/api/stop", "/api/cast/start", "/api/cast/stop", "/api/cast/scan", "/api/notify/test", "/api/notify/discover", "/api/screenkey/renew"].includes(p) || p.startsWith("/api/emergency")) return NEEDS_DEVICE();

    // ---- إعدادات النشر ----
    if (p === "/api/postcfg") {
      const d = need(admin); if (d) return d;
      if (m === "PUT") {
        const b: any = await req.json().catch(() => ({}));
        if (b.renew) postCfg.code = rnd(10);
        if (typeof b.approve === "boolean") postCfg.approve = b.approve;
        if (typeof b.pairAuto === "boolean") postCfg.pairAuto = b.pairAuto;
        await store.set("postcfg", JSON.stringify(postCfg));
      }
      return json({ ...postCfg, tgOn: false, tgChats: 0 });
    }
    if (p === "/api/post/info") {
      const d = need(admin || auth === "post"); if (d) return d;
      const S = stNow(), conf = S.screens || {};
      const ids = new Set<string>([...Object.keys(conf), ...screens.keys()]);
      return json({ school: S.school || "", admin, approve: !admin && postCfg.approve, screens: [...ids].filter((i) => SID.test(i)).map((id) => ({ id, name: conf[id]?.name || "", online: !!(screens.get(id) && isOn(screens.get(id)!)) })) });
    }

    // ---- المحتوى والنشر ----
    if (p.startsWith("/api/media/") && m === "PUT") {
      const d = need(admin || auth === "post"); if (d) return d;
      const name = p.slice(11).toLowerCase();
      if (!MEDIA_NAME.test(name)) return err("اسم ملف غير صالح");
      const off = Number(u.searchParams.get("offset") || 0), done = u.searchParams.get("done") === "1" || !u.searchParams.has("offset");
      let pd = pending.get(name);
      if (!pd) { if (off !== 0) return json({ size: 0 }, 409); pd = { parts: [], size: 0 }; pending.set(name, pd); }
      if (off !== pd.size) return json({ size: pd.size }, 409);
      const chunk = new Uint8Array(await req.arrayBuffer());
      if (pd.size + chunk.length > 64 << 20) { pending.delete(name); return err("الملف كبير (الحد 64 ميغابايت)", 413); }
      pd.parts.push(chunk); pd.size += chunk.length;
      if (done) {
        const all = new Uint8Array(pd.size); let o = 0;
        for (const c of pd.parts) { all.set(c, o); o += c.length; }
        pending.delete(name);
        await store.putMedia(name, MIME[name.split(".").pop() || ""] || "application/octet-stream", all);
        return json({ id: "media:" + name, size: all.length });
      }
      return json({ size: pd.size });
    }
    if (p.startsWith("/media/") && (m === "GET" || m === "HEAD")) {
      const name = p.slice(7).toLowerCase();
      if (!MEDIA_NAME.test(name)) return new Response("not found", { status: 404 });
      const info = await store.mediaInfo(name);
      if (!info) return new Response("not found", { status: 404 });
      const h: Record<string, string> = { "content-type": info.ct, "accept-ranges": "bytes", "cache-control": "public, max-age=3600" };
      const rg = (req.headers.get("range") || "").match(/^bytes=(\d*)-(\d*)$/);
      if (rg && (rg[1] || rg[2])) {
        let s = rg[1] ? Number(rg[1]) : NaN, e = rg[2] ? Number(rg[2]) : NaN;
        if (isNaN(s)) { s = Math.max(0, info.size - e); e = info.size - 1; } else if (isNaN(e) || e >= info.size) e = info.size - 1;
        if (s > e || s >= info.size) return new Response(null, { status: 416, headers: { "content-range": `bytes */${info.size}` } });
        const data = m === "HEAD" ? null : await store.mediaData(name, s, e - s + 1);
        return new Response(data, { status: 206, headers: { ...h, "content-range": `bytes ${s}-${e}/${info.size}`, "content-length": String(e - s + 1) } });
      }
      const data = m === "HEAD" ? null : await store.mediaData(name);
      return new Response(data, { headers: { ...h, "content-length": String(info.size) } });
    }
    if (p === "/api/post" && m === "POST") {
      const d = need(admin || auth === "post"); if (d) return d;
      let q: any;
      try { q = JSON.parse((await req.text()).slice(0, 65536)); } catch { return err("بيانات غير صالحة"); }
      const id = "p" + rnd(12, "0123456789abcdef");
      const item: any = { id, on: true, days: [], from: "", to: "", tFrom: "", tTo: "", post: true, at: Date.now() };
      if (q.type === "image" || q.type === "video") {
        const src = String(q.src || ""), name = src.replace(/^media:/, "");
        if (!src.startsWith("media:") || !MEDIA_NAME.test(name) || !(await store.mediaInfo(name))) return err("الملف غير صالح");
        item.src = src; item.title = clip(q.title, 60); item.text = ""; item.dur = q.type === "image" ? 12 : 0;
      } else if (q.type === "text") {
        const title = clip(q.title, 80), text = clip(q.text, 600);
        if (!title && !text) return err("اكتب نص الإعلان");
        item.title = title; item.text = text; item.dur = 15;
        item.color = /^#[0-9a-fA-F]{6}$/.test(String(q.color || "")) ? q.color : "#38BDF8";
      } else return err("نوع غير معروف");
      item.type = q.type;
      if (Number(q.dur) >= 5 && Number(q.dur) <= 600 && q.type !== "video") item.dur = Number(q.dur);
      const scr = Array.isArray(q.screens) ? q.screens : [];
      if (q.all || scr.length === 0) item.screens = "all";
      else {
        const ids = scr.map(String).filter((x: string) => SID.test(x)).slice(0, 50);
        if (!ids.length) return err("اختر شاشة واحدة على الأقل");
        item.screens = ids;
      }
      if (/^\d{4}-\d{2}-\d{2}$/.test(String(q.to || ""))) item.to = q.to;
      if (!admin) item.who = clip(q.who, 40);
      const needsApproval = !admin && postCfg.approve;
      if (needsApproval) { item.pending = true; item.on = false; }
      let full = false;
      await editContent((l) => { if (l.length >= 2000) { full = true; return l; } return [...l, item]; });
      if (full) return err("المحتوى ممتلئ");
      if (q.now && !needsApproval) {
        const targets = item.screens === "all" ? ["all"] : item.screens;
        setTimeout(() => { for (const to of targets) pushCmd({ to, cmd: "show", item: id, secs: 0 }); }, 1500);
      }
      return json(needsApproval ? { id, pending: true } : { id });
    }
    if (p === "/api/post/toggle" && m === "POST") {
      const d = need(admin || auth === "post"); if (d) return d;
      const id = u.searchParams.get("id") || "", on = u.searchParams.get("on") === "1";
      if (!/^p[0-9a-f]{12}$/.test(id)) return err("منشور غير معروف");
      let found = false;
      await editContent((l) => { for (const x of l) if (x && x.id === id && x.post) { x.on = on; found = true; } return l; });
      return found ? json({ ok: true }) : err("لم يُعثر على المنشور", 404);
    }

    // ---- الشاشات ----
    if (p === "/api/screens" && m === "GET") return new Response(screensJSON(), { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
    if (p === "/api/screens/recall") {
      const ua = req.headers.get("user-agent") || "", hits = [...screens.values()].filter((x) => x.ip === ip && x.ua === ua.slice(0, 160) && x.kind !== "wall");
      return json(hits.length === 1 ? { id: hits[0].id } : {});
    }
    if (p === "/api/screens/cmd" && m === "POST") {
      const d = need(admin); if (d) return d;
      const b: any = await req.json().catch(() => null);
      if (!b || (b.to !== "all" && !SID.test(String(b.to)))) return err("شاشة غير معروفة");
      if (!["show", "clear", "identify", "reload", "unmute", "flash"].includes(b.cmd)) return err("أمر غير معروف");
      const secs = Number(b.secs) > 0 && Number(b.secs) <= 3600 ? Number(b.secs) : 0;
      const targets = pushCmd({ to: b.to, cmd: b.cmd, item: b.item, secs });
      return json({ ok: true, targets });
    }
    if (p === "/api/screens/forget" && m === "POST") {
      const d = need(admin); if (d) return d;
      const id = u.searchParams.get("id") || "";
      const s = screens.get(id); if (s && !isOn(s)) screens.delete(id); saveReg();
      publish("screens", screensJSON());
      return json({ ok: true });
    }
    if (p === "/api/screens/report" && m === "POST") {
      const b: any = await req.json().catch(() => null);
      if (!b || !SID.test(String(b.id))) return err("تقرير غير صالح");
      const s = scrTouch(b.id, ip, req.headers.get("user-agent") || "");
      s.showing = clip(b.showing, 90); if (b.size) s.size = clip(b.size, 20);
      if (b.kind === "wall") s.kind = "wall";
      // نفس الجهاز عاد برقم جديد: نزيل رقمه القديم غير المتصل إن لم يكن مسمّى
      if (s.size) { const cf = stNow().screens || {}; for (const [k, o] of [...screens]) if (k !== s.id && !isOn(o) && o.ip === s.ip && o.ua === s.ua && o.size === s.size && !cf[k]?.name) { screens.delete(k); saveReg(); } }
      s.cur = clip(b.cur, 40); s.caps = b.caps ? clip(b.caps, 200) : s.caps; s.live = !!b.live; s.err = b.err ? clip(b.err, 120) : undefined;
      const ack = typeof b.ack === "number" ? b.ack : undefined; s.ack = ack;
      const out = ack === undefined ? [] : cmds.filter((c) => c.seq > ack && (c.to === "all" || c.to === s.id) && Date.now() - c.at < 120000);
      return json({ ok: true, seq: cmdSeq, cmds: out });
    }

    // ---- البث ----
    if (p === "/api/events" && m === "GET") {
      const sid = SID.test(u.searchParams.get("screen") || "") ? u.searchParams.get("screen")! : "";
      const sub: Sub = { c: null as any, screen: sid, t: 0 };
      const stream = new ReadableStream<Uint8Array>({
        start(c) {
          sub.c = c; subs.add(sub);
          c.enqueue(enc.encode(`retry: 2000\n\nevent: state\ndata: {"version":${version}}\n\nevent: queue\ndata: {"current":null,"pending":[]}\n\nevent: emergency\ndata: null\n\n`));
          if (sid) { const s = scrTouch(sid, ip, req.headers.get("user-agent") || ""); s.conns++; publish("screens", screensJSON()); }
          sub.t = setInterval(() => { try { c.enqueue(enc.encode(": ka\n\n")); } catch { clearInterval(sub.t); subs.delete(sub); } }, 20000);
        },
        cancel() {
          clearInterval(sub.t); subs.delete(sub);
          if (sid) { const s = screens.get(sid); if (s) { s.conns = Math.max(0, s.conns - 1); s.seen = Date.now(); } publish("screens", screensJSON()); }
        },
      });
      return new Response(stream, { headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-cache", "x-accel-buffering": "no" } });
    }

    if (p.startsWith("/api/")) return err("غير موجود", 404);
    return new Response("not found", { status: 404 });
  },
});
console.log(`الجرس السحابي يعمل على المنفذ ${server.port} — ${dbUrl ? "Postgres" : "ذاكرة"} — الرمز ${getPin() ? "مضبوط" : "غير مضبوط (ADMIN_PIN)"}`);
