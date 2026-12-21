/* ============================================================================
 * بوابة الموظف: الرئيسية، الكتالوج والسلة، حجوزاتي، مدفوعاتي، حسابي
 * ========================================================================== */
"use strict";
const SUBJECT_TONES = [["#7c4bb6", "#46256b"], ["#0ea5e9", "#0369a1"], ["#10b981", "#047857"], ["#f59e0b", "#b45309"], ["#f43f5e", "#be123c"], ["#6366f1", "#4338ca"], ["#14b8a6", "#0f766e"], ["#a855f7", "#7e22ce"]];
// مفتاح السلة = كود الكتاب|المستفيد
const ck = (bookId, ben) => bookId + "|" + (ben || "");
const bk = key => String(key).split("|")[0], bn = key => String(key).split("|")[1] || "";
const relOn = () => !!(APP.emp && APP.emp.settings && APP.emp.settings.ALLOW_RELATIVE_BOOKING);
const toneOf = s => { let h = 0; String(s || "").split("").forEach(c => h = (h * 31 + c.charCodeAt(0)) >>> 0); return SUBJECT_TONES[h % SUBJECT_TONES.length]; };

const Emp = {
  filter: { stage: "", grade: "", type: "", track: "", subject: "", q: "" },
  ben: "", bens: [],   // المستفيد الحالي ("" = العضو وأبناؤه) وقائمة الأقارب
  dirty: false,

  async load() {
    const owner=APP.user;
    const r = await call("GET_EMPLOYEE_PORTAL_DATA", { phaseId: APP.phasePicked ? APP.phaseId : "" });
    if (owner!==APP.user) return;
    if (!r.success) { toast(r.message, "danger"); return; }
    const samePhase = APP.emp && r.activePhase && APP.phaseId === r.activePhase.Phase_ID;
    normalizePortalCatalog(r);
    APP.emp = r; if(!APP.user._proxy) store.set("cache", { t: "EMP", d: r });
    if (r.brand) Brand.set(r.brand);
    if (r.activePhase) APP.phaseId = r.activePhase.Phase_ID;
    if (!(samePhase && Emp.dirty)) Emp.resetCart();
    Shell.rerender();
    Notif.badge();
  },
  resetCart() {
    const r = APP.emp; APP.cart = {}; Emp.dirty = false;
    if (!r.activePhase) return;
    Emp.activeItems().forEach(i => { const k = ck(i.Book_ID, i.Beneficiary); APP.cart[k] = (APP.cart[k] || 0) + n(i.Requested_Qty); });
    Emp.bens = [...new Set(Emp.activeItems().map(i => i.Beneficiary).filter(Boolean))];
    if (Emp.ben && !Emp.bens.includes(Emp.ben)) Emp.ben = "";
    const h = r.myReservations.find(x => x.Phase_ID === APP.phaseId);
    APP.plan = {
      method: h ? h.Payment_Method_Selected : (r.employee.installmentAllowed ? "INSTALLMENT" : "CASH"),
      // التقسيط دفعتان بلا مقدم: EQUAL متساويتان · FIRST_FIXED القسط الأول بمبلغ محدد (الحجوزات القديمة بمقدم = متساويتان)
      downType: h && h.Down_Payment_Type === "FIRST_FIXED" ? "FIRST_FIXED" : "EQUAL",
      down: h && h.Down_Payment_Type === "FIRST_FIXED" ? n(h.Down_Payment_Input) : "",
      count: Math.max(2, h && h.Payment_Method_Selected === "INSTALLMENT" ? n(h.Installment_Count) : 2),
      channel: (h && h.Payment_Channel) || ""
    };
    if (!r.employee.installmentAllowed && APP.plan.method === "INSTALLMENT") APP.plan.method = "CASH";
  },
  activeItems() { return APP.emp.myReservationItems.filter(i => i.Phase_ID === APP.phaseId && !String(i.Allocation_Status).startsWith("Cancelled") && i.Allocation_Status !== "Carried_Forward"); },
  phaseItems() { return APP.emp.myReservationItems.filter(i => i.Phase_ID === APP.phaseId); },
  invoice() { return APP.emp.myInvoices.find(i => i.Phase_ID === APP.phaseId); },
  installments() { return APP.emp.myInstallments.filter(i => String(i.Emp_Inv_ID).indexOf("-" + APP.phaseId + "-") > 0).sort((a, b) => String(a.Due_Date).localeCompare(b.Due_Date)); },
  open() { return !!(APP.emp.activePhase && APP.emp.activePhase.Booking_Open); },
  bookMap() { return by(APP.emp.books, "Book_ID"); },
  totals() {
    const m = Emp.bookMap(); let cover = 0, net = 0, count = 0;
    Object.keys(APP.cart).forEach(id => { const b = m[bk(id)]; if (b) { cover += n(b.Cover_Price) * APP.cart[id]; net += n(b.Emp_Selling_Price) * APP.cart[id]; count += APP.cart[id]; } });
    return { cover, net, count, m };
  },
  /** أقساط لم يحن موعدها من مراحل سابقة: قيمة الحجز الجديد تتضاف عليها (نفس قاعدة الخادم mergeTarget_) */
  planMerge() {
    const r = APP.emp || {}, ph = r.activePhase || {};
    if (n(APP.plan.count) > 2) return null;
    const own = Emp.invoice && Emp.invoice(); if (own && !own.Plan_Merged_With && own.Plan_Due_Dates) return null;
    const ids = {}; (r.myInvoices || []).forEach(i => { if (i.Phase_ID !== APP.phaseId && planIsInst(i) && n(i.Remaining_Balance) > 0.004) ids[i.Emp_Inv_ID] = 1; });
    const today = cairoToday(), dsd = String(ph.Delivery_Start_Date || ph.End_DateTime || "").slice(0, 10), base = dsd > today ? dsd : today;
    const g = instByDue((r.myInstallments || []).filter(i => ids[i.Emp_Inv_ID] && n(i.Remaining_Inst_Amount) > 0.004 && String(i.Due_Date).slice(0, 10) > base));
    return g.length ? { rows: g, old: r2(g.reduce((s, o) => s + o.rem, 0)) } : null;
  },
  /** خطة السداد للعرض: rows = [{label, when, amount, old}] */
  planCalc(total) {
    const p = APP.plan;
    if (p.method !== "INSTALLMENT") return { type: "CASH", rows: [], cnt: 0, ok: true, err: "", merge: null };
    const merge = Emp.planMerge(), cnt = merge ? merge.rows.length : Math.max(2, parseInt(p.count, 10) || 2);
    const fixed = p.downType === "FIRST_FIXED" && cnt > 1 && total > 0 && !priceMasked(), first = r2(p.down), mixed = cartPriceStats().hasMixed;
    let err = "";
    if (fixed && !(first > 0)) err = "اكتب قيمة القسط الأول";
    else if (fixed && !mixed && first >= total) err = `القسط الأول لازم يكون أقل من الإجمالي (${fmt(total)} ج.م)`;
    const amounts = []; let left = total;
    if (fixed) { const f = Math.min(total, Math.max(0, first)); amounts.push(f); left = r2(total - f); }
    const k = cnt - amounts.length, each = Math.floor(left / k);
    for (let i = 1; i <= k; i++) { const a = i === k ? left : each; amounts.push(a); left = r2(left - a); }
    const nm = ["الأول", "الثاني", "الثالث", "الرابع", "الخامس", "السادس"], wh = ["أول الشهر اللي بعد الاستلام", "الشهر اللي بعده"];
    return { type: fixed ? "FIRST_FIXED" : "EQUAL", cnt, ok: !err, err, merge,
      rows: amounts.map((a, i) => ({ label: cnt === 1 ? "القسط المتبقي" : "القسط " + (nm[i] || i + 1), when: merge ? day(merge.rows[i].due) : (wh[i] || `بعد ${i + 1} شهور من الاستلام`), amount: a, old: merge ? merge.rows[i].rem : 0 })) };
  },
  daysLeft() {
    const ph = APP.emp.activePhase; if (!ph || !ph.End_DateTime) return null;
    const end = new Date(String(ph.End_DateTime).replace(" ", "T")); if (isNaN(end)) return null;
    return Math.ceil((end - new Date()) / 86400000);
  }
};

// ============================================================ الرئيسية
// ============================================================ العد التنازلي للمواعيد (فتح الحجز، إغلاقه، التسليم)
const toDate = v => { if (!v) return null; const d = new Date(String(v).replace(" ", "T")); return isNaN(d) ? null : d; };
/** الموعد القادم المهم للموظف في المرحلة: {label, at, art, tone} */
function nextMilestone(ph) {
  if (!ph) return null;
  const now = new Date(), st = toDate(ph.Start_DateTime), en = toDate(ph.End_DateTime), dl = toDate(ph.Delivery_Start_Date), nm = ph.Phase_Name ? ph.Phase_Name + " — " : "";
  if (dl && /^\d{4}-\d{2}-\d{2}$/.test(String(ph.Delivery_Start_Date))) dl.setHours(9, 0, 0, 0);
  if (st && st > now) return { label: nm + "يفتح الحجز بعد", at: st, art: "calendar", note: "جهّز قائمة كتب أولادك من دلوقتي" };
  if (ph.Booking_Open && en && en > now) return { label: (ph.Phase_Name ? "الحجز مفتوح - " + ph.Phase_Name : "الحجز مفتوح") + " · ينتهي الحجز في", at: en, art: "books", note: "احجز أو عدّل قبل ما الوقت يخلص" };
  if (dl && dl > now) return { label: nm + "يبدأ التسليم بعد", at: dl, art: "truck", note: planIsInst(Emp.invoice() || APP.plan) ? "كتبك في الطريق — تستلم من غير مقدم" : "كتبك في الطريق، جهّز المبلغ" };
  return null;
}
function countdownHTML(m) {
  if (!m) return "";
  const box = (k, l) => `<div class="flex-1 rounded-2xl bg-white ring-1 ring-brand-100 py-2.5 text-center shadow-soft"><div class="font-display text-[26px] sm:text-3xl font-bold text-brand-800 num leading-none" data-cd="${k}">--</div><div class="text-[11px] text-slate-500 mt-1">${l}</div></div>`;
  return `<section class="card card-pad mt-4 lg:mt-6 overflow-hidden"><div class="flex items-center gap-4">
    <div class="hidden sm:block shrink-0">${Art[m.art]("w-36 h-auto")}</div>
    <div class="flex-1 min-w-0"><div class="flex items-center justify-between gap-2"><h2 class="card-title">${ic("clock", "text-brand-600")} ${esc(m.label)}</h2><span class="text-[12px] text-slate-400 num">${esc(m.at.toLocaleDateString("ar-EG", { weekday: "long", day: "numeric", month: "long" }))}</span></div>
      <div class="flex gap-2 mt-3" id="cdBox" data-at="${m.at.getTime()}">${box("d", "يوم")}${box("h", "ساعة")}${box("m", "دقيقة")}${box("s", "ثانية")}</div>
      <div class="text-[12.5px] text-slate-500 mt-2.5">${esc(m.note)}</div></div></div></section>`;
}
/** تحديث العداد كل ثانية طالما هو ظاهر */
function startCountdown() {
  clearInterval(Emp._cd);
  const tick = () => { const el = document.getElementById("cdBox"); if (!el) { clearInterval(Emp._cd); return; }
    let ms = Math.max(0, Number(el.dataset.at) - Date.now()); const v = { d: Math.floor(ms / 864e5), h: Math.floor(ms / 36e5) % 24, m: Math.floor(ms / 6e4) % 60, s: Math.floor(ms / 1e3) % 60 };
    Object.keys(v).forEach(k => { const x = el.querySelector(`[data-cd="${k}"]`); if (x) x.textContent = String(v[k]).padStart(2, "0"); });
    if (!ms) { clearInterval(Emp._cd); setTimeout(() => reloadData(), 1500 + Math.random() * 25000); } }; // توزيع عشوائي حتى لا يضرب كل الموظفين الخادم في نفس الثانية (الخطة المجانية ~30 طلباً متزامناً)
  tick(); Emp._cd = setInterval(tick, 1000);
}

// ============================================================ حالة الكتاب بلغة بسيطة
// التسلسل: تم الحجز ← جاري التجهيز ← جاري الشحن ← جاهز للتسليم ← استلمته
const STAGES = [["تم الحجز", "notebook-pen"], ["جاري التجهيز", "boxes"], ["جاري الشحن", "truck"], ["جاهز للتسليم", "package-check"], ["استلمته", "circle-check"]];
function itemStage(i) {
  const ph = APP.emp.activePhase || {}, st = ph.Effective_Status || ph.Phase_Status;
  const req = n(i.Requested_Qty), al = n(i.Allocated_Qty), dl = n(i.Delivered_Qty);
  if (String(i.Allocation_Status).startsWith("Cancelled")) return { step: -1, label: "ملغي", tone: "red", icon: "ban" };
  if (i.Allocation_Status === "Carried_Forward") return { step: -1, label: "انتقل للمرحلة التالية", tone: "gray", icon: "arrow-left-right" };
  if (req && dl >= req) return { step: 4, label: "تم التسليم كاملاً 🎉", tone: "green", icon: "circle-check" };
  if (dl && al > dl) return { step: 3, label: `استلمت ${fmt(dl)} · متبقٍ ${fmt(al - dl)} جاهز`, tone: "green", icon: "package-check" };
  if (dl) return { step: 3, label: `تسليم جزئي (${fmt(dl)}/${fmt(req)}) · متبقٍ ${fmt(req - dl)}`, tone: "amber", icon: "clock" };
  if (req && al >= req) return { step: 3, label: "جاهز للتسليم", tone: "green", icon: "package-check" };
  if (al) return { step: 3, label: `متاح ${fmt(al)} · متبقٍ ${fmt(req - al)}`, tone: "amber", icon: "package-check" };
  const bk = (Emp.bookMap && Emp.bookMap()[i.Book_ID]) || {};
  if (bk.Book_Status === "Not_Yet_Printed") return { step: 1, label: "لم يُطبع من الناشر بعد", tone: "amber", icon: "clock" };
  if (["Delivering", "Completed"].includes(st)) return { step: 2, label: "بانتظار وصول كمية إضافية", tone: "amber", icon: "hourglass" };
  if (st === "Receiving") return { step: 2, label: "وصلت الشحنة — جاري الفرز والتخصيص", tone: "blue", icon: "boxes" };
  if (st === "Ordered") return { step: 2, label: "اتبعت للمكتبة — جاري التجهيز والشحن", tone: "blue", icon: "truck" };
  if (st === "Closed") return { step: 1, label: "الحجز اتقفل — جاري تجميع الطلبات", tone: "blue", icon: "boxes" };
  return { step: 0, label: "تم الحجز", tone: "brand", icon: "notebook-pen" };
}
const stagePill = g => `<span class="pill pill-${g.tone}" style="white-space:normal;max-width:100%;height:auto;line-height:1.5;padding-top:3px;padding-bottom:3px">${ic(g.icon)} ${esc(g.label)}</span>`;
/** متتبع مرن لحالة الطلب: يدعم التسليم الكامل والجزئي والمتبقي للترحيل */
function tracker(input) {
  const isArr = Array.isArray(input);
  if (!isArr) {
    const step = input;
    return `<ol class="flex items-start justify-between relative">${STAGES.map((s, i) => `<li class="flex-1 flex flex-col items-center text-center relative">
      ${i ? `<span class="absolute top-[18px] left-1/2 w-full h-1 rounded-full ${i <= step ? "bg-brand-500" : "bg-slate-200"}" style="z-index:0"></span>` : ""}
      <span class="relative z-[1] w-9 h-9 rounded-full flex items-center justify-center text-[16px] ${i < step ? "bg-brand-600 text-white" : i === step ? "bg-gold-400 text-brand-950 ring-4 ring-gold-100" : "bg-slate-100 text-slate-400"}">${ic(i < step ? "check" : s[1])}</span>
      <span class="mt-1.5 text-[10.5px] sm:text-[11.5px] font-semibold leading-tight ${i <= step ? "text-slate-800" : "text-slate-400"}">${s[0]}</span></li>`).join("")}</ol>`;
  }
  const active = input.filter(i => !String(i.Allocation_Status).startsWith("Cancelled") && i.Allocation_Status !== "Carried_Forward");
  const all = input;
  const req = sum(active, "Requested_Qty"), alloc = sum(active, "Allocated_Qty"), deliv = sum(active, "Delivered_Qty");
  const ready = active.reduce((s, i) => s + Math.max(0, n(i.Allocated_Qty) - n(i.Delivered_Qty)), 0);
  const remUnalloc = Math.max(0, req - alloc);
  const remTotal = Math.max(0, req - deliv);
  const carried = sum(((APP.emp || {}).myReservationItems || []).filter(i=>i.Carried_From_Item_ID && !String(i.Allocation_Status).startsWith("Cancelled") && all.some(x=>x.Res_Item_ID===i.Carried_From_Item_ID)), "Requested_Qty");
  const steps = active.map(i => itemStage(i).step).filter(x => x >= 0);
  const maxStep = steps.length ? Math.max(...steps) : 0;
  const fullDone = req > 0 && deliv >= req;
  const partialDeliv = deliv > 0 && deliv < req;
  const step = fullDone ? 4 : partialDeliv ? 4 : ready > 0 ? 3 : maxStep;
  const pct = req ? Math.round((deliv / req) * 100) : 0;

  let badge = "";
  if (fullDone) badge = `<span class="pill pill-green">${ic("circle-check")} تم التسليم كاملاً</span>`;
  else if (partialDeliv) badge = `<span class="pill pill-amber">${ic("package-check")} تسليم جزئي · ${fmt(deliv)} من ${fmt(req)}</span>`;
  else if (ready > 0 && ready < req) badge = `<span class="pill pill-brand">${ic("package-check")} جاهز تسليم جزئي (${fmt(ready)} من ${fmt(req)})</span>`;
  else if (ready > 0) badge = `<span class="pill pill-green">${ic("package-check")} جاهز للتسليم بالكامل</span>`;
  else if (carried > 0 && !req) badge = `<span class="pill pill-gray">${ic("arrow-left-right")} تم ترحيل ${booksWord(carried)} للمرحلة القادمة</span>`;

  const stepsHtml = `<ol class="flex items-start justify-between relative">${STAGES.map((s, i) => {
    const isLast = i === 4;
    const label = isLast ? (fullDone ? "استلمته كاملاً" : partialDeliv ? `تسليم جزئي (${fmt(deliv)}/${fmt(req)})` : s[0]) : s[0];
    const done = i < step || (isLast && fullDone);
    const cur = i === step && !(isLast && fullDone);
    const cls = done ? "bg-brand-600 text-white" : cur ? (partialDeliv ? "bg-amber-400 text-amber-950 ring-4 ring-amber-100" : "bg-gold-400 text-brand-950 ring-4 ring-gold-100") : "bg-slate-100 text-slate-400";
    return `<li class="flex-1 flex flex-col items-center text-center relative">
      ${i ? `<span class="absolute top-[18px] left-1/2 w-full h-1 rounded-full ${i <= step ? "bg-brand-500" : "bg-slate-200"}" style="z-index:0"></span>` : ""}
      <span class="relative z-[1] w-9 h-9 rounded-full flex items-center justify-center text-[16px] ${cls}">${ic(done ? "check" : s[1])}</span>
      <span class="mt-1.5 text-[10.5px] sm:text-[11.5px] font-semibold leading-tight ${i <= step ? "text-slate-800" : "text-slate-400"}">${esc(label)}</span></li>`;
  }).join("")}</ol>`;

  const summaryBar = req > 0 ? `<div class="mt-4 pt-3 border-t border-slate-100 space-y-2">
    <div class="flex flex-wrap items-center justify-between gap-2">${badge || `<span class="text-[12px] font-semibold text-slate-600">${esc(STAGES[step][0])}</span>`}<span class="text-[12px] text-slate-500 num">نسبة الاستلام: <b class="text-slate-800">${pct}%</b></span></div>
    <div class="h-2 w-full rounded-full bg-slate-100 overflow-hidden"><div class="h-full rounded-full transition-all duration-500 ${fullDone ? "bg-emerald-500" : partialDeliv ? "bg-amber-400" : "bg-brand-500"}" style="width:${pct}%"></div></div>
    <div class="flex flex-wrap items-center gap-2 text-[11.5px]">
      <span class="pill pill-gray num">المطلوب: ${fmt(req)}</span>
      <span class="pill ${deliv ? "pill-green" : "pill-gray"} num">المستلم: ${fmt(deliv)}</span>
      ${ready > 0 ? `<span class="pill pill-brand num">جاهز للاستلام الآن: ${fmt(ready)}</span>` : ""}
      ${!allocRan((APP.emp || {}).activePhase, active) ? (() => { const st = ((APP.emp || {}).activePhase || {}).Effective_Status || ((APP.emp || {}).activePhase || {}).Phase_Status; return Emp.open() ? `<span class="pill pill-brand">${ic("clock", "inline !w-3.5 !h-3.5 -mt-0.5")} الحجز مفتوح — يمكنك التعديل</span>` : st === "Closed" ? `<span class="pill pill-blue">${ic("boxes", "inline !w-3.5 !h-3.5 -mt-0.5")} تم قفل الحجز — جاري تجميع الطلبات</span>` : `<span class="pill pill-brand">${ic("truck", "inline !w-3.5 !h-3.5 -mt-0.5")} الكتب في الطريق من المكتبة</span>`; })() : remUnalloc > 0 ? `<span class="pill pill-amber num">متبقٍ للترحيل: ${fmt(remUnalloc)}</span>` : remTotal > 0 && !ready ? `<span class="pill pill-amber num">متبقٍ: ${fmt(remTotal)}</span>` : ""}
    </div>
  </div>` : (badge ? `<div class="mt-3 pt-2.5 border-t border-slate-100">${badge}</div>` : "");

  return `${stepsHtml}${summaryBar}`;
}
// الاسم الثلاثي مع الأسماء المركبة (عبد الرحمن، أبو بكر، محمد علي...)
const fullName3 = nm => { const w = String(nm || "").trim().split(/\s+/), out = [];
  for (let i = 0; i < w.length && out.length < 3; i++) { const t = w[i]; if (/^(عبد|عبدال|أبو|ابو|أبي|ابي)$/.test(t) && w[i + 1]) { out.push(t + " " + w[++i]); } else if (/^(ال|الدين|الله)$/.test(t) && out.length) { out[out.length - 1] += " " + t; } else out.push(t); }
  return out.join(" "); };
const booksWord = c => c === 1 ? "كتاب واحد" : c === 2 ? "كتابان" : c >= 3 && c <= 10 ? c + " كتب" : c + " كتاباً";

/** مسميات واضحة ومرنة لحالة المرحلة الحالية وتنويه ترحيل الكتب المتبقية */
function phaseStatusInfo(ph) {
  if (!ph) return { title: "لا توجد مرحلة حجز نشطة حالياً", sub: "تابع إشعارات الإدارة لمعرفة موعد فتح الحجز القادم.", icon: "calendar", tone: "slate" };
  const st = ph.Effective_Status || ph.Phase_Status;
  const nm = ph.Phase_Name ? `«${ph.Phase_Name}»` : "الحالية";
  const map = {
    Open: { title: `الحجز مفتوح الآن — ${nm}`, sub: "يمكنك حجز الكتب وتعديل طلبك حتى إغلاق باب الحجز.", icon: "sparkles", tone: "emerald" },
    Scheduled: { title: `الحجز للمرحلة ${nm} لم يبدأ بعد`, sub: "يمكنك تصفح الكتب وتجهيز قائمة أبنائك الآن، وسيُفتح الحجز فور بدء الموعد المحدد.", icon: "clock", tone: "sky" },
    Closed: { title: `تم إغلاق باب الحجز للمرحلة ${nm}`, sub: "جارٍ مراجعة وتجميع الطلبات تمهيداً لإرسال أمر التوريد للمكتبات.", icon: "lock", tone: "amber" },
    Ordered: { title: `الحجز متوقف مؤقتاً — جاري توريد المرحلة ${nm}`, sub: "تم إرسال طلبات الحجز للمكتبات، وبانتظار وصول الشحنات لبدء التوزيع.", icon: "truck", tone: "amber" },
    Receiving: { title: `الحجز متوقف مؤقتاً — جاري استلام وجرد المرحلة ${nm}`, sub: "وصلت الشحنات وجارٍ فرز الكتب وتخصيصها للحاجزين تمهيداً للتسليم.", icon: "boxes", tone: "amber" },
    Delivering: { title: `الحجز متوقف الآن لحين الانتهاء من تسليم المرحلة ${nm}`, sub: "تتم حالياً عمليات التسليم والتحصيل للطلبات المسجلة، وسيُتاح الحجز للمرحلة القادمة فور الانتهاء.", icon: "package-check", tone: "amber" },
    Completed: { title: `اكتملت المرحلة ${nm}`, sub: "تم الانتهاء من هذه المرحلة بالكامل. تابع إشعارات الإدارة لمعرفة موعد المرحلة القادمة.", icon: "circle-check", tone: "slate" }
  };
  return map[st] || { title: `الحجز متوقف مؤقتاً في المرحلة ${nm}`, sub: "يمكنك تصفح الكتب الآن، وسيتاح الحجز والتعديل فور فتح المرحلة.", icon: "lock", tone: "amber" };
}
function carryNotice(ph) {
  if (!ph || ph.Booking_Open) return null;
  const st = ph.Effective_Status || ph.Phase_Status;
  // المُرحَّل فعلاً = اللي نسخته في المرحلة الجديدة لسه قائمة (لو اتلغت هناك ميتحسبش)
  const sourceIds = new Set(Emp.phaseItems().map(i=>i.Res_Item_ID));
  const carried = sum((APP.emp.myReservationItems || []).filter(i=>sourceIds.has(i.Carried_From_Item_ID) && !String(i.Allocation_Status).startsWith("Cancelled")), "Requested_Qty");
  const pending = allocRan(ph, Emp.activeItems()) ? Emp.activeItems().reduce((s, i) => s + Math.max(0, n(i.Requested_Qty) - n(i.Allocated_Qty)), 0) : 0;
  const chose = Emp.activeItems().filter(i => n(i.Requested_Qty) > n(i.Allocated_Qty)).every(i => i.Waitlist_Choice === "carry");
  if (pending > 0) return { qty: pending, text: chose ? `تنويه: متبقٍ لك ${booksWord(pending)} لم تتوفر بعد — وافقت على ترحيلها للمرحلة القادمة بأولوية الحجز.` : `تنويه: متبقٍ لك ${booksWord(pending)} لم تتوفر بعد — اختار من «حجوزاتي»: ترحيلها للمرحلة القادمة أو إنهاء حجزك على المتاح.` };
  if (carried > 0) return { qty: carried, text: `تنويه: تم ترحيل ${booksWord(carried)} المتبقية لك إلى المرحلة القادمة.` };
  return null;
}

/** ملخص الحساب الصافي للموظف عبر كل الفواتير (المتبقي عليه − الرصيد الدائن له) ليظهر منطقياً وموحداً في كل الشاشات */
function empNetAccount() {
  const invs = (APP.emp && APP.emp.myInvoices) || [];
  const alayh = Math.round(invs.reduce((s, i) => s + n(i.Remaining_Balance), 0) * 100) / 100;
  const lah = Math.round(invs.reduce((s, i) => s + n(i.Credit_Balance), 0) * 100) / 100;
  const net = Math.round((alayh - lah) * 100) / 100;
  return { alayh, lah, net, netDue: Math.max(0, net), netCredit: Math.max(0, -net) };
}

Router.add("/e/home", view => {
  const r = APP.emp, u = APP.user, ph = r.activePhase;
  const name = fullName3(u.fullName);
  if (!ph) { view.innerHTML = Art.empty("calendar", "لا يوجد حجز مفتوح حالياً", "تابع إشعارات الإدارة لمعرفة موعد الحجز الجديد 🔔", `<button data-act="contact" class="btn btn-soft btn-sm mt-4">${ic("headset")} تواصل مع المسؤول</button>`); return; }
  const items = Emp.activeItems(), inv = Emp.invoice(), inst = Emp.installments(), acc = empNetAccount();
  const reqQty = sum(items, "Requested_Qty"), deliv = sum(items, "Delivered_Qty");
  const paidPct = inv && n(inv.Net_Final_Invoice_Amount) ? n(inv.Total_Paid_Amount) / n(inv.Net_Final_Invoice_Amount) * 100 : 0;
  const left = Emp.daysLeft(), next = inst.find(i => n(i.Remaining_Inst_Amount) > 0), t = Emp.totals();
  const steps = items.map(i => itemStage(i).step).filter(x => x >= 0), step = steps.length ? Math.min(...steps) : -1;
  const ready = items.reduce((s, i) => s + Math.max(0, n(i.Allocated_Qty) - n(i.Delivered_Qty)), 0);
  const rels = [...new Set(items.map(i => i.Beneficiary).filter(Boolean))];
  const hi = new Date().getHours() < 12 ? "صباح الخير" : "مساء الخير";

  // رسالة واحدة واضحة حسب موقفك الآن
  const psi = phaseStatusInfo(ph), carry = carryNotice(ph);
  let msg;
  if (ph.Booking_Open && !reqQty) msg = { icon: "sparkles", title: "الحجز مفتوح دلوقتي!", sub: left !== null ? (left <= 0 ? "النهارده آخر يوم للحجز" : `باقي ${left} يوم على قفل الحجز`) : "اختار كتب أولادك بخصم العاملين", cta: "ابدأ الحجز خطوة بخطوة", href: "#/e/wiz", act: "wizStart" };
  else if (ph.Booking_Open) msg = { icon: "circle-check", title: `حجزك محفوظ — ${booksWord(reqQty)}`, sub: "عايز تضيف أو تغيّر؟ " + (left !== null ? (left <= 0 ? "النهارده آخر يوم للتعديل" : `التعديل متاح ${left} يوم كمان`) : "التعديل متاح طول فترة الحجز"), cta: "راجع وعدّل حجزك", href: "#/e/wiz", act: "wizStart" };
  else if (ready) msg = { icon: "package-check", title: "كتبك جاهزة للتسليم", sub: `${booksWord(ready)} في انتظارك` + (acc.netDue > 0 ? ` — الصافي المطلوب ${fmt(acc.netDue)} ج.م` : " — مفيش مبلغ مطلوب، تعالى استلم") + (carry ? `\n${carry.text}` : ""), cta: "رمز الاستلام", href: "", act: "myQr" };
  else if (reqQty && deliv >= reqQty) msg = { icon: "circle-check", title: "استلمت كل كتب " + (ph.Phase_Name || "المرحلة دي"), sub: acc.netDue > 0 ? `صافي المتبقي عليك ${fmt(acc.netDue)} ج.م — تابعه من مدفوعاتي` : "بالتوفيق لأولادك في السنة الجديدة", cta: acc.netDue > 0 ? "مدفوعاتي" : "حجوزاتي", href: acc.netDue > 0 ? "#/e/pay" : "#/e/orders" };
  else if (reqQty) msg = { icon: STAGES[Math.max(0, step)][1], title: STAGES[Math.max(0, step)][0], sub: carry ? carry.text : "تابع كل خطوة لحظة بلحظة من «تتبّع طلبك» تحت", cta: "تابع طلبك", href: "#/e/orders" };
  else if ((ph.Effective_Status || ph.Phase_Status) === "Scheduled") msg = { icon: psi.icon, title: psi.title, sub: psi.sub, cta: "تصفّح الكتب وجهّز أولادك", href: "#/e/books" };
  else msg = { icon: psi.icon, title: psi.title, sub: carry ? carry.text : "لم تسجّل حجزاً في هذه المرحلة — " + psi.sub, cta: "", href: "" };

  const anns = (r.announcements || []).slice(0, 4);
  const netNextDue = next ? Math.max(0, Math.round((n(next.Remaining_Inst_Amount) - acc.lah) * 100) / 100) : 0;
  view.innerHTML = `

  <div class="grid gap-4 lg:gap-6 lg:grid-cols-3">
    <section class="hero text-white rounded-4xl p-5 sm:p-7 relative overflow-hidden lg:col-span-3 shadow-lift">
      <div class="absolute -left-16 -top-16 w-56 h-56 rounded-full bg-white/5"></div><div class="absolute left-10 -bottom-20 w-40 h-40 rounded-full bg-gold-400/10"></div>
      <div class="relative flex items-start justify-between gap-4">
        <div class="min-w-0">
          <div class="text-brand-200 text-sm">${hi}</div>
          <h1 class="font-bold mt-0.5 leading-snug break-words" style="font-size:clamp(18px,5.4vw,30px)">${esc(name)}</h1>
          <div class="flex flex-wrap items-center gap-2 mt-3">
            <span class="inline-flex items-center gap-1.5 rounded-full bg-gold-400 text-brand-950 px-3 py-1 text-[12.5px] font-bold">${ic("badge-percent")} خصم ${fmt(r.settings.UNIFIED_EMP_DISCOUNT_PCT)}%</span>
            <span class="inline-flex items-center gap-1.5 rounded-full bg-white/10 ring-1 ring-white/15 px-3 py-1 text-[12.5px] font-semibold">${ic("calendar-range")} ${esc(ph.Phase_Name)}</span>
          </div>
        </div>
        ${inv ? `<div class="relative shrink-0">${UI.donut(paidPct, 104, "مسدد")}</div>` : ""}
      </div>
      <div class="relative mt-5 rounded-2xl bg-white/10 ring-1 ring-white/15 p-4">
        <div class="flex items-start gap-3">
          <span class="w-11 h-11 rounded-xl bg-gold-400/20 text-gold-300 flex items-center justify-center text-xl shrink-0">${ic(msg.icon)}</span>
          <div class="flex-1 min-w-0"><div class="font-bold text-[16px] leading-snug">${esc(msg.title)}</div><div class="text-[13px] text-brand-200 mt-1 leading-relaxed">${esc(msg.sub)}</div></div>
        </div>
        ${msg.cta ? `<a ${msg.href ? `href="${msg.href}"` : ""} ${msg.act ? `data-act="${msg.act}"` : ""} class="btn btn-gold w-full mt-4 !h-12 !text-[15px] !text-brand-950 justify-center">${esc(msg.cta)} ${ic("chevron-left")}</a>` : ""}
      </div>
    </section>

  </div>

  ${anns.length ? `<details data-ann-wrap class="card card-pad my-3" ${anns.some(a => a.tone === "warning") ? "open" : ""}><summary class="cursor-pointer font-bold text-sm text-brand-800">${ic("megaphone", "text-brand-600")} إشعارات الإدارة (${fmt(anns.length)})</summary><div class="mt-3">${anns.map(a => `<div class="mb-2.5 last:mb-0 rounded-2xl p-3.5 flex gap-3 ${a.tone === "warning" ? "bg-amber-50 ring-1 ring-amber-200 text-amber-900" : a.tone === "success" ? "bg-emerald-50 ring-1 ring-emerald-200 text-emerald-900" : "bg-brand-50 ring-1 ring-brand-100 text-brand-900"}"><span class="text-xl mt-0.5">${ic("megaphone")}</span><div class="flex-1 min-w-0"><b class="block text-[14.5px]">${esc(a.title)}</b>${a.body ? `<p class="text-[13px] mt-0.5 whitespace-pre-line opacity-90">${esc(a.body)}</p>` : ""}<div class="text-[11px] opacity-60 mt-1 num">${esc(String(a.at || "").slice(0, 10))}</div></div></div>`).join("")}</div></details>` : ""}
  ${!items.length ? kidsHomeCard() : ""}
  ${countdownHTML(nextMilestone(ph))}
  ${items.length ? `<section class="card card-pad mt-4 lg:mt-6"><div class="flex items-center justify-between mb-4"><h2 class="card-title">${ic("truck", "text-brand-600")} تتبّع طلبك</h2><a href="#/e/orders" class="text-[12.5px] font-semibold text-brand-700">التفاصيل ←</a></div>
    <div class="flex items-center gap-3"><div class="hidden sm:block w-28 shrink-0">${Art[["books", "calendar", "truck", "box", "party"][deliv >= reqQty && reqQty ? 4 : (ready || deliv) ? 3 : Math.max(0, step)]]("w-full h-auto")}</div><div class="flex-1 min-w-0">${tracker(items)}</div></div></section>` : ""}
  ${next && acc.netDue > 0 ? `<section class="card card-pad mt-4 lg:mt-6">
      <div class="flex items-center justify-between"><h2 class="card-title">${ic("wallet", "text-brand-600")} القسط القادم</h2><a href="#/e/pay" class="text-[12.5px] font-semibold text-brand-700">كل الأقساط ←</a></div>
      <div class="mt-3 rounded-2xl ${next.Status === "Overdue" ? "bg-rose-50 ring-1 ring-rose-100" : "bg-brand-50"} p-4 flex flex-wrap items-end justify-between gap-2">
        <div><div class="text-[13px] ${next.Status === "Overdue" ? "text-rose-700" : "text-brand-700"} font-semibold">${esc(next.Admin_Custom_Notes || "قسط")} · ${next.Status === "Overdue" ? "متأخر من" : "موعده"} ${esc(day(next.Due_Date))}</div>
        <div class="text-3xl font-bold text-slate-900 num mt-1">${money(netNextDue)}</div>
        ${acc.lah > 0 ? `<div class="text-[11.5px] text-emerald-700 mt-0.5">بعد خصم رصيد لك (${moneyTxt(acc.lah)}) من ${moneyTxt(next.Remaining_Inst_Amount)}</div>` : ""}</div>
        <div class="text-[12.5px] text-slate-500">صافي المتبقي عليك <b class="num text-slate-800">${moneyTxt(acc.netDue)}</b></div></div>
    </section>` : ""}

  ${reqQty || inv || acc.alayh > 0 || acc.lah > 0 || Emp.dirty ? `<div class="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mt-4 lg:mt-6">
    ${UI.kpi("كتب محجوزة", fmt(reqQty), { icon: "book-open", tone: "brand", foot: Emp.dirty ? "عندك تعديلات لم تُحفظ" : rels.length ? `منها لـ ${rels.length} من الأقارب` : "" })}
    ${UI.kpi("جاهز للتسليم", fmt(ready), { icon: "package-check", tone: ready ? "green" : "gray", href: "/e/orders", foot: `استلمت ${fmt(deliv)} من ${fmt(reqQty)}` })}
    ${UI.kpi("وفّرت", inv ? money(inv.Total_Savings) : money(t.cover - t.net), { icon: "piggy-bank", tone: "green", foot: "مقارنة بالسعر قبل الخصم" })}
    ${acc.netCredit > 0
      ? UI.kpi("صافي رصيدك (لك)", money(acc.netCredit), { icon: "wallet", tone: "green", foot: acc.alayh > 0 ? `لك ${fmt(acc.lah)} − عليك ${fmt(acc.alayh)}` : "رصيد محفوظ لك" })
      : UI.kpi("صافي المتبقي عليك", money(acc.netDue), { icon: "hand-coins", tone: acc.netDue > 0 ? "amber" : "green", foot: acc.lah > 0 && acc.alayh > 0 ? `فاتورة ${fmt(acc.alayh)} − رصيد لك ${fmt(acc.lah)}` : acc.netDue === 0 && acc.alayh === 0 ? "حسابك متزن" : "" })}
  </div>` : ""}

  <details class="card card-pad mt-4 lg:mt-6">
    <summary class="cursor-pointer font-bold text-brand-800">${ic("smartphone", "inline")} طرق الدفع والتواصل مع المسؤول</summary>
    <ul class="mt-3 space-y-2 text-[13.5px] text-slate-600">
      <li class="flex gap-2.5">${ic("banknote", "text-emerald-600 mt-1 shrink-0")}<span>نقداً لأمين الصندوق وتاخد إيصال</span></li>
      <li class="flex items-start gap-2.5">${ic("smartphone", "text-sky-600 mt-1 shrink-0")}<span class="flex-1">محفظة أو إنستاباي باسم <b class="text-slate-800">${esc(String(r.settings.CASH_ACCOUNT_HOLDER || "").replace(/\s*\d{10,12}\s*/g, " ").trim())}</b>${(() => { const m = String(r.settings.PAY_WALLET || r.settings.PAY_INSTAPAY || r.settings.CASH_ACCOUNT_HOLDER || "").match(/01\d{9}/); return m ? ` <button type="button" data-act="copyNum" data-id="${m[0]}" class="inline-flex items-center gap-1 rounded-lg bg-slate-100 hover:bg-brand-50 text-brand-800 px-2 py-0.5 text-[12.5px] font-bold num align-middle">${m[0]} ${ic("copy", "!w-3 !h-3")}</button>` : ""; })()} وابعت رقم التحويل</span></li>
    </ul>
    <button data-act="contact" class="btn btn-soft btn-xs mt-3">${ic("headset")} تواصل مع المسؤول</button>
  </details>`;
  startCountdown();
});
on("copyNum", v => { try { navigator.clipboard.writeText(v); toast("تم نسخ الرقم: " + v, "success"); } catch (_) {} });
on("relQuick", () => { Router.go("/e/books"); setTimeout(() => ACTIONS.addBen(), 300); });

// ============================================================ الكتالوج والسلة
/** سعر بند: رقم، أو «مع الشحنة» لكتاب لم يُسعَّر بعد */
const lineAmt = l => priceMasked() ? PRICE_HIDDEN_HTML : n(l.price) ? fmt(l.qty * n(l.price)) : "🚚 مع الشحنة";
const pubLogo = (p, sub) => logoFor(APP.emp && APP.emp.pubLogos, p, sub);
on("coverZoom", id => {
  const b = APP.emp.books.find(x => x.Book_ID === id); if (!b || !b.Cover_URL) return;
  const q = APP.cart[ck(b.Book_ID, Emp.ben)] || 0, can = Emp.open() && Router.current !== "/e/orders"; // من «حجوزاتي» للعرض فقط
  const m = UI.open(`<img src="${esc(b.Cover_URL)}" alt="" class="w-full max-h-[60vh] object-contain rounded-2xl bg-slate-50">
    <div class="mt-3 flex items-center justify-between gap-3"><div class="min-w-0"><div class="font-bold text-slate-900">${esc(b.Book_Name)}</div><div class="text-[12px] text-slate-500">${esc(gradeTitle(b.Grade))}${b.Book_Part ? " · " + esc(b.Book_Part) : ""}</div></div>
    ${priceMasked() ? `<div class="text-left shrink-0">${PRICE_HIDDEN_HTML}</div>` : b.Book_Status !== "Pricing" ? `<div class="text-left shrink-0"><div class="text-xl font-bold text-brand-800 num">${fmt(b.Emp_Selling_Price)} <span class="text-[11px] text-slate-500">ج.م</span></div><div class="text-[11px] text-slate-400 line-through num">${fmt(b.Cover_Price)}</div></div>` : ""}</div>`,
    { title: esc(b.Subject) + " — " + esc(b.Publisher), footer: can && !q ? `<button class="btn btn-primary btn-lg w-full" data-zadd>${ic("plus")} أضف للسلة</button>` : q && Router.current !== "/e/orders" ? `<div class="text-center text-emerald-700 font-semibold">${ic("check")} في السلة (${q})</div>` : "" });
  const a = m.root.querySelector("[data-zadd]"); if (a) a.onclick = () => { m.close(); setTimeout(() => ACTIONS.cartInc(b.Book_ID), 300); };
});
/** إحصاءات التسعير في السلة: تميّز بوضوح بين المسعّر وجاري التسعير لمنع عرض مبالغ مضللة */
function cartPriceStats(lines) {
  const ls = lines || cartLines();
  let totalQty = 0, pricedQty = 0, unpricedQty = 0;
  ls.forEach(l => { const q = n(l.qty); totalQty += q; if (n(l.price) > 0) pricedQty += q; else unpricedQty += q; });
  return { totalQty, pricedQty, unpricedQty, allUnpriced: !priceMasked() && totalQty > 0 && pricedQty === 0, hasMixed: !priceMasked() && pricedQty > 0 && unpricedQty > 0 };
}
function groupPriceHTML(g) {
  if (priceMasked()) return moneyTxt(g.net);
  if (g.count && !n(g.net)) return `<span class="text-amber-700 text-[12px]">جاري التسعير</span>`;
  if (g.unpriced > 0) return `${moneyTxt(g.net)}<span class="block text-[10.5px] font-semibold text-amber-700">+ ${fmt(g.unpriced)} جاري التسعير</span>`;
  return moneyTxt(g.net);
}
function cartHTML() {
  const t = Emp.totals(), open = Emp.open(), p = APP.plan, s = APP.emp.settings, pc = Emp.planCalc(t.net);
  const ps = cartPriceStats();
  const hadRes = Emp.activeItems().length > 0;
  const ids = Object.keys(APP.cart);
  // السلة بنفس السلوك في كل طرق الحجز: ١ الكتب (مراجعة) ← ٢ طريقة السداد ← ٣ التأكيد
  let step = Emp.cartStep || "list"; if (step === "confirm") step = "pay"; if (Emp._noList && step === "list") step = "pay"; if (!ids.length || !open) step = "list";
  const isFullCartPage = Router.current === "/e/cart" && !Emp._cartSheet;
  const stepBar = open && ids.length && Router.current !== "/e/wiz" ? (() => { const st = [["list", "book-open", "الكتب"], ["pay", "wallet", "السداد والتأكيد"]], k = st.findIndex(y => y[0] === step);
    const ol = `<ol class="flex items-start rounded-2xl p-3 ring-1 ring-brand-100 shadow-soft" style="background:linear-gradient(135deg,#faf7ff,#f1e9fc)">${st.map((x, i) => { const done = i < k, cur = i === k;
      return `<li class="flex-1 flex flex-col items-center text-center relative">${i < st.length - 1 ? `<span class="absolute top-[19px] h-1 rounded-full ${done ? "bg-emerald-400" : "bg-brand-100"}" style="inset-inline-start:calc(50% + 22px);inset-inline-end:calc(-50% + 22px)"></span>` : ""}
        <span class="relative z-[1] w-10 h-10 rounded-2xl flex items-center justify-center transition ${done ? "bg-emerald-500 text-white" : cur ? "bg-brand-700 text-white ring-4 ring-gold-300 shadow-glow" : "bg-white text-slate-400 ring-1 ring-slate-200"}">${ic(done ? "check" : x[1], "!w-5 !h-5")}</span>
        <span class="mt-1.5 text-[11.5px] font-bold ${cur ? "text-brand-800" : done ? "text-emerald-700" : "text-slate-400"}"><span class="num">${i + 1}</span> ${x[2]}</span></li>`; }).join("")}</ol>`;
    if (isFullCartPage) return `<div class="sticky z-20 mb-4" style="top:calc(4rem + var(--cartHead,4.5rem))">${ol}</div>`;
    if (Emp._cartSheet) return `<div class="sticky z-20 bg-white border-b border-slate-100" style="top:0;margin:-0.25rem 0 0.75rem;padding:0.25rem 0 0.625rem">${ol}</div>`;
    return `<div class="sticky z-20 bg-white border-b border-slate-100" style="top:0;margin:-1rem -1.25rem 0.75rem;padding:0.75rem 1.25rem 0.625rem">${ol}</div>`; })() : "";
  const mini = `<div class="rounded-2xl bg-slate-50 ring-1 ring-slate-200 p-3 flex items-center gap-3"><span class="w-10 h-10 rounded-xl bg-white flex items-center justify-center text-brand-700 shrink-0">${ic("shopping-cart")}</span>
      <span class="flex-1 min-w-0 leading-tight"><b class="block text-[13.5px] text-slate-900">${booksWord(t.count)} · <span class="num">${ps.allUnpriced ? "جاري التسعير" : money(t.net)}</span></b><span class="block text-[11.5px] ${ps.hasMixed ? "text-amber-700" : "text-emerald-600"} font-semibold">${ps.hasMixed ? `المسعّر ${booksWord(ps.pricedQty)} · + ${booksWord(ps.unpricedQty)} جاري تسعيرها` : ps.allUnpriced ? "تُثبَّت الأسعار بخصم العاملين عند التوريد" : `${gTxt("وفّرت", "وفّرتي")} ${moneyTxt(t.cover - t.net)}`}</span></span>
      <button type="button" class="text-[12px] font-bold text-brand-700 px-2 py-1 rounded-lg hover:bg-brand-50" data-act="cartStep" data-id="list">${ic("pencil", "inline !w-3.5 !h-3.5")} الكتب</button></div>`;
  if (step === "pay") return stepBar + mini + payBlock() + confirmActions(!(p.method === "INSTALLMENT" && !pc.ok));
  return stepBar + `
  ${Emp._noList ? "" : (ids.length ? resGroups(cartLines()).map(g => `<section class="mt-3 first:mt-0 rounded-2xl ring-1 ring-slate-200 overflow-hidden">
      <div class="flex items-center gap-2.5 px-3 py-2 bg-brand-50/60"><span class="text-[22px] leading-none">${g.emoji}</span>
        <div class="flex-1 min-w-0"><div class="font-bold text-[14px] text-slate-900 truncate">${esc(g.title)}</div>${g.sub ? `<div class="text-[11.5px] text-brand-700 font-semibold">${esc(g.sub)}</div>` : ""}</div>
        <div class="text-left shrink-0"><div class="font-bold text-[13.5px] text-brand-800 num">${groupPriceHTML(g)}</div><div class="text-[11px] text-slate-500">${booksWord(g.count)}</div></div></div>
      <ul class="divide-y divide-slate-100 px-3">${g.lines.map(l => `<li class="flex items-center gap-3 py-2.5">
      <div class="flex-1 min-w-0"><div class="font-semibold text-[13.5px] text-slate-800 leading-snug">${esc(typeof bookLbl === "function" ? bookLbl(Emp.bookMap()[l.code], l.name) : l.name)}</div><div class="text-[12px] text-slate-500">${priceMasked() ? PRICE_HIDDEN_HTML : n(l.price) ? calcRtl(l.price, l.qty, n(l.price) * l.qty) : `<span class="text-amber-700">يتسعّر مع الشحنة</span>`}</div></div>
      ${open ? `<div class="stepper scale-90 origin-left"><button data-act="cartInc" data-id="${esc(l.key)}" ${l.qty >= (n(s.MAX_QTY_PER_BOOK) || 3) ? "disabled" : ""}>${ic("plus")}</button><span>${l.qty}</span><button data-act="cartDec" data-id="${esc(l.key)}">${ic(l.qty === 1 ? "trash-2" : "minus")}</button></div>` : `<span class="font-bold num">${l.qty}</span>`}
    </li>`).join("")}</ul></section>`).join("")
    : Art.empty("cart", "السلة فاضية", "اختار كتب أولادك من «احجز»"))}

  <div class="rounded-2xl bg-slate-50 p-3.5 mt-3 space-y-1.5 text-[13.5px]">
    ${ps.allUnpriced ? `<div class="text-[12.5px] text-amber-800 bg-amber-50 rounded-lg px-2.5 py-2 leading-relaxed">كل الكتب في السلة <b>جاري تسعيرها</b> حالياً — هيتثبّت السعر بخصم العاملين فور التوريد وهتوصلك الفاتورة.</div>` : `
    <div class="flex justify-between text-slate-500"><span>${ps.hasMixed ? `المسعّر (${booksWord(ps.pricedQty)}) قبل الخصم` : "قبل الخصم"}</span><span class="line-through num">${moneyTxt(t.cover)}</span></div>
    <div class="flex justify-between text-emerald-600 font-semibold"><span>${ps.hasMixed ? "توفيرك في المسعّر" : "توفيرك"}</span><span class="num">${moneyTxt(t.cover - t.net)}</span></div>
    ${priceMasked() ? `<div class="text-[12px] text-amber-800 bg-amber-50 rounded-lg px-2.5 py-1.5">الأسعار مخفية حالياً — هتظهر الفاتورة النهائية بعد التوزيع من الإدارة</div>` : ps.hasMixed ? `<div class="text-[12px] text-amber-800 bg-amber-50 ring-1 ring-amber-200 rounded-lg px-2.5 py-2 leading-relaxed">+ <b>${booksWord(ps.unpricedQty)}</b> جاري تسعيرها حالياً — ستُضاف للإجمالي تلقائياً بخصم العاملين عند التوريد.</div>` : ""}`}
    <div class="flex justify-between items-baseline pt-1.5 border-t border-slate-200"><span class="font-bold text-slate-900">${ps.hasMixed ? "إجمالي المسعّر حالياً" : "الإجمالي"}</span><span class="text-xl font-bold text-brand-800 num">${ps.allUnpriced ? `<span class="text-[15px] text-amber-700">جاري التسعير</span>` : money(t.net)}</span></div>
    ${ps.allUnpriced || priceMasked() ? "" : discHowHTML()}
  </div>

  ${open ? (ids.length ? `<button data-act="cartStep" data-id="pay" class="btn btn-primary btn-lg w-full mt-4">${ic("check")} ${gTxt("تمام — السداد والتأكيد", "تمام — السداد والتأكيد")} ←</button>
      <div class="grid grid-cols-2 gap-2 mt-2"><a href="#/e/books" data-act="goClose" data-id="/e/books" class="btn btn-outline btn-sm justify-center">${ic("plus")} ضيف كتب</a>${Emp.dirty ? `<button data-act="cartLater" class="btn btn-outline btn-sm justify-center">${ic("clock")} احفظها لبعدين</button>` : `<button data-act="printRes" class="btn btn-outline btn-sm justify-center">${ic("download")} طلب الحجز</button>`}</div>
      ${Emp.dirty ? `<button data-act="discardDraft" class="btn btn-ghost btn-sm w-full mt-2 !text-rose-600">${ic("undo-2")} ${hadRes ? "تراجع عن التعديلات" : "إلغاء الطلب قبل التأكيد"}</button>` : ""}`
    : hadRes ? `<button data-act="submitRes" class="btn btn-primary btn-lg w-full mt-4">${ic("ban")} إلغاء حجزي</button>` : "")
    : `<div class="mt-4 rounded-2xl bg-amber-50 text-amber-800 text-sm p-3.5 flex gap-2">${ic(phaseStatusInfo(APP.emp.activePhase).icon, "mt-0.5")}${esc(phaseStatusInfo(APP.emp.activePhase).title)}</div>`}`;
}
/** تنويه بسيط: سعر كل كتاب بعد الخصم مقرّب لأقرب جنيه صحيح */
function discHowHTML() { return `<p class="text-[11px] text-slate-400 pt-0.5">* الأسعار مقرّبة لأقرب جنيه صحيح.</p>`; }
/** خطوة السداد: كاش مرة واحدة أو تقسيط على دفعتين بلا مقدم */
function payBlock() {
  const t = Emp.totals(), open = Emp.open(), p = APP.plan, s = APP.emp.settings, pc = Emp.planCalc(t.net);
  const ps = cartPriceStats();
  const inst = p.method === "INSTALLMENT", ch = payChannel(), instOk = !!APP.emp.employee.installmentAllowed;
  const typeBtn = (id, icn, t1, t2, dis) => { const on = (id === "INSTALLMENT") === inst; return `<button data-act="planType" data-id="${id}" ${dis || !open ? "disabled" : ""} class="text-right rounded-2xl p-3.5 ring-1 transition disabled:opacity-40 ${on ? "ring-2 ring-brand-600 bg-brand-50 shadow-xs" : "ring-slate-200 bg-white hover:bg-slate-50"}">
      <div class="flex items-center gap-2"><span class="w-9 h-9 rounded-xl flex items-center justify-center ${on ? "bg-brand-700 text-white" : "bg-slate-100 text-slate-500"}">${ic(icn, "!w-[18px] !h-[18px]")}</span><b class="text-[14.5px] ${on ? "text-brand-900" : "text-slate-800"}">${t1}</b>${on ? ic("circle-check", "mr-auto text-brand-600") : ""}</div>
      <div class="text-[11.5px] text-slate-500 mt-1.5 leading-snug">${dis ? "غير متاح لحسابك" : t2}</div></button>`; };
  const chBtn = (id, icn, t1) => { const on = ch === id; return `<button data-act="planChannel" data-id="${id}" ${open ? "" : "disabled"} class="flex flex-col items-center gap-1 rounded-2xl py-2.5 ring-1 transition ${on ? "ring-2 ring-gold-400 bg-gold-50 text-brand-900" : "ring-slate-200 bg-white text-slate-600"}"><span class="w-8 h-8 rounded-lg flex items-center justify-center ${on ? "bg-gold-400 text-brand-950" : "bg-slate-100"}">${ic(icn, "!w-4 !h-4")}</span><b class="text-[12.5px]">${t1}</b></button>`; };
  const planOpt = (id, t1, t2, dis) => { const on = (pc.type === "FIRST_FIXED") === (id === "FIRST_FIXED"); return `<button type="button" data-act="planDownType" data-id="${id}" aria-pressed="${on}" ${dis || !open ? "disabled" : ""} class="text-right rounded-2xl p-3 ring-1 transition disabled:opacity-40 ${on ? "ring-2 ring-gold-400 bg-white" : "ring-slate-200 bg-white"}">
      <span class="flex items-center gap-1.5"><b class="text-[13.5px] ${on ? "text-brand-900" : "text-slate-800"}">${t1}</b>${on ? ic("circle-check", "mr-auto text-brand-600") : ""}</span><span class="block text-[11.5px] text-slate-500 mt-0.5">${dis ? "بعد ما الأسعار تظهر" : t2}</span></button>`; };
  return `
  <div class="mt-3"><div class="text-[12.5px] font-bold text-slate-700 mb-1.5"><span class="num">١</span> ${gTxt("هتدفع إزاي؟", "هتدفعي إزاي؟")}</div>
    <div class="grid grid-cols-2 gap-2">${typeBtn("ONE", "banknote", "كاش", "مرة واحدة — كامل المبلغ عند الاستلام", false)}${typeBtn("INSTALLMENT", "calendar-check", "تقسيط", "دفعتين على شهرين — من غير مقدم", !instOk)}</div></div>
  ${p.method === "INSTALLMENT" ? `<div class="mt-3"><div class="text-[12.5px] font-bold text-slate-700 mb-1.5"><span class="num">٢</span> ${pc.cnt === 1 ? "ميعاد السداد" : gTxt("تحب تقسّمها إزاي؟", "تحبي تقسّميها إزاي؟")}</div><div class="rounded-2xl ring-1 ring-brand-100 bg-brand-50/30 p-3.5 space-y-3">
    ${pc.cnt > 1 ? `<div class="grid grid-cols-2 gap-2">${planOpt("EQUAL", pc.cnt === 2 ? "قسطين متساويين" : pc.cnt + " أقساط متساوية", "نفس المبلغ كل شهر", false)}${planOpt("FIRST_FIXED", "الأول بمبلغ أحدده", pc.cnt === 2 ? "والتاني بالباقي" : "والباقي على الشهور اللي بعده", priceMasked() || ps.allUnpriced)}</div>` : ""}
    ${pc.type === "FIRST_FIXED" ? `<div><label class="label" for="planDown">قيمة القسط الأول (ج.م)</label><input id="planDown" type="number" inputmode="decimal" min="1" class="input !h-12 num font-bold" style="font-size:17px" placeholder="${fmt(Math.round(t.net / 2)).replace(/[^0-9]/g, "")}" value="${esc(p.down)}" data-input="planDown" ${open ? "" : "disabled"}></div>` : ""}
    <div class="plan-preview">${planPreview(pc)}</div>
  </div></div>` : `<div class="mt-3 rounded-2xl bg-emerald-50 ring-1 ring-emerald-100 px-3.5 py-2.5 text-[13px] text-emerald-900 flex items-center justify-between gap-2"><span>${ic("banknote", "inline -mt-0.5")} هتدفع مرة واحدة عند الاستلام</span><b class="num">${ps.allUnpriced ? "جاري التسعير" : ps.hasMixed ? `${money(t.net)} + غير المسعّر` : money(t.net)}</b></div>`}
  <div class="mt-3"><div class="text-[12.5px] font-bold text-slate-700 mb-1.5"><span class="num">${inst ? "٣" : "٢"}</span> ${inst ? "هتدفع الأقساط بـ" : "هتدفع بـ"}</div>
    <div class="grid grid-cols-3 gap-2">${chBtn("CASH", "banknote", "نقداً")}${chBtn("INSTAPAY", "send", "إنستاباي")}${chBtn("WALLET", "smartphone", "محفظة")}</div>
    ${ch !== "CASH" ? `<p class="text-[11.5px] text-slate-500 mt-1.5">${ic("info", "inline -mt-0.5 text-brand-500")} التحويل على رقم <b class="num">${esc((ch === "INSTAPAY" ? s.PAY_INSTAPAY : s.PAY_WALLET) || s.CONTACT_PHONE || "")}</b>${s.CASH_ACCOUNT_HOLDER ? " باسم " + esc(String(s.CASH_ACCOUNT_HOLDER).replace(/\s*\d{8,}.*$/, "")) : ""} — وابعت صورة التحويل من «مدفوعاتي».</p>` : ""}</div>`;
}
/** طريقة الدفع: في الكاش هي نفسها طريقة السداد، وفي التقسيط تتحفظ كتفضيل للموظف */
const PAYCH_KEY = () => "wb_paych_" + ((APP.user && APP.user.empId) || "");
function payChannel() { const m = APP.plan.method; if (m && m !== "INSTALLMENT") return m; if (APP.plan.channel) return APP.plan.channel; let c = ""; try { c = localStorage.getItem(PAYCH_KEY()) || ""; } catch (_) {} return ["CASH", "INSTAPAY", "WALLET"].includes(c) ? c : "CASH"; }
const chWord = c => ({ CASH: "الدفع نقداً", INSTAPAY: "الدفع بإنستاباي", WALLET: "الدفع بالمحفظة" })[c] || ar(c);
const payLabel = () => (APP.plan.method === "INSTALLMENT" ? "تقسيط · " : "كاش · ") + chWord(payChannel());
on("planType", v => { APP.plan.method = v === "INSTALLMENT" ? "INSTALLMENT" : payChannel(); Emp.dirty = true; refreshCartViews(); });
on("planChannel", v => { APP.plan.channel = v; try { localStorage.setItem(PAYCH_KEY(), v); } catch (_) {} if (APP.plan.method !== "INSTALLMENT") APP.plan.method = v; Emp.dirty = true; refreshCartViews(); });
/** خطوة التأكيد: ملخص كل فرد + السداد + أكّد / عدّل / احفظ مؤقتاً / احذف */
/** أزرار التأكيد تحت اختيار السداد مباشرة: زر رئيسي واحد + حفظ مؤقت + خيارات تانية */
function confirmActions(ok) {
  const hadRes = Emp.activeItems().length > 0, t = Emp.totals(), ps = cartPriceStats();
  return `<button data-act="submitRes" class="btn btn-primary btn-lg w-full mt-4" ${ok ? "" : "disabled"}>${ic("check-check")} ${hadRes ? "احفظ التعديل" : "أكّد الحجز"}${ps.allUnpriced || priceMasked() ? "" : ` — <span class="num">${fmt(t.net)}</span> ج.م`}</button>
  <div class="grid grid-cols-2 gap-2 mt-2">
    <button type="button" class="btn btn-outline btn-sm justify-center" data-act="cartLater">${ic("clock")} احفظ مؤقتاً</button>
    <details class="relative"><summary class="btn btn-ghost btn-sm w-full justify-center list-none cursor-pointer select-none">خيارات تانية ▾</summary>
      <div class="absolute z-10 inset-x-0 bottom-full mb-1 rounded-xl bg-white ring-1 ring-slate-200 shadow-lg p-1 space-y-1">
        <button type="button" data-act="printRes" class="btn btn-ghost btn-sm w-full justify-center">${ic("download")} طلب الحجز PDF</button>
        <button type="button" class="btn btn-ghost btn-sm w-full justify-center !text-rose-600" data-act="cartDelete">${ic("trash-2")} احذف الطلب</button>
      </div></details>
  </div>
  <p class="text-[11.5px] text-slate-400 mt-2 leading-relaxed">${ic("info", "inline -mt-0.5")} الحجز بيتسجل ووقتك بيتحسب لما ${gTxt("تدوس", "تدوسي")} «${hadRes ? "احفظ التعديل" : "أكّد الحجز"}».</p>`;
}
function planPreview(pc) {
  const ps = cartPriceStats(), amber = "rounded-xl bg-amber-50 ring-1 ring-amber-200 px-3 py-2.5 text-[12.5px] text-amber-900 leading-relaxed";
  const mergeNote = pc.merge ? `<div class="mb-2 rounded-xl bg-sky-50 ring-1 ring-sky-200 px-3 py-2.5 text-[12.5px] text-sky-900 leading-relaxed">${ic("info", "inline -mt-0.5")} عليك <b class="num">${fmt(pc.merge.old)}</b> ج.م باقي من مرحلة سابقة — قيمة الحجز ده هتتضاف على ${pc.cnt === 1 ? "القسط المتبقي" : "الأقساط المتبقية"} في نفس ${pc.cnt === 1 ? "ميعاده" : "مواعيدها"}. لو محتاج مدة أطول كلّم المسؤول.</div>` : "";
  if (priceMasked() || ps.allUnpriced) return mergeNote + `<div class="${amber}">${priceMasked() ? "الأسعار مخفية حالياً" : "<b>الكتب المختارة جاري تسعيرها حالياً</b>"} — ${pc.cnt === 1 ? "المبلغ هيتحدد" : "القسطين هيتحسبوا بالتساوي"} أول ما السعر يظهر، ومن غير مقدم.</div>`;
  return mergeNote + `${ps.hasMixed ? `<div class="mb-2 rounded-xl bg-amber-50 ring-1 ring-amber-200 px-3 py-2 text-[11.5px] text-amber-900 leading-relaxed">الأرقام للمسعّر حالياً فقط (<b>${booksWord(ps.pricedQty)}</b>) — و${booksWord(ps.unpricedQty)} هتتضاف بعد التسعير${pc.type === "FIRST_FIXED" ? " على القسط التاني" : ""}.</div>` : ""}<ol class="space-y-0">
    <li class="flex items-center gap-3 relative py-1.5"><span class="absolute right-[11px] top-7 bottom-[-6px] w-0.5 bg-brand-100"></span><span class="relative z-[1] w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center">${ic("package-check", "text-[12px]")}</span><span class="flex-1 text-[13px] text-slate-600">عند الاستلام</span><b class="text-[13px] text-emerald-700">مفيش مقدم</b></li>
    ${pc.rows.map((r, i) => `<li class="flex items-center gap-3 relative py-1.5">
      ${i < pc.rows.length - 1 ? `<span class="absolute right-[11px] top-7 bottom-[-6px] w-0.5 bg-brand-100"></span>` : ""}
      <span class="relative z-[1] w-6 h-6 rounded-full bg-brand-100 text-brand-700 text-[11px] font-bold flex items-center justify-center">${i + 1}</span>
      <span class="flex-1 min-w-0 text-[13px] text-slate-700 leading-snug"><b>${r.label}</b><span class="block text-[11.5px] text-slate-500">${esc(r.when)}${r.old ? ` · باقي ${fmt(r.old)} + الحجز ده ${fmt(r.amount)}` : ""}</span></span><span class="font-bold num text-slate-900 text-[14px]">${moneyTxt(r2(r.amount + r.old))}</span></li>`).join("")}</ol>
    ${pc.ok ? "" : `<div class="mt-2 rounded-xl bg-rose-50 text-rose-700 text-[12.5px] px-3 py-2 flex gap-2">${ic("circle-alert", "mt-0.5")}${esc(pc.err)}</div>`}`;
}
function refreshCartViews() {
  { const cd = document.getElementById("cartDiv"); if (cd && typeof cartDivider === "function") cd.innerHTML = cartDivider(); const nk = document.getElementById("nextKid"); if (nk && typeof nextKidCard === "function") nk.innerHTML = nextKidCard(); }
  const t = Emp.totals(), ps = cartPriceStats();
  $$(".cart-body").forEach(el => el.innerHTML = cartHTML());
  $$(".wiz-pay").forEach(el => { Emp._noList = true; try { el.innerHTML = cartHTML(); } finally { Emp._noList = false; } });
  const bar = $("#cartBar");
  if (bar) {
    bar.classList.toggle("hidden", (!t.count && !Emp.activeItems().length) || (!Emp.open() && Router.current === "/e/books"));
    bar.innerHTML = `<button data-act="openCart" class="w-full flex items-center gap-3 rounded-2xl text-white pl-2 pr-3 py-2.5 shadow-glow active:scale-[.98] transition ring-1 ring-white/10" style="background:linear-gradient(135deg,#552c83,#2e1650)">
      <span class="relative w-11 h-11 rounded-xl bg-white/15 flex items-center justify-center text-lg shrink-0">${ic("shopping-cart")}<span class="absolute -top-1.5 -left-1.5 min-w-[20px] h-5 px-1 rounded-full bg-gold-400 text-brand-950 text-[11px] font-bold flex items-center justify-center num">${t.count}</span></span>
      <span class="flex-1 min-w-0 text-right leading-tight"><span class="block font-bold num text-[15px]">${priceMasked() ? booksWord(t.count) : ps.allUnpriced ? booksWord(t.count) + " · جاري التسعير" : ps.hasMixed ? `${money(t.net)} · +${fmt(ps.unpricedQty)} جاري التسعير` : money(t.net)}</span><span class="block text-[11.5px] ${Emp.dirty ? "text-gold-300" : "text-emerald-300"}">${Emp.dirty ? "لسه ما اتأكدش" : "حجزك محفوظ ✓"}${t.cover - t.net > 0 ? ` · ${gTxt("وفّرت", "وفّرتي")} <span class="num">${fmt(t.cover - t.net)}</span>` : ""}</span></span>
      <span class="shrink-0 rounded-xl px-3 h-10 flex items-center gap-1 font-bold text-[13.5px] ${Emp.dirty ? "bg-gold-400 text-brand-950" : "bg-white/15 text-white"}">${Emp.dirty ? "إتمام الحجز" : "السلة"} ${ic("chevron-left", "!w-4 !h-4")}</span></button>`;
  }
  const hc = $("#cartCount"); if (hc) hc.textContent = t.count;
  const badge = $("#cartBadge"); if (badge) { badge.textContent = t.count; badge.classList.toggle("hidden", !t.count); }
  if (Router.current === "/e/cart") { const bar2 = $("#cartBar"); if (bar2) bar2.classList.add("hidden"); }
}
// ============================================================ ترتيب الكتالوج: الصف أولاً ثم المواد الأساسية والكتب الأشهر
const ORD_AR = ["", "الأول", "الثاني", "الثالث", "الرابع", "الخامس", "السادس"];
/** «4 ابتدائي» ← «الصف الرابع الابتدائي» */
function gradeTitle(g) {
  const s = String(g || ""), m = s.match(/^(\d)\s*(ابتدائي|إعدادي|ثانوي)$/);
  if (m) return `الصف ${ORD_AR[+m[1]] || m[1]} ${{ ابتدائي: "الابتدائي", إعدادي: "الإعدادي", ثانوي: "الثانوي" }[m[2]]}`;
  const k = s.match(/^كي جي\s*(\d)$/); if (k) return `رياض الأطفال — المستوى ${ORD_AR[+k[1]]}`;
  return s === "تأسيس" ? "مرحلة التأسيس" : s;
}
const gradeShort = g => { const m = String(g || "").match(/^(\d)\s*(.+)$/); return m ? `${ORD_AR[+m[1]]} ${m[2]}` : String(g || ""); };
// المواد الأساسية أولاً بالترتيب المعتاد في المدارس المصرية
const SUBJ_RANK = ["عربي", "نحو", "نحو وصرف", "بلاغة", "إنجليزي", "رياضيات", "ماث", "علوم", "ساينس", "علوم متكاملة", "دراسات", "تاريخ", "جغرافيا", "فيزياء", "كيمياء", "أحياء", "رياضيات بحتة", "رياضيات تطبيقية", "رياضيات أدبي", "إحصاء", "فرنساوي", "ألماني", "دين", "فقه شافعي", "توحيد", "تفسير", "حديث", "أصول دين", "فلسفة ومنطق", "علم نفس", "حاسب آلي", "أي سي تي", "تكنولوجيا", "ديسكفري", "مهارات"];
const subjRank = s => { const i = SUBJ_RANK.indexOf(s); return i < 0 ? 99 : i; };
const SCHOOL_TONE = { حكومي: "bg-sky-50 text-sky-700 ring-sky-200", لغات: "bg-emerald-50 text-emerald-700 ring-emerald-200", أزهر: "bg-amber-50 text-amber-800 ring-amber-200" };
// طابق التسميات القديمة مع القوائم الحالية في نسخة العرض فقط.
function normalizePortalCatalog(portal) {
  const catalog = portal.catalog || {};
  const key = value => catalogText(value).trim().replace(/\s+/g, " ");
  const grades = new Map(), types = new Map();
  for (const { label } of catalog.grades || []) {
    for (const alias of [gradeTitle(label), gradeShort(label)]) grades.set(key(alias), label);
  }
  for (const { label } of catalog.grades || []) grades.set(key(label), label);
  for (const type of catalog.schoolTypes || []) types.set(key(type), type);
  const grade = g => grades.get(key(g)) || g;
  const school = t => types.get(key(t)) || t;
  for (const b of portal.books || []) {
    b.Grade = grade(b.Grade);
    b.School_Types = String(b.School_Types || "").split(/[,،+]/).map(t => t.trim()).filter(Boolean).map(school).join("،");
  }
  for (const kid of portal.employee?.kids || []) {
    kid.grade = grade(kid.grade);
    kid.type = school(kid.type);
  }
}
const unknownSchool = '<span class="text-xs text-amber-700">نوع المدرسة غير محدد، راجع النسخة قبل الحجز</span>';
const schoolBadges = t => String(t || "").split(/[،,]/).map(x => x.trim()).filter(Boolean).map(x => `<span class="inline-flex items-center rounded-md px-1.5 h-5 text-[10.5px] font-bold ring-1 ${SCHOOL_TONE[x] || "bg-slate-50 text-slate-600 ring-slate-200"}">${esc(x)}</span>`).join("");
/** شهرة الناشر = عدد عناوينه في الكتالوج (الناشرون الكبار أولاً) */
function pubRank() { if (Emp._pr && Emp._pr.n === APP.emp.books.length) return Emp._pr.m; const m = {}; APP.emp.books.forEach(b => m[b.Publisher] = (m[b.Publisher] || 0) + 1); Emp._pr = { n: APP.emp.books.length, m }; return m; }
function sortBooks(list) {
  const pr = pubRank(), go = gradeOrder();
  return list.slice().sort((a, b) => ((go[a.Grade] ?? 99) - (go[b.Grade] ?? 99))
    || (subjRank(a.Subject) - subjRank(b.Subject)) || String(a.Subject).localeCompare(String(b.Subject), "ar")
    || ((a.Book_Status === "Pricing") - (b.Book_Status === "Pricing")) || (n(b.Pop) - n(a.Pop)) || ((pr[b.Publisher] || 0) - (pr[a.Publisher] || 0)) || String(a.Book_ID).localeCompare(String(b.Book_ID)));
}
/** «الأكثر حجزاً»: نسبة الزملاء الذين اختاروا الكتاب من بين كتب نفس المادة والصف */
const POP_MIN = 3;
function popInfo(b) {
  if (!n(b.Pop)) return null;
  const same = APP.emp.books.filter(x => x.Grade === b.Grade && x.Subject === b.Subject), tot = same.reduce((a, x) => a + n(x.Pop), 0);
  if (tot < POP_MIN) return null;
  return { top: n(b.Pop) === Math.max(...same.map(x => n(x.Pop))), pct: Math.round(n(b.Pop) / tot * 100), n: n(b.Pop) };
}
// نوع المدرسة + الشعبة (علمي/أدبي/بكالوريا…): كتاب بلا شعبة = مشترك لكل الشعب، وابن بلا شعبة يرى كل كتب صفه
const trackOk = (b, tr) => !tr || !String(b.Tracks || "").trim() || String(b.Tracks).split(/[،,]/).map(x => x.trim()).includes(tr);
const typeOk = (b, t, tr) => (!t || !b.School_Types || String(b.School_Types || "").split(/[،,]/).map(x => x.trim()).includes(t)) && trackOk(b, tr === undefined ? Emp.filter.track : tr);
const gradeTracks = g => (((APP.emp && APP.emp.settings) || {}).GRADE_TRACKS || {})[g] || [];
// ============================================================ أبنائي (محفوظون في حساب الموظف على الخادم)
const NON_BOOK_STAGES = ["جامعي", "خريج", "لم يلتحق"];
const isNonBookKid = k => !!(k && (NON_BOOK_STAGES.includes(String(k.stage || "").trim()) || k.graduated || /جامع|فرقة|خريج|لم يلتحق/.test(String(k.grade || ""))));
const nonBookStage = k => {
  const st = String((k && k.stage) || "").trim();
  if (NON_BOOK_STAGES.includes(st)) return st;
  if (k && k.graduated) return "خريج";
  const g = String((k && k.grade) || "");
  if (/جامع|فرقة/.test(g)) return "جامعي";
  if (/خريج/.test(g)) return "خريج";
  if (/لم يلتحق/.test(g)) return "لم يلتحق";
  return "";
};
const nonBookShort = k => { const st = nonBookStage(k); return st === "جامعي" ? "جامعي" : st === "خريج" ? "خريج" : st === "لم يلتحق" ? "قبل المدرسة" : ""; };
const nonBookDetail = k => { const st = nonBookStage(k); return st === "جامعي" ? ("طالب جامعي" + (k.uni ? " · " + k.uni : "")) : st === "خريج" ? "خريج" : st === "لم يلتحق" ? "قبل السن الدراسي" : ""; };
const suggestFromBirth = bd => {
  const m = String(bd || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const now = new Date(), sy = now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1;
  let age = sy - (+m[1]);
  if (+m[2] > 10 || (+m[2] === 10 && +m[3] > 1)) age--;
  if (age < 4) return { age, stage: "لم يلتحق", grade: "", label: "قبل السن الدراسي" };
  if (age >= 18 && age <= 22) return { age, stage: "جامعي", grade: "", label: "جامعي" };
  if (age > 22) return { age, stage: "خريج", grade: "", label: "خريج" };
  const byAge = { 4: "كي جي 1", 5: "كي جي 2", 6: "1 ابتدائي", 7: "2 ابتدائي", 8: "3 ابتدائي", 9: "4 ابتدائي", 10: "5 ابتدائي", 11: "6 ابتدائي", 12: "1 إعدادي", 13: "2 إعدادي", 14: "3 إعدادي", 15: "1 ثانوي", 16: "2 ثانوي", 17: "3 ثانوي" };
  const g = byAge[age] || "";
  const cat = (APP.emp && APP.emp.catalog && APP.emp.catalog.grades) || [];
  const hit = cat.find(x => x.label === g);
  return hit ? { age, stage: hit.stage, grade: hit.label, label: gradeShort(hit.label) } : null;
};
const allKids = () => ((APP.emp && APP.emp.employee && APP.emp.employee.kids) || []);
const myKids = () => allKids().filter(k => k.grade && !isNonBookKid(k));
const needsGradeKids = () => allKids().filter(k => !k.grade && !isNonBookKid(k));
const nonBookKids = () => allKids().filter(k => isNonBookKid(k));
const kidIdKey = k => (k && (k.coreId || ((k.name || "") + "|" + (k.rel || "") + "|" + (k.gender || "b")))) || "";
const kidEmoji = k => isNonBookKid(k) ? (nonBookStage(k) === "لم يلتحق" ? "👶" : "🎓") : k.rel ? "🧒" : k.gender === "g" ? "👧" : "👦";
const kidName = (k, i) => k.name || (k.gender === "g" ? "ابنتي" : "ابني") + (i ? " " + (i + 1) : "");
/** اسم المستفيد في الحجز «الاسم — الصلة»: للقريب بصلته، ولأبناء الموظف «— ابن/ابنة» (بدون اسم: «ابني/بنتي + الصف»)
 *  — كده ابنين في نفس المرحلة يبقى لكل واحد حجزه حتى لو نفس الكتاب. الحجوزات القديمة بمستفيد فارغ تتطابق بالصف (توافق). */
const kidBen = k => !k ? "" : k.rel ? String(k.name).trim() + " — " + k.rel
  : (String(k.name || "").trim() || (k.gender === "g" ? "بنتي" : "ابني") + " " + gradeShort(k.grade)) + " — " + (k.gender === "g" ? "ابنة" : "ابن");
/** هل سطر السلة/الحجز ده يخص الفرد ده؟ (بالمستفيد، أو للقديم الفارغ: ابن الموظف بنفس الصف) */
const kidOwns = (k, ben, grade) => ben ? ben === kidBen(k) : !k.rel && grade === k.grade;
const RELS = ["ابن أخ", "ابنة أخ", "ابن أخت", "ابنة أخت", "حفيد", "حفيدة", "أخ", "أخت", "ابن عم", "ابنة عم", "ابن خال", "ابنة خال", "أخرى"];
/** النوع من صلة القرابة تلقائياً (ابن/أخ/حفيد ← ولد، ابنة/أخت/حفيدة ← بنت)؛ «أخرى» يختارها الموظف */
const relGender = r => /^(ابنة|بنت|أخت|حفيدة)/.test(String(r || "")) ? "g" : r && r !== "أخرى" ? "b" : null;
const kidTypeTxt = t => t ? "مدارس " + t : "كل المدارس";
/** كم كتاب في السلة لصف هذا الابن */
const kidCartCount = k => Object.keys(APP.cart || {}).filter(id => { const b = (APP.emp.books || []).find(x => x.Book_ID === bk(id)); return b && kidOwns(k, bn(id), b.Grade); }).reduce((s, id) => s + APP.cart[id], 0);
const kidAvail = k => (APP.emp.books || []).filter(b => b.Grade === k.grade && typeOk(b, k.type, k.track || "")).length;
function openKid(i) { const k = myKids()[i]; if (!k) return; Emp.filter.grade = k.grade; Emp.filter.type = k.type || ""; Emp.filter.track = k.track || ""; Emp.filter.q = ""; Emp.kidIx = i;
  Emp.ben = kidBen(k); if (Emp.ben && !Emp.bens.includes(Emp.ben)) Emp.bens.push(Emp.ben); if (Router.current !== "/e/books") Router.go("/e/books"); else Shell.rerender(); scrollTo({ top: 0 }); }
on("pickKid", v => openKid(+v));
on("kidNonBook", v => {
  const k = nonBookKids().find(x => kidIdKey(x) === v);
  const nm = k ? (k.name || "الابن") : "هذا الابن";
  const st = k ? nonBookStage(k) : "جامعي";
  const msg = st === "جامعي" ? `«${nm}» في المرحلة الجامعية — حجز الكتب متاح لطلاب ما قبل الجامعة فقط (رياض الأطفال حتى الثانوي).`
    : st === "خريج" ? `«${nm}» مسجّل كخريج — حجز الكتب متاح لطلاب ما قبل الجامعة فقط.`
    : `«${nm}» قبل السن الدراسي — حجز الكتب متاح من مرحلة رياض الأطفال حتى الثانوي.`;
  toast(msg, "info");
});
/** اختيار فرد تاني من أي مكان في الصفحة (بدل الطلوع لفوق) */
function kidSwitchHTML() {
  const ks = myKids(), c = curKid();
  return `<div class="grid grid-cols-2 gap-2">${ks.map((k, i) => { const on = c && c.i === i, n2 = kidCartCount(k);
    return `<button type="button" class="text-right rounded-2xl p-3 ring-1 flex items-center gap-2.5 transition active:scale-[.98] ${on ? "bg-brand-700 text-white ring-brand-700" : k.rel ? "bg-sky-50 ring-sky-200" : "bg-white ring-slate-200"}" data-kid-go="${i}">
      <span class="w-10 h-10 rounded-xl flex items-center justify-center text-[22px] shrink-0 ${on ? "bg-white/15" : "bg-gold-50"}">${kidEmoji(k)}</span>
      <span class="min-w-0 leading-tight"><b class="block text-[13.5px] truncate">${esc(kidName(k, i))}</b><span class="block text-[11px] truncate ${on ? "text-brand-100" : "text-slate-500"}">${esc(gradeShort(k.grade))}${n2 ? ` · <b class="num">${n2}</b> كتاب ✓` : " · لسه"}</span></span></button>`; }).join("")}</div>`;
}
function kidSwitchSheet() {
  const t = Emp.totals();
  const m = UI.open(`<p class="text-[13px] text-slate-500 mb-3">${gTxt("اختار مين تكمّل له الحجز", "اختاري مين تكمّلي له الحجز")}</p>${kidSwitchHTML()}`,
    { title: "👨‍👩‍👧 تحجز لمين دلوقتي؟", footer: t.count ? `<button class="btn btn-primary btn-lg w-full" data-kid-done>${ic("check-check")} ${gTxt("خلّصت — راجع وأكّد الحجز", "خلّصت — راجعي وأكّدي الحجز")} (${booksWord(t.count)})</button>` : "" });
  m.root.querySelectorAll("[data-kid-go]").forEach(b => b.onclick = () => { m.close(); setTimeout(() => openKid(+b.dataset.kidGo), 200); });
  const d = m.root.querySelector("[data-kid-done]"); if (d) d.onclick = () => { m.close(); setTimeout(() => ACTIONS.openCart(), 200); };
}
// شريط «جارٍ الحجز لـ…» يظهر بس بعد ما بطاقة الصف تختفي من الشاشة (منع تكرار المعلومة فوق)
addEventListener("scroll", () => { const c = document.getElementById("ctxStick"); if (!c || c.dataset.fx) return; c.dataset.fx = 1; const st = $("#bkSticky"), g = $("#bookGrid"); if (st && g) g.style.setProperty("--subjTop", (64 + st.offsetHeight) + "px"); }, { passive: true });
on("famTop", () => myKids().length > 1 ? kidSwitchSheet() : scrollTo({ top: 0, behavior: "smooth" }));
/** بطاقة آخر القائمة: خلّصت كتب الفرد ده؟ كمّل لفرد تاني أو أكّد */
function nextKidCard() {
  const ks = myKids(), c = curKid(); if (!c || !Emp.open() || Emp.wzManual) return "";
  const others = ks.map((k, i) => ({ k, i })).filter(x => x.i !== c.i), t = Emp.totals(), done = kidCartCount(c.k);
  return `<section class="rounded-3xl p-4 my-5 ring-1 ring-brand-200 shadow-soft" style="background:linear-gradient(135deg,#faf7ff,#f1e9fc)">
    <div class="flex items-center gap-3"><span class="w-11 h-11 rounded-2xl bg-white flex items-center justify-center text-[24px] shadow-xs">${kidEmoji(c.k)}</span>
      <div class="flex-1 min-w-0"><b class="block text-[15px] text-brand-950">${done ? `كتب ${esc(kidName(c.k, c.i))} في السلة: ${booksWord(done)} ✓` : `${gTxt("خلّصت", "خلّصتي")} كتب ${esc(kidName(c.k, c.i))}؟`}</b><span class="block text-[12px] text-brand-800/70">${others.length ? gTxt("كمّل لفرد تاني من هنا على طول — أو أكّد من زر «إتمام الحجز» تحت", "كمّلي لفرد تاني من هنا على طول — أو أكّدي من زر «إتمام الحجز» تحت") : gTxt("لو خلّصت أكّد من زر «إتمام الحجز» تحت", "لو خلّصتي أكّدي من زر «إتمام الحجز» تحت")}</span></div></div>
    ${others.length ? `<div class="flex gap-2 overflow-x-auto mt-3 pb-1" style="scrollbar-width:none">${others.map(x => { const n2 = kidCartCount(x.k);
      return `<button type="button" class="shrink-0 flex items-center gap-2 rounded-2xl bg-white ring-1 ${x.k.rel ? "ring-sky-200" : "ring-brand-200"} px-3 py-2 active:scale-95 transition" data-act="pickKid" data-id="${x.i}"><span class="text-[20px]">${kidEmoji(x.k)}</span><span class="text-right leading-tight"><b class="block text-[13px] text-slate-900">${esc(kidName(x.k, x.i))}</b><span class="block text-[10.5px] ${n2 ? "text-emerald-600 font-bold" : "text-slate-500"}">${n2 ? n2 + " كتاب ✓" : esc(gradeShort(x.k.grade)) + " · ابدأ ←"}</span></span></button>`; }).join("")}</div>` : ""}
  </section>`;
}

/** شريط الأبناء (الرئيسية وصفحة الحجز) — يعرض كل الأبناء المسجّلين بذكاء مع استبعاد المرحلة الجامعية من الحجز */
function kidsStrip(compact) {
  const ks = myKids(), pend = needsGradeKids(), nonB = nonBookKids();
  const chip = (k, i) => { const on = Emp.filter.grade === k.grade && (Emp.filter.type || "") === (k.type || "") && Emp.ben === kidBen(k), c = kidCartCount(k);
    const full = kidName(k, i), short = compact && full.length > 12 ? full.split(/\s+/)[0] : full;
    return `<button class="min-w-0 w-full flex items-center gap-2 rounded-2xl pl-2 pr-1.5 py-1.5 ring-1 transition active:scale-95 ${on ? "bg-brand-700 text-white ring-brand-700 shadow-glow" : "bg-white text-slate-700 ring-slate-200"}" data-act="pickKid" data-id="${i}" title="${esc(full)}">
      <span class="w-9 h-9 shrink-0 rounded-xl ${on ? "bg-white/15" : "bg-gold-50"} flex items-center justify-center text-[20px]">${kidEmoji(k)}</span>
      <span class="min-w-0 text-right leading-tight"><span class="block font-bold text-[13.5px] truncate">${esc(short)}</span><span class="block text-[11px] truncate ${on ? "text-brand-100" : "text-slate-500"}">${k.rel ? esc(k.rel) + " · " : ""}${esc(gradeShort(k.grade))}${c ? ` · <b class="num">${c}</b> في السلة` : ""}</span></span></button>`; };
  const pendChip = (k, i) => {
    const full = kidName(k, i), short = compact && full.length > 12 ? full.split(/\s+/)[0] : full;
    const sug = suggestFromBirth(k.birthDate);
    const sub = sug && sug.grade ? `مقترح: ${sug.label} · حدّد` : "حدّد الصف للحجز";
    return `<button class="min-w-0 w-full flex items-center gap-2 rounded-2xl pl-2 pr-1.5 py-1.5 ring-1 ring-amber-300 bg-amber-50/70 text-amber-950 transition active:scale-95" data-act="kdFixOne" data-id="${esc(kidIdKey(k))}" title="${esc(full)}">
      <span class="w-9 h-9 shrink-0 rounded-xl bg-amber-100 flex items-center justify-center text-[20px]">${kidEmoji(k)}</span>
      <span class="min-w-0 text-right leading-tight"><span class="block font-bold text-[13.5px] truncate">${esc(short)}</span><span class="block text-[10.5px] font-semibold text-amber-800 truncate">${esc(sub)}</span></span></button>`; };
  const nonBChip = (k, i) => {
    const full = kidName(k, i), short = compact && full.length > 12 ? full.split(/\s+/)[0] : full;
    return `<button type="button" class="min-w-0 w-full flex items-center gap-2 rounded-2xl pl-2 pr-1.5 py-1.5 ring-1 ring-slate-200 bg-slate-50 text-slate-500 opacity-85 transition" data-act="kidNonBook" data-id="${esc(kidIdKey(k))}" title="${esc(full + " — " + nonBookDetail(k))}">
      <span class="w-9 h-9 shrink-0 rounded-xl bg-slate-200/70 flex items-center justify-center text-[18px]">${kidEmoji(k)}</span>
      <span class="min-w-0 text-right leading-tight"><span class="block font-bold text-[13px] text-slate-600 truncate">${esc(short)}</span><span class="block text-[10.5px] text-slate-500 truncate">${esc(nonBookShort(k))} · خارج الحجز</span></span></button>`; };
  const kids = ks.map((k, i) => [k, i]).filter(x => !x[0].rel), rels = ks.map((k, i) => [k, i]).filter(x => x[0].rel);
  const anyKids = ks.length || pend.length || nonB.length;
  return `<div class="space-y-2 ${compact ? "" : "mt-1"}">
    ${kids.length ? `<div class="grid grid-cols-2 gap-2">${kids.map(x => chip(x[0], x[1])).join("")}</div>` : ""}
    ${rels.length ? `<div class="grid grid-cols-2 gap-2">${rels.map(x => chip(x[0], x[1])).join("")}</div>` : ""}
    ${pend.length ? `<div class="grid grid-cols-2 gap-2">${pend.map((k, i) => pendChip(k, i)).join("")}</div>` : ""}
    ${nonB.length ? `<div class="grid grid-cols-2 gap-2">${nonB.map((k, i) => nonBChip(k, i)).join("")}</div>` : ""}
    <div class="grid grid-cols-2 gap-2"><button class="justify-center flex items-center gap-1.5 rounded-2xl px-3 py-2 border-2 border-dashed border-brand-300 text-brand-700 bg-brand-50/50 text-[13px] font-bold" data-act="kidsEdit">${ic(anyKids ? "pencil" : "plus")} ${anyKids ? "إضافة وتعديل" : "أضف أبنائي"}</button>${relOn() ? `<button class="justify-center flex items-center gap-1.5 rounded-2xl px-3 py-2 border-2 border-dashed border-sky-300 text-sky-700 bg-sky-50/50 text-[13px] font-bold" data-act="addRel">${ic("users")} إضافة قريب</button>` : ""}</div></div>`;
}

// ---------------- محرّر الأبناء: خطوات قصيرة لكل ابن ----------------
const empGender = () => (APP.emp && APP.emp.employee && APP.emp.employee.gender) || (APP.user && APP.user.gender) || "M";
const gTxt = (m, f) => empGender() === "F" ? f : m;
const KD = { list: [], nonBook: [], i: 0, m: null };
const kdBlank = rel => ({ name: "", gender: "b", grade: "", type: "", rel: rel ? "ابن أخ" : "", _nameOk: false, _trackOk: false, _typeOk: false });
function kdSerialize(k) {
  const isNB = isNonBookKid(k);
  const o = {
    coreId: k.rel ? "" : (k.coreId || ""),
    name: (k.name || "").trim(),
    gender: k.gender === "g" ? "g" : "b",
    grade: isNB ? "" : (k.grade || ""),
    type: isNB ? "" : (k.type || ""),
    track: (!isNB && k.grade && gradeTracks(k.grade).includes(k.track)) ? k.track : "",
    rel: k.rel || ""
  };
  if (isNB) o.stage = nonBookStage(k);
  else if (k.stage && !NON_BOOK_STAGES.includes(k.stage)) o.stage = k.stage;
  if (k.uni) o.uni = k.uni;
  if (k.birthDate) o.birthDate = k.birthDate;
  if (k.graduated && !o.grade) o.graduated = true;
  return o;
}
function kdHTML() {
  const cat = APP.emp.catalog || {}, stages = uniq((cat.grades || []).map(g => g.stage)), k = KD.list[KD.i] || kdBlank();
  const st = k._stage || ((cat.grades || []).find(g => g.label === k.grade) || {}).stage || "";
  const tracks = k.grade ? gradeTracks(k.grade) : [];
  const nameDone = !!k._nameOk; // خطوة «مين؟» أولاً لكل فرد (الاسم اختياري للأبناء وإجباري للقريب)
  const trackDone = !tracks.length || !!k._trackOk; // «تغيير» يعيد الخطوة فعلاً حتى لو فيه قيمة قديمة
  const typeDone = !!(k.grade && trackDone && k._typeOk);
  const done = KD.list.filter(x => x.grade).length;
  const sug = !k.rel && !k.grade ? suggestFromBirth(k.birthDate) : null;
  const types = [["حكومي", "building-2", "عربي"], ["لغات", "graduation-cap", "تجريبي / لغات"], ["أزهر", "book-marked", "معاهد أزهرية"], ["", "layout-grid", "اعرض الكل"]];
  const who = k.rel ? esc(relYou(k.rel)) + (k.name ? " " + esc(k.name) : "") : (k.gender === "g" ? "👧 بنتك" : "👦 ابنك") + (k.name ? " " + esc(k.name) : "");
  const whoBody = `<div class="seg ${relOn() ? "grid-cols-3" : "grid-cols-2"} !bg-white ring-1 ring-slate-200">${[["b", "👦 ابني"], ["g", "👧 بنتي"]].concat(relOn() ? [["rel", "🧒 قريب"]] : []).map(o => `<button data-act="kdKind" data-id="${o[0]}" aria-pressed="${o[0] === "rel" ? !!k.rel : !k.rel && k.gender === o[0]}">${o[1]}</button>`).join("")}</div>
    ${k.rel ? `<div><div class="label">صلة القرابة</div><div class="flex flex-wrap gap-1.5">${RELS.map(r => `<button class="chip !h-8 !text-xs" data-act="kdRel" data-id="${esc(r)}" aria-pressed="${k.rel === r}">${esc(r)}</button>`).join("")}</div>
      <p class="text-[11.5px] text-slate-500 mt-1.5">${ic("info", "inline -mt-0.5")} كتب القريب تُحسب على حسابك وتظهر باسمه في الطلب.</p></div>` : ""}
    <div class="grid grid-cols-[1fr_auto] gap-2 items-end">
      <div><label class="label" for="kdName">الاسم ${k.rel ? `<span class="text-rose-500">*</span>` : `<span class="text-slate-400 font-normal">(اختياري)</span>`}</label><input id="kdName" class="input" maxlength="30" placeholder="${k.gender === "g" ? "مثلاً: مريم" : "مثلاً: محمد"}" value="${esc(k.name)}" data-input="kdName" autocomplete="off"></div>
      ${k.rel && !relGender(k.rel) ? `<div class="seg grid-cols-2 !bg-white ring-1 ring-slate-200">${[["b", "👦 ولد"], ["g", "👧 بنت"]].map(g => `<button data-act="kdGender" data-id="${g[0]}" aria-pressed="${k.gender === g[0]}" class="!px-3">${g[1]}</button>`).join("")}</div>` : ""}
    </div>
    <button type="button" data-act="kdConfirmName" class="btn btn-primary w-full justify-center">التالي ←</button>`;
  const stageBody = `${sug && sug.grade ? `<button type="button" data-act="kdApplySug" class="w-full rounded-2xl px-3.5 py-2.5 text-right bg-emerald-50 ring-1 ring-emerald-300 text-emerald-900 flex items-center gap-2.5 active:scale-[.99] transition"><span class="text-[18px]">✨</span><span class="flex-1 min-w-0 leading-tight"><b class="block text-[13px]">مقترح حسب العمر (~${sug.age} سنة): ${esc(sug.label)}</b><span class="block text-[11px] text-emerald-700">اضغط للاختيار السريع وتوفير الوقت</span></span>${ic("chevron-left", "text-emerald-600")}</button>` : ""}
    ${sug && !sug.grade && sug.stage ? `<button type="button" data-act="kdMarkStage" data-id="${esc(sug.stage)}" class="w-full rounded-2xl px-3.5 py-2.5 text-right bg-slate-100 ring-1 ring-slate-300 text-slate-800 flex items-center gap-2.5 active:scale-[.99] transition"><span class="text-[18px]">🎓</span><span class="flex-1 min-w-0 leading-tight"><b class="block text-[13px]">حسب العمر (~${sug.age} سنة): ${esc(sug.label)}</b><span class="block text-[11px] text-slate-600">اضغط لتصنيفه خارج حجز الكتب المدرسية</span></span>${ic("chevron-left", "text-slate-500")}</button>` : ""}
    <div class="grid grid-cols-2 gap-2">${stages.map(s => `<button class="rounded-2xl px-3 py-3 text-[13.5px] font-bold ring-1 transition bg-white text-slate-700 ring-slate-200 active:scale-95" data-act="kdStage" data-id="${esc(s)}">${esc(s.replace("المرحلة ", ""))}</button>`).join("")}</div>
    ${!k.rel ? `<div class="pt-2 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-1.5"><span class="text-[11px] text-slate-500">خارج المراحل المدرسية؟</span><div class="flex flex-wrap gap-1.5">${[["جامعي", "🎓 جامعي"], ["خريج", "خريج"], ["لم يلتحق", "قبل المدرسة"]].map(x => `<button type="button" data-act="kdMarkStage" data-id="${x[0]}" class="px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 hover:bg-slate-200 transition">${x[1]}</button>`).join("")}</div></div>` : ""}`;
  const steps = [{ id: "who", t: "الفرد", q: gTxt("مين اللي هتحجز له؟", "مين اللي هتحجزي له؟"), done: nameDone, v: who, body: whoBody },
    { id: "stage", t: "المرحلة", q: "في أي مرحلة دراسية؟", done: nameDone && !!st, v: esc(st), body: stageBody },
    { id: "grade", t: "الصف", q: "في سنة كام؟", done: !!k.grade, v: esc(gradeTitle(k.grade || "")), body: `<div class="grid grid-cols-3 gap-2">${(cat.grades || []).filter(g => g.stage === st).map(g => `<button class="h-12 rounded-xl text-[14px] font-bold ring-1 transition bg-white text-slate-700 ring-slate-200 active:scale-95" data-act="kdGrade" data-id="${esc(g.label)}">${esc(gradeShort(g.label))}</button>`).join("")}</div>` }]
    .concat(tracks.length ? [{ id: "track", t: "الشعبة", q: "الشعبة إيه؟", done: !!k.grade && trackDone, v: esc(k.track || "لسه مش محددة"), body: `<p class="text-[11.5px] text-slate-500 -mt-1">نعرض كتب الشعبة + الكتب المشتركة</p><div class="grid grid-cols-2 gap-2">${tracks.concat([""]).map(t => `<button class="rounded-2xl px-3 py-2.5 text-[13px] font-bold ring-1 transition text-right bg-white text-slate-700 ring-slate-200 active:scale-95" data-act="kdTrack" data-id="${esc(t)}">${t ? esc(t) : "لسه مش عارف"}</button>`).join("")}</div>` }] : [])
    .concat([{ id: "type", t: "نوع المدرسة", q: "نوع المدرسة؟", done: typeDone, v: esc(k.type || "كل المدارس"), body: `<div class="grid grid-cols-2 gap-2">${types.map(t => `<button class="rounded-2xl p-2.5 text-right ring-1 transition flex items-center gap-2 active:scale-95 ${(k.type || "") === t[0] && t[0] ? "bg-brand-50 ring-2 ring-brand-600" : "bg-white ring-slate-200"}" data-act="kdType" data-id="${esc(t[0])}">
        <span class="w-8 h-8 rounded-lg flex items-center justify-center ${t[0] ? (SCHOOL_TONE[t[0]] || "") : "bg-slate-100 text-slate-500"}">${ic(t[1])}</span><span class="leading-tight"><span class="block font-bold text-[13.5px] text-slate-800">${esc(t[0] || "لا أعرف")}</span><span class="block text-[11px] text-slate-500">${esc(t[2])}</span></span></button>`).join("")}</div>` }]);
  const curIx = steps.findIndex(x => !x.done), cur = steps[curIx];
  return `
  <div class="flex items-center gap-2 overflow-x-auto pb-2 -mx-1 px-1">${KD.list.map((x, i) => `<button class="shrink-0 flex flex-col items-center gap-1 w-16" data-act="kdPick" data-id="${i}">
      <span class="w-14 h-14 rounded-2xl flex items-center justify-center text-[28px] transition ${i === KD.i ? "bg-brand-700 ring-4 ring-brand-100" : x.grade ? "bg-gold-100" : "bg-amber-100"}">${kidEmoji(x)}</span>
      <span class="text-[11px] font-semibold truncate w-full text-center ${i === KD.i ? "text-brand-800" : "text-slate-500"}">${esc(x.name || (x.rel ? "قريب" : "ابن " + (i + 1)))}</span></button>`).join("")}
    ${KD.list.length + (KD.nonBook || []).length < 15 ? `<button class="shrink-0 flex flex-col items-center gap-1 w-16" data-act="kdAdd"><span class="w-14 h-14 rounded-2xl border-2 border-dashed border-brand-300 text-brand-600 flex items-center justify-center text-2xl">${ic("plus")}</span><span class="text-[11px] font-semibold text-brand-700">إضافة</span></button>` : ""}</div>

  <div class="rounded-3xl bg-white ring-1 ring-slate-200 shadow-xs p-4 mt-2 space-y-3" id="kdCard">
    <div class="flex items-center justify-between gap-2"><b class="text-[14.5px] text-slate-900">${k._saved ? (k.grade ? "تعديل " : "تحديد صف ") + esc(k.name || (k.rel ? "القريب" : k.gender === "g" ? "البنت" : "الابن")) : k.rel ? "قريب جديد" : k.gender === "g" ? "بنت جديدة" : "ابن جديد"}</b>
      ${!typeDone ? `<span class="text-[11.5px] font-semibold text-slate-500">خطوة <b class="num text-brand-700">${curIx + 1}</b> من <span class="num">${steps.length}</span></span>` : `<span class="text-[11.5px] font-bold text-emerald-700">${ic("circle-check", "inline -mt-0.5")} اكتملت البيانات</span>`}</div>
    <div class="flex gap-1">${steps.map((x, i) => `<span class="h-1.5 flex-1 rounded-full ${x.done ? "bg-emerald-500" : i === curIx ? "bg-brand-600" : "bg-slate-200"}"></span>`).join("")}</div>
    ${steps.filter(x => x.done).map(x => `<div class="flex items-center gap-2.5 rounded-2xl bg-slate-50 px-3 py-2"><span class="w-6 h-6 shrink-0 rounded-full bg-emerald-500 text-white flex items-center justify-center">${ic("check", "!w-3.5 !h-3.5")}</span>
      <span class="min-w-0 flex-1 leading-tight"><span class="block text-[10.5px] text-slate-500">${x.t}</span><span class="block text-[13px] font-bold text-slate-800 truncate">${x.v}</span></span>
      <button type="button" class="text-[12px] font-semibold text-brand-700 px-2 py-1 rounded-lg hover:bg-brand-50" data-act="kdGoStep" data-id="${x.id}">تغيير</button></div>`).join("")}
    ${cur ? `<div class="animate-pop-in rounded-2xl ring-2 ring-brand-100 bg-brand-50/30 p-3.5 space-y-3"><div class="text-[14px] font-bold text-slate-900">${cur.q}</div>${cur.body}</div>` : ""}
  </div>
    ${typeDone ? (() => { const who = (k.rel ? esc(relYou(k.rel)) + " " : k.gender === "g" ? "بنتك " : "ابنك ") + `<b>${esc(k.name || "")}</b>`, nOk = KD.list.filter(x => x.grade).length;
      const bub = (t, d) => `<div class="flex items-start gap-2 animate-pop-in" style="animation-delay:${d}ms"><span class="w-8 h-8 rounded-full bg-brand-700 text-white flex items-center justify-center shrink-0">${ic("sparkles", "!w-4 !h-4")}</span><div class="rounded-2xl rounded-tr-sm bg-brand-50 ring-1 ring-brand-100 px-3.5 py-2.5 text-[13.5px] text-brand-950 leading-relaxed">${t}</div></div>`;
      return `<div id="kdAsk" class="mt-3 space-y-2.5">
      ${bub(`تمام ✅ ${who} في <b>${esc(gradeTitle(k.grade))}</b>${k.track ? " (" + esc(k.track) + ")" : ""}${k.type ? " · " + esc(k.type) : ""} — ${kidAvail(k) ? `جاهز له <b class="num">${kidAvail(k)}</b> كتاب بخصم العاملين` : "نعرض له كتب صفه أول ما تتسعّر"}.`, 0)}
      ${bub(`<b>${gTxt("نحفظ على كده ولا تضيف", "نحفظ على كده ولا تضيفي")} ${k.rel ? "قريب تاني" : "ابن تاني"}؟</b>${nOk > 1 ? `<span class="block text-[12px] text-brand-700 mt-0.5">معاك دلوقتي ${nOk} ${nOk > 2 ? "أفراد" : "فردين"} جاهزين</span>` : ""}`, 150)}
      <div class="grid grid-cols-2 gap-2 pr-10 animate-pop-in" style="animation-delay:300ms">
        <button type="button" data-act="kdSave" class="btn btn-primary justify-center">${ic("check-check")} احفظ على كده</button>
        <button type="button" data-act="kdAdd" class="btn btn-outline justify-center !bg-white">${ic("plus")} ${k.rel ? "قريب تاني" : gTxt("ابن تاني", "ابن تاني")}</button>
      </div>
      <button type="button" data-act="kdEditAgain" class="w-full text-center text-[12px] font-semibold text-slate-500 hover:text-brand-700">✏️ لأ، عايز أعدّل البيانات</button></div>`; })() : ""}
  ${(KD.nonBook && KD.nonBook.length) ? `<div class="rounded-2xl bg-slate-50 ring-1 ring-slate-200 px-3 py-2.5 mt-3 text-[11.5px] text-slate-600"><b class="block text-slate-700 mb-1">🎓 أبناء خارج نطاق حجز الكتب (${KD.nonBook.length})</b><div class="flex flex-wrap gap-1.5">${KD.nonBook.map(x => `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white ring-1 ring-slate-200 text-[11px]">${kidEmoji(x)} ${esc(x.name || "ابن")} · ${esc(nonBookShort(x))}</span>`).join("")}</div></div>` : ""}
  ${(KD.list.length > 1 || k.grade) ? `<button class="btn btn-ghost btn-sm text-rose-600 mt-2" data-act="kdDel">${ic(k._saved ? "trash-2" : "x")} ${k._saved ? "حذف" : "إلغاء إضافة"} ${esc(k.name || (k.rel ? "هذا القريب" : k.gender === "g" ? "هذه البنت" : "هذا الابن"))}</button>` : ""}
  <div class="text-center text-[12px] text-slate-400 mt-2">${done} من ${KD.list.length} جاهز للحجز · بياناتك تُحفظ في حسابك وتنتقل معك لأي جهاز</div>`;
}
const kdRender = () => { if (KD.m && KD.m.body) { KD.m.body.innerHTML = kdHTML(); const b = [...KD.m.root.querySelectorAll("[data-act=kdSave]")].find(x => !KD.m.body.contains(x)); if (b) { const n2 = KD.list.filter(x => x.grade).length; b.disabled = !n2;
    // رسالة «نحفظ على كده؟» فيها زر الحفظ بالفعل ⇒ نخفي «حفظ الكل» عشان ما يبقاش فيه زرين حفظ في نفس الشاشة
    const ask = !!KD.m.body.querySelector("#kdAsk"), box = b.parentElement && b.parentElement.children.length === 1 && !b.parentElement.querySelector("[data-act]:not([data-act=kdSave])") ? b.parentElement : b; box.style.display = ask ? "none" : ""; } } };
function kidsEditor(addRel, opt) { opt = opt || {};
  const all = allKids();
  KD.nonBook = all.filter(k => isNonBookKid(k)).map(k => Object.assign({}, k));
  const ks = all.filter(k => !isNonBookKid(k)).map(k => ({
    coreId: k.coreId || "", name: k.name || "", gender: k.gender || "b", grade: k.grade || "",
    stage: k.stage || "", uni: k.uni || "", birthDate: k.birthDate || "",
    type: k.type || "", track: k.track || "", rel: k.rel || "",
    _nameOk: true, _trackOk: !!k.grade, _typeOk: !!k.grade, _saved: true, _origGrade: k.grade || "", _origBen: kidBen(k)
  }));
  KD.list = ks.length ? ks : [kdBlank(addRel)];
  if (addRel && ks.length) KD.list.push(kdBlank(true));
  if (opt.addNew && ks.length) KD.list.push(kdBlank());
  KD.i = addRel || opt.addNew ? KD.list.length - 1 : Math.max(0, KD.list.findIndex(k => !k.grade));
  if (opt.kid) {
    const t = opt.kid;
    const j = KD.list.findIndex(x => (t.coreId && x.coreId === t.coreId) || (x.name === (t.name || "") && x.rel === (t.rel || "") && x.grade === (t.grade || "")));
    if (j >= 0) KD.i = j;
  }
  KD.m = UI.open(kdHTML(), { title: addRel ? "🧒 إضافة قريب" : opt.kid ? (opt.kid.grade ? "✏️ تعديل بيانات " : "📝 تحديد صف ") + (opt.kid.name || (opt.kid.gender === "g" ? "البنت" : "الابن")) : opt.addNew ? "➕ إضافة فرد جديد" : "👨‍👩‍👧 أبنائي وأقاربي", sub: "خطوة بخطوة — ونجهّز لكل واحد كتب صفه تلقائياً",
    footer: `<button class="btn btn-primary btn-lg w-full" data-act="kdSave">${ic("check-check")} حفظ الكل</button>` });
  kdRender();
}
on("kidsEdit", () => { KD._addRel = false; kidsEditor(false); });
/** تعديل فرد مسجّل بعينه (الاسم/المرحلة/الصف/الشعبة/المدرسة) — يفتح المحرر عليه مباشرة */
on("kdEditOne", i => { const k = myKids()[+i]; if (!k) return; KD._addRel = false; kidsEditor(false, { kid: k }); });
/** فتح محرر الأبناء مباشرة على ابن مسجّل ناقص صفه الدراسي لتحديده بضغطة */
on("kdFixOne", v => { const k = needsGradeKids().find(x => kidIdKey(x) === v); if (!k) return kidsEditor(false); KD._addRel = false; kidsEditor(false, { kid: k }); });
on("kidsAddNew", () => { KD._addRel = false; kidsEditor(false, { addNew: true }); });
on("addRel", () => { KD._addRel = true; kidsEditor(true); });
on("kdApplySug", () => {
  const k = KD.list[KD.i]; if (!k) return;
  const sug = suggestFromBirth(k.birthDate); if (!sug || !sug.grade) return;
  k._nameOk = true; k._stage = sug.stage; k.grade = sug.grade;
  if (!gradeTracks(k.grade).includes(k.track)) k.track = "";
  k._trackOk = false; k._typeOk = false;
  kdRender();
});
on("kdMarkStage", async v => {
  const k = KD.list[KD.i]; if (!k || !NON_BOOK_STAGES.includes(v)) return;
  const nm = k.name || (k.gender === "g" ? "بنتك" : "ابنك");
  const movedKid = Object.assign({}, k, { stage: v, grade: "", type: "", track: "" });
  KD.list.splice(KD.i, 1);
  KD.nonBook = (KD.nonBook || []).concat([movedKid]);
  const payload = KD.list.filter(x => x.grade || (x.coreId && !x.rel)).map(kdSerialize).concat(KD.nonBook.map(kdSerialize));
  const r = await call("SAVE_MY_KIDS", { kids: payload }, { block: true });
  if (!r.success) { KD.nonBook.pop(); KD.list.splice(KD.i, 0, k); return toast(r.message, "danger"); }
  APP.emp.employee.kids = (r.kids || payload).map(x => Object.assign({ promoted: 0 }, x));
  if (!KD.list.length) { if (KD.m) { KD.m.close(); KD.m = null; } }
  else { KD.i = Math.max(0, Math.min(KD.i, KD.list.length - 1)); kdRender(); }
  Shell.rerender();
  toast(`تم تصنيف «${nm}» (${v}) — خارج نطاق حجز الكتب المدرسية ✓`, "success");
});
on("kdKind", v => { const k = KD.list[KD.i]; if (v === "rel") { k.rel = k.rel || (k.gender === "g" ? "ابنة أخ" : "ابن أخ"); k.gender = relGender(k.rel) || k.gender; } else { k.rel = ""; k.gender = v; } kdRender(); });
on("kdRel", v => { const k = KD.list[KD.i]; k.rel = v; const g = relGender(v); if (g) k.gender = g; kdRender(); });
on("kdName", v => { (KD.list[KD.i] || {}).name = v; });
on("kdConfirmName", () => { const k = KD.list[KD.i]; if (!k) return; if (k.rel && !(k.name || "").trim()) return toast(gTxt("اكتب اسم القريب الأول", "اكتبي اسم القريب الأول"), "warning"); k._nameOk = true; kdRender(); });
on("kdGender", v => { KD.list[KD.i].gender = v; kdRender(); });
on("kdStage", v => { const k = KD.list[KD.i]; k._nameOk = true; k._stage = v; if (k.grade && !(APP.emp.catalog.grades || []).some(g => g.label === k.grade && g.stage === v)) { k.grade = ""; k.track = ""; k._trackOk = false; k._typeOk = false; } kdRender(); });
on("kdGrade", v => { const k = KD.list[KD.i]; k._nameOk = true; k.grade = v; if (!gradeTracks(v).includes(k.track)) k.track = ""; k._trackOk = false; k._typeOk = false; kdRender(); });
on("kdTrack", v => { const k = KD.list[KD.i]; k.track = v; k._trackOk = true; kdRender(); kdAskShow(); if (navigator.vibrate) navigator.vibrate(8); });
const kdAskShow = () => setTimeout(() => { const a = KD.m && KD.m.root.querySelector("#kdAsk"); if (a && a.scrollIntoView) a.scrollIntoView({ behavior: "smooth", block: "center" }); }, 120);
on("kdType", v => { const k = KD.list[KD.i]; k.type = v; k._typeOk = true; kdRender(); kdAskShow(); if (navigator.vibrate) navigator.vibrate(8); });
on("kdEditAgain", () => { const k = KD.list[KD.i]; if (!k) return; k._nameOk = false; k._trackOk = false; k._typeOk = false; kdRender(); });
on("kdPick", v => { KD.i = +v; kdRender(); kdTop(); });
const kdTop = () => { const c = KD.m && KD.m.root && KD.m.root.querySelector("#kdCard"); if (c && c.scrollIntoView) c.scrollIntoView({ block: "start", behavior: "smooth" }); };
on("kdGoStep", v => { const k = KD.list[KD.i]; if (!k) return;
  if (v === "who") k._nameOk = false;
  if (v === "stage") { k._stage = ""; k.grade = ""; k.track = ""; k._trackOk = false; k._typeOk = false; }
  if (v === "grade") { k._stage = k._stage || ((APP.emp.catalog.grades || []).find(g => g.label === k.grade) || {}).stage || ""; k.grade = ""; k.track = ""; k._trackOk = false; k._typeOk = false; }
  if (v === "track") { k.track = ""; k._trackOk = false; k._typeOk = false; }
  if (v === "type") k._typeOk = false;
  kdRender(); });
// إضافة فرد جديد: دايماً بطاقة جديدة فاضية (لو فيه فرد جديد لسه ناقص نفتحه هو بدل ما نكرر)
on("kdAdd", () => { const open = KD.list.findIndex(x => !x.grade && !x._saved);
  if (open >= 0) KD.i = open; else { KD.list.push(kdBlank()); KD.i = KD.list.length - 1; }
  kdRender(); kdTop(); const inp = KD.m && KD.m.root.querySelector("#kdName"); if (inp) setTimeout(() => inp.focus(), 250); });
/** حذف فرد من العيلة: يُحفظ فوراً على الخادم، ويوضح أثره على حجز المرحلة الحالية، ولا يمس السجل التاريخي للمراحل السابقة */
on("kdDel", async () => {
  const k = KD.list[KD.i]; if (!k) return;
  if (!k._saved) { KD.list.splice(KD.i, 1); if (!KD.list.length) KD.list.push(kdBlank()); KD.i = Math.max(0, Math.min(KD.i, KD.list.length - 1)); return kdRender(); } // فرد جديد لم يُحفظ: إلغاء بلا أثر
  const nm = k.name || (k.rel ? "القريب" : k.gender === "g" ? "بنتك" : "ابنك"), r = APP.emp, bm = Emp.bookMap(), ben = kidBen(k);
  const same = x => (k.coreId && x.coreId === k.coreId) || ((x.name || "") === (k.name || "") && (x.rel || "") === (k.rel || "") && (x.grade || "") === (k.grade || "") && (x.gender || "b") === (k.gender || "b"));
  const saved = (r.employee.kids || []).some(same);
  const sharedGrade = false;
  const mine = (bid, b2) => kidOwns(k, b2, (bm[bid] || {}).Grade);
  const its = (r.myReservationItems || []).filter(i => mine(i.Book_ID, i.Beneficiary) && !String(i.Allocation_Status).startsWith("Cancelled") && i.Allocation_Status !== "Carried_Forward" && n(i.Requested_Qty) > 0);
  const cur = its.filter(i => i.Phase_ID === APP.phaseId), old = its.filter(i => i.Phase_ID !== APP.phaseId);
  const keys = k.grade && !sharedGrade ? Object.keys(APP.cart || {}).filter(key => mine(bk(key), bn(key))) : [];
  const cnt = keys.reduce((s2, key) => s2 + n(APP.cart[key]), 0), val = keys.reduce((s2, key) => s2 + n(APP.cart[key]) * n((bm[bk(key)] || {}).Emp_Selling_Price), 0);
  const open = Emp.open(), delivered = cur.some(i => n(i.Delivered_Qty) > 0), invoiced = (r.myInvoices || []).some(i => i.Phase_ID === APP.phaseId);
  const msg = [];
  if (open && cnt) msg.push(`• حجز ${nm} في المرحلة دي (${booksWord(cnt)} · ${moneyTxt(val)}) هيتلغي، وحجزك هيتحدث تلقائياً — باقي أفراد العيلة زي ما هم.`);
  else if (!open && cur.length && !sharedGrade) msg.push(delivered ? `• ${nm} استلم كتب في المرحلة دي — مش هيتلغي حاجة منها. لو عايز ترجّع كتاب استخدم «مرتجعاتي».`
    : `• الحجز في المرحلة دي اتقفل${invoiced ? " واتوزّع واتعملت الفاتورة" : " وطلب التوريد بيتجهز للمكتبة"} — كتب ${nm} هتفضل محجوزة وفاتورتك زي ما هي. لإلغائها كلّم المسؤول من «طلب إلغاء».`);
  if (sharedGrade && (cnt || cur.length)) msg.push(`• كتب ${gradeTitle(k.grade)} هتفضل لأن عندك فرد تاني في نفس الصف.`);
  if (old.length) msg.push(`• سجله في المراحل اللي فاتت (${booksWord(old.reduce((s2, i) => s2 + n(i.Requested_Qty), 0))}) محفوظ زي ما هو ومش هيتمسح.`);
  if (!msg.length) msg.push(`• هيتشال ${nm} من قائمة العيلة، وتقدر تضيفه تاني في أي وقت.`);
  if (!(await UI.confirm({ title: "حذف " + nm + "؟", message: msg.join("\n"), ok: open && cnt ? "احذف وألغِ حجزه" : "احذف", tone: "danger", icon: "trash-2" }))) return;
  KD.list.splice(KD.i, 1); KD.i = Math.max(0, KD.i - 1);
  if (saved) {
    const kids = (r.employee.kids || []).filter(x => !same(x)).map(kdSerialize);
    const res = await call("SAVE_MY_KIDS", { kids }, { block: true });
    if (!res.success) { toast(res.message, "danger"); KD.list.splice(KD.i, 0, k); return kdRender(); }
    r.employee.kids = (res.kids || kids).map(x => Object.assign({ promoted: 0 }, x));
  }
  if (!KD.list.length) KD.list.push(kdBlank());
  if (open && keys.length) {
    keys.forEach(key => delete APP.cart[key]); Emp.dirty = true;
    if (KD.m) { KD.m.close(); KD.m = null; }
    if (Emp.activeItems().length) { toast(`اتحذف ${nm} — بنحدّث حجزك…`, "info"); return ACTIONS.submitRes(); }
    refreshCartViews(); Shell.rerender(); return toast(`اتحذف ${nm} واتشالت كتبه من السلة`, "success");
  }
  kdRender(); Shell.rerender(); toast(`اتحذف ${nm} من العيلة`, "success");
});
on("kdSave", async () => {
  const kids = KD.list.filter(k => k.grade).map(kdSerialize);
  if (!kids.length) return toast("اختر الصف لفرد واحد على الأقل", "warning");
  const noName = kids.findIndex(k => k.rel && !k.name); if (noName >= 0) { KD.i = KD.list.indexOf(KD.list.filter(k => k.grade)[noName]); kdRender(); return toast("اكتب اسم القريب", "warning"); }
  const seen = {}, dup = kids.find(k => { const key = (k.name + "|" + k.rel).trim(); if (k.name && seen[key]) return true; seen[key] = 1; return false; });
  if (dup) return toast(`الاسم «${dup.name}» متكرر — غيّر واحد منهم`, "warning");
  const sameG = {}, clash = kids.find(k => { if (k.rel) return false; const key = k.grade + "|" + (k.name || "") + "|" + k.gender; if (sameG[key]) return true; sameG[key] = 1; return false; });
  if (clash) { KD.i = KD.list.findIndex(k => !k.rel && k.grade === clash.grade && !(k.name || "").trim()); if (KD.i < 0) KD.i = 0; kdRender();
    return toast(`عندك أكتر من ${clash.gender === "g" ? "بنت" : "ابن"} في ${gradeShort(clash.grade)} — اكتب اسم كل واحد علشان كل واحد ياخد كتبه`, "warning"); }
  // تغيير صف فرد مسجّل: كتب صفه القديم في السلة (المرحلة المفتوحة) تتشال — بعد ما نعرّفه
  const bm0 = Emp.bookMap(), gradeChg = KD.list.filter(k => k._saved && k._origGrade && k.grade && k.grade !== k._origGrade);
  const dropKeys = [];
  gradeChg.forEach(k => { const shared = !k.rel && KD.list.some(x => x !== k && !x.rel && x.grade === k._origGrade);
    if (shared) return;
    Object.keys(APP.cart || {}).forEach(key => { const b = bm0[bk(key)] || {}; if (b.Grade !== k._origGrade) return;
      if (bn(key) ? bn(key) === k._origBen : !k.rel) dropKeys.push(key); }); });
  if (dropKeys.length) {
    const nm = gradeChg.map(k => (k.name || (k.rel ? "القريب" : k.gender === "g" ? "بنتك" : "ابنك")) + ": " + gradeShort(k._origGrade) + " ← " + gradeShort(k.grade)).join("\n");
    const cnt = dropKeys.reduce((a, key) => a + n(APP.cart[key]), 0);
    if (!(await UI.confirm({ title: "تغيير الصف", icon: "graduation-cap", ok: "تمام، غيّر الصف",
      message: `${nm}\n\nكتب الصف القديم اللي في السلة (${booksWord(cnt)}) هتتشال من حجز المرحلة دي، وتختار${gTxt("", "ي")} كتب الصف الجديد بعدها.\nالمراحل اللي اتقفلت أو اتسلّمت مش هتتأثر.` }))) return;
  }
  const before = (APP.emp.employee.kids || []).map(k => Object.assign({}, k));
  // نُبقي على الأبناء المسجّلين (الجامعيين/الخريجين/الناقص صفهم) حتى لا يُخفوا من منظومة الأسرة
  const untouched = KD.list.filter(k => !k.grade && k.coreId && !k.rel).map(kdSerialize);
  const keptNonBook = (KD.nonBook || []).map(kdSerialize);
  const payload = kids.concat(untouched, keptNonBook);
  const r = await call("SAVE_MY_KIDS", { kids: payload }, { block: true });
  if (!r.success) return toast(r.message, "danger");
  // قريب اتغير اسمه أو صلته وكتبه في السلة: ننقل كتبه للاسم الجديد عشان الحجز يفضل مربوط بيه
  let moved = 0;
  before.filter(o => o.rel).forEach(o => { const oldBen = kidBen(o), nk = kids.find(k => k.rel && k.grade === o.grade && kidBen(k) !== oldBen && !before.some(b => kidBen(b) === kidBen(k)));
    if (!nk) return; Object.keys(APP.cart || {}).filter(key => bn(key) === oldBen).forEach(key => { const nkey = ck(bk(key), kidBen(nk)); APP.cart[nkey] = (APP.cart[nkey] || 0) + APP.cart[key]; delete APP.cart[key]; moved++; }); });
  if (moved) { Emp.dirty = true; Emp.bens = [...new Set(Object.keys(APP.cart).map(bn).filter(Boolean))]; }
  if (dropKeys.length) { dropKeys.forEach(key => delete APP.cart[key]); Emp.dirty = true; if (Emp.activeItems().length && typeof ACTIONS.submitRes === "function") setTimeout(() => ACTIONS.submitRes(), 500); }
  APP.emp.employee.kids = (r.kids || payload).map(k => Object.assign({ promoted: 0 }, k));
  if (KD.m) KD.m.close(); KD.m = null;
  const lbl = k => (k.name || (k.rel ? "قريب" : k.gender === "g" ? "بنتك" : "ابنك")), key = k => (k.name || "") + "|" + (k.rel || "") + "|" + k.grade;
  const added = kids.filter(k => !before.some(b => key(b) === key(k) || (b.name && b.name === k.name && b.rel === k.rel))), removed = before.filter(b => b.grade && !isNonBookKid(b) && !kids.some(k => key(b) === key(k) || (b.name && b.name === k.name && b.rel === k.rel)));
  const msg = [added.length ? "اتضاف " + added.map(lbl).join(" و") : "", removed.length ? "اتشال " + removed.map(lbl).join(" و") : ""].filter(Boolean).join(" · ");
  toast((msg || (kids.length > 1 ? `اتحفظت عيلتك (${kids.length} أفراد)` : "اتحفظ")) + " 🎉" + (moved ? " — ونقلنا كتب القريب لاسمه الجديد، أكّد الحجز عشان يتحدث" : "") + (dropKeys.length ? " — واتشالت كتب الصف القديم" : ""), "success");
  const last = KD._addRel ? kids.length - 1 : 0;
  if (Router.current === "/e/wiz") { WZ.sel = null; BAG._for = ""; wzSave(); setTimeout(() => Shell.rerender(), 350); return; }
  // تعديل بيانات العيلة مش سيناريو حجز: نفتح كتب الابن بس لو الحجز مفتوح وإحنا أصلاً في صفحة احجز
  if (!Emp.open() || !["/e/books", "/e/home"].includes(Router.current)) { setTimeout(() => Shell.rerender(), 350); return; }
  setTimeout(() => openKid(last), 350); // بعد اكتمال رجوع السجل الخاص بإغلاق النافذة
});

/** بطاقة «مساعد الحجز» في الرئيسية: خطوات الرحلة وموضعك الحالي فيها */
function wzHomeCard(reqQty) {
  let saved = null; try { saved = JSON.parse(localStorage.getItem(WZ_KEY())); } catch (_) {}
  const steps = [["users", "العائلة"], ["book-open", "الكتب"], ["list-checks", "المراجعة"], ["wallet", "السداد"]];
  const cur = saved ? ["family", "member", "review", "pay"].indexOf(saved.step) : reqQty ? 4 : -1;
  const title = saved ? "كمّل حجزك من مكانك 👋" : reqQty ? "حجزك جاهز — تقدر تراجعه في أي وقت" : "احجز في دقيقتين خطوة بخطوة";
  const cta = saved ? "كمّل الحجز" : reqQty ? "راجع وعدّل حجزك" : "ابدأ مع مساعد الحجز";
  return `<section class="mt-4 lg:mt-6 card overflow-hidden">
    <div class="p-4 sm:p-5 flex items-center gap-3 border-b border-slate-100">
      <span class="w-12 h-12 rounded-2xl bg-gradient-to-br from-brand-600 to-brand-800 text-white flex items-center justify-center text-[22px] shrink-0 shadow-glow">🧭</span>
      <div class="flex-1 min-w-0"><div class="text-[11.5px] font-bold text-brand-600">مساعد الحجز</div><h2 class="font-display font-bold text-[16.5px] text-slate-900 leading-snug">${title}</h2></div>
    </div>
    <ol class="grid grid-cols-4 gap-1 px-4 sm:px-5 pt-4">${steps.map((st, k) => `<li class="flex flex-col items-center text-center gap-1.5">
      <span class="w-10 h-10 rounded-full flex items-center justify-center text-[17px] ${k < cur ? "bg-brand-600 text-white" : k === cur ? "bg-gold-400 text-brand-950 ring-4 ring-gold-100" : "bg-slate-100 text-slate-400"}">${ic(k < cur ? "check" : st[0])}</span>
      <span class="text-[11.5px] font-semibold ${k <= cur ? "text-slate-800" : "text-slate-400"}">${st[1]}</span></li>`).join("")}</ol>
    <div class="p-4 sm:p-5 pt-4"><button class="btn btn-primary w-full !h-12 !text-[15px]" data-act="wizStart">${ic("chevron-left")} ${cta}</button></div>
  </section>`;
}
/** بطاقة الرئيسية: دعوة لإضافة الأبناء أو شريطهم أو تهنئة بالصف الجديد */
function kidsHomeCard() {
  const all = allKids(), ks = myKids(), pend = needsGradeKids(), promoted = all.filter(k => k.promoted);
  if (!all.length) return `<section class="mt-4 lg:mt-6 rounded-4xl p-5 relative overflow-hidden ring-1 ring-gold-200" style="background:linear-gradient(135deg,#fff8e6,#fde9b0)">
      <div class="absolute -left-6 -bottom-8 opacity-90 hidden sm:block">${Art.books("w-44 h-auto")}</div>
      <div class="relative sm:pl-40"><div class="text-[28px] leading-none">👦👧</div>
        <h2 class="font-display font-bold text-[19px] text-brand-950 mt-2">عرّفنا على أبنائك… ووفّر وقتك</h2>
        <ul class="mt-2 space-y-1 text-[13px] text-brand-900/80">
          <li class="flex gap-1.5">${ic("check", "text-emerald-600 mt-0.5")} كتب كل ابن جاهزة له بضغطة — بدون بحث</li>
          <li class="flex gap-1.5">${ic("check", "text-emerald-600 mt-0.5")} المواد الأساسية والأشهر أولاً لصفه ونوع مدرسته</li>
          <li class="flex gap-1.5">${ic("check", "text-emerald-600 mt-0.5")} ننقلهم للصف الجديد تلقائياً كل سنة</li></ul>
        <div class="flex flex-wrap items-center gap-x-4 gap-y-2 mt-4"><button class="btn btn-primary" data-act="kidsEdit">${ic("plus")} أضف أبنائي — أقل من دقيقة</button>
          <a href="#/e/books" class="text-[13px] font-semibold text-brand-800 underline underline-offset-4">${Emp.open() ? "أو احجز مباشرة بدون تسجيل ←" : "أو تصفّح الكتالوج والأسعار ←"}</a></div></div></section>`;
  const hint = ks.length ? "اضغط على الاسم لعرض كتبه" : pend.length ? "اضغط على الاسم لتحديد صفه" : "المسجّلون بالمنظومة";
  return `${promoted.length ? `<section class="mt-4 lg:mt-6 rounded-3xl bg-emerald-50 ring-1 ring-emerald-200 p-4 flex items-center gap-3">
      <span class="text-[30px]">🎓</span><div class="flex-1 min-w-0"><b class="block text-emerald-900 text-[14.5px]">سنة دراسية جديدة! نقلنا أبناءك للصف التالي</b>
      <span class="block text-[12.5px] text-emerald-800/80 mt-0.5">${all.filter(k => k.promoted).map((k, i) => esc(kidName(k, i)) + " ← " + esc(k.graduated ? "تخرّج 🎉" : gradeShort(k.grade))).join(" · ")}</span></div>
      <button class="btn btn-success btn-sm shrink-0" data-act="kidsEdit">راجع وأكّد</button></section>` : ""}
    <section class="card card-pad mt-4 lg:mt-6"><div class="flex items-center justify-between mb-2"><h2 class="card-title">${ic("users", "text-brand-600")} أبنائي${all.some(k => k.rel) ? " وأقاربي" : ""}</h2><span class="text-[12px] text-slate-400">${hint}</span></div>${kidsStrip(true)}</section>`;
}

function bookCard(b) {
  const q = APP.cart[ck(b.Book_ID, Emp.ben)] || 0, open = Emp.open(), [c1, c2] = toneOf(b.Subject);
  const elsewhere = Object.keys(APP.cart).filter(k => bk(k) === b.Book_ID && bn(k) !== Emp.ben).reduce((s, k) => s + APP.cart[k], 0);
  const save = n(b.Cover_Price) ? Math.round((1 - n(b.Emp_Selling_Price) / n(b.Cover_Price)) * 100) : 0;
  const mx = n(APP.emp.settings.MAX_QTY_PER_BOOK) || 3, pricing = b.Book_Status === "Pricing";
  const title = String(b.Book_Name || "").replace(new RegExp("\\s*[—-]\\s*" + String(b.Subject || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$"), "") || b.Book_Name;
  const cover = !b.Cover_URL && pubLogo(b.Publisher, b.Subject)
    ? `<div class="shrink-0 rounded-xl overflow-hidden relative shadow-soft ring-1 ring-slate-200 bg-white flex flex-col" style="width:64px;height:82px">
        <span class="flex-1 overflow-hidden flex items-center justify-center p-1.5" style="min-height:0"><img src="${esc(pubLogo(b.Publisher, b.Subject))}" alt="${esc(b.Publisher)}" loading="lazy" decoding="async" class="max-w-full max-h-full object-contain"></span>
        <span class="shrink-0 text-[9.5px] font-bold text-white text-center py-0.5 truncate px-1" style="background:${c2}">${esc(b.Subject || "")}</span></div>`
    : b.Cover_URL
    ? `<button class="shrink-0 rounded-xl overflow-hidden relative shadow-soft ring-1 ring-slate-200 bg-slate-100" style="width:64px;height:82px" data-act="coverZoom" data-id="${esc(b.Book_ID)}" aria-label="تكبير الغلاف">
        <img src="${esc(b.Cover_URL)}" alt="غلاف ${esc(b.Book_Name)}" loading="lazy" decoding="async" class="w-full h-full object-cover">
        <span class="absolute bottom-0 inset-x-0 text-[9.5px] font-bold text-white text-center py-0.5 truncate px-1" style="background:${c2}cc">${esc(b.Subject || "")}</span></button>`
    : `<div class="shrink-0 rounded-xl flex flex-col justify-between p-2 text-white relative overflow-hidden shadow-soft" style="width:64px;height:82px;background:linear-gradient(150deg,${c1},${c2})">
        <span class="absolute -left-3 -bottom-5 text-[70px] opacity-15">${ic("book-open")}</span>
        <span class="text-[10px] font-bold bg-white/25 rounded px-1 py-0.5 self-start leading-tight">${esc(b.Subject || "")}</span>
        <span class="text-[10px] font-semibold opacity-90 leading-tight">${esc(gradeShort(b.Grade))}</span>
      </div>`;
  const priceBox = priceMasked()
    ? `<div class="min-w-0 leading-snug"><div class="text-[12px] text-amber-800 font-bold">🔒 السعر في الفاتورة</div><div class="text-[11px] text-slate-500">بخصم العاملين بعد التوزيع</div></div>`
    : pricing
    ? `<div class="min-w-0 leading-snug"><div class="text-[12px] text-amber-800 font-bold">🚚 السعر مع الشحنة</div><div class="text-[11px] text-slate-500">بخصم العاملين تلقائياً</div></div>`
    : `<div class="min-w-0 leading-tight"><div class="flex items-center gap-1.5"><span class="text-[11px] text-slate-400 line-through num">${fmt(b.Cover_Price)}</span>${save > 0 ? `<span class="text-[10.5px] font-bold text-emerald-600">وفّر ${save}%</span>` : ""}</div>
        <div><span class="text-[19px] font-bold text-brand-800 num">${fmt(b.Emp_Selling_Price)}</span> <span class="text-[11px] text-slate-500">ج.م</span></div></div>`;
  const actBtn = !open
    ? (() => { const inWl = !!(typeof wlMap === "function" && wlMap()[b.Book_ID]); return `<button type="button" class="btn btn-sm !px-2.5 shrink-0 ${inWl ? "btn-success" : "btn-outline"}" data-act="wlToggle" data-id="${esc(b.Book_ID)}">${inWl ? "★ في قائمتي" : "☆ لقائمتي"}</button>`; })()
    : q
    ? `<div class="stepper shrink-0"><button data-act="cartInc" data-id="${esc(b.Book_ID)}" ${!open || q >= mx ? "disabled" : ""} aria-label="زيادة">${ic("plus")}</button><span>${q}</span><button data-act="cartDec" data-id="${esc(b.Book_ID)}" ${open ? "" : "disabled"} aria-label="تقليل">${ic(q === 1 ? "trash-2" : "minus")}</button></div>`
    : `<button class="btn btn-primary btn-sm !px-3 shrink-0" data-act="cartInc" data-id="${esc(b.Book_ID)}" ${open ? "" : "disabled"}>${ic("plus")} أضف</button>`;
  return `<article class="card p-3.5 flex flex-col gap-2.5 transition ${q ? "ring-2 ring-brand-500 bg-brand-50/40" : ""}" id="bk_${esc(b.Book_ID)}">
    <div class="flex gap-3 items-start">
      ${cover}
      <div class="flex-1 min-w-0 flex flex-col gap-1">
        <div class="flex items-start gap-2"><h3 class="flex-1 font-bold text-slate-900 leading-snug text-[15px] line-clamp-2">${esc(title)}</h3>${q ? `<span class="shrink-0 w-6 h-6 rounded-full bg-brand-600 text-white flex items-center justify-center text-[13px]">${ic("check")}</span>` : ""}</div>
        ${(() => { const p = popInfo(b); return p ? `<div class="flex flex-wrap items-center gap-1.5 text-[11px] font-bold ${p.top ? "text-orange-600" : "text-slate-500"}">${p.top ? `<span class="inline-flex items-center gap-1 rounded-full bg-orange-50 ring-1 ring-orange-200 px-2 py-0.5 whitespace-nowrap shrink-0">🔥 الأكثر حجزاً</span>` : ""}<span class="font-semibold whitespace-nowrap">اختيار ${p.pct}% من الزملاء</span></div>` : ""; })()}
        <div class="flex flex-wrap items-center gap-1">${b.Book_Part ? `<span class="inline-flex items-center rounded-md px-1.5 h-5 text-[10.5px] font-bold bg-brand-50 text-brand-700 ring-1 ring-brand-100 whitespace-nowrap">${esc(b.Book_Part)}</span>` : ""}${schoolBadges(b.School_Types) || unknownSchool}${elsewhere ? pill("", `${elsewhere} لمستفيد آخر`, "blue") : ""}${b.Book_Status === "Not_Yet_Printed" ? pill("Not_Yet_Printed") : ""}</div>
      </div>
    </div>
    <div class="mt-auto pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
      ${priceBox}
      ${actBtn}
    </div>
  </article>`;
}
/** شاشة اختيار الصف: بطاقات كبيرة مجمعة حسب المرحلة */
function gradePicker() {
  const r = APP.emp, cat = r.catalog || {}, cnt = {}; r.books.forEach(b => { if (b.Grade && typeOk(b, Emp.filter.type)) cnt[b.Grade] = (cnt[b.Grade] || 0) + 1; });
  const stOf = {}; (cat.grades || []).forEach(g => stOf[g.label] = g.stage);
  const guess = g => stOf[g] || (/ابتدائي/.test(g) ? "المرحلة الابتدائية" : /إعدادي/.test(g) ? "المرحلة الإعدادية" : /ثانوي/.test(g) ? "المرحلة الثانوية" : /كي جي|روضة|تأسيس|KG/i.test(g) ? "رياض الأطفال" : "أخرى");
  const go = gradeOrder(), grades = Object.keys(cnt).sort((a, b) => (go[a] ?? 99) - (go[b] ?? 99) || a.localeCompare(b, "ar"));
  const stages = uniq([...(cat.grades || []).map(g => g.stage), "أخرى"]).filter(s => grades.some(g => guess(g) === s));
  const ks = myKids();
  const selGrades = Array.isArray(Emp.browseGrades) ? Emp.browseGrades : [];
  const modeCard = (id, emoji, ttl, sub) => `<button type="button" class="w-full text-right rounded-2xl px-3.5 py-3 ring-1 ring-slate-200 bg-white hover:ring-brand-400 hover:bg-brand-50/40 text-slate-800 transition active:scale-[.99] flex items-center gap-3 shadow-2xs" data-act="browseDirect" data-id="${id}">
    <span class="w-10 h-10 rounded-xl flex items-center justify-center text-[22px] shrink-0 bg-brand-50">${emoji}</span>
    <span class="flex-1 min-w-0 leading-tight"><b class="block text-[14px] text-slate-900">${ttl}</b><span class="block text-[11.5px] mt-0.5 text-slate-500">${sub}</span></span>
    <span class="shrink-0 text-brand-600">${ic("chevron-left")}</span></button>`;
  const totalSelBooks = selGrades.reduce((s, g) => s + (cnt[g] || 0), 0);
  const closedBrowseBody = `<div class="space-y-4 pt-1">
    <div>
      <div class="text-[12.5px] font-bold text-slate-700 mb-2">تصفّح مباشر بأي طريقة</div>
      <div class="grid gap-2">${modeCard("manual", "🔍", "أختار بنفسي", "افتح الكتالوج مباشرة — مادة مادة وكتاب بكتاب")}${modeCard("bag", "🎒", "تجهيز الشنطة", "افتح الشنطة مباشرة لمعاينة الكتب وحساب الإجمالي والتوفير")}${modeCard("series", "📚", "تصفّح بالسلسلة", "اعرض كتب كل ناشر مجمّعة مباشرة (الأضواء، سلاح التلميذ، المعاصر...)")}</div>
    </div>
    <div class="flex items-center gap-2"><span class="h-px flex-1 bg-slate-200"></span><span class="text-[11.5px] font-bold text-slate-400">أو اختر مرحلة / صفاً أو أكثر</span><span class="h-px flex-1 bg-slate-200"></span></div>
    <div>
      <div class="flex items-center justify-between gap-2 mb-2">
        <div class="text-[12.5px] font-bold text-slate-700">المراحل والصفوف</div>
        ${selGrades.length ? `<button type="button" class="text-[11.5px] font-bold text-rose-600 hover:underline" data-act="clearBrowseGrades">مسح التحديد (${selGrades.length})</button>` : ""}
      </div>
      ${stages.map(s => {
        const sGrades = grades.filter(g => guess(g) === s);
        const allPicked = sGrades.length && sGrades.every(g => selGrades.includes(g));
        return `<section class="mb-4 last:mb-0">
          <div class="flex items-center justify-between gap-2 mb-2">
            <span class="text-[13px] font-bold text-brand-700">${esc(s)}</span>
            <button type="button" class="text-[11px] font-semibold px-2 py-0.5 rounded-full ${allPicked ? "bg-brand-100 text-brand-800" : "bg-slate-100 text-slate-600 hover:bg-brand-50"}" data-act="toggleBrowseStage" data-id="${esc(s)}">${allPicked ? "إلغاء المرحلة ✓" : "تحديد كل المرحلة"}</button>
          </div>
          <div class="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2">${sGrades.map(g => {
            const on = selGrades.includes(g);
            return `<button type="button" class="relative w-full rounded-2xl p-3 text-center active:scale-95 transition shadow-soft ring-1 ${on ? "bg-brand-700 text-white ring-brand-700 shadow-glow" : "bg-white text-slate-900 ring-slate-200 hover:ring-brand-300"}" data-act="toggleBrowseGrade" data-id="${esc(g)}" aria-pressed="${on}">
              ${on ? `<span class="absolute top-1.5 left-1.5 w-4 h-4 rounded-full bg-gold-400 text-brand-950 flex items-center justify-center text-[10px]">✓</span>` : ""}
              <span class="block font-display font-bold text-[15px] leading-tight">${esc(gradeShort(g))}</span>
              <span class="block text-[11px] mt-1 num ${on ? "text-brand-100" : "text-slate-500"}">${cnt[g]} كتاب</span>
            </button>`;
          }).join("")}</div>
        </section>`;
      }).join("")}
    </div>
    ${selGrades.length ? `<div class="pt-1">
      <button type="button" class="btn btn-primary w-full !h-12" data-act="openBrowseGrades">${ic("library")} عرض كتب الصفوف المختارة (${selGrades.length} ${selGrades.length === 1 ? "صف" : "صفوف"} · ${fmt(totalSelBooks)} كتاب)</button>
    </div>` : ""}
  </div>`;
  const body = `${Emp.open() ? (ks.length ? `<div class="flex items-center gap-2 my-3"><span class="h-px flex-1 bg-slate-200"></span><span class="text-[12px] font-bold text-slate-500">أو احجز لصف تاني</span><span class="h-px flex-1 bg-slate-200"></span></div>` : "") : ""}
    ${Emp.open() ? `<button type="button" class="w-full mb-5 rounded-3xl p-4 text-right flex items-center gap-3 text-white shadow-soft active:scale-[.99] transition" style="background:linear-gradient(135deg,#552c83,#2e1650)" data-act="gbOpen"><span class="w-12 h-12 rounded-2xl bg-gold-400 text-brand-950 flex items-center justify-center text-[24px] shrink-0">📚</span><span class="flex-1"><b class="block text-[15px]">احجز بالصف الدراسي خطوة بخطوة</b><span class="block text-[12px] text-brand-200">المرحلة ← الصف ← نوع المدرسة — ${gTxt("وتقدر تضيف", "وتقدري تضيفي")} أكتر من صف</span></span>${ic("chevron-left")}</button>` : closedBrowseBody}`;
  // الحجز مقفول: الصفوف للتصفح والأسعار فقط — مطوية (وتُفتح تلقائياً إذا اختار المستخدم طريقة أو صفاً)
  return Emp.open() ? body : `<details class="card mb-4 overflow-hidden" ${Emp._browseOpen ? "open" : ""}><summary class="list-none cursor-pointer p-4 flex items-center gap-3" onclick="Emp._browseOpen=!Emp._browseOpen"><span class="w-10 h-10 rounded-xl bg-brand-50 text-brand-700 flex items-center justify-center">${ic("library")}</span>
    <span class="flex-1"><b class="block text-[14px] text-slate-800">تصفّح الكتالوج والأسعار</b><span class="block text-[12px] text-slate-500">بنفس طرق الحجز (بنفسي · الشنطة · السلسلة) ولأكثر من مرحلة</span></span>${ic("chevron-down", "text-slate-400")}</summary><div class="px-4 pb-4">${body}</div></details>`;
}
// ============================================================ صفحة «احجز» بين المرحلتين (الحجز مقفول)
function betweenView() {
  const r = APP.emp, ph = r.activePhase || {}, st = ph.Effective_Status || ph.Phase_Status, isSched = st === "Scheduled", psi = phaseStatusInfo(ph), carry = carryNotice(ph);
  const steps = [["Closed", "التجميع", "clipboard-list"], ["Ordered", "التوريد", "truck"], ["Receiving", "الفرز", "boxes"], ["Delivering", "التسليم", "package-check"], ["Completed", "انتهت", "circle-check"]];
  const cur = Math.max(0, steps.findIndex(x => x[0] === st));
  const items = Emp.activeItems(), qty = k => items.reduce((a, i) => a + n(i[k]), 0);
  const booked = qty("Requested_Qty"), got = qty("Delivered_Qty") - qty("Returned_Qty"), ready = items.reduce((a, i) => a + Math.max(0, n(i.Allocated_Qty) - n(i.Delivered_Qty)), 0);
  const acc = empNetAccount(), rem = acc.netDue;
  const now = new Date(), nx = isSched ? ph : (r.phases || []).filter(p => p.Phase_ID !== ph.Phase_ID && toDate(p.Start_DateTime) && toDate(p.Start_DateTime) > now).sort((a, b) => toDate(a.Start_DateTime) - toDate(b.Start_DateTime))[0];
  const openPh = (r.phases || []).find(p => p.Booking_Open && p.Phase_ID !== ph.Phase_ID);
  const days = nx ? Math.max(1, Math.ceil((toDate(nx.Start_DateTime) - now) / 864e5)) : null;
  const ks = myKids();
  const stat = (v, t, tone) => `<div class="rounded-2xl bg-white/10 px-2 py-2.5 text-center"><div class="font-display font-bold text-[22px] num ${tone || ""}">${fmt(v)}</div><div class="text-[11px] text-brand-200">${t}</div></div>`;
  const heroTitle = isSched
    ? "الحجز يبدأ قريباً 🗓️"
    : !booked
      ? (st === "Completed" ? "المرحلة خلصت ✨" : "الحجز مغلق حالياً — لم تحجز في هذه المرحلة")
      : (st === "Completed" ? "المرحلة خلصت ✨" : st === "Delivering" ? "دلوقتي وقت التسليم 📦" : "الحجز اتقفل — كتبك في الطريق 🚚");
  const heroSub = isSched
    ? "جهّز بيانات أولادك وتصفّح الكتب الآن — وهيفتح الحجز تلقائياً في موعده."
    : !booked ? "لم تسجّل حجزاً في هذه المرحلة. سجّل أبناءك الآن وتابع موعد فتح المرحلة القادمة." : "";
  return `<div class="max-w-xl lg:max-w-4xl mx-auto">
    <section class="rounded-3xl p-5 mb-4 text-white relative overflow-hidden shadow-soft" style="background:linear-gradient(140deg,#552c83,#2e1650)">
      <span class="absolute -left-10 -top-10 w-40 h-40 rounded-full bg-white/5"></span><span class="absolute -right-6 -bottom-12 w-32 h-32 rounded-full bg-gold-400/10"></span>
      <div class="relative flex items-center gap-3"><span class="w-12 h-12 rounded-2xl bg-gold-400 text-brand-950 flex items-center justify-center shrink-0">${ic(booked ? (psi.icon || "package-check") : "calendar-clock", "!w-6 !h-6")}</span>
        <div class="flex-1 min-w-0"><div class="text-[12px] text-brand-200">${esc(ph.Phase_Name || "")}</div><div class="font-display font-bold text-[18px] leading-snug">${heroTitle}</div>${heroSub ? `<div class="text-[12.5px] text-brand-100/90 mt-1">${heroSub}</div>` : ""}</div></div>
      ${booked ? `<ol class="relative flex items-start mt-5">${steps.map((x, i) => `<li class="flex-1 flex flex-col items-center text-center relative">${i ? `<span class="absolute right-1/2 w-full h-0.5 ${i <= cur ? "bg-gold-400" : "bg-white/15"}" style="top:15px"></span>` : ""}
        <span class="relative z-10 w-8 h-8 rounded-full flex items-center justify-center ${i < cur ? "bg-gold-400 text-brand-950" : i === cur ? "bg-white text-brand-800 ring-4 ring-gold-400/40" : "bg-white/10 text-white/50"}">${ic(i < cur ? "check" : x[2], "!w-4 !h-4")}</span>
        <span class="text-[10.5px] mt-1.5 ${i === cur ? "text-gold-300 font-bold" : i < cur ? "text-white/80" : "text-white/40"}">${x[1]}</span></li>`).join("")}</ol>
      <div class="relative grid grid-cols-3 gap-2 mt-5">${stat(booked, "حجزت")}${stat(got, "استلمت", "text-emerald-300")}${stat(ready, "جاهز ليك", ready ? "text-gold-300" : "")}</div>` : ""}
    </section>
    ${openPh ? `<button class="w-full mb-4 rounded-3xl p-4 text-right flex items-center gap-3 ring-2 ring-emerald-300 bg-emerald-50 active:scale-[.99] transition" data-act="setPhase" data-id="${esc(openPh.Phase_ID)}"><span class="text-[30px]">🎉</span><span class="flex-1"><b class="block text-emerald-900 text-[15px]">الحجز مفتوح في «${esc(openPh.Phase_Name)}»</b><span class="block text-[12.5px] text-emerald-700">ادخل احجز دلوقتي</span></span>${ic("chevron-left", "text-emerald-600")}</button>`
      : `<section class="card p-4 mb-4 flex items-center gap-3"><span class="w-12 h-12 rounded-2xl bg-gold-50 text-gold-600 flex items-center justify-center shrink-0">${ic("calendar-clock", "!w-6 !h-6")}</span>
        <div class="flex-1 min-w-0"><b class="block text-[14.5px] text-slate-900">${nx ? `${isSched ? "موعد فتح الحجز" : "المرحلة الجاية"}: «${esc(nx.Phase_Name)}»` : "المرحلة الجاية لسه هتتعلن"}</b>
          <span class="block text-[12.5px] text-slate-500">${nx ? (days <= 1 ? "الحجز بيفتح بكرة" : `الحجز بيفتح بعد <b class="num text-brand-700">${days}</b> يوم · <span class="num">${esc(String(nx.Start_DateTime).slice(0, 10))}</span>`) : "أول ما تتحدد هنبلغك في الجرس 🔔 وتلاقيها هنا"}</span></div></section>`}
    ${ready || rem || carry ? `<section class="card p-4 mb-4"><h3 class="font-bold text-[14px] text-slate-900 mb-2 flex items-center gap-2">${ic("list-checks", "text-brand-600")} المطلوب منك دلوقتي</h3><ul class="space-y-2 text-[13px]">
      ${ready ? `<li class="flex items-center gap-2"><span class="w-7 h-7 rounded-lg bg-gold-50 text-gold-600 flex items-center justify-center">${ic("package-check", "!w-4 !h-4")}</span><span class="flex-1">${booksWord(ready)} جاهزة للاستلام</span><button class="btn btn-primary btn-xs" data-act="myQr">رمز الاستلام</button></li>` : ""}
      ${rem > 0 ? `<li class="flex items-center gap-2"><span class="w-7 h-7 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">${ic("wallet", "!w-4 !h-4")}</span><span class="flex-1">صافي المتبقي عليك <b class="num">${fmt(rem)}</b> ج.م${acc.lah > 0 ? ` <span class="text-[11px] text-emerald-700">(بعد خصم رصيد لك ${fmt(acc.lah)})</span>` : ""}</span><a class="btn btn-outline btn-xs" href="#/e/pay">مدفوعاتي</a></li>` : ""}
      ${carry ? `<li class="flex items-center gap-2"><span class="w-7 h-7 rounded-lg bg-violet-50 text-violet-600 flex items-center justify-center">${ic("arrow-left-right", "!w-4 !h-4")}</span><span class="flex-1 leading-snug">${esc(carry.text)}</span></li>` : ""}</ul></section>` : ""}
    <section class="card p-4 mb-4"><h3 class="font-bold text-[14px] text-slate-900 mb-1 flex items-center gap-2">${ic("sparkles", "text-gold-500")} جهّز للمرحلة الجاية</h3>
      <p class="text-[12.5px] text-slate-500 mb-3">${ks.length ? "راجع صفوف ولادك عشان أول ما الحجز يفتح تحجز في دقيقة." : "سجّل ولادك وصفوفهم من دلوقتي، وأول ما الحجز يفتح الكتب تكون جاهزة ليك."}</p>
      ${ks.length ? `<div class="flex flex-wrap gap-1.5 mb-3">${ks.map(k => `<span class="inline-flex items-center gap-1 rounded-full bg-slate-50 ring-1 ring-slate-200 px-2.5 py-1 text-[12px]"><b>${esc(k.name)}</b><span class="text-slate-500">${esc(Doc.shortGrade(k.grade || ""))}</span></span>`).join("")}</div>` : ""}
      <div class="grid grid-cols-2 gap-2"><button class="btn btn-outline btn-sm" data-act="kidsEdit">${ic(ks.length ? "pencil" : "user-plus")} ${ks.length ? "راجع ولادك" : "سجّل ولادك"}</button><a class="btn btn-outline btn-sm" href="#/e/orders">${ic("package")} حجوزاتي</a></div></section>
    ${gradePicker()}
  </div>`;
}
// ============================================================ جهّز الشنطة: كتاب لكل مادة بضغطة
const BAG = { rows: [], m: null };
/** يبني الشنطة المقترحة: لكل مادة كتاب واحد؛ يفضّل سلسلة واحدة تغطي أكثر المواد، ثم الأشهر */
function bagBuild() {
  const pr = pubRank(), list = gradeList().list;
  const bySub = {}; list.forEach(b => (bySub[b.Subject] = bySub[b.Subject] || []).push(b));
  const cover = {}; list.forEach(b => { cover[b.Publisher] = cover[b.Publisher] || new Set(); cover[b.Publisher].add(b.Subject); });
  const series = Object.keys(cover).sort((a, b) => cover[b].size - cover[a].size || (pr[b] || 0) - (pr[a] || 0))[0];
  return Object.keys(bySub).sort((a, b) => subjRank(a) - subjRank(b) || a.localeCompare(b, "ar")).map(s => {
    const opts = bySub[s].slice().sort((a, b) => (a.Publisher === series ? -1 : 0) - (b.Publisher === series ? -1 : 0) || (pr[b.Publisher] || 0) - (pr[a.Publisher] || 0) || ((a.Book_Status === "Pricing") - (b.Book_Status === "Pricing")) || n(a.Emp_Selling_Price) - n(b.Emp_Selling_Price));
    const sel = {}; opts.forEach(b => { const q = APP.cart[ck(b.Book_ID, Emp.ben)]; if (q) sel[b.Book_ID] = q; });
    return bagRow(s, opts, sel); // لا اختيار مسبق: الموظف يختار بنفسه — ممكن أكتر من كتاب للمادة (شرح + تدريبات) وكل كتاب بعدد نسخه
  });
}
/** صف مادة في الشنطة: sel = {كود الكتاب: عدد النسخ}؛ on = فيه اختيار */
function bagRow(s, opts, sel) {
  const r = { s, opts, sel: sel || {}, had: Object.keys(sel || {}).length > 0 };
  Object.defineProperty(r, "on", { get() { return Object.keys(this.sel).length > 0; } });
  return r;
}
/** يطبّق اختيارات صف الشنطة على السلة: المختار بعدده، وغير المختار من كتب المادة يتشال */
function bagApplyRow(r) { r.opts.forEach(o => { const k = ck(o.Book_ID, Emp.ben); if (r.sel[o.Book_ID]) APP.cart[k] = r.sel[o.Book_ID]; else delete APP.cart[k]; }); }
/** المواد اللي اتعلّم عليها «مش محتاجها» في خطة المعالج — تختفي من الشنطة كمان (إلا لو فيها اختيار) */
function bagExcluded() {
  try { if (!(/\/e\/wiz/.test(location.hash) && WZ.guide)) return {}; const mm = wzMembers()[WZ.i]; const k = mm && (wzKey(mm) || ("m" + WZ.i)); return (WZ.guide[k] && WZ.guide[k].excluded) || {}; } catch { return {}; }
}
function bagHTML() {
  const ex = bagExcluded(), vis = r => !ex[r.s] || r.on;
  const m = Emp.bookMap(), sel = []; BAG.rows.forEach(r => Object.keys(r.sel).forEach(id => { if (m[id]) sel.push({ b: m[id], qty: r.sel[id] }); }));
  const tot = sel.reduce((a, x) => a + n(x.b.Emp_Selling_Price) * x.qty, 0), cov = sel.reduce((a, x) => a + n(x.b.Cover_Price) * x.qty, 0);
  const opt = (r, i, o) => { const on = !!r.sel[o.Book_ID], lg = pubLogo(o.Publisher);
    return `<button class="w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-right ring-1 transition active:scale-[.99] ${on ? "bg-brand-50 ring-2 ring-brand-600" : "bg-white ring-slate-200"}" data-act="bagPick" data-id="${i}|${esc(o.Book_ID)}" aria-pressed="${on}">
      <span class="w-5 h-5 rounded-full shrink-0 flex items-center justify-center ${on ? "bg-brand-600 text-white" : "ring-2 ring-slate-300"}">${on ? ic("check", "!w-3 !h-3") : ""}</span>
      ${lg ? `<span class="w-9 h-7 rounded-md bg-white ring-1 ring-slate-100 p-0.5 shrink-0 flex items-center justify-center"><img src="${esc(lg)}" alt="" class="max-w-full max-h-full object-contain" loading="lazy"></span>` : ""}
      <span class="flex-1 min-w-0 leading-tight"><b class="block text-[13.5px] text-slate-900 truncate">${esc(o.Publisher)}</b>${o.Book_Part ? `<span class="block text-[11px] text-slate-500 truncate">${esc(o.Book_Part)}</span>` : ""}</span>
      <span class="text-left shrink-0">${priceMasked() ? PRICE_HIDDEN_HTML : o.Book_Status === "Pricing" ? `<span class="text-[11px] font-bold text-amber-700">🚚 يتسعّر مع الشحنة</span>` : `<b class="block num text-brand-800 text-[13.5px]">${fmt(o.Emp_Selling_Price)}</b><span class="block text-[10.5px] text-slate-400 line-through num">${fmt(o.Cover_Price)}</span>`}</span></button>`; };
  const nSub = BAG.rows.filter(vis).length, nOn = BAG.rows.filter(r => r.on).length, copies = sel.reduce((a, x) => a + x.qty, 0);
  return `<div class="relative overflow-hidden rounded-3xl p-4 mb-4 text-white shadow-soft" style="background:linear-gradient(135deg,#0f3d63 0%,#1d5f8f 60%,#2f7fb5 100%)">
    <span class="absolute -left-6 -top-6 w-28 h-28 rounded-full bg-white/10"></span><span class="absolute left-10 -bottom-10 w-24 h-24 rounded-full bg-gold-400/20"></span>
    <div class="relative flex items-start gap-3"><span class="w-12 h-12 rounded-2xl bg-white/15 ring-1 ring-white/25 flex items-center justify-center text-[26px] shrink-0">🎒</span>
      <div class="flex-1 min-w-0"><div class="text-[11px] font-semibold tracking-wide text-gold-200">شنطة ${esc(gradeTitle(Emp.filter.grade))}</div>
        <div class="font-display font-bold text-[17px] leading-snug mt-0.5">${gTxt("اختار كتب كل مادة", "اختاري كتب كل مادة")}</div>
        <div class="text-[12px] text-brand-100 mt-1 leading-relaxed">تحت كل مادة كل كتبها · ${gTxt("تقدر تختار", "تقدري تختاري")} أكتر من كتاب للمادة (شرح + تدريبات) · عدد النسخ لكل كتاب بـ − و + · الضغط مرة تانية يلغي</div></div></div>
    <div class="relative mt-3.5"><div class="flex justify-between text-[11.5px] text-brand-100 mb-1.5"><span>تم اختيار <b class="num text-white">${nOn}</b> من <span class="num">${nSub}</span> مادة</span><span>${copies ? `<b class="num text-white">${copies}</b> نسخة` : ""}</span></div>
      <div class="h-2 rounded-full bg-white/15 overflow-hidden"><span class="block h-full rounded-full bg-gold-400 transition-all" style="width:${nSub ? Math.round(nOn / nSub * 100) : 0}%"></span></div></div></div>
  <div class="space-y-3">${BAG.rows.map((r, i) => { if (!vis(r)) return ""; const [c1] = toneOf(r.s); return `<section class="rounded-2xl ring-1 ring-slate-200 bg-slate-50/60 p-3">
    <div class="flex items-center gap-2 mb-2"><span class="w-1.5 h-6 rounded-full" style="background:${c1}"></span><b class="text-[15px] text-slate-900 flex-1">${esc(r.s)}</b><span class="text-[11.5px] ${r.on ? "font-bold text-emerald-700" : "text-slate-400"}">${r.on ? "✓ " + (Object.keys(r.sel).length > 1 ? Object.keys(r.sel).length + " كتب" : "تم الاختيار") : r.opts.length + (r.opts.length > 2 ? " كتب" : r.opts.length === 2 ? " كتابين" : " كتاب")}</span></div>
    <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">${r.opts.map(o => opt(r, i, o)).join("")}</div>
    ${Object.keys(r.sel).map(id => { const o = r.opts.find(x => x.Book_ID === id) || {}, q = r.sel[id], maxQ = n(APP.emp.settings.MAX_QTY_PER_BOOK) || 10; return `<div class="mt-2 flex items-center justify-between gap-2 rounded-xl bg-brand-50 ring-1 ring-brand-200 px-3 py-2"><span class="flex-1 min-w-0 leading-tight"><b class="block text-[12.5px] text-brand-900 truncate">${esc(o.Publisher || id)}</b><span class="block text-[11px] text-slate-500 truncate">${o.Book_Part ? esc(o.Book_Part) : "عدد النسخ"}</span></span>
      <span class="inline-flex items-center gap-1 rounded-xl bg-white ring-1 ring-brand-200 p-0.5 shadow-sm shrink-0"><button type="button" class="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-base font-bold active:scale-90 transition disabled:opacity-40" data-act="bagQty" data-id="${i}|${esc(id)}|-1" aria-label="أقل" ${q <= 1 ? "disabled" : ""}>−</button>
        <b class="w-7 text-center num text-[15px] text-brand-900">${q}</b>
        <button type="button" class="w-8 h-8 rounded-lg bg-brand-700 text-white text-base font-bold active:scale-90 transition disabled:opacity-40" data-act="bagQty" data-id="${i}|${esc(id)}|1" aria-label="أكثر" ${q >= maxQ ? "disabled" : ""}>+</button></span></div>`; }).join("")}</section>`; }).join("")}</div>
  <div class="rounded-2xl bg-slate-50 p-3.5 mt-3 text-[13.5px] space-y-1">
    <div class="flex justify-between text-slate-500"><span>${booksWord(copies)} قبل الخصم</span><span class="line-through num">${moneyTxt(cov)}</span></div>
    <div class="flex justify-between text-emerald-600 font-semibold"><span>توفيرك</span><span class="num">${moneyTxt(cov - tot)}</span></div>
    <div class="flex justify-between items-baseline pt-1 border-t border-slate-200"><b>إجمالي الشنطة</b><span class="text-xl font-bold text-brand-800 num">${money(tot)}</span></div></div>`;
}
const bagRender = () => { if (BAG.inline && $("#wzBag")) return bagRenderInline(); if (!BAG.m) return; BAG.m.body.innerHTML = bagHTML(); const c = BAG.rows.reduce((a, r) => a + Object.keys(r.sel).length, 0), b = BAG.m.root.querySelector("[data-act=bagAdd]"); if (b) { b.disabled = !c; b.innerHTML = `${ic("shopping-cart")} أضف ${c ? booksWord(c) : ""} للسلة`; } };
on("bagOpen", () => { BAG.inline = false; BAG._for = ""; Emp.modePick = false;
  if (!Emp.filter.grade && !(Emp.browseGrades && Emp.browseGrades.length)) return toast("اختر الصف أولاً", "info");
  BAG.rows = bagBuild();
  if (!BAG.rows.length) return toast("لا توجد كتب مسعّرة لهذا الاختيار بعد", "info");
  const open = Emp.open();
  const ki = myKids().findIndex(k => k.grade === Emp.filter.grade && (k.type || "") === (Emp.filter.type || ""));
  const lbl = Emp.browseGrades && Emp.browseGrades.length > 1 ? Emp.browseGrades.map(gradeShort).join(" + ") : (ki >= 0 ? kidName(myKids()[ki], ki) : gradeShort(Emp.filter.grade));
  BAG.m = UI.open(bagHTML(), { title: "🎒 شنطة " + lbl, sub: (Emp.browseGrades && Emp.browseGrades.length > 1 ? `${Emp.browseGrades.length} صفوف مختارة` : gradeTitle(Emp.filter.grade)) + " · " + kidTypeTxt(Emp.filter.type),
    footer: open ? `<button class="btn btn-primary btn-lg w-full" data-act="bagAdd">${ic("shopping-cart")} أضف للسلة</button>`
      : `<div class="grid gap-2 w-full"><button type="button" class="btn btn-primary w-full" data-act="wlSaveBag">⭐ احفظ الشنطة لقائمتي القادمة</button><div class="text-[11.5px] text-slate-500 text-center">معاينة وتجهيز — تتحول لحجز بضغطة فور فتح المرحلة</div></div>` });
  bagRender();
});
on("bagQty", v => { const [i, id, d] = String(v).split("|"), r = BAG.rows[+i], mx = n(APP.emp.settings.MAX_QTY_PER_BOOK) || 3; if (!r.sel[id]) return; r.sel[id] = Math.min(mx, Math.max(1, r.sel[id] + +d)); bagRender(); if (navigator.vibrate) navigator.vibrate(6); });
on("bagPick", v => { const [i, id] = String(v).split("|"), r = BAG.rows[+i]; if (r.sel[id]) delete r.sel[id]; else r.sel[id] = 1; bagRender(); });
on("bagAdd", () => {
  if (!Emp.open()) return toast("الحجز مغلق حالياً", "warning");
  let added = 0;
  BAG.rows.forEach(r => { r.opts.forEach(o => { const q = r.sel[o.Book_ID] || 0, k = ck(o.Book_ID, Emp.ben); if (q > (APP.cart[k] || 0)) added += q - (APP.cart[k] || 0); }); if (r.on || r.had) bagApplyRow(r); });
  Emp.dirty = true; if (BAG.m) BAG.m.close(); BAG.m = null;
  renderBookGrid(); refreshCartViews();
  toast(added ? `🎒 الشنطة جاهزة! اتضاف ${booksWord(added)} للسلة` : "الشنطة في السلة بالفعل ✅", "success");
});

/** باقات سريعة: كل كتب ناشر واحد للصف بضغطة (تدعم المعاينة عند إغلاق الحجز) */
function bundles(list) {
  const by = {}; list.forEach(b => (by[b.Publisher] = by[b.Publisher] || []).push(b));
  const pr = pubRank(), pubs = Object.keys(by).filter(p => by[p].length >= 2 && p !== "-").sort((a, b) => by[b].length - by[a].length || (pr[b] || 0) - (pr[a] || 0)).slice(0, 12);
  if (!pubs.length) return "";
  const open = Emp.open();
  return `<section class="mb-4"><div class="flex items-center justify-between mb-2"><h3 class="font-bold text-slate-800 text-[14px] flex items-center gap-1.5">${ic("sparkles", "text-gold-500")} ${open ? "حجز سريع بالسلسلة" : "تصفّح بالسلسلة والناشر"}</h3><span class="text-[11.5px] text-slate-400">${open ? "نسخة من كل كتاب" : "اضغط لمعاينة كتب السلسلة"}</span></div>
    <div class="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2">${pubs.map(p => { const sum = by[p].reduce((s, b) => s + n(b.Emp_Selling_Price), 0), cov = by[p].reduce((s, b) => s + n(b.Cover_Price), 0), subs = uniq(by[p].map(b => b.Subject)).slice(0, 4);
      return `<button class="min-w-0 w-full text-right rounded-2xl p-3 hero text-white active:scale-[.98] transition" data-act="${open ? "addBundle" : "previewBundle"}" data-id="${esc(p)}">
        <span class="flex items-center gap-2">${pubLogo(p) ? `<span class="w-8 h-8 rounded-lg bg-white p-0.5 shrink-0 flex items-center justify-center"><img src="${esc(pubLogo(p))}" alt="" class="max-w-full max-h-full object-contain"></span>` : ""}<span class="block font-bold text-[15px]">${esc(p)}</span></span><span class="block text-[11.5px] text-brand-200 truncate mt-0.5">${esc(subs.join(" · "))}</span>
        <span class="flex items-center justify-between mt-2"><span class="text-[12px] text-brand-100 num">${by[p].length} كتب${priceMasked() ? "" : ` · ${fmt(sum)} ج.م`}${!priceMasked() && cov > sum ? ` (وفّر ${fmt(cov - sum)})` : ""}</span><span class="w-7 h-7 rounded-lg bg-gold-400 text-brand-950 flex items-center justify-center">${ic(open ? "plus" : "eye")}</span></span></button>`; }).join("")}</div></section>`;
}
/** شريط سياق الحجز (لاصق أعلى الصفحة): يوضح للموظف دائمًا لمن يحجز الآن (الاسم + المرحلة/الصف) ويتيح التبديل بين الأبناء */
/** شارة نوع المدرسة بلون مميز (أعلى الصف) حتى يعرف ولي الأمر بالضبط لمين وإيه بيحجز */
function schoolTypeBadge(t) {
  const m = { "حكومي": ["🏫", "عربي حكومي", "bg-sky-400 text-sky-950"], "لغات": ["🌐", "لغات / تجريبي", "bg-gold-400 text-brand-950"], "أزهر": ["🕌", "أزهري", "bg-emerald-400 text-emerald-950"] }[t || ""] || ["📚", "كل أنواع المدارس", "bg-white/20 text-white"];
  return `<span class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${m[2]}">${m[0]} ${m[1]}</span>`;
}
/** لوحة «أبنائي» الموحّدة في صفحة احجز: إدارة الأفراد (إضافة/تعديل/قريب) + اختيار لمين تحجز */
function familyPanel() {
  const ks = myKids(), f = Emp.filter, ro = relOn();
  const sel = k => k.grade === f.grade && kidBen(k) === Emp.ben;
  const act = (a, icn, t, cls) => `<button type="button" class="inline-flex items-center gap-1 h-8 px-2.5 rounded-xl text-[12px] font-bold ring-1 transition active:scale-95 ${cls}" data-act="${a}">${ic(icn, "!w-3.5 !h-3.5")} ${t}</button>`;
  const card = (k, i) => { const on = sel(k), c = kidCartCount(k);
    return `<button type="button" class="relative shrink-0 w-[132px] snap-start text-right rounded-2xl p-2.5 ring-1 transition active:scale-[.97] ${on ? "bg-brand-700 text-white ring-brand-700 shadow-glow" : k.rel ? "bg-sky-50/60 ring-sky-200 text-slate-800" : "bg-white ring-slate-200 text-slate-800"}" data-act="pickKid" data-id="${i}" aria-pressed="${on}">
      ${c ? `<span class="absolute top-1.5 left-1.5 min-w-[20px] h-5 px-1 rounded-full text-[10.5px] font-bold num flex items-center justify-center ${on ? "bg-gold-400 text-brand-950" : "bg-brand-600 text-white"}">${c}</span>` : ""}
      <span class="w-10 h-10 rounded-xl flex items-center justify-center text-[22px] ${on ? "bg-white/15" : k.rel ? "bg-sky-100" : "bg-gold-50"}">${kidEmoji(k)}</span>
      <b class="block text-[13.5px] mt-1.5 truncate">${esc(kidName(k, i))}</b>
      <span class="block text-[11px] truncate ${on ? "text-brand-100" : "text-slate-500"}">${k.rel ? esc(k.rel) + " · " : ""}${esc(gradeShort(k.grade))}${k.type ? " · " + esc(k.type) : ""}</span>
      ${on ? `<span class="mt-1.5 inline-flex items-center gap-1 text-[10.5px] font-bold text-gold-300">${ic("check", "!w-3 !h-3")} بتحجز له دلوقتي</span>` : `<span class="mt-1.5 inline-block text-[10.5px] font-semibold ${k.rel ? "text-sky-700" : "text-brand-700"}">اضغط للحجز ←</span>`}</button>`; };
  if (!ks.length) return `<section class="rounded-3xl ring-1 ring-gold-200 p-4 mb-3 flex items-center gap-3" style="background:linear-gradient(135deg,#fff8e6,#fde9b0)">
      <span class="w-12 h-12 rounded-2xl bg-white/70 flex items-center justify-center text-[26px] shrink-0">👦👧</span>
      <div class="flex-1 min-w-0"><b class="block text-brand-950 text-[15px]">أبنائي</b><span class="block text-[12px] text-brand-900/75 leading-relaxed">${gTxt("سجّل أولادك مرة واحدة — أو احجز «بالصف» خطوة بخطوة", "سجّلي أولادك مرة واحدة — أو احجزي «بالصف» خطوة بخطوة")}</span></div>
      <div class="flex flex-col gap-1.5 shrink-0">${act("kidsEdit", "plus", "أبنائي", "bg-brand-700 text-white ring-brand-700")}${act("gbOpen", "graduation-cap", "بالصف", "bg-white text-brand-800 ring-brand-200")}${ro ? act("addRel", "users", "قريب", "bg-white text-sky-700 ring-sky-200") : ""}</div></section>`;
  const nk = ks.filter(k => !k.rel).length, nr = ks.length - nk;
  return `<section class="rounded-3xl bg-white ring-1 ring-slate-200 shadow-xs p-3.5 mb-3">
    <div class="flex items-center justify-between gap-2">
      <div class="flex items-center gap-2 min-w-0"><span class="w-9 h-9 rounded-xl bg-brand-50 text-brand-700 flex items-center justify-center shrink-0">${ic("users")}</span>
        <div class="min-w-0 leading-tight"><b class="block text-[15px] text-slate-900">أبنائي</b><span class="block text-[11px] text-slate-500">${nk ? nk + (nk === 1 ? " فرد" : " أفراد") : ""}${nk && nr ? " · " : ""}${nr ? nr + " قريب" : ""}</span></div></div>
      <div class="flex items-center gap-1.5 shrink-0">${act("kidsEdit", "pencil", "إدارة الأسرة", "bg-brand-700 text-white ring-brand-700")}${ro ? act("addRel", "users", "قريب", "bg-sky-50 text-sky-700 ring-sky-200") : ""}</div>
    </div>
    ${(() => { const picked = ks.some(sel); return `<div class="mt-2.5 mb-2 rounded-2xl px-3 py-1.5 flex items-center gap-2 text-white shadow-soft ${picked ? "" : "animate-pulse"}" style="animation-iteration-count:4;background:linear-gradient(90deg,#c99a2e,#e0b84a 45%,#552c83)">
      <span class="w-6 h-6 rounded-full bg-white/25 flex items-center justify-center shrink-0">${ic("users", "!w-3.5 !h-3.5")}</span>
      <b class="text-[13px] flex-1">${picked ? gTxt("بتحجز لمين؟ تقدر تبدّل من هنا", "بتحجزي لمين؟ تقدري تبدّلي من هنا") : gTxt("اختار الأول بتحجز لمين", "اختاري الأول بتحجزي لمين")}</b>
      <span class="text-[11px] font-semibold bg-white/20 rounded-full px-2 py-0.5 shrink-0">${ks.length} ${ks.length > 2 ? "أفراد" : ks.length === 2 ? "فردين" : "فرد"}</span></div>`; })()}
    <div class="flex gap-2 overflow-x-auto snap-x pb-1 -mx-1 px-1" style="scrollbar-width:none">${ks.map(card).join("")}</div>
  </section>`;
}
function ctxBar() {
  const ks = myKids(), f = Emp.filter;
  if (!Emp.open() || !f.grade) return "";
  const match = (k, strict) => k.grade === f.grade && kidBen(k) === Emp.ben && (!strict || (k.type || "") === (f.type || ""));
  let i = ks.findIndex(k => match(k, true)); if (i < 0) i = ks.findIndex(k => match(k, false));
  const cur = i >= 0 ? ks[i] : null;
  const who = cur
    ? `<span class="w-8 h-8 shrink-0 rounded-xl bg-white/15 flex items-center justify-center text-[18px]">${kidEmoji(cur)}</span>
       <div class="min-w-0 flex-1"><div class="flex items-center gap-1.5 leading-none"><span class="text-[10.5px] text-brand-200">بتحجز دلوقتي لـ</span>${schoolTypeBadge(cur.type)}</div>
       <div class="font-bold text-[14px] truncate">${esc(kidName(cur, i))}<span class="font-medium text-brand-100"> · ${esc(gradeTitle(cur.grade))}</span></div></div>`
    : `<div class="min-w-0 flex-1 text-[13px]">اختار الابن من الأسماء فوق</div>`;
  // بدون ابن مسجّل (الحجز بالصف): الشريط يوضح الصف ونوع المدرسة والشعبة
  const whoG = `<span class="w-8 h-8 shrink-0 rounded-xl bg-white/15 flex items-center justify-center">${ic("book-open", "!w-4 !h-4")}</span>
       <div class="min-w-0 flex-1"><div class="flex items-center gap-1.5 leading-none"><span class="text-[10.5px] text-brand-200">${gTxt("بتحجز دلوقتي لـ", "بتحجزي دلوقتي لـ")}</span>${schoolTypeBadge(f.type)}</div>
       <div class="font-bold text-[14px] truncate">${esc(gradeTitle(f.grade))}${f.track ? `<span class="font-medium text-brand-100"> · ${esc(f.track)}</span>` : ""}</div></div>`;
  return `<div id="ctxStick" class="hero text-white rounded-2xl px-3 py-1.5 mb-1.5 shadow-soft"><div class="flex items-center gap-2">${cur ? who : whoG}${Emp.wzManual ? `<button type="button" class="text-[12px] font-bold px-3 py-1 rounded-xl bg-gold-400 text-brand-950 shrink-0" data-act="${Emp.wzManual === "review" ? "wzBackReview" : "wzBack"}">${ic("check", "inline !w-3.5 !h-3.5")} ${Emp.wzManual === "review" ? "المراجعة" : "التالي"}</button>` : ""}<button type="button" class="${Emp.wzManual ? "hidden " : ""}text-[11.5px] font-semibold px-2.5 py-1 rounded-xl bg-white/15 shrink-0" data-act="famTop">${myKids().length > 1 ? "تبديل الابن" : "تغيير"}</button></div></div>`;
}
function gradeList() {
  const f = Emp.filter;
  const multi = !Emp.open() && Array.isArray(Emp.browseGrades) && Emp.browseGrades.length > 0;
  const list = APP.emp.books.filter(b => (multi ? Emp.browseGrades.includes(b.Grade) : b.Grade === f.grade) && typeOk(b, f.type));
  return { list, sorted: sortBooks(list) };
}
/** طرق الحجز/التصفّح: شريط فلاتر مختصر يظهر الكتب فوراً بدون حجب الكتالوج */
function bookModeTabs() {
  const open = Emp.open();
  const m = Emp.bookMode || "manual";
  const pillBtn = (id, icn, ttl, act) => `<button type="button" class="shrink-0 inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-[12.5px] font-bold ring-1 transition active:scale-95 ${m === id ? "bg-brand-700 text-white ring-brand-700 shadow-xs" : "bg-white text-slate-700 ring-slate-200 hover:bg-slate-50"}" data-act="${act}" data-id="${id}" aria-pressed="${m === id}">${ic(icn, "!w-3.5 !h-3.5")} ${ttl}</button>`;
  return `<div class="flex items-center gap-1.5 overflow-x-auto pb-1 mb-2.5" style="scrollbar-width:none">
    ${pillBtn("manual", "book-open", "كل الكتب", "bookMode")}
    ${pillBtn("bag", "shopping-bag", open ? "جهّز الشنطة" : "معاينة الشنطة", "bagOpen")}
    ${pillBtn("series", "layers", open ? "حجز بالسلسلة" : "تصفّح بالسلسلة", "bookMode")}
  </div>`;
}
on("modeChange", () => { Emp.modePick = false; renderBookGrid(); });
on("bookMode", v => { Emp.modePick = false; Emp.bookMode = v || "manual"; renderBookGrid(); });
on("browseDirect", mode => {
  const m = mode || "manual";
  let gs = Array.isArray(Emp.browseGrades) && Emp.browseGrades.length ? Emp.browseGrades.slice() : [];
  if (!gs.length) {
    const kGrades = uniq(myKids().map(k => k.grade).filter(Boolean));
    if (kGrades.length) gs = kGrades;
  }
  if (!gs.length) {
    const firstG = ((APP.emp && APP.emp.books) || []).find(b => b.Grade && typeOk(b, Emp.filter.type));
    if (firstG) gs = [firstG.Grade];
  }
  if (!gs.length) return toast("لا توجد كتب في الكتالوج حالياً", "info");
  Emp.browseGrades = gs;
  Emp.filter.grade = gs[0];
  Emp.bookMode = m === "series" ? "series" : "manual";
  Router.render();
  if (m === "bag") setTimeout(() => ACTIONS.bagOpen(), 40);
});
on("toggleBrowseGrade", g => {
  Emp.browseGrades = Array.isArray(Emp.browseGrades) ? Emp.browseGrades.slice() : [];
  const i = Emp.browseGrades.indexOf(g);
  if (i >= 0) Emp.browseGrades.splice(i, 1); else Emp.browseGrades.push(g);
  Emp._browseOpen = true; Router.render();
});
on("toggleBrowseStage", stage => {
  const r = APP.emp, cat = r.catalog || {}, stOf = {}; (cat.grades || []).forEach(g => stOf[g.label] = g.stage);
  const guess = g => stOf[g] || (/ابتدائي/.test(g) ? "المرحلة الابتدائية" : /إعدادي/.test(g) ? "المرحلة الإعدادية" : /ثانوي/.test(g) ? "المرحلة الثانوية" : /كي جي|روضة|تأسيس|KG/i.test(g) ? "رياض الأطفال" : "أخرى");
  const sGrades = uniq(r.books.filter(b => b.Grade && typeOk(b, Emp.filter.type) && guess(b.Grade) === stage).map(b => b.Grade));
  Emp.browseGrades = Array.isArray(Emp.browseGrades) ? Emp.browseGrades.slice() : [];
  const allOn = sGrades.length && sGrades.every(g => Emp.browseGrades.includes(g));
  if (allOn) Emp.browseGrades = Emp.browseGrades.filter(g => !sGrades.includes(g));
  else sGrades.forEach(g => { if (!Emp.browseGrades.includes(g)) Emp.browseGrades.push(g); });
  Emp._browseOpen = true; Router.render();
});
on("clearBrowseGrades", () => { Emp.browseGrades = []; Emp._browseOpen = true; Router.render(); });
on("openBrowseGrades", () => {
  const gs = Array.isArray(Emp.browseGrades) ? Emp.browseGrades : [];
  if (!gs.length) return toast("اختر صفاً واحداً على الأقل", "info");
  Emp.filter.grade = gs[0];
  Emp.bookMode = "manual";
  Router.render();
});
on("backBrowsePicker", () => { Emp.filter.grade = ""; Emp._browseOpen = true; Router.render(); });
on("previewBundle", pub => {
  const { list } = gradeList(), bs = list.filter(b => b.Publisher === pub);
  if (!bs.length) return;
  const sumP = bs.reduce((s, b) => s + n(b.Emp_Selling_Price), 0), covP = bs.reduce((s, b) => s + n(b.Cover_Price), 0);
  UI.open(`<div class="space-y-2.5">
    <div class="rounded-2xl bg-brand-50 ring-1 ring-brand-200 p-3 flex items-center justify-between text-xs">
      <span class="font-bold text-brand-900">${booksWord(bs.length)} · إجمالي <span class="num">${moneyTxt(sumP)}</span></span>
      ${!priceMasked() && covP > sumP ? `<span class="font-bold text-emerald-700 num">توفير ${fmt(covP - sumP)} ج.م</span>` : ""}
    </div>
    <ul class="divide-y divide-slate-100 rounded-2xl ring-1 ring-slate-200 px-3">${bs.map(b => `<li class="py-2.5 flex items-center gap-2 text-[13px]"><div class="flex-1 min-w-0"><b class="block text-slate-900 truncate">${esc(b.Book_Name)}</b><span class="text-[11.5px] text-slate-500">${esc(b.Subject || "")} · ${esc(gradeShort(b.Grade || ""))}</span></div><span class="num font-bold text-brand-800 whitespace-nowrap">${moneyTxt(b.Emp_Selling_Price)}</span></li>`).join("")}</ul>
  </div>`, { title: `سلسلة ${pub}`, sub: "معاينة الكتب والأسعار (الحجز مغلق حالياً)", footer: `<button type="button" class="btn btn-primary w-full" data-act="wlAddBundle" data-id="${esc(pub)}">${ic("bookmark")} أضف السلسلة كلها لقائمتي القادمة</button>` });
});
/** فاصل السلة بعد قائمة الكتب (أُزيل لتفادي تكرار السلة مع الشريط السفلي والعمود الجانبي) */
function cartDivider() { return ""; }
function catalogText(value) {
  return String(value || "").toLowerCase().replace(/[ً-ٰٟـ]/g, "").replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي").replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d));
}
function showBookResults(el, list) {
  if (!list.length) {
    el.innerHTML = Art.empty("books", "لا توجد كتب مطابقة", "جرّب اسم المادة أو الناشر أو امسح البحث.");
    return;
  }
  el.innerHTML = `<div class="grid gap-3 sm:grid-cols-2"></div>
    <div class="text-center mt-4"><p role="status" class="text-sm text-slate-600 mb-2"></p>
    <button type="button" class="btn btn-outline">عرض المزيد من الكتب</button></div>`;
  const grid = el.firstElementChild, more = el.lastElementChild.lastElementChild;
  let shown = 0;
  function appendBatch() {
    const batch = list.slice(shown, shown + 24);
    grid.insertAdjacentHTML("beforeend", batch.map(bookCard).join(""));
    shown += batch.length;
    more.previousElementSibling.textContent = `عرض ${fmt(shown)} من ${fmt(list.length)}`;
    if (shown === list.length) more.remove();
  }
  more.onclick = appendBatch;
  appendBatch();
}
function renderBookGrid() {
  const r = APP.emp, f = Emp.filter, el = $("#bookGrid"); if (!el) return;
  let count = 0;
  const jumps = $("#subjectJumps");
  if (jumps) jumps.style.display = f.q ? "none" : "";
  if (f.q) {
    const words = catalogText(f.q).trim().split(/\s+/);
    const list = sortBooks((f.grade ? gradeList().list : r.books.filter(b => typeOk(b, f.type))).filter(b => {
      const text = catalogText([b.Book_Name, b.Subject, b.Publisher, b.Book_ID, b.Grade, gradeTitle(b.Grade)].join(" "));
      return words.every(word => text.includes(word));
    }));
    count = list.length;
    showBookResults(el, list);
  } else if (!f.grade) {
    el.innerHTML = gradePicker();
  } else {
    const { list, sorted } = gradeList(); count = list.length;
    const multi = !Emp.open() && Array.isArray(Emp.browseGrades) && Emp.browseGrades.length > 1;
    const multiBar = !Emp.open() ? `<div class="rounded-2xl bg-slate-50 ring-1 ring-slate-200 px-3 py-2 mb-3 flex flex-wrap items-center justify-between gap-2">
      <div class="flex flex-wrap items-center gap-1.5">${(multi ? Emp.browseGrades : [f.grade]).map(g => `<span class="pill pill-brand !text-[11px]">${esc(gradeShort(g))}</span>`).join("")}</div>
      <button type="button" class="text-[12px] font-bold text-brand-700 hover:underline" data-act="backBrowsePicker">${ic("sliders-horizontal", "inline !w-3.5 !h-3.5")} تغيير المراحل / الصفوف</button>
    </div>` : "";
    const groups = []; sorted.forEach(b => { const key = multi ? `${b.Grade} · ${b.Subject}` : b.Subject; let g = groups.find(x => x.k === key); if (!g) groups.push(g = { k: key, sub: b.Subject, grade: b.Grade, items: [] }); g.items.push(b); });
    const mode = Emp.bookMode || "manual";
    el.innerHTML = !list.length ? multiBar + Art.empty("books", "لا توجد كتب لهذا الاختيار", f.type ? (curKid() ? "مفيش كتب مسجّلة لمدارس " + f.type + " في الصف ده لسه." : "جرّب «كل المدارس».") : "", f.type ? `<button class="btn btn-outline mt-4" data-act="fTypeAll">${ic("layout-grid")} اعرض كتب كل المدارس</button>` : "")
      : multiBar + (Emp.wzManual ? "" : bookModeTabs()) + (mode === "series" ? bundles(list) : groups.map(g => `<section class="mb-5 scroll-mt-48" id="sub_${esc(g.k)}"><div class="subj-head sticky z-[19] mb-2.5 flex items-center gap-2 rounded-2xl px-2 py-1.5 ring-1 shadow-sm" style="top:var(--subjTop,8.5rem);--tc:${g.sub === "__p" ? "#f59e0b" : toneOf(g.sub)[0]};background:linear-gradient(to left,color-mix(in srgb,var(--tc) 18%,#fff) 0%,#fff 80%);--tw-ring-color:color-mix(in srgb,var(--tc) 30%,#fff)">
          <span class="w-7 h-7 rounded-full flex items-center justify-center text-white shrink-0 shadow-soft" style="background:var(--tc)">${ic("book-open", "!w-3.5 !h-3.5")}</span><h3 class="font-display font-bold text-slate-900 text-[14.5px] flex-1 min-w-0 truncate">${g.sub === "__p" ? "قريباً (جاري التسعير)" : esc(g.sub)}<span class="font-sans font-semibold text-[12px] text-slate-500"> — ${esc(gradeShort(g.grade || Emp.filter.grade || ""))}</span></h3><span class="text-[12px] text-slate-400 num">${g.items.length}</span>
          ${g.sub !== "__p" && subjRank(g.sub) < 8 ? `<span class="text-[10.5px] font-bold text-brand-600 bg-brand-50 rounded-full px-2 py-0.5">مادة أساسية</span>` : ""}</div>
        <div class="grid gap-3 sm:grid-cols-2">${g.items.map(bookCard).join("")}</div></section>`).join("") + `<div id="nextKid">${nextKidCard()}</div>`) + `<div class="h-16 lg:h-4"></div>`;
  }
  const bc = $("#bookCount"); if (bc) bc.textContent = count ? count + " كتاب" : "";
  // اسم المادة يثبت تحت شريط البحث اللاصق مباشرة
  const fixTop = () => { const st = $("#bkSticky"); if (st) el.style.setProperty("--subjTop", (64 + st.offsetHeight) + "px"); };
  fixTop(); requestAnimationFrame(fixTop);
}
Router.add("/e/books", view => {
  const r = APP.emp, f = Emp.filter;
  if (!r.activePhase) { view.innerHTML = Art.empty("calendar", "لا توجد مرحلة حجز", "سيظهر الكتالوج عند فتح مرحلة حجز جديدة."); return; }
  if (!Emp.open() && !f.grade && !f.q) { view.innerHTML = betweenView(); return; }
  const types = (r.catalog || {}).schoolTypes || [];
  const subs = f.grade ? uniq(sortBooks(gradeList().list).map(b => b.Subject)) : [];
  const [c1, c2] = toneOf(f.grade || "x");
  view.innerHTML = `
  <div class="lg:grid lg:grid-cols-[1fr_380px] lg:gap-6 items-start">
    <div>
      ${!Emp.open() ? (() => { const psi = phaseStatusInfo(r.activePhase), carry = carryNotice(r.activePhase); const cls = psi.tone === "sky" ? "bg-sky-50 ring-sky-200 text-sky-950" : psi.tone === "slate" ? "bg-slate-100 ring-slate-200 text-slate-800" : "bg-amber-50 ring-amber-200 text-amber-950"; const icCls = psi.tone === "sky" ? "text-sky-600" : psi.tone === "slate" ? "text-slate-600" : "text-amber-600"; return `<div class="rounded-2xl ${cls} ring-1 p-4 mb-4 space-y-2.5 text-sm"><div class="flex items-start gap-3">${ic(psi.icon, "text-lg mt-0.5 shrink-0 " + icCls)}<div class="flex-1 min-w-0"><b class="block text-[14.5px] leading-snug">${esc(psi.title)}</b><div class="text-[12.5px] opacity-85 mt-0.5 leading-relaxed">${esc(psi.sub)}</div></div></div>${carry ? `<div class="rounded-xl bg-white/80 ring-1 ring-black/5 px-3 py-2 text-[12.5px] flex flex-wrap items-center justify-between gap-2"><span class="flex items-center gap-2 font-semibold">${ic("arrow-left-right", "shrink-0 " + icCls)}<span>${esc(carry.text)}</span></span><a href="#/e/orders" class="font-bold underline shrink-0">عرض حجوزاتي ←</a></div>` : ""}</div>`; })() : ""}
      ${Emp.wzManual ? "" : Emp.open() ? familyPanel() : ""}
      ${f.grade ? `<div class="rounded-3xl p-4 mb-3 text-white relative overflow-hidden" style="background:linear-gradient(135deg,#552c83,#2e1650)">
        <span class="absolute -left-6 -top-8 w-32 h-32 rounded-full bg-white/5"></span>
        <div class="flex items-center gap-3 relative"><span class="w-12 h-12 rounded-2xl bg-gold-400 text-brand-950 flex items-center justify-center text-2xl shrink-0">${ic("graduation-cap")}</span>
          <div class="flex-1 min-w-0"><div class="text-[12px] text-brand-200">${(() => { const i = myKids().findIndex(k => k.grade === f.grade && (k.type || "") === (f.type || "") && kidBen(k) === Emp.ben); return i >= 0 && Emp.open() ? "كتب " + esc(kidName(myKids()[i], i)) + " " + kidEmoji(myKids()[i]) : "كتب"; })()}</div><div class="font-display font-bold text-[15px] leading-tight">${esc(gradeTitle(f.grade))}</div></div>
          <button class="btn btn-sm !bg-white/15 !text-white !ring-white/20" data-act="fGrade" data-id="">${ic("arrow-left-right")} تغيير</button></div>
        <div class="seg mt-3 !bg-white/10" style="grid-template-columns:repeat(${types.length + 1},1fr)">${[["", "كل المدارس"], ...types.map(t => [t, t])].map(t => `<button data-act="fType" data-id="${esc(t[0])}" aria-pressed="${f.type === t[0]}" class="!text-[13px] ${f.type === t[0] ? "" : curKid() ? "!text-white/45" : "!text-white/85"}">${f.type === t[0] && curKid() ? ic("lock", "inline !w-3 !h-3 -mt-0.5 ml-0.5") : ""}${esc(t[1])}</button>`).join("")}</div>${gradeTracks(f.grade).length ? `<div class="flex gap-1.5 overflow-x-auto mt-2 pb-0.5">${[["", "كل الشعب"], ...gradeTracks(f.grade).map(t => [t, t])].map(t => `<button data-act="fTrack" data-id="${esc(t[0])}" class="shrink-0 rounded-full px-3 h-8 text-[12px] font-bold ring-1 ${(f.track || "") === t[0] ? "bg-gold-400 text-brand-950 ring-gold-400" : "bg-white/10 text-white ring-white/25"}">${esc(t[1])}</button>`).join("")}</div>` : ""}</div>` : ""}
      <div id="bkSticky" class="sticky top-16 z-20 -mx-4 px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0 pt-1 pb-1.5 bg-slate-50/90 backdrop-blur-xl">
        ${ctxBar()}
        ${Emp.open() ? "" : `<div class="text-[12px] text-slate-500 mb-1">${ic("info", "inline -mt-0.5 !w-3.5 !h-3.5")} تصفّح للعلم بس — الأسعار ممكن تتغير والحجز هيتفتح مع المرحلة الجديدة</div>`}
        <div class="input-icon ${Emp.open() ? "" : "hidden"}">${ic("search")}<input class="input !rounded-2xl shadow-soft !ring-slate-200/80" style="height:2.5rem" placeholder="${f.grade ? "ابحث في كتب " + esc(gradeShort(f.grade)) : "ابحث باسم الكتاب أو الناشر أو المادة"}" value="${esc(f.q)}" data-input="bookSearch" type="search"></div>
        ${relOn() && Emp.open() && Emp.ben && !myKids().some(k => kidBen(k) === Emp.ben) ? `<div class="mt-1.5 rounded-xl bg-sky-50 ring-1 ring-sky-200 text-sky-800 text-[12px] px-3 py-1.5 flex items-center gap-2">${ic("users")} تحجز الآن لـ <b>${esc(Emp.ben)}</b><button class="mr-auto text-sky-700 underline" data-act="pickBen" data-id="">رجوع لأبنائي</button></div>` : ""}
        ${subs.length > 1 ? `<div id="subjectJumps" class="scroll-x mt-1.5">${subs.map(x => `<button class="chip !h-8 !text-xs" data-act="jumpSubj" data-id="${esc(x)}">${esc(x)}</button>`).join("")}</div>` : ""}
        ${!f.grade && types.length && !Emp.open() ? `<div class="scroll-x mt-1.5"><span class="text-[12px] font-semibold text-slate-500 shrink-0 self-center">نوع المدرسة:</span>${[["", "الكل"], ...types.map(t => [t, t])].map(t => `<button class="chip !h-8 !text-xs" data-act="fType" data-id="${esc(t[0])}" aria-pressed="${f.type === t[0]}">${esc(t[1])}</button>`).join("")}</div>` : ""}
      </div>
      <div class="flex items-center justify-between mb-2"><span id="bookCount" class="text-sm text-slate-500"></span>${Emp.open() ? `<span class="text-xs text-slate-400">أقصى ${fmt(r.settings.MAX_QTY_PER_BOOK || 3)} من نفس الكتاب</span>` : ""}</div>
      <div id="bookGrid"></div>
    </div>
    <aside class="hidden lg:block sticky top-24">
      <section class="card">
        <div class="flex items-center justify-between px-5 pt-5 pb-3 border-b border-slate-100"><h2 class="card-title">${ic("shopping-cart", "text-brand-600")} سلة الكتب</h2><span class="pill pill-brand"><span id="cartCount">0</span> كتاب</span></div>
        <div class="cart-body px-5 py-4 max-h-[calc(100dvh-12rem)] overflow-y-auto"></div>
      </section>
    </aside>
  </div>
  <div id="cartBar" class="lg:hidden fixed inset-x-3 bottom-[calc(4.6rem+env(safe-area-inset-bottom))] md:bottom-4 z-30 hidden animate-pop-in"></div>`;
  renderBookGrid(); refreshCartViews();
});
on("bookSearch", v => { Emp.filter.q = v.trim(); renderBookGrid(); });
on("fGrade", v => { Emp.filter.grade = v; Emp.filter.track = ""; Emp.filter.q = ""; Shell.rerender(); scrollTo({ top: 0 }); });
/** الابن المسجّل اللي بنحجز له دلوقتي (لو موجود) */
const curKid = () => { const ks = myKids(), f = Emp.filter; const i = ks.findIndex(k => k.grade === f.grade && kidBen(k) === Emp.ben); return i >= 0 ? { k: ks[i], i } : null; };
/** نوع المدرسة/الشعبة مقفولين على بيانات الابن المسجّلة — التغيير من «تغيير» أو تعديل بياناته */
function lockedKidMsg(what) {
  const c = curKid(); if (!c) return false;
  const nm = kidName(c.k, c.i), cur = what === "type" ? (c.k.type ? "مدارس " + c.k.type : "كل المدارس") : (c.k.track || "بدون شعبة");
  const m = UI.open(`<div class="text-center px-1"><div class="mx-auto w-14 h-14 rounded-2xl bg-brand-50 text-brand-700 flex items-center justify-center">${ic("lock", "!w-6 !h-6")}</div>
    <p class="text-[14px] text-slate-700 mt-3 leading-relaxed">${esc(nm)} متسجّل ${what === "type" ? "في" : "شعبة"} <b class="text-brand-800">${esc(cur)}</b>،<br>والكتب معروضة على أساس بياناته.</p>
    <p class="text-[12.5px] text-slate-500 mt-2">${gTxt("لو عاوز تغيّر", "لو عاوزة تغيّري")} ${what === "type" ? "نوع المدرسة" : "الشعبة"}، ${gTxt("عدّل", "عدّلي")} بياناته الأول عشان الحجز يفضل مظبوط.</p></div>`,
    { title: what === "type" ? "نوع المدرسة محدد" : "الشعبة محددة", footer: `<div class="grid grid-cols-2 gap-2"><button class="btn btn-primary" data-lock-edit>${ic("pencil")} تعديل بياناته</button><button class="btn btn-outline" data-close>تمام</button></div>` });
  const b = m.root.querySelector("[data-lock-edit]"); if (b) b.onclick = () => { m.close(); setTimeout(() => kidsEditor(false, { kid: c.k }), 250); };
  return true;
}
on("fTypeAll", () => { Emp.filter.type = ""; Shell.rerender(); });
on("fType", v => { if (curKid() && (v || "") !== (Emp.filter.type || "") && lockedKidMsg("type")) return; Emp.filter.type = v; Shell.rerender(); });
on("fTrack", v => { if (curKid() && (v || "") !== (Emp.filter.track || "") && lockedKidMsg("track")) return; Emp.filter.track = v; Shell.rerender(); });
on("jumpSubj", v => { const el = document.getElementById("sub_" + v); if (el) el.scrollIntoView({ behavior: "smooth", block: "start" }); });
on("addBundle", async pub => {
  const list = gradeList().list.filter(b => b.Publisher === pub);
  const add = list.filter(b => !APP.cart[ck(b.Book_ID, Emp.ben)]);
  if (!add.length) return toast("كل كتب " + pub + " في السلة بالفعل ✅", "info");
  const sum = add.reduce((s, b) => s + n(b.Emp_Selling_Price), 0);
  if (!await UI.confirm({ title: "إضافة سلسلة " + pub, message: `${add.map(b => "• " + b.Subject + (b.Book_Part ? " (" + b.Book_Part + ")" : "")).join("\n")}\n\n${add.length} كتب${priceMasked() ? "" : ` بإجمالي ${fmt(sum)} ج.م`}`, ok: "أضف للسلة", icon: "sparkles" })) return;
  add.forEach(b => { APP.cart[ck(b.Book_ID, Emp.ben)] = 1; });
  Emp.dirty = true; renderBookGrid(); refreshCartViews(); toast(`اتضاف ${add.length} كتب للسلة 🛒`, "success");
});

on("pickBen", v => { Emp.ben = v; Shell.rerender(); });
on("addBen", () => ACTIONS.addRel());
/** ترتيب الصفوف كما في الكتالوج (تأسيس ← كي جي ← ابتدائي ← إعدادي ← ثانوي) */
function gradeOrder() { const o = {}; ((APP.emp && APP.emp.catalog && APP.emp.catalog.grades) || []).forEach((g, i) => { o[g.label] = i; }); return o; }
function cartChanged(id) {
  Emp.dirty = true;
  const b = APP.emp.books.find(x => x.Book_ID === bk(id));
  const card = $("#bk_" + CSS.escape(bk(id)));
  if (card && b) card.outerHTML = bookCard(b);
  refreshCartViews();
  if (Router.current === "/e/wiz" && WZ.step === "review") Shell.rerender();
}
const keyFor = id => String(id).includes("|") ? id : ck(id, Emp.ben);
on("cartInc", id => {
  id = keyFor(id);
  const mx = n(APP.emp.settings.MAX_QTY_PER_BOOK) || 3;
  if ((APP.cart[id] || 0) >= mx) return toast("أقصى عدد من نفس الكتاب " + mx, "warning");
  if (!Object.keys(APP.cart).length && !Emp.activeItems().length) toast("اتضاف للسلة 🛒 كمّل اختيار باقي الكتب", "info");
  APP.cart[id] = (APP.cart[id] || 0) + 1;
  if (navigator.vibrate) navigator.vibrate(8);
  cartChanged(id);
});
on("cartDec", id => { id = keyFor(id); APP.cart[id] = (APP.cart[id] || 0) - 1; if (APP.cart[id] <= 0) delete APP.cart[id]; cartChanged(id); });
on("planMethod", v => { APP.plan.method = v; Emp.dirty = true; refreshCartViews(); });
on("planDownType", v => { APP.plan.downType = v; if (v === "FIRST_FIXED" && !(n(APP.plan.down) > 0)) APP.plan.down = Math.ceil(Emp.totals().net / 2) || ""; Emp.dirty = true; refreshCartViews(); });
on("planDown", v => { APP.plan.down = v; Emp.dirty = true; const pc = Emp.planCalc(Emp.totals().net), html = planPreview(pc); $$(".plan-preview").forEach(el => el.innerHTML = html); $$('.cart-body [data-act="submitRes"], .wiz-pay [data-act="submitRes"]').forEach(b => { b.disabled = !pc.ok; }); });
Router.add("/e/cart", view => {
  if (!APP.emp.activePhase) { view.innerHTML = Art.empty("cart", "السلة فاضية", "اختار كتب أولادك من «احجز» 😊", `<a href="#/e/books" class="btn btn-primary btn-sm mt-4">${ic("library")} ابدأ الحجز</a>`); return; }
  const t = Emp.totals();
  view.innerHTML = `<div class="max-w-xl lg:max-w-4xl mx-auto"><div id="cartHead" class="sticky top-16 z-30 -mx-4 px-4 lg:mx-0 lg:px-0 pt-1 bg-slate-50/95 backdrop-blur">${UI.pageHead(`${ic("shopping-cart", "text-brand-600")} سلة الكتب`, t.count ? booksWord(t.count) + " · " + esc(APP.emp.activePhase.Phase_Name) : esc(APP.emp.activePhase.Phase_Name), `<a href="#/e/books" class="btn btn-outline btn-sm">${ic("plus")} أضف كتب</a>`)}</div>
    <section class="card card-pad"><div class="cart-body"></div></section></div>`;
  refreshCartViews();
  const ch = $("#cartHead"); if (ch) document.documentElement.style.setProperty("--cartHead", ch.offsetHeight + "px");
});
on("cartStep", v => {
  if (v === "list" && Router.current === "/e/wiz") { Emp.cartStep = "pay"; return wzGo("review"); }
  if (v === "confirm" && APP.plan.method === "INSTALLMENT" && !Emp.planCalc(Emp.totals().net).ok) return toast("راجع قيمة القسط الأول", "warning");
  Emp.cartStep = v; refreshCartViews(); const c = document.querySelector(".cart-body,.wiz-pay"); if (c && c.scrollIntoView) c.scrollIntoView({ block: "start", behavior: "smooth" });
});
on("cartLater", async () => {
  if (Emp.dirty) await call("SAVE_CART_DRAFT", { phaseId: APP.phaseId, cart: APP.cart }).catch(() => {});
  if (Emp._cartSheet) { Emp._cartSheet.close(); Emp._cartSheet = null; }
  Emp.cartStep = "list"; toast(gTxt("اتحفظت سلتك مؤقتاً 🕒 — ارجع أكّد قبل قفل الحجز عشان يتحسب وقت حجزك", "اتحفظت سلتك مؤقتاً 🕒 — ارجعي أكّدي قبل قفل الحجز عشان يتحسب وقت حجزك"), "info");
  Router.go("/e/home");
});
on("cartDelete", () => { const had = Emp.activeItems().length > 0;
  if (had && ACTIONS.empCancel) return ACTIONS.empCancel(); return ACTIONS.discardDraft && ACTIONS.discardDraft(); });
on("openCart", () => { if (!APP.emp || !APP.emp.activePhase) return; Emp.cartStep = "list"; if (window.innerWidth < 1024 && !window.__forceSheet) return Router.go("/e/cart");
  const m = UI.open(`<div class="cart-body"></div>`, { title: "سلة الكتب", sub: APP.emp.activePhase.Phase_Name, onClose: () => { Emp._cartSheet = null; refreshCartViews(); } });
  Emp._cartSheet = m;
  m.body.querySelector(".cart-body").innerHTML = cartHTML();
});
/** تجميع بنود الحجز حسب الابن (بالصف المسجَّل في «أبنائي») أو القريب، مع إجمالي كل مجموعة */
function resGroups(lines) {
  const ks = myKids(), go = gradeOrder(), map = {};
  lines.forEach(l => {
    const key = l.ben ? "ben:" + l.ben : "g:" + (l.grade || "");
    const g = map[key] || (map[key] = { key, lines: [], count: 0, net: 0, cover: 0, unpriced: 0 });
    g.lines.push(l); g.count += l.qty; g.net += l.qty * n(l.price); g.cover += l.qty * n(l.cover);
    if (!n(l.price)) g.unpriced += l.qty;
  });
  Object.values(map).forEach(g => {
    if (g.key.startsWith("ben:")) { const b = g.key.slice(4), ri = ks.findIndex(k => kidBen(k) === b), rk = ks[ri], isOwn = (rk && !rk.rel) || / — (?:ابن|ابنة|بنت)$/.test(b);
      g.title = rk ? (rk.rel ? rk.name + " (" + rk.rel + ")" : kidName(rk, ri)) : b.replace(/ — (?:ابن|ابنة|بنت)$/, "");
      g.emoji = rk ? kidEmoji(rk) : (isOwn ? "📚" : "🧒");
      g.sub = rk ? gradeTitle(rk.grade) : (isOwn ? gradeTitle((g.lines[0] || {}).grade || "") : "قريب");
      g.ord = rk ? (rk.rel ? 500 + ri : ri) : (isOwn ? 100 : 900); return; }
    const grade = g.key.slice(2), kids = ks.map((k, i) => ({ k, i })).filter(x => x.k.grade === grade && !x.k.rel);
    g.title = kids.length ? kids.map(x => kidName(x.k, x.i)).join(" و") : gradeTitle(grade) || "كتب أخرى";
    g.emoji = kids.length ? kidEmoji(kids[0].k) : "📚"; g.sub = kids.length ? gradeTitle(grade) : ""; g.ord = kids.length ? kids[0].i : 100 + (go[grade] ?? 99);
  });
  return Object.values(map).sort((a, b) => a.ord - b.ord);
}
const cartLines = () => { const bm = Emp.bookMap(); return Object.keys(APP.cart).map(k => { const b = bm[bk(k)] || {}; return { key: k, code: bk(k), name: b.Book_Name || bk(k), subject: b.Subject || "", grade: b.Grade, ben: bn(k), qty: APP.cart[k], cover: b.Cover_Price, price: b.Emp_Selling_Price }; }); };
/** محتوى صفحة تأكيد الحجز: كتب كل ابن وصفه ثم الإجمالي وخطة السداد */
function resSummaryHTML(lines, opts) {
  const gs = resGroups(lines), cnt = lines.reduce((a, l) => a + l.qty, 0), net = gs.reduce((a, g) => a + g.net, 0), cover = gs.reduce((a, g) => a + g.cover, 0), pc = Emp.planCalc(net), p = APP.plan;
  const ps = cartPriceStats(lines);
  const resId = opts.resId || ((Emp.header && Emp.header()) || {}).Res_ID || "";
  const phaseName = ((APP.emp || {}).activePhase || {}).Phase_Name || "";
  const kidsLbl = gs.length === 1 ? "فرد واحد" : gs.length === 2 ? "فردين" : gs.length + " أفراد";
  return `<div class="text-center"><div class="w-14 h-14 mx-auto rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center text-3xl animate-pop-in">${ic("circle-check", "!w-8 !h-8")}</div>
    <h3 class="text-lg font-bold text-slate-900 mt-2.5">${esc(opts.title)}</h3>
    ${opts.msg ? `<p class="text-[12.5px] text-slate-500 mt-1">${esc(opts.msg)}</p>` : ""}
    <div class="mt-2.5 flex flex-wrap items-center justify-center gap-1.5 text-[11.5px]">
      ${resId ? `<span class="pill pill-brand num">${esc(resId)}</span>` : ""}
      ${phaseName ? `<span class="pill pill-gray">${esc(phaseName)}</span>` : ""}
      <span class="pill pill-green">${kidsLbl} · ${booksWord(cnt)}</span>
    </div></div>
  ${opts.compact ? `<ul class="mt-3.5 rounded-2xl ring-1 ring-slate-200 divide-y divide-slate-100 bg-white">${gs.map(g => `<li class="flex items-center gap-2.5 px-3.5 py-2.5"><span class="text-[20px] leading-none">${g.emoji}</span><span class="flex-1 min-w-0"><b class="block text-[13.5px] text-slate-900 truncate">${esc(g.title)}</b>${g.sub ? `<span class="block text-[11px] text-brand-700">${esc(g.sub)}</span>` : ""}</span><span class="text-left shrink-0"><b class="block text-[13px] text-brand-800 num">${groupPriceHTML(g)}</b><span class="text-[11px] text-slate-500">${booksWord(g.count)}</span></span></li>`).join("")}</ul>` : ""}
  <div class="space-y-2.5 mt-3.5 ${opts.compact ? "hidden" : ""}">${gs.map(g => `<section class="rounded-2xl ring-1 ring-slate-200 overflow-hidden">
      <div class="flex items-center gap-2.5 px-3.5 py-2 bg-brand-50/60"><span class="text-[22px] leading-none">${g.emoji}</span>
        <div class="flex-1 min-w-0"><div class="font-bold text-[13.5px] text-slate-900 truncate">${esc(g.title)}</div>${g.sub ? `<div class="text-[11.5px] text-brand-700 font-semibold">${esc(g.sub)}</div>` : ""}</div>
        <div class="text-left shrink-0"><div class="font-bold text-[13px] text-brand-800 num">${groupPriceHTML(g)}</div><div class="text-[11px] text-slate-500">${booksWord(g.count)}</div></div></div>
      <ul class="divide-y divide-slate-100">${g.lines.map(l => `<li class="flex items-center gap-2 px-3.5 py-2 text-[12.5px]"><span class="flex-1 min-w-0 leading-snug text-slate-700">${esc(typeof bookLbl === "function" ? bookLbl(Emp.bookMap()[l.code], l.name) : l.name)}</span>${l.qty > 1 ? `<span class="text-slate-400 num">×${l.qty}</span>` : ""}<span class="num font-semibold text-slate-800 text-left whitespace-nowrap">${lineAmt(l)}</span></li>`).join("")}</ul></section>`).join("")}</div>
  <div class="rounded-2xl bg-slate-50 p-3.5 mt-3 space-y-1.5 text-[13px]">
    ${ps.allUnpriced ? `<div class="text-[12px] text-amber-800 bg-amber-50 ring-1 ring-amber-200 rounded-lg px-2.5 py-2 leading-relaxed">الكتب المحجوزة (${booksWord(cnt)}) جاري تسعيرها حالياً — سيُثبَّت السعر بخصم العاملين فور التوريد وتصلك الفاتورة النهائية.</div>` : `
    <div class="flex justify-between text-slate-500"><span>${ps.hasMixed ? `المسعّر (${booksWord(ps.pricedQty)}) قبل الخصم` : `${booksWord(cnt)} قبل الخصم`}</span><span class="line-through num">${moneyTxt(cover)}</span></div>
    <div class="flex justify-between text-emerald-600 font-semibold"><span>${ps.hasMixed ? "توفيرك في المسعّر" : "توفيرك"}</span><span class="num">${moneyTxt(cover - net)}</span></div>
    ${ps.hasMixed ? `<div class="text-[11.5px] text-amber-800 bg-amber-50 ring-1 ring-amber-200 rounded-lg px-2.5 py-2 leading-relaxed">+ <b>${booksWord(ps.unpricedQty)}</b> جاري تسعيرها حالياً — ستُضاف للإجمالي وخطة الأقساط تلقائياً بخصم العاملين عند التوريد.</div>` : ""}`}
    <div class="flex justify-between items-baseline pt-1.5 border-t border-slate-200"><b class="text-slate-900">${ps.hasMixed ? "إجمالي المسعّر حالياً" : "الإجمالي"}</b><span class="text-xl font-bold text-brand-800 num">${ps.allUnpriced ? `<span class="text-[15px] text-amber-700">جاري التسعير</span>` : money(net)}</span></div>
    ${ps.allUnpriced || priceMasked() ? `<div class="flex justify-between text-[12px] text-slate-600 pt-1"><span>السداد المختار</span><b>${esc(payLabel())}${p.method === "INSTALLMENT" ? " · من غير مقدم" : ""}</b></div>`
      : p.method === "INSTALLMENT" ? pc.rows.map((r, i) => `<div class="flex justify-between gap-2 text-[12px] text-slate-600 ${i ? "" : "pt-1"}"><span>${r.label} <span class="text-slate-400">· ${esc(r.when)}</span></span><b class="num whitespace-nowrap">${moneyTxt(r2(r.amount + r.old))}</b></div>`).join("") + (pc.merge ? `<div class="text-[11.5px] text-sky-800">شامل ${fmt(pc.merge.old)} ج.م باقي من مرحلة سابقة</div>` : "")
      : `<div class="flex justify-between text-[12px] text-slate-600 pt-1"><span>السداد</span><b>${esc(Doc.methodAr(p.method))} عند الاستلام</b></div>`}
  </div>
  <div class="mt-3 rounded-2xl bg-brand-50 text-brand-900 text-[12px] p-3 flex gap-2">${ic("info", "mt-0.5 shrink-0")}<span>يمكنك تعديل حجزك في أي وقت حتى إغلاق المرحلة، وسيصلك إشعار فور تجهيز الكتب للاستلام.</span></div>`;
}
let _submittingRes = false;
on("submitRes", async () => {
  if (_submittingRes) return;
  const items = Object.keys(APP.cart).map(id => ({ bookId: bk(id), beneficiary: bn(id), qty: APP.cart[id] }));
  const t = Emp.totals(), pc = Emp.planCalc(t.net);
  if (APP.plan.method === "INSTALLMENT" && items.length && !pc.ok) return toast(pc.err, "warning");
  if (!items.length && !(await UI.confirm({ title: "إلغاء الحجز", message: "الاستمارة فارغة، وسيتم إلغاء حجزك في هذه المرحلة بالكامل. متابعة؟", tone: "danger", ok: "إلغاء الحجز" }))) return;
  _submittingRes = true;
  let r;
  try {
    // R02: نرسل نسخة الحجز التي بُنيت عليها السلة + معرّف ثابت لهذه المحاولة (الإعادة التلقائية تستخدم نفس الحمولة)
    const _h = (APP.emp.myReservations || []).find(x => x.Phase_ID === APP.phaseId) || null;
    r = await call("SUBMIT_OR_UPDATE_RESERVATION", { baseRev: _h ? String(_h.Last_Modified_At || "") : "", opId: Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10), phaseId: APP.phaseId, items, paymentMethod: APP.plan.method, paymentChannel: payChannel(), downPaymentType: pc.type === "FIRST_FIXED" ? "FIRST_FIXED" : "EQUAL", downPaymentInput: pc.type === "FIRST_FIXED" ? r2(APP.plan.down) : 0, installmentCount: 2 }, { block: true });
  } finally { _submittingRes = false; }
  if (!r.success) return toast(r.message, "danger");
  if (r.queued) { if (Emp._cartSheet) { Emp._cartSheet.close(); Emp._cartSheet = null; } return UI.open(`<div class="text-center py-4"><div class="text-4xl">${r.busy ? "⏳" : "📴"}</div><h3 class="text-xl font-bold mt-3">حجزك اتحفظ على موبايلك</h3><p class="text-sm text-slate-600 mt-1">${esc(r.message)} — هيوصلك تأكيد أول ما يتبعت. ما تمسحش التطبيق لحد ما يتبعت 🙏</p></div>`, { footer: `<button data-close class="btn btn-primary w-full">تمام</button>` }); }
  Emp.dirty = false; Emp.cartStep = "list";
  if (Emp._cartSheet) { Emp._cartSheet.close(); Emp._cartSheet = null; }
  if (Router.current === "/e/cart" || Router.current === "/e/wiz") Router.go("/e/home");
  (r.warnings || []).forEach(w => toast(w, "warning"));
  await Emp.load();
  if (!items.length) { UI.open(`<div class="text-center py-4"><div class="text-4xl">🗑️</div><h3 class="text-xl font-bold mt-3">تم إلغاء الحجز</h3><p class="text-sm text-slate-600 mt-1">ولا يهمك — شكراً إنك كنت معانا، والمبادرة مستنياك في أي وقت 🌷</p><p class="text-sm text-slate-500 mt-2">${esc(r.message || "")}</p></div>`, { footer: `<button data-close class="btn btn-primary w-full">تم</button>` }); return; }
  UI.open(resSummaryHTML(cartLines(), { title: "مبروك! تم تسجيل حجزك بنجاح", msg: r.message, resId: r.resId, compact: true }), { title: "تأكيد الحجز",
    footer: `<div class="grid grid-cols-2 gap-2 mb-2"><button data-act="printRes" class="btn btn-outline">${ic("download")} صورة / PDF</button><button data-act="shareWa" class="btn btn-success">${ic("message-circle")} أرسله واتساب</button></div><div class="grid grid-cols-2 gap-2"><button data-close class="btn btn-primary" style="font-size:15.5px;font-weight:700">${ic("check")} إنهاء الحجز</button><a href="#/e/orders" data-act="goClose" data-id="/e/orders" class="btn btn-outline">متابعة حجوزاتي</a></div>` });
  wzClear(); Emp.wzManual = false;
});

// ============================================================ معالج الحجز خطوة بخطوة
// العائلة ← حجز كل فرد (الأشهر / سلسلة / بنفسي) ← المراجعة ← السداد ← الحفظ والمشاركة
const WZ_KEY = () => (APP.user?._proxy ? "wb_proxy_wz_" + APP.phaseId + "_" : "wb_wz_") + (APP.user && APP.user.empId);
const WZ = { step: "family", i: 0, sel: null, temp: [], mode: {}, pub: {}, later: {}, noBooks: {}, done: {}, guide: {}, guideStep: 0, forceGuide: false };
const wzSave = () => { try { localStorage.setItem(WZ_KEY(), JSON.stringify({ step: WZ.step, i: WZ.i, sel: WZ.sel, temp: WZ.temp, mode: WZ.mode, pub: WZ.pub, later: WZ.later, noBooks: WZ.noBooks, done: WZ.done, guide: WZ.guide })); } catch (_) {} };
const wzLoad = () => { try { const o = JSON.parse(localStorage.getItem(WZ_KEY())); if (o) Object.assign(WZ, o); return !!o; } catch (_) { return false; } };
const wzClear = () => { Object.assign(WZ, { step: "family", i: 0, sel: null, temp: [], mode: {}, pub: {}, later: {}, noBooks: {}, done: {}, guide: {}, guideStep: 0, forceGuide: false }); try { localStorage.removeItem(WZ_KEY()); } catch (_) {} };
/** أفراد الرحلة: المختارون من «أبنائي وأقاربي» + صفوف أُضيفت بدون تسجيل */
function wzMembers() { const ks = myKids(), sel = WZ.sel || ks.map((_, i) => i); return sel.filter(i => ks[i]).map(i => Object.assign({ _ix: i }, ks[i])).concat(WZ.temp.map(t => Object.assign({ _temp: true }, t))); }
/** حالة كل فرد (اتحجز/مؤجل/مش محتاج) بمفتاح ثابت للفرد نفسه — لا تتلخبط لو اتغير ترتيب الأفراد أو اتضاف/اتشال حد */
const wzKey = m => !m ? "" : m._temp ? "g:" + m.grade + "|" + (m.type || "") + "|" + (m.track || "") : (kidBen(m) || "k:" + m.grade + "|" + (m.name || "") + "|" + (m.gender || ""));
const wzSt = (kind, idx) => !!(WZ[kind] || {})[wzKey(wzMembers()[+idx])];
const wzSet = (kind, idx, on) => { const k = wzKey(wzMembers()[+idx]); if (!k) return; WZ[kind] = WZ[kind] || {}; if (on) WZ[kind][k] = true; else delete WZ[kind][k]; };
const wzName = (m, i) => m._temp ? gradeTitle(m.grade) : kidName(m, m._ix);
function wzFocus(m) { Emp.filter.grade = m.grade; Emp.filter.type = m.type || ""; Emp.filter.track = m.track || ""; Emp.filter.q = ""; Emp.ben = kidBen(m); if (Emp.ben && !Emp.bens.includes(Emp.ben)) Emp.bens.push(Emp.ben); }
const wzGo = (step, i) => { WZ.step = step; if (i !== undefined) WZ.i = i; wzSave(); if (Router.current !== "/e/wiz") Router.go("/e/wiz"); else Shell.rerender(); scrollTo({ top: 0 }); };

function bagProgHTML() {
  const _ex = bagExcluded(), nSub = (BAG.rows || []).filter(r => !_ex[r.s] || r.on).length; if (!nSub) return "";
  const nOn = BAG.rows.filter(r => r.on).length;
  const copies = BAG.rows.reduce((a, r) => a + Object.keys(r.sel).reduce((b, id) => b + r.sel[id], 0), 0);
  const pct = Math.round(nOn / nSub * 100);
  return `<div class="mt-2 pt-2 border-t border-white/15">
    <div class="flex items-center justify-between text-[11.5px] text-brand-100 mb-1"><span>تم اختيار <b class="num text-white">${nOn}</b> من <span class="num">${nSub}</span> مادة</span><span>${copies ? `<b class="num text-gold-300">${copies}</b> نسخة` : ""}</span></div>
    <div class="h-1.5 rounded-full bg-white/15 overflow-hidden"><span class="block h-full rounded-full bg-gold-400 transition-all" style="width:${pct}%"></span></div>
  </div>`;
}
function wzSteps(compact) {
  const ms = wzMembers(), steps = [["family", "العائلة"], ["member", "الكتب"], ["review", "المراجعة"], ["pay", "السداد"]], cur = steps.findIndex(s => s[0] === WZ.step);
  return `<ol class="flex items-center gap-1.5 ${compact ? "mb-2" : "mb-4"}">${steps.map((s, k) => `<li class="flex-1"><div class="h-1.5 rounded-full ${k <= cur ? "bg-brand-600" : "bg-slate-200"}"></div><div class="text-[11px] mt-1 font-semibold ${k === cur ? "text-brand-800" : "text-slate-400"}">${s[1]}${s[0] === "member" && ms.length > 1 && WZ.step === "member" ? ` <span class="num">${WZ.i + 1}/${ms.length}</span>` : ""}</div></li>`).join("")}</ol>`;
}

const wzGuideKey = () => "wb_wz_guide_off_" + ((APP.user && APP.user.empId) || "");
const wzMarkGuideOff = () => { try { localStorage.setItem(wzGuideKey(), "1"); } catch (_) {} };

function wzFamily() {
  const all = allKids(), ks = myKids(), pend = needsGradeKids(), nonB = nonBookKids();
  const sel = WZ.sel || ks.map((_, i) => i), kids = ks.map((k, i) => [k, i]).filter(x => !x[0].rel), rels = ks.map((k, i) => [k, i]).filter(x => x[0].rel);
  if (WZ.skip) { WZ.skip = false; setTimeout(gbOpen, 50); }
  const firstName = String((APP.user && APP.user.fullName) || "").trim().split(/\s+/)[0];
  const fem = empGender() === "F";
  const greet = `${fem ? "أهلاً بكِ" : "أهلاً بك"}${firstName ? " يا " + firstName : ""} — نجهّز كتب أولادك في دقائق`;
  const cheer = fem ? "تعبك مع أولادك مقدَّر — وإحنا هنا نشيل عنكِ هَمّ الكتب، وربنا يكتب لهم التفوق 🤍" : "تعبك مع أولادك مقدَّر — وإحنا هنا نشيل عنك هَمّ الكتب، وربنا يكتب لهم التفوق 🤍";
  let guideHidden = false;
  try { guideHidden = !!localStorage.getItem(wzGuideKey()); } catch (_) {}
  const showGuide = (!all.length && !WZ.temp.length && !guideHidden) || !!WZ.forceGuide;
  const gs = Math.max(0, Math.min(2, WZ.guideStep || 0));

  if (showGuide) {
    const why = [["🎯", "كتب كل ابن لوحدها"], ["✏️", "تعديل ابن بدون الباقي"], ["🔁", "استدعاء سريع السنة الجاية"]];
    return `
      <section class="rounded-3xl bg-white ring-1 ring-slate-200 shadow-sm overflow-hidden mb-4">
        <div class="p-5 text-white" style="background:linear-gradient(135deg,#552c83,#2e1650)">
          <h1 class="font-display font-bold text-[19px] leading-snug">${esc(greet)}</h1>
          <p class="text-[13px] text-gold-200 mt-1.5 leading-relaxed">${esc(cheer)}</p><p class="text-[12px] text-brand-100 mt-1">${gTxt("اختار طريقة البداية — تقدر تغيّرها في أي وقت.", "اختاري طريقة البداية — تقدري تغيّريها في أي وقت.")}</p>
        </div>
        <div class="p-4 space-y-3">
          <button type="button" data-act="wzGuidePick" data-id="kids" class="w-full text-right rounded-2xl p-4 ring-2 ring-brand-500 bg-brand-50/60 active:scale-[.99] transition">
            <div class="flex items-center gap-3"><span class="w-11 h-11 rounded-xl bg-brand-700 text-white flex items-center justify-center shrink-0">${ic("users")}</span>
              <div class="flex-1 min-w-0"><div class="flex items-center gap-2"><b class="text-[15px] text-brand-950">${gTxt("سجّل أولادك ونبدأ", "سجّلي أولادك ونبدأ")}</b><span class="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-gold-300 text-brand-950">موصى به</span></div>
                <div class="flex flex-wrap gap-1.5 mt-1.5">${why.map(w => `<span class="text-[11px] text-brand-800 bg-white ring-1 ring-brand-100 rounded-full px-2 py-0.5">${w[0]} ${w[1]}</span>`).join("")}</div></div>${ic("chevron-left", "text-brand-400")}</div>
          </button>
          <button type="button" data-act="wzGuidePick" data-id="skip" class="w-full text-right rounded-2xl p-4 ring-1 ring-slate-200 bg-white hover:bg-slate-50 active:scale-[.99] transition">
            <div class="flex items-center gap-3"><span class="w-11 h-11 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">${ic("zap")}</span>
              <div class="flex-1"><b class="block text-[15px] text-slate-900">${gTxt("احجز بالصف مباشرة", "احجزي بالصف مباشرة")}</b><span class="block text-[12px] text-slate-500 mt-0.5">من غير تسجيل — اختيار الصف والكتب فوراً</span></div>${ic("chevron-left", "text-slate-300")}</div>
          </button>
          <div class="flex items-center justify-between text-[12px] pt-1">${relOn() ? `<button type="button" data-act="addRel" class="font-semibold text-sky-700">${ic("users", "inline -mt-0.5")} إضافة قريب</button>` : "<span></span>"}<button type="button" data-act="wzHideGuide" class="font-semibold text-slate-400">تخطي</button></div>
        </div>
      </section>`;
  }
  const wzMemberLines = m => cartLines().filter(l => kidOwns(m, l.ben, l.grade));
  const ms = wzMembers();
  const pickCard = (k, i) => {
    const mIdx = ms.findIndex(x => !x._temp && x._ix === i);
    const lines = wzMemberLines(k);
    const status = lines.length ? `<span class="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">في السلة (${lines.length}) ✓</span>`
      : wzSt("later", mIdx) ? `<span class="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 ring-1 ring-amber-200">متأجل لبعدين ⏳</span>`
      : wzSt("noBooks", mIdx) ? `<span class="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">مش محتاج كتب</span>`
      : `<span class="text-[11px] font-semibold text-brand-600">جاهز للحجز</span>`;
    return `<div class="rounded-2xl p-3 ring-2 ${sel.includes(i) ? "ring-brand-300 bg-white" : "ring-slate-200 bg-slate-50/70 opacity-75"} shadow-xs flex flex-col gap-2.5">
      <div class="flex items-center gap-2.5">
        <span class="w-10 h-10 rounded-xl ${k.rel ? "bg-sky-50" : "bg-gold-50"} flex items-center justify-center text-[22px] shrink-0">${kidEmoji(k)}</span>
        <div class="flex-1 min-w-0">
          <b class="block text-[14.5px] text-slate-900 truncate">${esc(kidName(k, i))}</b>
          <span class="block text-[11.5px] text-slate-500 truncate">${k.rel ? esc(k.rel) + " · " : ""}${esc(gradeShort(k.grade))}${k.type ? " · " + esc(k.type) : ""}${k.track ? " · " + esc(k.track) : ""}</span>
        </div>
        <button type="button" data-act="wzSel" data-id="${i}" aria-label="تضمين في الحجز" class="w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${sel.includes(i) ? "bg-brand-600 text-white" : "ring-2 ring-slate-300"}">${sel.includes(i) ? ic("check") : ""}</button>
      </div>
      <div class="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
        <span class="flex items-center gap-2 min-w-0">${status}<button type="button" data-act="kdEditOne" data-id="${i}" class="text-[11.5px] font-semibold text-slate-500 hover:text-brand-700 inline-flex items-center gap-1 shrink-0">${ic("pencil", "!w-3.5 !h-3.5")} البيانات</button></span>
        ${sel.includes(i) && mIdx >= 0 && (lines.length || sel.length > 1) ? `<button type="button" data-act="wzStartOne" data-id="${mIdx}" class="btn btn-outline btn-sm !py-1.5 !px-3 text-[12px]">${lines.length ? "تعديل الكتب" : "ابدأ بـ " + esc(kidName(k, i).split(/\s+/)[0])} ←</button>` : ""}
      </div>
    </div>`;
  };
  const pendCard = (k, i) => {
    const sug = suggestFromBirth(k.birthDate);
    const sub = sug ? (sug.grade ? `العمر ~${sug.age} سنة · مقترح: ${sug.label}` : `العمر ~${sug.age} سنة · ${sug.label}`) : "الصف الدراسي غير محدد بعد";
    return `<div class="rounded-2xl p-3 ring-1 ring-amber-300 bg-amber-50/70 flex flex-col gap-2">
      <div class="flex items-center gap-2.5">
        <span class="w-10 h-10 rounded-xl bg-amber-100 flex items-center justify-center text-[22px] shrink-0">${kidEmoji(k)}</span>
        <div class="flex-1 min-w-0">
          <b class="block text-[14px] text-amber-950 truncate">${esc(kidName(k, i))}</b>
          <span class="block text-[11.5px] text-amber-800 truncate">${esc(sub)}</span>
        </div>
      </div>
      <div class="flex items-center justify-between gap-2 pt-2 border-t border-amber-200">
        <span class="text-[11px] font-semibold text-amber-800">بحاجة لتحديد الصف</span>
        <button type="button" data-act="kdFixOne" data-id="${esc(kidIdKey(k))}" class="btn btn-sm !py-1.5 !px-3 text-[12px] text-white" style="background:#d97706">حدّد الصف ←</button>
      </div>
    </div>`;
  };
  const nonBCard = (k, i) => `<button type="button" data-act="kidNonBook" data-id="${esc(kidIdKey(k))}" class="w-full text-right rounded-2xl p-3 ring-1 ring-slate-200 bg-slate-50/90 flex items-center gap-2.5 opacity-85 transition">
      <span class="w-10 h-10 rounded-xl bg-slate-200/80 flex items-center justify-center text-[20px] shrink-0">${kidEmoji(k)}</span>
      <div class="flex-1 min-w-0">
        <b class="block text-[14px] text-slate-700 truncate">${esc(kidName(k, i))}</b>
        <span class="block text-[11.5px] text-slate-500 truncate">${esc(nonBookDetail(k))}</span>
      </div>
      <span class="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-slate-200 text-slate-600 shrink-0">غير مشمول بالحجز</span>
    </button>`;

  return `
    <div class="rounded-3xl p-4 sm:p-5 mb-4 ring-1 ring-brand-200/80 shadow-sm" style="background:linear-gradient(135deg,#faf7ff 0%,#f3ecfc 100%)">
      <div class="flex items-start gap-3">
        <span class="w-11 h-11 rounded-2xl bg-brand-700 text-white flex items-center justify-center shrink-0">${ic("users")}</span>
        <div class="flex-1 min-w-0">
          <h1 class="font-display font-bold text-[18px] sm:text-[20px] text-brand-950 leading-snug">${esc(greet)}</h1>
          <p class="text-[12.5px] text-brand-700 mt-1 leading-relaxed">${esc(cheer)}</p>
          <p class="text-[13px] text-brand-800/80 mt-1 leading-relaxed">${ks.length ? gTxt("اختر تحب تبدأ بحجز مين الأول، أو أضف فرد جديد.", "اختاري تحبي تبدأي بحجز مين الأول، أو أضيفي فرد جديد.") : pend.length ? gTxt("أبناؤك مسجّلون بالفعل — حدّد صف كل ابن للبدء فوراً في حجز كتبه.", "أبناؤك مسجّلون بالفعل — حدّدي صف كل ابن للبدء فوراً في حجز كتبه.") : gTxt("اختر من أولادك أو قرايبك، أو أضف فرد جديد ونجهّزلك الكتب في ثواني.", "اختاري من أولادك أو قرايبك، أو أضيفي فرد جديد ونجهّزلكِ الكتب في ثواني.")}</p>
        </div>
      </div>
    </div>

    ${ks.length || WZ.temp.length ? `<div class="flex items-center justify-between mb-2"><span class="text-[13.5px] font-bold text-slate-800">${gTxt("تحب نبدأ بحجز مين الأول؟", "تحبي نبدأ بحجز مين الأول؟")}</span><span class="text-[11.5px] text-slate-500">${gTxt("اضغط على أي فرد للبدء", "اضغطي على أي فرد للبدء")}</span></div>` : ""}
    ${kids.length ? `<div class="text-[12px] font-bold text-brand-700 mb-1.5">أبنائي (المراحل الدراسية قبل الجامعة)</div><div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5 mb-4">${kids.map(([k, i]) => pickCard(k, i)).join("")}</div>` : ""}
    ${rels.length ? `<div class="text-[12px] font-bold text-sky-700 mb-1.5">أقاربي</div><div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5 mb-4">${rels.map(([k, i]) => pickCard(k, i)).join("")}</div>` : ""}
    ${pend.length ? `<div class="text-[12px] font-bold text-amber-800 mb-1.5">أبناء مسجّلون بحاجة لتحديد الصف (${pend.length})</div><div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5 mb-4">${pend.map((k, i) => pendCard(k, i)).join("")}</div>` : ""}
    ${nonB.length ? `<div class="text-[12px] font-bold text-slate-500 mb-1.5">🎓 خارج نطاق حجز الكتب — المرحلة الجامعية / خريجون (${nonB.length})</div><div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-2 mb-4">${nonB.map((k, i) => nonBCard(k, i)).join("")}</div>` : ""}
    ${!ks.length && !pend.length && nonB.length ? `<div class="rounded-2xl bg-slate-50 ring-1 ring-slate-200 px-3.5 py-2.5 mb-4 text-[12px] text-slate-600 leading-relaxed">${ic("info", "inline -mt-0.5 text-slate-400")} مبادرة حجز الكتب المخفضة مخصصة لطلاب ما قبل الجامعة فقط (رياض الأطفال حتى الثانوي). يمكنك الحجز لقريب أو لصف مباشر من الأسفل إن رغبت.</div>` : ""}
    ${WZ.temp.length ? `<div class="text-[12px] font-bold text-slate-600 mb-1.5">صفوف بدون تسجيل</div><div class="flex flex-wrap gap-2 mb-4">${WZ.temp.map((t, j) => { const mIdx = ms.findIndex(x => x._temp && x.grade === t.grade); return `<span class="chip">${esc(gradeTitle(t.grade))}${mIdx >= 0 ? `<button type="button" data-act="wzStartOne" data-id="${mIdx}" class="text-brand-700 font-bold mr-1 underline">احجز</button>` : ""}<button data-act="wzTempDel" data-id="${j}" class="text-rose-500" aria-label="حذف">${ic("x")}</button></span>`; }).join("")}</div>` : ""}
    <div class="grid grid-cols-2 gap-2.5">
      <button class="rounded-2xl p-3.5 border-2 border-dashed border-brand-300 bg-brand-50/40 hover:bg-brand-50 text-brand-800 font-bold text-[13.5px] flex items-center justify-center gap-1.5 transition" data-act="${all.length ? "kidsAddNew" : "kidsEdit"}">${ic("plus")} ${all.length ? "إضافة ابن / بنت" : gTxt("أضف أبنائي (الأسهل)", "أضيفي أبنائي (الأسهل)")}</button>
      ${relOn() ? `<button class="rounded-2xl p-3.5 border-2 border-dashed border-sky-300 bg-sky-50/40 hover:bg-sky-50 text-sky-800 font-bold text-[13.5px] flex items-center justify-center gap-1.5 transition" data-act="addRel">${ic("users")} إضافة قريب</button>` : `<span></span>`}
    </div>
    <button class="w-full mt-2.5 text-[13px] font-semibold text-slate-600 hover:text-brand-800 underline underline-offset-4 py-2 transition" data-act="wzSkip">${ks.length ? "أو أحجز لصف آخر بدون تسجيل" : gTxt("أو كمّل بدون تسجيل — اختر الصف مباشرة", "أو كمّلي بدون تسجيل — اختاري الصف مباشرة")}</button>
    <button class="btn btn-primary btn-lg w-full mt-3 shadow-soft" data-act="wzStart" ${ms.length ? "" : "disabled"}>${ic("chevron-left")} ${gTxt("ابدأ الحجز بالترتيب", "ابدأي الحجز بالترتيب")} (${ms.length})</button>`;
}
function wzMember() {
  const ms = wzMembers(), m = ms[WZ.i]; if (!m) return wzReviewHTML();
  wzFocus(m);
  const mode = WZ.mode[WZ.i];
  const mkHead = withBagProg => `<div class="sticky top-16 z-20 -mx-4 px-4 lg:mx-0 lg:px-0 pt-1 pb-2 mb-2.5 bg-slate-50/95 backdrop-blur-md border-b border-slate-200/70">
    ${wzSteps(true)}
    <div class="rounded-2xl p-2.5 text-white shadow-sm" style="background:linear-gradient(135deg,#6a3aa0,#381c62)">
      <div class="flex items-center gap-2.5">
        <span class="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center text-[19px] shrink-0">${m._temp ? "📚" : kidEmoji(m)}</span>
        <div class="flex-1 min-w-0">
          <div class="text-[10.5px] font-bold text-gold-200 flex items-center gap-1.5"><span>${gTxt("أنت تحجز الآن لـ", "أنتِ تحجزين الآن لـ")}</span>${ms.length > 1 ? `<span class="px-1.5 py-0.5 rounded-full bg-white/15 text-white text-[10px]">${WZ.i + 1} من ${ms.length}</span>` : ""}</div>
          <div class="font-display font-bold text-[15px] leading-tight truncate">${esc(wzName(m))}${m.rel ? ` <span class="text-[12px] text-brand-200">(${esc(m.rel)})</span>` : ""}</div>
          <div class="text-[11px] text-brand-100 truncate">${m._temp ? "" : esc(gradeTitle(m.grade))}${m.type ? " · مدارس " + esc(m.type) : ""}${m.track ? " · " + esc(m.track) : ""}</div>
        </div>
        <button type="button" data-act="wzToFamily" class="text-[11.5px] font-semibold px-2.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white shrink-0">تغيير</button>
      </div>
      ${withBagProg ? `<div id="wzBagProg">${bagProgHTML()}</div>` : ""}
    </div>
  </div>`;
  const head = mkHead(false);
  if (!mode) return head + `<h2 class="font-bold text-slate-900 text-[16px] mb-1">${gTxt(`تحب نحجز كتب ${esc(wzName(m))} إزاي؟`, `تحبي نحجز كتب ${esc(wzName(m))} إزاي؟`)}</h2>
    <p class="text-[12.5px] text-slate-500 mb-3">${gTxt("اختر الطريقة الأريح لك، أو أجّله لبعدين لو لسه معرفتش الكتب.", "اختاري الطريقة الأريح لكِ، أو أجّليه لبعدين لو لسه معرفتيش الكتب.")}</p>
    <button class="w-full text-right rounded-2xl p-4 ring-2 bg-emerald-50 ring-emerald-400 flex items-center gap-3 active:scale-[.98] transition shadow-soft" data-act="wzMode" data-id="guided">
      <span class="text-[32px]">💬</span>
      <span class="flex-1"><b class="block text-[16px] text-slate-900">ابدأ مادة بمادة — رفيق الحجز ✨</b><span class="block text-[12.5px] text-slate-600 mt-0.5">${gTxt("الأسهل: النظام يمشي معاك مادة مادة (العربي ← الإنجليزي…) ويسألك بعد كل مادة نكمل ولا ننهي", "الأسهل: النظام يمشي معاكِ مادة مادة (العربي ← الإنجليزي…) ويسألكِ بعد كل مادة نكمل ولا ننهي")}</span></span>
      ${ic("chevron-left", "text-emerald-600")}</button>
    <details class="mt-2.5 rounded-2xl bg-white ring-1 ring-slate-200">
      <summary class="cursor-pointer list-none px-4 py-3 text-[13px] font-bold text-slate-600 flex items-center justify-between"><span>أو اختار بطريقة تانية (الشنطة / السلسلة / الدليل)</span>${ic("chevron-down", "!w-4 !h-4 text-slate-400")}</summary>
      <div class="grid gap-2 px-3 pb-3">${[
        ["popular", "🎒", "شنطة الكتب (كل المواد معاً)", gTxt("كل مادة وتحتها كل كتبها في شاشة واحدة", "كل مادة وتحتها كل كتبها في شاشة واحدة"), "bg-gold-50 ring-gold-200"],
        ["series", "📚", "السلسلة (شركة واحدة)", gTxt("لو كتبك كلها من شركة واحدة زي الأضواء أو سلاح التلميذ", "لو كتبك كلها من شركة واحدة زي الأضواء أو سلاح التلميذ"), "bg-brand-50 ring-brand-200"],
        ["manual", "🔍", "أختار بنفسي من الدليل", gTxt("تصفح كتب الصف واختار كل كتاب واحد بواحد", "تصفحي كتب الصف واختاري كل كتاب واحد بواحد"), "bg-slate-50 ring-slate-200"]
      ].map(o => `<button class="text-right rounded-xl p-3 ring-1 ${o[4]} flex items-center gap-3 active:scale-[.98] transition" data-act="wzMode" data-id="${o[0]}">
          <span class="text-[24px]">${o[1]}</span><span class="flex-1"><b class="block text-[14px] text-slate-900">${o[2]}</b><span class="block text-[11.5px] text-slate-500">${o[3]}</span></span>${ic("chevron-left", "text-slate-400")}</button>`).join("")}</div>
    </details>
    <div class="grid sm:grid-cols-2 gap-2 mt-3">
      <button type="button" class="rounded-2xl p-3 ring-1 ring-amber-200 bg-amber-50/70 hover:bg-amber-50 text-amber-950 font-semibold text-[12.5px] flex items-center justify-center gap-1.5 transition" data-act="wzDefer">⏳ ${gTxt("خليه بعدين (لسه معرفتش الكتب)", "خليه بعدين (لسه معرفتيش الكتب)")}</button>
      <button type="button" class="rounded-2xl p-3 ring-1 ring-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold text-[12.5px] flex items-center justify-center gap-1.5 transition" data-act="wzNoBooks">🚫 مش محتاج كتب الترم ده</button>
    </div>
    <button class="btn btn-ghost w-full mt-2" data-act="wzToFamily">${ic("arrow-right")} رجوع لاختيار العائلة</button>`;
  if (mode === "series" && !WZ.pub[WZ.i]) {
    const list = gradeList().list, by = {}; list.forEach(b => (by[b.Publisher] = by[b.Publisher] || new Set()).add(b.Subject));
    const pubs = Object.keys(by).sort((a, b) => by[b].size - by[a].size);
    return head + `<h2 class="font-bold text-slate-900 text-[16px] mb-3">${gTxt("اختار السلسلة", "اختاري السلسلة")} لـ ${esc(wzName(m))}</h2>${pubs.length ? `<div class="grid grid-cols-2 gap-2">${pubs.map(p => `<button class="rounded-2xl bg-white ring-1 ring-slate-200 p-3 text-right active:scale-[.98] flex items-center gap-2" data-act="wzPub" data-id="${esc(p)}">
      ${logoFor(APP.emp.pubLogos, p, "") ? `<span class="w-12 h-9 rounded-lg bg-white ring-1 ring-slate-100 flex items-center justify-center p-0.5 shrink-0"><img src="${esc(logoFor(APP.emp.pubLogos, p, ""))}" alt="" class="max-w-full max-h-full object-contain"></span>` : ""}
      <span class="min-w-0"><b class="block text-[14px] text-slate-900 truncate">${esc(p)}</b><span class="text-[11.5px] text-slate-500">${by[p].size} مادة</span></span></button>`).join("")}</div>` : Art.empty("books", "لا توجد كتب مسعّرة لهذا الصف بعد", "")}
      <button class="btn btn-ghost w-full mt-3" data-act="wzModeReset">${ic("arrow-right")} تغيير الطريقة</button>`;
  }
  if (mode === "guided") return head + wzGuidedHTML(m);
  // الأشهر أو السلسلة: قائمة مقترحة قابلة للتعديل
  if (!BAG._for || BAG._for !== WZ.i + "|" + mode + "|" + (WZ.pub[WZ.i] || "")) {
    BAG.rows = bagBuild(); BAG._for = WZ.i + "|" + mode + "|" + (WZ.pub[WZ.i] || "");
    if (mode === "series") BAG.rows.forEach(r => { const o = r.opts.find(x => x.Publisher === WZ.pub[WZ.i]); if (o && !r.on) r.sel[o.Book_ID] = 1; });
  }
  BAG.inline = true;
  return mkHead(BAG.rows.length > 0) + (BAG.rows.length ? `<div id="wzBag">${bagHTML()}</div>` : Art.empty("books", "لا توجد كتب مسعّرة لهذا الصف بعد", gTxt("تقدر تكمل لباقي الأفراد", "تقدري تكمّلي لباقي الأفراد")))
    + `<div class="sticky bottom-[calc(4.6rem+env(safe-area-inset-bottom))] md:bottom-4 mt-4 grid grid-cols-[auto_1fr] gap-2 bg-slate-50/90 backdrop-blur py-2">
      <button class="btn btn-outline" data-act="wzModeReset">${ic("arrow-right")} طريقة أخرى</button>
      <button class="btn btn-primary btn-lg" data-act="wzNext">${ic("check")} إضافة للسلة والمتابعة ←</button></div>`;
}

// ============================================================ رفيق الحجز: حجز محاوَر مادة بمادة
function wzGuideState(m) {
  const k = wzKey(m) || ("m" + WZ.i);
  if (!BAG._for || BAG._for !== WZ.i + "|guided|" + k) {
    BAG.rows = bagBuild();
    BAG._for = WZ.i + "|guided|" + k;
  }
  WZ.guide = WZ.guide || {};
  let g = WZ.guide[k];
  const allSubs = BAG.rows.map(r => r.s);
  if (!g || !Array.isArray(g.order) || !g.order.length) {
    g = { phase: "plan", si: 0, order: allSubs.slice(), skipped: {}, excluded: {}, prefPub: "", lastSubj: "", lastSkipped: false };
    WZ.guide[k] = g;
  } else {
    g.order = g.order.filter(s => allSubs.includes(s)).concat(allSubs.filter(s => !g.order.includes(s)));
    g.skipped = g.skipped || {}; g.excluded = g.excluded || {};
  }
  return { k, g };
}
function wzGuideActiveRows(g) { return g.order.filter(s => !g.excluded[s]).map(s => BAG.rows.find(r => r.s === s)).filter(Boolean); }
function wzGuideSavedIds(m) {
  const set = new Set();
  Emp.activeItems().forEach(i => { if (kidOwns(m, i.Beneficiary || "", (Emp.bookMap()[i.Book_ID] || {}).Grade)) set.add(i.Book_ID); });
  return set;
}
function wzGuidedHTML(m) {
  const { g } = wzGuideState(m);
  if (!BAG.rows.length) return Art.empty("books", "لا توجد كتب متاحة لهذا الصف بعد", gTxt("تقدر تكمل لباقي الأفراد", "تقدري تكمّلي لباقي الأفراد"))
    + `<button class="btn btn-outline w-full mt-3" data-act="wzModeReset">${ic("arrow-right")} تغيير الطريقة</button>`;
  const rows = wzGuideActiveRows(g);
  const name = esc(wzName(m));
  const shortName = esc((wzName(m) || "").trim().split(/\s+/)[0] || wzName(m));
  const promptCard = (txt, sub) => `<div class="rounded-2xl bg-white ring-1 ring-brand-100 px-3.5 py-2.5 mb-2.5 shadow-sm">
    <div class="font-bold text-[14px] text-slate-900 leading-snug">${txt}</div>
    ${sub ? `<div class="text-[11.5px] text-slate-500 mt-0.5 leading-relaxed">${sub}</div>` : ""}
  </div>`;

  // 1) خطة المواد
  if (g.phase === "plan") {
    const first = rows[0];
    return `${promptCard(
      `شنطة <span class="text-brand-800">${shortName}</span> (${esc(gradeShort(m.grade))}) · <span class="num">${rows.length}</span> مواد`,
      gTxt("اضغط على أي مادة لاستبعادها من الشنطة، أو ابدأ الحجز مباشرة.", "اضغطي على أي مادة لاستبعادها من الشنطة، أو ابدئي الحجز مباشرة.")
    )}
    <div class="rounded-2xl bg-white ring-1 ring-slate-200 p-3 mb-2.5">
      <div class="flex items-center justify-between text-[11.5px] font-bold text-slate-500 mb-2">
        <span>المواد المتاحة</span>
        <span class="num text-brand-700">${rows.length} / ${g.order.length} مفعّلة</span>
      </div>
      <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">${g.order.map(s => {
        const off = !!g.excluded[s], r = BAG.rows.find(x => x.s === s), cnt = r ? Object.keys(r.sel).length : 0;
        return `<button type="button" data-act="wgTogglePlan" data-id="${esc(s)}" aria-pressed="${!off}" class="rounded-xl px-2.5 py-2 text-[12.5px] font-bold ring-1 flex items-center justify-between gap-1.5 transition active:scale-[.98] ${off ? "bg-slate-50 text-slate-400 ring-slate-200 line-through" : cnt ? "bg-emerald-50 text-emerald-900 ring-emerald-300" : "bg-brand-50/70 text-brand-950 ring-brand-200 hover:ring-brand-400"}">
          <span class="truncate">${esc(s)}</span>
          <span class="w-5 h-5 rounded-full shrink-0 flex items-center justify-center ${off ? "bg-slate-200 text-slate-500" : cnt ? "bg-emerald-600 text-white" : "bg-brand-600 text-white"}">${ic(off ? "x" : "check", "!w-3 !h-3")}</span>
        </button>`;
      }).join("")}</div>
    </div>
    <button type="button" data-act="wgStart" class="btn btn-primary btn-lg w-full shadow-soft" ${first ? "" : "disabled"}>${first ? `نبدأ بمادة ${esc(first.s)} ${ic("arrow-right", "rotate-180")}` : "اختر مادة واحدة على الأقل"}</button>
    <div class="grid grid-cols-2 gap-2 mt-2 text-[12px]">
      <button type="button" data-act="wzModeReset" class="btn btn-outline btn-sm justify-center">${ic("arrow-right", "!w-3.5 !h-3.5")} تغيير الطريقة</button>
      <button type="button" data-act="wgToBag" class="btn btn-outline btn-sm justify-center text-brand-700">${ic("layers", "!w-3.5 !h-3.5")} عرض كل المواد معاً</button>
    </div>`;
  }

  // 2) شاشة المادة الحالية
  if (g.phase === "pick") {
    const idx = Math.min(Math.max(0, g.si), Math.max(0, rows.length - 1));
    const r = rows[idx]; if (!r) { g.phase = "summary"; return wzGuidedHTML(m); }
    const [c1] = toneOf(r.s);
    const saved = wzGuideSavedIds(m);
    const opts = r.opts;
    const selIds = Object.keys(r.sel);
    const single = opts.length === 1;
    const isFirst = idx === 0;
    const maxQ = n(APP.emp.settings.MAX_QTY_PER_BOOK) || 3;
    const prevR = idx > 0 ? rows[idx - 1] : null;
    const nextR = idx + 1 < rows.length ? rows[idx + 1] : null;
    const prevLbl = prevR ? `السابقة (${esc(prevR.s)})` : "خطة المواد";
    const nextLbl = g.fromSummary ? "العودة لملخص الشنطة" : nextR ? `نكمّل: ${esc(nextR.s)}` : `مراجعة شنطة ${shortName}`;
    const dots = rows.map((x, j) => `<span class="h-1.5 flex-1 rounded-full transition-all ${j < idx ? (x.on ? "bg-emerald-500" : "bg-slate-300") : j === idx ? "bg-brand-600" : "bg-slate-200"}"></span>`).join("");
    const leadVerb = isFirst ? "نبدأ بمادة" : "نكمّل بمادة";

    return `<div class="mb-2.5">
      <div class="flex items-center justify-between text-[12px] font-bold text-slate-600 mb-1.5">
        <span class="flex items-center gap-1.5"><span class="w-2 h-2 rounded-full" style="background:${c1}"></span>مادة <span class="num">${idx + 1}</span> من <span class="num">${rows.length}</span>: <b class="text-brand-900">${esc(r.s)}</b></span>
        <button type="button" data-act="wgSummary" class="text-brand-700 hover:underline text-[11.5px]">ملخص الشنطة (${BAG.rows.reduce((a, x) => a + Object.keys(x.sel).length, 0)})</button>
      </div>
      <div class="flex gap-1">${dots}</div>
    </div>
    ${promptCard(
      single
        ? `${leadVerb} <span class="text-brand-800">${esc(r.s)}</span> — كتاب واحد متاح: <span class="text-brand-700">${esc(opts[0].Publisher)}${opts[0].Book_Part ? " · " + esc(opts[0].Book_Part) : ""}</span>`
        : `${leadVerb} <span class="text-brand-800">${esc(r.s)}</span> — <span class="num">${opts.length}</span> كتب متاحة`,
      single
        ? gTxt("اضغط «أضف الكتاب» أو «مش محتاج» للمتابعة.", "اضغطي «أضف الكتاب» أو «مش محتاج» للمتابعة.")
        : isFirst
          ? gTxt("اختر كتاباً أو أكثر (مثل شرح + تدريبات) وعدّل عدد النسخ حسب حاجتك.", "اختاري كتاباً أو أكثر (مثل شرح + تدريبات) وعدّلي عدد النسخ حسب حاجتك.")
          : ""
    )}
    <div class="grid lg:grid-cols-2 gap-2 mb-3">${opts.map(o => {
      const on = !!r.sel[o.Book_ID], q = r.sel[o.Book_ID] || 0, lg = pubLogo(o.Publisher), pop = popInfo(o), isPref = g.prefPub && o.Publisher === g.prefPub, wasSaved = saved.has(o.Book_ID);
      const pxHtml = priceMasked() ? PRICE_HIDDEN_HTML : o.Book_Status === "Pricing" ? `<span class="inline-flex items-center rounded-full bg-amber-50 text-amber-700 ring-1 ring-amber-200 px-2 py-0.5 text-[10.5px] font-bold">يتسعّر مع الشحنة</span>` : `<b class="block num text-brand-800 text-[15px]">${fmt(o.Emp_Selling_Price)} <span class="text-[10.5px] font-normal">ج.م</span></b><span class="block text-[10.5px] text-slate-400 line-through num">${fmt(o.Cover_Price)}</span>`;
      const badges = [
        !o.School_Types ? unknownSchool : "",
        isPref ? `<span class="inline-flex items-center rounded-full bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 px-2 py-0.5 text-[10.5px] font-bold">✓ نفس سلسلتك</span>` : "",
        pop && pop.top ? `<span class="inline-flex items-center rounded-full bg-orange-50 text-orange-700 ring-1 ring-orange-200 px-2 py-0.5 text-[10.5px] font-bold">الأكثر اختياراً ${pop.pct}%</span>` : "",
        wasSaved ? `<span class="inline-flex items-center rounded-full bg-sky-50 text-sky-700 ring-1 ring-sky-200 px-2 py-0.5 text-[10.5px] font-bold">✓ محجوز سابقاً</span>` : ""
      ].filter(Boolean).join("");
      const subTot = !priceMasked() && o.Book_Status !== "Pricing" && q > 1 ? `الإجمالي ${fmt(n(o.Emp_Selling_Price) * q)} ج.م` : `الحد الأقصى ${maxQ} نسخ`;
      return `<div class="rounded-2xl ring-2 transition overflow-hidden ${on ? "bg-white ring-brand-600 shadow-sm" : "bg-white ring-slate-200"}">
        <button type="button" data-act="wgPick" data-id="${esc(r.s)}|${esc(o.Book_ID)}" aria-pressed="${on}" class="w-full flex items-center gap-2.5 p-2.5 text-right active:scale-[.99] transition">
          <span class="w-6 h-6 rounded-full shrink-0 flex items-center justify-center ${on ? "bg-brand-600 text-white" : "ring-2 ring-slate-300"}">${on ? ic("check", "!w-3.5 !h-3.5") : ""}</span>
          ${lg ? `<span class="w-10 h-8 rounded-xl bg-white ring-1 ring-slate-100 p-1 shrink-0 flex items-center justify-center"><img src="${esc(lg)}" alt="" class="max-w-full max-h-full object-contain" loading="lazy"></span>` : ""}
          <span class="flex-1 min-w-0 leading-snug">
            <span class="flex items-baseline gap-1 min-w-0">
              <b class="text-[14px] text-slate-900 truncate">${esc(o.Publisher)}</b>
              <span class="text-[11px] font-semibold text-slate-400 shrink-0">- ${esc(r.s)}</span>
            </span>
            ${o.Book_Part ? `<span class="block text-[11.5px] text-slate-500 truncate">${esc(o.Book_Part)}</span>` : ""}
            ${badges ? `<span class="flex flex-wrap gap-1 mt-1">${badges}</span>` : ""}
          </span>
          <span class="text-left shrink-0">${pxHtml}</span>
        </button>
        ${on ? `<div class="flex items-center justify-between gap-2 px-3 py-2 bg-brand-50 border-t border-brand-200">
          <div class="min-w-0 leading-tight">
            <span class="block text-[12px] font-bold text-brand-900">عدد النسخ</span>
            <span class="block text-[10.5px] text-slate-500 num">${subTot}</span>
          </div>
          <span class="inline-flex items-center gap-1 rounded-xl bg-white ring-1 ring-brand-200 p-0.5 shadow-sm shrink-0">
            <button type="button" class="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-base font-bold active:scale-90 transition disabled:opacity-40" data-act="wgQty" data-id="${esc(r.s)}|${esc(o.Book_ID)}|-1" aria-label="إنقاص" ${q <= 1 ? "disabled" : ""}>−</button>
            <b class="w-7 text-center num text-[15px] text-brand-900">${q}</b>
            <button type="button" class="w-8 h-8 rounded-lg bg-brand-700 text-white text-base font-bold active:scale-90 transition disabled:opacity-40" data-act="wgQty" data-id="${esc(r.s)}|${esc(o.Book_ID)}|1" aria-label="زيادة" ${q >= maxQ ? "disabled" : ""}>+</button>
          </span></div>` : ""}
      </div>`;
    }).join("")}</div>
    <div class="sticky bottom-[calc(4.6rem+env(safe-area-inset-bottom))] md:bottom-4 -mx-4 px-4 lg:mx-0 lg:px-0 bg-slate-50/95 backdrop-blur border-t border-slate-200/80 pt-2 pb-1.5 space-y-1.5">
      ${single && !selIds.length
        ? `<button type="button" data-act="wgPickAndNext" data-id="${esc(r.s)}|${esc(opts[0].Book_ID)}" class="btn btn-primary w-full !h-11">${ic("check")} أضف الكتاب ← ${nextLbl}</button>`
        : `<button type="button" data-act="wgDoneSubj" class="btn btn-primary w-full !h-11" ${selIds.length ? "" : "disabled"}>${ic("check")} ${selIds.length ? `${nextLbl}${selIds.length > 1 ? ` (${selIds.length} كتب)` : ""} ←` : `اختر كتاباً من ${esc(r.s)} أو اضغط «مش محتاج»`}</button>`}
      <div class="grid grid-cols-2 gap-2">
        <button type="button" data-act="wgPrev" class="btn btn-outline btn-sm justify-center">${ic("arrow-right", "!w-3.5 !h-3.5")} ${prevLbl}</button>
        <button type="button" data-act="wgSkipSubj" class="btn btn-outline btn-sm justify-center">مش محتاج ${esc(r.s)}</button>
      </div>
    </div>`;
  }

  // 3) رسالة نهاية المادة (الحوار بين المواد)
  if (g.phase === "between") {
    const prevR = rows[g.si];
    const nextR = rows[g.si + 1];
    const chosenTxt = prevR && prevR.on
      ? Object.keys(prevR.sel).map(id => { const o = prevR.opts.find(x => x.Book_ID === id); return (o ? o.Publisher + (o.Book_Part ? " " + o.Book_Part : "") : id) + (prevR.sel[id] > 1 ? " ×" + prevR.sel[id] : ""); }).join(" + ")
      : "";
    return `<div class="rounded-3xl bg-white ring-1 ring-emerald-200 p-5 shadow-sm text-center space-y-4">
      <div class="w-12 h-12 mx-auto rounded-2xl ${g.lastSkipped ? "bg-slate-100 text-slate-600" : "bg-emerald-50 text-emerald-600"} flex items-center justify-center">${ic(g.lastSkipped ? "arrow-right" : "check", "!w-6 !h-6")}</div>
      <div>
        <h2 class="font-display font-bold text-[19px] text-slate-900">${g.lastSkipped ? `تخطّينا مادة ${esc(g.lastSubj)}` : `تم حفظ مادة ${esc(g.lastSubj)}`}</h2>
        ${chosenTxt ? `<p class="text-[13px] font-semibold text-emerald-700 mt-1">${esc(chosenTxt)}</p>` : `<p class="text-[12.5px] text-slate-500 mt-1">تم التخطّي بدون كتب لهذه المادة.</p>`}
      </div>
      ${nextR ? `<div class="rounded-2xl bg-brand-50/70 ring-1 ring-brand-100 p-4 space-y-2.5">
        <div class="font-bold text-[14.5px] text-brand-950">نكمّل بمادة <span class="text-brand-700">${esc(nextR.s)}</span> أم نراجع شنطة ${shortName}؟</div>
        <button type="button" data-act="wgNextSubj" class="btn btn-primary btn-lg w-full justify-center">نكمّل بمادة ${esc(nextR.s)} ${ic("arrow-right", "rotate-180")}</button>
        <button type="button" data-act="wgSummary" class="btn btn-outline w-full justify-center">إنهاء ومراجعة شنطة ${shortName}</button>
      </div>` : `<div class="space-y-2.5">
        <div class="font-bold text-[15px] text-emerald-800">اكتملت جميع مواد ${shortName}!</div>
        <button type="button" data-act="wgSummary" class="btn btn-primary btn-lg w-full justify-center">مراجعة شنطة ${shortName} ${ic("arrow-right", "rotate-180")}</button>
      </div>`}
      <button type="button" data-act="wgEditSubj" data-id="${g.si}" class="text-[12.5px] font-semibold text-slate-500 hover:text-brand-700">تعديل اختيار ${esc(g.lastSubj)}</button>
    </div>`;
  }

  // 4) ملخص شنطة الابن
  const picked = rows.filter(r => r.on);
  const totalCopies = picked.reduce((a, r) => a + Object.keys(r.sel).reduce((b, id) => b + r.sel[id], 0), 0);
  return `${promptCard(
    `شنطة <span class="text-brand-800">${shortName}</span> جاهزة`,
    picked.length ? `${gTxt("اخترت", "اخترتي")} <b>${booksWord(totalCopies)}</b> في <b>${picked.length}</b> ${picked.length > 2 ? "مواد" : picked.length === 2 ? "مادتين" : "مادة"} — يمكنك تعديل أي مادة قبل الحفظ.` : gTxt("لم تختر أي كتاب بعد — اضغط «تعديل» بجانب أي مادة للإضافة.", "لم تختاري أي كتاب بعد — اضغطي «تعديل» بجانب أي مادة للإضافة.")
  )}
  <ul class="divide-y divide-slate-100 rounded-2xl bg-white ring-1 ring-slate-200 mb-3">${rows.map((r, j) => {
    const ids = Object.keys(r.sel);
    if (!ids.length) return ""; // المادة المتخطّاة ما تظهرش في الملخص — بتتجمع في سطر صغير تحت
    const txt = ids.length ? ids.map(id => { const o = r.opts.find(x => x.Book_ID === id); return (o ? o.Publisher + (o.Book_Part ? " · " + o.Book_Part : "") : id) + (r.sel[id] > 1 ? " ×" + r.sel[id] : ""); }).join(" + ") : "تم التخطّي";
    return `<li class="flex items-center gap-2.5 px-3.5 py-2.5 text-[13px]">
      <span class="w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ${ids.length ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-400"}">${ids.length ? "✓" : "–"}</span>
      <div class="flex-1 min-w-0"><b class="block text-slate-900">${esc(r.s)}</b><span class="block text-[12px] truncate ${ids.length ? "text-brand-700 font-semibold" : "text-slate-400"}">${esc(txt)}</span></div>
      <button type="button" data-act="wgEditSubj" data-id="${j}" class="btn btn-ghost btn-xs text-brand-700">تعديل</button>
    </li>`;
  }).join("")}</ul>
  ${(() => { const sk = rows.map((r, j) => [r, j]).filter(([r]) => !Object.keys(r.sel).length); return sk.length ? `<p class="text-[12px] text-slate-400 -mt-1 mb-3 px-1">مش هتحجز: ${sk.map(([r, j]) => `<button type="button" data-act="wgEditSubj" data-id="${j}" class="underline decoration-dotted hover:text-brand-700">${esc(r.s)}</button>`).join("، ")}</p>` : ""; })()}
  <div class="space-y-2">
    <button type="button" data-act="wzNext" class="btn btn-primary btn-lg w-full shadow-soft">${ic("check")} حفظ شنطة ${shortName} والمتابعة ${ic("arrow-right", "rotate-180")}</button>
    <button type="button" data-act="wgToBag" class="btn btn-outline w-full">${ic("layers", "!w-4 !h-4")} عرض كل المواد في شاشة واحدة</button>
  </div>`;
}
function wgCtx() { const m = wzMembers()[WZ.i]; return m ? Object.assign({ m }, wzGuideState(m)) : null; }
on("wgTogglePlan", subj => { const c = wgCtx(); if (!c) return; if (c.g.excluded[subj]) delete c.g.excluded[subj]; else c.g.excluded[subj] = true; wzSave(); Shell.rerender(); });
on("wgStart", () => { const c = wgCtx(); if (!c) return; c.g.phase = "pick"; c.g.si = 0; wzSave(); Shell.rerender(); scrollTo({ top: 0 }); });
on("wgToBag", () => { WZ.mode[WZ.i] = "popular"; BAG._for = ""; wzSave(); Shell.rerender(); scrollTo({ top: 0 }); });
on("wgPick", v => {
  const c = wgCtx(); if (!c) return;
  const [subj, id] = String(v).split("|"), r = BAG.rows.find(x => x.s === subj); if (!r) return;
  if (r.sel[id]) delete r.sel[id]; else r.sel[id] = 1;
  bagApplyRow(r); Emp.dirty = true; refreshCartViews(); wzSave(); Shell.rerender();
});
on("wgQty", v => {
  const c = wgCtx(); if (!c) return;
  const [subj, id, d] = String(v).split("|"), r = BAG.rows.find(x => x.s === subj); if (!r || !r.sel[id]) return;
  r.sel[id] = Math.min(n(APP.emp.settings.MAX_QTY_PER_BOOK) || 3, Math.max(1, r.sel[id] + +d));
  bagApplyRow(r); Emp.dirty = true; refreshCartViews(); Shell.rerender();
});
function wgFinishCurrent(skipped) {
  const c = wgCtx(); if (!c) return;
  const rows = wzGuideActiveRows(c.g), r = rows[c.g.si]; if (!r) { c.g.phase = "summary"; wzSave(); Shell.rerender(); return; }
  if (skipped) { r.sel = {}; c.g.skipped[r.s] = true; } else {
    delete c.g.skipped[r.s];
    const firstId = Object.keys(r.sel)[0], o = firstId && r.opts.find(x => x.Book_ID === firstId);
    if (o && o.Publisher) c.g.prefPub = o.Publisher;
  }
  bagApplyRow(r); Emp.dirty = true; refreshCartViews();
  c.g.lastSubj = r.s; c.g.lastSkipped = !!skipped;
  if (c.g.fromSummary || c.g.si + 1 >= rows.length) { c.g.phase = "summary"; c.g.fromSummary = false; }
  else { c.g.si++; c.g.phase = "pick"; }
  wzSave(); Shell.rerender(); scrollTo({ top: 0 });
}
on("wgDoneSubj", () => wgFinishCurrent(false));
on("wgSkipSubj", () => wgFinishCurrent(true));
on("wgPickAndNext", v => {
  const c = wgCtx(); if (!c) return;
  const [subj, id] = String(v).split("|"), r = BAG.rows.find(x => x.s === subj); if (!r) return;
  r.sel[id] = r.sel[id] || 1; const o = r.opts.find(x => x.Book_ID === id); if (o && o.Publisher) c.g.prefPub = o.Publisher;
  wgFinishCurrent(false);
});
on("wgNextSubj", () => { const c = wgCtx(); if (!c) return; c.g.si = Math.min(wzGuideActiveRows(c.g).length - 1, c.g.si + 1); c.g.phase = "pick"; wzSave(); Shell.rerender(); scrollTo({ top: 0 }); });
on("wgPrev", () => { const c = wgCtx(); if (!c) return; if (c.g.si > 0) { c.g.si--; c.g.phase = "pick"; } else { c.g.phase = "plan"; } wzSave(); Shell.rerender(); scrollTo({ top: 0 }); });
on("wgEditSubj", j => { const c = wgCtx(); if (!c) return; c.g.fromSummary = c.g.phase === "summary"; c.g.si = +j || 0; c.g.phase = "pick"; wzSave(); Shell.rerender(); scrollTo({ top: 0 }); });
on("wgSummary", () => { const c = wgCtx(); if (!c) return; c.g.phase = "summary"; wzSave(); Shell.rerender(); scrollTo({ top: 0 }); });

function wzAfterMemberHTML() {
  const ms = wzMembers(), m = ms[WZ.i]; if (!m) return wzReviewHTML();
  const lines = cartLines().filter(l => kidOwns(m, l.ben, l.grade));
  const copies = lines.reduce((s, l) => s + l.qty, 0);
  const shortN = x => esc((wzName(x) || "").trim().split(/\s+/)[0] || wzName(x));
  const rem = ms.map((x, idx) => ({ m: x, idx })).filter(x => x.idx !== WZ.i && !wzSt("done", x.idx) && !wzSt("later", x.idx) && !wzSt("noBooks", x.idx));
  return `
    <div class="rounded-3xl p-5 bg-white ring-1 ring-emerald-200 shadow-sm space-y-4 text-center">
      <div class="w-12 h-12 mx-auto rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">${ic("check", "!w-6 !h-6")}</div>
      <div>
        <h1 class="font-display font-bold text-[19px] text-slate-900">${lines.length ? `تمت إضافة كتب ${shortN(m)} في السلة` : `${gTxt("لم تختر", "لم تختاري")} كتباً لـ ${shortN(m)} بعد`}</h1>
        <p class="text-[13px] text-slate-500 mt-1">${lines.length ? `${booksWord(copies)} جاهزة في سلتك.` : "يمكنك الرجوع لإضافة الكتب في أي وقت."}</p>
      </div>
      ${rem.length ? `
        <div class="rounded-2xl bg-brand-50/70 ring-1 ring-brand-100 p-3.5 text-right space-y-2.5">
          <div class="font-bold text-[14px] text-brand-950">${gTxt("الخطوة التالية:", "الخطوة التالية:")}</div>
          <button type="button" data-act="wzNextMember" data-id="${rem[0].idx}" class="btn btn-primary btn-lg w-full justify-center">نكمّل مع ${shortN(rem[0].m)} ${ic("arrow-right", "rotate-180")}</button>
          ${rem.length > 1 ? `<div class="flex flex-wrap gap-1.5 pt-1"><span class="text-[11.5px] text-slate-500 self-center">${gTxt("أو اختر:", "أو اختاري:")}</span>${rem.slice(1).map(x => `<button type="button" data-act="wzNextMember" data-id="${x.idx}" class="chip hover:bg-brand-100 font-bold text-brand-800">${kidEmoji(x.m)} ${shortN(x.m)}</button>`).join("")}</div>` : ""}
          <button type="button" data-act="wzReview" class="btn btn-outline w-full justify-center">${ic("shopping-cart", "!w-4 !h-4")} مراجعة السلة واستكمال الباقي لاحقاً</button>
        </div>` : `
        <div class="space-y-2.5">
          <p class="text-[13px] font-semibold text-emerald-700">${gTxt("اكتمل اختيار كتب جميع الأبناء — جاهز للمراجعة واختيار طريقة السداد.", "اكتمل اختيار كتب جميع الأبناء — جاهزة للمراجعة واختيار طريقة السداد.")}</p>
          <button type="button" data-act="wzReview" class="btn btn-primary btn-lg w-full justify-center">${ic("check")} مراجعة الحجز واختيار السداد ${ic("arrow-right", "rotate-180")}</button>
        </div>`}
      <button type="button" data-act="wzToFamily" class="text-[12.5px] font-semibold text-brand-700 hover:underline">العودة لقائمة العائلة</button>
    </div>`;
}
function wzReviewHTML() {
  const lines = cartLines(), gs = resGroups(lines), t = Emp.totals(), ps = cartPriceStats(lines), maxQ = n(APP.emp.settings.MAX_QTY_PER_BOOK) || 3;
  return `<h1 class="font-display font-bold text-[21px] text-slate-900">${gTxt("مراجعة الحجز", "مراجعة الحجز")}</h1><p class="text-[13px] text-slate-500 mt-1 mb-3.5">${gTxt("راجع كتب كل فرد ويمكنك تعديل العدد أو حذف أي كتاب مباشرة قبل اختيار السداد.", "راجعي كتب كل فرد ويمكنكِ تعديل العدد أو حذف أي كتاب مباشرة قبل اختيار السداد.")}</p>
    ${gs.length ? gs.map(g => `<section class="rounded-2xl ring-1 ring-slate-200 bg-white overflow-hidden mb-3">
      <div class="flex items-center gap-2.5 px-3.5 py-2.5 bg-brand-50/60"><span class="text-[22px]">${g.emoji}</span><div class="flex-1 min-w-0"><b class="block text-[14px] text-slate-900 truncate">${esc(g.title)}</b>${g.sub ? `<span class="text-[11.5px] text-brand-700 font-semibold">${esc(g.sub)}</span>` : ""}</div>
        <div class="text-left shrink-0"><b class="num text-[13.5px] text-brand-800">${groupPriceHTML(g)}</b><div class="text-[11px] text-slate-500">${booksWord(g.count)}</div></div></div>
      <ul class="divide-y divide-slate-100 px-3.5">${g.lines.map(l => `<li class="flex items-center gap-2.5 py-2.5 text-[13px]">
        <div class="flex-1 min-w-0"><div class="font-semibold text-slate-800 leading-snug">${esc(typeof bookLbl === "function" ? bookLbl(Emp.bookMap()[l.code], l.name) : l.name)}</div><div class="text-[11.5px] text-slate-500">${priceMasked() ? PRICE_HIDDEN_HTML : n(l.price) ? calcRtl(l.price, l.qty, n(l.price) * l.qty) : `<span class="text-amber-700">يتسعّر مع الشحنة</span>`}</div></div>
        <div class="stepper scale-90 origin-left shrink-0"><button type="button" data-act="cartInc" data-id="${esc(l.key)}" ${l.qty >= maxQ ? "disabled" : ""}>${ic("plus")}</button><span>${l.qty}</span><button type="button" data-act="cartDec" data-id="${esc(l.key)}">${ic(l.qty === 1 ? "trash-2" : "minus")}</button></div>
      </li>`).join("")}</ul>
      <div class="px-3.5 pb-2.5 pt-1 border-t border-slate-100"><button type="button" class="btn btn-ghost btn-sm text-brand-700" data-act="wzEdit" data-id="${esc(g.lines[0].ben || "")}|${esc(g.lines[0].grade || "")}">${ic("pencil", "!w-3.5 !h-3.5")} تعديل أو إضافة كتب</button></div></section>`).join("")
      : Art.empty("cart", gTxt("لسه ما اخترتش كتب", "لسه ما اخترتيش كتب"), gTxt("ارجع واختار كتب لكل فرد", "ارجعي واختاري كتب لكل فرد"))}
    <div class="rounded-2xl bg-slate-50 p-3.5 text-[13px] space-y-1.5">
      ${ps.allUnpriced ? `<div class="text-[12px] text-amber-800 bg-amber-50 ring-1 ring-amber-200 rounded-lg px-2.5 py-2 leading-relaxed">كل الكتب المختارة (${booksWord(t.count)}) جاري تسعيرها حالياً — سيُثبَّت السعر بخصم العاملين فور التوريد.</div>` : `
      <div class="flex justify-between text-slate-500"><span>${ps.hasMixed ? `المسعّر (${booksWord(ps.pricedQty)}) قبل الخصم` : `${booksWord(t.count)} قبل الخصم`}</span><span class="line-through num">${moneyTxt(t.cover)}</span></div>
      <div class="flex justify-between text-emerald-600 font-semibold"><span>${ps.hasMixed ? "توفيرك في المسعّر" : gTxt("وفّرت", "وفّرتي")}</span><span class="num">${moneyTxt(t.cover - t.net)}</span></div>
      ${ps.hasMixed ? `<div class="text-[11.5px] text-amber-800 bg-amber-50 ring-1 ring-amber-200 rounded-lg px-2.5 py-2 leading-relaxed">+ <b>${booksWord(ps.unpricedQty)}</b> جاري تسعيرها حالياً — ستُضاف للإجمالي تلقائياً بخصم العاملين عند التوريد.</div>` : ""}`}
      <div class="flex justify-between items-baseline pt-1.5 border-t border-slate-200"><b>${ps.hasMixed ? "إجمالي المسعّر حالياً" : "الإجمالي"}</b><span class="text-xl font-bold text-brand-800 num">${ps.allUnpriced ? `<span class="text-[15px] text-amber-700">جاري التسعير</span>` : money(t.net)}</span></div>${ps.allUnpriced || priceMasked() ? "" : discHowHTML()}</div>
    <button class="btn btn-ghost w-full mt-2" data-act="wzToFamily">${ic("plus")} إضافة أو استكمال فرد آخر</button>
    <button class="btn btn-primary btn-lg w-full mt-2" data-act="wzPay" ${t.count ? "" : "disabled"}>${ic("check")} ${gTxt("تمام — السداد والتأكيد", "تمام — السداد والتأكيد")} ←</button>`;
}
function wzPayHTML() {
  return `<h1 class="font-display font-bold text-[22px] text-slate-900">السداد والتأكيد 💳</h1><p class="text-[13.5px] text-slate-500 mt-1 mb-4">${gTxt("اختار طريقة السداد، وبعدها راجع وأكّد الحجز.", "اختاري طريقة السداد، وبعدها راجعي وأكّدي الحجز.")}</p>
    <div class="wiz-pay card card-pad"></div><button class="btn btn-ghost w-full mt-2" data-act="wzReview">${ic("arrow-right")} رجوع للمراجعة</button>`;
}
Router.add("/e/wiz", view => {
  if (!APP.emp.activePhase || !Emp.open()) { view.innerHTML = Art.empty("calendar", "الحجز مغلق حالياً", "تابع الإشعارات لمعرفة موعد الحجز القادم"); return; }
  if (!WZ._loaded) { wzLoad(); WZ._loaded = true; }
  const body = WZ.step === "member" ? wzMember() : WZ.step === "afterMember" ? wzAfterMemberHTML() : WZ.step === "review" ? wzReviewHTML() : WZ.step === "pay" ? wzPayHTML() : wzFamily();
  const topSteps = WZ.step === "member" ? "" : `<div class="sticky top-16 z-20 -mx-4 px-4 lg:mx-0 lg:px-0 pt-2 pb-1 mb-3 bg-slate-50/95 backdrop-blur-md border-b border-slate-200/70">${wzSteps(true)}</div>`;
  view.innerHTML = `<div class="max-w-xl lg:max-w-5xl mx-auto pb-20 md:pb-14">${topSteps}${body}</div>`;
  if (WZ.step === "pay") refreshCartViews();
});
const bagRenderInline = () => { const el = $("#wzBag"); if (el) el.innerHTML = bagHTML(); const pr = $("#wzBagProg"); if (pr) pr.innerHTML = bagProgHTML(); };
on("wizStart", () => { if (!Emp.open()) { toast("الحجز مغلق حالياً", "info"); return Router.go("/e/books"); } if (!wzLoad()) { wzClear(); if (Emp.activeItems().length) WZ.step = "review"; } Router.go("/e/wiz"); });
on("wzHideGuide", () => { wzMarkGuideOff(); WZ.forceGuide = false; Shell.rerender(); });
on("wzGuidePick", v => { wzMarkGuideOff(); WZ.forceGuide = false; if (v === "kids") { Shell.rerender(); KD._addRel = false; kidsEditor(false); } else if (v === "skip") { Shell.rerender(); gbOpen(); } else { Shell.rerender(); } });
on("wzSel", v => { const ks = myKids(); WZ.sel = WZ.sel || ks.map((_, i) => i); const i = +v; WZ.sel = WZ.sel.includes(i) ? WZ.sel.filter(x => x !== i) : WZ.sel.concat(i).sort((a, b) => a - b); wzSave(); Shell.rerender(); });
on("wzSkip", () => gbOpen());

// ================================================================ الحجز بالصف الدراسي — نفس أسلوب «أبنائي»: محادثة خطوة بخطوة
// المرحلة ← الصف ← نوع المدرسة ← الشعبة (لو فيه) ← «خلاص كده ولا هتضيف صف تاني؟» ← ابدأ الحجز (لكل صف: الشنطة/السلسلة/بنفسي)
const GB = { list: [], i: 0, m: null };
const gbBlank = () => ({ _stage: "", grade: "", type: "", track: "", _typeOk: false, _trackOk: false });
function gbHTML() {
  const cat = APP.emp.catalog || {}, stages = uniq((cat.grades || []).map(g => g.stage)), k = GB.list[GB.i] || gbBlank();
  const st = k._stage || ((cat.grades || []).find(g => g.label === k.grade) || {}).stage || "";
  const tracks = k.grade ? gradeTracks(k.grade) : [], typeDone = !!(k.grade && k._typeOk), trackDone = typeDone && (!tracks.length || k._trackOk);
  const types = [["حكومي", "building-2", "عربي"], ["لغات", "graduation-cap", "تجريبي / لغات"], ["أزهر", "book-marked", "معاهد أزهرية"], ["", "layout-grid", "اعرض الكل"]];
  const ready = GB.list.filter(x => x.grade && x._typeOk && (!gradeTracks(x.grade).length || x._trackOk));
  const bubble = t => `<div class="flex items-start gap-2"><span class="w-8 h-8 rounded-full bg-brand-700 text-white flex items-center justify-center shrink-0">${ic("sparkles", "!w-4 !h-4")}</span><div class="rounded-2xl rounded-tr-sm bg-brand-50 ring-1 ring-brand-100 px-3.5 py-2.5 text-[13.5px] text-brand-950 leading-relaxed">${t}</div></div>`;
  const steps = [
    { id: "stage", t: "المرحلة", q: "في أي مرحلة دراسية؟", done: !!st, v: esc(st), body: `<div class="grid grid-cols-2 gap-2">${stages.map(x => `<button class="rounded-2xl px-3 py-3 text-[13.5px] font-bold ring-1 bg-white text-slate-700 ring-slate-200 active:scale-95 transition" data-act="gbStage" data-id="${esc(x)}">${esc(x.replace("المرحلة ", ""))}</button>`).join("")}</div>` },
    { id: "grade", t: "الصف", q: "في سنة كام؟", done: !!k.grade, v: esc(gradeTitle(k.grade || "")), body: `<div class="grid grid-cols-3 gap-2">${(cat.grades || []).filter(g => g.stage === st).map(g => `<button class="h-12 rounded-xl text-[14px] font-bold ring-1 bg-white text-slate-700 ring-slate-200 active:scale-95 transition" data-act="gbGrade" data-id="${esc(g.label)}">${esc(gradeShort(g.label))}</button>`).join("")}</div>` },
    { id: "type", t: "نوع المدرسة", q: "نوع المدرسة إيه؟", done: typeDone, v: esc(k.type || "كل المدارس"), body: `<div class="grid grid-cols-2 gap-2">${types.map(t => `<button class="rounded-2xl p-2.5 text-right ring-1 flex items-center gap-2 bg-white ring-slate-200 active:scale-95 transition" data-act="gbType" data-id="${esc(t[0])}"><span class="w-8 h-8 rounded-lg flex items-center justify-center ${t[0] ? (SCHOOL_TONE[t[0]] || "") : "bg-slate-100 text-slate-500"}">${ic(t[1])}</span><span class="leading-tight"><b class="block text-[13.5px] text-slate-800">${esc(t[0] || "لا أعرف")}</b><span class="block text-[11px] text-slate-500">${esc(t[2])}</span></span></button>`).join("")}</div>` }]
    .concat(tracks.length ? [{ id: "track", t: "الشعبة", q: "الشعبة إيه؟", done: trackDone, v: esc(k.track || "لسه مش محددة"), body: `<div class="grid grid-cols-2 gap-2">${tracks.concat([""]).map(t => `<button class="rounded-2xl px-3 py-2.5 text-[13px] font-bold ring-1 text-right bg-white text-slate-700 ring-slate-200 active:scale-95 transition" data-act="gbTrack" data-id="${esc(t)}">${t ? esc(t) : "لسه مش عارف"}</button>`).join("")}</div>` }] : []);
  const curIx = steps.findIndex(x => !x.done), cur = steps[curIx], done = curIx < 0;
  return `${bubble(GB.list.length > 1 ? `تمام 👌 ${gTxt("كمّل", "كمّلي")} بيانات الصف ده` : `${gTxt("أهلاً بيك", "أهلاً بيكِ")}! هنحجز <b>بالصف الدراسي</b> 📚 — ${gTxt("قولّي", "قوليلي")} الصف ونوع المدرسة، ونجهّز كتبه. ${gTxt("تقدر تضيف", "تقدري تضيفي")} أكتر من صف.`)}
  ${GB.list.length > 1 ? `<div class="flex gap-2 overflow-x-auto mt-3 pb-1" style="scrollbar-width:none">${GB.list.map((x, i) => `<button class="shrink-0 rounded-xl px-3 h-9 text-[12.5px] font-bold ring-1 ${i === GB.i ? "bg-brand-700 text-white ring-brand-700" : x.grade ? "bg-gold-50 ring-gold-200 text-brand-900" : "bg-white ring-slate-200 text-slate-500"}" data-act="gbPick" data-id="${i}">📚 ${x.grade ? esc(gradeShort(x.grade)) : "صف " + (i + 1)}</button>`).join("")}</div>` : ""}
  <div class="rounded-3xl bg-white ring-1 ring-slate-200 shadow-xs p-4 mt-3 space-y-3">
    <div class="flex items-center justify-between"><b class="text-[14.5px] text-slate-900">${GB.list.length > 1 ? "الصف " + (GB.i + 1) : "الصف الدراسي"}</b>${!done ? `<span class="text-[11.5px] font-semibold text-slate-500">خطوة <b class="num text-brand-700">${curIx + 1}</b> من <span class="num">${steps.length}</span></span>` : `<span class="text-[11.5px] font-bold text-emerald-700">${ic("circle-check", "inline -mt-0.5")} جاهز</span>`}</div>
    <div class="flex gap-1">${steps.map((x, i) => `<span class="h-1.5 flex-1 rounded-full ${x.done ? "bg-emerald-500" : i === curIx ? "bg-brand-600" : "bg-slate-200"}"></span>`).join("")}</div>
    ${steps.filter(x => x.done).map(x => `<div class="flex items-center gap-2.5 rounded-2xl bg-slate-50 px-3 py-2"><span class="w-6 h-6 shrink-0 rounded-full bg-emerald-500 text-white flex items-center justify-center">${ic("check", "!w-3.5 !h-3.5")}</span><span class="min-w-0 flex-1 leading-tight"><span class="block text-[10.5px] text-slate-500">${x.t}</span><span class="block text-[13px] font-bold text-slate-800 truncate">${x.v}</span></span><button type="button" class="text-[12px] font-semibold text-brand-700 px-2 py-1 rounded-lg hover:bg-brand-50" data-act="gbGo" data-id="${x.id}">تغيير</button></div>`).join("")}
    ${cur ? `<div class="animate-pop-in rounded-2xl ring-2 ring-brand-100 bg-brand-50/30 p-3.5 space-y-3"><div class="text-[14px] font-bold text-slate-900">${cur.q}</div>${cur.body}</div>` : ""}
  </div>
  ${done ? `<div class="mt-3 space-y-3 animate-pop-in">${bubble(`${esc(gradeTitle(k.grade))}${k.type ? " · مدارس " + esc(k.type) : ""}${k.track ? " · " + esc(k.track) : ""} — ${kidAvail(k) ? `جاهز له <b class="num">${kidAvail(k)}</b> كتاب بخصم العاملين` : "نعرض كتبه أول ما تتسعّر"} ✅<br><b>خلاص كده ولا ${gTxt("هتضيف", "هتضيفي")} صف تاني؟</b>`)}
    <div class="grid grid-cols-2 gap-2"><button class="btn btn-outline justify-center" data-act="gbAdd">${ic("plus")} صف تاني</button><button class="btn btn-primary justify-center" data-act="gbDone">${ic("check")} خلاص — ابدأ</button></div></div>` : ""}
  ${GB.list.length > 1 ? `<button class="btn btn-ghost btn-sm text-rose-600 mt-2" data-act="gbDel">${ic("x")} شيل الصف ده</button>` : ""}`;
}
const gbRender = () => { if (GB.m && GB.m.body) GB.m.body.innerHTML = gbHTML(); };
function gbOpen() {
  if (!Emp.open()) return toast("الحجز مغلق حالياً", "warning");
  GB.list = [gbBlank()]; GB.i = 0;
  GB.m = UI.open(gbHTML(), { title: "📚 الحجز بالصف الدراسي", sub: "خطوة بخطوة — ولكل صف كتبه" });
}
on("gbOpen", () => gbOpen());
on("gbStage", v => { const k = GB.list[GB.i]; k._stage = v; if (k.grade && !(APP.emp.catalog.grades || []).some(g => g.label === k.grade && g.stage === v)) Object.assign(k, { grade: "", _typeOk: false, _trackOk: false, track: "" }); gbRender(); });
on("gbGrade", v => { const k = GB.list[GB.i]; k.grade = v; k._typeOk = false; k._trackOk = false; if (!gradeTracks(v).includes(k.track)) k.track = ""; gbRender(); });
on("gbType", v => { const k = GB.list[GB.i]; k.type = v; k._typeOk = true; gbRender(); if (navigator.vibrate) navigator.vibrate(8); });
on("gbTrack", v => { const k = GB.list[GB.i]; k.track = v; k._trackOk = true; gbRender(); if (navigator.vibrate) navigator.vibrate(8); });
on("gbGo", v => { const k = GB.list[GB.i]; if (v === "stage") Object.assign(k, { _stage: "", grade: "", _typeOk: false, _trackOk: false, track: "" });
  if (v === "grade") Object.assign(k, { _stage: k._stage || ((APP.emp.catalog.grades || []).find(g => g.label === k.grade) || {}).stage || "", grade: "", _typeOk: false, _trackOk: false, track: "" });
  if (v === "type") { k._typeOk = false; k._trackOk = false; } if (v === "track") k._trackOk = false; gbRender(); });
on("gbAdd", () => { GB.list.push(gbBlank()); GB.i = GB.list.length - 1; gbRender(); });
on("gbPick", v => { GB.i = +v; gbRender(); });
on("gbDel", () => { GB.list.splice(GB.i, 1); if (!GB.list.length) GB.list.push(gbBlank()); GB.i = Math.max(0, GB.i - 1); gbRender(); });
on("gbDone", () => {
  const ok = GB.list.filter(x => x.grade && x._typeOk && (!gradeTracks(x.grade).length || x._trackOk)); if (!ok.length) return;
  const go = gradeOrder(); ok.sort((a, b) => (go[a.grade] ?? 99) - (go[b.grade] ?? 99));
  ok.forEach(x => { if (!WZ.temp.some(t => t.grade === x.grade && (t.type || "") === (x.type || "") && (t.track || "") === (x.track || ""))) WZ.temp.push({ name: "", grade: x.grade, type: x.type || "", track: x.track || "" }); });
  WZ.skip = false; WZ.mode = {}; WZ.pub = {}; BAG._for = ""; Emp.bookMode = ""; wzSave();
  if (GB.m) GB.m.close(); GB.m = null;
  const first = ok[0], i = wzMembers().findIndex(m => m._temp && m.grade === first.grade && (m.type || "") === (first.type || ""));
  toast(ok.length > 1 ? `هنحجز لكل صف لوحده — نبدأ بـ ${gradeShort(first.grade)} 📚` : `يلا نحجز كتب ${gradeShort(first.grade)} 📚`, "info");
  setTimeout(() => wzGo("member", i >= 0 ? i : 0), 250);
});
on("wzTempDel", j => { WZ.temp.splice(+j, 1); wzSave(); Shell.rerender(); });
on("wzStart", () => { WZ.mode = {}; WZ.pub = {}; BAG._for = ""; const ms = wzMembers(); const nxt = ms.findIndex((_, idx) => !wzSt("done", idx) && !wzSt("later", idx) && !wzSt("noBooks", idx)); wzGo("member", nxt >= 0 ? nxt : 0); });
on("wzStartOne", idx => { const i = +idx || 0; wzSet("later", i, false); wzSet("noBooks", i, false); delete WZ.mode[i]; delete WZ.pub[i]; BAG._for = ""; wzGo("member", i); });
on("wzToFamily", () => wzGo("family"));
on("wzMode", v => { WZ.mode[WZ.i] = v; wzSave(); if (v === "manual") { wzFocus(wzMembers()[WZ.i]); Emp.wzManual = true; Router.go("/e/books"); scrollTo({ top: 0 }); return; } Shell.rerender(); });
on("wzModeReset", () => { delete WZ.mode[WZ.i]; delete WZ.pub[WZ.i]; BAG._for = ""; wzSave(); Shell.rerender(); });
on("wzPub", p => { WZ.pub[WZ.i] = p; BAG._for = ""; wzSave(); Shell.rerender(); });
const wzNextUnbooked = () => { const ms = wzMembers(); return ms.findIndex((_, idx) => idx !== WZ.i && !wzSt("done", idx) && !wzSt("later", idx) && !wzSt("noBooks", idx)); };
function wzFinishMember() {
  wzGo(wzMembers().length === 1 && cartLines().length ? "review" : "afterMember", WZ.i);
}
on("wzNext", () => {
  BAG.rows.forEach(bagApplyRow);
  wzSet("done", WZ.i, true); wzSet("later", WZ.i, false); wzSet("noBooks", WZ.i, false);
  Emp.dirty = true; refreshCartViews(); BAG._for = ""; BAG.inline = false; wzFinishMember();
});
on("wzNextMember", idx => { const i = +idx; delete WZ.mode[i]; delete WZ.pub[i]; BAG._for = ""; wzGo("member", i); });
on("wzDefer", () => {
  const m = wzMembers()[WZ.i];
  wzSet("later", WZ.i, true); delete WZ.mode[WZ.i]; delete WZ.pub[WZ.i]; BAG._for = "";
  if (m) toast(`تم تأجيل ${wzName(m)} لبعدين — تقدر ترجع له في أي وقت`, "info");
  const nxt = wzNextUnbooked();
  if (nxt >= 0) wzGo("member", nxt); else wzGo("review");
});
on("wzNoBooks", () => {
  wzSet("noBooks", WZ.i, true); delete WZ.mode[WZ.i]; delete WZ.pub[WZ.i]; BAG._for = "";
  const nxt = wzNextUnbooked();
  if (nxt >= 0) wzGo("member", nxt); else wzGo("review");
});
on("wzBack", () => { Emp.wzManual = false; wzSet("done", WZ.i, true); wzSet("later", WZ.i, false); wzSet("noBooks", WZ.i, false); BAG._for = ""; wzFinishMember(); });
on("wzReview", () => wzGo("review"));
on("wzBackReview", () => { Emp.wzManual = false; wzGo("review"); });
on("wzPay", () => { Emp.cartStep = "pay"; wzGo("pay"); });
on("wzEdit", v => { const [ben, grade] = String(v).split("|"); const ms = wzMembers(); let i = ms.findIndex(m => (ben ? kidBen(m) === ben : !kidBen(m) && m.grade === grade)); if (i < 0) { WZ.temp.push({ name: "", grade, type: "" }); i = wzMembers().length - 1; }
  const m = wzMembers()[i], k = wzKey(m);
  if (WZ.guide && WZ.guide[k]) { WZ.mode[i] = "guided"; WZ.guide[k].phase = "summary"; BAG._for = ""; return wzGo("member", i); }
  WZ.mode[i] = "popular"; BAG._for = ""; wzGo("member", i); });
/** ملخص نصي للحجز للمشاركة على واتساب */
function resShareText() {
  const lines = cartLines(), gs = resGroups(lines), t = Emp.totals(), pc = Emp.planCalc(t.net), ps = cartPriceStats(lines);
  if (priceMasked()) return `📚 ${(Brand.get && Brand.get().platform) || "منصة حجز الكتب المخفضة"}\nحجز: ${APP.user.fullName} (${APP.user.empId})\n\n` + gs.map(g => `${g.emoji} ${g.title}${g.sub ? " — " + g.sub : ""}\n` + g.lines.map(l => `• ${l.name}${l.qty > 1 ? " ×" + l.qty : ""}`).join("\n")).join("\n\n") + `\n\nالأسعار تظهر في الفاتورة النهائية بعد التوزيع`;
  const grpTot = g => g.count && !n(g.net) ? "جاري التسعير" : g.unpriced > 0 ? `${fmt(g.net)} ج.م (+ ${g.unpriced} جاري التسعير)` : `${fmt(g.net)} ج.م`;
  return `📚 ${(Brand.get && Brand.get().platform) || "منصة حجز الكتب المخفضة"}\nحجز: ${APP.user.fullName} (${APP.user.empId})\n\n` + gs.map(g => `${g.emoji} ${g.title}${g.sub ? " — " + g.sub : ""}\n` + g.lines.map(l => `• ${l.name}${l.qty > 1 ? " ×" + l.qty : ""} = ${n(l.price) ? fmt(l.qty * n(l.price)) + " ج.م" : "يتسعّر مع الشحنة"}`).join("\n") + `\nالإجمالي: ${grpTot(g)}`).join("\n\n")
    + (ps.allUnpriced ? `\n\nالكتب (${booksWord(t.count)}) جاري تسعيرها حالياً وتُثبَّت بخصم العاملين عند التوريد\nالسداد المختار: ${payLabel()}`
      : `\n\n${ps.hasMixed ? `إجمالي المسعّر (${booksWord(ps.pricedQty)}): ${fmt(t.net)} ج.م (وفّرت ${fmt(t.cover - t.net)} ج.م)\n+ ${booksWord(ps.unpricedQty)} جاري تسعيرها حالياً وتُضاف تلقائياً عند التوريد` : `الإجمالي: ${fmt(t.net)} ج.م (وفّرت ${fmt(t.cover - t.net)} ج.م)`}` + (APP.plan.method === "INSTALLMENT" ? `\nالسداد: ${payLabel()} (من غير مقدم)\n` + pc.rows.map(r => `• ${r.label} (${r.when}): ${fmt(r2(r.amount + r.old))} ج.م`).join("\n") : `\nالسداد: ${payLabel()}`));
}
on("shareWa", () => { window.open("https://wa.me/?text=" + encodeURIComponent(resShareText()), "_blank"); });

// ============================================================ حجوزاتي
Router.add("/e/orders", view => {
  const r = APP.emp, all = Emp.phaseItems(), inv = Emp.invoice(), bm = Emp.bookMap();
  const isCan = i => String(i.Allocation_Status).startsWith("Cancelled"), items = all.filter(i => !isCan(i)), cancelled = all.filter(isCan);
  if (!r.activePhase) { view.innerHTML = Art.empty("books", "لا توجد حجوزات"); return; }
  const paidPct = inv && n(inv.Net_Final_Invoice_Amount) ? n(inv.Total_Paid_Amount) / n(inv.Net_Final_Invoice_Amount) * 100 : 0;
  view.innerHTML = `
  ${UI.pageHead("حجوزاتي", esc(r.activePhase.Phase_Name), (items.length ? `<button class="btn btn-outline btn-sm" data-act="printRes">${ic("download")} طلب الحجز</button>` : "") + (inv ? `<button class="btn btn-outline btn-sm" data-act="printInv">${ic("printer")} الفاتورة</button>` : ""))}
  ${items.length ? `<section class="card card-pad mb-4"><div class="flex items-center gap-2 mb-3"><span class="w-8 h-8 rounded-xl bg-brand-50 text-brand-700 flex items-center justify-center">${ic("truck", "!w-4 !h-4")}</span><b class="text-[14px] text-slate-900">تتبّع حجز ${esc(r.activePhase.Phase_Name)}</b>${(r.myReservations || []).some(h => h.Phase_ID !== APP.phaseId) ? `<span class="mr-auto text-[11px] text-slate-500">لمرحلة تانية غيّرها من فوق</span>` : ""}</div>${tracker(items)}</section>` : ""}
  <div class="grid gap-4 lg:gap-6 lg:grid-cols-[1fr_360px] items-start">
    <div class="space-y-3">
      ${items.length ? resGroups(items.map(i => ({ item: i, ben: i.Beneficiary || "", grade: (bm[i.Book_ID] || {}).Grade, qty: n(i.Requested_Qty), price: i.Unit_Emp_Price, cover: (bm[i.Book_ID] || {}).Cover_Price }))).map(g => `
      <div class="flex items-center gap-2.5 pt-2 first:pt-0"><span class="text-[24px] leading-none">${g.emoji}</span><div class="flex-1 min-w-0"><b class="block text-slate-900 text-[15.5px] truncate">${esc(g.title)}</b>${g.sub ? `<span class="text-[12px] text-brand-700 font-semibold">${esc(g.sub)}</span>` : ""}</div><div class="text-left"><b class="num text-brand-800">${!priceMasked() && g.count && !n(g.net) ? `<span class="text-amber-700 text-[12px]">جاري التسعير</span>` : moneyTxt(g.net)}</b><div class="text-[11px] text-slate-500">${booksWord(g.count)}</div></div></div>
      ${g.lines.map(l => { const i = l.item;
        const req = n(i.Requested_Qty), al = n(i.Allocated_Qty), dl = n(i.Delivered_Qty), rem = Math.max(0, req - dl), b = bm[i.Book_ID] || {}, [c1, c2] = toneOf(b.Subject);
        return `<article class="card p-4">
          <div class="flex items-start gap-3">
            ${b.Cover_URL ? `<button type="button" class="w-16 h-[5.5rem] rounded-lg shrink-0 overflow-hidden ring-1 ring-slate-200 bg-slate-50 shadow-xs active:scale-95 transition" data-act="coverZoom" data-id="${esc(b.Book_ID)}" aria-label="تكبير الغلاف"><img src="${esc(b.Cover_URL)}" alt="غلاف ${esc(b.Book_Name || "")}" loading="lazy" decoding="async" class="w-full h-full object-cover"></button>`
              : pubLogo(b.Publisher, b.Subject) ? `<div class="w-16 h-[5.5rem] rounded-lg shrink-0 ring-1 ring-slate-200 bg-white flex flex-col"><span class="h-1.5 rounded-t-lg" style="background:${c1}"></span><span class="flex-1 flex items-center justify-center p-1.5"><img src="${esc(pubLogo(b.Publisher, b.Subject))}" alt="${esc(b.Publisher || "")}" loading="lazy" class="max-w-full max-h-full object-contain"></span></div>`
              : `<div class="w-16 h-[5.5rem] rounded-lg shrink-0 flex items-center justify-center text-white text-xl" style="background:linear-gradient(140deg,${c1},${c2})">${ic("book-open")}</div>`}
            <div class="flex-1 min-w-0"><h3 class="font-bold text-slate-900 leading-snug">${esc(b.Book_Name || i.Book_ID)}${carriedTag(i)}</h3><div class="mt-1.5">${stagePill(itemStage(i))}</div>
              <div class="text-[12px] text-slate-500 mt-0.5">${esc(b.Grade || "")} · ${priceMasked() ? PRICE_HIDDEN_TXT : n(i.Unit_Emp_Price) ? fmt(i.Unit_Emp_Price) + " ج.م للكتاب" : "🚚 جاري التسعير"}</div>
              <div class="text-[11.5px] text-slate-400 mt-0.5 flex items-center gap-1">${ic("clock")} وقت الحجز <span dir="ltr" class="num">${esc(prettyDate(String(i.Priority_Timestamp || "").slice(0, 16)))}</span></div></div>
          </div>
          <div class="grid grid-cols-4 gap-2 mt-3.5 text-center">${[["حجزت", req, "text-slate-800"], ["جاهز للتسليم", Math.max(0, al - dl), "text-brand-700"], ["استلمت", dl, "text-emerald-600"], ["متبقٍ", rem, rem ? "text-amber-600" : "text-emerald-600"]].map(x => `<div class="rounded-xl bg-slate-50 py-2"><div class="text-[11px] text-slate-500">${x[0]}</div><div class="font-bold num ${x[2]}">${x[1]}</div></div>`).join("")}</div>
          ${n(i.Returned_Qty) ? `<div class="text-[11.5px] text-slate-500 mt-1.5">رجّعت ${fmt(i.Returned_Qty)}</div>` : ""}
          ${b.Book_Status === "Not_Yet_Printed" && al < req ? `<div class="mt-2.5 text-[12px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 flex gap-1.5">${ic("clock", "mt-0.5 shrink-0")}<span>لم يُطبع من الناشر بعد — سيُخصَّص ويُسَلَّم فور وصوله من المكتبة</span></div>` : ""}
          ${i.Unallocated_Reason ? `<div class="mt-2.5 text-[12px] text-amber-700 bg-amber-50 rounded-lg px-2.5 py-1.5 flex gap-1.5">${ic("info", "mt-0.5")}${esc(i.Unallocated_Reason)}</div>` : ""}
        ${typeof retLine === "function" ? retLine(i) : ""}
        </article>`;
      }).join("")}`).join("") + cancelledBox(cancelled, bm) : cancelled.length ? cancelledBox(cancelled, bm, true) : `<div class="card">${Art.empty("cart", "لسه ما حجزتش كتب", Emp.open() ? "الحجز مفتوح — اختار كتب أولادك في دقيقة 😊" : (r.activePhase.Effective_Status || r.activePhase.Phase_Status) === "Scheduled" ? `الحجز يبدأ يوم ${day(r.activePhase.Start_DateTime)} — جهّز بيانات أولادك وتصفّح الكتب الآن.` : "", Emp.open() ? `<a href="#/e/books" class="btn btn-primary mt-5">${ic("library")} ابدأ الحجز</a>` : (r.activePhase.Effective_Status || r.activePhase.Phase_Status) === "Scheduled" ? `<a href="#/e/books" class="btn btn-outline mt-5">${ic("library")} تصفّح الكتب</a>` : "")}</div>`}
    </div>
    <aside class="space-y-4 lg:sticky lg:top-24">
      ${inv ? (() => {
        const otherCr = Math.round((r.myInvoices || []).filter(x => x.Emp_Inv_ID !== inv.Emp_Inv_ID).reduce((s, x) => s + n(x.Credit_Balance), 0) * 100) / 100;
        const invRem = n(inv.Remaining_Balance);
        const netRem = Math.max(0, Math.round((invRem - otherCr) * 100) / 100);
        return `<section class="card overflow-hidden">
        <div class="hero text-white p-5"><div class="text-brand-200 text-sm">صافي فاتورتك</div><div class="text-3xl font-bold num mt-1">${money(inv.Net_Final_Invoice_Amount)}</div>
          <div class="mt-3">${UI.progress(paidPct, "bg-gold-400")}</div><div class="flex justify-between text-[12px] text-brand-200 mt-1.5"><span>مسدد ${moneyTxt(inv.Total_Paid_Amount)}</span><span>${Math.round(paidPct)}%</span></div></div>
        <div class="p-4 grid grid-cols-2 gap-2">${UI.stat("قبل الخصم", `<span class="line-through text-slate-400">${fmt(inv.Total_Cover_Amount)}</span>`)}${UI.stat("وفّرت", `<span class="text-emerald-600">${moneyTxt(inv.Total_Savings)}</span>`)}${planIsInst(inv) ? UI.stat("عند الاستلام", `<span class="text-emerald-600">مفيش مقدم</span>`) : UI.stat("عند الاستلام", moneyTxt(inv.Down_Payment_Required))}${UI.stat(otherCr > 0 && invRem > 0 ? "صافي المطلوب" : "المتبقي", `<span class="${netRem ? "text-rose-600" : "text-emerald-600"}">${moneyTxt(netRem)}</span>`)}
          ${otherCr > 0 && invRem > 0 ? `<div class="col-span-2 rounded-xl bg-emerald-50 text-emerald-700 text-xs p-2.5 font-semibold num">بعد خصم رصيدك السابق (${moneyTxt(otherCr)}) من متبقي الفاتورة (${moneyTxt(invRem)})</div>` : ""}
          ${n(inv.Credit_Balance) ? `<div class="col-span-2 rounded-xl bg-emerald-50 text-emerald-700 text-sm p-3 font-semibold">لك رصيد مستحق الرد ${moneyTxt(inv.Credit_Balance)}</div>` : ""}</div>
        <div class="px-4 pb-4 flex items-center justify-between text-[12px] text-slate-500"><span>${esc(inv.Emp_Inv_ID)}</span>${pill(inv.Invoice_Status)}</div></section>`;
      })()
        : items.length ? `<section class="card card-pad"><div class="flex gap-3"><span class="w-11 h-11 rounded-2xl bg-brand-50 text-brand-600 flex items-center justify-center text-xl shrink-0">${ic("receipt")}</span><div><div class="font-bold text-slate-900">الفاتورة لسه ما صدرتش</div><p class="text-[13px] text-slate-500 mt-1 leading-relaxed">بتصدر أول ما كتبك تبقى جاهزة للتسليم، والأقساط بتبدأ من يوم الاستلام.</p></div></div></section>` : ""}
    </aside>
  </div>`;
});
/** الطلبات الملغية: مطوية تحت أيقونة «طلباتي الملغية» */
function cancelledBox(list, bm, open) {
  if (!list.length) return "";
  const q = list.reduce((a, i) => a + n(i.Requested_Qty), 0);
  return `<details class="card overflow-hidden mt-2" ${open ? "open" : ""}><summary class="list-none cursor-pointer flex items-center gap-3 p-3.5">
      <span class="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">${ic("ban")}</span>
      <span class="flex-1"><b class="block text-[14px] text-slate-800">طلباتي الملغية</b><span class="block text-[11.5px] text-slate-500">${booksWord(q)} — اضغط للعرض</span></span>${ic("chevron-down", "text-slate-400")}</summary>
    <ul class="divide-y divide-slate-100 border-t border-slate-100">${list.map(i => { const b = bm[i.Book_ID] || {};
      return `<li class="flex items-center gap-2.5 px-3.5 py-2.5 text-[13px]"><span class="flex-1 min-w-0"><span class="block font-semibold text-slate-700 line-through decoration-rose-300 truncate">${esc(b.Book_Name || i.Book_ID)}</span><span class="block text-[11px] text-slate-500">${esc(b.Grade || "")}${i.Beneficiary ? " · " + esc(i.Beneficiary) : ""}</span></span><span class="num text-slate-500">×${fmt(i.Requested_Qty)}</span><span class="text-[11px] font-bold text-rose-600 bg-rose-50 rounded-full px-2 py-0.5">ملغي</span></li>`; }).join("")}</ul></details>`;
}
/** بيانات العضو للمستندات */
const docEmp = () => { const u = APP.user; return { name: u.fullName, id: u.empId, dept: u.department, mobile: u.mobile }; };
on("printInv", () => {
  const inv = Emp.invoice(), bm = Emp.bookMap(), r = APP.emp; if (!inv) return;
  const h = r.myReservations.find(x => x.Res_ID === inv.Res_ID) || {};
  const priorCredit = Math.round((r.myInvoices || []).filter(x => x.Emp_Inv_ID !== inv.Emp_Inv_ID).reduce((s, x) => s + n(x.Credit_Balance), 0) * 100) / 100;
  Doc.show("فاتورة " + inv.Emp_Inv_ID, Doc.invoice({ no: inv.Emp_Inv_ID, date: inv.Issue_Date, phase: r.activePhase.Phase_Name, status: inv.Invoice_Status, method: inv.Payment_Plan_Type, count: n(inv.Installments_Count), emp: docEmp(),
    lines: Emp.phaseItems().map(i => ({ code: i.Book_ID, name: (bm[i.Book_ID] || {}).Book_Name || i.Book_ID, grade: (bm[i.Book_ID] || {}).Grade, ben: i.Beneficiary, req: n(i.Requested_Qty), choice: i.Waitlist_Choice, alloc: n(i.Allocated_Qty), deliv: n(i.Delivered_Qty), ret: n(i.Returned_Qty), price: i.Unit_Emp_Price, cover: i.Unit_Cover_Price })),
    adj: n(h.Invoice_Adjustment), adjReason: h.Adjustment_Reason, paid: inv.Total_Paid_Amount, remaining: inv.Remaining_Balance, credit: inv.Credit_Balance, priorCredit, merged: !!inv.Plan_Merged_With, extended: !!inv.Plan_Exception,
    schedule: Emp.installments().map(x => ({ label: x.Admin_Custom_Notes || "قسط " + x.Installment_No, due: x.Due_Date, amount: x.Scheduled_Amount, paid: x.Paid_Amount, status: x.Status })) }), { file: inv.Emp_Inv_ID, ref: inv.Emp_Inv_ID });
});
/** طلب الحجز كمستند (صورة أو PDF) — من السلة الحالية */
on("printRes", () => {
  const r = APP.emp, bm = Emp.bookMap(), h = r.myReservations.find(x => x.Phase_ID === APP.phaseId) || {};
  const lines = cartLines();
  if (!lines.length) return toast("السلة فاضية", "info");
  const tsMap = {};
  Emp.activeItems().forEach(i => { const k = ck(i.Book_ID, i.Beneficiary || ""), t = i.Priority_Timestamp || ""; if (t && (!tsMap[k] || t < tsMap[k])) tsMap[k] = t; });
  lines.forEach(l => { l.ts = tsMap[l.key] || ""; });
  // تقسيم الطلب حسب الابن وصفه
  resGroups(lines).forEach((g, gi) => g.lines.forEach(l => { l.grp = g.emoji + " " + g.title + (g.sub ? " — " + g.sub : ""); l._g = gi; }));
  lines.sort((a, b) => a._g - b._g);
  const pc = Emp.planCalc(Emp.totals().net);
  Doc.show("طلب حجز", Doc.reservation({ no: h.Res_ID || "مسودة", date: h.Created_At || new Date().toISOString(), phase: r.activePhase.Phase_Name, status: Emp.dirty || !h.Res_ID ? "غير محفوظ" : "مؤكد", emp: docEmp(), lines,
    plan: { method: APP.plan.method, rows: Emp.dirty || !priceMasked() ? pc.rows : [], old: pc.merge ? pc.merge.old : 0 } }), { file: "طلب-حجز-" + (h.Res_ID || APP.user.empId), ref: Emp.dirty ? "" : h.Res_ID });
});
on("printRcptE", no => {
  const p = APP.emp.myPayments.find(x => x.Receipt_No === no); if (!p) return; const inv = APP.emp.myInvoices.find(i => i.Emp_Inv_ID === p.Emp_Inv_ID) || {};
  Doc.show("إيصال " + no, Doc.receipt({ no, date: p.Payment_Date, emp: docEmp(), amount: p.Amount, method: p.Payment_Method, ref: p.Transaction_Ref, inv: p.Emp_Inv_ID, net: inv.Net_Final_Invoice_Amount, remaining: inv.Remaining_Balance, collector: p.Collected_By }), { file: no, ref: no });
});

// (مسار /e/pay مُعرَّف بالكامل في emp-extra.js)

// ============================================================ حسابي
let ME_MORE = false;
Router.add("/e/me", view => {
  const r = APP.emp, u = APP.user, p = (r.employee && r.employee.profile) || {}, acc = empNetAccount();
  const canReqEdit = !!(r.employee && r.employee.editPermitted);
  const myReqs = (r.myChangeRequests || []).slice().sort((a, b) => String(b.Created_At || "").localeCompare(String(a.Created_At || "")));
  const REQ_LBL = { Mobile: "الموبايل الأساسي", Mobile2: "موبايل إضافي", Email: "البريد الإلكتروني", Address: "العنوان", Qualification: "المؤهل", Specialization: "التخصص", Marital_Status: "الحالة الاجتماعية", Department: "جهة العمل", Job_Title: "الوظيفة" };
  const row = (icon, lbl, val) => `<div class="flex items-center gap-3 px-4 py-3"><span class="w-9 h-9 rounded-xl bg-slate-50 text-slate-500 flex items-center justify-center shrink-0">${ic(icon, "!w-4 !h-4")}</span><span class="flex-1 text-slate-500 text-[13.5px]">${lbl}</span><span class="font-semibold text-slate-900 text-[13.5px] text-left break-words">${val}</span></div>`;
  const netRowVal = acc.netCredit > 0
    ? `<span class="text-emerald-700">لك رصيد ${moneyTxt(acc.netCredit)}</span>`
    : acc.netDue > 0
      ? `<span class="text-rose-600">عليك ${moneyTxt(acc.netDue)}${acc.lah > 0 ? ` <span class="text-[11px] text-emerald-700 font-normal">(بعد خصم ${fmt(acc.lah)})</span>` : ""}</span>`
      : `<span class="text-emerald-700">متزن (0 ج.م)</span>`;
  const reqsHtml = myReqs.length ? `<section class="card card-pad space-y-2">
    <div class="text-xs font-bold text-slate-700 flex items-center gap-1.5">${ic("inbox", "text-brand-600 !w-4 !h-4")} طلبات تعديل بياناتي</div>
    ${myReqs.slice(0, 5).map(rq => {
      let ch = {}; try { ch = JSON.parse(rq.Changes_JSON || "{}"); } catch (_) {}
      const stP = rq.Status === "Pending" ? pill("", "بانتظار موافقة الإدارة", "amber") : rq.Status === "Approved" ? pill("", "تم الاعتماد والتحديث", "green") : pill("", "مرفوض", "red");
      return `<div class="rounded-xl bg-slate-50 ring-1 ring-slate-200/70 p-3 text-xs">
        <div class="flex items-center justify-between gap-2 mb-1.5"><span class="text-slate-500 num">${esc(dt(rq.Created_At))}</span>${stP}</div>
        <div class="flex flex-wrap gap-1.5">${Object.keys(ch).map(k => `<span class="rounded-lg bg-white ring-1 ring-slate-200 px-2 py-0.5"><b>${esc(REQ_LBL[k] || k)}:</b> ${esc((ch[k] && ch[k].to) || "—")}</span>`).join("")}</div>
        ${rq.Review_Note ? `<div class="text-[11px] text-slate-600 mt-1.5">ملاحظة الإدارة: ${esc(rq.Review_Note)}</div>` : ""}
      </div>`;
    }).join("")}
  </section>` : "";

  const moreFields = [
    p.gradeTitle ? row("award", "الدرجة الوظيفية", esc(p.gradeTitle)) : "",
    p.unionOrg ? row("users", "التنظيم النقابي", esc(p.unionOrg)) : "",
    p.hireDate ? row("calendar", "تاريخ التعيين", `<span class="num font-mono">${esc(p.hireDate)}</span>`) : "",
    p.retirementDate ? row("calendar-clock", "تاريخ المعاش", `<span class="num font-mono">${esc(p.retirementDate)}</span>`) : "",
    p.insuranceNo ? row("shield", "الرقم التأميني", `<span class="num font-mono">${esc(p.insuranceNo)}</span>`) : "",
    p.mobile2 ? row("smartphone", "موبايل إضافي", `<span class="num font-mono" dir="ltr">${esc(p.mobile2)}</span>`) : "",
    p.email ? row("mail", "البريد الإلكتروني", `<span class="text-xs font-mono break-all" dir="ltr">${esc(p.email)}</span>`) : "",
    p.address ? row("map-pin", "العنوان", esc(p.address)) : "",
    p.qualification ? row("graduation-cap", "المؤهل الدراسي", esc(p.qualification + (p.specialization ? " — " + p.specialization : ""))) : "",
    p.maritalStatus ? row("heart", "الحالة الاجتماعية", esc(p.maritalStatus)) : "",
    row("calendar-check", "التقسيط", r.employee.installmentAllowed ? "مسموح" : "غير مسموح"),
    row("scale", "الحد الائتماني", moneyTxt(r.employee.creditLimit)),
    row("badge-percent", "خصم العاملين", fmt(r.settings.UNIFIED_EMP_DISCOUNT_PCT) + "%"),
    row("smartphone", "حساب التحويل", esc(r.settings.CASH_ACCOUNT_HOLDER || "—"))
  ].filter(Boolean).join("");

  view.innerHTML = `
  <div class="max-w-2xl lg:max-w-5xl mx-auto space-y-4">
    <section class="hero rounded-4xl text-white p-6 shadow-lift">
      <div class="flex items-center gap-4">
        ${UI.avatar(p.fullName || u.fullName, "w-16 h-16 text-xl ring-2 ring-white/25")}
        <div class="min-w-0 flex-1">
          <h1 class="font-bold leading-snug break-words" style="font-size:clamp(16px,4.6vw,22px)">${esc(p.fullName || u.fullName)}</h1>
          <div class="text-brand-200 text-xs sm:text-sm mt-0.5">${esc([p.jobTitle || u.jobTitle, p.department || u.department].filter(Boolean).join(" · ") || "—")}</div>
          <div class="flex flex-wrap items-center gap-1.5 mt-2">
            <span class="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-mono num">رقم وظيفي ${esc(u.empId)}</span>
            ${p.memberState ? `<span class="rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-white" style="background:rgba(245,158,11,.35)">${esc(p.memberState)}</span>` : ""}
            ${p.unionOrg ? `<span class="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold">${esc(p.unionOrg)}</span>` : ""}
          </div>
        </div>
      </div>
    </section>

    <section class="card overflow-hidden">
      <header class="px-4 py-3 bg-slate-50/90 border-b border-slate-100 flex items-center justify-between gap-2">
        <span class="font-bold text-xs text-slate-700 flex items-center gap-1.5">${ic("id-card", "text-brand-600 !w-4 !h-4")} بياناتي الأساسية</span>
        ${canReqEdit
          ? `<button type="button" class="btn btn-primary btn-xs" data-act="empReqEdit">${ic("pencil")} طلب تعديل</button>`
          : `<span class="text-[11px] text-slate-400">${ic("lock", "inline !w-3 !h-3")} التعديل بتصريح</span>`}
      </header>
      <div class="divide-y divide-slate-100">
        ${row("building-2", "جهة العمل / الإدارة", esc(p.department || u.department || "—"))}
        ${row("briefcase", "الوظيفة", esc(p.jobTitle || u.jobTitle || "—"))}
        ${row("phone", "الموبايل", `<span class="num font-mono" dir="ltr">${esc(p.mobile || u.mobile || "—")}</span>`)}
        ${row("wallet", "صافي الحساب", `<a href="#/e/pay" class="hover:underline">${netRowVal}</a>`)}
      </div>
      ${ME_MORE ? `<div class="divide-y divide-slate-100 border-t border-slate-100 bg-slate-50/40">${moreFields}</div>` : ""}
      <button type="button" data-act="meToggleMore" class="w-full px-4 py-2.5 bg-slate-50/80 hover:bg-slate-100/80 border-t border-slate-100 text-xs font-bold text-brand-700 flex items-center justify-center gap-1.5 transition">
        ${ic(ME_MORE ? "chevron-up" : "chevron-down", "!w-4 !h-4")} ${ME_MORE ? "إخفاء التفاصيل الإضافية" : "عرض المزيد من بياناتي"}
      </button>
    </section>

    ${reqsHtml}

    <section class="card overflow-hidden">
      <header class="px-4 py-2.5 bg-slate-50/90 border-b border-slate-100 text-xs font-bold text-slate-600">الأسرة والكتب</header>
      <div class="divide-y divide-slate-100" data-me-fam>
        <button data-act="kidsEdit" class="w-full flex items-center gap-3 px-4 py-3.5 text-right hover:bg-slate-50"><span class="w-10 h-10 rounded-xl bg-gold-50 text-gold-700 flex items-center justify-center">${ic("users")}</span><span class="flex-1"><b class="block text-[14.5px] text-slate-800">أسرتي وأبنائي (${fmt(allKids().length)})</b><span class="block text-[12px] text-slate-500">${allKids().length ? allKids().map((k, i) => esc(kidName(k, i)) + " (" + esc(isNonBookKid(k) ? nonBookShort(k) : k.grade ? gradeShort(k.grade) : "حدّد الصف") + ")").join("، ") : "أضف أفراد أسرتك وأبناءك لحجز أسرع"}</span></span>${ic("chevron-left", "text-slate-300")}</button>
      </div>
    </section>

    <section class="card overflow-hidden">
      <header class="px-4 py-2.5 bg-slate-50/90 border-b border-slate-100 text-xs font-bold text-slate-600">التطبيق والعرض</header>
      <div class="divide-y divide-slate-100" data-me-app>
        ${Shell.empPhases(r).length > 1 ? `<button data-act="pickPhase" class="w-full flex items-center gap-3 px-4 py-3.5 text-right hover:bg-slate-50"><span class="w-10 h-10 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center">${ic("calendar-range")}</span><span class="flex-1 font-semibold">تغيير المرحلة</span>${ic("chevron-left", "text-slate-400")}</button>` : ""}
        <button data-act="installApp" class="w-full flex items-center gap-3 px-4 py-3.5 text-right hover:bg-slate-50"><span class="w-10 h-10 rounded-xl bg-gold-50 text-gold-600 flex items-center justify-center">${ic("smartphone")}</span><span class="flex-1"><b class="block text-[14.5px] text-slate-800">تثبيت كتطبيق على الموبايل</b><span class="block text-[12px] text-slate-500">أيقونة سريعة على الشاشة الرئيسية</span></span>${ic("chevron-left", "text-slate-400")}</button>
      </div>
    </section>

    <section class="card overflow-hidden">
      <header class="px-4 py-2.5 bg-slate-50/90 border-b border-slate-100 text-xs font-bold text-slate-600">المساعدة والحساب</header>
      <div class="divide-y divide-slate-100">
        <button data-act="faq" class="w-full flex items-center gap-3 px-4 py-3.5 text-right hover:bg-slate-50"><span class="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center">${ic("info")}</span><span class="flex-1 font-semibold">أسئلة شائعة</span>${ic("chevron-left", "text-slate-300")}</button>
        <button data-act="contact" class="w-full flex items-center gap-3 px-4 py-3.5 text-right hover:bg-slate-50"><span class="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">${ic("headset")}</span><span class="flex-1"><b class="block text-[14.5px] text-slate-800">تواصل مع المسؤول</b><span class="block text-[12px] text-slate-500">واتساب · اتصال · بريد</span></span>${ic("chevron-left", "text-slate-300")}</button>
        <button data-act="logout" class="w-full flex items-center gap-3 px-4 py-3.5 text-right text-rose-600 hover:bg-rose-50/50"><span class="w-10 h-10 rounded-xl bg-rose-50 flex items-center justify-center">${ic("log-out")}</span><span class="flex-1 font-semibold">تسجيل الخروج</span></button>
      </div>
    </section>
  </div>`;
});
on("meToggleMore", () => { ME_MORE = !ME_MORE; Shell.rerender(); });
on("empReqEdit", async () => {
  const p = (APP.emp && APP.emp.employee && APP.emp.employee.profile) || {};
  const v = await UI.form({
    title: "طلب تعديل بياناتي",
    intro: "عدّل الحقول التي تريد تحديثها فقط، وسيُرسل الطلب لمسؤول المبادرة للمراجعة والاعتماد قبل التطبيق.",
    wide: true,
    icon: "pencil",
    ok: "إرسال الطلب للإدارة",
    fields: [
      { name: "Mobile", label: "الموبايل الأساسي", type: "tel", cols: 1, value: p.mobile || "" },
      { name: "Mobile2", label: "موبايل إضافي", type: "tel", cols: 1, value: p.mobile2 || "" },
      { name: "Email", label: "البريد الإلكتروني", cols: 1, value: p.email || "" },
      { name: "Address", label: "العنوان", cols: 1, value: p.address || "" },
      { name: "Qualification", label: "المؤهل الدراسي", cols: 1, value: p.qualification || "" },
      { name: "Specialization", label: "التخصص", cols: 1, value: p.specialization || "" },
      { name: "Marital_Status", label: "الحالة الاجتماعية", type: "select", cols: 1, value: p.maritalStatus || "", options: [["", "—"], ["أعزب", "أعزب"], ["متزوج", "متزوج"], ["مطلق", "مطلق"], ["أرمل", "أرمل"]] },
      { name: "Department", label: "جهة العمل / الإدارة", cols: 1, value: p.department || "" },
      { name: "Job_Title", label: "الوظيفة", cols: 1, value: p.jobTitle || "" },
      { name: "reason", label: "ملاحظة أو سبب التعديل (اختياري)", placeholder: "مثلاً: تغيير رقم الموبايل أو العنوان" }
    ]
  });
  if (!v) return;
  const reason = v.reason || "";
  delete v.reason;
  const r = await call("SUBMIT_EMP_CHANGE_REQUEST", { changes: v, reason }, { block: true });
  toast(r.message, r.success ? "success" : "danger");
  if (r.success) { await Emp.load(); Shell.rerender(); }
});
