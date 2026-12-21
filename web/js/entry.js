/* ============================================================================
 * بوابة الدخول والتسجيل الجديد: تصميم منظم وغير متكدس لاختيار الفئة والدخول أو التسجيل
 * ========================================================================== */
"use strict";

/** شركات التعهيد (نفس القائمة في logic.js ← OUTSOURCE_COMPANIES) */
const OUTSOURCE_COMPANIES = ["Tedata", "IBS", "Proserve", "عقود يومية"];

const ENTRY = {
  emp:       { emoji: "👔", title: "المصرية للاتصالات", sub: "نقابة عامة - نقابة مستقلة", id: "الرقم الوظيفي" },
  retiree:   { emoji: "🧓", title: "معاش / استقالة",     sub: "المحالون للمعاش والاستقالة", id: "رقم العضوية أو الوظيفي", reg: true, org: "آخر جهة عمل / سنترال", orgReq: true, orgPh: "مثال: سنترال المنصورة" },
  outsource: { emoji: "🏢", title: "شركات التعهيد",     sub: "العاملون بالتعهيد",         id: "رقم العضوية",            reg: true, org: "الشركة",               orgReq: true },
  guest:     { emoji: "🤝", title: "زائر",              sub: "غير الأعضاء",              id: "رقم العضوية",            reg: true, org: "جهة العمل (اختياري)",  orgReq: false, orgPh: "اختياري" }
};

const _renderLogin = Shell.renderLogin;
/** أيقونة ولون كل فئة في شاشة الدخول */
const ENTRY_UI = { retiree: { icon: "briefcase", tone: "amber", t: "المعاشات", s: "المحالون للمعاش والاستقالة" },
                   outsource: { icon: "building-2", tone: "blue", t: "التعهيد", s: "العاملون بشركات التعهيد" },
                   guest: { icon: "user-plus", tone: "teal", t: "الزوار", s: "لغير أعضاء النقابة" } };
