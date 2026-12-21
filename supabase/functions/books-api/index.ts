// خادم مبادرة الكتب على Supabase Edge Functions:
// POST {action, payload, token} ← JSON. منطق العمل في logic.js ويشغّله engine.js.
import { trainingRun } from './training.js';
import postgres from 'npm:postgres@3.4.5';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { createRuntime } from './engine.js';

// الاتصال بقاعدة البيانات عبر مجمّع الاتصالات (Supavisor، وضع transaction، المنفذ 6543): يوم الحجز تعمل نسخ
// كثيرة من الخادم معاً، والاتصال المباشر محدود بـ 60 فلا يُستخدم إلا إن تعذّر بناء عنوان المجمّع.
const DIRECT = Deno.env.get('SUPABASE_DB_URL')!;
const POOLER_HOST = Deno.env.get('SUPABASE_POOLER_HOST') || 'aws-0-eu-central-1.pooler.supabase.com';
let sql: any, dbMode = 'direct';
try {
  const u = new URL(DIRECT);
  const ref = (u.hostname.match(/^db\.([a-z0-9]+)\./) || [])[1] || (u.username.split('.')[1] || '');
  if (!ref) throw new Error('no ref');
  sql = postgres(`postgres://postgres.${ref}:${encodeURIComponent(decodeURIComponent(u.password))}@${POOLER_HOST}:6543/postgres`,
    { max: 3, prepare: false, idle_timeout: 10, connect_timeout: 15 });
  dbMode = 'pooler';
} catch (_) { sql = postgres(DIRECT, { max: 2, prepare: false, idle_timeout: 10, connect_timeout: 10 }); }
const ready = Promise.resolve();
const sha256 = (s: string) => Array.from(createHash('sha256').update(s, 'utf8').digest()).map(b => b > 127 ? b - 256 : b);
// منطق العمل = supabase/functions/books-api/logic.js من GitHub مثبَّتاً على commit محدد (لا يتغير محتواه أبداً).
// لتحديث المنطق بلا إعادة نشر: update books.config set value = '<commit>' where key = 'logic_commit';
// (تلتقطه نسخ الخادم خلال 5 دقائق). CODE_COMMIT احتياطي إن لم يوجد الإعداد.
const CODE_COMMIT = '7837dddcdbe04c23b51a77025ab71547356269bc';
const codeUrl = (c: string) => `https://raw.githubusercontent.com/abomawadda/we-books/${c}/supabase/functions/books-api/logic.js`;
let rtP: Promise<any> | null = null, rtCommit = '', rtChecked = 0;
// يُقرأ أولاً من books.logic؛ وإن لم يوجد يُجلب من GitHub مرة واحدة ويُحفظ هناك (لا اعتماد على GitHub بعدها)
async function loadLogic(commit: string) {
  const [row] = await sql`select code from books.logic where commit_sha = ${commit}`;
  if (row) return row.code;
  const r = await fetch(codeUrl(commit)); if (!r.ok) throw new Error('logic.js ' + r.status);
  const code = await r.text();
  await sql`insert into books.logic (commit_sha, code) values (${commit}, ${code}) on conflict do nothing`;
  return code;
}
async function runtime() {
  if (!rtP || Date.now() - rtChecked > 5 * 60 * 1000) {
    rtChecked = Date.now();
    const [c] = await sql`select value from books.config where key = 'logic_commit'`;
    const commit = (c && c.value) || CODE_COMMIT;
    if (commit !== rtCommit || !rtP) {
      rtCommit = commit;
      rtP = loadLogic(commit).then(code => ({...createRuntime({ code, sha256 }), train:(shortage:boolean)=>trainingRun(code,sha256,shortage)})).catch(e => { rtP = null; rtCommit = ''; throw e; });
    }
  }
  return rtP;
}

