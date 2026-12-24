/* ============================================================================
 * التقارير والتصفية
 * ========================================================================== */
"use strict";
const REPORTS = [
  ["R14", "chart-pie", "التصفية المالية والمخزنية", "نتيجة المبادرة والنقدية وحساب المكتبة والمديونيات"],
  ["R01", "notebook-pen", "حجوزات الموظفين", "تفصيلي بكل نسخة ووقت حجزها"],
  ["R02", "clipboard-list", "الحصر التجميعي", "لكل كتاب: محجوز ومخصص ومُسلَّم"],
  ["R03", "scale", "فروق فواتير المكتبة", "نقص وزيادة وتالف ولم يُطبع"],
  ["R04", "list-ordered", "وقت الحجز والتخصيص", "ترتيب كل كتاب بوقت الحجز"],
  ["R05", "hourglass", "قائمة المنتظرين", "من لم يُخصَّص له بعد"],
  ["R06", "receipt", "فواتير الموظفين", "الأرصدة والمسدد والمتبقي"],
  ["R07", "calendar-clock", "الأقساط والمتأخرات", "المستحق مرتباً بالتاريخ"],
  ["R08", "wallet", "التحصيلات اليومية", "حسب الوسيلة"],
  ["R09", "landmark", "كشف حساب المكتبة", "مدين ودائن ورصيد"],
  ["R10", "coins", "المصروفات", "كل مصروفات المبادرة"],
  ["R11", "arrow-left-right", "حركة المخزون", "كل حركة وارد ومنصرف"],
  ["R12", "boxes", "أرصدة المخزن", "الرصيد الحالي وقيمته"],
  ["R13", "trending-up", "هامش كل كتاب", "يكشف الكتب المباعة بخسارة"]
];
const globalReport = id => ["R08","R09","R10","R11","R12","R14","R18"].includes(id);
function reportScopeLabel() {
  if (globalReport(Rep.sel)) return "كل المراحل";
  if (Rep.sel !== "R17") return phaseObj().Phase_Name || "";
  return RSC.mode==="cur" ? "آخر ٤ مراحل" : RSC.mode==="pick" ? "المراحل المختارة" : "كل المراحل";
}
const Rep = { sel: "R14" };

// تصنيف التقارير بألوان: الحجز (بنفسجي) · المال (أخضر) · المكتبة والمخزن (أزرق) · تحليلات (ذهبي)
const REP_CAT = { R01: "res", R02: "res", R04: "res", R05: "res", R14: "fin", R06: "fin", R07: "fin", R08: "fin", R10: "fin", R03: "sup", R09: "sup", R11: "sup", R12: "sup", R00: "ana", R13: "ana", R15: "ana", R16: "ana", R17: "ana" };
const REP_TONE = {
  res: { n: "الحجز", g: "from-brand-600 to-brand-800", soft: "bg-brand-50 text-brand-700 ring-brand-200", dot: "bg-brand-500" },
  fin: { n: "المال", g: "from-emerald-500 to-emerald-700", soft: "bg-emerald-50 text-emerald-700 ring-emerald-200", dot: "bg-emerald-500" },
  sup: { n: "المكتبة والمخزن", g: "from-sky-500 to-sky-700", soft: "bg-sky-50 text-sky-700 ring-sky-200", dot: "bg-sky-500" },
  ana: { n: "تحليلات", g: "from-amber-400 to-amber-600", soft: "bg-amber-50 text-amber-700 ring-amber-200", dot: "bg-amber-500" }
};
// التقارير الأساسية الظاهرة دائماً: المجلس · الحجوزات · الحصر · التصفية · التحصيل — والباقي «تقارير تفصيلية»
const REP_CORE = ["R00", "R01", "R02", "R14", "R08"];
on("repMore", () => { Rep.more = !(Rep.more || REPORTS.some(r => !REP_CORE.includes(r[0]) && r[0] === Rep.sel)); Shell.rerender(); });
const repTone = id => REP_TONE[REP_CAT[id] || "ana"];
Router.add("/a/reports", view => {
  const cur = REPORTS.find(r => r[0] === Rep.sel) || REPORTS[0], t = repTone(cur[0]);
  const tile = r => { const tt = repTone(r[0]), on = r[0] === Rep.sel;
    return `<button data-act="pickRep" data-id="${r[0]}" class="rep-tile shrink-0 snap-start w-[8.6rem] lg:w-full text-right rounded-2xl p-2.5 ring-1 transition active:scale-[.98] ${on ? `bg-gradient-to-br ${tt.g} text-white ring-transparent shadow-lg` : "bg-white ring-slate-200 hover:ring-brand-300"}">
      <span class="flex lg:items-center gap-2.5 lg:flex-row flex-col"><span class="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${on ? "bg-white/20 text-white" : tt.soft + " ring-1"}">${ic(r[1])}</span>
      <span class="min-w-0"><span class="block text-[12.5px] font-bold leading-snug ${on ? "text-white" : "text-slate-800"}">${r[2]}</span><span class="hidden lg:block text-[11px] truncate ${on ? "text-white/80" : "text-slate-400"}">${r[3]}</span></span></span></button>`; };
  const cats = Object.keys(REP_TONE);
  view.innerHTML = `<section class="relative overflow-hidden rounded-3xl p-4 sm:p-5 mb-4 text-white shadow-lg" style="background:radial-gradient(circle at 85% 0%,#8b55cc 0,#4c1d95 45%,#2a1347 100%)">
      <div class="absolute -left-10 -bottom-12 w-40 h-40 rounded-full bg-gold-400/20 blur-2xl"></div>
      <div class="relative flex items-center gap-3"><span class="w-12 h-12 rounded-2xl bg-white/15 ring-1 ring-white/25 flex items-center justify-center text-[22px]">${ic("chart-column")}</span>
        <div class="flex-1 min-w-0"><h1 class="font-display font-bold text-[21px] leading-tight">التقارير والتصفية</h1><p class="text-[12.5px] text-white/75">${esc(phaseObj().Phase_Name || "")} · ${fmt(REPORTS.length)} تقرير جاهز للطباعة والتصدير</p></div></div>
      <div class="relative flex flex-wrap gap-1.5 mt-3">${cats.map(c => `<span class="inline-flex items-center gap-1.5 rounded-full bg-white/12 ring-1 ring-white/20 px-2.5 py-1 text-[11.5px]"><span class="w-2 h-2 rounded-full ${REP_TONE[c].dot}"></span>${REP_TONE[c].n} <b class="num">${REPORTS.filter(r => (REP_CAT[r[0]] || "ana") === c).length}</b></span>`).join("")}</div>
    </section>
    <div class="grid sm:grid-cols-2 gap-3 mb-4 no-print">
      <button data-act="livePO" class="card p-3.5 flex items-center gap-3 text-right hover:ring-2 hover:ring-brand-300 transition"><span class="w-11 h-11 rounded-2xl bg-sky-50 text-sky-700 flex items-center justify-center shrink-0 text-[20px]">${ic("truck")}</span><span class="min-w-0"><b class="block text-[14px] text-slate-900">طلب المكتبة المجمّع الآن</b><span class="block text-[12px] text-slate-500">PDF بكل الكتب المحجوزة — من غير قفل المرحلة</span></span></button>
      <button data-act="invBundle" class="card p-3.5 flex items-center gap-3 text-right hover:ring-2 hover:ring-brand-300 transition"><span class="w-11 h-11 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0 text-[20px]">${ic("receipt")}</span><span class="min-w-0"><b class="block text-[14px] text-slate-900">كل الفواتير في ملف واحد</b><span class="block text-[12px] text-slate-500">فاتورة لكل عضو + كشف تسليم للتوقيع</span></span></button></div>
    <div class="grid gap-4 sm:gap-6 lg:grid-cols-[290px_1fr] items-start">
    <nav class="no-print lg:sticky lg:top-24 min-w-0">
      ${(() => { const core = REP_CORE.map(id => REPORTS.find(r => r[0] === id)).filter(Boolean), rest = REPORTS.filter(r => !REP_CORE.includes(r[0])), more = Rep.more || rest.some(r => r[0] === Rep.sel);
        return `<div class="lg:hidden -mx-4 px-4 flex gap-2 overflow-x-auto snap-x pb-2" id="repStrip">${core.map(tile).join("")}<button data-act="repMore" class="rep-tile shrink-0 snap-start w-[8.6rem] text-right rounded-2xl p-2.5 ring-1 ring-slate-300 border border-dashed border-slate-300 bg-slate-50 text-slate-600"><span class="flex flex-col gap-2.5"><span class="w-9 h-9 rounded-xl flex items-center justify-center bg-white ring-1 ring-slate-200">${ic(more ? "chevron-up" : "layout-grid")}</span><span class="block text-[12.5px] font-bold leading-snug">${more ? "إخفاء التفصيلية" : `تقارير تفصيلية (${rest.length})`}</span></span></button></div>
        ${more ? `<div class="lg:hidden -mx-4 px-4 flex gap-2 overflow-x-auto snap-x pb-2">${rest.map(tile).join("")}</div>` : ""}`; })()}
      <div class="hidden lg:block card p-2 max-h-[calc(100dvh-8rem)] overflow-y-auto space-y-3">${(() => {
        const CORE_IDS = REP_CORE;
        const core = CORE_IDS.map(id => REPORTS.find(r => r[0] === id)).filter(Boolean);
        const rest = REPORTS.filter(r => !CORE_IDS.includes(r[0]));
        const restOpen = rest.some(r => r[0] === Rep.sel);
        return `<div><div class="flex items-center gap-1.5 px-2 pt-1 pb-1.5 text-[11px] font-bold text-brand-700">⭐ التقارير الأساسية (${core.length})</div><div class="space-y-1.5">${core.map(tile).join("")}</div></div>
          <details ${restOpen ? "open" : ""} class="pt-1 border-t border-slate-100"><summary class="cursor-pointer px-2 py-1.5 text-[11.5px] font-bold text-slate-500 hover:text-brand-700">تقارير تفصيلية أخرى (${rest.length})</summary><div class="space-y-1.5 pt-1.5">${rest.map(tile).join("")}</div></details>`;
      })()}</div>
    </nav>
    <section class="card min-w-0 overflow-hidden">
      <div class="h-1.5 bg-gradient-to-l ${t.g}"></div>
      <div class="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 pt-4 pb-3 border-b border-slate-100">
        <div class="flex items-center gap-3 min-w-0"><span class="w-11 h-11 rounded-2xl bg-gradient-to-br ${t.g} text-white flex items-center justify-center text-lg shadow">${ic(cur[1])}</span>
          <div class="min-w-0"><div class="flex items-center gap-2"><h2 class="font-bold text-slate-900 text-[16px]">${cur[2]}</h2><span class="rounded-full px-2 py-0.5 text-[10.5px] font-semibold ring-1 ${t.soft}">${t.n}</span></div><p class="text-[12px] text-slate-500">${esc(cur[3])} · ${esc(reportScopeLabel())}</p></div></div>
        <div id="repActions" class="flex gap-2 no-print"><button class="btn btn-outline btn-sm" data-act="exportRep">${ic("file-spreadsheet")} Excel</button><button class="btn btn-dark btn-sm" data-act="printRep">${ic("printer")} PDF</button></div>
      </div>
      <div id="repArea" class="rep-area rep-${REP_CAT[cur[0]] || "ana"} p-3 sm:p-5">${UI.skeleton(4)}</div>
    </section></div>`;
  const on = view.querySelector("#repStrip [aria-current], #repStrip .shadow-lg"); if (on && on.scrollIntoView) setTimeout(() => on.scrollIntoView({ inline: "center", block: "nearest" }), 30);
  renderReport();
});
on("pickRep", v => { Rep.sel = v; Rep.q = ""; Rep.sort = { k: -1, dir: 1 }; Shell.rerender(); });
on("printRep", () => {
  $$("#repArea details[data-rg]").forEach(d => { repFill(d); d.open = true; });
  const c = $("#repArea").cloneNode(true);
  $$(".lg\\:hidden", c).forEach(x => x.remove());
  $$("[style*=max-height]", c).forEach(x => x.style.maxHeight = "none");
  openPrint((REPORTS.find(r => r[0] === Rep.sel) || [])[2] || "تقرير", c.innerHTML);
});
on("exportRep", () => {
  $$("#repArea details[data-rg]").forEach(d => { repFill(d); d.open = true; });
  const tables = $$("#repArea table");
  if (!tables.length) return toast("لا يوجد جدول للتصدير", "warning");
  const rows = []; let headers = null;
  tables.forEach((t, ti) => {
    const hs = $$("thead th", t).map(th => th.innerText.trim());
    if (!headers) headers = hs; else rows.push([], hs);
    $$("tbody tr", t).forEach(tr => rows.push($$("td", tr).map(td => td.innerText.trim())));
  });
  exportCSV((REPORTS.find(r => r[0] === Rep.sel) || [])[2] || "تقرير", headers, rows);
});

