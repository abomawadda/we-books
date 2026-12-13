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
Shell.renderLogin = function () {
  const t = Shell.loginTab || "pick";
  if (t === "adm") return _renderLogin.call(Shell);
  Shell.loginTab = "emp"; _renderLogin.call(Shell); Shell.loginTab = t;
  const f = $("#fEmp"); if (!f) return;

  if (t === "pick") {
    f.classList.add("hidden");
    $$("#lgHelpRow,[data-act='helpForm'],[data-act='faq']").forEach(x => x.classList.add("hidden"));

    const emp = ENTRY.emp;
    const others = [
      { k: "retiree",   bg: "#fef3c7" },
      { k: "outsource", bg: "#e0f2fe" },
      { k: "guest",     bg: "#fef9c3" }
    ];

    f.insertAdjacentHTML("beforebegin", `
      <div id="lgPick" class="flex-1 flex flex-col justify-center" style="gap:clamp(12px,2.4vh,24px)">
        <div class="rounded-2xl px-3.5 text-center flex items-center justify-center gap-2" style="padding-top:clamp(.6rem,1.4vh,.9rem);padding-bottom:clamp(.6rem,1.4vh,.9rem);background:linear-gradient(90deg,#fffdf5 0%,#f7faff 55%,#eef4ff 100%);border:1px solid rgba(255,255,255,.95);box-shadow:0 6px 18px -10px rgba(22,40,88,.16),0 0 0 1px rgba(212,166,74,.24)">
          <span class="leading-none shrink-0" style="color:#d4a03a">${ic("sparkles", "!w-4 !h-4")}</span>
          <span class="font-bold text-[13px] sm:text-sm" style="color:#1a2f66">خصومات حقيقية وتقسيط مريح على الكتب الخارجية</span>
        </div>

        <div class="flex flex-col" style="gap:clamp(8px,1.5vh,14px)">
          <div class="flex items-center gap-2 text-[12px] font-semibold text-slate-500">
            <span class="h-px flex-1 bg-slate-200"></span>
            <span class="inline-flex items-center gap-1.5">${ic("users", "!w-3.5 !h-3.5 text-slate-400")} اختر فئتك لتسجيل الدخول</span>
            <span class="h-px flex-1 bg-slate-200"></span>
          </div>

          <button type="button" data-act="entryPick" data-id="emp" class="w-full text-right rounded-2xl px-4 transition active:scale-[.99] flex items-center gap-3.5" style="padding-top:clamp(.95rem,2.2vh,1.35rem);padding-bottom:clamp(.95rem,2.2vh,1.35rem);background:linear-gradient(105deg,#162858 0%,#223873 58%,#193566 100%);border:1.5px solid #d4a64a;box-shadow:0 12px 24px -12px rgba(22,40,88,.45),inset 0 1px 0 rgba(255,255,255,.12)">
            <span class="w-12 h-12 shrink-0 rounded-2xl flex items-center justify-center text-[25px] leading-none" style="background:rgba(255,255,255,.12);border:1.5px solid rgba(212,166,74,.65)">${emp.emoji}</span>
            <div class="min-w-0 flex-1">
              <span class="block font-bold text-[16.5px] text-white leading-snug">${emp.title}</span>
              <span class="block text-[11.5px] mt-0.5" style="color:rgba(226,232,240,.82)">${emp.sub}</span>
              <span class="inline-flex items-center px-2.5 py-0.5 mt-1.5 rounded-full text-[11px] font-bold" style="background:linear-gradient(90deg,#e7be62,#c89432);color:#17223e">الفئة الأساسية</span>
            </div>
            <span class="text-white/80 shrink-0">${ic("chevron-left", "!w-5 !h-5")}</span>
          </button>
        </div>

        <div class="flex flex-col" style="gap:clamp(8px,1.5vh,14px)">
          <div class="flex items-center gap-2 text-[12px] font-semibold text-slate-500">
            <span class="h-px flex-1 bg-slate-200"></span>
            <span>فئات أخرى · دخول أو تسجيل جديد</span>
            <span class="h-px flex-1 bg-slate-200"></span>
          </div>
          <div class="grid grid-cols-3 gap-2.5">
            ${others.map(({ k, bg }) => {
              const c = ENTRY[k];
              return `<button type="button" data-act="entryPick" data-id="${k}" class="rounded-2xl px-2 bg-white transition active:scale-[.98] flex flex-col items-center justify-center text-center gap-2" style="padding-top:clamp(.8rem,2vh,1.25rem);padding-bottom:clamp(.8rem,2vh,1.25rem);border:1px solid #e5ebf5;box-shadow:0 5px 14px -6px rgba(15,23,42,.08)">
                <span class="w-11 h-11 shrink-0 rounded-xl flex items-center justify-center text-[22px] leading-none" style="background:${bg}">${c.emoji}</span>
                <span class="font-bold text-[12.5px] text-slate-900 leading-tight">${c.title}</span>
              </button>`;
            }).join("")}
          </div>
        </div>
      </div>`);
    return;
  }

  const c = ENTRY[t] || ENTRY.emp;
  const mode = c.reg && Shell.regMode === "register" ? "register" : "login";
  const lbl = f.querySelector('label[for="lgEmp"]'); if (lbl) lbl.textContent = c.id;

  const headerHtml = `
    <div class="flex flex-col" style="gap:clamp(6px,1.2vh,10px)">
      <div class="flex items-center justify-between gap-2 rounded-2xl bg-white px-3.5 py-2.5" style="border:1px solid #e2e8f0;box-shadow:0 4px 12px -8px rgba(22,40,88,.10)">
        <div class="flex items-center gap-2.5 min-w-0">
          <span class="w-9 h-9 shrink-0 rounded-xl flex items-center justify-center text-[19px] leading-none bg-slate-100">${c.emoji}</span>
          <div class="min-w-0">
            <div class="font-bold text-slate-900 text-[14.5px] leading-tight truncate">${c.title}</div>
            <div class="text-[11px] text-slate-500 truncate">${c.sub}</div>
          </div>
        </div>
        <button type="button" data-act="entryPick" data-id="pick" class="inline-flex items-center gap-1 rounded-xl bg-slate-100 hover:bg-slate-200 px-2.5 py-1.5 text-[11.5px] font-bold shrink-0 transition" style="color:#1d3268">${ic("arrow-right", "!w-3.5 !h-3.5")} تغيير الفئة</button>
      </div>
      ${c.reg ? `
        <div class="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-200/70 text-[12px] font-bold">
          <button type="button" data-act="entryMode" data-id="login" class="py-1.5 rounded-lg transition flex items-center justify-center gap-1.5 ${mode === "login" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"}">${ic("log-out", "!w-3.5 !h-3.5 rotate-180")} دخول</button>
          <button type="button" data-act="entryReg" data-id="${t}" class="py-1.5 rounded-lg transition flex items-center justify-center gap-1.5 ${mode === "register" ? "text-slate-950 shadow-sm" : "text-slate-600 hover:text-slate-900"}" ${mode === "register" ? 'style="background:linear-gradient(90deg,#e7be62,#d4a03a)"' : ""}>${ic("user-plus", "!w-3.5 !h-3.5")} تسجيل جديد</button>
        </div>` : ""}
    </div>`;

  if (mode === "register") {
    f.classList.add("hidden");
    $$("#lgHelpRow,[data-act='helpForm'],[data-act='faq']").forEach(x => x.classList.add("hidden"));
    const orgField = t === "outsource"
      ? `<div><label class="label !mb-1" for="regOrg">الشركة</label><div class="input-icon">${ic("building-2")}<select id="regOrg" class="input !h-10" required><option value="">— اختر الشركة —</option>${OUTSOURCE_COMPANIES.map(x => `<option value="${esc(x)}">${esc(x)}</option>`).join("")}</select></div></div>`
      : `<div><label class="label !mb-1" for="regOrg">${esc(c.org)}</label><div class="input-icon">${ic("building-2")}<input id="regOrg" class="input !h-10" placeholder="${esc(c.orgPh || "")}" ${c.orgReq ? "required" : ""}></div></div>`;

    f.insertAdjacentHTML("beforebegin", headerHtml + `
      <div class="rounded-2xl px-3.5 py-2 mb-2 text-[11.5px] text-slate-700 leading-relaxed flex gap-2" style="background:#fffbeb;border:1px solid #fde68a">${ic("sparkles", "shrink-0 mt-0.5 text-amber-600")}<span>التسجيل <b class="text-slate-900">مرة واحدة بس</b> — هيظهر لك <b class="text-slate-900">رقم عضوية</b> تدخل بيه بعد كده مع آخر 4 أرقام من القومي والموبايل.</span></div>
      <form id="fReg" class="bg-white rounded-2xl p-3.5 sm:p-4 space-y-2" style="border:1px solid #e2e8f0;box-shadow:0 10px 28px -12px rgba(22,40,88,.12)" autocomplete="on">
        <div>
          <label class="label !mb-1" for="regName">الاسم ثلاثي على الأقل</label>
          <div class="input-icon">${ic("user")}<input id="regName" class="input !h-10" placeholder="مثال: أحمد محمد علي" autocomplete="name" required></div>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div>
            <div class="flex items-center justify-between mb-1">
              <label class="label !mb-0" for="regNat">الرقم القومي (14 رقم)</label>
              <span id="regNatCnt" class="text-[11px] text-slate-500 num">0 / 14</span>
            </div>
            <div class="input-icon">${ic("lock")}<input id="regNat" class="input !h-10 tracking-[.04em]" type="tel" inputmode="numeric" maxlength="14" dir="ltr" style="text-align:right" placeholder="29901011234567" required></div>
          </div>
          <div>
            <label class="label !mb-1" for="regMob">رقم الموبايل</label>
            <div class="input-icon">${ic("smartphone")}<input id="regMob" class="input !h-10" type="tel" inputmode="tel" maxlength="11" dir="ltr" style="text-align:right" placeholder="01xxxxxxxxx" required></div>
          </div>
        </div>
        ${orgField}
        <p class="text-[11px] text-slate-500 text-center">يُحفظ آخر 4 أرقام من القومي فقط للتحقق عند الدخول</p>
        <div id="regChecks" class="grid grid-cols-2 gap-1.5 text-[11px]"></div>
        <button id="regGo" class="btn w-full !h-11 text-white font-bold shadow-lift disabled:opacity-50" style="background:linear-gradient(105deg,#162858 0%,#233b7a 65%,#1c3568 100%);border:1.5px solid #d4a64a">إنشاء الحساب والدخول ${ic("arrow-right", "rotate-180")}</button>
      </form>`);

    const regForm = $("#fReg");
    if (regForm) { regForm.onsubmit = e => { e.preventDefault(); submitInlineRegister(t); }; regForm.addEventListener("input", () => regCheck(t)); regForm.addEventListener("change", () => regCheck(t)); regCheck(t); }
    return;
  }

  f.insertAdjacentHTML("beforebegin", headerHtml);
  { const e1 = $("#lgEmp"), e2 = $("#lgNat"), e3 = $("#lgMob");
    if (e1) { e1.placeholder = t === "emp" ? "مثال: 512345" : t === "retiree" ? "الرقم الوظيفي أو رقم العضوية" : "رقم العضوية (7 أرقام)"; e1.setAttribute("inputmode", "numeric"); }
    if (e2) e2.placeholder = "••••";
    if (e3) e3.placeholder = t === "emp" ? "الموبايل المسجّل في النقابة (01xxxxxxxxx)" : "01xxxxxxxxx"; }
  setTimeout(() => {
    try {
      const rem = JSON.parse(localStorage.getItem("wb_remember") || "null");
      if (rem && rem.empId && (rem.category || "emp") === t) {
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