/** تبويبات الفئات في رأس بطاقة الدخول (صف واحد، بلا أزرار متراكبة) */
const ENTRY_TABS = [["pick", "id-card", "الموظفين"], ["retiree", "briefcase", "المعاشات"], ["outsource", "building-2", "التعهيد"], ["guest", "user-plus", "الزوار"]];
Shell.renderLogin = function () {
  const t = Shell.loginTab || "pick";
  if (t === "adm") return _renderLogin.call(Shell);
  Shell.loginTab = "emp"; _renderLogin.call(Shell); Shell.loginTab = t;
  const f = $("#fEmp"); if (!f) return;
  const cur = t === "emp" ? "pick" : t;
  $("#lgHead").innerHTML = `<nav id="lgPick" class="ng-tabs" role="tablist" aria-label="الفئة">${ENTRY_TABS.map(([k, icon, label]) =>
    `<button type="button" role="tab" data-act="entryPick" data-id="${k}" aria-selected="${k === cur}" class="${k === cur ? "on" : ""}">${ic(icon)}<span>${label}</span></button>`).join("")}</nav>`;

  if (t !== "pick" && t !== "emp") {
    const c = ENTRY[t] || ENTRY.emp, u = ENTRY_UI[t] || {};
    const mode = c.reg && Shell.regMode === "register" ? "register" : "login";
    $("#lgHelpRow").classList.add("hidden");
    const sub = $("#lgSub"); sub.textContent = mode === "register" ? "تسجيل جديد · " + (u.s || c.sub) : (u.s || c.sub); sub.classList.remove("hidden");
    const lbl = f.querySelector('label[for="lgEmp"]'); if (lbl) lbl.textContent = c.id;
    const swap = c.reg ? (mode === "register"
      ? `<button type="button" class="ng-swap" data-act="entryMode" data-id="login">عندك رقم عضوية؟ <strong>ادخل من هنا</strong></button>`
      : `<button type="button" class="ng-swap" data-act="entryReg" data-id="${t}">أول مرة؟ <strong>سجّل حساب جديد</strong></button>`) : "";

    if (mode === "register") {
      f.classList.add("hidden");
      const orgField = t === "outsource"
        ? `<div class="f"><label class="fl" for="regOrg">الشركة</label><select id="regOrg" class="input" required><option value="">— اختر الشركة —</option>${OUTSOURCE_COMPANIES.map(x => `<option value="${esc(x)}">${esc(x)}</option>`).join("")}</select></div>`
        : `<div class="f"><label class="fl" for="regOrg">${esc(c.org)}</label><div class="lg-fi"><i class="lg-fi-ic">${ic("building-2")}</i><input id="regOrg" class="input" placeholder="${esc(c.orgPh || "")}" ${c.orgReq ? "required" : ""}></div></div>`;
      f.insertAdjacentHTML("afterend", `
        <form id="fReg" autocomplete="on" novalidate>
          <p class="reg-note">${ic("info")} مرة واحدة فقط، وبعدها تدخل برقم العضوية مع آخر ٤ أرقام من القومي والموبايل.</p>
          <div class="f"><label class="fl" for="regName">الاسم ثلاثي على الأقل</label><div class="lg-fi"><i class="lg-fi-ic">${ic("user")}</i><input id="regName" class="input" enterkeyhint="next" placeholder="مثال: أحمد محمد علي" autocomplete="name" required></div></div>
          <div class="grid2">
            <div class="f"><label class="fl" for="regNat">الرقم القومي <span id="regNatCnt" class="num">0 / 14</span></label><input id="regNat" class="input" type="tel" enterkeyhint="next" inputmode="numeric" maxlength="14" dir="ltr" placeholder="14 رقم" required></div>
            <div class="f"><label class="fl" for="regMob">رقم الموبايل</label><input id="regMob" class="input" type="tel" enterkeyhint="next" inputmode="tel" maxlength="11" dir="ltr" placeholder="01xxxxxxxxx" required></div>
          </div>
          ${orgField}
          <button id="regGo" class="primary" type="submit">إنشاء الحساب والدخول ${ic("arrow-right", "rotate-180")}</button>
        </form>${swap}`);
      const regForm = $("#fReg");
      if (regForm) { regForm.onsubmit = e => { e.preventDefault(); submitInlineRegister(t); }; regForm.addEventListener("input", () => regCheck(t)); regForm.addEventListener("change", () => regCheck(t)); regCheck(t); }
      return;
    }
    if (swap) f.insertAdjacentHTML("afterend", swap);
  }

  { const e1 = $("#lgEmp"), e2 = $("#lgNat"), e3 = $("#lgMob");
    const k = t === "pick" ? "emp" : t;
    if (e1) e1.placeholder = k === "emp" ? "مثال: 512345" : k === "retiree" ? "الرقم الوظيفي أو رقم العضوية" : "رقم العضوية (7 أرقام)";
    if (e2) e2.placeholder = "••••";
    if (e3) e3.placeholder = "01xxxxxxxxx"; }
  setTimeout(() => {
    try {
      const rem = JSON.parse(localStorage.getItem("wb_remember") || "null");
      const k = t === "pick" ? "emp" : t;
      if (rem && rem.empId && (rem.category || "emp") === k) {
        const empInp = $("#lgEmp"), mobInp = $("#lgMob"), remBox = $("#lgRemember");
        if (empInp && !empInp.value) empInp.value = rem.empId;
        if (mobInp && !mobInp.value) mobInp.value = rem.mobile || "";
        if (remBox) remBox.checked = true;
      }
    } catch (_) {}
  }, 20);
};