// ---------------- المخزن: Postgres مع أقفال استشارية بدل إعادة المحاولة ----------------
// عمليات الموظف المحدودة (الحجز): قفل مشترك عام + قفل حصري للموظف ← حجوزات الموظفين تتوازى.
// باقي عمليات الكتابة: قفل حصري عام ← تسلسل كامل. القراءة: لقطة ثابتة بلا أقفال.
const GLOBAL = 7001;
const store = {
  transact(fn: any, { readOnly = false, scope = null, backupName = "" }: any = {}) {
    return sql.begin(readOnly ? 'isolation level repeatable read read only' : 'read write', async (tx: any) => {
      if (!readOnly) {
        if (scope) {
          await tx`select pg_advisory_xact_lock_shared(${GLOBAL})`;
          await tx`select pg_advisory_xact_lock(hashtext(${'emp:' + scope.empId}))`;
        } else await tx`select pg_advisory_xact_lock(${GLOBAL})`;
      }
      return fn({
        // كل الجداول المطلوبة في استعلامين فقط (العامة + صفوف الموظف) بدل استعلام لكل جدول
        loadMany: async (reqs: { tbl: string, emp: string | null }[]) => {
          const all = reqs.filter(r => !r.emp).map(r => r.tbl);
          const mine = reqs.filter(r => r.emp).map(r => r.tbl);
          const emp = reqs.find(r => r.emp)?.emp;
          const [a, b] = await Promise.all([
            all.length ? (readOnly && emp
              ? tx`select tbl, id, ord, data from books.records where tbl = any(${all}) and (tbl <> '08_Reservations_Items' or emp_id = ${emp} or coalesce(data->>'Allocation_Status','') not like 'Cancelled%') order by ord`
              : tx`select tbl, id, ord, data from books.records where tbl = any(${all}) order by ord`) : [],
            mine.length ? tx`select tbl, id, ord, data from books.records where tbl = any(${mine}) and emp_id = ${emp} order by ord` : []
          ]);
          const by: Record<string, any[]> = {};
          reqs.forEach(r => { by[r.tbl] = []; });
          for (const r of [...a, ...b]) by[r.tbl].push({ id: r.id, ord: Number(r.ord), data: r.data });
          return reqs.map(r => by[r.tbl]);
        },
        load: async (tbl: string, emp: string | null) => (emp
          ? await tx`select id, ord, data from books.records where tbl = ${tbl} and emp_id = ${emp} order by ord`
          : await tx`select id, ord, data from books.records where tbl = ${tbl} order by ord`
        ).map((r: any) => ({ id: r.id, ord: Number(r.ord), data: r.data })),
        commit: async (writes: any[]) => {
          // النسخ والحذف تحت القفل نفسه وفي معاملة واحدة. الاسم مولّد محلياً فقط.
          if (backupName) {
            if (!/^records_backup_reset_[a-f0-9]{32}$/.test(backupName)) throw new Error("Invalid snapshot name");
            await tx.unsafe(`create table books.${backupName} as select now() as backed_up_at, r.* from books.records r`);
            await tx.unsafe(`alter table books.${backupName} enable row level security`);
            await tx.unsafe(`revoke all on books.${backupName} from public, anon, authenticated`);
          }
          const ups = writes.filter(w => !w.del).map(w => ({ tbl: w.table, id: w.id, ord: w.ord, emp_id: w.data.Emp_ID ? String(w.data.Emp_ID) : null, data: w.data }));
          const dels = writes.filter(w => w.del).map(w => ({ tbl: w.table, id: w.id }));
          if (dels.length) await tx`delete from books.records r using jsonb_to_recordset(${tx.json(dels)}) as x(tbl text, id text) where r.tbl = x.tbl and r.id = x.id`;
          for (let i = 0; i < ups.length; i += 500) {
            await tx`insert into books.records (tbl, id, ord, emp_id, data)
              select tbl, id, ord, emp_id, data from jsonb_to_recordset(${tx.json(ups.slice(i, i + 500))}) as x(tbl text, id text, ord bigint, emp_id text, data jsonb)
              on conflict (tbl, id) do update set ord = excluded.ord, emp_id = excluded.emp_id, data = excluded.data`;
          }
        }
      });
    });
  }
};

// ---------------- الجلسات: رمز موقّع HMAC (المفتاح في books.config) ----------------
let secretP: Promise<string> | null = null;
const secret = () => (secretP ||= sql`select value from books.config where key = 'session_secret'`.then((r: any) => r[0].value).catch((e: any) => { secretP = null; throw e; }));
const b64 = (s: string) => Buffer.from(s, 'utf8').toString('base64url');
const unb64 = (s: string) => Buffer.from(s, 'base64url').toString('utf8');
const sign = async (body: string) => createHmac('sha256', await secret()).update(body).digest('base64url');
async function issue(user: any) {
  const ttl = user.userType === 'ADMIN' ? 12 * 3600 : 180 * 24 * 3600; // الموظف تبقى جلسته على الجهاز
  const body = b64(JSON.stringify({ s: user, exp: Math.floor(Date.now() / 1000) + ttl }));
  return body + '.' + await sign(body);
}
async function verify(token: string) {
  const [body, sig] = String(token || '').split('.');
  if (!body || !sig) return null;
  const good = Buffer.from(await sign(body)), got = Buffer.from(sig);
  if (good.length !== got.length || !timingSafeEqual(good, got)) return null;
  const t = JSON.parse(unb64(body));
  if (!(t.exp > Date.now() / 1000)) return null;
  // حساب الإدارة الموقوف تسقط جلسته فوراً (لا ينتظر انتهاء الـ 12 ساعة)
  if (t.s && t.s.userType === 'ADMIN') {
    const [u] = await sql`select data->>'Is_Active' as a, data->>'Role' as r from books.records where tbl = '02_Users_Roles' and data->>'User_ID' = ${String(t.s.userId)} limit 1`;
    if (!u || String(u.a).toLowerCase() !== 'true' || u.r !== t.s.role) return null;
  } else if (t.s && t.s.userType === 'EMPLOYEE') {
    const [e] = await sql`select data->>'Employment_Status' as es, data->>'Member_State' as ms from books.records where tbl = '03_Employees' and data->>'Emp_ID' = ${String(t.s.empId)} limit 1`;
    const st = `${e?.es || ''} ${e?.ms || ''}`;
    if (!e || /موقوف|وفاة|متوفى|محظور|مفصول|ملغي|مغلق/.test(st)) return null;
  }
  return t.s;
}

