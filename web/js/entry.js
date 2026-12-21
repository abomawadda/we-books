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
Shell.renderLogin = function () {
  const t = Shell.loginTab || "pick";
  if (t === "adm") return _renderLogin.call(Shell);
  Shell.loginTab = "emp"; _renderLogin.call(Shell); Shell.loginTab = t;
  const f = $("#fEmp"); if (!f) return;
  const card = $("#lgCard");

  // الشاشة الأولى: دخول الموظفين مباشرة + الفئات الأخرى ظاهرة أسفل البطاقة
  if (t === "pick" || t === "emp") {
    card.insertAdjacentHTML("afterend", `
      <section id="lgPick" class="ng-cats" aria-label="فئات أخرى">
        <div class="ng-cats-t">فئات أخرى · دخول أو تسجيل جديد</div>
        <div class="ng-cats-g">${["retiree", "outsource", "guest"].map(k => { const u = ENTRY_UI[k];
          return `<button type="button" class="ng-cat ${u.tone}" data-act="entryPick" data-id="${k}"><i>${ic(u.icon)}</i><span>${u.t}</span><small>${u.s}</small></button>`; }).join("")}</div>
      </section>`);
  } else {
    const c = ENTRY[t] || ENTRY.emp, u = ENTRY_UI[t] || {};
    const mode = c.reg && Shell.regMode === "register" ? "register" : "login";
    $("#lgTabT").textContent = u.t || c.title; $("#lgTabI").innerHTML = ic(u.icon || "id-card");
    $$("#lgHelpRow").forEach(x => x.classList.add("hidden"));
    const lbl = f.querySelector('label[for="lgEmp"]'); if (lbl) lbl.textContent = c.id;
    const headerHtml = `
      <div class="ng-catbar"><i>${ic(u.icon || "users")}</i><div><b>${esc(c.title)}</b><small>${esc(c.sub)}</small></div>
        <button type="button" data-act="entryPick" data-id="pick">${ic("arrow-right")} الموظفين</button></div>
      ${c.reg ? `<div class="modes">
        <button type="button" data-act="entryMode" data-id="login" class="${mode === "login" ? "on" : ""}" aria-pressed="${mode === "login"}">دخول</button>
        <button type="button" data-act="entryReg" data-id="${t}" class="${mode === "register" ? "on" : ""}" aria-pressed="${mode === "register"}">تسجيل جديد</button></div>` : ""}`;

    if (mode === "register") {
      f.classList.add("hidden");
      const orgField = t === "outsource"
        ? `<div class="f"><label class="fl" for="regOrg">الشركة</label><select id="regOrg" class="input" required><option value="">— اختر الشركة —</option>${OUTSOURCE_COMPANIES.map(x => `<option value="${esc(x)}">${esc(x)}</option>`).join("")}</select></div>`
        : `<div class="f"><label class="fl" for="regOrg">${esc(c.org)}</label><div class="lg-fi"><i class="lg-fi-ic">${ic("building-2")}</i><input id="regOrg" class="input" placeholder="${esc(c.orgPh || "")}" ${c.orgReq ? "required" : ""}></div></div>`;
      f.insertAdjacentHTML("beforebegin", headerHtml + `
        <div class="reg-note">التسجيل <b>مرة واحدة بس</b> — هيظهر لك <b>رقم عضوية</b> تدخل بيه بعد كده مع آخر 4 أرقام من القومي والموبايل.</div>
        <form id="fReg" autocomplete="on" novalidate>
          <div class="f"><label class="fl" for="regName">الاسم ثلاثي على الأقل</label><div class="lg-fi"><i class="lg-fi-ic">${ic("user")}</i><input id="regName" class="input" placeholder="مثال: أحمد محمد علي" autocomplete="name" required></div></div>
          <div class="grid2">
            <div class="f"><label class="fl" for="regNat">الرقم القومي <span id="regNatCnt" class="num" style="font-weight:500;color:var(--s)">0 / 14</span></label><input id="regNat" class="input" type="tel" inputmode="numeric" maxlength="14" dir="ltr" placeholder="29901011234567" required></div>
            <div class="f"><label class="fl" for="regMob">رقم الموبايل</label><input id="regMob" class="input" type="tel" inputmode="tel" maxlength="11" dir="ltr" placeholder="01xxxxxxxxx" required></div>
          </div>
          ${orgField}
          <p class="hint">يُحفظ آخر 4 أرقام من القومي فقط للتحقق عند الدخول</p>
          <div id="regChecks"></div>
          <button id="regGo" class="primary" type="submit">إنشاء الحساب والدخول ${ic("arrow-right", "rotate-180")}</button>
        </form>`);
      const regForm = $("#fReg");
      if (regForm) { regForm.onsubmit = e => { e.preventDefault(); submitInlineRegister(t); }; regForm.addEventListener("input", () => regCheck(t)); regForm.addEventListener("change", () => regCheck(t)); regCheck(t); }
      return;
    }
    f.insertAdjacentHTML("beforebegin", headerHtml);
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
  const go = $("#regGo"); if (go) go.disabled = !rows.every(r => r[1]);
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

if (typeof document !== "undefined") {
  document.addEventListener("input", e => {
    const t = e.target; if (!t) return;
    if (t.id === "lgNat") {
      t.value = t.value.replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/\D/g, "").slice(0, 4);
      if (t.value.length === 4) { const mob = document.getElementById("lgMob"); if (mob) mob.focus(); }
    } else if (t.id === "lgMob" || t.id === "regMob") {
      t.value = t.value.replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/\D/g, "").slice(0, 11);
    } else if (t.id === "lgEmp") {
      t.value = t.value.replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
    } else if (t.id === "regNat") {
      t.value = t.value.replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/\D/g, "").slice(0, 14);
      const cnt = document.getElementById("regNatCnt");
      if (cnt) {
        cnt.textContent = t.value.length + " / 14";
        cnt.className = "text-[11px] num " + (t.value.length === 14 ? "text-emerald-600 font-bold" : "text-slate-500");
      }
    }
  });
}