/** تحقق لحظي من بيانات التسجيل: علامة ✓ لكل خانة صحيحة، والزر يتفعّل لما الكل يكمل */
function regCheck(k) {
  const d = v => String(v || "").replace(/[٠-٩]/g, x => String("٠١٢٣٤٥٦٧٨٩".indexOf(x))).replace(/\D/g, ""), val = id => ($("#" + id) || {}).value || "";
  const c = ENTRY[k] || {}, nat = d(val("regNat")), mob = d(val("regMob"));
  const rows = [["الاسم ثلاثي", val("regName").trim().split(/\s+/).filter(Boolean).length >= 3], ["الرقم القومي", nat.length === 14 && /^[23]/.test(nat)], ["الموبايل", /^01[0125]\d{8}$/.test(mob)]]
    .concat(c.orgReq ? [[k === "outsource" ? "الشركة" : "جهة العمل", !!val("regOrg").trim()]] : []);
  const box = $("#regChecks"); if (box) box.innerHTML = rows.map(r => `<span class="flex items-center gap-1 rounded-lg px-2 py-1 ${r[1] ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200" : "bg-slate-100 text-slate-500"}">${ic(r[1] ? "circle-check" : "circle-alert", "!w-3.5 !h-3.5")} ${r[0]}</span>`).join("");
  const go = $("#regGo"); if (go) go.classList.toggle("ready", rows.every(r => r[1]));
}
async function submitInlineRegister(k) {
  const normDigits = v => String(v || "").replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/\D/g, "");
  const name = ($("#regName") ? $("#regName").value : "").trim().replace(/\s+/g, " ");
  const nationalId = normDigits($("#regNat") ? $("#regNat").value : "");
  const mobile = normDigits($("#regMob") ? $("#regMob").value : "");
  const org = ($("#regOrg") ? $("#regOrg").value : "").trim();
  const c = ENTRY[k] || {};

  if (name.split(" ").length < 3) return toast("اكتب الاسم ثلاثياً على الأقل", "warning");
  if (nationalId.length !== 14 || !/^[23]/.test(nationalId)) return toast("أدخل الرقم القومي صحيحاً (14 رقم يبدأ بـ 2 أو 3)", "warning");
  if (!/^01[0125]\d{8}$/.test(mobile)) return toast("أدخل رقم موبايل مصري صحيح (11 رقم يبدأ بـ 01)", "warning");
  if (c.orgReq && !org) return toast(k === "outsource" ? "اختر الشركة من القائمة" : "اكتب " + (c.org || "جهة العمل"), "warning");

  const r = await call("REGISTER_MEMBER", { category: k, name, nationalId, mobile, org }, { block: true });
  if (!r.success) {
    if (r.exists && r.portalCategory) {
      Shell.loginTab = r.portalCategory; Shell.regMode = "login"; Shell.renderLogin();
      setTimeout(() => {
        const e1 = $("#lgEmp"), e2 = $("#lgNat"), e3 = $("#lgMob");
        if (e1 && r.empId) e1.value = r.empId;
        if (e2) e2.value = nationalId.slice(-4);
        if (e3) e3.value = mobile;
      }, 30);
      return toast(r.message + " (تم تحويلك تلقائياً للدخول — اضغط دخول الآن)", "warning", 7000);
    }
    return toast(r.message, r.exists ? "warning" : "danger");
  }

  Shell.regMode = "login";
  await Shell.enter(r);
  setTimeout(() => {
    const m = UI.open(`<div class="text-center">
      <div class="w-14 h-14 mx-auto rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center text-2xl">${ic("circle-check")}</div>
      <div class="font-bold text-lg text-slate-900 mt-3">تم إنشاء حسابك بنجاح</div>
      <p class="text-[13.5px] text-slate-600 mt-1.5">احتفظ برقم عضويتك للدخول به لاحقاً:</p>
      <div class="mt-3 rounded-2xl bg-brand-50 ring-1 ring-brand-200 py-4 px-3 flex flex-col items-center gap-2">
        <b class="text-[30px] tracking-[.22em] num text-brand-800">${esc(r.newMemberId)}</b>
        <button type="button" id="copyMemIdBtn" class="btn btn-soft btn-xs">${ic("clipboard-check")} نسخ رقم العضوية</button>
      </div>
      <button class="btn btn-primary w-full mt-4" data-close>متابعة للحجز</button>
    </div>`, { title: "أهلاً بك" });
    const cp = $("#copyMemIdBtn", m && m.root);
    if (cp) cp.onclick = () => {
      try { navigator.clipboard.writeText(String(r.newMemberId || "")); toast("تم نسخ رقم العضوية", "success"); } catch (_) {}
    };
  }, 450);
}