// ---------------- حدّ محاولات الدخول الخاطئة (في قاعدة البيانات) ----------------
const MAX_FAILS = 5, LOCK_MIN = 15;
const LOCKED = { success: false, message: 'تم إيقاف الدخول مؤقتاً بسبب تكرار المحاولات الخاطئة. حاول بعد 15 دقيقة.' };
const failKey = (action: string, p: any) => action === 'LOGIN_ADMIN'
  ? 'ADM:' + String(p?.username || '').trim().toLowerCase() : 'EMP:' + String(p?.empId || '').trim();
async function isLocked(k: string) {
  const [r] = await sql`select locked_until from books.auth_fails where k = ${k}`;
  return !!(r && r.locked_until && new Date(r.locked_until) > new Date());
}
async function registerFailN(k: string, max: number) {
  await sql`insert into books.auth_fails as f (k, fails, updated_at) values (${k}, 1, now())
    on conflict (k) do update set fails = case when f.updated_at < now() - interval '15 minutes' then 1 else f.fails + 1 end,
      locked_until = case when (case when f.updated_at < now() - interval '15 minutes' then 1 else f.fails + 1 end) >= ${max} then now() + interval '15 minutes' else f.locked_until end, updated_at = now()`;
}
async function registerFail(k: string) {
  await sql`insert into books.auth_fails as f (k, fails, updated_at) values (${k}, 1, now())
    on conflict (k) do update set
      fails = case when f.updated_at < now() - interval '15 minutes' then 1 else f.fails + 1 end,
      locked_until = case when (case when f.updated_at < now() - interval '15 minutes' then 1 else f.fails + 1 end) >= ${MAX_FAILS}
                          then now() + make_interval(mins => ${LOCK_MIN}) else f.locked_until end,
      updated_at = now()`;
}
const clearFails = (k: string) => sql`update books.auth_fails set fails = 0, locked_until = null, updated_at = now() where k = ${k}`;

// ---------------- مزامنة الموظفين من قاعدة بيانات النقابة (Supabase: core) فقط ----------------
async function syncMembers() {
  const [r] = await sql`select * from books.sync_employees_from_core()`;
  const [d] = await sql`select books.remove_demo_employees() as removed`;
  return {
    success: true,
    message: `مزامنة منصة النقابة (Supabase): ${r.total_in_core} عضو — أُضيف ${r.added}، حُدِّث ${r.updated}، أُزيل ${d.removed} تجريبي.`,
    total: r.total_in_core, added: r.added, updated: r.updated, skipped: 0, demoRemoved: d.removed,
  };
}

// ---------------- متابعة المهام الليلية ----------------
const logJob = (job: string, ok: boolean, message: string) =>
  sql`insert into books.job_runs (job, ok, message) values (${job}, ${ok}, ${message.slice(0, 500)})`.catch(() => {});
// فحص الصحة (GET ?health): هل نجحت كل مهمة ليلية خلال آخر 26 ساعة؟ لا يكشف أي بيانات
async function health() {
  const rows = await sql`select job, bool_or(ok) filter (where at > now() - interval '26 hours') as ok_recent,
      (array_agg(ok order by at desc))[1] as last_ok, max(at) as last_at from books.job_runs group by job`;
  const jobs: Record<string, any> = {};
  for (const j of ['SYNC_MEMBERS', 'DAILY_JOB', 'SNAPSHOT']) {
    const r = rows.find((x: any) => x.job === j);
    jobs[j] = { ok: !!(r && r.ok_recent && r.last_ok), last: r ? r.last_at : null };
  }
  return { success: Object.values(jobs).every((j: any) => j.ok), jobs };
}