function kvTable(rows, opts) {
  return UI.table([{ t: "البند", v: r => r[0] }, { t: "القيمة", cls: "num text-left", v: r => r[1] }], rows, Object.assign({ cardsOnMobile: false }, opts || {}));
}
async function renderReport() {
  const d = A(), area = $("#repArea"); if (!d || !area) return;
  const { e, b, s } = maps(), ph = APP.phaseId, sel = Rep.sel;
  const items = d.resItems.filter(i => i.Phase_ID === ph && !String(i.Allocation_Status).startsWith("Cancelled") && i.Allocation_Status!=="Carried_Forward" && n(i.Requested_Qty)>0);
  let h = "";
  if (sel === "R14") {
    if (!APP.settlement) { const r = await call("GET_SETTLEMENT_REPORT"); if (!r.success) { area.innerHTML = UI.empty("circle-alert", "تعذر تحميل التصفية", r.message); return; } APP.settlement = r; }
    if (Rep.sel !== "R14" || !$("#repArea")) return;
    const r = APP.settlement, P = r.pnl;
    const block = (title, icon, tone, body) => `<div class="rounded-2xl ring-1 ring-slate-200/80 overflow-hidden"><div class="flex items-center gap-2 px-4 py-3 font-bold text-[14px] ${tone}">${ic(icon)}${title}</div><div class="p-3">${body}</div></div>`;
    h = `<div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        ${UI.kpi(P.surplus >= 0 ? "الفائض" : "العجز", `<span class="${P.surplus < 0 ? "text-rose-600" : "text-emerald-600"}">${money(P.surplus)}</span>`, { icon: P.surplus < 0 ? "trending-up" : "piggy-bank", tone: P.surplus < 0 ? "red" : "green", foot: `يؤول إلى / يتحمله: ${esc(r.deficitBearer)}` })}
        ${UI.kpi("توفير الموظفين", money(P.employeeSavings), { icon: "badge-percent", tone: "brand" })}
        ${UI.kpi("النقدية المتوقعة", money(r.cash.expectedCashOnHand), { icon: "wallet", tone: "blue", foot: "لدى " + esc(r.cashHolder) })}
        ${UI.kpi("مديونيات الموظفين", money(r.receivables.total), { icon: "hand-coins", tone: "amber" })}</div>
      <div class="grid gap-4 md:grid-cols-2">
        ${block("نتيجة المبادرة", "chart-pie", "bg-slate-900 text-white", kvTable([["مبيعات الكتب المسلَّمة (صافي المرتجع)", money(P.deliveredRevenue)], ...(n(P.adjustments) ? [["(±) تعديلات فواتير الموظفين", money(P.adjustments)]] : []), ["(−) صافي الشراء من المكتبة (بعد خصم الكمية والتالف والمرتجع النهائي)", money(P.netPurchases)], ...(n(P.openingStock) ? [["(−) رصيد افتتاحي مُرحَّل", money(P.openingStock)]] : []), ["(+) المخزون المتبقي بالتكلفة", money(P.closingStock)], ["(−) المصروفات", money(P.expenses)], [`<span class="text-[11.5px] text-slate-500">للعلم: إجمالي الفواتير ${money(P.billedRevenue)} · خصم كمية مكتسب ${money(P.volumeDiscount)} · عجز جرد ${money(P.inventoryShrink)}</span>`, ""], [`<b>${P.surplus >= 0 ? "الفائض" : "العجز"}</b>`, `<b class="${P.surplus < 0 ? "text-rose-600" : "text-emerald-600"}">${money(P.surplus)}</b>`]]))}
        ${block("النقدية", "wallet", "bg-brand-700 text-white", kvTable([["المحصَّل من الموظفين", money(r.cash.collected)], ...Object.keys(r.cash.byMethod).map(k => ["· منها " + ar(k), money(r.cash.byMethod[k])]), ["(−) المردود للموظفين", money(r.cash.refunds)], ["(−) المدفوع للمكتبة", money(r.cash.supplierPaid)], ["(−) المصروفات", money(r.cash.expenses)], [`<b>النقدية المتوقعة لدى ${esc(r.cashHolder)}</b>`, `<b>${money(r.cash.expectedCashOnHand)}</b>`]]) + `<p class="text-xs text-slate-500 mt-2">${esc(r.reconciliation.note)}</p>`)}
        ${block("حساب المكتبة", "landmark", "bg-slate-100 text-slate-800", kvTable([["صافي الفواتير", money(r.supplier.purchasesNet)], ...(n(r.supplier.voids) ? [["(−) فواتير ملغاة", money(r.supplier.voids)]] : []), ["(−) مطالبات تالف", money(r.supplier.damageClaims)], ["(−) مرتجع نهائي للمكتبة", money(r.supplier.returns)], ["(−) مدفوع", money(r.supplier.paid)], [`<b>${Math.abs(n(r.supplier.balance)) < 0.005 ? "الحساب متصفّي" : n(r.supplier.balance) > 0 ? "مستحق للمكتبة (علينا)" : "مستحق على المكتبة (لنا)"}</b>`, `<b class="${n(r.supplier.balance) > 0.004 ? "text-rose-600" : "text-emerald-600"}">${money(Math.abs(n(r.supplier.balance)))}</b>`]]))}
        ${block("مديونيات الموظفين حسب العمر", "calendar-clock", "bg-gold-100 text-gold-700", kvTable([["لم تستحق", money(r.receivables.aging.notDue)], ["متأخر حتى 30 يوماً", money(r.receivables.aging.d1_30)], ["31–60 يوماً", money(r.receivables.aging.d31_60)], ["61–90 يوماً", money(r.receivables.aging.d61_90)], ["أكثر من 90 يوماً", money(r.receivables.aging.d90p)], ["<b>الإجمالي</b>", `<b>${money(r.receivables.total)}</b>`], ["أرصدة دائنة لم تُرد", money(r.receivables.creditsDue)]]))}
      </div>
      <div class="mt-4">${block("قائمة إغلاق الموسم", "list-checks", "bg-emerald-50 text-emerald-800", `<ul class="divide-y divide-slate-100">${r.checklist.map(c => `<li class="flex items-center gap-3 py-2.5 px-1"><span class="w-7 h-7 rounded-full flex items-center justify-center ${c.ok ? "bg-emerald-100 text-emerald-600" : "bg-rose-100 text-rose-600"}">${ic(c.ok ? "check" : "x")}</span><span class="flex-1 text-[13.5px]">${esc(c.item)}</span><span class="text-[13px] font-semibold text-slate-600 num">${esc(c.value)}</span></li>`).join("")}</ul>`)}</div>
      <div class="mt-4">${block("المخزون المتبقي (يُرجع للمكتبة قبل الإغلاق)", "boxes", "bg-slate-100 text-slate-800", UI.table([{ t: "الكتاب", v: l => esc(bookName(b, l.bookId)) }, { t: "بالمخزن", cls: "num", v: l => fmt(l.onHand) }, { t: "مخصص", cls: "num", v: l => fmt(l.reserved) }, { t: "حر", cls: "num", v: l => fmt(l.free) }, { t: "متوسط التكلفة", cls: "num", v: l => fmt(l.avgCost) }, { t: "القيمة", cls: "num", v: l => money(l.value) }], r.stock.lines, { empty: "لا مخزون متبقٍ", emptyIcon: "boxes" }))}</div>`;
  }
  else if (sel === "R01" && !Rep.r01full) h = r01Summary(items, e);
  else if (sel === "R01") h = r01Toggle() + repGroups(groupBy(items.filter(i => !String(i.Allocation_Status).startsWith("Cancelled") && n(i.Requested_Qty) > 0), "Emp_ID"), {
      title: k => empName(e, k), sub: k => `${k} · ${(e[k] || {}).Department || ""} · ${ar((d.resHeaders.find(x => x.Emp_ID === k && x.Phase_ID === ph) || {}).Payment_Method_Selected)}`,
      sort: (x, y) => String(x.Priority_Timestamp).localeCompare(String(y.Priority_Timestamp)),
      stats: l => [["كتاب", l.length], ["نسخة", sum(l, "Requested_Qty")], ["القيمة", l.reduce((s, i) => s + n(i.Requested_Qty) * n(i.Unit_Emp_Price), 0)]],
      cols: [["الكتاب", i => `<b>${esc(bookName(b, i.Book_ID))}</b>${i.Beneficiary ? ` <span class="text-[11px] text-sky-700">لـ ${esc(i.Beneficiary)}</span>` : ""}<div class="text-[11px] text-slate-400 num" dir="ltr">${esc(String(i.Priority_Timestamp).slice(0, 16))}</div>`], ["العدد", i => `<span class="num">${fmt(i.Requested_Qty)}</span>`], ["القيمة", i => `<b class="num">${fmt(n(i.Requested_Qty) * n(i.Unit_Emp_Price))}</b>`]] });
  else if (sel === "R02") { const a = {}; items.forEach(i => { const x = a[i.Book_ID] = a[i.Book_ID] || { r: 0, al: 0, dl: 0 }; x.r += n(i.Requested_Qty); x.al += n(i.Allocated_Qty); x.dl += n(i.Delivered_Qty); });
    h = UI.table([{ t: "الكود", v: "k" }, { t: "الكتاب", v: x => esc(bookName(b, x.k)) }, { t: "المكتبة", v: x => esc((s[(b[x.k] || {}).Supplier_ID] || {}).Supplier_Name) }, { t: "محجوز", cls: "num", v: x => fmt(x.r) }, { t: "مخصص", cls: "num", v: x => fmt(x.al) }, { t: "مُسلَّم", cls: "num", v: x => fmt(x.dl) }, { t: "قبل الخصم", cls: "num", v: x => fmt(x.r * n((b[x.k] || {}).Cover_Price)) }, { t: "بالتكلفة", cls: "num", v: x => fmt(x.r * n((b[x.k] || {}).Standard_Net_Cost)) }], Object.keys(a).map(k => Object.assign({ k }, a[k]))); }
  else if (sel === "R03") { const ids = d.supInvHeaders.filter(x => x.Phase_ID === ph).map(x => x.Sup_Inv_ID);
    h = UI.table([{ t: "الفاتورة", v: "Sup_Inv_ID" }, { t: "الكتاب", v: x => esc(bookName(b, x.Book_ID)) }, { t: "مطلوب", cls: "num", v: x => fmt(x.Ordered_Qty) }, { t: "سليم", cls: "num", v: x => fmt(x.Received_Qty) }, { t: "تالف", cls: "num", v: x => fmt(x.Damaged_Qty) }, { t: "الفرق", cls: "num", v: x => fmt(x.Variance_Qty) }, { t: "النوع", v: x => pill(x.Matching_Flag) }, { t: "سعر مختلف", v: x => esc(x.Price_Mismatch) }], d.supInvItems.filter(x => ids.includes(x.Sup_Inv_ID) && (x.Matching_Flag !== "EXACT" || n(x.Damaged_Qty) || x.Price_Mismatch)), { empty: "لا فروق — كل الفواتير مطابقة", emptyIcon: "circle-check" }); }
  else if (sel === "R04") h = repGroups(groupBy(items.filter(i => !String(i.Allocation_Status).startsWith("Cancelled")), "Book_ID"), {
      title: k => bookName(b, k), sort: (x, y) => String(x.Priority_Timestamp).localeCompare(String(y.Priority_Timestamp)),
      stats: l => { const rq = sum(l, "Requested_Qty"), al = sum(l, "Allocated_Qty"); return [["حاجز", l.length], ["محجوز", rq], ["مخصص", al], ["منتظر", Math.max(0, rq - al)]]; },
      cols: [["#", (i, k) => `<b>${k + 1}</b>`], ["الموظف", i => `<b>${esc(empName(e, i.Emp_ID))}</b>${i.Beneficiary ? ` <span class="text-[11px] text-sky-700">لـ ${esc(i.Beneficiary)}</span>` : ""}<div class="text-[11px] text-slate-400 num" dir="ltr">${esc(String(i.Priority_Timestamp).slice(0, 19))}</div>`], ["محجوز / مخصص", i => `<span class="num">${fmt(i.Requested_Qty)} / <b>${fmt(i.Allocated_Qty)}</b></span>`], ["الحالة", i => pill(i.Allocation_Status)]] });
  else if (sel === "R05") h = repGroups(groupBy(items.filter(i => n(i.Requested_Qty) > Math.max(n(i.Allocated_Qty), n(i.Delivered_Qty)) && !String(i.Allocation_Status).startsWith("Cancelled")), "Book_ID"), {
      title: k => bookName(b, k), sort: (x, y) => String(x.Priority_Timestamp).localeCompare(String(y.Priority_Timestamp)), empty: "لا يوجد منتظرون",
      stats: l => [["منتظر", l.reduce((s, i) => s + n(i.Requested_Qty) - Math.max(n(i.Allocated_Qty), n(i.Delivered_Qty)), 0)], ["موظف", l.length]],
      cols: [["#", (i, k) => `<b>${k + 1}</b>`], ["الموظف", i => `<b>${esc(empName(e, i.Emp_ID))}</b><div class="text-[11px] text-slate-400 num" dir="ltr">${esc((e[i.Emp_ID] || {}).Mobile || "")} · ${esc(String(i.Priority_Timestamp).slice(0, 16))}</div>`], ["المنتظر", i => `<b class="num">${fmt(n(i.Requested_Qty) - Math.max(n(i.Allocated_Qty), n(i.Delivered_Qty)))}</b>`], ["السبب", i => esc(i.Unallocated_Reason || "")]] });
  else if (sel === "R06") h = UI.table([{ t: "الفاتورة", v: "Emp_Inv_ID" }, { t: "الموظف", v: i => esc(empName(e, i.Emp_ID)) }, { t: "قبل الخصم", cls: "num", v: i => fmt(i.Total_Cover_Amount) }, { t: "التوفير", cls: "num", v: i => fmt(i.Total_Savings) }, { t: "الصافي", cls: "num", v: i => `<b>${fmt(i.Net_Final_Invoice_Amount)}</b>` }, { t: "المسدد", cls: "num", v: i => fmt(i.Total_Paid_Amount) }, { t: "المتبقي", cls: "num", v: i => fmt(i.Remaining_Balance) }, { t: "رصيد دائن", cls: "num", v: i => fmt(i.Credit_Balance) }, { t: "الحالة", v: i => pill(i.Invoice_Status) }], d.empInvoices.filter(i => i.Phase_ID === ph));
  else if (sel === "R07") h = UI.table([{ t: "الموظف", v: i => esc(empName(e, i.Emp_ID)) }, { t: "الموبايل", cls: "num", v: i => `<span dir="ltr">${esc((e[i.Emp_ID] || {}).Mobile)}</span>` }, { t: "القسط", v: "Admin_Custom_Notes" }, { t: "الاستحقاق", cls: "num", v: i => esc(dueTxt(i.Due_Date, i.Installment_No, i.Due_Label)) }, { t: "المبلغ", cls: "num", v: i => fmt(i.Scheduled_Amount) }, { t: "المسدد", cls: "num", v: i => fmt(i.Paid_Amount) }, { t: "المتبقي", cls: "num", v: i => `<b>${fmt(i.Remaining_Inst_Amount)}</b>` }, { t: "الحالة", v: i => pill(i.Status, i.Status === "Scheduled" ? "مجدول" : null) }],
    (() => { const invIds = new Set(d.empInvoices.filter(v => v.Phase_ID === ph).map(v => v.Emp_Inv_ID)); return d.installments.filter(i => (invIds.size ? invIds.has(i.Emp_Inv_ID) : String(i.Emp_Inv_ID).indexOf("-" + ph + "-") > 0) && n(i.Remaining_Inst_Amount) > 0); })().sort((x, y) => String(x.Due_Date).localeCompare(y.Due_Date)), { empty: "لا أقساط مستحقة", emptyIcon: "circle-check" });
  else if (sel === "R08") { const a = {}; d.empPayments.filter(p => !isTrue(p.Is_Voided) && p.Payment_Method !== "CREDIT").forEach(p => { const k = day(p.Payment_Date) + "|" + p.Payment_Method; a[k] = a[k] || { c: 0, s: 0 }; a[k].c++; a[k].s += n(p.Amount); });
    h = UI.table([{ t: "اليوم", cls: "num", v: x => esc(x.d) }, { t: "الوسيلة", v: x => esc(ar(x.m)) }, { t: "عدد الإيصالات", cls: "num", v: x => fmt(x.c) }, { t: "الإجمالي", cls: "num", v: x => `<b>${fmt(x.s)}</b>` }], Object.keys(a).sort().reverse().map(k => { const [dd, m] = k.split("|"); return { d: dd, m, c: a[k].c, s: a[k].s }; })); }
  else if (sel === "R09") { let bal = 0; h = UI.table([{ t: "التاريخ", cls: "num", v: l => esc(day(l.Trans_Date)) }, { t: "المكتبة", v: l => esc((s[l.Supplier_ID] || {}).Supplier_Name || l.Supplier_ID) }, { t: "البيان", v: "Notes" }, { t: "المرجع", v: "Document_Ref" }, { t: "مدين", cls: "num", v: l => fmt(l.Debit_Amount) }, { t: "دائن", cls: "num", v: l => fmt(l.Credit_Amount) }, { t: "الرصيد", cls: "num", v: l => `<b>${fmt(l._b)}</b>` }], d.supLedger.map(l => { bal += n(l.Credit_Amount) - n(l.Debit_Amount); return Object.assign({ _b: bal }, l); })); }
  else if (sel === "R10") h = UI.table([{ t: "الرقم", v: "Expense_ID" }, { t: "التاريخ", cls: "num", v: x => esc(day(x.Expense_Date)) }, { t: "المرحلة", v: "Phase_ID" }, { t: "البند", v: "Expense_Category" }, { t: "المستفيد", v: "Beneficiary_Name" }, { t: "الإيصال", v: "Receipt_Doc_No" }, { t: "القيمة", cls: "num", v: x => `<b>${fmt(x.Amount)}</b>` }], d.expenses);
  else if (sel === "R11") h = UI.table([{ t: "التاريخ", cls: "num", v: x => esc(dt(x.Trans_Timestamp)) }, { t: "الكتاب", v: x => esc(bookName(b, x.Book_ID)) }, { t: "الحركة", v: "Movement_Type" }, { t: "الكمية", cls: "num", v: x => `<b class="${n(x.Qty_Change) < 0 ? "text-rose-600" : "text-emerald-600"}">${fmt(x.Qty_Change)}</b>` }, { t: "التكلفة", cls: "num", v: x => fmt(x.Unit_Actual_Cost) }, { t: "المستند", v: "Reference_Doc_ID" }, { t: "بواسطة", v: "Recorded_By" }], d.inventoryLedger.slice().reverse());
  else if (sel === "R12") h = UI.table([{ t: "الكتاب", v: x => esc(bookName(b, x.k)) }, { t: "بالمخزن", cls: "num", v: x => fmt(x.onHand) }, { t: "مخصص لم يُسلَّم", cls: "num", v: x => fmt(x.reserved) }, { t: "حر", cls: "num", v: x => fmt(x.free) }, { t: "متوسط التكلفة", cls: "num", v: x => fmt(x.avgCost) }, { t: "القيمة", cls: "num", v: x => `<b>${fmt(x.onHand * x.avgCost)}</b>` }], Object.keys(d.stockMap).filter(k => d.stockMap[k].onHand).map(k => Object.assign({ k }, d.stockMap[k])), { empty: "المخزن فارغ", emptyIcon: "boxes" });
  else if (sel === "R13") h = UI.table([{ t: "الكتاب", v: x => esc(bookName(b, x.Book_ID)) }, { t: "قبل الخصم", cls: "num", v: x => fmt(x.Cover_Price) }, { t: "التكلفة", cls: "num", v: x => fmt(x.Standard_Net_Cost) }, { t: "سعر الموظف", cls: "num", v: x => fmt(x.Emp_Selling_Price) }, { t: "الهامش للنسخة", cls: "num", v: x => `<b class="${x._m < 0 ? "text-rose-600" : "text-emerald-600"}">${fmt(x._m)}</b>` }, { t: "النسخ المحجوزة", cls: "num", v: x => fmt(x._q) }, { t: "إجمالي الهامش", cls: "num", v: x => `<b>${fmt(x._m * x._q)}</b>` }],
    d.books.map(x => Object.assign({ _q: items.filter(i => i.Book_ID === x.Book_ID).reduce((t, i) => t + n(i.Requested_Qty), 0), _m: r2(n(x.Emp_Selling_Price) - n(x.Standard_Net_Cost)) }, x)));
  if (Rep.sel === sel && $("#repArea")) $("#repArea").innerHTML = h;
}

