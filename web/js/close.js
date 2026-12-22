/* ============================================================================
 * إقرار نهاية الحملة: قائمة الإغلاق، أرشيف كامل للتنزيل، التقرير الختامي، الإغلاق النهائي
 * (ضمن حزمة الإدارة؛ لا يغيّر شيئاً في الخادم إلا زر الإغلاق = SET_PHASE_STATUS Completed)
 * ========================================================================== */
"use strict";
const CL = { st: null };
async function loadCloseState() {
  const r = await call("GET_SETTLEMENT_REPORT");
  CL.st = r.success ? r : { error: r.message || "تعذر التحميل" };
  APP.settlement = r.success ? r : APP.settlement;
  rerenderList("clBody", closeBody);
}
function closeBody() {
  if (!CL.st) { setTimeout(loadCloseState, 0); return UI.skeleton(4); }
  if (CL.st.error) return UI.empty("circle-alert", CL.st.error);
  const ph = phaseObj(), items = phaseItems(), st = ph.Effective_Status || ph.Phase_Status;
  const pend = items.reduce((s, i) => s + Math.max(0, n(i.Allocated_Qty) - n(i.Delivered_Qty)), 0);
  const list = [{ item: "كل الكتب المخصصة في هذه المرحلة سُلِّمت", ok: pend === 0, value: fmt(pend) + " نسخة", must: true }].concat(CL.st.checklist || []);
  const okAll = list.every(c => c.ok), P = CL.st.pnl || {};
  const step = (k, t, body) => `<section class="card mb-4"><div class="px-4 sm:px-5 pt-4 pb-2 flex items-center gap-3"><span class="w-8 h-8 rounded-full bg-brand-700 text-white font-bold flex items-center justify-center num">${k}</span><h2 class="card-title">${t}</h2></div><div class="px-4 sm:px-5 pb-4">${body}</div></section>`;
  return (st === "Completed" ? `<div class="mb-4 rounded-2xl bg-emerald-50 ring-1 ring-emerald-200 text-emerald-800 p-4 font-semibold flex items-center gap-2">${ic("circle-check")} «${esc(ph.Phase_Name)}» مغلقة نهائياً — الحجوزات لا تقبل أي تعديل.</div>` : "")
    + step(1, "راجع قائمة الإغلاق", `<ul class="space-y-2">${list.map(c => `<li class="flex items-center gap-3 rounded-xl px-3 py-2.5 ${c.ok ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800"}">${ic(c.ok ? "circle-check" : "circle-x")}<span class="flex-1 font-semibold text-[13.5px]">${esc(c.item)}</span><span class="text-[12px] num">${esc(String(c.value || ""))}</span></li>`).join("")}</ul>
      <p class="text-[12.5px] text-slate-500 mt-3">${okAll ? "كل البنود سليمة ✅" : "البنود الحمراء غير مانعة إلا التسليم، لكن الأفضل تسويتها قبل الإغلاق (التصفية تشمل كل المراحل)."}</p>`)
    + step(2, "احفظ أرشيف الحملة", `<p class="text-[13px] text-slate-600 mb-3">ملف كامل بكل بيانات المرحلة (حجوزات، فواتير، إيصالات، تسليمات، مخزون، مصروفات) يُحفظ على جهازك — بجانب النسخة الاحتياطية الليلية على الخادم.</p>
      <div class="flex flex-wrap gap-2"><button class="btn btn-primary btn-sm" data-act="clArchive">${ic("download")} أرشيف كامل (JSON)</button><button class="btn btn-outline btn-sm" data-act="clCsv">${ic("file-spreadsheet")} الفواتير والمدفوعات (Excel)</button></div>`)
    + step(3, "اطبع التقرير الختامي", `<div class="grid grid-cols-2 gap-2 mb-3">${UI.stat(n(P.surplus) >= 0 ? "الفائض" : "العجز", money(P.surplus))}${UI.stat("وفّرها الموظفون", money(P.employeeSavings))}</div>
      <div class="flex flex-wrap gap-2"><button class="btn btn-outline btn-sm" data-act="clRep" data-id="R00">${ic("printer")} تقرير المجلس</button><button class="btn btn-outline btn-sm" data-act="clRep" data-id="R14">${ic("printer")} التصفية المالية والمخزنية</button></div>`)
    + step(4, "أغلق المرحلة نهائياً", st === "Completed" ? `<div class="text-sm text-slate-500">تم.</div>` : `<p class="text-[13px] text-slate-600 mb-3">بعد الإغلاق: لا تعديل على الحجوزات في هذه المرحلة، وتظهر «مكتملة» للجميع. التحصيل والأقساط تستمر عادي.</p>
      ${can("SET_PHASE_STATUS") ? `<button class="btn ${pend ? "btn-outline" : "btn-gold"} w-full sm:w-auto" data-act="clClose" ${pend ? "disabled" : ""}>${ic("lock")} إغلاق «${esc(ph.Phase_Name)}» نهائياً</button>${pend ? `<div class="text-[12px] text-rose-600 mt-2">سلّم الـ ${fmt(pend)} نسخة المتبقية أو ألغِ تخصيصها أولاً.</div>` : ""}` : `<div class="text-sm text-slate-500">الإغلاق لمدير المنظومة.</div>`}`);
}
Router.add("/a/close", view => {
  if (!APP.phaseId) { view.innerHTML = UI.empty("calendar-range", "لا توجد مرحلة"); return; }
  view.innerHTML = UI.pageHead("إقرار نهاية الحملة", esc(phaseObj().Phase_Name || "") + " — أربع خطوات لإغلاق الموسم بأمان", `<button class="btn btn-ghost btn-sm" data-act="clReload">${ic("refresh-cw")} تحديث</button>`)
    + `<div id="clBody" class="max-w-3xl">${closeBody()}</div>`;
});
on("clReload", () => { CL.st = null; rerenderList("clBody", closeBody); });
const download = (name, text, type) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); };
on("clArchive", () => {
  const d = A(), id = APP.phaseId, inPh = x => String(x.Phase_ID || "") === id, invIds = new Set(d.empInvoices.filter(inPh).map(i => i.Emp_Inv_ID));
  const arc = { generatedAt: new Date().toISOString(), phase: phaseObj(), books: d.books, suppliers: d.suppliers,
    reservations: d.resHeaders.filter(inPh), reservationItems: d.resItems.filter(inPh), poSnapshots: d.poSnapshots.filter(inPh), supplierInvoices: d.supInvHeaders.filter(inPh), supplierInvoiceItems: (d.supInvItems || []),
    employeeInvoices: d.empInvoices.filter(inPh), installments: d.installments.filter(i => invIds.has(i.Emp_Inv_ID)), payments: d.empPayments.filter(p => invIds.has(p.Emp_Inv_ID)),
    deliveriesReturns: d.deliveryReturns.filter(inPh), expenses: d.expenses.filter(inPh), supplierLedger: d.supLedger.filter(inPh), settlement: CL.st && !CL.st.error ? CL.st : null,
    employees: d.employees.filter(e => d.resHeaders.some(h => inPh(h) && h.Emp_ID === e.Emp_ID)).map(e => ({ Emp_ID: e.Emp_ID, Full_Name: e.Full_Name, Department: e.Department })) };
  download(`أرشيف-${phaseObj().Phase_Name || id}-${todayKey()}.json`, JSON.stringify(arc, null, 1), "application/json");
  toast("اتحفظ الأرشيف على جهازك", "success");
});
on("clCsv", () => {
  const { e } = maps(), invs = A().empInvoices.filter(i => i.Phase_ID === APP.phaseId);
  exportCSV("فواتير " + (phaseObj().Phase_Name || ""), ["الفاتورة", "الرقم الوظيفي", "الموظف", "الصافي", "المسدد", "المتبقي", "الحالة"], invs.map(i => [i.Emp_Inv_ID, i.Emp_ID, empName(e, i.Emp_ID), i.Net_Final_Invoice_Amount, i.Total_Paid_Amount, i.Remaining_Balance, ar(i.Invoice_Status)]));
});
on("clRep", id => { Rep.sel = id; Router.go("/a/reports"); });
on("clClose", async () => {
  const ph = phaseObj();
  const v = await UI.form({ title: "إغلاق المرحلة نهائياً", sub: ph.Phase_Name, danger: true, intro: "بعد الإغلاق لا يمكن تعديل الحجوزات في هذه المرحلة. اكتب كلمة «إغلاق» للتأكيد.", fields: [{ name: "c", label: "التأكيد", required: true, placeholder: "إغلاق" }], ok: "إغلاق نهائي", icon: "lock" });
  if (!v) return;
  if (String(v.c).trim() !== "إغلاق") return toast("اكتب كلمة «إغلاق» بالظبط للتأكيد", "warning");
  const r = await call("SET_PHASE_STATUS", { phaseId: APP.phaseId, status: "Completed" }, { block: true });
  toast(r.success ? "اتقفلت المرحلة نهائياً ✅" : r.message, r.success ? "success" : "danger");
  if (r.success) { CL.st = null; await Admin.load(); }
});

// ---------------------------------------------------------------- قرار المدير في الكتب المنتظرة لموظف (ترحيل / إنهاء على المتاح)
const _epBodyBase = epBody;
epBody = function (id) {
  const html = _epBodyBase(id);
  if (!APP.phaseId || !can("WAITLIST_DECISION")) return html;
  const ph = phaseObj(); if ((ph.Effective_Status || ph.Phase_Status) === "Open" || !allocRan(ph, phaseItems().filter(i => i.Emp_ID === id))) return html;
  const { b } = maps(), w = phaseItems().filter(i => i.Emp_ID === id && n(i.Requested_Qty) > Math.max(n(i.Allocated_Qty), n(i.Delivered_Qty)));
  if (!w.length) return html;
  const ch = w.every(i => i.Waitlist_Choice === "carry") ? "وافق على الترحيل" : w.some(i => i.Waitlist_Choice) ? "قرار جزئي" : "لم يختر بعد";
  return `<div class="mb-3 rounded-2xl bg-sky-50 ring-1 ring-sky-200 p-3 text-[13px]"><div class="flex items-center justify-between gap-2"><b class="text-sky-900">⏳ ${fmt(w.length)} كتاب لم يصل — ${esc(ch)}</b></div>
    <div class="text-[12px] text-slate-600 mt-1">${w.map(i => esc(bookName(b, i.Book_ID)) + (i.Beneficiary ? " (" + esc(i.Beneficiary) + ")" : "")).join("، ")}</div>
    <div class="flex flex-wrap gap-2 mt-2"><button class="btn btn-primary btn-xs" data-act="admWait" data-id="${esc(id)}|carry">${ic("arrow-left-right")} ترحيل للمرحلة التالية</button><button class="btn btn-outline btn-xs !text-rose-600" data-act="admWait" data-id="${esc(id)}|cancel">${ic("x")} إنهاء الحجز على المتاح</button></div></div>` + html;
};
on("admWait", async v => {
  const [empId, choice] = v.split("|");
  if (choice === "cancel" && !await UI.confirm({ title: "إنهاء الحجز على المتاح", message: "ستُلغى الكتب التي لم تصل من حجز هذا الموظف ولن تُرحَّل.", ok: "إنهاء", tone: "danger" })) return;
  await act("WAITLIST_DECISION", { empId, choice, phaseId: APP.phaseId });
});

// ---------------------------------------------------------------- طلبات إلغاء الموظفين بعد طلب التوريد
const cancelReqs = () => A().resHeaders.filter(h => { try { const c = JSON.parse(h.Cancel_Request || "null"); return c && c.status === "Pending"; } catch (_) { return false; } });
/** بنود الحجز اللي ممكن تتلغي في طلب إلغاء: غير المُسلَّم فقط */
const cancelItems = h => A().resItems.filter(i => i.Emp_ID === h.Emp_ID && i.Phase_ID === h.Phase_ID && !String(i.Allocation_Status || "").startsWith("Cancelled") && n(i.Requested_Qty) > n(i.Delivered_Qty));
function cancelReqBox() {
  const list = cancelReqs(); if (!list.length) return "";
  const { e, b } = maps();
  return `<div class="mt-4 sm:mt-6">${UI.section(`${ic("x", "text-rose-500")} طلبات إلغاء من الموظفين (${fmt(list.length)})`, "راجع كتب الطلب: وافق على الكل أو على كتب/نسخ بعينها، أو ارفض — المُسلَّم لا يُلغى (مرتجع)", `<ul class="divide-y divide-slate-100">${list.map(h => { const c = JSON.parse(h.Cancel_Request), its = cancelItems(h);
      const qty = its.reduce((a, i) => a + n(i.Requested_Qty) - n(i.Delivered_Qty), 0), val = its.reduce((a, i) => a + (n(i.Requested_Qty) - n(i.Delivered_Qty)) * n(i.Unit_Emp_Price), 0);
      return `<li class="py-3"><div class="flex flex-wrap items-center gap-2"><div class="flex-1 min-w-0"><div class="font-semibold text-[13.5px]">${empLink(h.Emp_ID, empName(e, h.Emp_ID))} <span class="text-[11px] text-slate-400 num">${esc(h.Phase_ID)}</span></div>
        <div class="text-[12px] text-slate-500">${esc(c.reason)} · <span class="num">${esc(String(c.at).slice(0, 16))}</span></div></div>
        <button class="btn btn-primary btn-xs" data-act="cancelReview" data-id="${esc(h.Emp_ID)}|${esc(h.Phase_ID)}">${ic("list-checks")} مراجعة الطلب</button></div>
      <div class="mt-2 rounded-xl bg-slate-50 ring-1 ring-slate-200 px-3 py-2 text-[12.5px]"><div class="text-slate-500 mb-1">${fmt(its.length)} كتاب · ${fmt(qty)} نسخة غير مُسلَّمة · <b class="num text-slate-700">${fmt(val)}</b> ج.م</div>
        <ul class="space-y-0.5">${its.slice(0, 6).map(i => `<li class="flex gap-2"><span class="flex-1 min-w-0 truncate">${esc(bookName(b, i.Book_ID))}${i.Beneficiary ? ` <span class="text-slate-400">· ${esc(i.Beneficiary)}</span>` : ""}</span><span class="num text-slate-500">×${fmt(n(i.Requested_Qty) - n(i.Delivered_Qty))}</span></li>`).join("")}${its.length > 6 ? `<li class="text-slate-400">+ ${its.length - 6} كتب تانية — في المراجعة</li>` : ""}</ul></div></li>`; }).join("")}</ul>`)}</div>`;
}
/** نافذة مراجعة طلب الإلغاء: اختيار الكتب وعدد النسخ الملغاة لكل كتاب (الكل افتراضياً) */
on("cancelReview", v => {
  const [empId, phaseId] = v.split("|"), h = A().resHeaders.find(x => x.Emp_ID === empId && x.Phase_ID === phaseId); if (!h) return;
  const c = JSON.parse(h.Cancel_Request || "{}"), its = cancelItems(h), { e, b } = maps();
  const sel = {}; its.forEach(i => sel[i.Res_Item_ID] = n(i.Requested_Qty) - n(i.Delivered_Qty));
  const max = i => n(i.Requested_Qty) - n(i.Delivered_Qty);
  const tot = () => its.reduce((a, i) => ({ q: a.q + (sel[i.Res_Item_ID] || 0), v: a.v + (sel[i.Res_Item_ID] || 0) * n(i.Unit_Emp_Price) }), { q: 0, v: 0 });
  const body = () => `<div class="rounded-2xl bg-amber-50 ring-1 ring-amber-200 px-3 py-2 text-[12.5px] text-amber-900 mb-3"><b>سبب الموظف:</b> ${esc(c.reason || "—")} · <span class="num">${esc(String(c.at || "").slice(0, 16))}</span></div>
    <div class="flex items-center justify-between mb-2 text-[12.5px]"><span class="text-slate-500">اختر الكتب اللي هتتلغي وعدد النسخ — الباقي يفضل في حجزه</span>
      <span class="flex gap-1.5"><button type="button" class="btn btn-outline btn-xs" data-cr="all">الكل</button><button type="button" class="btn btn-outline btn-xs" data-cr="none">ولا حاجة</button></span></div>
    <ul class="space-y-2">${its.map(i => { const q = sel[i.Res_Item_ID] || 0, on = q > 0, dl = n(i.Delivered_Qty), al = n(i.Allocated_Qty);
      return `<li class="rounded-2xl ring-1 ${on ? "ring-rose-300 bg-rose-50/50" : "ring-slate-200 bg-white"} p-2.5 flex items-center gap-2.5">
        <button type="button" class="w-6 h-6 rounded-lg shrink-0 flex items-center justify-center ${on ? "bg-rose-600 text-white" : "ring-2 ring-slate-300"}" data-cr="t|${esc(i.Res_Item_ID)}" aria-pressed="${on}">${on ? ic("check", "!w-3.5 !h-3.5") : ""}</button>
        <div class="flex-1 min-w-0 leading-tight"><b class="block text-[13px] text-slate-900 truncate">${esc(bookName(b, i.Book_ID))}</b>
          <span class="block text-[11.5px] text-slate-500">${i.Beneficiary ? esc(i.Beneficiary) + " · " : ""}محجوز ${fmt(i.Requested_Qty)}${al ? " · مخصّص " + fmt(al) : ""}${dl ? " · مُسلَّم " + fmt(dl) + " (لا يُلغى)" : ""} · <span class="num">${fmt(i.Unit_Emp_Price)}</span> ج</span></div>
        ${max(i) > 1 ? `<span class="flex items-center gap-1 shrink-0"><button type="button" class="w-7 h-7 rounded-lg bg-slate-100 font-bold disabled:opacity-40" data-cr="d|${esc(i.Res_Item_ID)}" ${q <= 0 ? "disabled" : ""}>−</button><b class="w-6 text-center num">${q}</b><button type="button" class="w-7 h-7 rounded-lg bg-slate-100 font-bold disabled:opacity-40" data-cr="u|${esc(i.Res_Item_ID)}" ${q >= max(i) ? "disabled" : ""}>+</button></span>` : ""}</li>`; }).join("")}</ul>`;
  const foot = () => { const t = tot(), all = its.every(i => sel[i.Res_Item_ID] === max(i));
    return `<div class="grid gap-2 w-full"><div class="text-[12.5px] text-slate-600 text-center">هيتلغي <b class="num">${fmt(t.q)}</b> نسخة بقيمة <b class="num">${fmt(t.v)}</b> ج.م${all ? " (الطلب كله)" : t.q ? " — إلغاء جزئي" : ""}</div>
      <div class="grid grid-cols-2 gap-2"><button type="button" class="btn btn-primary" data-cr="ok" ${t.q ? "" : "disabled"}>${ic("check")} ${all ? "اعتماد الإلغاء كله" : "اعتماد المحدد"}</button><button type="button" class="btn btn-outline text-rose-600" data-cr="no">رفض الطلب</button></div></div>`; };
  const m = UI.open(body(), { title: "طلب إلغاء — " + empName(e, empId), sub: phaseId + " · " + fmt(its.length) + " كتاب غير مُسلَّم", wide: true, footer: foot() });
  const re = () => { m.body.innerHTML = body(); const f = m.root.querySelector("[data-cr=ok]"); if (f) f.closest(".grid.gap-2").outerHTML = foot(); };
  m.root.addEventListener("click", async ev => {
    const t = ev.target.closest("[data-cr]"); if (!t) return; const [k, id] = t.dataset.cr.split("|"), it = its.find(x => x.Res_Item_ID === id);
    if (k === "all") its.forEach(i => sel[i.Res_Item_ID] = max(i));
    else if (k === "none") its.forEach(i => sel[i.Res_Item_ID] = 0);
    else if (k === "t" && it) sel[id] = sel[id] ? 0 : max(it);
    else if (k === "u" && it) sel[id] = Math.min(max(it), (sel[id] || 0) + 1);
    else if (k === "d" && it) sel[id] = Math.max(0, (sel[id] || 0) - 1);
    else if (k === "ok" || k === "no") {
      const ap = k === "ok", all = its.every(i => sel[i.Res_Item_ID] === max(i));
      const f = await UI.form({ title: ap ? (all ? "اعتماد الإلغاء كله" : "اعتماد إلغاء جزئي") : "رفض الإلغاء", intro: ap ? "يُلغى المحدد فقط وتتحرر نسخه المخصصة للمنتظرين، ويُعاد حساب فاتورة الموظف (الزيادة المدفوعة رصيد مستحق الرد)." : "يبقى طلب الموظف كما هو.", fields: [{ name: "note", label: "ملاحظة للموظف (اختياري)" }], ok: ap ? "اعتماد" : "رفض", danger: ap });
      if (!f) return; m.close();
      const items = {}; if (ap && !all) its.forEach(i => { if (sel[i.Res_Item_ID]) items[i.Res_Item_ID] = sel[i.Res_Item_ID]; });
      return act("RESOLVE_CANCEL_REQUEST", Object.assign({ empId, phaseId, approve: ap, note: f.note }, ap && !all ? { items } : {}));
    } else return;
    re();
  });
});
// توافق: زر الاعتماد/الرفض المباشر القديم (لو اتنادى من مكان تاني)
on("cancelRes", async v => {
  const [empId, phaseId, ap] = v.split("|");
  const f = await UI.form({ title: ap === "1" ? "اعتماد الإلغاء" : "رفض الإلغاء", intro: ap === "1" ? "يُلغى غير المُسلَّم من طلب الموظف، وتتحرر نسخه المخصصة للمنتظرين، ويُعاد حساب فاتورته. المُسلَّم يُعالج كمرتجع من صفحة التسليم." : "يبقى طلب الموظف كما هو.", fields: [{ name: "note", label: "ملاحظة للموظف (اختياري)" }], ok: ap === "1" ? "اعتماد" : "رفض", danger: ap === "1" });
  if (!f) return;
  await act("RESOLVE_CANCEL_REQUEST", { empId, phaseId, approve: ap === "1", note: f.note });
});

// ---------------------------------------------------------------- طلبات المرتجع + جرس الإدارة (إلغاء ومرتجع)
const retReqs = () => A().resItems.filter(i => { try { const r = JSON.parse(i.Return_Request || "null"); return r && r.status === "Pending"; } catch (_) { return false; } });
function retReqBox() {
  const list = retReqs(); if (!list.length) return ""; const lateN = list.filter(i => { try { return (Date.now() - new Date(String(JSON.parse(i.Return_Request).at).replace(" ", "T"))) / 864e5 > 2; } catch (_) { return false; } }).length;
  const { e, b } = maps();
  return `<div class="mt-4 sm:mt-6">${UI.section(`${ic("undo-2", "text-amber-500")} طلبات مرتجع/استبدال (${fmt(list.length)})${lateN ? ` <span class="text-rose-600 text-[12px]">⚠️ ${lateN} متأخر أكتر من يومين</span>` : ""} <a href="#/a/returns" class="text-[12px] text-brand-700 font-semibold">الكل</a>`, "الاعتماد يُدخل الكتاب المخزن ويخصم قيمته من فاتورة الموظف (الزيادة المدفوعة رصيد مستحق الرد)", `<ul class="divide-y divide-slate-100">${list.map(i => { const r = JSON.parse(i.Return_Request); return `<li class="flex flex-wrap items-center gap-2 py-2.5"><div class="flex-1 min-w-0"><div class="font-semibold text-[13.5px]">${empLink(i.Emp_ID, empName(e, i.Emp_ID))} · ${esc(bookName(b, i.Book_ID))}</div><div class="text-[12px] text-slate-500"><b class="num">${fmt(r.qty)}</b> نسخة · ${r.condition === "DAMAGED" ? "فيه عيب" : "سليم"} · ${esc(r.reason)} · <span class="num">${esc(String(r.at).slice(0, 16))}</span></div></div>
      <button class="btn btn-primary btn-xs" data-act="retRes" data-id="${esc(i.Res_Item_ID)}|1">${ic("check")} استلمت واعتمدت</button><button class="btn btn-outline btn-xs" data-act="retRes" data-id="${esc(i.Res_Item_ID)}|0">رفض</button></li>`; }).join("")}</ul>`)}</div>`;
}
on("retRes", async v => {
  const [id, ap] = v.split("|"), it = A().resItems.find(i => i.Res_Item_ID === id) || {}, r = (() => { try { return JSON.parse(it.Return_Request || "null"); } catch (_) { return null; } })() || {}, ex = r.kind === "EXCHANGE";
  const f = await UI.form({ title: (ap === "1" ? "اعتماد " : "رفض ") + (ex ? "الاستبدال" : "المرتجع"),
    intro: ap === "1" ? (ex ? "استلم النسخة المعيبة وسلّم نسخة سليمة من المخزن. الفاتورة لا تتغير، والمعيبة تُستبعد وتُسجَّل مطالبة على المكتبة (لو عيب صناعة)." : "تأكد إنك استلمت الكتاب فعلاً. يُسجَّل إذن مرتجع ويدخل المخزن وتُخفَّض فاتورة الموظف.") : "يبقى الكتاب مع الموظف وفاتورته كما هي. سبب الرفض بيظهر له.",
    fields: [...(ap === "1" && !ex ? [{ name: "condition", label: "حالة الكتاب عند الاستلام", type: "select", value: "GOOD", options: [["GOOD", "سليم"], ["DAMAGED", "تالف (يُستبعد من المخزن)"]] }] : []),
      ...(ap === "1" && ex ? [{ name: "claim", label: "تحميل النسخة المعيبة على", type: "select", value: "1", options: [["1", "المكتبة (عيب صناعة — مطالبة)"], ["0", "المبادرة (خسارة)"]] }] : []),
      { name: "note", label: ap === "1" ? "ملاحظة للموظف (اختياري)" : "سبب الرفض (إجباري)", required: ap !== "1" }], ok: ap === "1" ? "اعتماد" : "رفض" });
  if (!f) return;
  if (ap !== "1" && !String(f.note || "").trim()) return toast("اكتب سبب الرفض", "warning");
  const res = await act("RESOLVE_RETURN_REQUEST", { resItemId: id, approve: ap === "1", condition: f.condition, note: f.note, claimSupplier: f.claim !== "0" });
  if (res && res.success && res.receiptNo && ex && typeof printDoc === "function") printDoc(res.receiptNo);
});
const _notifAdm = Notif.list;
Notif.list = function () {
  const out = _notifAdm.call(Notif);
  if (APP.adm && APP.user && APP.user.userType !== "EMPLOYEE") {
    const c = cancelReqs().length, r = retReqs().length;
    if (r) out.unshift({ id: "ret-" + r + "-" + retReqs().map(i => i.Res_Item_ID).join(",").length, icon: "undo-2", tone: "amber", title: `${r} طلب مرتجع بانتظارك`, body: "راجعها واعتمدها من لوحة القيادة", href: "#/a/dash" });
    if (c) out.unshift({ id: "cancel-" + c + "-" + cancelReqs().map(h => h.Res_ID).join(",").length, icon: "x", tone: "red", title: `${c} طلب إلغاء من الموظفين`, body: "راجعها واعتمدها من لوحة القيادة", href: "#/a/dash" });
  }
  return out;
};
setTimeout(() => { try { Notif.badge(); } catch (_) {} }, 0);

const _wrapA = (path, fn) => { const base = Router.routes[path]; if (base) Router.add(path, view => { base(view); fn(view); }); };
// ================================================================ المتأخرات + تذكير واتساب
// المتأخرات مضمّنة في ADMIN_NAV بملف app.js
const lateRows = () => {
  const d = A(), today = cairoToday(), { e } = maps(), by = {};
  d.installments.filter(i => n(i.Remaining_Inst_Amount) > 0 && String(i.Due_Date).slice(0, 10) < today).forEach(i => {
    const inv = d.empInvoices.find(x => x.Emp_Inv_ID === i.Emp_Inv_ID) || {}; const id = inv.Emp_ID || i.Emp_ID; if (!id) return;
    const o = by[id] = by[id] || { id, name: empName(e, id), mobile: (e[id] || {}).Mobile || "", amount: 0, n: 0, oldest: i.Due_Date, no: i.Installment_No };
    o.amount += n(i.Remaining_Inst_Amount); o.n++; if (String(i.Due_Date) < String(o.oldest)) { o.oldest = i.Due_Date; o.no = i.Installment_No; } });
  return Object.values(by).map(o => Object.assign(o, { days: Math.floor((new Date(today) - new Date(String(o.oldest).slice(0, 10))) / 864e5) })).sort((a, b) => b.days - a.days || b.amount - a.amount);
};
const lateMsg = o => `السلام عليكم أ/ ${o.name}\nتذكير ودّي من مبادرة الكتب: عليك ${o.n > 1 ? o.n + " أقساط متأخرة" : "قسط متأخر"} بإجمالي ${fmt(o.amount)} ج.م (من ${dueTxt(o.oldest, o.no)}).\nتقدر تدفع من «مدفوعاتي» ← ادفع الآن (إنستاباي/محفظة) أو نقداً للمسؤول. شكراً لتعاونك 🌷`;
const waNum = m => { m = String(m || "").replace(/\D/g, ""); return m.startsWith("0") ? "2" + m : m; };
Router.add("/a/late", view => {
  const rows = lateRows(), tot = rows.reduce((s, o) => s + o.amount, 0);
  view.innerHTML = UI.pageHead("المتأخرات", "كل من فات ميعاد قسطه، مع تذكير واتساب جاهز")
    + `<div class="grid grid-cols-2 gap-3 sm:gap-4 mb-4">${UI.kpi("متأخرين", fmt(rows.length), { icon: "users", tone: "red" })}${UI.kpi("إجمالي المتأخر", money(tot), { icon: "triangle-alert", tone: "amber" })}</div>`
    + UI.section(`${ic("triangle-alert", "text-rose-500")} القائمة`, "الأقدم تأخيراً أولاً", (rows.length ? `<div class="flex justify-end mb-2"><button class="btn btn-outline btn-xs" data-act="lateCopy">${ic("copy")} نسخ القائمة كلها</button></div>` : "") + UI.table([
      { t: "الموظف", v: o => `${empLink(o.id, o.name)}<div class="text-[11px] text-slate-400 num">${esc(o.id)} · ${esc(o.mobile)}</div>` },
      { t: "المتأخر", cls: "num", v: o => `<b class="text-rose-600">${fmt(o.amount)}</b><div class="text-[11px] text-slate-400">${o.n} قسط</div>` },
      { t: "من", cls: "num", v: o => `${esc(dueTxt(o.oldest, o.no))}<div class="text-[11px] ${o.days > 14 ? "text-rose-600 font-bold" : "text-amber-600"}">${o.days} يوم</div>` },
      { t: "تذكير", actions: true, v: o => (can("EXTEND_EMP_PLAN") ? `<button class="btn btn-outline btn-xs" data-act="extendPlan" data-id="${esc(o.id)}">${ic("calendar-range")} مد المدة</button> ` : "") + (o.mobile ? `<a class="btn btn-success btn-xs" target="_blank" rel="noopener" href="${esc(Brand.waLink(waNum(o.mobile), lateMsg(o)))}">${ic("message-circle")} واتساب</a>` : `<span class="text-[11px] text-slate-400">بلا موبايل</span>`) }
    ], rows, { maxH: 700, emptyIcon: "circle-check", empty: "مفيش متأخرات 🎉" }));
});
on("lateCopy", () => { const t = lateRows().map(o => `${o.name} (${o.id}) — ${fmt(o.amount)} ج.م — ${o.days} يوم — ${o.mobile}`).join("\n"); try { navigator.clipboard.writeText(t); toast("اتنسخت القائمة", "success"); } catch (_) {} });

// ================================================================ محضر إقفال الخزينة (طباعة)
_wrapA("/a/cash", view => {
  const inp = $$("input[data-change=cashDay]", view)[0]; if (!inp) return;
  inp.insertAdjacentHTML("afterend", `<button class="btn btn-outline btn-sm w-full mb-3" data-act="cashReport">${ic("printer")} محضر اليوم (PDF)</button>`);
});
on("cashReport", () => {
  const d = A(), { e } = maps(), dv = Q.cashDay || cairoToday();
  const ps = d.empPayments.filter(p => day(p.Payment_Date) === dv), ok = ps.filter(p => !isTrue(p.Is_Voided));
  const byM = {}, byU = {}; ok.forEach(p => { byM[p.Payment_Method] = (byM[p.Payment_Method] || 0) + n(p.Amount); byU[p.Collected_By || "—"] = (byU[p.Collected_By || "—"] || 0) + n(p.Amount); });
  const t = (h, rows) => `<table><thead><tr>${h.map(x => `<th>${x}</th>`).join("")}</tr></thead><tbody>${rows || `<tr><td colspan="${h.length}" class="c sub">—</td></tr>`}</tbody></table>`;
  const html = Doc.page(`${Doc.head("محضر إقفال الخزينة", dv)}
    <div class="meta"><div class="box"><h4>حسب الوسيلة</h4>${Object.keys(byM).map(k => Doc.kv(esc(ar(k)), `<span class="num">${Doc.money(byM[k])}</span>`)).join("") || "—"}${Doc.kv("الإجمالي", `<b class="num">${Doc.money(sum(ok, "Amount"))}</b>`)}</div>
      <div class="box"><h4>حسب المحصِّل</h4>${Object.keys(byU).map(k => Doc.kv(esc(k), `<span class="num">${Doc.money(byU[k])}</span>`)).join("") || "—"}${Doc.kv("عدد الإيصالات", `<span class="num">${ok.length}</span>`)}</div></div>
    <h4 style="margin:2mm 0 1mm">الإيصالات</h4>${t(["الإيصال", "الموظف", "الوسيلة", "المرجع", "المبلغ"], ps.map(p => `<tr><td class="num">${esc(p.Receipt_No)}${isTrue(p.Is_Voided) ? " (ملغى)" : ""}</td><td>${esc(empName(e, p.Emp_ID))}</td><td>${esc(ar(p.Payment_Method))}</td><td class="num">${esc(p.Transaction_Ref || "")}</td><td class="l num">${Doc.money(p.Amount)}</td></tr>`).join(""))}
    <div class="meta" style="margin-top:8mm"><div class="box"><h4>المحصِّل</h4><br>التوقيع: ..................</div><div class="box"><h4>المراجع المالي</h4><br>التوقيع: ..................</div></div>
    ${Doc.foot("CASH-" + dv)}`, "", "", "dense");
  Doc.show("محضر خزينة " + dv, html, { file: "cash-" + dv });
});

// ================================================================ تصدير Excel لأي جدول في الإدارة
const _uiTable = UI.table;
UI.table = function (cols, rows, opts) {
  const h = _uiTable.call(UI, cols, rows, opts);
  if (!rows.length || !APP.user || APP.user.userType === "EMPLOYEE" || (opts && opts.noExport)) return h;
  return `<div class="wb-xls"><div class="flex justify-end"><button type="button" class="adm-xls-btn" data-act="tblXls">${ic("file-spreadsheet", "!w-3.5 !h-3.5")} تصدير Excel</button></div>${h}</div>`;
};
document.addEventListener("click", ev => {
  const btn = ev.target.closest && ev.target.closest('[data-act="tblXls"]'); if (!btn) return;
  ev.stopPropagation();
  const box = btn.closest(".wb-xls"), tb = box && box.querySelector("table"); if (!tb) return;
  const cell = c => { const k = c.cloneNode(true); k.querySelectorAll(".cur-x").forEach(x => x.remove()); c = k; return _cellTxt(c); };
  const _cellTxt = c => '"' + (c.innerText || c.textContent || "").replace(/\s*\n\s*/g, " — ").replace(/"/g, '""').trim() + '"';
  const csv = "﻿" + $$("tr", tb).map(r => $$("th,td", r).map(cell).join(",")).join("\r\n");
  const t = ((document.querySelector("main h1, h1") || {}).innerText || "جدول").trim();
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })); a.download = t + "-" + new Date().toISOString().slice(0, 10) + ".csv";
  document.body.appendChild(a); a.click(); setTimeout(() => document.body.removeChild(a), 500);
}, true);

// ================================================================ تقييمات الموظفين بعد الاستلام
_wrapA("/a/dash", view => {
  const fb = A().resHeaders.map(h => { try { const f = JSON.parse(h.Feedback || "null"); return f ? Object.assign({ emp: h.Emp_ID }, f) : null; } catch (_) { return null; } }).filter(x => x && x.stars);
  if (!fb.length) return; const { e } = maps(), avg = fb.reduce((s, x) => s + x.stars, 0) / fb.length, notes = fb.filter(x => x.note).sort((a, b) => String(b.at).localeCompare(a.at)).slice(0, 6);
  view.insertAdjacentHTML("beforeend", `<div class="mt-4 sm:mt-6">${UI.section(`${ic("badge-check", "text-amber-500")} رأي الموظفين بعد الاستلام`, `${fmt(fb.length)} تقييم · المتوسط ${avg.toFixed(1)} من 5`, `<div class="flex gap-1 mb-3">${[5, 4, 3, 2, 1].map(s => { const c = fb.filter(x => x.stars === s).length; return `<div class="flex-1 rounded-xl bg-slate-50 text-center py-2"><div class="text-[11px] font-semibold text-amber-600">${s} نجوم</div><b class="num">${c}</b></div>`; }).join("")}</div>${notes.length ? `<ul class="divide-y divide-slate-100 text-[13px]">${notes.map(x => `<li class="py-2"><b>${esc(empName(e, x.emp))}</b> <span class="text-amber-500 text-xs">${"★".repeat(x.stars)}</span><div class="text-slate-600">${esc(x.note)}</div></li>`).join("")}</ul>` : ""}`)}</div>`);
});

// ================================================================ تبويبات الموبايل بدل القوائم المتراصة
Q.mtab = Q.mtab || {};
function mobileTabs(view, key, tabs) {
  tabs = tabs.filter(t => t.els.every(Boolean)); if (tabs.length < 2) return;
  const cur = Math.min(Q.mtab[key] || 0, tabs.length - 1);
  tabs.forEach((t, i) => t.els.forEach(el => el.classList.toggle("mt-off", i !== cur)));
  const bar = document.createElement("div");
  bar.className = "lg:hidden sticky top-[3.6rem] z-[5] -mx-1 mb-3 p-1 rounded-2xl bg-white/90 backdrop-blur ring-1 ring-slate-200 shadow-sm flex gap-1";
  bar.innerHTML = tabs.map((t, i) => `<button class="flex-1 h-10 rounded-xl text-[13px] font-bold transition ${i === cur ? "bg-brand-700 text-white shadow" : "text-slate-600"}" data-mt="${i}">${t.label}${t.count != null ? ` <span class="num ${i === cur ? "text-gold-300" : "text-slate-400"}">${fmt(t.count)}</span>` : ""}</button>`).join("");
  bar.addEventListener("click", ev => { const b = ev.target.closest("[data-mt]"); if (!b) return; Q.mtab[key] = +b.dataset.mt; Shell.rerender(); window.scrollTo({ top: 0, behavior: "smooth" }); });
  const head = view.firstElementChild; head.insertAdjacentElement("afterend", bar);
}
_wrapA("/a/delivery", view => {
  const k = [...view.children];
  const docs = A().deliveryReturns.filter(x => x.Phase_ID === APP.phaseId).length;
  mobileTabs(view, "delivery", [{ label: "التسليم", els: [k[1], k[2]] }, { label: "المستندات", count: docs, els: [k[4]] }]);
});
_wrapA("/a/cash", view => {
  const g = view.querySelector(".grid.items-start"); if (!g || g.children.length < 2) return;
  mobileTabs(view, "cash", [{ label: "الإيصالات", count: A().empPayments.length, els: [g.children[0]] }, { label: "إقفال اليوم", els: [g.children[1]] }]);
});

// ================================================================ الحجز نيابة عن موظف — بنفس شاشات الموظف وآليته
// المسؤول يختار الموظف ← تتحول الواجهة لبوابة الموظف (الرئيسية، المعالج، الدليل، السداد) ببياناته،
// وكل الطلبات تمر بجلسة المسؤول نفسها مع empId (ADMIN_EMP_PORTAL / SUBMIT_OR_UPDATE_RESERVATION / SAVE_MY_KIDS / WAITLIST_DECISION).
const EmpProxy = { on: false, empId: "", name: "", saved: null };
const _callProxy = call;
call = function (action, payload, opts) {
  if (EmpProxy.on) {
    payload = Object.assign({}, payload || {});
    if (action === "GET_EMPLOYEE_PORTAL_DATA") { action = "ADMIN_EMP_PORTAL"; payload.empId = EmpProxy.empId; payload.phaseId=EmpProxy.saved.phaseId; }
    else if (["SUBMIT_OR_UPDATE_RESERVATION", "SAVE_MY_KIDS", "WAITLIST_DECISION"].includes(action)) payload.empId = EmpProxy.empId;
    else if (action === "SAVE_CART_DRAFT" || action === "SAVE_WISHLIST") return Promise.resolve({ success: true });
    else if (/^(EMP_|LOGOUT$|CHANGE_PASSWORD$)/.test(action)) return Promise.resolve({ success: false, message: "العملية دي للموظف نفسه — اخرج من «الحجز نيابة عن موظف» الأول." });
  }
  if(EmpProxy.on && action==="ADMIN_EMP_PORTAL") return _callProxy(action,payload,opts).then(r=>{
    if(r.success && r.activePhase && !["Archived","Completed"].includes(r.activePhase.Phase_Status)) r.activePhase.Booking_Open=true;
    return r;
  });
  return _callProxy(action, payload, opts);
};
async function proxyStart(empId) {
  if(EmpProxy.on || EmpProxy.loading) return;
  if(!APP.phaseId) return toast("اختَر مرحلة أولاً","info");
  const phaseId=APP.phaseId, owner=APP.user, emp=maps().e[empId]||{};
  EmpProxy.loading=true;
  let r;
  try { r=await call("ADMIN_EMP_PORTAL",{empId,phaseId},{block:true}); }
  finally { EmpProxy.loading=false; }
  if(owner!==APP.user || phaseId!==APP.phaseId) return;
  if(!r.success) return toast(r.message,"danger");
  const ph=r.activePhase;
  if(ph?.Phase_ID!==phaseId || ["Completed","Archived"].includes(ph.Phase_Status))
    return toast("المرحلة منتهية أو غير متاحة للتعديل","warning");
  const closed=!ph.Booking_Open;
  ph.Booking_Open=true;
  EmpProxy.saved={user:APP.user,adm:APP.adm,phaseId,hash:location.hash,picked:APP.phasePicked,filter:Emp.filter};
  Object.assign(EmpProxy,{on:true,empId,name:emp.Full_Name||empId,closed,phase:ph.Phase_Name||phaseId});
  APP.user = Object.assign({}, APP.user, { userType: "EMPLOYEE", empId, fullName: emp.Full_Name || empId, department: emp.Department || "", mobile: emp.Mobile || "", installmentAllowed: !!(r.employee && r.employee.installmentAllowed), _proxy: true });
  normalizePortalCatalog(r); APP.emp = r; APP.phasePicked=true;
  Emp.filter={...Emp.filter,q:"",grade:"",type:"",track:"",subject:"",pub:""};
  Emp.ben=""; Emp.resetCart(); wzClear(); WZ._loaded=true;
  WZ.step=Emp.activeItems().length?"review":"family";
  Router.go("/e/wiz");
}
function proxyBar(){
  const view=$("#view");
  if(!view || !EmpProxy.on || !APP.user?._proxy) return;
  view.insertAdjacentHTML("afterbegin",`<div id="wb-proxy" class="flex items-center gap-2 rounded-2xl bg-amber-50 text-amber-950 ring-1 ring-amber-200 p-3 mb-4">
    <div class="flex-1 min-w-0 text-xs"><b class="block text-sm">${esc(EmpProxy.name)} · ${esc(EmpProxy.empId)}</b>
    ${esc(EmpProxy.phase)} · حجز بالنيابة${EmpProxy.closed?" · الحجز العام مغلق":""}</div>
    </div>`);
}
on("proxyExit", async () => {
  if (Emp.dirty && !(await UI.confirm({ title: "تعديلات غير محفوظة", message: "تخرج من غير حفظ؟", ok: "خروج", tone: "danger" }))) return;
  const s=EmpProxy.saved; if(!s) return;
  wzClear(); WZ._loaded=false; Emp.filter=s.filter; Emp.ben=""; Emp.bens=[]; APP.cart={}; APP.plan={}; APP.phasePicked=s.picked;
  Object.assign(EmpProxy,{on:false,empId:"",name:"",saved:null});
  while (UI._stack.length) UI.close(UI._stack[UI._stack.length - 1], true);
  APP.user = s.user; APP.emp = null; APP.adm = s.adm; APP.phaseId = s.phaseId; Emp.dirty = false;
  location.hash = s.hash || "#/a/res";
  await Admin.load(); Shell.rerender();
});
// «حجز لموظف» و«تعديل الحجز» من الإدارة ← وضع النيابة (المحرر السريع القديم متاح باسم resEditQuick)
ACTIONS.resEditQuick = ACTIONS.resEdit;
on("resEdit", empId => proxyStart(empId));

// ================================================================ جاهزية الإطلاق (أعلى لوحة القيادة)
function launchChecks() {
  const d = A(), sm = d.settingsMap || {}, sup = d.suppliers[0] || {};
  const pricing = d.books.filter(b => b.Book_Status === "Pricing").length;
  const defUsers = (d.users || []).filter(u => isTrue(u.Must_Change_Password) && isTrue(u.Is_Active !== "" ? u.Is_Active : true));
  const hasReadyPhase = d.phases.some(p => p.Booking_Open || (p.Effective_Status || p.Phase_Status) === "Scheduled");
  return [
    { ok: hasReadyPhase, t: d.phases.some(p => p.Booking_Open) ? "مرحلة حجز مفتوحة بمواعيدها" : hasReadyPhase ? "مرحلة حجز مجدولة بمواعيدها" : "لا توجد مرحلة حجز مفتوحة أو مجدولة", tip: "افتح المرحلة وحدد بداية ونهاية الحجز", go: "/a/phases" },
    { ok: !pricing, t: pricing ? `${fmt(pricing)} كتاب لسه من غير سعر` : "كل الكتب مسعّرة", tip: "التوزيع لا يخصص كتاباً بلا سعر", go: "/a/books", soft: true },
    { ok: !!currentSchedule()?.slots?.length, t: "مواعيد ومكان الاستلام", tip: "تظهر للموظف في «حجوزاتي»", go: "/a/slots" },
    { ok: !!sm.PAY_INSTAPAY_LINK, t: "رابط دفع إنستاباي", tip: "يفتح تطبيق إنستاباي مباشرة للموظف (اختياري)", go: "/a/settings", soft: true },
    { ok: !!(sup.Phone && sup.Contact_Person && sup.Contact_Person !== "-"), t: "بيانات المكتبة (المسؤول والتليفون)", tip: (sup.Supplier_Name || "المكتبة") + " — تظهر في أوامر التوريد", go: "/a/suppliers" },
    { ok: !defUsers.length, t: defUsers.length ? `${defUsers.length} حساب إدارة بكلمة سر مؤقتة` : "كلمات سر الإدارة متغيرة", tip: defUsers.map(u => u.Username).join("، ") || "", go: "/a/settings" },
    { ok: isTrue(sm.RESET_LOCKED), t: "قفل زر تصفير البيانات", tip: "يمنع المسح الكامل بالخطأ بعد الإطلاق", act: can("SAVE_SETTING") ? "lockReset" : "", go: "/a/settings" }
  ];
}
_wrapA("/a/dash", view => {
  if (!can("SAVE_SETTING") && APP.user.role !== "Coordinator") return;
  const cs = launchChecks(), done = cs.filter(c => c.ok).length, all = done === cs.length;
  let hide = false; try { hide = all && localStorage.getItem("wb_launch_hide") === "1"; } catch (_) {}
  if (hide) return;
  const pct = Math.round(done / cs.length * 100);
  const html = `<section class="card overflow-hidden mb-4 ring-1 ${all ? "ring-emerald-200" : "ring-amber-200"}">
    <div class="p-4 ${all ? "bg-emerald-50/60" : "bg-gradient-to-l from-amber-50 to-white"} flex items-center gap-3">
      <div class="relative w-14 h-14 shrink-0">${UI.donut ? "" : ""}<svg viewBox="0 0 36 36" class="w-14 h-14 -rotate-90"><circle cx="18" cy="18" r="15.5" fill="none" stroke="#e2e8f0" stroke-width="4"/><circle cx="18" cy="18" r="15.5" fill="none" stroke="${all ? "#10b981" : "#f59e0b"}" stroke-width="4" stroke-linecap="round" stroke-dasharray="${pct * 0.974} 100"/></svg><b class="absolute inset-0 flex items-center justify-center text-[13px] num">${done}/${cs.length}</b></div>
      <div class="flex-1 min-w-0"><h3 class="font-bold text-slate-900 flex items-center gap-1.5">${ic(all ? "circle-check" : "activity", all ? "text-emerald-600 !w-4 !h-4" : "text-amber-600 !w-4 !h-4")} ${all ? "المنصة جاهزة للإطلاق" : "جاهزية الإطلاق"}</h3><p class="text-[12.5px] text-slate-600">${all ? "كل البنود الأساسية تمام — ابعت رسالة الإطلاق وتابع من غرفة المتابعة." : "خلّص البنود دي قبل ما تعلن عن المنصة."}</p></div></div>
    <ul class="divide-y divide-slate-100">${cs.map(c => `<li class="flex items-center gap-3 px-4 py-2.5"><span class="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${c.ok ? "bg-emerald-50 text-emerald-600" : c.soft ? "bg-amber-50 text-amber-600" : "bg-rose-50 text-rose-600"}">${ic(c.ok ? "circle-check" : c.soft ? "clock" : "triangle-alert", "!w-4 !h-4")}</span><div class="flex-1 min-w-0"><div class="text-[13.5px] font-semibold ${c.ok ? "text-slate-500" : "text-slate-900"}">${esc(c.t)}</div>${c.tip && !c.ok ? `<div class="text-[11.5px] text-slate-500">${esc(c.tip)}</div>` : ""}</div>
      ${c.ok ? "" : c.act ? `<button class="btn btn-dark btn-xs" data-act="${c.act}">نفّذ</button>` : `<a class="btn btn-outline btn-xs" href="#${c.go}">كمّل ${ic("chevron-left")}</a>`}</li>`).join("")}</ul>
    <div class="flex flex-wrap gap-2 p-3 bg-slate-50/70 border-t border-slate-100"><button class="btn btn-success btn-sm" data-act="launchMsg">${ic("message-circle")} رسالة الإطلاق</button><a class="btn btn-primary btn-sm" href="#/a/live">${ic("activity")} غرفة المتابعة</a>${all ? `<button class="btn btn-ghost btn-sm" data-act="launchHide">إخفاء</button>` : ""}</div></section>`;
  const ph = APP.phaseId && phaseObj();
  const early = !ph || ["Draft", "Scheduled"].includes(ph.Effective_Status || ph.Phase_Status);
  if (early) {
    const h = view.firstElementChild;
    if (h) h.insertAdjacentHTML("afterend", html); else view.insertAdjacentHTML("afterbegin", html);
  } else {
    view.insertAdjacentHTML("beforeend", `<details class="mt-4"><summary class="cursor-pointer font-bold text-brand-800">جاهزية الإطلاق (${done}/${cs.length})</summary>${html}</details>`);
  }
});
on("launchHide", () => { try { localStorage.setItem("wb_launch_hide", "1"); } catch (_) {} Shell.rerender(); });
on("lockReset", () => act("SAVE_SETTING", { key: "RESET_LOCKED", value: true }, { title: "قفل التصفير", message: "بعد القفل سيحتاج المدير الأساسي إلى تأكيد إضافي لكل عملية تصفير. هل تريد تفعيل القفل؟", ok: "اقفل" }));

// ================================================================ رسالة الإطلاق (واتساب)
function launchText() {
  const d = A(), ph = d.phases.find(p => p.Booking_Open) || d.phases[d.phases.length - 1] || {}, base = location.origin + location.pathname.replace(/index\.html$/, "");
  const end = ph.End_DateTime ? String(ph.End_DateTime).slice(0, 10) : "";
  return `📚 *منصة حجز الكتب المخفضة* — النقابة العامة بالدقهلية

كتب ولادك الخارجية *بخصم ${fmt((d.settingsMap || {}).UNIFIED_EMP_DISCOUNT_PCT || 16)}%* وبالتقسيط المريح 💜
الحجز مفتوح دلوقتي${ph.Phase_Name ? ` لـ «${ph.Phase_Name}»` : ""}${end ? ` لحد ${end}` : ""}

👈 ادخل من موبايلك:
${base}

✅ ادخل برقمك الوظيفي + آخر 4 أرقام من القومي + موبايلك
✅ اختار ولادك والمنصة تجهزلك كتب صفهم
✅ اختار تدفع كاش أو تقسيط وأكّد

🎬 فيديو طريقة الحجز (دقيقة ونص):
${base}media/booking.mp4

⏱ وقت الحجز بالدقيقة — احجز بدري
❓ مش قادر تدخل؟ اضغط «مش قادر تدخل؟» في صفحة الدخول`;
}
on("launchMsg", () => {
  const t = launchText();
  const m = UI.open(`<textarea class="input !h-72 text-[13px] leading-relaxed" id="lmTxt">${esc(t)}</textarea>
    <div class="grid grid-cols-2 gap-2 mt-3"><button class="btn btn-outline" data-lm="copy">${ic("copy")} نسخ</button><a class="btn btn-success" target="_blank" rel="noopener" data-lm="wa" href="https://wa.me/?text=${encodeURIComponent(t)}">${ic("message-circle")} شارك على واتساب</a></div>
    <p class="text-[12px] text-slate-500 mt-2">عدّل النص براحتك قبل الإرسال. لإرسال تذكير فردي لمن لم يحجز: صفحة «متابعة الأعضاء».</p>`, { title: "رسالة الإطلاق", sub: "جاهزة للجروبات والأعضاء" });
  const ta = m.root.querySelector("#lmTxt"), wa = m.root.querySelector('[data-lm="wa"]');
  ta.addEventListener("input", () => { wa.href = "https://wa.me/?text=" + encodeURIComponent(ta.value); });
  m.root.querySelector('[data-lm="copy"]').addEventListener("click", () => { try { navigator.clipboard.writeText(ta.value); toast("اتنسخت ✅", "success"); } catch (_) { ta.select(); } });
});

// ================================================================ غرفة المتابعة يوم الإطلاق + مسار الحجز (funnel)
// غرفة المتابعة مضمّنة في ADMIN_NAV بملف app.js
const LIVE = { f: null, at: 0, timer: null };
async function liveFetch() { const r = await call("GET_FUNNEL", {}); if (r.success) { LIVE.f = r; LIVE.at = Date.now(); } return r; }
const FUNNEL = [["login", "دخل المنصة"], ["portal", "فتح البوابة"], ["wiz", "بدأ الحجز"], ["review", "وصل للمراجعة"], ["pay", "اختار السداد"], ["submit", "أكّد الحجز"]];
function funnelHTML(f) {
  const m = {}; (f.steps || []).forEach(s => { m[s.step] = s.n; }); const top = Math.max(1, m.login || 0, m.portal || 0);
  return `<div class="space-y-2">${FUNNEL.map(([k, l], i) => { const v = m[k] || 0, prev = i ? (m[FUNNEL[i - 1][0]] || 0) : 0, drop = i && prev ? Math.round((1 - v / prev) * 100) : 0;
    return `<div><div class="flex justify-between text-[12.5px] mb-1"><span class="font-semibold text-slate-700">${l}</span><span class="num"><b>${fmt(v)}</b>${i && prev && drop > 0 ? ` <span class="text-rose-500 text-[11px]">−${drop}%</span>` : ""}</span></div>
      <div class="h-3 rounded-full bg-slate-100 overflow-hidden"><div class="h-full rounded-full bg-gradient-to-l from-brand-600 to-gold-400" style="width:${Math.round(v / top * 100)}%"></div></div></div>`; }).join("")}</div>
    ${(m.review || 0) > (m.submit || 0) ? `<p class="text-[12px] text-amber-700 bg-amber-50 rounded-xl p-2.5 mt-3">💡 ${fmt((m.review || 0) - (m.submit || 0))} وصلوا للمراجعة وما أكّدوش — ابعتلهم تذكير من «متابعة الأعضاء».</p>` : ""}`;
}
Router.add("/a/live", view => {
  const d = A(), today = cairoToday(), { e, b } = maps();
  const f = LIVE.f || { steps: [], recent: [], errs: [], days: [] }, rec = {}; (f.recent || []).forEach(x => { rec[x.step] = x.n; });
  const items = d.resItems.filter(i => String(i.Priority_Timestamp).slice(0, 10) === today && !String(i.Allocation_Status).startsWith("Cancelled"));
  const hdrs = d.resHeaders.filter(h => String(h.Last_Modified_At).slice(0, 10) === today).sort((x, y) => String(y.Last_Modified_At).localeCompare(String(x.Last_Modified_At)));
  const byHour = {}; items.forEach(i => { const h = String(i.Priority_Timestamp).slice(11, 13); byHour[h] = (byHour[h] || 0) + n(i.Requested_Qty); });
  const topB = {}; items.forEach(i => { topB[i.Book_ID] = (topB[i.Book_ID] || 0) + n(i.Requested_Qty); });
  const hrs = Object.keys(byHour).sort(), mx = Math.max(1, ...Object.values(byHour));
  view.innerHTML = UI.pageHead("غرفة المتابعة", `يتحدث كل دقيقة · آخر تحديث ${LIVE.at ? new Date(LIVE.at).toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" }) : "—"}`, `<button class="btn btn-outline btn-sm" data-act="liveNow">${ic("refresh-cw")} تحديث الآن</button>`)
    + `<div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">${UI.kpi("حجوزات اليوم", fmt(new Set(hdrs.map(h => h.Emp_ID)).size), { icon: "notebook-pen", tone: "brand", foot: fmt(items.reduce((s, i) => s + n(i.Requested_Qty), 0)) + " نسخة" })}${UI.kpi("آخر 15 دقيقة", fmt(rec.submit || 0), { icon: "activity", tone: "green", foot: `${fmt(rec.login || 0)} دخول · ${fmt(rec.portal || 0)} فتح` })}${UI.kpi("أخطاء اليوم", fmt((f.errs || []).length), { icon: "triangle-alert", tone: (f.errs || []).length ? "red" : "gray", foot: (f.errs || []).filter(x => x.step === "err:busy").length ? "منها زحمة على الخادم" : "" })}${UI.kpi("زوار اليوم", fmt(((f.steps || []).find(s => s.step === "portal") || {}).n || 0), { icon: "users", tone: "blue" })}</div>
    <div class="grid gap-4 lg:grid-cols-2">
      ${UI.section(`${ic("filter", "text-brand-600")} مسار الحجز اليوم`, "فين الناس بتقف قبل ما تأكّد", funnelHTML(f))}
      ${UI.section(`${ic("chart-column", "text-brand-600")} الحجز بالساعة`, "عدد النسخ المحجوزة اليوم لكل ساعة", hrs.length ? `<div class="flex items-end gap-1.5 h-36">${hrs.map(h => `<div class="flex-1 flex flex-col items-center gap-1"><span class="text-[10px] num text-slate-500">${byHour[h]}</span><div class="w-full rounded-t-lg bg-gradient-to-t from-brand-600 to-brand-400" style="height:${Math.round(byHour[h] / mx * 100)}%"></div><span class="text-[10px] num text-slate-400">${h}</span></div>`).join("")}</div>` : UI.empty("clock", "لا حجوزات اليوم بعد"))}
      ${UI.section(`${ic("activity", "text-emerald-600")} آخر الحجوزات`, "مباشر", hdrs.length ? `<ul class="divide-y divide-slate-100">${hdrs.slice(0, 12).map(h => `<li class="flex items-center gap-2 py-2"><span class="w-2 h-2 rounded-full bg-emerald-500"></span><div class="flex-1 min-w-0 text-[13px]">${empLink(h.Emp_ID, empName(e, h.Emp_ID))} <span class="text-slate-400 text-[11.5px]">${esc((e[h.Emp_ID] || {}).Department || "")}</span></div><b class="num text-[13px]">${fmt(h.Total_Emp_Value)}</b><span class="num text-[11px] text-slate-400">${esc(String(h.Last_Modified_At).slice(11, 16))}</span></li>`).join("")}</ul>` : UI.empty("activity", "مستني أول حجز 👀"))}
      ${UI.section(`${ic("zap", "text-amber-500")} الأكثر حجزاً اليوم`, "", Object.keys(topB).length ? `<ul class="space-y-1.5">${Object.entries(topB).sort((x, y) => y[1] - x[1]).slice(0, 8).map(([k, v]) => `<li class="flex justify-between text-[13px]"><span class="truncate">${esc(bookName(b, k))}</span><b class="num">${v}</b></li>`).join("")}</ul>` : UI.empty("zap", "لسه مفيش حجوزات النهارده"))}
      ${UI.section(`${ic("triangle-alert", "text-rose-500")} مشاكل واجهت الموظفين`, "آخر 24 ساعة — كلّم صاحبها لو اتكررت", (f.errs || []).length ? `<ul class="divide-y divide-slate-100 text-[12.5px]">${f.errs.slice(0, 20).map(x => `<li class="py-1.5 flex gap-2"><span class="num text-slate-400 shrink-0">${esc(new Date(x.at).toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" }))}</span><span class="shrink-0 font-semibold">${esc({ "err:login": "دخول", "err:submit": "حجز", "err:busy": "زحمة", "err:queued": "اتحفظ على الجهاز" }[x.step] || x.step)}</span><span class="text-slate-600 flex-1 min-w-0">${x.emp_id ? empLink(x.emp_id, empName(e, x.emp_id)) + " · " : ""}${esc(x.detail || "")}</span></li>`).join("")}</ul>` : `<div class="text-center text-emerald-700 py-4">✅ مفيش مشاكل</div>`)}
      ${UI.section(`${ic("trending-up", "text-brand-600")} آخر 14 يوم`, "دخول مقابل تأكيد حجز", (f.days || []).length ? (() => { const dd = {}; f.days.forEach(x => { (dd[x.day] = dd[x.day] || {})[x.step] = x.n; }); return `<ul class="text-[12.5px] space-y-1">${Object.keys(dd).map(k => `<li class="flex justify-between"><span class="num">${k.slice(5)}</span><span>دخل <b class="num">${dd[k].login || 0}</b> · حجز <b class="num text-emerald-700">${dd[k].submit || 0}</b></span></li>`).join("")}</ul>`; })() : UI.empty("trending-up", "البيانات بتبدأ تتجمع من النهارده"))}
    </div>`;
  if (!LIVE.f && !LIVE.tried) { LIVE.tried = 1; liveFetch().then(r => { if (r.success && Router.current === "/a/live") Shell.rerender(); }); }
  clearInterval(LIVE.timer);
  LIVE.timer = setInterval(async () => { if (Router.current !== "/a/live") return clearInterval(LIVE.timer); if (document.hidden) return; await Promise.all([liveFetch(), Admin.load()]); if (Router.current === "/a/live") Shell.rerender(); }, 60000);
});
on("liveNow", async () => { await Promise.all([liveFetch(), Admin.load()]); Shell.rerender(); });