const READ_ONLY = new Set(['GET_PUBLIC_INIT_DATA', 'GET_EMPLOYEE_PORTAL_DATA', 'ADMIN_EMP_PORTAL', 'GET_ADMIN_DASHBOARD_DATA', 'GET_SETTLEMENT_REPORT', 'LOGIN_EMPLOYEE', 'GET_PRICING_DATA', 'COMPARE_PRICE_LISTS', 'GET_AUDIT_LOG', 'GET_SUPPLIER_PORTAL']);
const EXPIRED = { success: false, message: 'انتهت صلاحية الجلسة، يرجى تسجيل الدخول مرة أخرى.' };
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'content-type, authorization, apikey, x-client-info' };
const reply = (o: any, status = 200, gz = false) => {
  const body = JSON.stringify(o), headers: any = { ...CORS, 'Content-Type': 'application/json; charset=utf-8', 'Vary': 'Accept-Encoding' };
  if (gz && body.length > 2048) {
    const stream = new Blob([body]).stream().pipeThrough(new CompressionStream('gzip'));
    return new Response(stream, { status, headers: { ...headers, 'Content-Encoding': 'gzip' } });
  }
  return new Response(body, { status, headers });
};

// المراحل المجدولة قد تبدأ قبل المهمة اليومية. نتحقق عند أول فتح للبوابة
// ونراجع العلامة داخل القفل كي لا تتكرر عملية النقل بين نسخ الخادم.
let nextPhaseCheck = 0;
async function checkScheduledOpening(rt: any) {
  if (Date.now() < nextPhaseCheck || !rt.E.processScheduledOpening) return;
  const due = await sql`select 1 from books.records
    where tbl = '06_Phases' and data->>'Phase_Status' = 'Open'
      and (data->>'Carry_Opened') is distinct from data->>'Start_DateTime'
      and to_char(now() at time zone 'Africa/Cairo','YYYY-MM-DD HH24:MI:SS')
        between data->>'Start_DateTime' and data->>'End_DateTime' limit 1`;
  if (due.length) await rt.run(store, 'OPEN_PHASE', (g:any)=>g.processScheduledOpening());
  nextPhaseCheck = Date.now()+15000;
}