on("entryPick", k => { Shell.loginTab = k; Shell.regMode = "login"; Shell.renderLogin(); });
on("entryMode", m => { Shell.regMode = m; Shell.renderLogin(); });
on("entryReg", () => { Shell.regMode = "register"; Shell.renderLogin(); });

/** ترتيب الخانات للانتقال التلقائي (الدخول ثم التسجيل) */
const LG_ORDER = { lgEmp: "lgNat", lgNat: "lgMob", regName: "regNat", regNat: "regMob", regMob: "regOrg" };
/** الانتقال للخانة التالية بسلاسة: تركيز + تحديد + تمرير لو مخفية، وإلا زر الإرسال */
function lgNext(fromId) {
  let id = LG_ORDER[fromId], el = id && document.getElementById(id);
  while (el && el.offsetParent === null) { id = LG_ORDER[id]; el = id && document.getElementById(id); }
  if (el && el.id === "regOrg" && el.value) el = null;
  if (!el) {
    const from = document.getElementById(fromId), form = from && from.form;
    el = form && form.querySelector("button[type=submit],button.primary");
  }
  if (!el) return;
  el.focus({ preventScroll: true });
  try { if (el.select && el.value) el.select(); } catch (_) {}
  try { el.scrollIntoView({ block: "nearest", behavior: "smooth" }); } catch (_) {}
  const f = el.closest && el.closest(".f"); if (f) { f.classList.remove("nx"); void f.offsetWidth; f.classList.add("nx"); }
}
if (typeof document !== "undefined") {
  const digits = v => v.replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/\D/g, "");
  document.addEventListener("input", e => {
    const t = e.target; if (!t || !t.id) return;
    if (t.closest && t.closest(".f.bad") && typeof lgClear === "function") lgClear(t.id);
    const typed = !e.inputType || /^insert/.test(e.inputType);
    if (t.id === "lgNat") {
      t.value = digits(t.value).slice(0, 4);
      if (typed && t.value.length === 4) lgNext("lgNat");
    } else if (t.id === "lgMob" || t.id === "regMob") {
      t.value = digits(t.value).slice(0, 11);
      if (typed && /^01[0125]\d{8}$/.test(t.value)) lgNext(t.id);
    } else if (t.id === "lgEmp") {
      t.value = digits(t.value).slice(0, 7);
      const cat = Shell.loginTab === "outsource" || Shell.loginTab === "guest";
      // الأرقام الوظيفية 6 أرقام تبدأ بـ1، وأرقام العضوية الذاتية 7 أرقام؛ غير ذلك بزر «التالي»
      if (typed && ((t.value.length === 6 && t.value[0] === "1" && !cat) || t.value.length === 7)) lgNext("lgEmp");
    } else if (t.id === "regNat") {
      t.value = digits(t.value).slice(0, 14);
      const cnt = document.getElementById("regNatCnt");
      if (cnt) {
        cnt.textContent = t.value.length + " / 14";
        cnt.className = "text-[11px] num " + (t.value.length === 14 ? "text-emerald-600 font-bold" : "text-slate-500");
      }
      if (typed && t.value.length === 14) lgNext("regNat");
    }
  });
  document.addEventListener("change", e => { const t = e.target; if (t && t.id && t.closest && t.closest(".f.bad") && typeof lgClear === "function") lgClear(t.id); });
  // Enter / «التالي» في الكيبورد: ينقل للخانة التالية بدل الإرسال قبل اكتمال البيانات
  document.addEventListener("keydown", e => {
    const t = e.target; if (!t || e.key !== "Enter" || e.isComposing) return;
    if (t.id === "lgEmp" || t.id === "lgNat" || t.id === "regName" || t.id === "regNat") { e.preventDefault(); lgNext(t.id); }
    else if (t.id === "regMob" && document.getElementById("regOrg") && !document.getElementById("regOrg").value) { e.preventDefault(); lgNext("regMob"); }
  });
}