// ================================================================ (4) ملف الكتاب: كل شيء عن الكتاب في شاشة واحدة (من بيانات الإدارة المحمّلة — بلا طلب للخادم)
on("bookFile", id => {
  const d = A(), { b, e } = maps(), bk = b[id] || {}, st = (d.stockMap || {})[id] || {};
  const live = i => !String(i.Allocation_Status).startsWith("Cancelled") && n(i.Requested_Qty) > 0;
  const all = d.resItems.filter(i => i.Book_ID === id && live(i)), cur = all.filter(i => i.Phase_ID === APP.phaseId).sort((x, y) => String(x.Priority_Timestamp).localeCompare(String(y.Priority_Timestamp)));
  const byPh = {}; all.forEach(i => { const o = byPh[i.Phase_ID] = byPh[i.Phase_ID] || { q: 0, al: 0, dl: 0, p: new Set() }; o.q += n(i.Requested_Qty); o.al += n(i.Allocated_Qty); o.dl += n(i.Delivered_Qty); o.p.add(i.Emp_ID); });
  const rets = d.deliveryReturns.filter(x => x.Book_ID === id && /RETURN/.test(x.Doc_Type));
  const po = d.poSnapshots.filter(p => p.Book_ID === id && p.Phase_ID === APP.phaseId);
  const mg = r2(n(bk.Emp_Selling_Price) - n(bk.Standard_Net_Cost));
  const rq = sum(cur, "Requested_Qty"), al = sum(cur, "Allocated_Qty");
  const tile = (l, v, cls) => `<div class="rounded-xl ${cls || "bg-slate-50"} p-2 text-center"><div class="text-[10.5px] text-slate-500">${l}</div><div class="font-bold num text-[15px]">${v}</div></div>`;
  UI.open(`<div class="flex items-center gap-2 flex-wrap mb-3"><span class="rounded-lg bg-brand-50 text-brand-800 px-2 py-0.5 text-[12px] font-bold num">${esc(id)}</span>${pill(bk.Book_Status)}<span class="text-[12px] text-slate-500">${esc([bk.Publisher, bk.Subject, bk.Book_Part, bk.School_Types].filter(Boolean).join(" · "))}</span></div>
    <div class="label">السعر</div><div class="grid grid-cols-4 gap-1.5 mb-3">${tile("قبل الخصم", fmt(bk.Cover_Price))}${tile("للموظف", fmt(bk.Emp_Selling_Price), "bg-brand-50")}${tile("التكلفة", fmt(bk.Standard_Net_Cost))}${tile("الهامش", fmt(mg), mg < 0 ? "bg-rose-50 text-rose-700" : "bg-emerald-50")}</div>
    <div class="label">المرحلة الحالية</div><div class="grid grid-cols-4 gap-1.5 mb-3">${tile("حاجز", fmt(new Set(cur.map(i => i.Emp_ID)).size))}${tile("محجوز", fmt(rq))}${tile("مخصص", fmt(al))}${tile("منتظر", fmt(Math.max(0, rq - al)), rq > al ? "bg-amber-50" : "bg-slate-50")}</div>
    <div class="label">المخزن والتوريد</div><div class="grid grid-cols-4 gap-1.5 mb-3">${tile("بالمخزن", fmt(st.onHand || 0))}${tile("حر", fmt(st.free || 0), (st.free || 0) ? "bg-emerald-50" : "bg-slate-50")}${tile("طُلب", fmt(sum(po, "Net_Order_To_Supplier_Qty")))}${tile("مرتجعات", fmt(rets.reduce((s, x) => s + n(x.Qty), 0)))}</div>
    ${Object.keys(byPh).length > 1 ? `<div class="label">كل المراحل</div><ul class="text-[12.5px] mb-3 divide-y divide-slate-100">${Object.keys(byPh).map(p => `<li class="flex justify-between py-1.5"><span>${esc((d.phases.find(x => x.Phase_ID === p) || {}).Phase_Name || p)}</span><span class="num">${byPh[p].p.size} حاجز · ${byPh[p].q} نسخة · سُلّم ${byPh[p].dl}</span></li>`).join("")}</ul>` : ""}
    <div class="label">الحاجزون حسب وقت الحجز (${fmt(cur.length)})</div>
    ${cur.length ? `<ol class="divide-y divide-slate-100 text-[13px] max-h-72 overflow-y-auto">${cur.slice(0, 200).map((i, k) => `<li class="flex items-start gap-2 py-1.5"><b class="w-6 text-slate-400 num">${k + 1}</b><div class="flex-1 min-w-0">${empLink(i.Emp_ID, empName(e, i.Emp_ID))}${i.Beneficiary ? ` <span class="text-[11px] text-sky-700">لـ ${esc(i.Beneficiary)}</span>` : ""}<div class="text-[11px] text-slate-400 num" dir="ltr">${esc(String(i.Priority_Timestamp).slice(0, 16))}</div></div><span class="num text-[12px] whitespace-nowrap">${fmt(i.Requested_Qty)} / <b>${fmt(i.Allocated_Qty)}</b></span></li>`).join("")}</ol>` : `<div class="text-[13px] text-slate-500 py-2">لا حجوزات لهذا الكتاب في المرحلة.</div>`}`,
    { title: bookName(b, id), sub: "ملف الكتاب", footer: `<div class="flex flex-wrap gap-2 justify-end">${can("SAVE_BOOK") ? `<button class="btn btn-outline btn-sm" data-act="bookForm" data-id="${esc(id)}">${ic("pencil")} تعديل الكتاب</button>` : ""}<button class="btn btn-primary btn-sm" data-act="bookResList" data-id="${esc(id)}">${ic("users")} إدارة الحاجزين</button></div>` });
});
// الضغط على اسم أي كتاب في الإدارة يفتح ملفه؛ «إدارة الحاجزين» القديمة متاحة من داخله
ACTIONS.bookResList = ACTIONS.bookRes;
on("bookRes", id => { while (UI._stack.length) UI.close(UI._stack[UI._stack.length - 1], true); ACTIONS.bookFile(id); });
const _bookResList0 = ACTIONS.bookResList;
on("bookResList", id => { while (UI._stack.length) UI.close(UI._stack[UI._stack.length - 1], true); _bookResList0(id); });