// ---------------------------------------------------------------- R01: ملخص لكل موظف (خفيف التحميل) + تفاصيل الحجز عند الطلب
function r01Toggle() { return `<div class="flex gap-2 mb-3 no-print">${[[0, "ملخص لكل موظف"], [1, "تفصيلي بكل كتاب"]].map(x => `<button class="chip" data-act="r01Mode" data-id="${x[0]}" aria-pressed="${(+!!Rep.r01full) === x[0]}">${x[1]}</button>`).join("")}</div>`; }
on("r01Mode", v => { Rep.r01full = v === "1"; renderReport(); });
function r01Summary(items, e) {
  const d = A(), by = {};
  items.filter(i => !String(i.Allocation_Status).startsWith("Cancelled") && n(i.Requested_Qty) > 0).forEach(i => {
    const o = by[i.Emp_ID] = by[i.Emp_ID] || { id: i.Emp_ID, books: new Set(), q: 0, v: 0, first: i.Priority_Timestamp, rel: new Set(), resId: i.Res_ID };
    o.books.add(i.Book_ID); o.q += n(i.Requested_Qty); o.v += n(i.Requested_Qty) * n(i.Unit_Emp_Price); if (String(i.Priority_Timestamp) < String(o.first)) o.first = i.Priority_Timestamp; if (i.Beneficiary) o.rel.add(i.Beneficiary); });
  const rows = Object.values(by).sort((a, b) => String(a.first).localeCompare(String(b.first)));
  const tq = rows.reduce((s, r) => s + r.q, 0), tv = rows.reduce((s, r) => s + r.v, 0);
  return r01Toggle() + `<div class="grid grid-cols-3 gap-2 mb-3">${UI.stat("موظفين", fmt(rows.length))}${UI.stat("نسخ", fmt(tq))}${UI.stat("القيمة", fmt(tv))}</div>` + UI.table([
    { t: "الرقم", v: r => esc(r.id) },
    { t: "الموظف", v: r => `<b>${esc(empName(e, r.id))}</b><div class="text-[11px] text-slate-400">${esc((e[r.id] || {}).Department || "")}</div>` },
    { t: "الكتب / النسخ", cls: "num", v: r => `${fmt(r.books.size)} / <b>${fmt(r.q)}</b>` },
    { t: "القيمة", cls: "num", v: r => `<b>${fmt(r.v)}</b>` },
    { t: "السداد", v: r => { const h = d.resHeaders.find(x => x.Res_ID === r.resId) || {}; return esc(ar(h.Payment_Method_Selected)) + (h.Payment_Method_Selected === "INSTALLMENT" && h.Payment_Channel ? " · " + esc(ar(h.Payment_Channel)) : ""); } },
    { t: "أول وقت حجز", cls: "num", v: r => `<span dir="ltr">${esc(String(r.first).slice(0, 16))}</span>` },
    { t: "للأقارب", v: r => r.rel.size ? [...r.rel].map(x => `<span class="pill pill-blue">${esc(x)}</span>`).join(" ") : "" },
    { t: "", actions: true, v: r => `<button class="btn btn-soft btn-xs" data-act="r01Detail" data-id="${esc(r.id)}" aria-label="تفاصيل الحجز">${ic("eye")} تفاصيل الحجز</button>` }
  ], rows, { maxH: 680, emptyIcon: "notebook-pen", empty: "لا حجوزات في المرحلة" });
}
on("r01Detail", id => {
  const d = A(), { e, b } = maps(), its = d.resItems.filter(i => i.Phase_ID === APP.phaseId && i.Emp_ID === id && !String(i.Allocation_Status).startsWith("Cancelled") && n(i.Requested_Qty) > 0)
    .sort((x, y) => String(x.Priority_Timestamp).localeCompare(String(y.Priority_Timestamp)));
  const h = d.resHeaders.find(x => x.Phase_ID === APP.phaseId && x.Emp_ID === id) || {};
  const tot = its.reduce((s, i) => s + n(i.Requested_Qty) * n(i.Unit_Emp_Price), 0);
  UI.open(`<div class="grid grid-cols-3 gap-2 mb-3">${UI.stat("النسخ", fmt(its.reduce((s, i) => s + n(i.Requested_Qty), 0)))}${UI.stat("القيمة", fmt(tot))}${UI.stat("السداد", esc(ar(h.Payment_Method_Selected)) + (n(h.Installment_Count) ? " · " + h.Installment_Count : ""))}</div>
    <ul class="divide-y divide-slate-100">${its.map(i => `<li class="py-2.5 flex items-start gap-3"><div class="flex-1 min-w-0"><div class="font-semibold text-[13.5px] text-slate-900">${esc(bookName(b, i.Book_ID))}${carriedTag(i)}</div>
      <div class="text-[11.5px] text-slate-500 mt-0.5"><span class="num">${esc(i.Book_ID)}</span>${i.Beneficiary ? ` · لـ <b>${esc(i.Beneficiary)}</b>` : ""} · وقت الحجز <span class="num" dir="ltr">${esc(String(i.Priority_Timestamp).slice(0, 16))}</span></div></div>
      <div class="text-left shrink-0"><b class="num">${fmt(n(i.Requested_Qty) * n(i.Unit_Emp_Price))}</b><div class="text-[11px] text-slate-500">${fmt(i.Requested_Qty)} نسخة${n(i.Delivered_Qty) ? ` · سُلّم ${fmt(i.Delivered_Qty)}` : n(i.Allocated_Qty) ? ` · مخصص ${fmt(i.Allocated_Qty)}` : ""}</div></div></li>`).join("")}</ul>`,
    { title: "حجز " + empName(e, id), sub: `<span class="num">${esc(id)}</span> · ${esc((e[id] || {}).Department || "")}`, footer: `<div class="flex gap-2 justify-end"><button class="btn btn-outline btn-sm" data-act="printResA" data-id="${esc(id)}">${ic("printer")} طلب الحجز</button></div>` });
});

