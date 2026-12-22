/* ============================================================================
 * النواة: الحالة، الاتصال بالخادم، أدوات العرض، المكونات المشتركة، النوافذ
 * ========================================================================== */
"use strict";
const API_URL = (window.APP_CONFIG && window.APP_CONFIG.API_URL) || "";
const APP = { token: null, user: null, phaseId: null, emp: null, adm: null, cart: {}, plan: null, settlement: null, title: "مبادرة الكتب الخارجية" };

// ---------------------------------------------------------------- أدوات
const $ = (sel, root) => (root || document).querySelector(sel);
const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
const esc = s => String(s === undefined || s === null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const n = v => { const x = Number(v); return isNaN(x) ? 0 : x; };
const r2 = v => Math.round(n(v) * 100) / 100;
const ceil = v => { const x = Number(v); return isNaN(x) || x <= 0 ? 0 : Math.ceil(Math.round(x * 10000) / 10000); };
const fmt = v => r2(v).toLocaleString("en-US", { maximumFractionDigits: 2 });
// إخفاء الأسعار عن العضو (إعداد المرحلة من الإدارة): شاشات الحجز تعرض «🔒 بعد التوزيع» بدل أي مبلغ حتى إصدار الفاتورة النهائية
const PRICE_MASK_ROUTES = ["/e/home", "/e/books", "/e/cart", "/e/wiz", "/e/orders", "/e/pay"];
const priceMasked = () => !!(APP.emp && APP.emp.pricesHidden && !APP.adm && (typeof Router === "undefined" || !Router.current || PRICE_MASK_ROUTES.indexOf(Router.current) !== -1));
const PRICE_HIDDEN_HTML = `<span class="price-hidden inline-flex items-center gap-1 text-[12px] font-bold text-amber-700 whitespace-nowrap" title="السعر النهائي يظهر في الفاتورة بعد التوزيع">🔒 بعد التوزيع</span>`;
const PRICE_HIDDEN_TXT = "🔒 بعد التوزيع";
const money = v => priceMasked() ? PRICE_HIDDEN_HTML : `${fmt(v)} <span class="text-[.78em] font-medium opacity-60">ج.م</span>`;
const moneyTxt = v => priceMasked() ? PRICE_HIDDEN_TXT : fmt(v) + " ج.م";
/** سعر كتاب للعرض: مخفي ← شارة، غير مسعّر ← «يتسعّر» */
const priceTag = (b, html) => priceMasked() || (b && b.Price_Hidden) ? PRICE_HIDDEN_HTML : html;
const day = v => String(v || "").slice(0, 10);
const AR_MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
/** استحقاق قسط: بالشهر بلا يوم («فبراير 2027») — الخادم يحفظه آخر يوم في الشهر. no = 0 (كاش/مسدد سابق) أو أي يوم آخر ⇒ التاريخ كما هو. label (Due_Label): قبل الاستلام وأول دفعة ⇒ «مع الاستلام» بلا شهر */
const dueTxt = (v, no, label) => { if (label) return label; const s = day(v), m = s.match(/^(\d{4})-(\d\d)-(\d\d)$/); return m && String(no ?? "") !== "0" && +m[3] === new Date(+m[1], +m[2], 0).getDate() ? `${AR_MONTHS[m[2] - 1]} ${m[1]}` : s; };
/** أعمدة المبالغ في جداول الإدارة (تُضاف لها «ج.م» تلقائياً لو القيمة رقم مجرد) */
const MONEY_COL = /^(القيمة|القيمة التقديرية|قيمة الحجز|قيمة الغلاف|قبل الخصم|المسدد|المحصل|المحصّل|التكلفة|متوسط التكلفة|بالتكلفة|المتبقي|مدين|دائن|مدين \(منصرف\)|دائن \(وارد\)|سعر الموظف|الصافي|المقدم|المطلوب قبل الاستلام|المتأخر|المبلغ|الرصيد|رصيد دائن|الحد الائتماني|التوفير|توفير الخصم الإضافي|إيراد الموظفين|إجمالي الهامش|بعد خصم الأصناف)$/;
/** تاريخ موحّد للعرض في الإدارة: 2026-11-05 10:00 ← 5/11/2026 · 10:00 (النصوص فقط، لا القيم ولا الحسابات) */
const ISO_DT_RE = /(?<![\d/])(\d{4})-(\d\d)-(\d\d)(?:[ T](\d\d:\d\d)(?::\d\d(?:\.\d+)?)?)?(?![\d-])/g;
const prettyDate = s => String(s).replace(ISO_DT_RE, (m, y, mo, d, t) => `${+d}/${+mo}/${y}` + (t ? ` · ${t}` : ""));
const PrettyDates = {
  run(root) {
    if (!root || !root.querySelectorAll || !(typeof APP !== "undefined" && APP.user && APP.user.userType === "ADMIN")) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => /\d{4}-\d\d-\d\d/.test(n.nodeValue) && n.parentElement && !n.parentElement.closest("input,textarea,select,script,style,[contenteditable],.no-pretty,.doc-page,iframe") ? 1 : 2 });
    const ns = []; while (w.nextNode()) ns.push(w.currentNode);
    ns.forEach(n => { const v = prettyDate(n.nodeValue); if (v !== n.nodeValue) n.nodeValue = v; });
  },
  init() {
    if (PrettyDates._o || typeof MutationObserver === "undefined") return;
    let q = new Set(), t = 0;
    PrettyDates._o = new MutationObserver(ms => { ms.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1) q.add(n); else if (n.nodeType === 3 && n.parentElement) q.add(n.parentElement); }));
      if (!t) t = requestAnimationFrame(() => { t = 0; const s = q; q = new Set(); s.forEach(n => n.isConnected && PrettyDates.run(n)); }); });
    PrettyDates._o.observe(document.body, { childList: true, subtree: true });
  }
};
document.addEventListener("DOMContentLoaded", () => PrettyDates.init()); if (document.readyState !== "loading") setTimeout(() => PrettyDates.init(), 0);
const dt = v => String(v || "").slice(0, 16).replace("T", " ");
const sum = (a, f) => a.reduce((s, x) => s + n(typeof f === "function" ? f(x) : x[f]), 0);
const uniq = a => [...new Set(a)];
const by = (a, k) => { const m = {}; a.forEach(x => m[x[k]] = x); return m; };
const isTrue = v => v === true || String(v).toLowerCase() === "true";
const store = {
  get(k) { try { return JSON.parse(sessionStorage.getItem("wb_" + k)); } catch (e) { return null; } },
  set(k, v) { try { v === null ? sessionStorage.removeItem("wb_" + k) : sessionStorage.setItem("wb_" + k, JSON.stringify(v)); } catch (e) { /* التخزين غير متاح */ } }
};

// مواد تُدرَّس بلغة أجنبية: يظهر عليها شعار «كتب اللغات» للناشر إن وُجد
const LANG_SUBJECTS = ["إنجليزي", "ماث", "ساينس", "أي سي تي", "ديسكفري", "فرنساوي", "ألماني"];
/** شعار الناشر المناسب للمادة من خريطة الشعارات */
// شعارات مرفقة مع الموقع (تُكمِّلها الشعارات المرفوعة من الإدارة، والمرفوعة لها الأولوية)
const PUB_LOGOS_BUILTIN = { "المعاصر": "img/pub/maasar-ar.webp", "المعاصر|lang": "img/pub/maasar-en.webp", "سلاح التلميذ": "img/pub/silah.webp",
  "الأضواء": "img/pub/adwaa.webp", "جيم": "img/pub/gem.webp", "الامتحان": "img/pub/imtihan.webp",
  "بيت باي بيت": "img/pub/bitbybit.webp", "قطر الندى": "img/pub/qatr.webp", "الشاطر": "img/pub/shater.webp", "التأسيس السليم": "img/pub/taasis.webp",
  "سندباد": "img/pub/sindbad.webp", "بوني": "img/pub/pony.webp", "الباهر": "img/pub/baher.webp", "الباهر|lang": "img/pub/baher-en.webp",
  "المرشد": "img/pub/morshed.webp", "الأبرار": "img/pub/abrar.webp" };