// ================================================================ الشُّعب (علمي/أدبي/بكالوريا…): إدارة مرنة للصفوف والكتب
// الإعداد GRADE_TRACKS = {"2 ثانوي": ["علمي","أدبي",...]}؛ حقل الكتاب Tracks (فارغ = مشترك لكل الشعب). الأزهر واللغات والحكومي بنفس الشعب.
const TRK = { grade: "", sel: {}, dirty: {} };
const trkList = () => { const v = (A().settingsMap || {}).GRADE_TRACKS; let o = v; if (typeof v === "string") { try { o = JSON.parse(v || "{}"); } catch (_) { o = {}; } } return o || {}; };
const bookTracks = b => String(b.Tracks || "").split(/[،,]/).map(x => x.trim()).filter(Boolean);
on("tracksMgr", () => {
  const tl = trkList(), grades = (A().catalog.grades || []).map(g => g.label);
  TRK.grade = TRK.grade || Object.keys(tl)[0] || "2 ثانوي"; TRK.dirty = {};
  trkOpen();
});
function trkBody() {
  const tl = trkList(), g = TRK.grade, tracks = tl[g] || [], books = A().books.filter(b => b.Grade === g);
  const bySub = {}; books.forEach(b => (bySub[b.Subject || "—"] = bySub[b.Subject || "—"] || []).push(b));
  const cur = b => TRK.dirty[b.Book_ID] || bookTracks(b);
  const chip = (b, t) => { const on = cur(b).includes(t); return `<button class="rounded-full px-2 h-7 text-[11.5px] font-semibold ring-1 ${on ? "bg-brand-700 text-white ring-brand-700" : "bg-white text-slate-600 ring-slate-200"}" data-trk="${esc(b.Book_ID)}|${esc(t)}">${esc(t)}</button>`; };
  const grades = Object.keys(tl).concat((A().catalog.grades || []).map(x => x.label).filter(x => /ثانوي/.test(x) && !tl[x]));
  return `<div class="flex gap-1.5 overflow-x-auto pb-1 mb-3">${grades.map(x => `<button class="chip shrink-0" data-trkg="${esc(x)}" aria-pressed="${x === g}">${esc(x)}${tl[x] ? ` <span class="num opacity-60">${tl[x].length}</span>` : ""}</button>`).join("")}</div>
    <div class="rounded-2xl bg-brand-50/60 ring-1 ring-brand-100 p-3 mb-3"><div class="flex items-center justify-between gap-2"><b class="text-[13.5px] text-brand-900">شُعب ${esc(g)}</b><button class="btn btn-outline btn-xs" data-trkedit>${ic("pencil")} تعديل القائمة</button></div>
      <div class="flex flex-wrap gap-1.5 mt-2">${tracks.length ? tracks.map(t => `<span class="rounded-full bg-white ring-1 ring-brand-200 px-2.5 py-1 text-[12px] font-semibold text-brand-800">${esc(t)}</span>`).join("") : `<span class="text-[12.5px] text-slate-500">الصف ده من غير شُعب — كل كتبه للكل.</span>`}</div>
      <p class="text-[11.5px] text-slate-500 mt-2">${ic("info", "inline -mt-0.5")} نفس الشُّعب للحكومي واللغات والأزهر. الكتاب من غير شعبة = <b>مشترك</b> يظهر لكل الشعب.</p></div>
    ${tracks.length ? Object.keys(bySub).sort((a, b) => a.localeCompare(b, "ar")).map(sub => { const l = bySub[sub];
      return `<section class="rounded-2xl ring-1 ring-slate-200 bg-white mb-2 overflow-hidden"><div class="flex items-center gap-2 p-2.5 bg-slate-50 border-b border-slate-100"><b class="flex-1 text-[13.5px]">${esc(sub)} <span class="text-[11px] text-slate-400 font-normal num">${l.length} كتاب</span></b>
          <select class="input !h-8 !w-auto !text-[12px]" data-trksub="${esc(sub)}"><option value="">طبّق على كل كتب المادة…</option><option value="__all">مشترك (كل الشعب)</option>${tracks.map(t => `<option value="${esc(t)}">${esc(t)} فقط</option>`).join("")}</select></div>
        <ul class="divide-y divide-slate-100">${l.map(b => `<li class="p-2.5"><div class="text-[12.5px] font-semibold text-slate-800">${esc(b.Book_Name)} <span class="text-[10.5px] text-slate-400 num">${esc(b.Book_ID)}</span>${TRK.dirty[b.Book_ID] ? ` <span class="text-amber-600 text-[11px]">• معدّل</span>` : ""}</div>
          <div class="flex flex-wrap gap-1 mt-1.5">${tracks.map(t => chip(b, t)).join("")}${cur(b).length ? "" : `<span class="rounded-full px-2 h-7 inline-flex items-center text-[11.5px] bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">مشترك</span>`}</div></li>`).join("")}</ul></section>`; }).join("") : ""}`;
}
function trkOpen() {
  const n = () => Object.keys(TRK.dirty).length;
  const m = UI.open(`<div id="trkBody">${trkBody()}</div>`, { title: "الشُّعب الدراسية", sub: "علمي · أدبي · بكالوريا — مرنة بالكامل", wide: true,
    footer: `<div class="flex items-center justify-between gap-2"><span class="text-[12.5px] text-slate-500" id="trkN"></span><button class="btn btn-primary" id="trkSave">${ic("check")} حفظ شُعب الكتب</button></div>` });
  const re = () => { m.root.querySelector("#trkBody").innerHTML = trkBody(); m.root.querySelector("#trkN").textContent = n() ? `${n()} كتاب معدّل` : ""; };
  m.root.addEventListener("click", async ev => {
    const c = ev.target.closest("[data-trk]"), g = ev.target.closest("[data-trkg]"), ed = ev.target.closest("[data-trkedit]");
    if (c) { const [id, t] = c.dataset.trk.split("|"), b = A().books.find(x => x.Book_ID === id); const cur = (TRK.dirty[id] || bookTracks(b)).slice(); const i = cur.indexOf(t); i < 0 ? cur.push(t) : cur.splice(i, 1); TRK.dirty[id] = cur; re(); }
    if (g) { TRK.grade = g.dataset.trkg; re(); }
    if (ed) { const tl = trkList(), v = await UI.form({ title: "شُعب " + TRK.grade, intro: "شعبة في كل سطر. سيبها فاضية لو الصف من غير شُعب.", fields: [{ name: "t", label: "الشُّعب", type: "textarea", rows: 7, value: (tl[TRK.grade] || []).join("\n") }], ok: "حفظ" });
      if (!v) return; const list = String(v.t).split(/\n+/).map(x => x.trim()).filter(Boolean), nt = Object.assign({}, tl); if (list.length) nt[TRK.grade] = list; else delete nt[TRK.grade];
      const r = await call("SAVE_SETTING", { key: "GRADE_TRACKS", value: JSON.stringify(nt) }, { block: true }); toast(r.message || "تم", r.success ? "success" : "danger"); if (r.success) { await Admin.load(); re(); } }
  });
  m.root.addEventListener("change", ev => { const sel = ev.target.closest("[data-trksub]"); if (!sel || !sel.value) return;
    A().books.filter(b => b.Grade === TRK.grade && (b.Subject || "—") === sel.dataset.trksub).forEach(b => { TRK.dirty[b.Book_ID] = sel.value === "__all" ? [] : [sel.value]; }); re(); });
  m.root.querySelector("#trkSave").addEventListener("click", async () => {
    const rows = Object.keys(TRK.dirty).map(id => ({ bookId: id, tracks: TRK.dirty[id] })); if (!rows.length) return toast("مفيش تعديلات", "info");
    const r = await call("SET_BOOK_TRACKS", { rows }, { block: true }); toast(r.message, r.success ? "success" : "danger"); if (r.success) { TRK.dirty = {}; await Admin.load(); re(); }
  });
}
// التبويب المخصص للشُّعب موجود الآن داخل صفحة الكتب مباشرة (BK_UI.tab = "tracks")
_wrapA("/a/books", view => {
  if (!can("SAVE_BOOK") || view.querySelector('[data-act="bkTab"]')) return;
  const btn = `<button class="btn btn-outline btn-sm" data-act="tracksMgr">${ic("graduation-cap")} الشُّعب (علمي/أدبي/بكالوريا)</button>`;
  const bp = view.querySelector("[data-act=bulkPrice]"); if (bp) bp.insertAdjacentHTML("afterend", btn);
});