async function handle(action: string, payload: any, token: string, clientIp = '') {
  // مسار الحجز (funnel) وأخطاء الموظفين: كتابة مباشرة خفيفة بلا محرك ولا أقفال — مرة واحدة لكل موظف/خطوة/يوم
  if (action === 'TRACK') {
    const step = String(payload?.step || '').slice(0, 40);
    if (!/^[a-z_:]+$/.test(step)) return { success: false };
    const s: any = token ? await verify(token).catch(() => null) : null;
    const [c] = await sql`select count(*)::int as n from books.funnel where ip = ${clientIp} and at > now() - interval '10 minutes'`;
    if (c.n > 300) return { success: true };
    await sql`insert into books.funnel (emp_id, step, detail, ip) values (${s && s.empId ? String(s.empId) : null}, ${step}, ${String(payload?.detail || '').slice(0, 200)}, ${clientIp}) on conflict do nothing`;
    return { success: true };
  }
  if (action === 'GET_FUNNEL') {
    const s: any = await verify(token);
    if (!s) return EXPIRED;
    if (s.userType !== 'ADMIN') return { success: false, message: 'غير مصرح.' };
    const day = /^\d{4}-\d{2}-\d{2}$/.test(String(payload?.day || '')) ? String(payload.day) : null;
    const steps = await sql`select step, count(distinct coalesce(emp_id, ip))::int as n from books.funnel where day = coalesce(${day}::date, (now() at time zone 'Africa/Cairo')::date) group by step`;
    const days = await sql`select day::text as day, step, count(distinct coalesce(emp_id, ip))::int as n from books.funnel where day >= (now() at time zone 'Africa/Cairo')::date - 13 and step in ('login','submit') group by 1, 2 order by 1`;
    const recent = await sql`select step, count(*)::int as n from books.funnel where at > now() - interval '15 minutes' group by step`;
    const errs = await sql`select at, emp_id, step, detail from books.funnel where step like 'err%' and at > now() - interval '24 hours' order by at desc limit 40`;
    return { success: true, steps, days, recent, errs };
  }
  const rt = await runtime();
  if (action === 'LOGOUT') return { success: true };
  // المهمة اليومية (pg_cron): محمية بمفتاح في books.config لا يعرفه إلا قاعدة البيانات
  const safeEq = (a: string, b: string) => { const ba = Buffer.from(a), bb = Buffer.from(b); return ba.length === bb.length && timingSafeEqual(ba, bb); };
  if (action === 'DAILY_JOB') {
    const k = await sql`select value from books.config where key = 'cron_key'`;
    if (!k.length || !payload || typeof payload.key !== 'string' || !safeEq(payload.key, String(k[0].value))) return { success: false, message: 'غير مصرح.' };
    try { await rt.run(store, 'DAILY_JOB', (g: any) => { g.dailyMaintenanceJob(); return { success: true }; }); }
    catch (e) { await logJob('DAILY_JOB', false, String(e?.message || e)); throw e; }
    await logJob('DAILY_JOB', true, 'تم');
    return { success: true, message: 'تم تنفيذ المهمة اليومية.' };
  }
  // مزامنة الأعضاء: من الجدولة الليلية (مفتاح cron) أو يدوياً من حساب Admin
  if (action === 'SYNC_MEMBERS') {
    const k = await sql`select value from books.config where key = 'cron_key'`;
    const byCron = k.length && payload && typeof payload.key === 'string' && safeEq(payload.key, String(k[0].value));
    const s: any = byCron ? null : await verify(token);
    if (!byCron && !(s && s.userType === 'ADMIN' && s.role === 'Admin')) return { success: false, message: 'هذه العملية لمدير المنظومة فقط.' };
    try { const r = await syncMembers(); await logJob('SYNC_MEMBERS', true, r.message); return r; }
    catch (e) { await logJob('SYNC_MEMBERS', false, String(e?.message || e)); throw e; }
  }
  // من تجاوزتهم آخر مزامنة لنقص بياناتهم (للإدارة فقط؛ بلا أرقام قومية أو موبايلات)
  if (action === 'GET_SYNC_SKIPPED') {
    const s: any = await verify(token);
    if (!s) return EXPIRED;
    if (s.userType !== 'ADMIN') return { success: false, message: 'غير مصرح.' };
    const rows = await sql`select job_id, name, workplace, missing, run_at from books.sync_skipped where run_at = (select max(run_at) from books.sync_skipped) order by missing, workplace, name`;
    return { success: true, at: rows.length ? rows[0].run_at : null, rows: rows.map((r: any) => ({ job_id: r.job_id, name: r.name, workplace: r.workplace, missing: r.missing })) };
  }
  // صورة غلاف كتاب: تُرفع إلى مخزن الصور العام book-covers ثم يُحفظ رابطها في الكتاب (المنسق ومدير المنظومة)
  if (action === 'UPLOAD_BOOK_COVER') {
    const s: any = await verify(token);
    if (!s) return EXPIRED;
    if (!(s.userType === 'ADMIN' && ['Admin', 'Coordinator'].includes(s.role))) return { success: false, message: 'ليست لديك صلاحية تعديل الكتب.' };
    // شعار ناشر (payload.publisher) أو غلاف كتاب (payload.bookId)
    const pub = String(payload.publisher || '').trim();
    const id = pub ? 'pub-' + createHash('sha256').update(pub, 'utf8').digest('hex').slice(0, 16) : String(payload.bookId || '').trim();
    if (!pub && !/^[A-Za-z0-9_-]{1,40}$/.test(id)) return { success: false, message: 'كود كتاب غير صالح.' };
    const save = (url: string) => pub ? rt.run(store, 'SET_PUBLISHER_LOGO', rt.apiFn('SET_PUBLISHER_LOGO', { publisher: pub, url }, s))
      : rt.run(store, 'SET_BOOK_COVER', rt.apiFn('SET_BOOK_COVER', { bookId: id, url }, s));
    const base = Deno.env.get('SUPABASE_URL')!, key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const objOf = (ext: string) => `${base}/storage/v1/object/book-covers/${id}.${ext}`;
    const del = (ext: string) => fetch(objOf(ext), { method: 'DELETE', headers: { Authorization: `Bearer ${key}`, apikey: key } }).then(r => r.text()).catch(() => {});
    if (!payload.dataUrl) { // حذف الصورة
      await del('webp'); await del('jpg');
      return await save('');
    }
    const m = String(payload.dataUrl).match(/^data:image\/(webp|jpeg);base64,([A-Za-z0-9+/=]+)$/);
    if (!m) return { success: false, message: 'صيغة الصورة غير مدعومة.' };
    const ext = m[1] === 'jpeg' ? 'jpg' : 'webp', obj = objOf(ext), bytes = Buffer.from(m[2], 'base64');
    if (bytes.length > 350 * 1024) return { success: false, message: 'حجم الصورة كبير (الحد 350 ك.ب).' };
    const isJpg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    const isWebp = bytes.length >= 12 && bytes.subarray(0, 4).toString('ascii') === 'RIFF' && bytes.subarray(8, 12).toString('ascii') === 'WEBP';
    if ((ext === 'jpg' && !isJpg) || (ext === 'webp' && !isWebp)) return { success: false, message: 'محتوى الملف ليس صورة صالحة.' };
    const up = await fetch(obj, { method: 'POST', headers: { Authorization: `Bearer ${key}`, apikey: key, 'Content-Type': 'image/' + m[1], 'x-upsert': 'true', 'Cache-Control': 'max-age=31536000' }, body: bytes });
    if (!up.ok) { console.error('cover upload', up.status, await up.text()); return { success: false, message: 'تعذر رفع الصورة. حاول مرة أخرى.' }; }
    await del(ext === 'jpg' ? 'webp' : 'jpg'); // صورة واحدة لكل كتاب
    const url = `${base}/storage/v1/object/public/book-covers/${id}.${ext}?v=${Date.now()}`;
    return await save(url);
  }
  // تصفير بيانات التشغيل: نسخة احتياطية كاملة من books.records أولاً (جدول مؤرَّخ مغلق)، ثم يُنفَّذ التصفير
  if (action === 'RESET_OPERATIONAL_DATA') {
    const s: any = await verify(token);
    if (!s) return EXPIRED;
    if (!(s.userType === 'ADMIN' && s.role === 'Admin' && String(s.userId) === 'USR-01')) return { success: false, message: 'هذه العملية لمدير المنظومة فقط.' };
    if (String(payload?.confirm || '') !== 'تصفير') return { success: false, message: 'اكتب كلمة «تصفير» للتأكيد.' };
    const name = 'records_backup_reset_' + crypto.randomUUID().replaceAll('-', '');
    const resetStore = { transact: (fn: any, opts: any) => store.transact(fn, { ...opts, backupName: name }) };
    const res = await rt.run(resetStore, action, rt.apiFn(action, payload, s));
    if (res && res.success) res.message = (res.message || '') + ' (نسخة احتياطية: ' + name + ')';
    return res;
  }
  // التحقق العام من مستند مطبوع (رمز QR): بلا دخول، يعرض بيانات مختصرة فقط بلا أرقام هوية؛ 30 محاولة فاشلة/IP كل 15 دقيقة
  if (action === 'VERIFY_DOC') {
    const ref = String(payload?.ref || '').trim().slice(0, 60), vk = 'VER:' + (clientIp || 'x');
    if (!/^[A-Za-z0-9؀-ۿ_\-]{3,60}$/.test(ref)) return { success: true, found: false };
    if (await isLocked(vk)) return { success: false, message: 'محاولات كثيرة. حاول بعد 15 دقيقة.' };
    const one = async (tbl: string, key: string) => (await sql`select data from books.records where tbl = ${tbl} and data->>${key} = ${ref} limit 50`).map((r: any) => r.data);
    const emp = async (id: string) => { const [e] = await sql`select data->>'Full_Name' as n from books.records where tbl = '03_Employees' and data->>'Emp_ID' = ${String(id)} limit 1`;
      const w = String(e?.n || '').trim().split(/\s+/); return w.length ? w[0] + (w[1] ? ' ' + w[1] : '') + (w.length > 2 ? ' …' : '') : ''; };
    const phase = async (id: string) => { const [p] = await sql`select data->>'Phase_Name' as n from books.records where tbl = '06_Phases' and data->>'Phase_ID' = ${String(id)} limit 1`; return p?.n || id; };
    const d10 = (x: any) => String(x || '').slice(0, 10), money = (x: any) => (Math.round(Number(x || 0) * 100) / 100).toLocaleString('en') + ' ج.م';
    const ST: any = { Paid: 'مسددة', Partially_Paid: 'مسددة جزئياً', Unpaid: 'غير مسددة', Confirmed: 'مؤكد', Cancelled: 'ملغي', Voided: 'ملغاة' };
    let fields: any[] | null = null, r: any[];
    if ((r = await one('17_Employee_Payments', 'Receipt_No')).length) { const p = r[0];
      fields = [['نوع المستند', 'إيصال سداد'], ['الحالة', String(p.Is_Voided).toUpperCase() === 'TRUE' ? 'ملغي ❌' : 'ساري ✅'], ['العضو', await emp(p.Emp_ID)], ['المبلغ', money(p.Amount)], ['التاريخ', d10(p.Payment_Date)], ['الفاتورة', p.Emp_Inv_ID]]; }
    else if ((r = await one('15_Employee_Invoices', 'Emp_Inv_ID')).length) { const v = r[0];
      const [hp] = await sql`select data->>'Setting_Value' as v from books.records where tbl = '01_Settings' and data->>'Setting_Key' = 'HIDE_PRICES_PHASES' limit 1`;
      let isH = false; try { const hm = JSON.parse(hp?.v || '{}')[String(v.Phase_ID)]; isH = !!(hm && hm.hidden && !hm.revealedAt); } catch {}
      fields = isH
        ? [['نوع المستند', 'فاتورة بيع كتب'], ['الحالة', 'قيد التوزيع — الأسعار تظهر بعد الإصدار النهائي'], ['العضو', await emp(v.Emp_ID)], ['المرحلة', await phase(v.Phase_ID)]]
        : [['نوع المستند', 'فاتورة بيع كتب'], ['الحالة', ST[v.Invoice_Status] || v.Invoice_Status], ['العضو', await emp(v.Emp_ID)], ['المرحلة', await phase(v.Phase_ID)], ['صافي الفاتورة', money(v.Net_Final_Invoice_Amount)], ['المسدد', money(v.Total_Paid_Amount)], ['المتبقي', money(v.Remaining_Balance)], ['تاريخ الإصدار', d10(v.Issue_Date)]]; }
    else if ((r = await one('07_Reservations_Header', 'Res_ID')).length) { const h = r[0];
      const [c] = await sql`select count(*)::int as n, coalesce(sum((data->>'Requested_Qty')::numeric),0)::int as q from books.records where tbl = '08_Reservations_Items' and data->>'Res_ID' = ${ref} and coalesce(data->>'Allocation_Status','') not like 'Cancelled%'`;
      fields = [['نوع المستند', 'طلب حجز كتب'], ['الحالة', ST[h.Res_Status] || h.Res_Status || 'مؤكد'], ['العضو', await emp(h.Emp_ID)], ['المرحلة', await phase(h.Phase_ID)], ['عدد النسخ', c?.q || 0], ['آخر تعديل', d10(h.Last_Modified_At || h.Created_At)]]; }
    else if ((r = await one('14_Delivery_And_Returns', 'Printed_Receipt_No')).length) { const q = r.reduce((a: number, x: any) => a + Number(x.Qty || 0), 0);
      fields = [['نوع المستند', ({ EMP_RETURN: 'إذن مرتجع', EMP_EXCHANGE: 'إذن استبدال كتب', SUPPLIER_RETURN: 'إذن مرتجع نهائي للمكتبة' } as any)[String(r[0].Doc_Type)] || 'إذن تسليم كتب'],
        r[0].Doc_Type === 'SUPPLIER_RETURN'
          ? ['المكتبة', ((await sql`select data->>'Supplier_Name' as n from books.records where tbl = '04_Suppliers' and data->>'Supplier_ID' = ${String(r[0].Party_ID)} limit 1`)[0] || {}).n || '']
          : ['العضو', await emp(r[0].Party_ID)],
        ['عدد النسخ', q], ...(r[0].Doc_Type === 'SUPPLIER_RETURN' ? [['صافي المرتجع', money(-r.reduce((a: number, x: any) => a + Number(x.Total_Amount_Impact || 0), 0))]] : []), ['التاريخ', d10(r[0].Trans_Date)]]; }
    else { const m = ref.match(/^PO-(PH-\d+)-(.+)$/);
      if (m) { const [c] = await sql`select count(*)::int as n, coalesce(sum((data->>'Net_Order_To_Supplier_Qty')::numeric),0)::int as q, max(data->>'Frozen_At') as f from books.records where tbl = '10_Purchase_Orders_Snapshot' and data->>'Phase_ID' = ${m[1]} and data->>'Supplier_ID' = ${m[2]}`;
        if (c && c.n) fields = [['نوع المستند', 'طلب توريد كتب'], ['المرحلة', await phase(m[1])], ['الأصناف', c.n], ['إجمالي النسخ', c.q], ['تاريخ التجميد', d10(c.f)]]; } }
    if (!fields) { await registerFailN(vk, 30); return { success: true, found: false }; }
    return { success: true, found: true, fields: fields.filter(f => f[1] !== '' && f[1] !== undefined && f[1] !== null) };
  }
  // تسجيل ذاتي (زائر/معاش/تعهيد): 5 تسجيلات كحد أقصى لكل عنوان IP كل 15 دقيقة
  if (action === 'REGISTER_MEMBER') {
    const fk = 'REG:' + (clientIp || 'x');
    if (await isLocked(fk)) return { success: false, message: 'تسجيلات كثيرة من نفس الجهاز. حاول بعد 15 دقيقة.' };
    const res = await rt.run(store, action, rt.apiFn(action, payload, null));
    await registerFail(fk);
    if (res && res.success) res.sessionToken = await issue(res.user);
    return res;
  }
  if (action === 'LOGIN_EMPLOYEE' || action === 'LOGIN_ADMIN') {
    const fk = failKey(action, payload);
    if (await isLocked(fk)) return LOCKED;
    const res = await rt.run(store, action, rt.apiFn(action, payload, null), { readOnly: READ_ONLY.has(action), scope: rt.scopeFor(action, payload, null) });
    if (res && res.success) { await clearFails(fk); res.sessionToken = await issue(res.user); }
    else if (res && (res.badCreds || /غير مطابقة|غير صحيحة/.test(res.message || ''))) await registerFail(fk);
    return res;
  }
  let session = null;
  if (action !== 'GET_PUBLIC_INIT_DATA' && action !== 'GET_SUPPLIER_PORTAL' && action !== 'SUPPLIER_UPDATE_PO_ITEM') { session = await verify(token); if (!session) return EXPIRED; }
  if (action === 'BOOKS_TRAINING') {
    if (session?.userType !== 'ADMIN' || session.role !== 'Admin' || session.mustChangePassword) return {success:false,message:'التدريب متاح لمدير المنظومة فقط.'};
    return rt.train(payload?.shortage !== false);
  }
  if (session && ["GET_ADMIN_DASHBOARD_DATA","GET_EMPLOYEE_PORTAL_DATA","SUBMIT_OR_UPDATE_RESERVATION"].includes(action)) await checkScheduledOpening(rt);
  // لوحة الإدارة: بصمة البيانات (عدد الصفوف + آخر تعديل + نسخة المنطق). لو زي اللي عند المتصفح ← بلا إعادة إرسال
  if (action === 'GET_ADMIN_DASHBOARD_DATA' && session && session.userType === 'ADMIN') {
    const [v] = await sql`select count(*)::text as c, coalesce(max(xmin::text::bigint), 0)::text as x from books.records`;
    const ver = v.c + '.' + v.x + '.' + rtCommit.slice(0, 8) + '.' + session.role;
    if (payload && payload.since && payload.since === ver) return { success: true, notModified: true, ver };
    const res = await rt.run(store, action, rt.apiFn(action, payload, session), { readOnly: true });
    if (res && res.success) res.ver = ver;
    return res;
  }
  return await rt.run(store, action, rt.apiFn(action, payload, session), { readOnly: READ_ONLY.has(action), scope: rt.scopeFor(action, payload, session) });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  await ready;
  if (req.method === 'GET' && new URL(req.url).searchParams.has('health')) { const h = await health(); return reply(h, h.success ? 200 : 503); }
  if (req.method !== 'POST') return reply({ success: true, service: 'we-books', version: (await runtime()).E.SYSTEM_CONFIG.VERSION });
  const ip = (req.headers.get('cf-connecting-ip') || (req.headers.get('x-forwarded-for') || '').split(',').pop() || '').trim();
  let body: any;
  try { body = JSON.parse(await req.text()); } catch { return reply({ success: false, message: 'طلب غير صالح.' }, 400); }
  if (!body || typeof body.action !== 'string') return reply({ success: false, message: 'طلب غير صالح.' }, 400);
  // عند امتلاء اتصالات قاعدة البيانات لحظياً (53300) تُعاد المحاولة بانتظار متزايد — آمن لأنها أخطاء فتح اتصال، فلم يبدأ شيء ولم يُكتب شيء
  // 57014 = انتهت مهلة انتظار القفل (أُلغيت الـ transaction كاملة فلا شيء كُتب)
  const busy = (e: any) => e && (['53300', '57P03', '57014', '40001', '40P01'].includes(e.code) || /too many clients|connection slots|max client|CONNECT_TIMEOUT/i.test(String(e.message || e.code)));
  try {
    for (let i = 0; ; i++) {
      try { return reply(await handle(body.action, body.payload || {}, body.token, ip), 200, /\bgzip\b/.test(req.headers.get('accept-encoding') || '')); }
      catch (e) { if (!busy(e) || i >= 8) throw e; await new Promise(r => setTimeout(r, Math.min(4000, 150 * 2 ** i) * (0.5 + Math.random()))); }
    }
  }
  catch (err) { console.error(body.action, err); return reply({ success: false, message: 'حدث خطأ في الخادم أثناء تنفيذ العملية. حاول مرة أخرى.' }); }
});