// ---------------------------------------------------------------- تقارير مجمّعة: العنوان مرة واحدة ثم سطوره (تُبنى عند الفتح فقط — خفيفة على الموبايل)
const groupBy = (arr, key) => { const g = {}; arr.forEach(x => (g[x[key]] = g[x[key]] || []).push(x)); return g; };
function repGroups(g, o) {
  const keys = Object.keys(g); if (!keys.length) return UI.empty("circle-check", o.empty || "لا توجد بيانات");
  Rep._g = { g, o, keys };
  const all = keys.reduce((s, k) => s + g[k].length, 0);
  return `<div class="flex items-center justify-between mb-2 no-print text-[12.5px] text-slate-500"><span><b class="num text-slate-800">${fmt(keys.length)}</b> مجموعة · <b class="num text-slate-800">${fmt(all)}</b> سطر</span><button class="btn btn-ghost btn-xs" data-act="repOpenAll">${ic("chevron-down")} فتح الكل</button></div>
    <div class="space-y-2">${keys.map((k, gi) => { const l = g[k];
      return `<details class="rep-grp relative rounded-2xl ring-1 ring-slate-200 bg-white overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,.04),0_6px_16px_-10px_rgba(76,29,149,.25)]" data-rg="${gi}"><summary class="list-none cursor-pointer p-3 pr-4 flex items-start gap-3 hover:bg-brand-50/40">
        <div class="flex-1 min-w-0"><div class="font-bold text-slate-900 text-[14px] leading-snug">${esc(o.title(k))}</div>${o.sub ? `<div class="text-[11.5px] text-slate-500 num">${esc(o.sub(k))}</div>` : ""}
        <div class="flex flex-wrap gap-1.5 mt-1.5">${o.stats(l).map((x, si) => { const tone = /منتظر/.test(x[0]) ? (x[1] > 0 ? "bg-amber-50 ring-amber-200 text-amber-800" : "bg-slate-50 ring-slate-200/70 text-slate-500") : /مخصص|القيمة/.test(x[0]) ? "bg-emerald-50 ring-emerald-200 text-emerald-800" : si === 0 ? "bg-brand-50 ring-brand-200 text-brand-800" : "bg-sky-50 ring-sky-200 text-sky-800";
          return `<span class="inline-flex items-baseline gap-1 rounded-lg ring-1 px-2 py-0.5 text-[11.5px] ${tone}"><span class="opacity-70">${x[0]}</span><b class="num">${fmt(Math.round(x[1]))}</b></span>`; }).join("")}</div></div>
        <span class="w-7 h-7 rounded-full bg-brand-50 text-brand-700 flex items-center justify-center text-[14px] mt-0.5 rep-chev">▾</span></summary><div class="rg-body"></div></details>`; }).join("")}</div>`;
}
function repFill(el) {
  const R = Rep._g, gi = +el.dataset.rg, body = el.querySelector(".rg-body"); if (!R || body.dataset.done) return;
  const l = R.g[R.keys[gi]].slice().sort(R.o.sort || (() => 0));
  // العمود الرئيسي (الموظف/الكتاب) يأخذ العرض كله، والأعمدة الرقمية والحالة ضيقة بلا التفاف — يناسب الموبايل
  const main = R.o.cols.findIndex(c => /الموظف|الكتاب/.test(c[0])), cls = j => R.o.cols[j][0] === "#" ? "w-7 text-center text-slate-400" : j === main ? "w-full min-w-[8.5rem]" : "w-px whitespace-nowrap text-center text-[12px] [&_.pill]:!text-[10.5px] [&_.pill]:!px-1.5";
  body.innerHTML = `<table class="tbl tbl-grp w-full border-t border-slate-100"><thead><tr>${R.o.cols.map((c, j) => `<th class="${cls(j)}">${c[0]}</th>`).join("")}</tr></thead><tbody>${l.map((x, k) => `<tr>${R.o.cols.map((c, j) => `<td class="align-top ${cls(j)}">${c[1](x, k)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  body.dataset.done = 1;
}
document.addEventListener("toggle", ev => { const el = ev.target; if (el && el.matches && el.matches("details[data-rg]") && el.open) repFill(el); }, true);
on("repOpenAll", () => $$("#repArea details[data-rg]").forEach(d => { repFill(d); d.open = true; }));

// ================================================================ (1) ترتيب + (2) بحث داخل أي تقرير — على الجهاز بالكامل بلا أي طلب للخادم
Rep.q = ""; Rep.sort = { k: -1, dir: 1 };
const repTxt = el => (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim();
const repNum = t => { const m = String(t).replace(/,/g, "").match(/-?\d+(\.\d+)?/); return m ? +m[0] : NaN; };
function repToolbar() {
  const area = $("#repArea"); if (!area || area.querySelector(".rep-tools")) return;
  const grp = !!area.querySelector("details[data-rg]"), hasTbl = !!area.querySelector("table");
  const actBox = $("#repActions"); if (actBox) actBox.classList.toggle("hidden", !grp && !hasTbl);
  const th = hasTbl && area.querySelector("table thead") ? [...area.querySelector("table thead tr").children].map(repTxt) : [];
  const opts = grp ? [["0", "الاسم"]].concat(((Rep._g && Rep._g.o.stats(Rep._g.g[Rep._g.keys[0]] || [])) || []).map((s, i) => [String(i + 1), s[0]])) : th.map((t, i) => [String(i), t]).filter(x => x[1]);
  if (!grp && !hasTbl) return;
  area.insertAdjacentHTML("afterbegin", `<div class="rep-tools no-print flex flex-wrap items-center gap-2 mb-3">
    <div class="relative w-full sm:w-auto sm:flex-1 sm:min-w-[12rem]"><input type="search" class="input !h-10 !pr-9 text-[13.5px]" placeholder="ابحث بالاسم أو الكتاب…" data-rq value="${esc(Rep.q)}"><span class="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">${ic("search")}</span></div>
    <div class="flex items-center gap-2 w-full sm:w-auto min-w-0">${opts.length ? `<select class="input !h-10 flex-1 sm:flex-none sm:!w-auto min-w-0 text-[13px]" data-rs><option value="-1">ترتيب: الافتراضي</option>${opts.map(o => `<option value="${o[0]}" ${String(Rep.sort.k) === o[0] ? "selected" : ""}>ترتيب: ${esc(o[1])}</option>`).join("")}</select>
    <button class="btn btn-outline !h-10 !px-3" data-rd title="عكس الترتيب" aria-label="عكس الترتيب">${Rep.sort.dir > 0 ? "↑" : "↓"}</button>` : ""}
    <span class="text-[12px] text-slate-500 num shrink-0" data-rc></span></div></div>`);
  const tb = area.querySelector(".rep-tools");
  tb.querySelector("[data-rq]").addEventListener("input", e => { Rep.q = e.target.value; repApply(); });
  const rs = tb.querySelector("[data-rs]"); if (rs) rs.addEventListener("change", e => { Rep.sort.k = +e.target.value; repApply(); });
  const rd = tb.querySelector("[data-rd]"); if (rd) rd.addEventListener("click", () => { Rep.sort.dir *= -1; rd.textContent = Rep.sort.dir > 0 ? "↑" : "↓"; repApply(); });
  // الضغط على عنوان العمود (الكمبيوتر) يرتّب أيضاً
  $$("table thead th", area).forEach((h, i) => { if (h.closest("details")) return; h.style.cursor = "pointer"; h.title = "اضغط للترتيب"; h.addEventListener("click", () => { Rep.sort.dir = Rep.sort.k === i ? -Rep.sort.dir : 1; Rep.sort.k = i; if (rs) rs.value = String(i); if (rd) rd.textContent = Rep.sort.dir > 0 ? "↑" : "↓"; repApply(); }); });
  repApply();
}
function repApply() {
  const area = $("#repArea"); if (!area) return;
  const q = Rep.q.trim().toLowerCase(), { k, dir } = Rep.sort; let shown = 0, total = 0;
  const cmp = (a, b) => { const na = repNum(a), nb = repNum(b); return (isNaN(na) || isNaN(nb) ? String(a).localeCompare(String(b), "ar") : na - nb) * dir; };
  const groups = $$("details[data-rg]", area);
  if (groups.length) {
    const R = Rep._g, box = groups[0].parentElement;
    const rowTxt = gi => { const l = R.g[R.keys[gi]]; return l._t || (l._t = l.map(x => [x.Emp_ID, x.Book_ID, x.Beneficiary, R.o.cols.map(c => String(c[1](x, 0)).replace(/<[^>]+>/g, " ")).join(" ")].join(" ")).join(" ").toLowerCase()); };
    groups.forEach(g => { const gi = +g.dataset.rg, hit = !q || repTxt(g.querySelector("summary")).toLowerCase().includes(q) || rowTxt(gi).includes(q); g.hidden = !hit; total++; if (hit) shown++;
      if (q && hit && !repTxt(g.querySelector("summary")).toLowerCase().includes(q)) { repFill(g); g.open = true; $$(".rg-body tbody tr", g).forEach(tr => { tr.hidden = !repTxt(tr).toLowerCase().includes(q); }); }
      else $$(".rg-body tbody tr", g).forEach(tr => { tr.hidden = false; }); });
    if (k >= 0) groups.slice().sort((a, b) => { const sa = R.o.stats(R.g[R.keys[+a.dataset.rg]]), sb = R.o.stats(R.g[R.keys[+b.dataset.rg]]);
      return k === 0 ? cmp(R.o.title(R.keys[+a.dataset.rg]), R.o.title(R.keys[+b.dataset.rg])) : cmp((sa[k - 1] || [])[1], (sb[k - 1] || [])[1]); }).forEach(g => box.appendChild(g));
  } else {
    const tbody = area.querySelector("table tbody"), cards = area.querySelector(".lg\\:hidden.grid");
    if (tbody) {
      const rows = [...tbody.children], cs = cards ? [...cards.children] : [];
      rows.forEach((tr, i) => { tr._i = i; });
      const order = k >= 0 ? rows.slice().sort((a, b) => cmp(repTxt(a.children[k] || a), repTxt(b.children[k] || b))) : rows.slice().sort((a, b) => a._i - b._i);
      order.forEach(tr => { tbody.appendChild(tr); const hit = !q || repTxt(tr).toLowerCase().includes(q); tr.hidden = !hit; total++; if (hit) shown++;
        const c = cs[tr._i]; if (c) { cards.appendChild(c); c.hidden = !hit; } });
    }
  }
  const rc = area.querySelector("[data-rc]"); if (rc) rc.textContent = q ? `${shown} من ${total}` : "";
}
new MutationObserver(() => { if (Router.current !== "/a/reports") return; const a = $("#repArea"); if (a && !a.querySelector(".rep-tools") && !a.querySelector(".skeleton")) repToolbar(); })
  .observe(document.body, { childList: true, subtree: true });

// ================================================================ (3) صورة المجموعة للمشاركة على واتساب
const _repFill0 = repFill;
repFill = function (el) {
  _repFill0(el);
  const body = el.querySelector(".rg-body"); if (!body || body.querySelector("[data-rgshot]")) return;
  body.insertAdjacentHTML("beforeend", `<div class="no-print flex justify-end gap-2 p-2 border-t border-slate-100">${Rep.sel !== "R01" ? `<button class="btn btn-ghost btn-xs" data-act="bookFile" data-id="${esc(Rep._g.keys[+el.dataset.rg])}">${ic("book-open")} ملف الكتاب</button>` : ""}<button class="btn btn-soft btn-xs" data-rgshot="${el.dataset.rg}">${ic("download")} صورة للمشاركة</button></div>`);
  body.querySelector("[data-rgshot]").addEventListener("click", () => {
    const R = Rep._g, k = R.keys[+el.dataset.rg], tb = body.querySelector("table").cloneNode(true); $$("tr[hidden]", tb).forEach(r => r.remove());
    const cur = REPORTS.find(r => r[0] === Rep.sel) || [];
    const stats = R.o.stats(R.g[k]).map(s => `${s[0]} <b>${fmt(Math.round(s[1]))}</b>`).join(" · ");
    Doc.show(R.o.title(k), Doc.page(`${Doc.head(cur[2] || "تقرير", "")}<h3 style="margin:2mm 0 1mm;font-size:13pt">${esc(R.o.title(k))}</h3><p class="sub" style="margin:0 0 2mm">${stats}${phaseObj().Phase_Name ? " · " + esc(phaseObj().Phase_Name) : ""}</p>${tb.outerHTML.replace(/class="[^"]*"/g, "")}${Doc.foot("")}`, "", "", "dense"), { file: (cur[0] || "rep") + "-" + k });
  });
};

// ================================================================ (5) مقارنة المراحل
REPORTS.push(["R17", "arrow-left-right", "مقارنة المراحل", "الحاجزون والنسخ والقيمة والتحصيل لكل مرحلة جنب بعض"]);
const _renderReport0 = renderReport;
renderReport = async function () {
  if (Rep.sel !== "R17") return _renderReport0();
  const d = A(), area = $("#repArea"); if (!area) return; const { b } = maps();
  const ordered = d.phases.slice().sort((x,y)=>String(x.Start_DateTime).localeCompare(String(y.Start_DateTime)));
  const ph = RSC.mode==="pick" ? ordered.filter(p=>RSC.pick.includes(p.Phase_ID)) : RSC.mode==="all" ? ordered : ordered.slice(-4), live = i => !String(i.Allocation_Status).startsWith("Cancelled") && n(i.Requested_Qty) > 0;
  const m = ph.map(p => { const its = d.resItems.filter(i => i.Phase_ID === p.Phase_ID && live(i)), invs = d.empInvoices.filter(i => i.Phase_ID === p.Phase_ID), emps = new Set(its.map(i => i.Emp_ID)).size;
    const val = its.reduce((s, i) => s + n(i.Requested_Qty) * n(i.Unit_Emp_Price), 0), net = sum(invs, "Net_Final_Invoice_Amount"), paid = sum(invs, "Total_Paid_Amount");
    const top = {}; its.forEach(i => { top[i.Book_ID] = (top[i.Book_ID] || 0) + n(i.Requested_Qty); });
    return { p, emps, copies: sum(its, "Requested_Qty"), val, avg: emps ? val / emps : 0, kin: its.filter(i => i.Beneficiary).length, net, paid, pct: net ? Math.round(paid / net * 100) : 0, deliv: sum(its, "Delivered_Qty"),
      top: Object.entries(top).sort((x, y) => y[1] - x[1]).slice(0, 3).map(x => bookName(b, x[0])) }; });
  const rows = [["الحاجزون", x => fmt(x.emps)], ["النسخ المحجوزة", x => fmt(x.copies)], ["قيمة الحجز", x => money(x.val)], ["متوسط الأسرة", x => money(Math.round(x.avg))], ["حجوزات للأقارب", x => fmt(x.kin)],
    ["صافي الفواتير", x => money(x.net)], ["المحصَّل", x => money(x.paid)], ["نسبة التحصيل", x => x.pct + "%"], ["المُسلَّم", x => fmt(x.deliv)], ["الأكثر طلباً", x => x.top.map(esc).join("<br>") || "—"]];
  const delta = (k, i) => { if (!i) return ""; const a = m[i - 1][k], c = m[i][k]; if (!a) return ""; const p = Math.round((c - a) / a * 100); return p ? ` <span class="text-[10.5px] ${p > 0 ? "text-emerald-600" : "text-rose-600"}">${p > 0 ? "▲" : "▼"}${Math.abs(p)}%</span>` : ""; };
  const keyOf = ["emps", "copies", "val", "avg", "kin", "net", "paid", "pct", "deliv"];
  area.innerHTML = m.length < 2 ? UI.empty("arrow-left-right", "محتاج مرحلتين على الأقل للمقارنة") : `<div class="overflow-x-auto -mx-1"><table class="tbl tbl-grp w-full"><thead><tr><th class="w-full">البند</th>${m.map(x => `<th class="whitespace-nowrap text-center">${esc(x.p.Phase_Name || x.p.Phase_ID)}</th>`).join("")}</tr></thead>
    <tbody>${rows.map((r, ri) => `<tr><td class="font-semibold">${r[0]}</td>${m.map((x, i) => `<td class="text-center num whitespace-nowrap text-[12.5px]">${r[1](x)}${keyOf[ri] ? delta(keyOf[ri], i) : ""}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
    <p class="text-[11.5px] text-slate-500 mt-2">▲▼ التغيّر مقارنة بالمرحلة اللي قبلها. ${esc(reportScopeLabel())}.</p>`;
};

// كشف المرحلة مبني على الحجز وتُعرض التسويات الفعلية في أعمدة مستقلة.
const registerCols = [
  ["id","الوظيفي"],["name","المستفيد"],["dept","جهة العمل"],["date","تاريخ الحجز"],
  ["qty","محجوز"],["delivered","صافي التسليم"],["cover","قبل الخصم"],["discount","الخصم"],["requested","قيمة الحجز"],
  ["method","السداد"],["count","الأقساط"],["down","المطلوب عند الاستلام"],["net","صافي الفاتورة"],["paid","المسدد"],["due","المتبقي"],["credit","دائن"]
];
function phaseRegister(d,phaseId){
  const people=by(d.employees,"Emp_ID"), bills=by(d.empInvoices.filter(i=>i.Phase_ID===phaseId),"Res_ID");
  const lines=groupBy(d.resItems.filter(i=>i.Phase_ID===phaseId && !String(i.Allocation_Status).startsWith("Cancelled") && i.Allocation_Status!=="Carried_Forward" && n(i.Requested_Qty)>0),"Res_ID");
  return d.resHeaders.filter(h=>h.Phase_ID===phaseId && h.Res_Status!=="Cancelled" && (lines[h.Res_ID]||bills[h.Res_ID])).map(h=>{
    const emp=people[h.Emp_ID]||{}, inv=bills[h.Res_ID], items=lines[h.Res_ID]||[];
    const amount=field=>r2(items.reduce((s,x)=>s+n(x.Requested_Qty)*n(x[field]),0));
    const pending=items.some(x=>!n(x.Unit_Emp_Price)||!n(x.Unit_Cover_Price));
    const cover=amount("Unit_Cover_Price"), value=amount("Unit_Emp_Price"), method=inv?.Payment_Plan_Type||h.Payment_Method_Selected;
    return {id:h.Emp_ID,name:emp.Full_Name||h.Emp_ID,dept:emp.Department||"غير محدد",date:day(h.Created_At),
      qty:sum(items,"Requested_Qty"),delivered:items.reduce((s,i)=>s+Math.max(0,n(i.Delivered_Qty)-n(i.Returned_Qty)),0),
      cover:pending?null:cover,discount:pending?null:r2(cover-value),requested:pending?null:value,
      method:Doc.methodAr(method),count:method==="INSTALLMENT"?n(inv?.Installments_Count??h.Installment_Count):0,
      down:inv?n(inv.Down_Payment_Required):pending?null:method==="INSTALLMENT"?0:value,
      net:inv?n(inv.Net_Final_Invoice_Amount):null,paid:inv?n(inv.Total_Paid_Amount):null,due:inv?n(inv.Remaining_Balance):null,credit:inv?n(inv.Credit_Balance):null,
      res:h.Res_ID,inv:inv?.Emp_Inv_ID||"",pending,status:inv?.Invoice_Status||"pending"};
  }).sort((a,b)=>a.dept.localeCompare(b.dept,"ar")||a.name.localeCompare(b.name,"ar"));
}
function registerPages(rows,phase,filters){
  const cell=(v)=>v==null?"—":typeof v==="number"?fmt(v):esc(v);
  const cells=r=>registerCols.map(([k])=>`<td>${cell(r[k])}</td>`).join("");
  const total={name:"إجمالي الكشف"};
  for(const [k] of registerCols) if(!["id","name","dept","date","method","count"].includes(k)) total[k]=r2(sum(rows,k));
  const pages=[];
  for(let i=0;i<rows.length;i+=9){
    const slice=rows.slice(i,i+9);
    pages.push(Doc.page(`${Doc.head("كشف إجماليات المستفيدين",phase)}
      <div style="font-size:9pt;margin:3mm 0">${esc(filters)} · ${fmt(rows.length)} مستفيد · ${fmt(rows.filter(x=>x.inv).length)} فاتورة · المبالغ بالجنيه</div>
      <table class="register"><thead><tr>${registerCols.map(([,label])=>`<th>${label}</th>`).join("")}</tr></thead>
      <tbody>${slice.map(r=>`<tr>${cells(r)}</tr>`).join("")}${i+9>=rows.length?`<tr class="grand">${cells(total)}</tr>`:""}</tbody></table>
      <div style="font-size:8pt;margin-top:3mm">قيمة الحجز بعد الخصم للكميات المطلوبة. المستحق الفعلي حسب الفاتورة بعد التخصيص والمرتجعات والتسويات. الشرطة تعني عدم توفر القيمة ولا تدخل في الإجمالي.${rows.some(r=>r.pending)?" توجد حجوزات بانتظار التسعير.":""}</div>
      ${Doc.foot(phase)}`));
  }
  return `<style>@page{size:A4 landscape}.page{width:297mm;min-height:209mm;padding:9mm}.register{table-layout:fixed;width:100%}.register td,.register th{font-size:8pt;padding:1.5mm .45mm;line-height:1.45;text-align:center;overflow-wrap:anywhere}.register th:nth-child(2){width:13%}.register th:nth-child(3){width:10%}.register th:nth-child(4){width:7%}.register th:nth-child(5),.register th:nth-child(6),.register th:nth-child(11){width:4%}.register .grand td{background:#eee8fa;font-weight:800}</style>`+pages.join("");
}
on("phasePrint",()=>{
  const d=APP.__real||A(), current=APP.__realPhase||APP.phaseId;
  if(!d.phases.length) return toast("أضف مرحلة أولاً","info");
  const opt=(v,t)=>`<option value="${esc(v)}">${esc(t)}</option>`;
  const select=(key,title,options)=>`<label class="text-xs font-bold">${title}<select class="input mt-1" name="${key}">${options}</select></label>`;
  const all=opt("","الكل");
  const m=UI.open(`<form id="phasePrint" class="grid grid-cols-2 sm:grid-cols-3 gap-3" onsubmit="return false">
    ${select("phase","المرحلة",d.phases.slice().reverse().map(p=>opt(p.Phase_ID,p.Phase_Name||p.Phase_ID)).join(""))}
    ${select("dept","جهة العمل",all)}${select("method","نوع السداد",all)}
    ${select("status","حالة الفاتورة",all+[["issued","كل الصادرة"],["pending","لم تصدر"],["due","عليها متبقٍ"],["Paid_In_Full","مسددة"],["Partially_Paid","سداد جزئي"],["Overdue","متأخرة"],["Unpaid","غير مسددة"],["Refund_Due","رصيد دائن"],["Zero_Allocation","دون تخصيص"]].map(x=>opt(...x)).join(""))}
    <label class="text-xs font-bold">الحجز من<input class="input mt-1" type="date" name="start"></label>
    <label class="text-xs font-bold">حتى<input class="input mt-1" type="date" name="end"></label>
    <input class="input col-span-2" name="q" type="search" placeholder="الاسم أو الرقم الوظيفي أو الفاتورة">
    <button type="button" class="btn btn-outline" data-reset>مسح التصفيات</button>
  </form><div data-summary class="my-4"></div>
  <div class="flex flex-wrap gap-2"><button class="btn btn-primary" data-list>طباعة الكشف</button><button class="btn btn-outline" data-bills>طباعة الفواتير</button><button class="btn btn-ghost" data-sheet>Excel</button></div>
  <p class="text-xs text-slate-500 my-3">يشمل الكشف الحجوزات النشطة. تُطبع الفواتير الصادرة فقط، كل فاتورة في صفحة مستقلة.</p><div data-preview></div>`,
  {title:"كشف المستفيدين وطباعة الفواتير",wide:true});
  const el=s=>m.root.querySelector(s), form=el("form"), f=form.elements;
  if(d.phases.some(p=>p.Phase_ID===current)) f.phase.value=current;
  let source,rows,bills;
  const phase=()=>f.phase.selectedOptions[0].textContent;
  function render(){
    const q=f.q.value.trim().toLowerCase(), st=f.status.value;
    const invalid=f.start.value && f.end.value && f.start.value>f.end.value;
    rows=source.filter(r=>!invalid && (!f.dept.value||f.dept.value===r.dept) && (!f.method.value||f.method.value===r.method)
      && (!st||(st==="issued"?!!r.inv:st==="due"?r.due>0:r.status===st))
      && (!f.start.value||r.date>=f.start.value) && (!f.end.value||r.date<=f.end.value)
      && [r.id,r.name,r.inv].some(v=>String(v).toLowerCase().includes(q)));
    bills=rows.filter(r=>r.inv);
    el("[data-summary]").innerHTML=invalid?"راجع ترتيب تاريخي الحجز":`<div class="grid grid-cols-2 sm:grid-cols-4 gap-2">${UI.stat("المستفيدون",fmt(rows.length))}${UI.stat("الكتب",fmt(sum(rows,"qty")))}${UI.stat("صافي الفواتير",money(sum(rows,"net")))}${UI.stat("المتبقي",money(sum(rows,"due")))}</div>`;
    el("[data-list]").disabled=el("[data-sheet]").disabled=!rows.length;
    el("[data-bills]").disabled=!bills.length;
    el("[data-bills]").textContent="طباعة الفواتير ("+fmt(bills.length)+")";
    el("[data-preview]").innerHTML=rows.length?UI.table([{t:"المستفيد",v:r=>esc(r.name)},{t:"الكتب",v:r=>fmt(r.qty)},{t:"قيمة الحجز",v:r=>r.pending?"قيد التسعير":fmt(r.requested)},{t:"الفاتورة",v:r=>r.inv?fmt(r.net):"لم تصدر"}],rows.slice(0,10))+(rows.length>10?"معاينة أول ١٠ فقط. الطباعة تشمل كل النتائج.":""):"لا توجد نتائج مطابقة";
  }
  function reset(){
    source=phaseRegister(d,f.phase.value);
    for(const k of ["method","dept"]) f[k].innerHTML=all+[...new Set(source.map(r=>r[k]))].map(x=>opt(x,x)).join("");
    for(const k of ["q","start","end","status"]) f[k].value="";
    render();
  }
  form.oninput=e=>e.target===f.phase?reset():render();
  el("[data-reset]").onclick=reset;
  el("[data-list]").onclick=()=>{
    const label=["dept","method","status"].filter(k=>f[k].value).map(k=>f[k].selectedOptions[0].textContent).concat([f.start.value&&"من "+f.start.value,f.end.value&&"حتى "+f.end.value,f.q.value]).filter(Boolean).join(" · ");
    Doc.show("كشف المستفيدين · "+phase(),registerPages(rows,phase(),label||"كل الحجوزات"),{size:"A4",landscape:true});
  };
  el("[data-sheet]").onclick=()=>exportCSV("المستفيدون-"+phase(),registerCols.map(x=>x[1]).concat("رقم الفاتورة"),rows.map(r=>registerCols.map(([k])=>r[k]??"").concat(r.inv)));
  el("[data-bills]").onclick=()=>{
    const x=bundlePages(d,bills,{mode:"final"});
    if(!x.count) return toast("الفواتير المختارة كلها بلا كتب مخصصة","info");
    Doc.show("فواتير "+phase()+" · "+fmt(x.count),x.html,{batch:true});
  };
  reset();
});

// ---------------------------------------------------------------- كل الفواتير في ملف واحد (يوم التسليم)
/** rows من phaseRegister ← {html,count,skipped}: فاتورة لكل عضو بمسلسل يطابق كشف التسليم. mode: final فواتير صادرة · prelim مبدئية من الحجز */
function bundlePages(d, rows, o) {
  const idx = invoiceIndex(d), all = rows.map(r => ({ r, x: o.mode === "prelim" ? prelimInvoiceData(r.res, idx) : r.inv ? invoiceData(r.inv, idx) : null })).filter(a => a.x);
  const copies = x => x.lines.reduce((s, l) => s + Math.max(0, Math.max(l.alloc, l.deliv) - l.ret), 0);
  const list = all.filter(a => copies(a.x) > 0); // فاتورة بلا كتب (لم يُخصَّص شيء أو رجعت كلها) لا تُطبع
  const seq = o.sheet || list.length > 1;
  const html = list.map((a, i) => Doc.invoice(a.x).replaceAll('<section class="page', `<section data-invoice="${esc(a.x.no)}"${seq ? ` data-seq="${i + 1}"` : ""} class="page`)).join("");
  const sheet = o.sheet ? deliverySheet(list.map(a => ({ name: a.x.emp.name, id: a.x.emp.id, dept: a.x.emp.dept || "", q: copies(a.x), net: o.mode === "prelim" ? n(a.x.remaining) : n(a.r.net), due: n(a.x.remaining) })), o) : "";
  return { html: sheet + html, count: list.length, skipped: all.length - list.length };
}
/** كشف تسليم A5 بنفس مسلسل الفواتير وخانة توقيع */
function deliverySheet(list, o) {
  const PER = 20, pages = [], pre = o.mode === "prelim";
  for (let i = 0; i < list.length; i += PER) {
    const part = list.slice(i, i + PER), last = i + PER >= list.length;
    pages.push(Doc.page(`${Doc.head(pre ? "كشف الفواتير المبدئية" : "كشف تسليم الكتب", o.phase)}
      <table class="dsheet"><thead><tr><th class="c" style="width:7%">م</th><th>العضو</th><th class="c" style="width:9%">النسخ</th><th class="c" style="width:14%">الصافي</th>${pre ? "" : `<th class="c" style="width:14%">المتبقي</th>`}<th class="c" style="width:24%">${pre ? "ملاحظات" : "توقيع المستلم"}</th></tr></thead><tbody>
      ${part.map((x, k) => `<tr><td class="c num">${i + k + 1}</td><td><b>${esc(x.name)}</b><div class="sub"><span class="num">${esc(x.id)}</span>${x.dept ? " · " + esc(x.dept) : ""}</div></td><td class="c num">${fmt(x.q)}</td><td class="c num">${Doc.money(x.net)}</td>${pre ? "" : `<td class="c num">${x.due > 0.004 ? `<b>${Doc.money(x.due)}</b>` : "—"}</td>`}<td></td></tr>`).join("")}
      ${last ? `<tr class="tot-row"><td></td><td><b>الإجمالي (${fmt(list.length)} عضو)</b></td><td class="c num"><b>${fmt(sum(list, "q"))}</b></td><td class="c num"><b>${Doc.money(sum(list, "net"))}</b></td>${pre ? "" : `<td class="c num"><b>${Doc.money(sum(list, "due"))}</b></td>`}<td></td></tr>` : ""}</tbody></table>
      <div class="note" style="margin-top:auto">رقم «م» هو نفس المسلسل أسفل كل فاتورة. المبالغ بالجنيه.</div>${Doc.foot(o.phase)}`, "", "", "dense"));
  }
  return pages.join("");
}
on("invBundle", () => {
  const d = APP.__real || A(), current = APP.__realPhase || APP.phaseId; if (!d.phases.length) return toast("أضف مرحلة أولاً", "info");
  const opt = (v, t) => `<option value="${esc(v)}">${esc(t)}</option>`, sel = (k, t, o) => `<label class="text-xs font-bold">${t}<select class="input mt-1" name="${k}">${o}</select></label>`;
  const m = UI.open(`<form class="grid grid-cols-1 sm:grid-cols-2 gap-3" onsubmit="return false">
      ${sel("phase", "المرحلة", d.phases.slice().reverse().map(p => opt(p.Phase_ID, p.Phase_Name || p.Phase_ID)).join(""))}${sel("mode", "نوع الفواتير", "")}
      ${sel("who", "مين؟", "")}${sel("dept", "جهة العمل", "")}
      ${sel("sort", "ترتيب الفواتير", opt("dept", "جهة العمل ثم الاسم") + opt("name", "الاسم") + opt("id", "الرقم الوظيفي"))}
      <label class="flex items-center gap-2 text-[13px] font-semibold sm:mt-6"><input type="checkbox" name="sheet" checked class="w-5 h-5 accent-brand-700"> كشف تسليم للتوقيع في أول الملف</label>
    </form><div data-sum class="my-4"></div>
    <button class="btn btn-primary w-full !h-12" data-go>${ic("printer")} <span></span></button><p class="text-xs text-slate-500 mt-3" data-note></p>`, { title: "كل الفواتير في ملف واحد", sub: "صفحة A5 لكل عضو — احفظه PDF أو اطبعه", wide: true });
  const el = s => m.root.querySelector(s), f = el("form").elements; let src = [], rows = [];
  if (d.phases.some(p => p.Phase_ID === current)) f.phase.value = current;
  const name = () => f.phase.selectedOptions[0].textContent;
  const left = r => { const p = src._items[r.res] || []; return p.reduce((s, i) => s + n(i.Allocated_Qty) - n(i.Delivered_Qty), 0); };
  function render() {
    const pre = f.mode.value === "prelim", w = f.who.value;
    rows = src.filter(r => (pre || (r.inv && r.status !== "Cancelled")) && (!f.dept.value || r.dept === f.dept.value) && (!w || (w === "left" ? left(r) > 0 : w === "due" ? r.due > 0 : r.due <= 0)));
    const by = f.sort.value; rows.sort((a, b) => by === "id" ? String(a.id).localeCompare(String(b.id), "en", { numeric: true }) : (by === "dept" ? a.dept.localeCompare(b.dept, "ar") : 0) || a.name.localeCompare(b.name, "ar"));
    const pend = rows.filter(r => r.pending).length, hid = !pre && pxHiddenMap()[f.phase.value], hd = hid && hid.hidden && !hid.revealedAt;
    el("[data-sum]").innerHTML = `<div class="grid grid-cols-3 gap-2">${UI.stat("فواتير", fmt(rows.length))}${UI.stat(pre ? "نسخ محجوزة" : "الصافي", pre ? fmt(sum(rows, "qty")) : money(sum(rows, "net")))}${UI.stat(pre ? "فيها كتب بلا سعر" : "المتبقي", pre ? fmt(pend) : money(sum(rows, "due")))}</div>`;
    el("[data-go]").disabled = !rows.length; el("[data-go] span").textContent = rows.length ? `${pre ? "اعرض الفواتير المبدئية" : "اعرض كل الفواتير"} (${fmt(rows.length)})` : "لا فواتير بالاختيار ده";
    el("[data-note]").textContent = pre ? "فواتير مبدئية حسب الحجز الحالي بعلامة «مبدئية» — لا تقفل المرحلة ولا تُصدر فواتير ولا تغيّر أي بيانات." : hd ? "تنبيه: أسعار المرحلة لسه مخفية عن الأعضاء — أصدر الفاتورة النهائية الأول قبل تسليم الورق." : "الفواتير الصادرة بعد التوزيع بآخر المدفوعات والمتبقي. الفواتير من غير كتب مخصصة لا تُطبع.";
  }
  function whoOpts() { f.who.innerHTML = opt("", "الكل") + (f.mode.value === "prelim" ? "" : opt("left", "لسه ما استلموش كل كتبهم") + opt("due", "عليهم متبقي") + opt("paid", "مسددين بالكامل")); }
  function reset() {
    src = phaseRegister(d, f.phase.value); src._items = groupBy(d.resItems.filter(i => i.Phase_ID === f.phase.value && !String(i.Allocation_Status).startsWith("Cancelled") && i.Allocation_Status !== "Carried_Forward"), "Res_ID");
    const issued = src.filter(r => r.inv && r.status !== "Cancelled").length;
    f.mode.innerHTML = (issued ? opt("final", `نهائية — صادرة (${issued})`) : "") + opt("prelim", `مبدئية — من الحجز الحالي (${src.length})`);
    f.dept.innerHTML = opt("", "الكل") + [...new Set(src.map(r => r.dept))].sort((a, b) => a.localeCompare(b, "ar")).map(x => opt(x, x)).join(""); whoOpts(); render();
  }
  el("form").oninput = e => { if (e.target === f.phase) return reset(); if (e.target === f.mode) whoOpts(); render(); };
  el("[data-go]").onclick = () => {
    const pre = f.mode.value === "prelim", x = bundlePages(d, rows, { mode: f.mode.value, sheet: f.sheet.checked, phase: name() });
    if (!x.count) return toast("مفيش فواتير فيها كتب بالاختيار ده", "info");
    if (x.skipped) toast(`${fmt(x.skipped)} فاتورة من غير كتب مخصصة — مش في الملف`, "info");
    Doc.show(`${pre ? "فواتير مبدئية" : "فواتير"} ${name()} · ${fmt(x.count)}`, x.html, { batch: true });
  };
  reset();
});