// ================================================================ حساب العضو: له / عليه + تسوية الرصيد + طلب بالمتبقي
const acctOf = invs => { const lah = invs.reduce((s, i) => s + n(i.Credit_Balance), 0), alayh = invs.reduce((s, i) => s + n(i.Remaining_Balance), 0); return { lah, alayh, net: alayh - lah }; };
/** بنود لم تُخصَّص بعد التوزيع (المتبقي للمرحلة التالية) — لا تشمل ما اختار العضو إنهاءه */
const leftoverOf = (items, invPhases) => items.filter(i => invPhases.has(i.Phase_ID) && !String(i.Allocation_Status).startsWith("Cancelled") && i.Allocation_Status !== "Carried_Forward"
  && i.Waitlist_Choice !== "cancel" && n(i.Requested_Qty) > Math.max(n(i.Allocated_Qty), n(i.Delivered_Qty)));
function acctCardHTML(a, opts) {
  const tone = a.net > 0.004 ? ["عليه", "rose"] : a.net < -0.004 ? ["له", "emerald"] : ["متزن", "slate"];
  return `<section class="rounded-2xl ring-1 ring-slate-200 bg-white p-3 mb-3"><div class="flex items-center justify-between gap-2 mb-2"><b class="text-[14px] text-slate-900">${ic("scale", "inline -mt-0.5")} ${opts.title || "حساب العضو"}</b><span class="pill pill-${tone[1] === "slate" ? "brand" : tone[1] === "rose" ? "red" : "green"}">${tone[0]}${tone[0] !== "متزن" ? " " + fmt(Math.abs(a.net)) + " ج.م" : ""}</span></div>
    <div class="grid grid-cols-3 gap-2 text-center"><div class="rounded-xl bg-rose-50 p-2"><div class="text-[11.5px] text-rose-700">${opts.due || "عليه (متبقي)"}</div><b class="num text-rose-700 text-[16px]">${fmt(a.alayh)}</b></div>
      <div class="rounded-xl bg-emerald-50 p-2"><div class="text-[11.5px] text-emerald-700">${opts.cr || "له (رصيد)"}</div><b class="num text-emerald-700 text-[16px]">${fmt(a.lah)}</b></div>
      <div class="rounded-xl bg-slate-50 p-2"><div class="text-[11.5px] text-slate-600">الصافي</div><b class="num text-[16px] ${a.net > 0 ? "text-rose-700" : a.net < 0 ? "text-emerald-700" : "text-slate-700"}">${fmt(Math.abs(a.net))}</b></div></div>
    ${opts.extra || ""}</section>`;
}
if (typeof epBody === "function") {
  const _epBody0 = epBody;
  epBody = function (id) {
    const d = A(), invs = d.empInvoices.filter(i => i.Emp_ID === id), a = acctOf(invs);
    const lo = leftoverOf(d.resItems.filter(i => i.Emp_ID === id), new Set(invs.map(i => i.Phase_ID)));
    const btns = [a.lah > 0 && a.alayh > 0 && can("TRANSFER_EMPLOYEE_CREDIT") ? `<button class="btn btn-primary btn-sm" data-act="settleCredit" data-id="${esc(id)}">${ic("arrow-left-right")} خصم الرصيد من المتبقي (${fmt(Math.min(a.lah, a.alayh))})</button>` : "",
      a.lah > 0 && !(a.alayh > 0) && can("REFUND_EMPLOYEE_CREDIT") ? `<span class="text-[12px] text-emerald-700">العضو له رصيد ومفيش عليه متبقي — ممكن «رد الرصيد» من الفواتير أو يُخصم من فاتورته الجاية.</span>` : "",
      invs.some(i => planIsInst(i) && n(i.Remaining_Balance) > 0.004) && can("EXTEND_EMP_PLAN") ? `<button class="btn btn-outline btn-sm" data-act="extendPlan" data-id="${esc(id)}">${ic("calendar-range")} مد مدة السداد</button>` : "",
      lo.length ? `<button class="btn btn-outline btn-sm" data-act="printLeftover" data-id="${esc(id)}">${ic("printer")} طلب بالمتبقي (${lo.length})</button>` : ""].filter(Boolean).join("");
    return ((invs.length || lo.length) ? acctCardHTML(a, { extra: btns ? `<div class="flex flex-wrap items-center gap-2 mt-2.5">${btns}</div>` : "" }) : "") + _epBody0(id);
  };
}
on("settleCredit", async id => {
  const invs = A().empInvoices.filter(i => i.Emp_ID === id), from = invs.filter(i => n(i.Credit_Balance) > 0), to = invs.filter(i => n(i.Remaining_Balance) > 0).sort((x, y) => String(x.Issue_Date).localeCompare(String(y.Issue_Date)));
  const a = acctOf(invs), amt = Math.min(a.lah, a.alayh);
  if (!(await UI.confirm({ title: "تسوية رصيد العضو", message: `يُخصم ${fmt(amt)} ج.م من رصيده (له) ويُضاف سداداً على فواتيره المتبقية (عليه) — قيد داخلي بدون نقدية، ويظهر في كشف الحساب.`, ok: "سوّي الرصيد" }))) return;
  let done = 0; const cr = from.map(i => ({ id: i.Emp_Inv_ID, v: n(i.Credit_Balance) })), du = to.map(i => ({ id: i.Emp_Inv_ID, v: n(i.Remaining_Balance) }));
  for (const f of cr) for (const t of du) { const x = Math.min(f.v, t.v); if (x <= 0.004) continue;
    const r = await call("TRANSFER_EMPLOYEE_CREDIT", { fromInvId: f.id, toInvId: t.id, amount: Math.round(x * 100) / 100 }, { block: true });
    if (!r.success) { toast(r.message, "danger"); break; } f.v -= x; t.v -= x; done += x; }
  if (done) toast(`تمت تسوية ${fmt(done)} ج.م`, "success");
  await Admin.load(); const el = $("#epBody"); if (el) el.innerHTML = epBody(id);
});
/** طلب حجز بالمتبقي (الكتب التي لم تُخصَّص في مرحلتها) — جاهز للطباعة للمرحلة التالية */
on("printLeftover", id => {
  const d = A(), { e, b } = maps(), emp = e[id] || {}, invs = d.empInvoices.filter(i => i.Emp_ID === id);
  const lo = leftoverOf(d.resItems.filter(i => i.Emp_ID === id), new Set(invs.map(i => i.Phase_ID))); if (!lo.length) return toast("لا يوجد متبقي", "info");
  const ph = by(d.phases, "Phase_ID"), from = [...new Set(lo.map(i => (ph[i.Phase_ID] || {}).Phase_Name || i.Phase_ID))].join(" + ");
  const next = (d.phases.find(p => p.Phase_Status === "Open") || {}).Phase_Name || "المرحلة التالية";
  Doc.show("طلب بالمتبقي " + id, Doc.reservation({ title: "طلب حجز بالمتبقي", no: id + "-REM", date: new Date().toISOString(), phase: next, status: "متبقي",
    emp: { name: emp.Full_Name || id, id, dept: emp.Department, mobile: emp.Mobile },
    lines: lo.map(i => { const bk = b[i.Book_ID] || {}; return { code: i.Book_ID, name: bk.Book_Name, grade: bk.Grade, ben: i.Beneficiary, qty: n(i.Requested_Qty) - Math.max(n(i.Allocated_Qty), n(i.Delivered_Qty)), cover: bk.Cover_Price, price: bk.Emp_Selling_Price, ts: i.Priority_Timestamp || "" }; }),
    note: `• كتب حُجزت في «${esc(from)}» ولم تُسلَّم لعدم وصولها، وتُرحَّل إلى «${esc(next)}» بوقت الحجز الأصلي.<br>• الأسعار تقديرية وتُثبَّت عند التوزيع، ولا تدخل أي فاتورة سابقة.`,
    plan: { method: "", down: 0, count: 0, per: 0 } }), { file: "متبقي-" + id });
});