const logoFor = (logos, pub, subject) => { logos = Object.assign({}, PUB_LOGOS_BUILTIN, logos || {}); return (LANG_SUBJECTS.includes(subject) && logos[pub + "|lang"]) || logos[pub] || ""; };
/** تصغير صورة وضغطها إلى WebP (أو JPEG) (عرض أقصى 600px، أقل من ~300 ك.ب) لرفع أغلفة الكتب */
function imgToWebp(file, max = 600) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file), im = new Image();
    im.onload = () => { const k = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement("canvas");
      c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      // سفاري على الآيفون لا يصدّر WebP: نرجع إلى JPEG
      const t = c.toDataURL("image/webp", 0.8).startsWith("data:image/webp") ? "image/webp" : "image/jpeg";
      let q = 0.82, d = c.toDataURL(t, q); while (d.length > 400000 && q > 0.4) { q -= 0.12; d = c.toDataURL(t, q); }
      res(d); };
    im.onerror = () => { URL.revokeObjectURL(url); rej(new Error("img")); };
    im.src = url;
  });
}
function ic(name, cls) {
  const p = (window.ICONS || {})[name] || "";
  return `<svg class="ico ${cls || ""}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
}

// ---------------------------------------------------------------- القواميس
const AR = {
  Draft: "مسودة", Open: "الحجز مفتوح", Scheduled: "لم يبدأ بعد", Closed: "الحجز مغلق", Ordered: "أُرسل للمكتبة", Receiving: "استلام وجرد", Delivering: "تسليم وتحصيل", Completed: "مكتملة",
  Pending: "قيد المراجعة", Fully_Allocated: "مخصص بالكامل", Partially_Allocated: "مخصص جزئياً", Waitlisted: "في قائمة الانتظار", Cancelled_By_Employee: "ألغاه الموظف", Carried_Forward: "رُحِّل لمرحلة تالية",
  Unpaid: "غير مسدد", Partially_Paid: "مسدد جزئياً", Paid_In_Full: "مسدد بالكامل", Overdue: "متأخر", Refund_Due: "مستحق رد", Zero_Allocation: "لا تخصيص",
  Paid: "مسدد", Partial: "مسدد جزئياً", INSTALLMENT: "تقسيط", CASH: "نقدي", WALLET: "محفظة إلكترونية", INSTAPAY: "إنستاباي", PAYROLL: "خصم من المرتب", FULL: "دفعة واحدة",
  Available: "متاح", Pricing: "جاري التسعير", Not_Yet_Printed: "لم يُطبع بعد", Suspended: "موقوف مؤقتاً", Discontinued: "ملغى",
  EXACT: "مطابق", SHORTAGE: "نقص", SURPLUS: "زيادة", NOT_PRINTED: "لم يُطبع", NOT_RECEIVED: "لم يصل", UNORDERED_ITEM: "غير مطلوب",
  Fulfilled: "مكتمل", Covered_From_Stock: "مغطى من المخزون", Cancelled: "ملغى",
  Approved: "معتمدة", Approved_With_Variance: "معتمدة بفرق", Voided: "ملغاة",
  Admin: "مدير المنظومة", Coordinator: "مسؤول المبادرة", Finance: "أمين الصندوق", Warehouse: "أمين المخزن", Employee: "موظف"
};
const ar = k => AR[k] || k || "—";
const TONE = {
  Open: "green", Scheduled: "blue", Closed: "amber", Ordered: "brand", Receiving: "brand", Delivering: "brand", Completed: "gray", Draft: "gray",
  Fully_Allocated: "green", Partially_Allocated: "amber", Waitlisted: "gray", Pending: "blue", Cancelled_By_Employee: "red", Carried_Forward: "gray",
  Paid_In_Full: "green", Paid: "green", Partially_Paid: "amber", Partial: "amber", Unpaid: "gray", Overdue: "red", Refund_Due: "blue", Zero_Allocation: "gray",
  Available: "green", Pricing: "amber", Not_Yet_Printed: "amber", Suspended: "gray", Discontinued: "red",
  EXACT: "green", SHORTAGE: "red", SURPLUS: "amber", NOT_PRINTED: "amber", NOT_RECEIVED: "red", Fulfilled: "green", Covered_From_Stock: "blue", Cancelled: "gray",
  Approved: "green", Approved_With_Variance: "amber", Voided: "red"
};
const pill = (code, label, tone) => `<span class="pill pill-${tone || TONE[code] || "gray"}">${esc(label || ar(code))}</span>`;

const cairoToday = () => { try { return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(new Date()); } catch (_) { return new Date().toISOString().slice(0, 10); } };

// ---------------------------------------------------------------- مؤشرات التحميل والتنبيهات
let busyCount = 0, blockCount = 0;
function busy(on, blocking) {
  busyCount = Math.max(0, busyCount + (on ? 1 : -1));
  $("#topProgress").classList.toggle("hidden", busyCount === 0);
  if (blocking !== undefined) {
    blockCount = Math.max(0, blockCount + (on ? 1 : -1));
    $("#blocker").classList.toggle("hidden", blockCount === 0);
  }
  if (busyCount === 0 && blockCount > 0) {
    blockCount = 0;
    $("#blocker").classList.add("hidden");
  }
}
function toast(msg, type) {
  const tone = { success: ["bg-slate-900 text-white", "circle-check", "text-emerald-400"], danger: ["bg-rose-600 text-white", "circle-alert", "text-white"], warning: ["bg-amber-50 text-amber-900 ring-1 ring-amber-200", "triangle-alert", "text-amber-500"], info: ["bg-white text-slate-800 ring-1 ring-slate-200", "info", "text-brand-600"] }[type || "success"];
  const d = document.createElement("div");
  d.className = `pointer-events-auto flex items-start gap-3 rounded-2xl px-4 py-3 shadow-lift text-[14px] font-medium animate-pop-in ${tone[0]}`;
  d.setAttribute("role", type === "danger" ? "alert" : "status");
  d.innerHTML = `${ic(tone[1], "mt-0.5 " + tone[2])}<div class="flex-1 leading-relaxed">${esc(msg)}</div><button class="opacity-60 hover:opacity-100" aria-label="إغلاق">${ic("x")}</button>`;
  d.querySelector("button").onclick = () => d.remove();
  $("#toasts").appendChild(d);
  setTimeout(() => d.remove(), type === "danger" ? 9000 : 4500);
}

// ---------------------------------------------------------------- الاتصال بالخادم
const BUSY_MSG = "المنصة عليها ضغط كبير دلوقتي ⏳ — جرّب كمان شوية";
function call(action, payload, opts) {
  opts = opts || {};
  busy(true, opts.block ? true : undefined);
  const done = r => {
    busy(false, opts.block ? false : undefined);
    if (r && !r.success && /الجلسة/.test(r.message || "") && APP.token) { logout(true); }
    return r;
  };
  if (!API_URL) return Promise.resolve(done({ success: false, message: "لم يُضبط رابط الخادم في config.js" }));
  // إعادة محاولة تلقائية عند رفض الخادم للطلب قبل تنفيذه (ضغط يوم الحجز) — فقط للعمليات الآمنة التكرار
  const SAFE_RETRY = /^(LOGIN_|GET_|SUBMIT_OR_UPDATE_RESERVATION$)/.test(action);
  const once = () => {
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = setTimeout(() => ctrl && ctrl.abort(), SAFE_RETRY ? 35000 : 60000);
    return fetch(API_URL, {
      method: "POST", redirect: "follow", signal: ctrl ? ctrl.signal : undefined,
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action, payload: payload || {}, token: APP.token })
    }).then(r => r.text()).then(t => {
      clearTimeout(timer);
      let j; try { j = JSON.parse(t); } catch (e) { return { success: false, retryable: true, overload: true, message: BUSY_MSG }; }
      // الخادم مزدحم (حدود الخطة): نعيد المحاولة بهدوء بدل إظهار خطأ تقني
      if (j && !j.success && /compute resources|idle timeout|Function failed|WORKER_LIMIT|too many/i.test(String(j.message || j.msg || j.error || ""))) return { success: false, retryable: true, overload: true, message: BUSY_MSG };
      return j;
    }).catch(err => {
      clearTimeout(timer);
      if (err && err.name === "AbortError" && SAFE_RETRY) return { success: false, retryable: true, overload: true, message: BUSY_MSG };
      return { success: false, retryable: !(err && err.name === "AbortError"), message: err && err.name === "AbortError" ? "انتهت مهلة الاتصال بالخادم. تحقق من الإنترنت وحاول مرة أخرى." : "تعذر الاتصال بالخادم. تحقق من الإنترنت." };
    });
  };
  const attempt = async () => {
    let r;
    let warned = false;
    for (let i = 0; i < (SAFE_RETRY ? 6 : 1); i++) {
      if (i) await new Promise(res => setTimeout(res, (r && r.overload ? Math.min(30000, 3000 * Math.pow(2, i - 1)) : 700 * Math.pow(2, i - 1)) * (0.5 + Math.random())));
      r = await once();
      if (r.overload && !warned && typeof toast === "function") { warned = true; toast("زحمة على المنصة دلوقتي ⏳ — بنعيد المحاولة لوحدنا، خليك مكانك", "warning"); }
      if (r.success || !r.retryable) break;
    }
    if (r) delete r.retryable;
    return done(r);
  };
  return attempt();
}
/** تنفيذ عملية تغيّر البيانات: تأكيد اختياري ← تنفيذ ← تنبيه ← إعادة تحميل */
async function act(action, payload, confirmOpts) {
  if (confirmOpts && !(await UI.confirm(typeof confirmOpts === "string" ? { message: confirmOpts } : confirmOpts))) return null;
  const r = await call(action, payload, { block: true });
  toast(r.message || (r.success ? "تم بنجاح" : "حدث خطأ"), r.success ? "success" : "danger");
  (r.warnings || []).forEach(w => toast(w, "warning"));
  if (r.success) await reloadData();
  return r;
}
/** حزمة الإدارة تُحمَّل عند دخول الإدارة فقط — الموظف على موبايل ضعيف لا يحمّل ~250 ك.ب لا يحتاجها */
const ADMIN_BUNDLE = ["js/admin.js", "js/xlsx-books.js", "js/reports.js", "js/insights.js", "js/admin-pickup.js", "js/close.js", "js/books-pro.js"];
let adminBundleP = null, adminBundleReady = false;
function loadAdminBundle() {
  if (adminBundleReady || (typeof Admin !== "undefined" && typeof Rep !== "undefined" && typeof BP !== "undefined")) return Promise.resolve();
  if (adminBundleP) return adminBundleP;
  const me = document.querySelector('script[src*="js/core.js"]'), v = me ? (me.getAttribute("src").split("?")[1] || "") : "";
  const one = src => new Promise((ok, no) => { const s = document.createElement("script"); s.src = src + (v ? "?" + v : ""); s.async = false; s.onload = ok; s.onerror = () => no(new Error(src)); document.head.appendChild(s); });
  adminBundleP = ADMIN_BUNDLE.reduce((p, f) => p.then(() => one(f)), Promise.resolve()).then(() => { adminBundleReady = true; if (typeof Shell !== "undefined" && Shell.type === "ADMIN") Shell.build("ADMIN"); }).catch(e => { adminBundleP = null; toast("تعذر تحميل لوحة الإدارة — تأكد من الإنترنت وحدّث الصفحة", "danger"); throw e; });
  return adminBundleP;
}
async function reloadData() {
  if (!APP.user) return;
  if (APP.user.userType === "ADMIN") { await loadAdminBundle(); await Admin.load(); } else await Emp.load();
}

/** علامة صغيرة للبند المُرحَّل من مرحلة سابقة (موظف وإدارة) */
function carriedTag(i) {
  if (!i || !i.Carried_From_Item_ID) return "";
  const from = (String(i.Carried_From_Item_ID).match(/RES-([^-]+-\d+)-/) || [])[1] || "";
  return ` <span class="inline-flex items-center gap-0.5 align-middle rounded-full bg-violet-50 text-violet-700 ring-1 ring-violet-200 px-1.5 py-px text-[10.5px] font-bold whitespace-nowrap" title="مُرحَّل من ${from} بوقت حجزه الأصلي">↪ مُرحَّل${from ? " من " + from : ""}</span>`;
}
// ---------------------------------------------------------------- مكونات العرض
const UI = {
  empty(icon, title, sub, action) {
    return `<div class="flex flex-col items-center justify-center text-center py-10 px-6">
      <div class="w-16 h-16 rounded-3xl bg-brand-50 text-brand-500 flex items-center justify-center mb-4 text-[28px]">${ic(icon)}</div>
      <div class="font-bold text-slate-800">${esc(title)}</div>${sub ? `<div class="text-sm text-slate-500 mt-1 max-w-xs leading-relaxed">${esc(sub)}</div>` : ""}${action || ""}</div>`;
  },
  skeleton(rows) {
    return `<div class="space-y-3">${Array.from({ length: rows || 4 }, (_, i) => `<div class="skeleton ${i ? "h-16" : "h-28"}"></div>`).join("")}</div>`;
  },
  pageHead(title, sub, actions) {
    return `<div class="adm-page-head flex flex-wrap items-end justify-between gap-3 mb-5">
      <div><h1 class="text-[22px] sm:text-2xl font-bold text-slate-900 tracking-tight">${title}</h1>${sub ? `<p class="text-sm text-slate-500 mt-1">${sub}</p>` : ""}</div>
      ${actions ? `<div class="flex flex-wrap gap-2">${actions}</div>` : ""}</div>`;
  },
  section(title, sub, body, actions, cls) {
    return `<section class="card ${cls || ""}"><div class="flex flex-wrap items-start justify-between gap-3 px-4 sm:px-5 pt-4 sm:pt-5 pb-3">
      <div><h2 class="card-title">${title}</h2>${sub ? `<p class="card-sub">${sub}</p>` : ""}</div>${actions ? `<div class="flex flex-wrap gap-2">${actions}</div>` : ""}</div>
      <div class="px-4 sm:px-5 pb-4 sm:pb-5">${body}</div></section>`;
  },
  kpi(label, value, opts) {
    opts = opts || {};
    const tones = { brand: "bg-brand-50 text-brand-600", green: "bg-emerald-50 text-emerald-600", amber: "bg-amber-50 text-amber-600", red: "bg-rose-50 text-rose-600", blue: "bg-sky-50 text-sky-600", gray: "bg-slate-100 text-slate-500" };
    const tone = opts.tone || "brand";
    const tag = opts.href ? `a href="#${opts.href}"` : "div", closeTag = opts.href ? "a" : "div";
    return `<${tag} class="kpi" data-tone="${esc(tone)}">
      <div class="flex items-start justify-between gap-2"><div class="text-[12.5px] font-semibold text-slate-500 leading-snug">${esc(label)}</div>
      <div class="kpi-ic w-9 h-9 rounded-xl flex items-center justify-center text-lg shrink-0 ${tones[opts.tone || "brand"]}">${ic(opts.icon || "chart-column")}</div></div>
      <div class="mt-2.5 flex items-baseline justify-between gap-2"><div class="kpi-val text-[22px] font-bold text-slate-900 num leading-tight">${value}</div>${opts.href ? `<span class="kpi-arrow text-brand-500">${ic("chevron-left", "!w-4 !h-4")}</span>` : ""}</div>
      ${opts.foot ? `<div class="text-xs text-slate-500 mt-1.5 leading-snug">${opts.foot}</div>` : ""}
      ${opts.pct !== undefined ? `<div class="mt-3 h-1.5 rounded-full bg-slate-100 overflow-hidden"><div class="h-full rounded-full ${opts.tone === "red" ? "bg-rose-500" : opts.tone === "amber" ? "bg-amber-500" : opts.tone === "green" ? "bg-emerald-500" : "bg-brand-600"}" style="width:${Math.max(0, Math.min(100, opts.pct))}%"></div></div>` : ""}
    </${closeTag}>`;
  },
  stat(label, value, cls) {
    return `<div class="rounded-xl bg-slate-50 px-3 py-2.5 ${cls || ""}"><div class="text-[11.5px] font-semibold text-slate-500">${esc(label)}</div><div class="font-bold text-slate-900 num mt-0.5">${value}</div></div>`;
  },
  /** جدول متجاوب: جدول على الشاشات المتوسطة فأكبر، وبطاقات على الموبايل */
  table(cols, rows, opts) {
    opts = opts || {};
    if (!rows.length) return opts.emptyHtml || UI.empty(opts.emptyIcon || "file-text", opts.empty || "لا توجد بيانات", opts.emptySub);
    const cell = (c, r) => { const v = typeof c.v === "function" ? c.v(r) : esc(r[c.v]); if (v === undefined || v === null || v === "") return `<span class="text-slate-300">—</span>`;
      // عملة موحّدة: عمود مالي قيمته رقم مجرد ⇒ «ج.م» صغيرة بعده (class cur-x يُستبعد من تصدير Excel)
      if (!opts.noCur && MONEY_COL.test(String(c.t)) && /^-?[\d,]+(\.\d+)?$/.test(String(v).replace(/<[^>]+>/g, "").trim())) return `${v} <span class="cur-x text-[.78em] font-medium opacity-60">ج.م</span>`;
      return v; };
    const tcols = cols.filter(c => !c.cardOnly);
    const head = `<thead><tr>${tcols.map(c => `<th class="${c.actions ? "col-act text-center " : ""}${c.cls || ""}">${c.t}</th>`).join("")}</tr></thead>`;
    const body = `<tbody>${rows.map(r => {
      const rCls = typeof opts.rowCls === "function" ? opts.rowCls(r) : (opts.rowCls || "");
      const rAttr = typeof opts.rowAttr === "function" ? opts.rowAttr(r) : "";
      return `<tr class="${rCls}" ${rAttr}>${tcols.map(c => `<td class="${c.actions ? "col-act text-center " : ""}${c.cls || ""}">${cell(c, r)}</td>`).join("")}</tr>`;
    }).join("")}</tbody>`;
    const foot = opts.foot ? `<tfoot>${opts.foot}</tfoot>` : "";
    const tableHtml = `<div class="${opts.cardsOnMobile === false ? "" : "hidden lg:block"} overflow-auto rounded-2xl ring-1 ring-slate-200/90 bg-white shadow-soft" ${opts.maxH ? `style="max-height:${opts.maxH}px"` : ""}><table class="tbl ${opts.tblCls || ""}" ${opts.id ? `id="${opts.id}"` : ""}>${head}${body}${foot}</table></div>`;
    if (opts.cardsOnMobile === false) return tableHtml;
    // بطاقة الموبايل: شريط لوني جانبي · الكود فوق العنوان · الكتاب سطر مميّز · الرقم الأهم (القيمة) بارز يساراً ·
    // الشارات (الحالة/النوع) تحته · باقي البيانات «حبوب» صغيرة متراصة تُخفى الفارغة · التواريخ مختصرة · الإجراءات أسفل
    const isTag = c => /^(الحالة|النوع|الوسيلة|حالة)/.test(String(c.t));
    const isHero = c => /^(القيمة|المبلغ|الإجمالي|الصافي|المتبقي|المتأخر|إجمالي|صافي|الرصيد)/.test(String(c.t));
    const isBook = c => /^(الكتاب|البيان)$/.test(String(c.t));
    const empty = v => /^<span class="text-slate-300">—<\/span>$/.test(v) || !String(v).replace(/<[^>]+>/g, "").trim();
    const shortDt = v => String(v).replace(/(\d{4})-(\d\d)-(\d\d)[ T](\d\d:\d\d)(:\d\d(\.\d+)?)?/g, (_, y, m, d, t) => `${+d}/${+m}/${y.slice(2)} · ${t}`);
    const inl = v => shortDt(v).replace(/<div/g, "<span").replace(/<\/div>/g, "</span> ");
    const card = opts.card || (r => {
      const vis = cols.filter(c => !c.noCard && !c.actions), act = cols.find(c => c.actions);
      let [first, ...rest] = vis, code = "";
      if (rest.length && /^(الكود|الرقم|رقم|#|المستند|الإيصال|الفاتورة)$/.test(String(first.t)) && !isTag(rest[0])) { code = cell(first, r); first = rest.shift(); }
      const tags = rest.filter(isTag), hero = rest.find(isHero), book = rest.find(c => isBook(c) && c !== first);
      const others = rest.filter(c => !isTag(c) && c !== hero && c !== book);
      const rCls = typeof opts.rowCls === "function" ? opts.rowCls(r) : "";
      const bad = /loss|late|danger|red/.test(rCls);
      const chips = [], blocks = [];
      others.forEach(c => { const v = cell(c, r); if (empty(v)) return; const txt = v.replace(/<[^>]+>/g, "").trim();
        if (c.cardWide || txt.length > 34) blocks.push(`<div class="mt-2 rounded-xl bg-slate-50/80 ring-1 ring-slate-100 px-2.5 py-2"><div class="text-[10.5px] font-semibold text-slate-400 mb-0.5">${c.t}</div><div class="text-[12.5px] text-slate-700 [overflow-wrap:anywhere]">${shortDt(v)}</div></div>`);
        else chips.push(`<span class="inline-flex items-baseline gap-1 rounded-lg bg-slate-50 ring-1 ring-slate-200/70 px-2 py-1 text-[11.5px] leading-tight max-w-full"><span class="text-slate-400 shrink-0">${c.t}</span><b class="font-semibold text-slate-800 num [overflow-wrap:anywhere]">${inl(v)}</b></span>`); });
      const hv = hero ? cell(hero, r) : "";
      return `<article class="relative overflow-hidden rounded-2xl bg-white ring-1 ${bad ? "ring-rose-200" : "ring-slate-200/80"} shadow-[0_1px_2px_rgba(15,23,42,.04),0_6px_16px_-8px_rgba(76,29,149,.18)] p-3 pr-4">
        <span class="absolute right-0 inset-y-0 w-1 ${bad ? "bg-rose-400" : "bg-gradient-to-b from-brand-500 via-brand-400 to-gold-400"}"></span>
        <div class="flex items-start gap-3">
          <div class="flex-1 min-w-0">
            ${code ? `<div class="text-[11px] text-slate-400 mb-0.5 text-right [&_*]:!text-[11px]" dir="rtl">${code}</div>` : ""}
            <div class="font-bold text-[14.5px] text-slate-900 leading-snug [overflow-wrap:anywhere]">${cell(first, r)}</div>
            ${book && !empty(cell(book, r)) ? `<div class="mt-1.5 flex items-start gap-1.5 text-[13px] font-semibold text-brand-900 leading-snug">${ic("book-open", "!w-4 !h-4 mt-0.5 text-brand-500 shrink-0")}<span class="min-w-0 [overflow-wrap:anywhere]">${cell(book, r)}</span></div>` : ""}
          </div>
          ${hero && !empty(hv) || tags.length ? `<div class="shrink-0 flex flex-col items-end gap-1 text-left">${hero && !empty(hv) ? `<div class="text-[10px] font-semibold text-slate-400">${hero.t}</div><div class="font-display font-bold text-[18px] leading-none text-brand-800 num">${hv}</div>` : ""}${tags.map(c => `<div class="text-[11.5px]">${cell(c, r)}</div>`).join("")}</div>` : ""}
        </div>
        ${chips.length ? `<div class="flex flex-wrap gap-1.5 mt-2.5">${chips.join("")}</div>` : ""}
        ${(() => { const pc = cols.find(c => /^المسدد/.test(String(c.t))); if (!pc || !hero) return ""; const num = v => +String(v).replace(/<[^>]+>/g, "").replace(/[^\d.\-]/g, "") || 0; const tot = num(hv), pd = num(cell(pc, r)); if (!(tot > 0)) return "";
          const pct = Math.max(0, Math.min(100, Math.round(pd / tot * 100))); return `<div class="mt-2.5 flex items-center gap-2"><div class="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden"><div class="h-full rounded-full ${pct >= 100 ? "bg-emerald-500" : "bg-gradient-to-l from-brand-500 to-gold-400"}" style="width:${pct}%"></div></div><span class="text-[10.5px] font-bold num ${pct >= 100 ? "text-emerald-600" : "text-slate-500"}">${pct}%</span></div>`; })()}
        ${blocks.join("")}
        ${act ? `<div class="wb-acts flex flex-wrap items-center justify-end gap-1.5 mt-2.5 pt-2.5 border-t border-dashed border-slate-200">${cell(act, r)}</div>` : ""}</article>`;
    });
    return tableHtml + `<div class="lg:hidden grid gap-2 sm:grid-cols-2">${rows.slice(0, opts.mobileLimit || 300).map(card).join("")}</div>`;
  },
  progress(pct, tone) {
    return `<div class="h-2 rounded-full bg-slate-100 overflow-hidden"><div class="h-full rounded-full ${tone || "bg-brand-600"} transition-all" style="width:${Math.max(0, Math.min(100, pct))}%"></div></div>`;
  },
  donut(pct, size, label, color) {
    const s = size || 120, r = s / 2 - 9, c = 2 * Math.PI * r, p = Math.max(0, Math.min(100, pct || 0));
    return `<svg width="${s}" height="${s}" viewBox="0 0 ${s} ${s}" class="-rotate-90"><circle cx="${s / 2}" cy="${s / 2}" r="${r}" fill="none" stroke="currentColor" stroke-width="10" class="text-white/15"/>
      <circle cx="${s / 2}" cy="${s / 2}" r="${r}" fill="none" stroke="${color || "#f9b224"}" stroke-width="10" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p / 100)}" style="transition:stroke-dashoffset .8s"/></svg>
      <div class="absolute inset-0 flex flex-col items-center justify-center"><div class="text-2xl font-bold num">${Math.round(p)}%</div>${label ? `<div class="text-[11px] opacity-80">${label}</div>` : ""}</div>`;
  },
  /** أعمدة أفقية بسيطة: [{label, value, tone}] */
  bars(items, fmtFn) {
    const mx = Math.max(1, ...items.map(i => n(i.value)));
    return `<div class="space-y-3">${items.map(i => `<div${i.act ? ` role="button" tabindex="0" class="cursor-pointer rounded-lg -mx-1 px-1 hover:bg-slate-50" data-act="${i.act}" data-id="${esc(i.id)}"` : ""}><div class="flex justify-between text-[13px] mb-1"><span class="font-semibold text-slate-700 truncate">${esc(i.label)}</span><span class="num text-slate-500">${fmtFn ? fmtFn(i.value) : fmt(i.value)}</span></div>
      <div class="h-2.5 rounded-full bg-slate-100 overflow-hidden"><div class="h-full rounded-full ${i.tone || "bg-brand-600"}" style="width:${n(i.value) / mx * 100}%"></div></div></div>`).join("")}</div>`;
  },
  /** مخطط حلقي متعدد الأجزاء: [{label, value, color}] */
  ring(parts, center) {
    const total = sum(parts, "value"), s = 150, r = 58, c = 2 * Math.PI * r;
    let off = 0;
    const segs = total ? parts.filter(p => n(p.value) > 0).map(p => { const len = n(p.value) / total * c; const el = `<circle cx="75" cy="75" r="${r}" fill="none" stroke="${p.color}" stroke-width="16" stroke-dasharray="${len} ${c - len}" stroke-dashoffset="${-off}"/>`; off += len; return el; }).join("") : "";
    return `<div class="flex flex-col sm:flex-row items-center gap-5"><div class="relative shrink-0"><svg width="${s}" height="${s}" viewBox="0 0 150 150" class="-rotate-90"><circle cx="75" cy="75" r="${r}" fill="none" stroke="#f1f5f9" stroke-width="16"/>${segs}</svg>
      <div class="absolute inset-0 flex flex-col items-center justify-center text-center">${center || ""}</div></div>
      <ul class="space-y-2.5 w-full">${parts.map(p => { const pct = total ? Math.round(n(p.value) / total * 100) : 0; return `<li class="flex items-center justify-between gap-3 text-[13px]"><span class="flex items-center gap-2 text-slate-600"><span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${p.color}"></span><span>${esc(p.label)}</span></span><span class="flex items-center gap-2 shrink-0"><span class="text-[11px] font-semibold text-slate-400 num">${pct}%</span><span class="font-bold num text-slate-900">${fmt(p.value)}</span></span></li>`; }).join("")}</ul></div>`;
  },
  avatar(name, cls) {
    const parts = String(name || "؟").trim().split(/\s+/);
    const t = (parts[0] || "").charAt(0) + (parts[1] ? parts[1].charAt(0) : "");
    return `<div class="shrink-0 rounded-2xl bg-gradient-to-br from-gold-300 to-gold-500 text-brand-950 font-bold flex items-center justify-center ${cls || "w-11 h-11 text-base"}">${esc(t)}</div>`;
  },

  // ---------------------------------------------------------------- النوافذ (Bottom sheet على الموبايل / Modal على الشاشات الأكبر)
  _stack: [],
  _ignorePop: 0,
  _pendingPush: 0,
  open(html, opts) {
    opts = opts || {};
    const root = document.createElement("div");
    root.className = "fixed inset-0 z-50 flex items-end sm:items-center justify-center";
    root.innerHTML = `<div data-bd class="absolute inset-0 bg-ink-950/50 backdrop-blur-[2px] animate-fade-in"></div>
      <div role="dialog" aria-modal="true" class="relative w-full ${opts.xl ? "sm:max-w-6xl" : opts.wide ? "sm:max-w-3xl" : "sm:max-w-lg"} max-h-[92vh] flex flex-col bg-white rounded-t-4xl sm:rounded-3xl shadow-lift animate-sheet-up sm:animate-pop-in safe-b">
        <div class="sm:hidden flex justify-center pt-2.5"><div class="w-10 h-1.5 rounded-full bg-slate-200"></div></div>
        ${opts.title ? `<div class="flex items-center justify-between gap-3 px-5 pt-3 sm:pt-5 pb-3 border-b border-slate-100"><div><h3 class="text-[17px] font-bold text-slate-900">${esc(opts.title)}</h3>${opts.sub ? `<p class="text-xs text-slate-500 mt-0.5">${esc(opts.sub)}</p>` : ""}</div><button data-close class="icon-btn -ml-2" aria-label="إغلاق">${ic("x")}</button></div>` : ""}
        <div data-body class="overflow-y-auto px-5 py-4 flex-1">${html}</div>
        ${opts.footer ? `<div data-foot class="px-5 py-3.5 border-t border-slate-100 bg-white rounded-b-3xl">${opts.footer}</div>` : ""}
      </div>`;
    document.body.appendChild(root);
    document.body.classList.add("overflow-hidden");
    const entry = { root, onClose: opts.onClose };
    UI._stack.push(entry);
    const close = () => UI.close(entry);
    root.querySelector("[data-bd]").onclick = () => { if (!opts.static) close(); };
    $$("[data-close]", root).forEach(b => b.onclick = close);
    if (UI._ignorePop > 0) UI._pendingPush++;   // رجوع سابق لم يكتمل بعد: نؤجل إضافة السجل حتى يكتمل
    else { try { history.pushState({ sheet: UI._stack.length }, ""); } catch (e) { /* */ } }
    const f = root.querySelector("input:not([type=hidden]):not([readonly]),select,textarea");
    if (f && window.matchMedia("(min-width:640px)").matches) setTimeout(() => f.focus(), 50);
    return { root, close, body: root.querySelector("[data-body]") };
  },
  close(entry, fromPop) {
    const i = UI._stack.indexOf(entry); if (i === -1) return;
    UI._stack.splice(i, 1);
    entry.root.remove();
    if (!UI._stack.length) document.body.classList.remove("overflow-hidden");
    if (entry.onClose) entry.onClose();
    if (!fromPop) { UI._ignorePop++; try { history.back(); } catch (e) { UI._ignorePop--; } }
  },
  confirm(o) {
    o = o || {};
    return new Promise(res => {
      let done = false;
      const tone = o.tone || "primary";
      const m = UI.open(`<div class="flex gap-4 items-start"><div class="w-12 h-12 shrink-0 rounded-2xl flex items-center justify-center text-xl ${tone === "danger" ? "bg-rose-50 text-rose-600" : "bg-brand-50 text-brand-600"}">${ic(o.icon || (tone === "danger" ? "triangle-alert" : "circle-alert"))}</div>
        <div><div class="font-bold text-slate-900 text-[16px]">${esc(o.title || "تأكيد الإجراء")}</div><div class="text-sm text-slate-600 mt-1 leading-relaxed whitespace-pre-line">${esc(o.message || "")}</div></div></div>`,
        { footer: `<div class="flex gap-2"><button data-ok class="btn btn-${tone} flex-1">${esc(o.ok || "تأكيد")}</button><button data-close class="btn btn-outline flex-1">إلغاء</button></div>`, onClose: () => { if (!done) res(false); } });
      m.root.querySelector("[data-ok]").onclick = () => { done = true; res(true); m.close(); };
    });
  },
  prompt(o) {
    o = typeof o === "string" ? { label: o } : (o || {});
    return new Promise(res => {
      let done = false;
      const val = o.value === undefined ? "" : o.value;
      const m = UI.open(`<div>
        <label class="label font-bold text-slate-800 text-[15px] mb-2">${esc(o.title || o.label || "إدخال نص")}</label>
        ${o.sub ? `<p class="text-xs text-slate-500 mb-2 leading-relaxed">${esc(o.sub)}</p>` : ""}
        <input type="${o.type || "text"}" class="input w-full text-right" dir="rtl" style="direction:rtl;text-align:right;" value="${esc(val)}" placeholder="${esc(o.placeholder || "")}">
      </div>`, {
        title: o.title,
        footer: `<div class="flex gap-2"><button data-ok class="btn btn-${o.tone || "primary"} flex-1">${esc(o.ok || "تأكيد")}</button><button data-close class="btn btn-outline flex-1">إلغاء</button></div>`,
        onClose: () => { if (!done) res(null); }
      });
      const inp = m.root.querySelector("input");
      if (inp) {
        inp.focus();
        inp.select();
        inp.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); m.root.querySelector("[data-ok]").click(); } };
      }
      m.root.querySelector("[data-ok]").onclick = () => {
        const v = inp ? inp.value.trim() : "";
        if (o.required && !v) { toast("يرجى إدخال قيمة صحيحة", "warning"); return; }
        done = true; res(v); m.close();
      };
    });
  },
  /** نموذج إدخال: fields = [{name,label,type,value,options:[[v,l]],hint,required,min,max,placeholder,cols}] */
  form(o) {
    return new Promise(res => {
      let done = false;
      const f = o.fields.map(fd => {
        const id = "f_" + fd.name, req = fd.required ? "required" : "";
        let input;
        if (fd.type === "select") input = `<select id="${id}" name="${fd.name}" class="input" ${req}>${fd.options.map(op => `<option value="${esc(op[0])}" ${String(op[0]) === String(fd.value) ? "selected" : ""}>${esc(op[1])}</option>`).join("")}</select>`;
        else if (fd.type === "textarea") input = `<textarea id="${id}" name="${fd.name}" rows="${fd.rows || 3}" class="input" placeholder="${esc(fd.placeholder || "")}" ${req}>${esc(fd.value || "")}</textarea>`;
        else if (fd.type === "seg") input = `<div class="seg" style="grid-template-columns:repeat(${fd.options.length},1fr)" data-seg="${fd.name}">${fd.options.map(op => `<button type="button" data-v="${esc(op[0])}" aria-pressed="${String(op[0]) === String(fd.value)}">${esc(op[1])}</button>`).join("")}</div><input type="hidden" name="${fd.name}" value="${esc(fd.value || "")}">`;
        else if (fd.type === "check") return `<label class="flex items-center gap-3 rounded-xl bg-slate-50 px-3.5 py-3 ${fd.cols === 2 ? "col-span-2" : "col-span-2"}"><input type="checkbox" name="${fd.name}" class="w-5 h-5 accent-brand-700" ${fd.value ? "checked" : ""}><span class="text-sm font-semibold text-slate-700">${esc(fd.label)}</span></label>`;
        else if (fd.type === "html") return `<div class="col-span-2">${fd.html}</div>`;
        else input = `<input id="${id}" name="${fd.name}" type="${fd.type || "text"}" class="input" value="${esc(fd.value === undefined ? "" : fd.value)}" placeholder="${esc(fd.placeholder || "")}" ${fd.min !== undefined ? `min="${fd.min}"` : ""} ${fd.max !== undefined ? `max="${fd.max}"` : ""} ${fd.type === "number" ? `inputmode="decimal" step="any"` : ""} ${req}>`;
        return `<div class="${fd.cols === 1 ? "col-span-2 sm:col-span-1" : "col-span-2"}"><label class="label" for="${id}">${esc(fd.label)}</label>${input}${fd.hint ? `<p class="hint">${esc(fd.hint)}</p>` : ""}</div>`;
      }).join("");
      const m = UI.open(`${o.intro ? `<div class="rounded-2xl bg-brand-50/70 text-brand-900 text-sm px-4 py-3 mb-4 leading-relaxed">${o.intro}</div>` : ""}<form class="grid grid-cols-2 gap-4" novalidate>${f}<button type="submit" class="hidden"></button></form>`,
        { title: o.title, sub: o.sub, wide: o.wide, footer: `<div class="flex gap-2"><button data-ok class="btn btn-${o.tone || "primary"} flex-1">${o.icon ? ic(o.icon) : ""}${esc(o.ok || "حفظ")}</button><button data-close class="btn btn-outline">إلغاء</button></div>`, onClose: () => { if (!done) res(null); } });
      const form = m.root.querySelector("form");
      $$("[data-seg]", form).forEach(seg => seg.addEventListener("click", e => {
        const b = e.target.closest("button"); if (!b) return;
        $$("button", seg).forEach(x => x.setAttribute("aria-pressed", x === b)); form.elements[seg.dataset.seg].value = b.dataset.v;
        if (o.onChange) o.onChange(collect(), form);
      }));
      const collect = () => {
        const v = {};
        Array.from(form.elements || []).forEach(el => { if (el.name && !el.hasAttribute("data-series-g")) v[el.name] = el.type === "checkbox" ? el.checked : el.value; });
        o.fields.forEach(fd => { const el = form.elements[fd.name]; if (el) v[fd.name] = fd.type === "check" ? el.checked : el.value; });
        return v;
      };
      if (o.onChange) { const fire = () => o.onChange(collect(), form); form.addEventListener("input", fire); form.addEventListener("change", fire); fire(); }
      const submit = () => {
        const v = collect();
        const miss = o.fields.find(fd => fd.required && String(v[fd.name] || "").trim() === "");
        if (miss) { toast("أكمل الحقل: " + miss.label, "warning"); const el = form.elements[miss.name]; if (el && el.focus) el.focus(); return; }
        if (o.validate && !o.validate(v, form)) return;
        done = true; res(v); m.close();
      };
      form.onsubmit = e => { e.preventDefault(); submit(); };
      m.root.querySelector("[data-ok]").onclick = submit;
    });
  }
};
document.addEventListener("keydown", e => { if (e.key === "Escape" && UI._stack.length) UI.close(UI._stack[UI._stack.length - 1]); });
/** إغلاق النافذة الحالية ثم الانتقال لصفحة */
function closeAndGo(path) { const top = UI._stack[UI._stack.length - 1]; if (top) { UI._afterPop = path; UI.close(top); } else Router.go(path); }
window.addEventListener("popstate", () => { if (UI._ignorePop > 0) { UI._ignorePop--; if (!UI._ignorePop) { while (UI._pendingPush > 0) { UI._pendingPush--; try { history.pushState({ sheet: 1 }, ""); } catch (e) { /* */ } } } if (UI._afterPop && !UI._stack.length) { const p = UI._afterPop; UI._afterPop = null; Router.go(p); } return; } const top = UI._stack[UI._stack.length - 1]; if (top) UI.close(top, true); else Router.render(); });

// ---------------------------------------------------------------- الطباعة والتصدير
function openPrint(title, html) {
  const w = window.open("", "_blank");
  if (!w) return toast("اسمح بالنوافذ المنبثقة لهذا الموقع لطباعة المستند", "warning");
  const d = w.document;
  d.title = title; d.documentElement.setAttribute("dir", "rtl"); d.documentElement.setAttribute("lang", "ar");
  const base = location.href.replace(/[#?].*$/, "").replace(/[^/]*$/, "");
  const css = d.createElement("link"); css.rel = "stylesheet"; css.href = base + "app.css"; d.head.appendChild(css);
  const st = d.createElement("style");
  st.textContent = "body{background:#fff;padding:24px;font-size:12.5px}table{width:100%;border-collapse:collapse;margin:10px 0;border:1.2px solid #3a2059}th,td{border:1px solid #d9cfe9;padding:6px 8px;text-align:right}th{background:#3a2059;color:#fff;font-family:Cairo}tr:nth-child(even) td{background:#faf8fd}h1,h2{font-family:Cairo}h1{font-size:20px;font-weight:700}@page{margin:12mm}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}";
  d.head.appendChild(st);
  const b = Brand.get(), lg = k => `<img src="${Brand.logoUrl(k)}" style="height:52px;width:auto" onerror="this.style.display='none'">`;
  d.body.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;border-bottom:3px solid #552c83;padding-bottom:10px;margin-bottom:16px">
    ${lg("we")}<div style="flex:1;text-align:center"><div style="color:#64748b;font-size:12px">${esc(b.org)}</div><div style="font-weight:700;font-size:17px;color:#3a2059;font-family:Cairo">${esc(b.platform)}</div><div style="color:#64748b;font-size:12px">${esc(title)} · ${new Date().toLocaleString("ar-EG")}</div></div>${lg("union")}</div>` + html
    + `<div style="margin-top:18px;border-top:1px solid #e4def0;padding-top:6px;color:#94a3b8;font-size:10.5px;display:flex;justify-content:space-between"><span>${esc(b.credit || "")}</span><span>${esc(b.phone || "")}</span></div>`;
  setTimeout(() => { w.focus(); w.print(); }, 700);
}
function exportCSV(name, headers, rows) {
  if (!rows.length) return toast("لا توجد بيانات للتصدير", "warning");
  const clean = v => `"${String(v === undefined || v === null ? "" : v).replace(/<[^>]*>/g, "").replace(/"/g, '""').replace(/\n/g, " ")}"`;
  let csv = "﻿" + headers.map(clean).join(",") + "\r\n";
  rows.forEach(r => csv += r.map(clean).join(",") + "\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  a.download = name + ".csv"; a.click();
}

// ---------------------------------------------------------------- الموجِّه (Hash router)
const Router = {
  routes: {},
  current: null,
  add(path, fn) { this.routes[path] = fn; },
  go(path) { if (location.hash !== "#" + path) location.hash = path; else this.render(); },
  path() { return (location.hash || "").replace(/^#/, "") || ""; },
  render() {
    if (UI._stack.length) return;
    const p = this.path();
    if (p.startsWith("/v/") && typeof DocVerify !== "undefined") { DocVerify.render(decodeURIComponent(p.slice(3))); return; }
    if (!APP.user) { Shell.renderLogin(); return; }
    const scope = APP.user.userType === "ADMIN" ? "/a/" : "/e/";
    const key = p.startsWith(scope) ? p.split("?")[0] : scope + (scope === "/a/" ? "dash" : "home");
    const fn = this.routes[key] || this.routes[scope + (scope === "/a/" ? "dash" : "home")];
    this.current = key;
    if (!p.startsWith(scope)) { history.replaceState(null, "", "#" + key); }
    Shell.mount(key, fn);
    if (typeof Notif !== "undefined") Notif.badge();
  }
};
window.addEventListener("hashchange", () => Router.render());

// ---------------------------------------------------------------- الهوية: الاسم والشعارات وبيانات التواصل
// الشعاران: web/img/logo-we.png (يمين) و web/img/logo-union.png (يسار). إن لم يوجد الملف يظهر بديل نصي أنيق.
const BRAND_DEFAULT = { org: "النقابة العامة بالدقهلية", platform: "منصة حجز الكتب المخفضة", credit: "إعداد وتنفيذ الأستاذ محمود العراقي", phone: "01550100025", whatsapp: "01550100025", email: "mahmoud.eleraky@te.eg" };
const Brand = {
  get() { return Object.assign({}, BRAND_DEFAULT, store.get("brand") || {}, APP._brand || {}); },
  set(b) { if (!b) return; const clean = {}; Object.keys(b).forEach(k => { if (b[k]) clean[k] = b[k]; }); APP._brand = clean; store.set("brand", clean); APP.title = Brand.get().platform; },
  logoUrl(kind) { return (location.href.replace(/[#?].*$/, "").replace(/[^/]*$/, "")) + "img/logo-" + kind + ".png"; },
  /** شعار مع بديل نصي إن تعذّر تحميل الصورة */
  logo(kind, cls) {
    const fb = kind === "we" ? "WE" : "النقابة";
    return `<span class="logo-slot ${cls || ""}" data-logo="${kind}"><img src="img/logo-${kind}.png" alt="${kind === "we" ? "شعار WE" : "شعار النقابة"}" class="h-full w-auto object-contain" onerror="this.parentNode.classList.add('logo-missing');this.parentNode.textContent='${fb}'"></span>`;
  },
  waLink(num, text) { let d = String(num || "").replace(/\D/g, ""); if (d.startsWith("0")) d = "2" + d; return "https://wa.me/" + d + (text ? "?text=" + encodeURIComponent(text) : ""); }
};
APP.title = Brand.get().platform;

/** نافذة «تواصل مع المسؤول»: اتصال، واتساب برسالة جاهزة، بريد */
function openContact(topic) {
  const b = Brand.get(), u = APP.user || {};
  const who = u.userType === "EMPLOYEE" ? `أنا ${u.fullName || ""} (رقم ${u.empId || ""})` : (u.fullName ? `أنا ${u.fullName}` : "");
  const msg = `السلام عليكم، ${who} بخصوص ${b.platform}${topic ? " — " + topic : ""}: `;
  const btn = (href, icon, title, sub, tone) => `<a href="${href}" target="_blank" rel="noopener" class="flex items-center gap-3 rounded-2xl p-3.5 ring-1 ring-slate-200 hover:bg-slate-50 active:scale-[.98] transition"><span class="w-12 h-12 rounded-2xl ${tone} flex items-center justify-center text-[22px] shrink-0">${ic(icon)}</span><span class="flex-1"><b class="block text-slate-900">${title}</b><span class="block text-[12.5px] text-slate-500 num" dir="ltr" style="text-align:right">${esc(sub)}</span></span>${ic("chevron-left", "text-slate-300")}</a>`;
  UI.open(`<p class="text-[13.5px] text-slate-600 mb-3">عندك سؤال أو مشكلة في الحجز أو السداد؟ تواصل مباشرة مع مسؤول المنصة.</p>
    <div class="space-y-2.5">${b.whatsapp ? btn(Brand.waLink(b.whatsapp, msg), "message-circle", "واتساب", b.whatsapp, "bg-emerald-50 text-emerald-600") : ""}
    ${b.phone ? btn("tel:" + b.phone.replace(/\s/g, ""), "phone", "اتصال", b.phone, "bg-sky-50 text-sky-600") : ""}
    ${b.email ? btn("mailto:" + b.email + "?subject=" + encodeURIComponent(b.platform + (topic ? " — " + topic : "")) + "&body=" + encodeURIComponent(msg), "mail", "بريد إلكتروني", b.email, "bg-brand-50 text-brand-600") : ""}</div>
    ${b.credit ? `<p class="text-center text-[11.5px] text-slate-400 mt-4">${esc(b.credit)}</p>` : ""}`, { title: "تواصل مع المسؤول", sub: b.org });
}

// ================================================================ العمل بدون إنترنت
// القراءة: آخر رد ناجح لكل عملية GET_* يُحفظ على الجهاز ويُعرض لو النت قطع.
// الكتابة: عمليات الموظف غير المالية تُحفظ في «صندوق صادر» وتُرسل تلقائياً أول ما النت يرجع.
// العمليات المالية والإدارية لا تُؤجَّل أبداً (لا سداد ولا توزيع بدون اتصال) حفاظاً على الترقيم والأرصدة.
const Offline = {
  QUEUE: ["SUBMIT_OR_UPDATE_RESERVATION", "SAVE_MY_KIDS", "WAITLIST_DECISION", "EMP_CANCEL_REQUEST", "EMP_RETURN_REQUEST"],
  LAST_WINS: ["SUBMIT_OR_UPDATE_RESERVATION", "SAVE_MY_KIDS"],
  who() { const u = APP.user || {}; return u.empId || u.userId || "anon"; },
  netFail(r) { return !!(r && !r.success && /تعذر الاتصال|انتهت مهلة|ضغط كبير/.test(r.message || "")); },
  ck(action, payload) { return "wb_c_" + Offline.who() + "_" + action + "_" + JSON.stringify(payload || {}); },
  save(action, payload, r) { try { localStorage.setItem(Offline.ck(action, payload), JSON.stringify({ at: Date.now(), r })); } catch (_) { Offline.prune(); } },
  load(action, payload) { try { return JSON.parse(localStorage.getItem(Offline.ck(action, payload)) || "null"); } catch (_) { return null; } },
  prune() { try { Object.keys(localStorage).filter(k => k.startsWith("wb_c_")).forEach(k => localStorage.removeItem(k)); } catch (_) {} },
  box() { try { return JSON.parse(localStorage.getItem("wb_outbox") || "[]"); } catch (_) { return []; } },
  setBox(b) { let ok = true; try { localStorage.setItem("wb_outbox", JSON.stringify(b)); } catch (_) { ok = false; } Offline.bar(); return ok; },
  push(action, payload) {
    const who = Offline.who(), key = action + "|" + ((payload || {}).phaseId || "");
    const b = Offline.box().filter(x => !(Offline.LAST_WINS.includes(action) && x.who === who && x.key === key));
    const id = Date.now() + "-" + Math.random().toString(36).slice(2, 7);
    b.push({ id, who, key, action, payload: payload || {}, token: APP.token, at: Date.now() });
    // R01: نتأكد فعلاً إن العملية اتكتبت على الجهاز قبل ما نقول للمستخدم «اتحفظ»
    return Offline.setBox(b) && Offline.box().some(x => x.id === id);
  },
  FAIL: "تعذّر الحفظ على جهازك (مساحة المتصفح ممتلئة أو التصفح الخاص) ولم يُرسل الحجز — جرّب تاني لما النت يرجع.",
  flushing: false,
  async flush() {
    if (Offline.flushing || !navigator.onLine || !APP.token) return;
    const me = Offline.who(), b = Offline.box().filter(x => x.who === me);
    if (!b.length) return;
    Offline.flushing = true; let sent = 0, failed = [];
    try {
      for (const x of b) {
        if (!APP.token || Offline.who() !== me) break;
        const r = await _callNet(x.action, x.payload, {});
        if (Offline.netFail(r)) break;
        Offline.setBox(Offline.box().filter(y => y.id !== x.id));
        if (r.success) sent++; else failed.push(r.message);
      }
    } finally { Offline.flushing = false; }
    if (sent) { toast(`رجع النت ✅ اتبعت ${sent === 1 ? "التعديل اللي عملته" : sent + " تعديلات عملتها"} وانت أوفلاين`, "success"); try { if (APP.token) await reloadData(); } catch (_) {} }
    failed.forEach(m => toast("تعديل اتعمل أوفلاين ما اتقبلش: " + m, "danger"));
  },
  bar() {
    let el = document.getElementById("wb-offbar"); const off = !navigator.onLine, q = Offline.box().filter(x => x.who === Offline.who()).length;
    if (!off && !q) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement("div"); el.id = "wb-offbar"; el.style.cssText = "position:fixed;left:0;right:0;top:0;z-index:60;padding:calc(6px + env(safe-area-inset-top)) 12px 6px;font:600 12.5px Cairo,sans-serif;text-align:center;color:#fff;box-shadow:0 2px 8px rgba(0,0,0,.15)"; document.body.appendChild(el); }
    el.style.background = off ? "#b45309" : "#047857";
    el.textContent = off ? `مفيش إنترنت — بتشوف آخر بيانات محفوظة${q ? ` · ${q} تعديل مستني يتبعت` : " · تقدر تعدّل حجزك وهيتحفظ لما النت يرجع"}` : `جاري إرسال ${q} تعديل…`;
  }
};
const _callNet = call;
call = async function (action, payload, opts) {
  const isGet = /^GET_/.test(action);
  if(APP.user?._proxy && Offline.QUEUE.includes(action)) return _callNet(action,payload,opts);
  if (!navigator.onLine && Offline.QUEUE.includes(action) && APP.token) { if (!Offline.push(action, payload)) return { success: false, message: Offline.FAIL }; return { success: true, queued: true, message: "اتحفظ على جهازك 📴 وهيتبعت لوحده أول ما النت يرجع" }; }
  const r = await _callNet(action, payload, opts);
  if (isGet && r && r.success && !r.notModified) Offline.save(action, payload, r);
  if (Offline.netFail(r)) {
    if (isGet) { const c = Offline.load(action, payload); if (c) { Offline.bar(); return Object.assign({}, c.r, { offline: true, cachedAt: c.at }); } }
    if (Offline.QUEUE.includes(action) && APP.token) { if (!Offline.push(action, payload)) return { success: false, message: Offline.FAIL }; return { success: true, queued: true, busy: /ضغط/.test(r.message || ""), message: /ضغط/.test(r.message || "") ? "المنصة عليها زحمة — حجزك اتحفظ على جهازك وهيتبعت لوحده خلال دقايق ⏳ (وقت حجزك بيتحسب لحظة وصوله)" : "النت فاصل — اتحفظ على جهازك وهيتبعت لوحده أول ما يرجع 📴" }; }
    if (!isGet && !/^LOGIN_/.test(action)) r.message = "مفيش إنترنت — العملية دي لازم تتم والنت شغال (مش بتتأجل حفاظاً على الحسابات).";
  }
  return r;
};
window.addEventListener("online", () => { Offline.bar(); Offline.flush(); });
window.addEventListener("offline", () => Offline.bar());
setTimeout(() => { Offline.bar(); Offline.flush(); }, 1500);
setInterval(() => Offline.flush(), 60000);

// ================================================================ مسار الحجز (funnel) + أخطاء الموظفين لغرفة المتابعة
// إرسال خفيف بلا انتظار: كل خطوة مرة واحدة في الجلسة، والأخطاء بنصها المختصر
const Track = {
  sent: {},
  send(step, detail, tok) {
    try {
      if (!API_URL || (APP.user && (APP.user.userType === "ADMIN" || APP.user._proxy))) return;
      if (!/^err/.test(step)) { if (Track.sent[step]) return; Track.sent[step] = 1; }
      fetch(API_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, keepalive: true,
        body: JSON.stringify({ action: "TRACK", payload: { step, detail: String(detail || "").slice(0, 200) }, token: tok || APP.token }) }).catch(() => {});
    } catch (_) {}
  }
};
const _callTrack = call;
call = async function (action, payload, opts) {
  const r = await _callTrack(action, payload, opts);
  if (action === "TRACK") return r;
  try {
    if (action === "LOGIN_EMPLOYEE") { if (r.success) Track.send("login", "", r.sessionToken); else Track.send("err:login", r.message); }
    else if (action === "GET_EMPLOYEE_PORTAL_DATA" && r.success && !r.offline) Track.send("portal");
    else if (action === "SUBMIT_OR_UPDATE_RESERVATION") { if (r.success && !r.queued) Track.send("submit"); else if (!r.success) Track.send("err:submit", r.message); else Track.send("err:queued", r.message); }
    if (!r.success && /ضغط كبير/.test(r.message || "")) Track.send("err:busy", action);
  } catch (_) {}
  return r;
};

/** هل التوزيع اتعمل للمرحلة؟ قبل التوزيع (حجز/قفل/توريد/استلام) مفيش حاجة اسمها «كتب موصلتش» — كل الكتب لسه في الطريق */
/** طريقة السداد للفاتورة/الحجز: التقسيط دفعتان بلا مقدم، والكاش مبلغ واحد كامل عند الاستلام */
function planIsInst(x) { return String((x && (x.Payment_Plan_Type || x.Payment_Method_Selected || x.method)) || "") === "INSTALLMENT"; }
/** حسبة سطر الكتاب من اليمين للشمال: السعر × العدد = الإجمالي */
function calcRtl(price, qty, total, unit) {
  return `<span class="wb-calc" style="direction:rtl;unicode-bidi:isolate;display:inline-flex;flex-wrap:wrap;align-items:baseline;column-gap:.3rem"><span class="num">${fmt(price)}</span><span>×</span><span class="num">${fmt(qty)}</span><span>=</span><b class="text-slate-700"><span class="num">${fmt(total)}</span>${unit === false ? "" : " ج.م"}</b></span>`;
}
/** أقساط العضو من كل المراحل مجمّعة بتاريخ الاستحقاق: القسط الواحد = مجموع ما يخص كل فاتورة في نفس الموعد */
function instByDue(insts) {
  const by = {};
  (insts || []).forEach(i => { const k = String(i.Due_Date).slice(0, 10), o = by[k] = by[k] || { due: k, total: 0, paid: 0, rem: 0, rows: [] };
    o.total += n(i.Scheduled_Amount); o.paid += n(i.Paid_Amount); o.rem += n(i.Remaining_Inst_Amount); o.rows.push(i); });
  const R = v => Math.round(v * 100) / 100;
  return Object.keys(by).sort().map(k => { const o = by[k]; o.total = R(o.total); o.paid = R(o.paid); o.rem = R(o.rem); o.label = o.rows.every(i => i.Due_Label) ? o.rows[0].Due_Label : ""; return o; });
}
function allocRan(phase, items) {
  const st = phase && (phase.Effective_Status || phase.Phase_Status);
  if (st === "Delivering" || st === "Completed") return true;
  return (items || []).some(i => /^(Fully_Allocated|Partially_Allocated|Waitlisted)$/.test(String(i.Allocation_Status || "")));
}