// ================================================================ صفحة المرتجعات (الإدارة): الطلبات المعلّقة + سجل القرارات + أذون المرتجع
// المرتجعات مضمّنة في ADMIN_NAV بملف app.js
const RET = { tab: "pending", q: "" };
const rjson = i => { try { return JSON.parse(i.Return_Request || "null"); } catch (_) { return null; } };
on("retTab", t => { RET.tab = t; Router.render(); });
Router.add("/a/returns", view => {
  const d = A(), { e, b } = maps(), ph = by(d.phases, "Phase_ID"), win = n((d.settingsMap || {}).EMP_RETURN_WINDOW_DAYS) || 7;
  const reqs = d.resItems.map(i => ({ i, r: rjson(i) })).filter(x => x.r);
  const pend = reqs.filter(x => x.r.status === "Pending").sort((a, c) => String(a.r.at).localeCompare(String(c.r.at)));
  const done = reqs.filter(x => x.r.status !== "Pending").sort((a, c) => String(c.r.resolvedAt || "").localeCompare(String(a.r.resolvedAt || "")));
  const docs = d.deliveryReturns.filter(x => x.Doc_Type === "EMP_RETURN" || x.Doc_Type === "EMP_EXCHANGE").sort((a, c) => String(c.Trans_Date).localeCompare(String(a.Trans_Date)));
  const val = docs.reduce((s, x) => s + Math.abs(n(x.Total_Amount_Impact)), 0), qty = docs.filter(x => x.Doc_Type === "EMP_RETURN").reduce((s, x) => s + n(x.Qty), 0), exq = docs.filter(x => x.Doc_Type === "EMP_EXCHANGE").reduce((s, x) => s + n(x.Qty), 0);
  const kindPill = r => r.kind === "EXCHANGE" ? pill("", "استبدال", "blue") : pill("", "مرتجع", "amber");
  const late = r => (Date.now() - new Date(String(r.at).replace(" ", "T"))) / 864e5 > 2;
  done.forEach(x => (x.r.history || []).forEach(h => { if (h.status !== "Pending") done.push({ i: x.i, r: h, old: 1 }); }));
  const appr = done.filter(x => x.r.status === "Approved").length, rej = done.length - appr;
  const reasons = {}; reqs.forEach(x => { const k = String(x.r.reason || "بدون سبب").trim(); reasons[k] = (reasons[k] || 0) + 1; });
  const topR = Object.entries(reasons).sort((a, c) => c[1] - a[1]).slice(0, 4);
  const age = at => { const h = (Date.now() - new Date(String(at).replace(" ", "T"))) / 36e5; return isNaN(h) ? "" : h < 24 ? Math.max(1, Math.round(h)) + " ساعة" : Math.round(h / 24) + " يوم"; };
  const who = id => `${empLink(id, empName(e, id))} <span class="text-[11px] text-slate-400 num">${esc(id)}</span>`;
  const kpi = (l, v, t) => `<div class="card p-3"><div class="text-[12px] text-slate-500">${l}</div><b class="num text-[20px] ${t || "text-slate-900"}">${v}</b></div>`;
  const tab = (k, l, c) => `<button class="chip" data-act="retTab" data-id="${k}" aria-pressed="${RET.tab === k}">${l} <span class="num opacity-70">${fmt(c)}</span></button>`;
  const reqRow = x => { const i = x.i, r = x.r, bk = b[i.Book_ID] || {};
    return { i, r, bk, ph: (ph[i.Phase_ID] || {}).Phase_Name || i.Phase_ID, amt: n(r.qty) * n(i.Unit_Emp_Price) }; };
  let body = "";
  if (RET.tab === "pending") body = pend.length ? UI.table([
      { t: "الموظف", v: x => who(x.i.Emp_ID) },
      { t: "الكتاب", v: x => `<b>${esc(bookName(b, x.i.Book_ID))}</b><div class="text-[11.5px] text-slate-500">${esc(x.ph)}${x.i.Beneficiary ? " · لـ " + esc(x.i.Beneficiary) : ""}</div>` },
      { t: "العدد", cls: "num", v: x => fmt(x.r.qty) }, { t: "القيمة", cls: "num", v: x => `<b>${fmt(x.amt)}</b>` },
      { t: "النوع والسبب", v: x => `${kindPill(x.r)} ${esc(x.r.reason)}<div>${x.r.kind === "EXCHANGE" ? "" : x.r.condition === "DAMAGED" ? pill("", "فيه عيب", "red") : pill("", "سليم", "green")}</div>` },
      { t: "منذ", cls: "num whitespace-nowrap", v: x => `<span class="${late(x.r) ? "text-rose-600 font-bold" : ""}">${late(x.r) ? "⚠️ " : ""}${esc(age(x.r.at))}</span><div class="text-[11px] text-slate-400">${esc(dt(x.r.at))}</div>` },
      { t: "", actions: true, v: x => can("RESOLVE_RETURN_REQUEST") ? `<div class="inline-flex gap-1"><button class="btn btn-primary btn-xs" data-act="retRes" data-id="${esc(x.i.Res_Item_ID)}|1">${ic("check")} اعتماد</button><button class="btn btn-outline btn-xs" data-act="retRes" data-id="${esc(x.i.Res_Item_ID)}|0">رفض</button></div>` : "" }
    ], pend.map(reqRow)) : UI.empty("undo-2", "مفيش طلبات مرتجع معلّقة 👌", "أي طلب من الموظفين هيظهر هنا للاعتماد أو الرفض");
  else if (RET.tab === "log") body = done.length ? UI.table([
      { t: "الموظف", v: x => who(x.i.Emp_ID) },
      { t: "الكتاب", v: x => `<b>${esc(bookName(b, x.i.Book_ID))}</b><div class="text-[11.5px] text-slate-500">${esc(x.ph)}</div>` },
      { t: "العدد", cls: "num", v: x => fmt(x.r.qty) }, { t: "النوع والسبب", v: x => `${kindPill(x.r)} ${esc(x.r.reason)}${x.old ? ' <span class="text-[11px] text-slate-400">(طلب سابق)</span>' : ""}` },
      { t: "القرار", v: x => (x.r.status === "Approved" ? pill("", "معتمد", "green") : pill("", "مرفوض", "red")) + (x.r.note ? `<div class="text-[11.5px] text-slate-500 mt-0.5">${esc(x.r.note)}</div>` : "") },
      { t: "بواسطة", v: x => `${esc(x.r.by || "")}<div class="text-[11px] text-slate-400 num">${esc(dt(x.r.resolvedAt))}</div>` }
    ], done.map(reqRow)) : `<p class="text-center text-slate-500 py-8">لسه مفيش قرارات.</p>`;
  else body = docs.length ? UI.table([
      { t: "المستند", cls: "num", v: x => `${x.Doc_Type === "EMP_EXCHANGE" ? pill("", "استبدال", "blue") : pill("", "مرتجع", "amber")} <b>${esc(x.Printed_Receipt_No)}</b><div class="text-[11px] text-slate-400">${esc(dt(x.Trans_Date))}</div>` },
      { t: "الموظف", v: x => who(x.Party_ID) }, { t: "الكتاب", v: x => esc(bookName(b, x.Book_ID)) },
      { t: "العدد", cls: "num", v: x => fmt(x.Qty) }, { t: "القيمة", cls: "num", v: x => x.Doc_Type === "EMP_EXCHANGE" ? `<span class="text-slate-400 text-[12px]">بدون أثر مالي</span>` : `<b>${fmt(Math.abs(n(x.Total_Amount_Impact)))}</b>` },
      { t: "السبب", v: x => esc(x.Return_Reason || "") },
      { t: "", actions: true, v: x => `<button class="act-ic act-ic-edit" data-act="printDoc" data-id="${esc(x.Printed_Receipt_No)}" title="طباعة إذن المرتجع" aria-label="طباعة إذن المرتجع">${ic("printer")}</button>` }
    ], docs) : `<p class="text-center text-slate-500 py-8">لا توجد أذون مرتجع.</p>`;
  view.innerHTML = `${UI.pageHead ? UI.pageHead("المرتجعات", `طلبات الموظفين وقراراتها وأذون المرتجع — مدة المرتجع ${win} أيام من الاستلام`) : `<h1 class="text-[20px] font-extrabold mb-1">المرتجعات</h1><p class="text-[12.5px] text-slate-500 mb-3">مدة المرتجع ${win} أيام من الاستلام</p>`}
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-2 mb-3">${kpi("طلبات معلّقة" + (pend.filter(x => late(x.r)).length ? ` <span class="text-rose-600">(${pend.filter(x => late(x.r)).length} متأخر)</span>` : ""), fmt(pend.length), pend.length ? "text-amber-600" : "")}${kpi("معتمد / مرفوض", `${fmt(appr)} / ${fmt(rej)}`)}${kpi("مرتجع / استبدال", `${fmt(qty)} / ${fmt(exq)}`)}${kpi("قيمة المرتجع", fmt(val) + ' <span class="text-[12px] font-normal">ج.م</span>', "text-emerald-700")}</div>
    ${topR.length ? `<div class="card p-3 mb-3"><div class="text-[12.5px] font-bold text-slate-700 mb-1.5">أكثر أسباب المرتجع</div><div class="flex flex-wrap gap-1.5">${topR.map(([k, c]) => `<span class="rounded-full bg-slate-100 px-2.5 py-1 text-[12px]">${esc(k)} <b class="num">${c}</b></span>`).join("")}</div></div>` : ""}
    <div class="flex gap-1.5 overflow-x-auto pb-1 mb-3">${tab("pending", "معلّقة", pend.length)}${tab("log", "سجل القرارات", done.length)}${tab("docs", "أذون المرتجع", docs.length)}</div>${body}`;
});

// ================================================================ أفكار خارج الصندوق (الإدارة): أثر المبادرة · التفاوض الجماعي · رسائل واتساب جاهزة
// أثر المبادرة والتفاوض ورسائل واتساب مضمّنة في ADMIN_NAV بملف app.js
const liveItems = () => A().resItems.filter(i => !String(i.Allocation_Status).startsWith("Cancelled") && i.Allocation_Status !== "Carried_Forward" && n(i.Requested_Qty) > 0);
const kpiBox = (l, v, sub, tone) => `<div class="card p-3.5"><div class="text-[12px] text-slate-500">${l}</div><b class="num text-[22px] ${tone || "text-slate-900"}">${v}</b>${sub ? `<div class="text-[11.5px] text-slate-400 mt-0.5">${sub}</div>` : ""}</div>`;

// ---------------------------------------------------------------- 6) تقرير أثر المبادرة (صفحة واحدة للجمعية العمومية/المجلس)
function impactData() {
  const d = A(), { e, b } = maps(), its = liveItems(), invs = d.empInvoices.filter(i => n(i.Net_Final_Invoice_Amount) > 0);
  const fams = new Set(its.map(i => i.Emp_ID)), kids = new Set(its.map(i => i.Emp_ID + "|" + (i.Beneficiary || (b[i.Book_ID] || {}).Grade || "")));
  const copies = its.reduce((s, i) => s + Math.max(n(i.Delivered_Qty) - n(i.Returned_Qty), 0), 0);
  const net = invs.reduce((s, i) => s + n(i.Net_Final_Invoice_Amount), 0), cover = invs.reduce((s, i) => s + n(i.Total_Cover_Amount), 0);
  const saved = invs.reduce((s, i) => s + n(i.Total_Savings), 0) || Math.max(0, cover - net);
  const inst = invs.filter(i => i.Payment_Plan_Type === "INSTALLMENT").length, rels = new Set(its.filter(i => i.Beneficiary).map(i => i.Emp_ID + "|" + i.Beneficiary)).size;
  const dep = {}; fams.forEach(id => { const k = (e[id] || {}).Department || "أخرى"; dep[k] = (dep[k] || 0) + 1; });
  const pub = {}; its.forEach(i => { const p = (b[i.Book_ID] || {}).Publisher || "أخرى"; pub[p] = (pub[p] || 0) + n(i.Requested_Qty); });
  return { fams: fams.size, kids: kids.size, rels, copies, net, cover, saved, inst, invs: invs.length, phases: new Set(its.map(i => i.Phase_ID)).size,
    avg: fams.size ? saved / fams.size : 0, pct: cover ? Math.round(saved / cover * 100) : 0,
    dep: Object.entries(dep).sort((a, c) => c[1] - a[1]).slice(0, 6), pub: Object.entries(pub).sort((a, c) => c[1] - a[1]).slice(0, 6) };
}
Router.add("/a/impact", view => {
  const x = impactData(), bar = (rows, tot) => rows.map(([k, v]) => `<div class="mb-1.5"><div class="flex justify-between text-[12.5px]"><span>${esc(k)}</span><b class="num">${fmt(v)}</b></div><div class="h-1.5 rounded-full bg-slate-100"><div class="h-full rounded-full bg-brand-600" style="width:${Math.round(v / (tot || 1) * 100)}%"></div></div></div>`).join("");
  view.innerHTML = `${UI.pageHead("أثر المبادرة", "صفحة واحدة بالأرقام للمجلس والجمعية العمومية", (x.fams || x.copies) ? `<button class="btn btn-primary btn-sm" data-act="impactPrint">${ic("printer")} طباعة / صورة</button>` : "")}
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-2 mb-3">${kpiBox("أسرة استفادت", fmt(x.fams), x.rels ? `+ ${fmt(x.rels)} قريب` : "")}${kpiBox("طفل / طالب", fmt(x.kids))}${kpiBox("كتاب وصل للبيوت", fmt(x.copies))}${kpiBox("وفّرنا للأسر", fmt(x.saved) + ' <span class="text-[12px] font-normal">ج.م</span>', `${x.pct}% من سعر الغلاف · متوسط ${fmt(Math.round(x.avg))} للأسرة`, "text-emerald-700")}</div>
    <div class="grid lg:grid-cols-2 gap-3"><div class="card p-4"><b class="text-[14px]">الأكثر مشاركة (جهات العمل)</b><div class="mt-2">${bar(x.dep, x.dep[0] ? x.dep[0][1] : 1)}</div></div>
      <div class="card p-4"><b class="text-[14px]">الناشرون الأكثر طلباً (نسخ)</b><div class="mt-2">${bar(x.pub, x.pub[0] ? x.pub[0][1] : 1)}</div></div></div>
    <div class="card p-4 mt-3 text-[13px] text-slate-600">${ic("info", "inline -mt-0.5")} ${fmt(x.inst)} أسرة اختارت التقسيط من ${fmt(x.invs)} فاتورة · ${fmt(x.phases)} مرحلة · قيمة الكتب بعد الخصم ${fmt(x.net)} ج.م بدل ${fmt(x.cover)} ج.م.</div>`;
});
on("impactPrint", () => {
  const x = impactData(), br = Brand.get(), cell = (l, v, s) => `<div style="flex:1;border:1px solid #e4def0;border-radius:3mm;padding:3mm;text-align:center"><div style="font-size:.85em;color:#6b5f86">${l}</div><div style="font-size:1.9em;font-weight:800;color:#3b1d63" class="num">${v}</div>${s ? `<div style="font-size:.75em;color:#8d84a3">${s}</div>` : ""}</div>`;
  const list = rows => `<table style="width:100%">${rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td class="num" style="text-align:left"><b>${fmt(v)}</b></td></tr>`).join("")}</table>`;
  Doc.show("أثر المبادرة", Doc.page(`${Doc.head("أثر مبادرة الكتب", new Date().toISOString().slice(0, 10))}
    <p style="font-size:1.05em;line-height:1.8;margin:2mm 0 4mm">بفضل الله ثم تعاون الزملاء، استفادت <b class="num">${fmt(x.fams)}</b> أسرة من أعضاء ${esc(br.org)} بالحصول على كتب أبنائهم بخصم العاملين وبالتقسيط الميسّر، ووفّرت المبادرة للأسر <b class="num">${fmt(x.saved)}</b> جنيهاً.</p>
    <div style="display:flex;gap:3mm;margin-bottom:3mm">${cell("أسرة", fmt(x.fams))}${cell("طفل / طالب", fmt(x.kids))}${cell("كتاب", fmt(x.copies))}</div>
    <div style="display:flex;gap:3mm;margin-bottom:5mm">${cell("وفّرنا (ج.م)", fmt(x.saved), x.pct + "% من سعر الغلاف")}${cell("متوسط توفير الأسرة", fmt(Math.round(x.avg)))}${cell("اختاروا التقسيط", fmt(x.inst))}</div>
    <div style="display:flex;gap:5mm"><div style="flex:1"><h4>الأكثر مشاركة</h4>${list(x.dep)}</div><div style="flex:1"><h4>الناشرون الأكثر طلباً</h4>${list(x.pub)}</div></div>
    <div class="sig"><div>مسؤول المبادرة</div><div>أمين الصندوق</div><div>رئيس النقابة</div></div>${Doc.foot("أثر المبادرة")}`, "", "", ""), { size: "A4", file: "أثر-المبادرة" });
});

// ---------------------------------------------------------------- 7) التفاوض الجماعي مع المكتبة: الكميات حسب الناشر + محاكاة خصم إضافي + خطاب جاهز
const NEG = { extra: 5 };
function negData() {
  const { b } = maps(), its = liveItems().filter(i => i.Phase_ID === APP.phaseId), by = {};
  its.forEach(i => { const bk = b[i.Book_ID] || {}, p = bk.Publisher || "أخرى", q = n(i.Requested_Qty), o = (by[p] = by[p] || { q: 0, cover: 0, disc: 0, titles: new Set() });
    o.q += q; o.cover += q * n(bk.Cover_Price); o.disc += q * n(bk.Cover_Price) * n(bk.Supplier_Discount_Pct) / 100; o.titles.add(i.Book_ID); });
  return Object.entries(by).map(([p, o]) => ({ p, q: o.q, cover: o.cover, pct: o.cover ? o.disc / o.cover * 100 : 0, titles: o.titles.size })).sort((a, c) => c.q - a.q);
}
Router.add("/a/negotiate", view => {
  const rows = negData(), tq = rows.reduce((s, r) => s + r.q, 0), tc = rows.reduce((s, r) => s + r.cover, 0), gain = tc * NEG.extra / 100;
  view.innerHTML = `${UI.pageHead("التفاوض مع المكتبة", `قوة الشراء الجماعي في «${esc(phaseObj().Phase_Name || "")}» — قبل طلب التوريد`, `<button class="btn btn-primary btn-sm" data-act="negPrint">${ic("printer")} خطاب طلب خصم</button>`)}
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-2 mb-3">${kpiBox("نسخ محجوزة", fmt(tq))}${kpiBox("ناشرون", fmt(rows.length))}${kpiBox("قيمة الغلاف", fmt(tc) + ' <span class="text-[12px] font-normal">ج.م</span>')}${kpiBox(`خصم إضافي ${NEG.extra}% يوفّر`, fmt(Math.round(gain)) + ' <span class="text-[12px] font-normal">ج.م</span>', "تقدر توزعه على الموظفين أو المبادرة", "text-emerald-700")}</div>
    <div class="card p-3 mb-3 flex items-center gap-3"><span class="text-[13px] font-semibold">الخصم الإضافي المطلوب</span><input type="range" min="1" max="15" value="${NEG.extra}" class="flex-1" id="negR"><b class="num w-10 text-center" id="negV">${NEG.extra}%</b></div>
    ${UI.table([{ t: "الناشر", v: r => `<b>${esc(r.p)}</b><div class="text-[11.5px] text-slate-500">${fmt(r.titles)} عنوان</div>` }, { t: "النسخ", cls: "num", v: r => `<b>${fmt(r.q)}</b>` },
      { t: "قيمة الغلاف", cls: "num", v: r => fmt(Math.round(r.cover)) }, { t: "خصم المكتبة الحالي", cls: "num", v: r => r.pct ? r.pct.toFixed(1) + "%" : "—" },
      { t: "توفير الخصم الإضافي", cls: "num", v: r => `<b class="text-emerald-700">${fmt(Math.round(r.cover * NEG.extra / 100))}</b>` }], rows)}`;
  const rg = view.querySelector("#negR"); if (rg) rg.addEventListener("change", () => { NEG.extra = +rg.value; Router.render(); });
});
on("negPrint", () => {
  const rows = negData(), tq = rows.reduce((s, r) => s + r.q, 0), tc = rows.reduce((s, r) => s + r.cover, 0), br = Brand.get();
  Doc.show("خطاب طلب خصم كميات", Doc.page(`${Doc.head("طلب خصم كميات", new Date().toISOString().slice(0, 10))}
    <p style="line-height:1.9">السادة/ مكتبة الإيمان بالمنصورة — تحية طيبة وبعد،<br>نحيطكم علماً بأن حجوزات أعضاء ${esc(br.org)} في «${esc(phaseObj().Phase_Name || "")}» بلغت <b class="num">${fmt(tq)}</b> نسخة بقيمة غلاف <b class="num">${fmt(Math.round(tc))}</b> جنيهاً، موزعة على الناشرين كما يلي. ونظراً لحجم الطلب المجمّع وسداده المنتظم، نرجو التكرم بمنحنا خصم كميات إضافياً قدره <b class="num">${NEG.extra}%</b> على إجمالي التوريد.</p>
    <table><thead><tr><th>م</th><th>الناشر</th><th class="c">العناوين</th><th class="c">النسخ</th><th class="l">قيمة الغلاف</th></tr></thead><tbody>${rows.map((r, i) => `<tr><td class="c num">${i + 1}</td><td><b>${esc(r.p)}</b></td><td class="c num">${r.titles}</td><td class="c num"><b>${r.q}</b></td><td class="l num">${fmt(Math.round(r.cover))}</td></tr>`).join("")}</tbody></table>
    <p style="margin-top:4mm">وتفضلوا بقبول فائق الاحترام،</p><div class="sig"><div>مسؤول المبادرة<br><small>محمود العراقي · 01550100025</small></div><div></div><div>موافقة المكتبة</div></div>${Doc.foot("طلب خصم كميات")}`, "", "", ""), { size: "A4", file: "طلب-خصم-كميات" });
});

// ---------------------------------------------------------------- 8) رسائل واتساب جاهزة لكل فئة (بدون مزوّد): رسالة شخصية لكل عضو + متابعة اللي اتبعتله
const WA = { aud: "ready", tpl: {} };
const WA_SEEN = () => "wb_wa_sent_" + APP.phaseId + "_" + WA.aud;
const waSent = () => { try { return JSON.parse(localStorage.getItem(WA_SEEN()) || "{}"); } catch (_) { return {}; } };
const WA_AUD = {
  ready: ["كتبه جاهزة للاستلام", "أهلاً {الاسم} 👋\nكتب ولادك جاهزة للاستلام من مبادرة الكتب ✅\nالمطلوب عند الاستلام: {المبلغ} ج.م\nافتح التطبيق لمواعيد ومكان الاستلام: {الرابط}"],
  notBooked: ["لسه ما حجزش", "أهلاً {الاسم} 👋\nالحجز مفتوح في «{المرحلة}» بخصم العاملين وبالتقسيط 📚\nاحجز كتب ولادك من هنا: {الرابط}"],
  due: ["عليه متبقي", "أهلاً {الاسم} 👋\nتذكير ودي: المتبقي على فاتورة الكتب {المبلغ} ج.م.\nتقدر تدفع بإنستاباي من التطبيق: {الرابط}"],
  credit: ["ليه رصيد", "أهلاً {الاسم} 👋\nليك رصيد {المبلغ} ج.م في مبادرة الكتب — هيتخصم من فاتورتك الجاية أو تقدر تطلب استرداده من التطبيق: {الرابط}"]
};
function waList() {
  const d = A(), { e } = maps(), ph = APP.phaseId, emp = id => e[id] || {}, link = location.href.replace(/#.*$/, "");
  let rows = [];
  if (WA.aud === "ready") { const by = {}; d.resItems.filter(i => i.Phase_ID === ph && n(i.Allocated_Qty) > n(i.Delivered_Qty)).forEach(i => { by[i.Emp_ID] = 1; });
    rows = Object.keys(by).map(id => { const inv = d.empInvoices.find(v => v.Emp_ID === id && v.Phase_ID === ph) || {}; const pcr = typeof empPriorCredit === "function" ? empPriorCredit(id, inv.Emp_Inv_ID || "").total : 0; return { id, amt: Math.max(0, Math.round((Math.max(n(inv.Down_Payment_Required) - n(inv.Total_Paid_Amount), 0) - pcr) * 100) / 100) }; }); }
  else if (WA.aud === "notBooked") { const booked = new Set(d.resItems.filter(i => i.Phase_ID === ph).map(i => i.Emp_ID)); rows = d.employees.filter(x => !booked.has(x.Emp_ID) && x.Mobile).map(x => ({ id: x.Emp_ID, amt: 0 })); }
  else if (WA.aud === "due") {
    const byId = {}; d.empInvoices.forEach(v => { (byId[v.Emp_ID] = byId[v.Emp_ID] || []).push(v); });
    rows = Object.keys(byId).map(id => ({ id, amt: Math.round(acctOf(byId[id]).net * 100) / 100 })).filter(r => r.amt > 0.004);
  } else {
    const byId = {}; d.empInvoices.forEach(v => { (byId[v.Emp_ID] = byId[v.Emp_ID] || []).push(v); });
    rows = Object.keys(byId).map(id => ({ id, amt: Math.round(-acctOf(byId[id]).net * 100) / 100 })).filter(r => r.amt > 0.004);
  }
  const merged = {}; rows.forEach(r => { merged[r.id] = merged[r.id] ? { id: r.id, amt: merged[r.id].amt + r.amt } : r; });
  return Object.values(merged).map(r => ({ ...r, name: emp(r.id).Full_Name || r.id, mobile: emp(r.id).Mobile || "", link })).filter(r => r.mobile);
}
const waText = r => (WA.tpl[WA.aud] || WA_AUD[WA.aud][1]).replace(/{الاسم}/g, String(r.name).split(/\s+/)[0]).replace(/{المبلغ}/g, fmt(r.amt)).replace(/{المرحلة}/g, phaseObj().Phase_Name || "").replace(/{الرابط}/g, r.link);
on("waAud", v => { WA.aud = v; Router.render(); });
on("waSend", id => { const r = waList().find(x => x.id === id); if (!r) return; window.open(Brand.waLink(r.mobile, waText(r)), "_blank");
  const s = waSent(); s[id] = 1; try { localStorage.setItem(WA_SEEN(), JSON.stringify(s)); } catch (_) {} setTimeout(() => Router.render(), 300); });
on("waReset", () => { try { localStorage.removeItem(WA_SEEN()); } catch (_) {} Router.render(); });
Router.add("/a/wa", view => {
  const list = waList(), sent = waSent(), done = list.filter(r => sent[r.id]).length;
  view.innerHTML = `${UI.pageHead("رسائل واتساب جاهزة", "رسالة شخصية لكل عضو بضغطة — من موبايلك، بدون أي مزوّد")}
    <div class="flex gap-1.5 overflow-x-auto pb-1 mb-3">${Object.keys(WA_AUD).map(k => `<button class="chip shrink-0" data-act="waAud" data-id="${k}" aria-pressed="${WA.aud === k}">${WA_AUD[k][0]}</button>`).join("")}</div>
    <div class="card p-3 mb-3"><div class="label">نص الرسالة <span class="text-slate-400 font-normal">({الاسم} {المبلغ} {المرحلة} {الرابط})</span></div><textarea id="waTpl" class="input !h-auto" rows="4">${esc(WA.tpl[WA.aud] || WA_AUD[WA.aud][1])}</textarea></div>
    <div class="flex items-center justify-between mb-2"><b class="text-[14px]">${fmt(list.length)} عضو · اتبعت لـ <span class="num text-emerald-700">${fmt(done)}</span></b>${done ? `<button class="text-[12px] text-slate-500" data-act="waReset">بدء من جديد</button>` : ""}</div>
    <div class="h-2 rounded-full bg-slate-100 mb-3 overflow-hidden"><div class="h-full bg-emerald-500" style="width:${list.length ? Math.round(done / list.length * 100) : 0}%"></div></div>
    ${list.length ? `<ul class="card divide-y divide-slate-100">${list.map(r => `<li class="flex items-center gap-2 p-3 ${sent[r.id] ? "opacity-60" : ""}"><div class="flex-1 min-w-0"><b class="text-[13.5px]">${esc(r.name)}</b><div class="text-[11.5px] text-slate-500 num">${esc(r.id)}${r.amt ? " · " + fmt(r.amt) + " ج.م" : ""}</div></div>
      <button class="btn ${sent[r.id] ? "btn-outline" : "btn-success"} btn-xs" data-act="waSend" data-id="${esc(r.id)}">${ic("send")} ${sent[r.id] ? "اتبعت ✓" : "ابعت"}</button></li>`).join("")}</ul>` : UI.empty("message-circle", "مفيش أعضاء في الفئة دي", "اختار فئة تانية")}`;
  const ta = view.querySelector("#waTpl"); if (ta) ta.addEventListener("input", () => { WA.tpl[WA.aud] = ta.value; });
});

// ================================================================ نطاق التقارير: المرحلة الحالية · كل المراحل · مراحل بعينها
// تُدمج بيانات المراحل المختارة في «مرحلة افتراضية» __SCOPE مؤقتاً أثناء عرض التقارير فقط، فتعمل كل التقارير كما هي على النطاق كله.
const RSC = { mode: "cur", pick: [] };
function scopeOff() { if (!APP.__virt) return; if (APP.adm === APP.__virt) APP.adm = APP.__real; APP.phaseId = APP.__realPhase; APP.__virt = APP.__real = null; APP.__realPhase = null; }
function scopeOn() {
  if (RSC.mode === "cur" || !APP.adm) return;
  const real = APP.adm, ids = RSC.mode === "all" ? real.phases.map(p => p.Phase_ID) : RSC.pick.filter(id => real.phases.some(p => p.Phase_ID === id));
  if (!ids.length) return;
  const set = new Set(ids), V = "__SCOPE", sel = real.phases.filter(p => set.has(p.Phase_ID)), virt = {};
  Object.keys(real).forEach(k => { const v = real[k];
    virt[k] = Array.isArray(v) && v.length && v[0] && typeof v[0] === "object" && "Phase_ID" in v[0] && k !== "phases" ? v.map(x => set.has(x.Phase_ID) ? Object.assign({}, x, { Phase_ID: V, _Phase: x.Phase_ID }) : x) : v; });
  const last = sel[sel.length - 1] || {};
  virt.phases = real.phases.concat([Object.assign({}, last, { Phase_ID: V, Phase_Name: RSC.mode === "all" ? `كل المراحل (${sel.length})` : sel.map(p => p.Phase_Name).join(" + "),
    Start_DateTime: (sel[0] || {}).Start_DateTime, End_DateTime: last.End_DateTime })]);
  APP.__real = real; APP.__realPhase = APP.phaseId; APP.__virt = virt; APP.adm = virt; APP.phaseId = V; APP.settlement = null;
}
// أي تنقل خارج التقارير يرجّع البيانات الحقيقية فوراً
{ const _render0 = Router.render.bind(Router); Router.render = function () { if (!String(Router.path()).startsWith("/a/reports")) scopeOff(); return _render0(); }; }
on("repScope", m => { scopeOff(); RSC.mode = m; if (m === "pick" && !RSC.pick.length) RSC.pick = [APP.phaseId]; Router.render(); });
on("repScopePh", id => { scopeOff(); const i = RSC.pick.indexOf(id); i < 0 ? RSC.pick.push(id) : RSC.pick.splice(i, 1); if (!RSC.pick.length) RSC.mode = "cur"; Router.render(); });
{ const base = Router.routes["/a/reports"]; if (base) Router.add("/a/reports", view => {
  scopeOff(); const real = APP.adm, curName = (real.phases.find(p => p.Phase_ID === APP.phaseId) || {}).Phase_Name || ""; if (!globalReport(Rep.sel) && Rep.sel !== "R17") scopeOn();
  base(view);
  if (globalReport(Rep.sel)) return;
  const chip = (k, l) => `<button data-act="repScope" data-id="${k}" class="rounded-full px-3 h-8 text-[12.5px] font-bold ring-1 transition ${RSC.mode === k ? "bg-white text-brand-900 ring-white" : "bg-white/10 text-white ring-white/25"}">${l}</button>`;
  const phs = real.phases.slice().reverse().map(p => `<button data-act="repScopePh" data-id="${esc(p.Phase_ID)}" class="rounded-full px-2.5 h-7 text-[11.5px] font-semibold ring-1 ${RSC.pick.includes(p.Phase_ID) ? "bg-gold-400 text-brand-950 ring-gold-400" : "bg-white/10 text-white ring-white/25"}">${esc(p.Phase_Name)}</button>`).join("");
  const bar = `<div class="relative mt-3 rounded-2xl bg-black/15 ring-1 ring-white/15 p-2.5"><div class="flex items-center gap-1.5 flex-wrap"><span class="text-[12px] text-white/80 ml-1">${ic("calendar-range", "inline -mt-0.5")} نطاق التقارير:</span>${chip("cur", Rep.sel==="R17" ? "آخر ٤ مراحل" : "المرحلة الحالية" + (curName ? " · " + esc(curName) : ""))}${chip("all", "كل المراحل")}${chip("pick", "مراحل بعينها")}</div>
    ${RSC.mode === "pick" ? `<div class="flex flex-wrap gap-1.5 mt-2">${phs}</div>` : ""}${RSC.mode !== "cur" ? `<div class="text-[11px] text-white/70 mt-1.5">${ic("info", "inline -mt-0.5")} ${Rep.sel === "R17" ? "كل مرحلة معروضة في عمود مستقل" : "الأرقام مجمّعة للمراحل المختارة، ويُحتسب كل موظف مرة واحدة في عدد المشاركين."}</div>` : ""}</div>`;
  const hero = view.querySelector("section.relative.overflow-hidden"); if (hero) hero.insertAdjacentHTML("beforeend", bar);
}); }

// ================================================================ متابعة طلب التوريد: الإرسال للمكتبة ← الحالة ← الاستلام وطريقته (SAVE_PO_TRACKING / إعداد PO_TRACKING)
const PO_ST = [["draft", "لم يُرسل", "file-text"], ["sent", "أُرسل للمكتبة", "send"], ["confirmed", "أكّدت المكتبة", "circle-check"], ["preparing", "قيد التجهيز", "package"], ["shipped", "في الطريق", "truck"], ["partial", "استُلم جزئياً", "package-check"], ["received", "استُلم بالكامل", "check-check"]];
const PO_METHODS = ["شحن (شركة نقل)", "عربية مؤجرة", "استلام بنفسي من المكتبة", "توصيل من المكتبة", "أخرى"];
const PO_VIA = ["واتساب", "إيميل", "ورقي باليد", "تليفون"];
const poTrackAll = () => { const v = (A().settingsMap || {}).PO_TRACKING; try { return (typeof v === "string" ? JSON.parse(v || "{}") : v) || {}; } catch (_) { return {}; } };
/** مرحلة الطلب: المسجّلة يدوياً، أو المستنتجة من الكميات المستلمة فعلاً */
function poTrackOf(phaseId, supId) {
  const t = poTrackAll()[phaseId + "|" + supId] || {}, snaps = A().poSnapshots.filter(p => p.Phase_ID === phaseId && (p.Supplier_ID || "—") === supId);
  const need = snaps.reduce((s, p) => s + n(p.Net_Order_To_Supplier_Qty), 0), got = snaps.reduce((s, p) => s + n(p.Received_Qty_To_Date), 0);
  let status = t.status || (snaps.length ? "draft" : "");
  const auto = need && got >= need ? "received" : got > 0 ? "partial" : "";
  if (auto && PO_ST.findIndex(x => x[0] === auto) > PO_ST.findIndex(x => x[0] === status)) status = auto;
  return Object.assign({}, t, { status, need, got, frozen: (snaps[0] || {}).Frozen_At || "" });
}
function poTrackCard(phaseId, supId, supName) {
  const t = poTrackOf(phaseId, supId), idx = PO_ST.findIndex(x => x[0] === t.status), late = t.expectedAt && t.status !== "received" && t.expectedAt < new Date().toISOString().slice(0, 10);
  const step = (x, i) => `<div class="flex flex-col items-center gap-1 min-w-[64px]"><span class="w-8 h-8 rounded-full flex items-center justify-center ${i < idx ? "bg-emerald-500 text-white" : i === idx ? "bg-brand-700 text-white ring-4 ring-brand-100" : "bg-slate-100 text-slate-400"}">${ic(x[2], "!w-4 !h-4")}</span><span class="text-[10.5px] text-center leading-tight ${i === idx ? "font-bold text-brand-800" : "text-slate-500"}">${x[1]}</span></div>`;
  const fact = (l, v) => v ? `<div class="rounded-xl bg-slate-50 px-2.5 py-1.5"><div class="text-[10.5px] text-slate-500">${l}</div><div class="text-[12.5px] font-semibold text-slate-800">${v}</div></div>` : "";
  return `<section class="card p-4 mb-4"><div class="flex items-center justify-between gap-2 mb-3"><div><b class="text-[15px] text-slate-900">${ic("truck", "inline -mt-0.5 text-brand-600")} متابعة الطلب — ${esc(supName)}</b>
      <div class="text-[12px] text-slate-500">${t.need ? `مطلوب <b class="num">${fmt(t.need)}</b> نسخة · استُلم <b class="num">${fmt(t.got)}</b>` : "لسه ما اتجمّدش الحصر"}${t.frozen ? ` · تجميد ${esc(String(t.frozen).slice(0, 10))}` : ""}</div></div>
      ${can("SAVE_PO_TRACKING") && t.need ? `<button class="btn btn-primary btn-sm" data-act="poTrackEdit" data-id="${esc(phaseId + "|" + supId)}">${ic("pencil")} تحديث</button>` : ""}</div>
    <div class="flex gap-1 overflow-x-auto pb-1">${PO_ST.map(step).join("")}</div>
    ${late ? `<div class="mt-2 rounded-xl bg-rose-50 text-rose-700 text-[12.5px] px-3 py-2">${ic("triangle-alert", "inline -mt-0.5")} تأخر عن الموعد المتوقع (${esc(t.expectedAt)})</div>` : ""}
    <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3">${fact("أُرسل في", t.sentAt ? `<span class="num">${esc(t.sentAt)}</span>${t.sentVia ? " · " + esc(t.sentVia) : ""}` : "")}${fact("الموعد المتوقع", t.expectedAt ? `<span class="num">${esc(t.expectedAt)}</span>` : "")}${fact("طريقة الاستلام", esc(t.method || ""))}${fact("الناقل / السائق", esc(t.carrier || ""))}${fact("تكلفة النقل", t.cost ? `<span class="num">${fmt(t.cost)}</span> ج.م` : "")}${fact("تاريخ الاستلام", t.receivedAt ? `<span class="num">${esc(t.receivedAt)}</span>` : "")}${fact("استلمه", esc(t.receivedBy || ""))}</div>
    ${t.notes ? `<p class="text-[12.5px] text-slate-600 mt-2">${ic("info", "inline -mt-0.5")} ${esc(t.notes)}</p>` : ""}
    ${(t.log || []).length ? `<details class="mt-2 text-[12px] text-slate-500"><summary class="cursor-pointer font-semibold">سجل المتابعة (${t.log.length})</summary><ul class="mt-1.5 space-y-1">${t.log.map(l => `<li>• <span class="num">${esc(String(l.at).slice(0, 16))}</span> — ${esc((PO_ST.find(x => x[0] === l.status) || [])[1] || l.status)}${l.by ? " · " + esc(l.by) : ""}${l.note ? " · " + esc(l.note) : ""}</li>`).join("")}</ul></details>` : ""}</section>`;
}
on("poTrackEdit", async key => {
  const [phaseId, supId] = key.split("|"), t = poTrackOf(phaseId, supId), today = new Date().toISOString().slice(0, 10);
  const v = await UI.form({ title: "تحديث متابعة طلب التوريد", intro: "سجّل كل خطوة: الإرسال، تأكيد المكتبة، الشحن، والاستلام — تظهر في سجل المتابعة.",
    fields: [{ name: "status", label: "المرحلة الحالية", type: "select", value: t.status === "draft" ? "sent" : t.status, options: PO_ST.map(x => [x[0], x[1]]) },
      { name: "sentAt", label: "تاريخ الإرسال للمكتبة", type: "date", value: t.sentAt || today }, { name: "sentVia", label: "أُرسل عن طريق", type: "select", value: t.sentVia || "واتساب", options: PO_VIA.map(x => [x, x]) },
      { name: "expectedAt", label: "الموعد المتوقع للاستلام", type: "date", value: t.expectedAt || "" }, { name: "method", label: "طريقة الاستلام", type: "select", value: t.method || PO_METHODS[0], options: PO_METHODS.map(x => [x, x]) },
      { name: "carrier", label: "الناقل / السائق / رقم الشحنة", value: t.carrier || "" }, { name: "cost", label: "تكلفة النقل (ج.م)", type: "number", value: t.cost || "" },
      { name: "receivedAt", label: "تاريخ الاستلام", type: "date", value: t.receivedAt || "" }, { name: "receivedBy", label: "استلمه", value: t.receivedBy || "" },
      { name: "notes", label: "ملاحظات", type: "textarea", rows: 2, value: t.notes || "" }], ok: "حفظ" });
  if (!v) return;
  await act("SAVE_PO_TRACKING", Object.assign({ phaseId, supplierId: supId }, v));
});
const poTrackCards = phaseId => { const { s } = maps(), sups = [...new Set(A().poSnapshots.filter(p => p.Phase_ID === phaseId).map(p => p.Supplier_ID || "—"))];
  return sups.map(id => poTrackCard(phaseId, id, (s[id] || {}).Supplier_Name || id)).join(""); };
_wrapA("/a/po", view => { const h = poTrackCards(APP.phaseId); if (!h) return; const head = view.firstElementChild; head ? head.insertAdjacentHTML("afterend", h) : view.insertAdjacentHTML("afterbegin", h); });
_wrapA("/a/receive", view => { const h = poTrackCards(APP.phaseId); if (!h) return; const head = view.firstElementChild; head ? head.insertAdjacentHTML("afterend", h) : view.insertAdjacentHTML("afterbegin", h); });

// ================================================================ المراحل والمكتبة — إعادة تصميم (17 نوفمبر 2026)
// المراحل: بطاقة «المرحلة الحالية» كبيرة بخط سير (الحجز ← التوريد ← الاستلام ← التسليم ← مكتملة) + عدّاد أيام ومؤشرات، والباقي قائمة مختصرة.
const PH_FLOW = [["Open", "calendar-check", "الحجز"], ["Ordered", "send", "التوريد"], ["Receiving", "package-check", "الاستلام"], ["Delivering", "hand-coins", "التسليم"], ["Completed", "badge-check", "مكتملة"]];
const phFlowIx = st => ({ Draft: -1, Scheduled: -1, Open: 0, Closed: 0, Ordered: 1, Receiving: 2, Delivering: 3, Completed: 4 })[st] ?? -1;
const phDaysTo = dt => { if (!dt) return null; const d = new Date(String(dt).replace(" ", "T")); return isNaN(d) ? null : Math.ceil((d - Date.now()) / 864e5); };
function phStats(p) {
  const d = A(), its = d.resItems.filter(i => i.Phase_ID === p.Phase_ID && !String(i.Allocation_Status).startsWith("Cancelled") && i.Allocation_Status !== "Carried_Forward");
  const invs = (d.empInvoices || []).filter(i => i.Phase_ID === p.Phase_ID);
  return { emps: new Set(its.map(i => i.Emp_ID)).size, copies: sum(its, "Requested_Qty"), deliv: sum(its, "Delivered_Qty"),
    net: invs.reduce((a, i) => a + n(i.Net_Final_Invoice_Amount), 0), paid: invs.reduce((a, i) => a + n(i.Total_Paid_Amount), 0), any: its.length > 0 };
}
function phFlow(st) {
  const k = phFlowIx(st);
  return `<ol class="flex items-start mt-4">${PH_FLOW.map((x, i) => { const done = i < k, cur = i === k;
    return `<li class="flex-1 flex flex-col items-center text-center relative">${i < PH_FLOW.length - 1 ? `<span class="absolute top-[15px] h-0.5 rounded-full ${done ? "bg-emerald-400" : "bg-white/25"}" style="inset-inline-start:calc(50% + 17px);inset-inline-end:calc(-50% + 17px)"></span>` : ""}
      <span class="relative z-[1] w-8 h-8 rounded-xl flex items-center justify-center ${done ? "bg-emerald-400 text-white" : cur ? "bg-gold-400 text-brand-950 ring-4 ring-white/20" : "bg-white/10 text-white/50"}">${ic(done ? "check" : x[1], "!w-4 !h-4")}</span>
      <span class="mt-1 text-[10.5px] font-bold ${cur ? "text-gold-300" : done ? "text-emerald-200" : "text-white/50"}">${x[2]}</span></li>`; }).join("")}</ol>`;
}
function phHero(p) {
  const st = p.Effective_Status || p.Phase_Status, s = phStats(p), toEnd = phDaysTo(p.End_DateTime), toStart = phDaysTo(p.Start_DateTime);
  const start = new Date(String(p.Start_DateTime || "").replace(" ", "T")), end = new Date(String(p.End_DateTime || "").replace(" ", "T"));
  const pct = !isNaN(start) && !isNaN(end) && end > start ? Math.max(0, Math.min(100, Math.round((Date.now() - start) / (end - start) * 100))) : 0;
  const clock = st === "Scheduled" && toStart !== null ? `يبدأ الحجز بعد <b class="num">${toStart}</b> يوم` : st === "Open" && toEnd !== null ? (toEnd <= 0 ? "<b>النهارده آخر يوم حجز</b>" : `باقي <b class="num">${toEnd}</b> يوم على قفل الحجز`) : esc(ar(st));
  return `<section class="rounded-3xl p-4 sm:p-5 text-white shadow-soft mb-4 relative overflow-hidden" style="background:linear-gradient(135deg,#552c83,#2e1650)">
    <span class="absolute -left-10 -top-10 w-40 h-40 rounded-full bg-white/5"></span>
    <div class="relative flex items-start justify-between gap-2"><div class="min-w-0"><div class="text-[11.5px] text-brand-200 flex items-center gap-1.5"><span class="num">${esc(p.Phase_ID)}</span> · المرحلة المعروضة</div><h2 class="font-display font-bold text-[20px] leading-tight truncate">${esc(p.Phase_Name)}</h2></div>${pill(st)}</div>
    <div class="relative text-[12.5px] text-brand-100 mt-2">${ic("clock", "inline -mt-0.5")} ${clock}</div>
    ${st === "Open" || st === "Scheduled" ? `<div class="relative mt-2 h-1.5 rounded-full bg-white/15 overflow-hidden"><span class="block h-full bg-gold-400 rounded-full" style="width:${pct}%"></span></div>` : ""}
    <div class="relative">${phFlow(st)}</div>
    <div class="relative grid grid-cols-4 gap-1.5 mt-4">${[["موظف", fmt(s.emps)], ["نسخة", fmt(s.copies)], ["استلم", fmt(s.deliv)], ["محصّل", fmt(s.paid)]].map(x => `<div class="rounded-xl bg-white/10 px-2 py-2 text-center"><div class="font-bold num text-[15px]">${x[1]}</div><div class="text-[10.5px] text-brand-200">${x[0]}</div></div>`).join("")}</div>
    <div class="relative grid grid-cols-3 gap-1.5 mt-3 text-[11.5px]">${[["يبدأ الحجز", day(p.Start_DateTime) || "—"], ["يقفل الحجز", day(p.End_DateTime) || "—"], ["يبدأ التسليم", day(p.Delivery_Start_Date) || "—"]].map(x => `<div class="rounded-xl bg-black/15 px-2.5 py-1.5"><div class="text-brand-200 text-[10.5px]">${x[0]}</div><div class="font-semibold num truncate">${esc(x[1])}</div></div>`).join("")}</div>
    <div class="relative text-[11.5px] text-brand-200 mt-2">${ic("graduation-cap", "inline -mt-0.5")} ${p.Allowed_Grades === "ALL" || !p.Allowed_Grades ? "متاحة لكل الصفوف" : "متاحة لـ " + String(p.Allowed_Grades).split(/[,،]/).length + " صف"}</div>
    <div class="relative flex flex-wrap gap-2 mt-4">${lockedBtn("SAVE_PHASE", `<button class="btn btn-sm !bg-white !text-brand-800" data-act="phaseForm" data-id="${esc(p.Phase_ID)}">${ic("pencil")} تعديل المواعيد</button>`)}<a href="#/a/dash" class="btn btn-sm !bg-white/15 !text-white">${ic("layout-dashboard")} لوحة القيادة</a>${s.any ? "" : lockedBtn("DELETE_PHASE", `<button class="btn btn-sm !bg-rose-500/20 !text-rose-100" data-act="phaseDel" data-id="${esc(p.Phase_ID)}">${ic("trash-2")} حذف</button>`)}</div>
  </section>`;
}
Router.add("/a/phases", view => {
  const d = A(), cur = d.phases.find(p => p.Phase_ID === APP.phaseId) || d.phases[d.phases.length - 1], others = d.phases.filter(p => p !== cur).slice().reverse();
  const add = lockedBtn("SAVE_PHASE", `<button class="btn btn-primary btn-sm" data-act="phaseForm">${ic("plus")} مرحلة جديدة</button>`);
  if (!d.phases.length) { view.innerHTML = UI.pageHead("المراحل", "كل مرحلة = فترة حجز + توريد + تسليم") + `<section class="card p-6 text-center">
      <div class="mx-auto w-16 h-16 rounded-3xl bg-brand-50 text-brand-700 flex items-center justify-center">${ic("calendar-range", "!w-8 !h-8")}</div>
      <h2 class="font-display font-bold text-[19px] text-slate-900 mt-4">ابدأ أول مرحلة حجز</h2>
      <p class="text-[13px] text-slate-500 mt-1.5 max-w-sm mx-auto leading-relaxed">حدّد اسم المرحلة ومواعيد الحجز والتسليم، وأول ما ييجي ميعاد البداية الموظفين يقدروا يحجزوا على طول.</p>
      <ol class="mt-5 grid gap-2 text-right max-w-sm mx-auto text-[12.5px]">${PH_FLOW.map((x, i) => `<li class="flex items-center gap-2.5 rounded-xl bg-slate-50 px-3 py-2"><span class="w-7 h-7 rounded-lg bg-white text-brand-700 flex items-center justify-center">${ic(x[1], "!w-4 !h-4")}</span><b class="text-slate-800">${i + 1}. ${x[2]}</b></li>`).join("")}</ol>
      <div class="mt-5">${lockedBtn("SAVE_PHASE", `<button class="btn btn-primary btn-lg" data-act="phaseForm">${ic("plus")} إنشاء أول مرحلة</button>`)}</div></section>`; return; }
  view.innerHTML = UI.pageHead("المراحل", `${d.phases.length} ${d.phases.length > 2 ? "مراحل" : d.phases.length === 2 ? "مرحلتين" : "مرحلة"} · الحجز ← التوريد ← الاستلام ← التسليم`, add) + phHero(cur)
    + (others.length ? `<h3 class="font-bold text-slate-800 text-[14px] mb-2">مراحل تانية</h3><div class="grid gap-2.5 md:grid-cols-2">${others.map(p => { const st = p.Effective_Status || p.Phase_Status, s = phStats(p), k = phFlowIx(st);
      return `<article class="card p-3.5"><div class="flex items-center gap-3"><span class="w-10 h-10 rounded-xl bg-brand-50 text-brand-700 flex items-center justify-center shrink-0">${ic((PH_FLOW[Math.max(0, k)] || PH_FLOW[0])[1])}</span>
        <div class="min-w-0 flex-1"><b class="block text-[14px] text-slate-900 truncate">${esc(p.Phase_Name)}</b><span class="block text-[11.5px] text-slate-500 num">${esc(p.Phase_ID)} · ${esc(day(p.Start_DateTime))} ← ${esc(day(p.End_DateTime))}</span></div>${pill(st)}</div>
        <div class="flex gap-1 mt-3">${PH_FLOW.map((x, i) => `<span class="h-1.5 flex-1 rounded-full ${i < k ? "bg-emerald-400" : i === k ? "bg-brand-600" : "bg-slate-200"}"></span>`).join("")}</div>
        <div class="flex items-center justify-between mt-3 text-[12px] text-slate-500"><span>${fmt(s.emps)} موظف · ${fmt(s.copies)} نسخة · ${fmt(s.paid)} ج.م محصّل</span>
          <span class="flex items-center gap-1.5"><button class="btn btn-soft btn-xs" data-act="setPhase" data-id="${esc(p.Phase_ID)}">فتح</button>${lockedBtn("SAVE_PHASE", `<button class="act-ic act-ic-edit" data-act="phaseForm" data-id="${esc(p.Phase_ID)}" aria-label="تعديل المرحلة">${ic("pencil")}</button>`)}${s.any ? "" : lockedBtn("DELETE_PHASE", `<button class="act-ic act-ic-del" data-act="phaseDel" data-id="${esc(p.Phase_ID)}" aria-label="حذف المرحلة">${ic("trash-2")}</button>`)}</span></div></article>`; }).join("")}</div>` : "")
    + (() => { if (!can("ARCHIVE_PHASE")) return ""; const donePh = (d.phases || []).filter(p => p.Phase_Status === "Completed" || p.Phase_Status === "Archived"); return donePh.length ? `<section class="card card-pad mt-4"><h3 class="card-title mb-2">${ic("archive", "text-brand-600")} أرشفة المراحل المنتهية</h3><p class="text-xs text-slate-500 mb-3">انقل المراحل المنتهية للأرشيف للحفاظ على سرعة وتنظيم لوحة العمل، مع إمكانية استعادتها في أي وقت.</p><div class="flex flex-wrap gap-2">${donePh.map(p => `<button type="button" class="btn btn-outline btn-xs" data-act="archivePhase" data-id="${esc(p.Phase_ID)}">${ic("archive")} ${esc(p.Phase_Name)} (${p.Phase_Status === "Archived" ? "استعادة من الأرشيف" : "نقل للأرشيف"})</button>`).join("")}</div></section>` : ""; })();
});

// المكتبة: بطاقة هوية + كشف حساب مبسّط (فواتير/خصومات/مرتجعات/مدفوع/مستحق) + تواصل سريع + الشروط
Router.add("/a/suppliers", view => {
  const d = A(), bal = supplierBalances(), mainId = (d.suppliers[0] || {}).Supplier_ID;
  const add = lockedBtn("SAVE_SUPPLIER", `<button class="btn btn-primary btn-sm" data-act="supplierForm">${ic("plus")} مكتبة جديدة</button>`);
  if (!d.suppliers.length) { view.innerHTML = UI.pageHead("المكتبة", "المكتبة المتعاقدة اللي بنورّد منها") + `<div class="card">${UI.empty("store", "لا توجد مكتبات", "أضف المكتبة المتعاقدة أولاً لربط الكتب بها.", add)}</div>`; return; }
  view.innerHTML = UI.pageHead(d.suppliers.length > 1 ? "المكتبات المتعاقدة" : "المكتبة المتعاقدة", "كل الكتب تتبع المكتبة الرئيسية · خصم الكمية على إجمالي فاتورة التوريد", add)
    + `<div class="grid gap-4 md:grid-cols-2">${d.suppliers.map(s => { const x = bal[s.Supplier_ID] || { inv: 0, claim: 0, ret: 0, paid: 0, voids: 0, due: 0 }, due = x.due, isMain = s.Supplier_ID === mainId, hasMoves = !!bal[s.Supplier_ID];
      const books = d.books.filter(b => b.Supplier_ID === s.Supplier_ID), priced = books.filter(b => n(b.Emp_Selling_Price) > 0).length, pubs = new Set(books.map(b => b.Publisher)).size;
      const netInv = x.inv - (x.voids || 0) - x.claim - x.ret, paidPct = netInv > 0 ? Math.min(100, Math.round(x.paid / netInv * 100)) : 0, tel = String(s.Phone || "").replace(/\D/g, "");
      const row = (l, v, cls) => `<div class="flex items-center justify-between py-1.5 text-[13px]"><span class="text-slate-500">${l}</span><b class="num ${cls || "text-slate-800"}">${v}</b></div>`;
      return `<article class="card overflow-hidden ${isMain ? "ring-2 ring-brand-300" : ""}">
        <div class="p-4 text-white" style="background:linear-gradient(135deg,#552c83,#2e1650)"><div class="flex items-center gap-3"><span class="w-12 h-12 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">${ic("store", "!w-6 !h-6")}</span>
          <div class="min-w-0 flex-1"><h3 class="font-display font-bold text-[17px] truncate">${esc(s.Supplier_Name)}</h3><div class="text-[11.5px] text-brand-200 num">${esc(s.Supplier_ID)}${s.Contact_Person && s.Contact_Person !== "-" ? " · " + esc(s.Contact_Person) : ""}</div></div>${isMain ? `<span class="pill !bg-gold-400 !text-brand-950">${ic("badge-check")} الرئيسية</span>` : ""}</div>
          <div class="grid grid-cols-3 gap-1.5 mt-3">${[["كتاب", fmt(books.length)], ["متسعّر", fmt(priced)], ["ناشر", fmt(pubs)]].map(y => `<div class="rounded-xl bg-white/10 py-1.5 text-center"><div class="font-bold num">${y[1]}</div><div class="text-[10.5px] text-brand-200">${y[0]}</div></div>`).join("")}</div></div>
        <div class="p-4"><div class="text-[12px] font-bold text-slate-700 mb-1">${ic("receipt", "inline -mt-0.5 text-brand-600")} الحساب</div>
          ${row("فواتير التوريد", fmt(x.inv))}${x.claim ? row("مطالبات تلف", "− " + fmt(x.claim), "text-amber-700") : ""}${x.voids ? row("فواتير ملغاة", "− " + fmt(x.voids), "text-amber-700") : ""}${x.ret ? row("مرتجع نهائي", "− " + fmt(x.ret), "text-amber-700") : ""}${row("المدفوع", fmt(x.paid), "text-emerald-700")}
          <div class="flex items-center justify-between pt-2 mt-1 border-t border-slate-100"><span class="font-bold text-slate-900">${Math.abs(due) < 0.005 ? "الحساب متصفّي" : due > 0 ? "مستحق للمكتبة (علينا)" : "مستحق على المكتبة (لنا)"}</span><b class="num text-[17px] ${due > 0.004 ? "text-rose-600" : due < -0.004 ? "text-emerald-600" : "text-slate-500"}">${fmt(Math.abs(due))} ج.م</b></div>
          ${x.inv ? `<div class="mt-2 h-1.5 rounded-full bg-slate-100 overflow-hidden"><span class="block h-full bg-emerald-500" style="width:${paidPct}%"></span></div><div class="text-[11px] text-slate-500 mt-1">اتسدد <span class="num">${paidPct}%</span></div>` : `<div class="text-[11.5px] text-slate-400 mt-1">لسه مفيش فواتير توريد</div>`}
          <div class="flex flex-wrap gap-1.5 mt-3 text-[11.5px]"><span class="pill pill-brand">خصم الكمية ${fmt(s.Volume_Discount_Pct !== undefined && s.Volume_Discount_Pct !== "" ? s.Volume_Discount_Pct : 3)}%</span><span class="pill">مرتجع خلال ${fmt(s.Return_Policy_Days || 30)} يوم</span>${s.Payment_Terms && s.Payment_Terms !== "-" ? `<span class="pill">${esc(s.Payment_Terms)}</span>` : ""}</div>
          ${s.Contract_Notes ? `<p class="text-[12px] text-slate-500 mt-2 leading-relaxed">${ic("info", "inline -mt-0.5")} ${esc(s.Contract_Notes)}</p>` : ""}
          <div class="grid grid-cols-2 gap-2 mt-4">${tel ? `<a class="btn btn-outline btn-sm justify-center" href="tel:${tel}">${ic("phone")} اتصال</a><a class="btn btn-success btn-sm justify-center" target="_blank" rel="noopener" href="https://wa.me/2${tel.replace(/^2/, "")}">${ic("message-circle")} واتساب</a>` : ""}
            <a class="btn btn-soft btn-sm justify-center" href="#/a/supplier">${ic("wallet")} كشف الحساب</a><a class="btn btn-soft btn-sm justify-center" href="#/a/po">${ic("truck")} طلبات التوريد</a></div>
          <div class="flex items-center justify-end gap-1.5 mt-3">${can("CREATE_SUPPLIER_LINK") && APP.phaseId ? `<button type="button" class="btn btn-outline btn-xs" data-act="supPortalLink" data-id="${esc(s.Supplier_ID)}">${ic("link")} رابط بوابة المكتبة</button>` : ""}${lockedBtn("SAVE_SUPPLIER", `<button class="act-ic act-ic-edit" data-act="supplierForm" data-id="${esc(s.Supplier_ID)}" aria-label="تعديل بيانات المكتبة">${ic("pencil")}</button>`)}${hasMoves ? "" : lockedBtn("DELETE_SUPPLIER", `<button class="act-ic act-ic-del" data-act="supplierDel" data-id="${esc(s.Supplier_ID)}" aria-label="حذف المكتبة">${ic("trash-2")}</button>`)}</div></div></article>`; }).join("")}</div>`;
});

// لوحة القيادة على الموبايل: شريط تنقّل سريع بين أقسامها (الصفحة طويلة جداً على الموبايل)
_wrapA("/a/dash", view => {
  if (innerWidth >= 1024) return;
  const secs = [...view.querySelectorAll("section")].filter(s => !s.parentElement.closest("section, details")).map(s => { const h = s.querySelector("h2,h3,.card-title"); return h && h.textContent.trim() ? [s, h.textContent.trim().replace(/\s+/g, " ").slice(0, 28)] : null; }).filter(Boolean);
  if (secs.length < 5) return;
  secs.forEach(([s], i) => { s.id = s.id || "dsec" + i; s.style.scrollMarginTop = "8.5rem"; });
  const nav = document.createElement("nav");
  nav.className = "sticky top-14 z-20 -mx-4 px-4 py-2 mb-3 bg-slate-50/95 backdrop-blur";
  nav.innerHTML = `<div class="flex gap-1.5 overflow-x-auto" style="scrollbar-width:none">${secs.map(([s, t]) => `<button type="button" class="shrink-0 rounded-full bg-white ring-1 ring-slate-200 px-3 h-8 text-[12px] font-semibold text-slate-700 active:scale-95" data-jump="${s.id}">${esc(t)}</button>`).join("")}</div>`;
  nav.addEventListener("click", e => { const b = e.target.closest("[data-jump]"); if (!b) return; const t = document.getElementById(b.dataset.jump); if (t) t.scrollIntoView({ behavior: "smooth", block: "start" }); });
  const first = view.firstElementChild; first ? first.insertAdjacentElement("afterend", nav) : view.prepend(nav);
});

// ============================================================ كشف حساب المرحلة (مثل كشف البنك) + الموقف المالي
/** حركات الخزينة الفعلية + الموقف المالي، حسب المرحلة/كل المراحل وفترة اختيارية */
const LQ = { ph: "", from: "", to: "" };
function ledgerData() {
  const d = A(), R = v => Math.round(v * 100) / 100, ph = LQ.ph, inPh = id => !ph || String(id || "") === ph;
  const invPh = {}; d.empInvoices.forEach(i => invPh[i.Emp_Inv_ID] = i.Phase_ID);
  const { e } = maps(), mv = [];
  d.empPayments.filter(p => !isTrue(p.Is_Voided) && p.Payment_Method !== "CREDIT" && inPh(invPh[p.Emp_Inv_ID])).forEach(p => {
    const a = n(p.Amount); mv.push({ at: String(p.Payment_Date), kind: a < 0 ? "refund" : "collect", type: a < 0 ? "رد رصيد لموظف" : "تحصيل من موظف", ref: p.Receipt_No,
      notes: `${empName(e, p.Emp_ID)} · ${ar(p.Payment_Method)}${p.Transaction_Ref && p.Payment_Method !== "CASH" ? " · " + p.Transaction_Ref : ""}`, cr: a > 0 ? a : 0, dr: a < 0 ? -a : 0 }); });
  d.supLedger.filter(l => l.Trans_Type === "PAYMENT_DEBIT" && inPh(l.Phase_ID)).forEach(l => mv.push({ at: String(l.Trans_Date), kind: "sup", type: "دفعة للمكتبة", ref: l.Document_Ref || l.Sup_Trans_ID, notes: `${l.Payment_Channel || ""} · ${l.Notes || ""}`, cr: 0, dr: n(l.Debit_Amount) }));
  d.expenses.filter(x => inPh(x.Phase_ID)).forEach(x => mv.push({ at: String(x.Expense_Date), kind: "exp", type: "مصروف: " + x.Expense_Category, ref: x.Expense_ID, notes: `${x.Beneficiary_Name || ""}${x.Receipt_Doc_No && x.Receipt_Doc_No !== "-" ? " · إيصال " + x.Receipt_Doc_No : ""}${x.Notes ? " · " + x.Notes : ""}`, cr: 0, dr: n(x.Amount) }));
  mv.sort((a, b) => a.at.localeCompare(b.at));
  const dayOf = m => m.at.slice(0, 10);
  let open = 0; const rows = [];
  mv.forEach(m => { if (LQ.from && dayOf(m) < LQ.from) { open = R(open + m.cr - m.dr); return; } if (LQ.to && dayOf(m) > LQ.to) return; rows.push(m); });
  let run = open; rows.forEach(m => { run = R(run + m.cr - m.dr); m.bal = run; m.date = dayOf(m); });
  const sumK = k => R(rows.filter(m => m.kind === k).reduce((a, m) => a + m.cr + m.dr, 0));
  // الموقف المالي (حسب المرحلة؛ الفترة تخص حركة الخزينة فقط)
  const sl = d.supLedger.filter(l => inPh(l.Phase_ID)), sT = t => R(sl.filter(l => l.Trans_Type === t).reduce((a, l) => a + n(l.Credit_Amount) - n(l.Debit_Amount), 0));
  const sih = d.supInvHeaders.filter(h => h.Status !== "Voided" && inPh(h.Phase_ID));
  const invs = d.empInvoices.filter(i => inPh(i.Phase_ID)), sum2 = (a, k) => R(a.reduce((s, x) => s + n(x[k]), 0));
  const supBal = R(sl.reduce((a, l) => a + n(l.Credit_Amount) - n(l.Debit_Amount), 0));
  const P = {
    supInvCount: sih.length, supGross: sum2(sih, "Gross_Total_Cover"), supAfter: sum2(sih, "Total_After_Item_Discount"), supVol: sum2(sih, "Volume_Discount_Amount"),
    supNet: R(sT("INVOICE_CREDIT") + sT("INVOICE_VOID")), supClaims: (R(-(sT("DAMAGE_CLAIM") + sT("DAMAGE_CLAIM_VOID"))) || 0), supReturns: (R(-sT("RETURN_DEBIT_NOTE")) || 0), supPaid: (R(-sT("PAYMENT_DEBIT")) || 0), supBal,
    empCount: invs.length, empCover: sum2(invs, "Total_Cover_Amount"), empNet: sum2(invs, "Net_Final_Invoice_Amount"), empPaid: sum2(invs, "Total_Paid_Amount"), empRem: sum2(invs, "Remaining_Balance"), empCredit: sum2(invs, "Credit_Balance"),
    collected: sumK("collect"), refunds: sumK("refund"), supPaidCash: sumK("sup"), expenses: sumK("exp"),
    expByCat: Object.entries(rows.filter(m => m.kind === "exp").reduce((a, m) => (a[m.type.replace("مصروف: ", "")] = R((a[m.type.replace("مصروف: ", "")] || 0) + m.dr), a), {})),
    byMethod: Object.entries(rows.filter(m => m.kind === "collect").reduce((a, m) => { const k = m.notes.split(" · ")[1] || "—"; a[k] = R((a[k] || 0) + m.cr); return a; }, {}))
  };
  P.cash = run; P.net = R(P.cash + P.empRem - P.empCredit - P.supBal);
  const phName = ph ? ((d.phases.find(p => p.Phase_ID === ph) || {}).Phase_Name || ph) : "كل المراحل";
  return { scope: phName + (LQ.from || LQ.to ? ` · من ${LQ.from || "البداية"} إلى ${LQ.to || "اليوم"}` : ""), open, rows, close: run, P,
    dr: R(rows.reduce((a, m) => a + m.dr, 0)), cr: R(rows.reduce((a, m) => a + m.cr, 0)), filtered: !!(LQ.from || LQ.to) };
}
Router.add("/a/ledger", view => {
  const d = A(), x = ledgerData(), P = x.P;
  const bal = v => `<b class="num ${v < 0 ? "text-rose-600" : "text-slate-900"}">${fmt(v)}</b>`;
  const kv = (t, v, cls) => `<div class="flex justify-between py-1.5 text-[13px] border-b border-slate-100 last:border-0"><span class="text-slate-600">${t}</span><b class="num ${cls || ""}">${fmt(v)}</b></div>`;
  view.innerHTML = UI.pageHead("كشف حساب المرحلة", "حركة الخزينة الفعلية بالترتيب الزمني + الموقف المالي — مؤيَّد بالإيصالات والفواتير والأذون",
    (x.rows.length || x.open) ? `<button class="btn btn-primary btn-sm" data-act="ledgerPdf">${ic("printer")} كشف PDF</button>` : "")
  + `<section class="card card-pad mb-4"><div class="grid grid-cols-2 sm:grid-cols-4 gap-2 items-end">
      <div class="col-span-2 sm:col-span-2"><div class="label">المرحلة</div><select class="input" data-change="lqPh"><option value="">كل المراحل</option>${d.phases.map(p => `<option value="${esc(p.Phase_ID)}" ${LQ.ph === p.Phase_ID ? "selected" : ""}>${esc(p.Phase_Name || p.Phase_ID)}</option>`).join("")}</select></div>
      <div><div class="label">من تاريخ</div><input type="date" class="input" value="${esc(LQ.from)}" data-change="lqFrom"></div>
      <div><div class="label">إلى تاريخ</div><input type="date" class="input" value="${esc(LQ.to)}" data-change="lqTo"></div></div>
      ${LQ.from || LQ.to || LQ.ph ? `<button class="text-[12px] text-brand-700 font-semibold mt-2" data-act="lqReset">${ic("x", "inline !w-3.5 !h-3.5")} إلغاء الفلاتر</button>` : ""}</section>
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
      ${UI.kpi("رصيد أول المدة", money(x.open), { icon: "wallet", tone: "gray" })}${UI.kpi("الوارد (دائن)", money(x.cr), { icon: "arrow-down", tone: "green", foot: `${x.rows.filter(m => m.cr).length} حركة` })}
      ${UI.kpi("المنصرف (مدين)", money(x.dr), { icon: "arrow-up", tone: "red", foot: `${x.rows.filter(m => m.dr).length} حركة` })}${UI.kpi("رصيد الخزينة", money(x.close), { icon: "landmark", tone: x.close < 0 ? "red" : "brand" })}</div>
    <div class="grid gap-4 lg:grid-cols-3 mb-4">
      ${UI.section(`${ic("truck", "text-brand-600")} المكتبة والطلبيات`, `${P.supInvCount} فاتورة توريد`, kv("قيمة الطلبيات بسعر الغلاف", P.supGross) + kv("بعد خصم الأصناف", P.supAfter) + kv("(−) خصم الكمية", P.supVol) + kv("صافي الطلبيات الموردة (بعد الإلغاءات)", P.supNet, "text-brand-800") + kv("(−) مطالبات تالف", P.supClaims) + kv("(−) مرتجع نهائي", P.supReturns) + kv("(−) مدفوع للمكتبة", P.supPaid) + `<div class="mt-2 text-left">${supDue(P.supBal)}</div>`)}
      ${UI.section(`${ic("receipt", "text-brand-600")} فواتير الموظفين`, `${P.empCount} فاتورة`, kv("بسعر الغلاف", P.empCover) + kv("صافي الفواتير النهائية", P.empNet, "text-brand-800") + kv("المحصّل فعلاً", P.empPaid, "text-emerald-600") + kv("المتبقي على الموظفين", P.empRem, P.empRem ? "text-rose-600" : "") + kv("أرصدة مستحقة الرد للموظفين", P.empCredit) + kv("وفّرها الموظفون", P.empCover - P.empNet, "text-emerald-600"))}
      ${UI.section(`${ic("scale", "text-brand-600")} الموقف المالي`, x.filtered ? "الخزينة حسب الفترة" : "", kv("رصيد الخزينة", P.cash) + kv("(+) المتبقي على الموظفين", P.empRem) + kv("(−) أرصدة مستحقة الرد", P.empCredit) + kv(P.supBal >= 0 ? "(−) المستحق للمكتبة" : "(+) المستحق على المكتبة", Math.abs(P.supBal)) + `<div class="flex justify-between pt-2 mt-1 text-[14px]"><b>صافي المركز المالي</b>${bal(P.net)}</div><p class="text-[11px] text-slate-400 mt-1">لا يشمل قيمة المخزون المتبقي.</p>` + (P.expByCat.length ? `<div class="label mt-3">المصروفات</div>` + P.expByCat.map(([k, v]) => kv(esc(k), v)).join("") : ""))}
    </div>`
  + UI.section(`${ic("file-text", "text-brand-600")} حركة الخزينة`, esc(x.scope), UI.table([
    { t: "التاريخ", cls: "num", v: m => esc(m.date) }, { t: "البند", v: m => `<b>${esc(m.type)}</b>` }, { t: "البيان", v: m => `<span class="text-[12px] text-slate-500">${esc(m.notes)}</span>` }, { t: "المرجع", cls: "num", v: m => esc(m.ref) },
    { t: "مدين (منصرف)", cls: "num", v: m => m.dr ? `<span class="text-rose-600">${fmt(m.dr)}</span>` : "" }, { t: "دائن (وارد)", cls: "num", v: m => m.cr ? `<span class="text-emerald-600">${fmt(m.cr)}</span>` : "" }, { t: "الرصيد", cls: "num", v: m => bal(m.bal) }
  ], x.rows.slice().reverse(), { maxH: 620, emptyIcon: "file-text", empty: "لا حركات في النطاق المختار" }));
});
on("lqPh", v => { LQ.ph = v; Shell.rerender(); });
on("lqFrom", v => { LQ.from = v; Shell.rerender(); });
on("lqTo", v => { LQ.to = v; Shell.rerender(); });
on("lqReset", () => { LQ.ph = LQ.from = LQ.to = ""; Shell.rerender(); });
on("ledgerPdf", () => { const x = ledgerData(); Doc.show("كشف حساب " + x.scope, Doc.cashStatement(x), { size: "A4", file: "كشف-حساب-" + x.scope.replace(/\s+/g, "-") }); });

// ============================================================ أثر تغيير السعر على كتب اتسلّمت بالفعل
const RP_KEY = "wb_reprice_last";
function repriceDialog(rp) {
  const L = (rp && rp.delivered) || []; if (!L.length) return;
  try { localStorage.setItem(RP_KEY, JSON.stringify({ at: new Date().toISOString(), delivered: L })); } catch (_) {}
  const { e } = maps(), byEmp = {};
  L.forEach(x => (byEmp[x.empId] = byEmp[x.empId] || []).push(x));
  const tot = L.reduce((a, x) => a + x.diff, 0);
  const wa = id => { const ls = byEmp[id], x = ls[0], d = ls.reduce((a, l) => a + l.diff, 0);
    const txt = `أهلاً ${String(x.name || "").split(" ")[0]}، حصل تصحيح في سعر ${ls.map(l => "«" + l.book + "»").join(" و")} اللي استلمته من مبادرة الكتب. ${d > 0 ? `اتضاف على فاتورتك ${fmt(d)} ج.م` : `اتخصم من فاتورتك ${fmt(-d)} ج.م`}${x.credit ? ` وبقى ليك رصيد ${fmt(x.credit)} ج.م` : x.remaining ? ` والمتبقي عليك دلوقتي ${fmt(x.remaining)} ج.م` : ""}. نعتذر عن الخطأ 🙏`;
    return x.mobile ? Brand.waLink(x.mobile, txt) : ""; };
  UI.open(`<p class="text-[13px] text-slate-600 mb-3">السعر الجديد اتطبّق تلقائياً على فواتيرهم. دول اللي <b>استلموا الكتاب بالفعل</b> واتغيّر عليهم المبلغ:</p>
    <div class="grid grid-cols-3 gap-2 mb-3">${UI.stat("أعضاء", fmt(Object.keys(byEmp).length))}${UI.stat("نسخ", fmt(L.reduce((a, x) => a + x.qty, 0)))}${UI.stat(tot >= 0 ? "زيادة عليهم" : "رد لهم", `<span class="${tot >= 0 ? "text-rose-600" : "text-emerald-600"}">${fmt(Math.abs(tot))}</span>`)}</div>
    <ul class="space-y-2 max-h-[55vh] overflow-auto">${Object.keys(byEmp).map(id => { const ls = byEmp[id], x = ls[0], d = ls.reduce((a, l) => a + l.diff, 0), w = wa(id);
      return `<li class="rounded-2xl ring-1 ring-slate-200 p-3"><div class="flex items-center gap-2"><b class="flex-1 min-w-0 truncate text-[14px]">${esc(x.name || empName(e, id))} <span class="text-[11px] text-slate-400 num">${esc(id)}</span></b>
        <b class="num text-[13px] ${d > 0 ? "text-rose-600" : "text-emerald-600"}">${d > 0 ? "+" : "−"}${fmt(Math.abs(d))}</b>
        ${w ? `<a class="act-ic act-ic-edit" href="${esc(w)}" target="_blank" rel="noopener" title="ابعتله واتساب" aria-label="واتساب">${ic("message-circle")}</a>` : ""}<button class="act-ic act-ic-edit" data-act="empProfile" data-id="${esc(id)}" title="ملف الموظف" aria-label="ملف الموظف">${ic("user")}</button></div>
        ${ls.map(l => `<div class="text-[12px] text-slate-600 mt-1">${esc(l.book)}${l.ben ? " · لـ " + esc(l.ben) : ""} · <span class="num">${l.qty}</span> نسخة: <span class="num line-through text-slate-400">${fmt(l.oldPrice)}</span> ← <b class="num">${fmt(l.newPrice)}</b></div>`).join("")}
        <div class="text-[11.5px] mt-1 ${x.credit ? "text-emerald-700" : x.remaining ? "text-rose-600" : "text-slate-500"}">${x.credit ? `له رصيد مستحق الرد ${fmt(x.credit)} ج.م` : x.remaining ? `المتبقي عليه الآن ${fmt(x.remaining)} ج.م` : "حسابه متصفّي"}</div></li>`; }).join("")}</ul>
    <button class="btn btn-outline w-full mt-3" data-act="repriceCsv">${ic("file-spreadsheet")} تنزيل القائمة Excel</button>`, { title: "⚠️ تغيير سعر أثّر على كتب اتسلّمت" });
}
on("repriceCsv", () => { let L = []; try { L = JSON.parse(localStorage.getItem(RP_KEY) || "{}").delivered || []; } catch (_) {}
  exportCSV("أثر-تغيير-السعر", ["الرقم", "الاسم", "الموبايل", "الكتاب", "لمين", "نسخ", "السعر القديم", "السعر الجديد", "الفرق", "المتبقي عليه", "رصيد له"], L.map(x => [x.empId, x.name, x.mobile, x.book, x.ben, x.qty, x.oldPrice, x.newPrice, x.diff, x.remaining, x.credit])); });
{ const _callRP = call; call = async function () { const r = await _callRP.apply(this, arguments); if (r && r.repriced && r.repriced.delivered && r.repriced.delivered.length && APP.user && APP.user.userType !== "EMPLOYEE") setTimeout(() => repriceDialog(r.repriced), 500); return r; }; }
