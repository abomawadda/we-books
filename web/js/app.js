/* ============================================================================
 * الهيكل العام: شاشة الدخول، الإطار (قائمة جانبية / شريط سفلي)، الجلسة، الإقلاع
 * ========================================================================== */
"use strict";

// صلاحيات العمليات (نسخة للعرض فقط؛ الخادم هو الحَكَم)
const ACL = {
  SAVE_SETTING: [], RESET_OPERATIONAL_DATA: [], SAVE_SUPPLIER: ["Coordinator"], DELETE_SUPPLIER: ["Coordinator"], SAVE_BOOK: ["Coordinator"], DELETE_BOOK: ["Coordinator"], BULK_IMPORT_BOOKS: ["Coordinator"], BULK_PRICE_BOOKS: ["Coordinator"], BULK_IMPORT_EMPLOYEES: ["Coordinator"],
  SAVE_PHASE: ["Coordinator"], DELETE_PHASE: ["Coordinator"], SET_PHASE_STATUS: ["Coordinator"], GENERATE_PO_SNAPSHOT: ["Coordinator"], CANCEL_PO_BACKORDER: ["Coordinator"],
  SUBMIT_SUPPLIER_INVOICE: ["Coordinator", "Warehouse"], VOID_SUPPLIER_INVOICE: ["Finance"], SAVE_EMPLOYEE: ["Coordinator"], DELETE_EMPLOYEE: ["Coordinator"], REVIEW_EMP_CHANGE_REQUEST: ["Coordinator"], TOGGLE_EMP_EDIT_PERMIT: ["Coordinator"], SAVE_EMPLOYEE_FAMILY: ["Coordinator"], SAVE_PRICE_LIST: ["Coordinator", "Finance"], WAITLIST_DECISION: ["Coordinator"], RESOLVE_RETURN_REQUEST: ["Coordinator", "Warehouse"], RESOLVE_CANCEL_REQUEST: ["Coordinator"], RUN_ALLOCATION_ENGINE: ["Coordinator", "Warehouse"], RESET_TERM_PRICES: ["Coordinator", "Finance"], SET_PHASE_PRICE_VISIBILITY: ["Coordinator"], REVEAL_PHASE_PRICES: ["Coordinator", "Finance"], MANUAL_ALLOCATION_OVERRIDE: ["Coordinator"], CARRY_WAITLIST_TO_PHASE: ["Coordinator"],
  EXECUTE_BOOK_DELIVERY: ["Warehouse", "Coordinator"], TOGGLE_PARCEL_PACKED: ["Coordinator", "Warehouse"], CANCEL_UNDELIVERED_QTY: ["Warehouse", "Coordinator"], RECORD_BOOK_RETURN: ["Warehouse", "Coordinator"], RECORD_STOCK_ADJUSTMENT: ["Warehouse"],
  RECORD_EMPLOYEE_PAYMENT: ["Finance"], REVIEW_PAYMENT_CLAIM: ["Finance"], VOID_EMPLOYEE_PAYMENT: [], REFUND_EMPLOYEE_CREDIT: ["Finance"], TRANSFER_EMPLOYEE_CREDIT: ["Finance"], SAVE_PO_TRACKING: ["Coordinator", "Warehouse", "Finance"], CUSTOMIZE_EMP_INSTALLMENTS: ["Finance"], ADJUST_EMP_INVOICE: ["Finance"], DELETE_EMP_INVOICE: [], GET_AUDIT_LOG: ["Coordinator"], POST_ANNOUNCEMENT: ["Coordinator"],
  RECORD_SUPPLIER_PAYMENT: ["Finance"], RECORD_INITIATIVE_EXPENSE: ["Finance"], CLOSE_CASH_DAY: ["Finance"], SUBMIT_OR_UPDATE_RESERVATION: ["Coordinator"], ARCHIVE_PHASE: [], EXPORT_FULL_BACKUP: [], CREATE_SUPPLIER_LINK: ["Coordinator"]
};
// الصلاحيات الفعلية تأتي من الخادم (بعد تخصيص المدير)، والجدول أعلاه احتياطي
const can = action => !!APP.user && (APP.user.role === "Admin" || (((APP.adm && APP.adm.acl) || ACL)[action] || []).indexOf(APP.user.role) !== -1);

// تفويض الأحداث: <button data-act="name" data-id="..."> بدل onclick داخل النصوص
const ACTIONS = {};
const on = (name, fn) => { ACTIONS[name] = fn; };
document.addEventListener("click", e => {
  const el = e.target.closest("[data-act]");
  if (!el || el.disabled) return;
  const fn = ACTIONS[el.dataset.act];
  if (fn) { e.preventDefault(); fn(el.dataset.id, el, e); }
});
document.addEventListener("change", e => {
  const el = e.target.closest("[data-change]");
  if (el && ACTIONS[el.dataset.change]) ACTIONS[el.dataset.change](el.value, el, e);
});
document.addEventListener("input", e => {
  const el = e.target.closest("[data-input]");
  if (el && ACTIONS[el.dataset.input]) ACTIONS[el.dataset.input](el.value, el, e);
});

const EMP_NAV = [
  ["home", "house", "الرئيسية"], ["books", "shopping-cart", "احجز"], ["orders", "package-check", "حجوزاتي"], ["pay", "wallet", "مدفوعاتي"], ["me", "user", "حسابي"]
];
const ADMIN_NAV = [
  { g: "", items: [["dash", "layout-dashboard", "لوحة القيادة"], ["live", "activity", "غرفة المتابعة"]] },
  { g: "الإعداد", items: [["books", "library-big", "الكتب والأسعار"], ["phases", "calendar-range", "المراحل"], ["suppliers", "store", "المكتبات المتعاقدة"], ["employees", "users", "الموظفون"], ["settings", "sliders-horizontal", "الإعدادات"]] },
  { g: "دورة التوريد", items: [["res", "notebook-pen", "الحجوزات"], ["po", "clipboard-list", "الحصر وطلب التوريد"], ["receive", "truck", "فاتورة المكتبة والجرد"], ["alloc", "list-ordered", "التوزيع حسب وقت الحجز"]] },
  { g: "التسليم والتحصيل", items: [["dday", "scan-line", "يوم التسليم"], ["slots", "calendar-clock", "مواعيد الاستلام"], ["delivery", "package-check", "التسليم والمرتجعات"], ["collect", "hand-coins", "التحصيل والفواتير"], ["cash", "banknote", "الإيصالات والخزينة"]] },
  { g: "الحسابات والتقارير", items: [["ledger", "file-text", "كشف حساب المرحلة"], ["supplier", "landmark", "حساب المكتبة"], ["expenses", "coins", "المصروفات والمخزن"], ["reports", "chart-column", "التقارير والتصفية"], ["audit", "history", "سجل التعديلات"]] },
  { g: "أدوات وتحليلات متقدمة", fold: true, items: [["people", "user-search", "متابعة الأعضاء"], ["gap", "scale", "فجوة التوريد"], ["late", "triangle-alert", "المتأخرات"], ["returns", "undo-2", "المرتجعات"], ["impact", "trending-up", "أثر المبادرة"], ["negotiate", "scale", "التفاوض مع المكتبة"], ["wa", "message-circle", "رسائل واتساب"], ["ask", "search", "اسأل البيانات"], ["close", "lock", "إقرار نهاية الحملة"]] }
];
const ADMIN_BOTTOM = [["dash", "layout-dashboard", "الرئيسية"], ["dday", "scan-line", "يوم التسليم"], ["collect", "hand-coins", "التحصيل"], ["reports", "chart-column", "التقارير"]];
const navLabel = key => { for (const g of ADMIN_NAV) for (const i of g.items) if ("/a/" + i[0] === key) return i[2]; const e = EMP_NAV.find(x => "/e/" + x[0] === key); return e ? e[2] : ""; };
const navGroup = key => { for (const g of ADMIN_NAV) for (const i of g.items) if ("/a/" + i[0] === key) return g.g || ""; return ""; };

const Shell = {
  type: null,

  renderLogin() {
    if (/^#\/v\//.test(location.hash)) return;
    Shell.type = null;
    document.title = APP.title;
    const tab = Shell.loginTab || "emp";
    const b = Brand.get();
    const ver = (window.APP_CONFIG || {}).APP_VERSION || "";
    const bookGearSvg = `<svg width="42" height="42" viewBox="0 0 64 64" fill="none" aria-hidden="true" class="shrink-0" style="filter:drop-shadow(0 3px 6px rgba(22,40,88,.14))">
      <defs>
        <linearGradient id="wbGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f3cf72"/><stop offset="55%" stop-color="#d4a03a"/><stop offset="100%" stop-color="#a8741e"/></linearGradient>
        <linearGradient id="wbNavy" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#3b6cb7"/><stop offset="100%" stop-color="#162858"/></linearGradient>
        <linearGradient id="wbPage" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="100%" stop-color="#dce7f7"/></linearGradient>
      </defs>
      <path d="M32 14h6l2 5.2 4.6 1.9 5-2.3 4.2 4.2-2.3 5 1.9 4.6 5.2 2v6l-5.2 2-1.9 4.6 2.3 5-4.2 4.2-5-2.3-4.6 1.9-2 5.2h-6V14z" fill="url(#wbGold)"/>
      <circle cx="34" cy="37" r="9.5" fill="#f4f7fb"/>
      <path d="M9 19c8 0 16 2.5 23 7v27c-7-4.2-15-6.5-23-6.5V19z" fill="url(#wbNavy)"/>
      <path d="M12 16.5c7.5 0 14.5 2.4 20 6.8v26.2c-5.8-4-12.6-6.2-20-6.2V16.5z" fill="url(#wbPage)" stroke="#8fb0dc" stroke-width="1"/>
      <path d="M16 14c6.5.2 12 2.4 16 6.2v25.8c-4.4-3.6-9.8-5.6-16-5.8V14z" fill="#ffffff" stroke="#c7d8ef" stroke-width="1"/>
      <path d="M32 20.2c4-3.2 8.5-4.8 13-5.2v25.5c-4.5.4-9 2.2-13 5.5V20.2z" fill="url(#wbGold)" opacity=".92"/>
    </svg>`;
    $("#app").innerHTML = `
    <div class="min-h-[100dvh] flex flex-col overflow-x-hidden text-slate-900" style="background:radial-gradient(65% 42% at 15% 18%,rgba(212,166,74,.10),transparent 60%),radial-gradient(65% 48% at 85% 65%,rgba(37,99,235,.07),transparent 60%),#f4f7fb">
      <header id="lgMobHead" class="px-4 sm:px-6 text-white shrink-0" style="padding-top:max(.65rem,env(safe-area-inset-top));padding-bottom:clamp(.65rem,1.4vh,1rem);background:linear-gradient(100deg,#162858 0%,#1d346b 56%,#4d5265 80%,#b6842d 100%);border-radius:0 0 24px 24px;box-shadow:0 8px 22px -12px rgba(22,40,88,.36)">
        <div class="flex items-center justify-between gap-2 max-w-md mx-auto">
          <div class="rounded-full p-0.5 shrink-0" style="box-shadow:0 0 0 2px rgba(229,186,92,.65)">${Brand.logo("we", "w-10 h-10")}</div>
          <div class="min-w-0 text-center flex-1 px-1">
            <div class="font-display font-bold text-[15.5px] sm:text-[17px] leading-snug truncate text-white">${esc(b.org || "النقابة العامة بالدقهلية")}</div>
          </div>
          <div class="rounded-full p-0.5 shrink-0" style="box-shadow:0 0 0 2px rgba(229,186,92,.65)">${Brand.logo("union", "w-10 h-10")}</div>
        </div>
      </header>

      <main class="flex-1 flex flex-col justify-between px-4 sm:px-5 max-w-md w-full mx-auto min-w-0" style="padding-top:clamp(.75rem,2vh,1.4rem);padding-bottom:max(.75rem,env(safe-area-inset-bottom));gap:clamp(8px,1.8vh,18px)">
        <div id="lgBrand" class="flex items-center justify-center gap-2.5 shrink-0">
          <h1 class="font-display font-bold leading-tight whitespace-nowrap" style="font-size:clamp(19px,5.2vw,25px);background:linear-gradient(90deg,#c58e2b 0%,#8a7245 38%,#1a2f66 78%);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent">${esc(b.platform || "منصة حجز الكتب المخفضة")}</h1>
          ${bookGearSvg}
        </div>

        <div id="lgCenter" class="flex-1 flex flex-col justify-center" style="gap:clamp(10px,2vh,18px)">
          <form id="fEmp" class="${tab === "emp" ? "" : "hidden"} bg-white rounded-2xl flex flex-col" style="padding:clamp(1rem,2.4vh,1.5rem);gap:clamp(.65rem,1.8vh,1.1rem);border:1px solid #e2e8f0;box-shadow:0 12px 30px -14px rgba(22,40,88,.14)" autocomplete="on">
            <div><label class="label !mb-1 text-[13px]" for="lgEmp">الرقم الوظيفي</label><div class="input-icon">${ic("badge-check")}<input id="lgEmp" class="input" style="height:clamp(2.55rem,5.4vh,2.95rem)" inputmode="numeric" autocomplete="username" required></div></div>
            <div><label class="label !mb-1 text-[13px]" for="lgNat">آخر 4 أرقام من القومي (من اليمين)</label><div class="input-icon relative">${ic("lock")}<input id="lgNat" class="input tracking-[.4em] !pl-10" style="height:clamp(2.55rem,5.4vh,2.95rem)" type="password" maxlength="4" inputmode="numeric" placeholder="••••" required><button type="button" data-act="toggleNatEye" class="absolute left-2 top-1/2 -translate-y-1/2 icon-btn w-8 h-8 text-slate-400 hover:text-slate-700" aria-label="إظهار أو إخفاء الرقم">${ic("eye")}</button></div></div>
            <div><label class="label !mb-1 text-[13px]" for="lgMob">رقم الموبايل المسجل</label><div class="input-icon">${ic("smartphone")}<input id="lgMob" class="input" style="height:clamp(2.55rem,5.4vh,2.95rem);text-align:right" type="tel" inputmode="tel" dir="ltr" placeholder="01xxxxxxxxx" required></div></div>
            <label class="flex items-center gap-2 px-1 text-[13px] text-slate-700 cursor-pointer select-none">
              <input type="checkbox" id="lgRemember" class="w-4 h-4 rounded border-slate-300" style="accent-color:#1b2f6e">
              <span class="font-medium">تذكر بياناتي على هذا الجهاز</span>
            </label>
            <button class="btn w-full text-white font-bold shadow-lift" style="height:clamp(2.75rem,5.8vh,3.15rem);background:linear-gradient(105deg,#162858 0%,#233b7a 65%,#1c3568 100%);border:1.5px solid #d4a64a">دخول ${ic("arrow-right", "rotate-180")}</button>
          </form>

          <form id="fAdm" class="${tab === "adm" ? "" : "hidden"} bg-white rounded-2xl flex flex-col" style="padding:clamp(1rem,2.4vh,1.5rem);gap:clamp(.75rem,2vh,1.15rem);border:1px solid #e2e8f0;box-shadow:0 12px 30px -14px rgba(22,40,88,.14)" autocomplete="on">
            <div class="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
              <div><h2 class="text-base font-bold text-slate-900">لوحة الإدارة</h2><p class="text-[12px] text-slate-500">دخول مدير النظام</p></div>
              <span class="w-10 h-10 rounded-xl flex items-center justify-center text-white" style="background:linear-gradient(135deg,#162858,#233b7a)">${ic("user-cog")}</span>
            </div>
            <div><label class="label !mb-1 text-[13px]" for="lgUser">اسم المستخدم</label><div class="input-icon">${ic("user-cog")}<input id="lgUser" class="input" style="height:clamp(2.55rem,5.4vh,2.95rem);text-align:right" autocomplete="username" dir="ltr" required></div></div>
            <div><label class="label !mb-1 text-[13px]" for="lgPass">كلمة المرور</label><div class="input-icon relative">${ic("key-round")}<input id="lgPass" class="input !pl-10" style="height:clamp(2.55rem,5.4vh,2.95rem)" type="password" autocomplete="current-password" required><button type="button" data-act="togglePass" class="absolute left-2 top-1/2 -translate-y-1/2 icon-btn w-8 h-8 text-slate-400 hover:text-slate-700" aria-label="إظهار كلمة المرور">${ic("eye")}</button></div></div>
            <button class="btn w-full text-white font-bold shadow-lift" style="height:clamp(2.75rem,5.8vh,3.15rem);background:linear-gradient(105deg,#162858 0%,#233b7a 65%,#1c3568 100%);border:1.5px solid #d4a64a">دخول لوحة الإدارة ${ic("arrow-right", "rotate-180")}</button>
          </form>

          <div id="lgHelpRow" class="${tab === "emp" ? "" : "hidden"} text-center flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[12px]">
            ${tab === "emp" ? `<button type="button" data-act="helpForm" class="font-semibold hover:underline" style="color:#1d3268">${ic("key-round", "ml-1")} نسيت بياناتي / مش قادر أدخل</button><button type="button" data-act="faq" class="font-semibold hover:underline" style="color:#1d3268">${ic("info", "ml-1")} أسئلة شائعة</button>` : ""}
          </div>
        </div>

        <footer class="text-center space-y-2 shrink-0" style="padding-top:clamp(.35rem,1vh,.75rem)">
          <div class="flex items-center justify-center gap-2">
            <button type="button" data-act="contact" class="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-1.5 text-[12px] font-bold shadow-sm transition active:scale-[.98]" style="color:#1d3268;border:1px solid #e2e8f0;box-shadow:0 4px 12px -6px rgba(22,40,88,.14)">${ic("headset", "!w-3.5 !h-3.5")} الدعم الفني</button>
            ${tab === "adm"
              ? `<button type="button" data-act="loginTab" data-id="pick" class="inline-flex items-center gap-1 rounded-full bg-white px-3.5 py-1.5 text-[12px] font-bold transition active:scale-[.98]" style="color:#1d3268;border:1px solid #e2e8f0">${ic("arrow-right", "!w-3.5 !h-3.5")} اختيار الفئة</button>`
              : `<button type="button" data-act="loginTab" data-id="adm" class="inline-flex items-center gap-1 rounded-full bg-white/80 px-3.5 py-1.5 text-[11.5px] font-semibold text-slate-500 hover:text-slate-900 transition" style="border:1px solid #e2e8f0">${ic("user-cog", "!w-3.5 !h-3.5")} دخول الإدارة</button>`}
          </div>
          <div>
            <span class="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-[11.5px] font-bold" style="background:linear-gradient(90deg,rgba(22,40,88,.06) 0%,rgba(212,166,74,.18) 50%,rgba(22,40,88,.06) 100%);border:1px solid rgba(212,166,74,.58);color:#1a2f66;box-shadow:0 3px 10px -5px rgba(22,40,88,.22)">
              <span style="color:#c58e2b">${ic("sparkles", "!w-3.5 !h-3.5")}</span>
              <span>إعداد وتنفيذ</span>
              <span style="color:#b68023">·</span>
              <span style="background:linear-gradient(90deg,#162858,#2c4b94);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent">أ. محمود العراقي</span>
            </span>
          </div>
          <p id="lgShield" class="text-[10.5px] text-slate-400 flex items-center justify-center gap-1.5">${ic("lock", "!w-3 !h-3")} اتصال آمن ومحمي · الإصدار ${esc(ver)}</p>
        </footer>
      </main>
    </div>`;
    $("#fEmp").onsubmit = e => { e.preventDefault(); Shell.loginEmployee(); };
    $("#fAdm").onsubmit = e => { e.preventDefault(); Shell.loginAdmin(); };
  },

  async loginEmployee() {
    const r = await call("LOGIN_EMPLOYEE", { empId: $("#lgEmp").value.trim(), natIdLast4: $("#lgNat").value.trim(), mobile: $("#lgMob").value.trim() }, { block: true });
    if (!r.success) return toast(r.message, "danger");
    Shell.enter(r);
  },
  async loginAdmin() {
    const r = await call("LOGIN_ADMIN", { username: $("#lgUser").value.trim(), password: $("#lgPass").value }, { block: true });
    if (!r.success) return toast(r.message, "danger");
    Shell.enter(r);
    if (r.user.mustChangePassword) setTimeout(() => Shell.changePassword(true), 400);
  },
  enter(res) {
    APP.token = res.sessionToken; APP.user = res.user; APP.emp = null; APP.adm = null; APP.settlement = null;
    store.set("session", { token: APP.token, user: APP.user }); store.set("viaSso", null);
    const scope = res.user.userType === "ADMIN" ? "/a/dash" : "/e/home";
    if (location.hash !== "#" + scope) location.hash = scope; else Router.render();
    return reloadData();
  },

  /** بناء الإطار مرة واحدة ثم تبديل المحتوى */
  build() {
    const admin = APP.user.userType === "ADMIN";
    Shell.type = admin ? "ADMIN" : "EMP";
    if (Shell.collapsed === undefined) Shell.collapsed = !!store.get("sideCollapsed");
    const u = APP.user;
    const side = admin
      ? ADMIN_NAV.map(g => g.fold
        ? `<details class="mt-2 pt-2 border-t border-white/10" ${g.items.some(i => Router.current === "/a/" + i[0]) ? "open" : ""}><summary class="grp px-3 py-1.5 text-[11px] font-semibold text-brand-200/80 hover:text-white cursor-pointer select-none flex items-center justify-between list-none"><span>${g.g}</span>${ic("chevron-down", "!w-3.5 !h-3.5 opacity-70")}</summary><div class="space-y-0.5 mt-0.5">${g.items.map(i => Shell.sideItem("/a/" + i[0], i[1], i[2])).join("")}</div></details>`
        : `${g.g ? `<div class="grp px-3 pt-3 pb-1 text-[11px] font-semibold text-brand-300/70">${g.g}</div><div class="grp-div hidden h-px bg-white/10 my-1.5 mx-2"></div>` : ""}${g.items.map(i => Shell.sideItem("/a/" + i[0], i[1], i[2])).join("")}`).join("")
      : EMP_NAV.map(i => Shell.sideItem("/e/" + i[0], i[1], i[2])).join("");
    const bottom = admin
      ? ADMIN_BOTTOM.map(i => Shell.bottomItem("/a/" + i[0], i[1], i[2])).join("") + `<button class="bnav-item" data-act="moreMenu"><span class="bnav-ic">${ic("layout-grid", "text-[20px]")}</span>المزيد</button>`
      : EMP_NAV.map(i => Shell.bottomItem("/e/" + i[0], i[1], i[2])).join("");
    const col = !!Shell.collapsed;
    $("#app").innerHTML = `
    <div id="appShell" class="min-h-[100dvh] md:flex ${admin ? "adm-shell " : ""}${col ? "side-collapsed" : ""}">
      <aside id="appSide" class="no-print hidden md:flex flex-col shrink-0 sticky top-0 h-[100dvh] hero text-white">
        <div class="side-head flex items-center justify-between gap-2.5 px-4 h-16 shrink-0 border-b border-white/10">
          <div class="side-logo-wrap flex items-center gap-2.5 min-w-0 flex-1">
            ${Brand.logo("we", "w-10 h-10 shrink-0")}
            <div class="side-txt min-w-0 flex-1"><div class="font-display font-bold text-[13.5px] truncate">${esc(Brand.get().platform)}</div><div class="text-[10.5px] text-brand-200 truncate">${esc(Brand.get().org)} · ${admin ? "الإدارة" : "بوابة الموظف"}</div></div>
          </div>
          <button type="button" data-act="toggleSide" id="sideToggleBtn" class="side-toggle-btn shrink-0" title="${col ? "توسيع القائمة الجانبية" : "طي القائمة الجانبية"}" aria-label="طي أو توسيع القائمة الجانبية">${ic(col ? "panel-right-open" : "panel-right-close")}</button>
        </div>
        <nav class="side-nav flex-1 overflow-y-auto px-2.5 py-2 space-y-0.5" aria-label="القائمة الرئيسية">${side}</nav>
        <div class="p-2 border-t border-white/10">
          <button data-act="userMenu" class="user-btn w-full flex items-center gap-2.5 rounded-xl p-2 hover:bg-white/10 transition" title="${esc(u.fullName)}">
            ${UI.avatar(u.fullName, "w-9 h-9 text-xs shrink-0")}
            <div class="side-txt text-right min-w-0 flex-1"><div class="text-[13px] font-semibold truncate">${esc(u.fullName)}</div><div class="text-[10.5px] text-brand-200 truncate">${esc(ar(u.role))}</div></div>
            <span class="side-txt text-brand-200 shrink-0">${ic("chevron-down")}</span>
          </button>
        </div>
      </aside>

      <div class="flex-1 min-w-0 flex flex-col">
        <header class="no-print sticky top-0 z-30 bg-slate-50/85 backdrop-blur-xl border-b border-slate-200/70">
          <div class="${admin?"books-admin-bar":""} app-container flex items-center gap-2 sm:gap-3 h-16 px-4 sm:px-6 lg:px-8">
            <button type="button" data-act="toggleSide" id="hdSideToggle" class="icon-btn hidden md:inline-flex !w-9 !h-9 ring-1 ring-slate-200 bg-white text-slate-600 hover:text-brand-700 shrink-0" title="${col ? "توسيع القائمة الجانبية" : "طي القائمة الجانبية لتوسيع العرض"}" aria-label="طي أو توسيع القائمة الجانبية">${ic(col ? "panel-right-open" : "panel-right-close")}</button>
            ${Brand.logo("we", "md:hidden w-10 h-10")}
            <div class="min-w-0 flex-1"><div id="hdCrumb" class="adm-crumb hidden"></div><div id="hdTitle" class="font-display font-bold text-slate-900 text-[15px] sm:text-lg leading-tight line-clamp-2"></div><div id="hdSub" class="text-[11.5px] text-slate-500 truncate"></div></div>
            ${admin ? `<button type="button" id="admCmdBtn" data-act="admCmd" class="adm-cmd-btn hidden lg:inline-flex shrink-0" title="بحث في الشاشات والأعضاء والكتب والفواتير والإيصالات (Ctrl+K)">${ic("search", "!w-4 !h-4 text-slate-400")}<span>بحث سريع…</span><kbd class="adm-kbd">Ctrl+K</kbd></button><button type="button" data-act="admCmd" class="icon-btn lg:hidden" aria-label="بحث سريع" title="بحث سريع">${ic("search")}</button>` : ""}
            <div id="phaseBox" class="shrink-0 ${admin ? "" : "hidden sm:block"}"></div>
            ${admin ? "" : `<a id="hdCartBtn" href="#/e/cart" class="icon-btn relative" aria-label="السلة" title="السلة">${ic("shopping-cart")}<span id="cartBadge" class="hidden absolute -top-0.5 -left-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-gold-400 text-brand-950 text-[10.5px] font-bold flex items-center justify-center num">0</span></a>`}
            <button data-act="refresh" class="icon-btn ${admin ? "" : "hidden sm:inline-flex"}" aria-label="تحديث البيانات" title="تحديث">${ic("refresh-cw")}</button>
            <button data-act="notifs" class="icon-btn relative" aria-label="الإشعارات" title="الإشعارات">${ic("bell")}<span id="notifBadge" class="notif-dot hidden">0</span></button>
            <button data-act="userMenu" class="md:hidden" aria-label="الحساب">${UI.avatar(u.fullName, "w-10 h-10 text-sm")}</button>
            ${Brand.logo("union", "w-10 h-10")}
          </div>
        </header>
        <main id="view" class="app-container flex-1 px-4 sm:px-6 lg:px-8 py-5 sm:py-7 pb-nav md:pb-10"></main>
      </div>

      <nav class="no-print md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-xl border-t border-slate-200/70 safe-b" aria-label="التنقل">
        <div class="flex h-16">${bottom}</div>
      </nav>
    </div>`;
    if (admin) Shell.updateAdminBadges();
  },
  updateAdminBadges() {
    if (!APP.adm || Shell.type !== "ADMIN") return;
    const d = APP.adm, phId = APP.phaseId;
    const unpriced = (d.books || []).filter(x => x.Book_Status === "Pricing").length;
    const items = (d.resItems || []).filter(i => i.Phase_ID === phId && !String(i.Allocation_Status).startsWith("Cancelled") && i.Allocation_Status !== "Carried_Forward");
    const waiting = items.reduce((s, i) => s + Math.max(0, n(i.Requested_Qty) - Math.max(n(i.Allocated_Qty), n(i.Delivered_Qty))), 0);
    const overdue = (d.installments || []).filter(i => i.Status === "Overdue" && n(i.Remaining_Inst_Amount) > 0).length;
    const retPending = (d.returnRequests || []).filter(r => r.Status === "Pending").length;
    const badges = {
      "/a/books": unpriced ? [unpriced, "amber"] : null,
      "/a/alloc": waiting ? [waiting, "amber"] : null,
      "/a/collect": overdue ? [overdue, "rose"] : null,
      "/a/returns": retPending ? [retPending, "rose"] : null
    };
    $$("#appSide [data-path]").forEach(a => {
      const old = a.querySelector(".nav-badge");
      if (old) old.remove();
      const b = badges[a.dataset.path];
      if (b) a.insertAdjacentHTML("beforeend", `<span class="nav-badge ${b[1]}">${b[0] > 99 ? "99+" : b[0]}</span>`);
    });
  },
  applySideState() {
    const sh = $("#appShell");
    if (!sh) return;
    const col = !!Shell.collapsed;
    sh.classList.toggle("side-collapsed", col);
    const ico = ic(col ? "panel-right-open" : "panel-right-close");
    const ttl = col ? "توسيع القائمة الجانبية" : "طي القائمة الجانبية لتوسيع العرض";
    ["#sideToggleBtn", "#hdSideToggle"].forEach(sel => {
      const b = $(sel);
      if (b) { b.innerHTML = ico; b.title = ttl; }
    });
  },
  sideItem(path, icon, label) {
    return `<a href="#${path}" data-path="${path}" class="nav-item" title="${esc(label)}">
      <span class="nav-ic text-[18px] shrink-0">${ic(icon)}</span><span class="side-txt text-[13px] truncate">${esc(label)}</span></a>`;
  },
  bottomItem(path, icon, label) {
    return `<a href="#${path}" data-path="${path}" class="bnav-item"><span class="bnav-ic">${ic(icon, "text-[20px]")}</span>${esc(label)}</a>`;
  },

  mount(key, fn) {
    const want = APP.user.userType === "ADMIN" ? "ADMIN" : "EMP";
    if (Shell.type !== want || !$("#view")) Shell.build();
    $$("[data-path]").forEach(a => a.setAttribute("aria-current", a.dataset.path === key ? "page" : "false"));
    const more = $('[data-act="moreMenu"]');
    if (more) more.setAttribute("aria-current", ADMIN_BOTTOM.some(i => "/a/" + i[0] === key) ? "false" : "page");
    const crumb = $("#hdCrumb"), grp = want === "ADMIN" ? navGroup(key) : "";
    if (crumb) { crumb.textContent = grp; crumb.classList.toggle("hidden", !grp); }
    $("#hdTitle").textContent = navLabel(key);
    document.title = navLabel(key) + " · " + APP.title;
    Shell.renderPhaseBox();
    if (want === "ADMIN") Shell.updateAdminBadges();
    const view = $("#view");
    const ready = APP.user.userType === "ADMIN" ? APP.adm : APP.emp;
    if (!ready || !fn) { view.innerHTML = UI.skeleton(5); return; }
    try { fn(view); } catch (err) { console.error(err); view.innerHTML = UI.empty("circle-alert", "تعذر عرض الصفحة", String(err && err.message || err)); }
    if(APP.user._proxy) proxyBar();
    if (Shell._lastKey !== key) { window.scrollTo(0, 0); Shell._lastKey = key; }
  },
  rerender() { if (APP.user) Shell.mount(Router.current, Router.routes[Router.current]); },

  /** مراحل الموظف المعروضة: اللي حجز فيها + المفتوحة أو المجدولة للحجز فقط */
  empPhases(d) {
    const mine = new Set([...(d.myReservations || []), ...(d.myReservationItems || []), ...(d.myInvoices || [])].map(x => x.Phase_ID));
    return (d.phases || []).filter(p => p.Booking_Open || (p.Effective_Status || p.Phase_Status) === "Scheduled" || mine.has(p.Phase_ID));
  },
  renderPhaseBox() {
    const box = $("#phaseBox"); if (!box) return;
    const d = APP.user.userType === "ADMIN" ? APP.adm : APP.emp;
    if(APP.user._proxy){box.innerHTML='<button class="btn btn-outline btn-xs" data-act="proxyExit">رجوع للإدارة</button>';return;}
    const hc = $("#hdCartBtn");
    if (hc && APP.user.userType !== "ADMIN") {
      const open = !!(d && d.activePhase && d.activePhase.Booking_Open);
      const hasCart = Object.keys(APP.cart || {}).length > 0;
      hc.classList.toggle("hidden", !open && !hasCart);
    }
    if (!d || !d.phases || !d.phases.length) { box.innerHTML = ""; $("#hdSub").textContent = ""; return; }
    const ph = d.phases.find(p => p.Phase_ID === APP.phaseId) || {};
    const st = ph.Effective_Status || ph.Phase_Status;
    $("#hdSub").innerHTML = "";
    const list = APP.user.userType === "ADMIN" ? d.phases : Shell.empPhases(d);
    if (APP.user.userType !== "ADMIN" && list.length <= 1 && (!list.length || list[0].Phase_ID === APP.phaseId)) {
      box.innerHTML = ph.Phase_Name ? `<span class="flex items-center gap-2 h-10 px-3 rounded-xl bg-white ring-1 ring-slate-200 max-w-[46vw] sm:max-w-xs"><span class="w-2 h-2 rounded-full shrink-0 ${st === "Open" ? "bg-emerald-500 animate-pulse" : st === "Scheduled" ? "bg-sky-500" : "bg-slate-300"}"></span><span class="text-[13px] font-semibold text-slate-700 truncate">${esc(ph.Phase_Name)}</span></span>` : "";
      return;
    }
    box.innerHTML = `<button data-act="pickPhase" class="flex items-center gap-2 h-10 pl-2.5 pr-3 rounded-xl bg-white ring-1 ring-slate-200 hover:ring-brand-300 transition max-w-[46vw] sm:max-w-xs">
      <span class="w-2 h-2 rounded-full shrink-0 ${st === "Open" ? "bg-emerald-500 animate-pulse" : st === "Scheduled" ? "bg-sky-500" : st === "Completed" ? "bg-slate-300" : "bg-amber-500"}"></span>
      <span class="text-[13px] font-semibold text-slate-700 truncate">${esc(ph.Phase_Name || "اختر المرحلة")}</span>${ic("chevron-down", "text-slate-400")}</button>`;
  },

  async changePassword(force) {
    const v = await UI.form({
      title: "تغيير كلمة المرور", intro: force ? "هذا أول دخول بكلمة مرور مؤقتة. اختر كلمة مرور جديدة خاصة بك لحماية حسابك." : "",
      fields: [{ name: "old", label: "كلمة المرور الحالية", type: "password", required: true }, { name: "nw", label: "كلمة المرور الجديدة", type: "password", required: true, hint: "8 أحرف على الأقل" }, { name: "nw2", label: "تأكيد كلمة المرور الجديدة", type: "password", required: true }],
      ok: "حفظ كلمة المرور", icon: "key-round"
    });
    if (!v) return;
    if (v.nw !== v.nw2) { toast("التأكيد غير مطابق لكلمة المرور الجديدة", "danger"); return Shell.changePassword(force); }
    const r = await call("CHANGE_PASSWORD", { oldPassword: v.old, newPassword: v.nw }, { block: true });
    toast(r.message, r.success ? "success" : "danger");
    if (!r.success) Shell.changePassword(force);
  }
};

async function logout(silent) {
  if (APP.token && !silent) { try { await Promise.race([call("LOGOUT"), new Promise(r => setTimeout(r, 1200))]); } catch (_) {} try { Offline.prune(); } catch (_) {} }
  APP.token = null; APP.user = null; APP.emp = null; APP.adm = null; APP.cart = {}; APP.phaseId = null; APP.phasePicked = false;
  store.set("session", null); store.set("cache", null);
  try { localStorage.removeItem("wb_outbox"); } catch (_) {}
  try { if (typeof wzClear === "function") wzClear(); if (typeof WZ !== "undefined") WZ._loaded = false; if (typeof BAG !== "undefined") { BAG._for = ""; BAG.rows = []; } if (typeof Emp !== "undefined") { Emp.filter = { grade: "", type: "", track: "", q: "" }; Emp.ben = ""; Emp.browseGrades = []; Emp._dupOk = {}; Emp.dirty = false; Emp.cartStep = "list"; Emp.bookMode = ""; Emp.wzManual = null; } } catch (_) {}
  while (UI._stack.length) UI.close(UI._stack[UI._stack.length - 1], true);
  Shell.type = null; Shell.loginTab = null;
  if (silent) toast("انتهت الجلسة، سجّل الدخول مرة أخرى.", "warning");
  history.replaceState(null, "", location.pathname + location.search);
  // من دخل عبر نقابتي يعود إليها عند الخروج (أو انتهاء الجلسة) بدل شاشة دخول الكتب
  const U = (window.APP_CONFIG || {}).UNION_URL;
  if (store.get("viaSso") && U) { store.set("viaSso", null); location.replace(U); return; }
  Shell.renderLogin();
}

// ---------------------------------------------------------------- أحداث عامة
on("toggleSide", () => { Shell.collapsed = !Shell.collapsed; store.set("sideCollapsed", Shell.collapsed); Shell.applySideState(); });
on("contact", t => openContact(t));
on("loginTab", t => { Shell.loginTab = t; Shell.renderLogin(); });
on("togglePass", (_, el) => { const i = $("#lgPass"); i.type = i.type === "password" ? "text" : "password"; el.innerHTML = ic(i.type === "password" ? "eye" : "eye-off"); });
on("toggleNatEye", (_, el) => { const i = $("#lgNat"); if (!i) return; i.type = i.type === "password" ? "text" : "password"; el.innerHTML = ic(i.type === "password" ? "eye" : "eye-off"); });
on("refresh", async (_, el) => { el.classList.add("animate-spin"); APP.settlement = null; await reloadData(); el.classList.remove("animate-spin"); });
on("pickPhase", () => {
  const d = APP.user.userType === "ADMIN" ? APP.adm : APP.emp; if (!d) return;
  const list = APP.user.userType === "ADMIN" ? d.phases : Shell.empPhases(d);
  const body = list.length ? `<div class="space-y-2">${list.slice().reverse().map(p => {
    const st = p.Effective_Status || p.Phase_Status, cur = p.Phase_ID === APP.phaseId;
    return `<button data-act="setPhase" data-id="${esc(p.Phase_ID)}" class="w-full flex items-center gap-3 rounded-2xl p-3.5 text-right ring-1 transition ${cur ? "ring-brand-400 bg-brand-50" : "ring-slate-200 hover:bg-slate-50"}">
      <span class="w-10 h-10 rounded-xl flex items-center justify-center ${cur ? "bg-brand-700 text-white" : "bg-slate-100 text-slate-500"}">${ic("calendar-range")}</span>
      <span class="flex-1 min-w-0"><span class="block font-bold text-slate-900 truncate">${esc(p.Phase_Name)}</span><span class="block text-xs text-slate-500 num">${esc(day(p.Start_DateTime))} ← ${esc(day(p.End_DateTime))}</span></span>${APP.user.userType !== "ADMIN" && p.Booking_Open && !(d.myReservationItems || []).some(i => i.Phase_ID === p.Phase_ID) ? `<span class="pill pill-green">ابدأ حجزك</span>` : st === "Scheduled" ? `<span class="pill pill-brand">قريباً</span>` : pill(st)}</button>`;
  }).join("")}</div>` : UI.empty("calendar", "لا توجد مراحل متاحة حالياً", "سيتم إشعارك فور فتح مرحلة جديدة.");
  const m = UI.open(body, { title: "اختر المرحلة", sub: APP.user.userType === "ADMIN" ? "تُعرض البيانات والعمليات للمرحلة المختارة" : "مراحلك اللي حجزت فيها + المفتوحة والمجدولة للحجز" });
  Shell._phaseSheet = m;
});
on("setPhase", async id => {
  if (Shell._phaseSheet) { Shell._phaseSheet.close(); Shell._phaseSheet = null; }
  APP.phaseId = id; APP.settlement = null; APP.phasePicked = true;
  if (typeof Emp !== "undefined") Emp.dirty = false;
  if (APP.user.userType === "ADMIN") Shell.rerender(); else await Emp.load();
});
on("userMenu", () => {
  const u = APP.user, admin = u.userType === "ADMIN";
  const m = UI.open(`<div class="flex items-center gap-4 mb-5">${UI.avatar(u.fullName, "w-14 h-14 text-lg")}<div><div class="font-bold text-slate-900 text-[17px]">${esc(u.fullName)}</div><div class="text-sm text-slate-500">${esc(ar(u.role))}${u.empId ? " · " + esc(u.empId) : ""}</div></div></div>
    <div class="space-y-2">
      ${admin ? `<button data-act="changePw" class="w-full flex items-center gap-3 rounded-2xl p-3.5 ring-1 ring-slate-200 hover:bg-slate-50 text-right"><span class="w-10 h-10 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center">${ic("key-round")}</span><span class="flex-1 font-semibold">تغيير كلمة المرور</span>${ic("chevron-left", "text-slate-400")}</button>
      <button data-act="installApp" class="w-full flex items-center gap-3 rounded-2xl p-3.5 ring-1 ring-slate-200 hover:bg-slate-50 text-right"><span class="w-10 h-10 rounded-xl bg-gold-50 text-gold-600 flex items-center justify-center">${ic("smartphone")}</span><span class="flex-1"><span class="block font-semibold">تثبيت كتطبيق</span><span class="block text-xs text-slate-500">أيقونة على الشاشة الرئيسية للموبايل</span></span>${ic("chevron-left", "text-slate-400")}</button>` : ""}
      <button data-act="logout" class="w-full flex items-center gap-3 rounded-2xl p-3.5 ring-1 ring-rose-100 text-rose-600 hover:bg-rose-50 text-right"><span class="w-10 h-10 rounded-xl bg-rose-50 flex items-center justify-center">${ic("log-out")}</span><span class="flex-1 font-semibold">تسجيل الخروج</span></button>
      ${(window.APP_CONFIG || {}).UNION_URL ? `<a href="${esc(window.APP_CONFIG.UNION_URL)}" class="w-full flex items-center gap-3 rounded-2xl p-3.5 ring-1 ring-slate-200 hover:bg-slate-50 text-right"><span class="w-10 h-10 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center">${ic("arrow-right")}</span><span class="flex-1 font-semibold">العودة لتطبيق نقابتي</span></a>` : ""}
    </div><p class="text-center text-[11px] text-slate-400 mt-3">${esc((window.APP_CONFIG || {}).COPYRIGHT || "")} · الإصدار ${esc((window.APP_CONFIG || {}).APP_VERSION || "")}</p>`, { title: "الحساب" });
  Shell._userSheet = m;
});
on("changePw", () => { if (Shell._userSheet) Shell._userSheet.close(); Shell.changePassword(false); });
on("logout", () => { if (Shell._userSheet) Shell._userSheet.close(); logout(false); });
on("moreMenu", () => {
  const m = UI.open(ADMIN_NAV.map(g => `${g.g ? `<div class="text-xs font-semibold text-slate-400 mt-4 mb-2">${g.g}</div>` : ""}<div class="grid grid-cols-3 gap-2">${g.items.map(i => `<a href="#/a/${i[0]}" data-act="goMore" data-id="/a/${i[0]}" class="flex flex-col items-center justify-center gap-2 rounded-2xl p-3 text-center ring-1 ${Router.current === "/a/" + i[0] ? "ring-brand-300 bg-brand-50 text-brand-800" : "ring-slate-200 text-slate-700"}"><span class="w-11 h-11 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center text-xl">${ic(i[1])}</span><span class="text-[12px] font-semibold leading-tight">${i[2]}</span></a>`).join("")}</div>`).join(""), { title: "كل الأقسام" });
  Shell._moreSheet = m;
});
on("goMore", id => closeAndGo(id));
on("goClose", id => closeAndGo(id));

// ---------------------------------------------------------------- PWA
let deferredInstall = null;
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); deferredInstall = e; });
on("installApp", async () => {
  if (Shell._userSheet) { Shell._userSheet.close(); Shell._userSheet = null; }
  if (deferredInstall) { deferredInstall.prompt(); deferredInstall = null; return; }
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  UI.open(`<div class="space-y-3 text-sm leading-relaxed text-slate-700">${ios
    ? `<p class="flex gap-3"><span class="w-7 h-7 rounded-full bg-brand-700 text-white flex items-center justify-center shrink-0 font-bold">1</span>افتح الموقع في Safari ثم اضغط زر المشاركة ${ic("upload")}.</p><p class="flex gap-3"><span class="w-7 h-7 rounded-full bg-brand-700 text-white flex items-center justify-center shrink-0 font-bold">2</span>اختر «إضافة إلى الشاشة الرئيسية».</p>`
    : `<p class="flex gap-3"><span class="w-7 h-7 rounded-full bg-brand-700 text-white flex items-center justify-center shrink-0 font-bold">1</span>افتح قائمة المتصفح (⋮) في Chrome.</p><p class="flex gap-3"><span class="w-7 h-7 rounded-full bg-brand-700 text-white flex items-center justify-center shrink-0 font-bold">2</span>اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».</p>`}</div>`, { title: "تثبيت كتطبيق" });
});
if ("serviceWorker" in navigator && location.protocol === "https:") {
  window.addEventListener("load", () => {
    const hadCtrl = !!navigator.serviceWorker.controller;
    let reloaded = false;
    // نسخة جديدة: تحديث تلقائي فقط لو مفيش شغل مفتوح (سلة لم تُحفظ أو نافذة مفتوحة)، وإلا شريط «تحديث» يضغطه المستخدم وقت ما يحب
    const busy = () => (typeof Emp !== "undefined" && Emp.dirty) || (UI._stack && UI._stack.length);
    const doReload = () => { if (!reloaded) { reloaded = true; location.reload(); } };
    if (hadCtrl) navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!busy()) return doReload();
      if (document.getElementById("swUpd")) return;
      document.body.insertAdjacentHTML("beforeend", `<div id="swUpd" class="fixed inset-x-3 z-[80] rounded-2xl bg-brand-900 text-white px-4 py-3 shadow-lg flex items-center gap-3 text-[13px]" style="top:4.5rem"><span class="flex-1">فيه نسخة أحدث من التطبيق</span><button class="btn btn-sm bg-white text-brand-900" id="swUpdBtn">تحديث</button></div>`);
      document.getElementById("swUpdBtn").onclick = () => { if (typeof Emp !== "undefined" && Emp.dirty && !confirm("عندك تعديلات في السلة ما اتأكدتش — اتحفظت كمسودة وهترجعلك بعد التحديث. نحدّث؟")) return; doReload(); };
    });
    navigator.serviceWorker.register("sw.js").then(r => r.update()).catch(() => { /* اختياري */ });
  });
}

// ---------------------------------------------------------------- الإقلاع
window.addEventListener("DOMContentLoaded", async () => {
  // رابط التحقق من مستند (رمز QR): صفحة عامة مستقلة بلا دخول ولا شاشة بداية
  if (/^#\/v\//.test(location.hash) && typeof DocVerify !== "undefined") { DocVerify.render(decodeURIComponent(location.hash.slice(4))); return; }
  // دخول موحّد من تطبيق النقابة: ‎#sso=<JSON{token,user}>‎ يُحفظ كجلسة ثم يُمسح من الرابط
  if (/^#sso=/.test(location.hash)) { try { const x = JSON.parse(decodeURIComponent(location.hash.slice(5))); if (x && x.token && x.user) { store.set("session", x); store.set("cache", null); store.set("viaSso", true); } } catch (_) {} history.replaceState(null, "", location.pathname + location.search + "#/" + (((store.get("session") || {}).user || {}).userType === "ADMIN" ? "a/dash" : "e/home")); }
  const s = store.get("session");
  if (s && s.token) {
    APP.token = s.token; APP.user = s.user;
    // عرض فوري من آخر بيانات محفوظة في هذه الجلسة، ثم تحديثها من الخادم
    const c = store.get("cache");
    if (c && c.t === (s.user.userType === "ADMIN" ? "ADMIN" : "EMP")) {
      if (c.t === "ADMIN") { APP.adm = c.d; APP.phaseId = c.p || null; if (!APP.phaseId && c.d.phases.length) APP.phaseId = c.d.phases[c.d.phases.length - 1].Phase_ID; }
      else { normalizePortalCatalog(c.d); APP.emp = c.d; if (c.d.activePhase) APP.phaseId = c.d.activePhase.Phase_ID; Emp.resetCart(); }
    }
    Router.render(); reloadData(); setTimeout(() => Notif.badge(), 300);
  }
  else Shell.renderLogin();
  const r = await call("GET_PUBLIC_INIT_DATA");
  if (r.success && r.brand) { Brand.set(r.brand); if (!APP.user) Shell.renderLogin(); }
  if (r.success && window.splashCountdown) window.splashCountdown(r.phase);
});

// ============================================================ الإشعارات
// إشعارات محسوبة من حالة المستخدم + إعلانات الإدارة. المقروء يُحفظ على الجهاز.
const Notif = {
  seen() { try { return JSON.parse(localStorage.getItem("wb_seen_" + ((APP.user || {}).empId || (APP.user || {}).userId || "")) || "[]"); } catch (e) { return []; } },
  markAll(list) { try { localStorage.setItem("wb_seen_" + ((APP.user || {}).empId || (APP.user || {}).userId || ""), JSON.stringify(list.map(x => x.id).slice(0, 200))); } catch (e) { /* */ } },
  list() {
    const out = [], add = (id, icon, tone, title, body, href) => out.push({ id, icon, tone, title, body, href });
    const today = cairoToday();
    if (APP.user && APP.user.userType === "EMPLOYEE" && APP.emp) {
      for (const ph of APP.emp.phases || []) {
        const moved = (APP.emp.myReservationItems || []).filter(i => i.Phase_ID === ph.Phase_ID && i.Carried_From_Item_ID && !String(i.Allocation_Status).startsWith("Cancelled") && n(i.Requested_Qty)>0);
        if (moved.length) add("carry-"+ph.Phase_ID+"-"+moved.map(i=>i.Res_Item_ID).sort().join(","), "arrow-left-right","green",
          "تم ترحيل كتبك إلى «"+ph.Phase_Name+"»", "عدد النسخ "+sum(moved,"Requested_Qty")+" · احتفظت بأولوية الحجز الأصلية.", "#/e/orders");
      }
      (APP.emp.announcements || []).forEach(a => add(a.id, "megaphone", a.tone === "warning" ? "amber" : a.tone === "success" ? "green" : "brand", a.title, (a.body ? a.body + "\n" : "") + "— الإدارة · " + String(a.at || "").slice(0, 10), ""));
    } else if (APP.adm) {
      const d = APP.adm;
      (d.announcements || []).slice(0, 3).forEach(a => add(a.id, "megaphone", "brand", "إعلان منشور: " + a.title, a.body, "#/a/dash"));
      const pricing = d.books.filter(b => b.Book_Status === "Pricing").length;
      if (pricing) add("pricing-" + pricing, "badge-percent", "amber", `${pricing} كتاب بانتظار السعر`, "سعّرها من «التسعير الجماعي»", "#/a/books");
      const overdue = d.installments.filter(i => i.Status === "Overdue").length;
      if (overdue) add("overdue-" + overdue, "circle-alert", "red", `${overdue} قسط متأخر`, "تابع التحصيل", "#/a/collect");
      if (typeof poDrift === "function" && APP.phaseId) { const dr = poDrift(APP.phaseId); if (dr && (dr.rows.length || dr.changed.length)) add("drift-" + dr.changed.length + "-" + dr.more, "triangle-alert", "red", "تغيّرت الحجوزات بعد طلب التوريد", `${dr.changed.length} موظف عدّل`, "#/a/po"); }
    }
    return out;
  },
  badge() { const el = document.getElementById("notifBadge"); if (!el) return; const seen = Notif.seen(), c = Notif.list().filter(x => !seen.includes(x.id)).length; el.textContent = c; el.classList.toggle("hidden", !c); },
  open() {
    const list = Notif.list(), seen = Notif.seen();
    const tone = { brand: "bg-brand-50 text-brand-600", green: "bg-emerald-50 text-emerald-600", amber: "bg-amber-50 text-amber-600", red: "bg-rose-50 text-rose-600", blue: "bg-sky-50 text-sky-600" };
    UI.open(`${list.length ? `<ul class="space-y-2">${list.map(x => `<li><a ${x.href ? `href="${x.href}" data-act="goClose" data-id="${x.href.slice(1)}"` : ""} class="flex items-start gap-3 rounded-2xl p-3 ring-1 ${seen.includes(x.id) ? "ring-slate-100" : "ring-brand-200 bg-brand-50/40"}">
        <span class="w-10 h-10 rounded-xl flex items-center justify-center text-lg shrink-0 ${tone[x.tone] || tone.brand}">${ic(x.icon)}</span>
        <span class="flex-1 min-w-0"><b class="block text-[14px] text-slate-900">${esc(x.title)}</b>${x.body ? `<span class="block text-[12.5px] text-slate-500 mt-0.5 whitespace-pre-line">${esc(x.body)}</span>` : ""}</span>${!seen.includes(x.id) ? `<span class="w-2 h-2 rounded-full bg-rose-500 mt-2"></span>` : ""}</a></li>`).join("")}</ul>`
      : Art.empty("bell", "مفيش إشعارات", "أخبار المرحلة ومواعيد الحجز والتسليم من الإدارة هتظهر هنا.")}
      <button data-act="contact" class="btn btn-soft w-full mt-4">${ic("headset")} تواصل مع المسؤول</button>`, { title: "الإشعارات" });
    Notif.markAll(list); Notif.badge();
  }
};
on("notifs", () => Notif.open());

// ============================================================ البحث السريع للإدارة (Command Palette · Ctrl+K)
function openAdminCmd() {
  if (!APP.user || APP.user.userType !== "ADMIN") return;
  const pages = [];
  ADMIN_NAV.forEach(g => g.items.forEach(i => pages.push({ kind: "page", path: "/a/" + i[0], icon: i[1], title: i[2], sub: g.g || "عام" })));
  const d = APP.adm || {};
  const m = UI.open(`
    <div class="space-y-3">
      <div class="input-icon">
        ${ic("search")}
        <input id="admCmdInp" type="search" class="input !h-12 !text-[14.5px]" placeholder="ابحث عن شاشة، موظف (بالاسم أو الرقم الوظيفي)، كتاب، فاتورة أو إيصال…" autocomplete="off">
      </div>
      <div id="admCmdRes" class="adm-cmd-list space-y-1"></div>
      <div class="flex items-center justify-between text-[11px] text-slate-400 pt-2 border-t border-slate-100">
        <span>↑↓ للتنقل · Enter للفتح · Esc للإغلاق</span>
        <span>${fmt(pages.length)} شاشة · ${fmt((d.employees || []).length)} موظف · ${fmt((d.books || []).length)} كتاب</span>
      </div>
    </div>`, { title: "البحث السريع في المنظومة" });
  const inp = $("#admCmdInp", m.root), listEl = $("#admCmdRes", m.root);
  let items = [], idx = 0;
  const run = it => {
    if (!it) return;
    m.close();
    if (it.kind === "page") Router.go(it.path);
    else if (it.kind === "emp" && ACTIONS.empProfile) ACTIONS.empProfile(it.id);
    else if(it.kind==="inv") ACTIONS.printInvA(it.id);
    else if(it.kind==="receipt") ACTIONS.printRcpt(it.id);
    else if (it.kind === "book" && ACTIONS.bookRes) ACTIONS.bookRes(it.id);
  };
  const draw = () => {
    const q = (inp.value || "").trim().toLowerCase();
    items = [];
    const matchP = q ? pages.filter(p => (p.title + " " + p.sub).toLowerCase().includes(q)) : pages.slice(0, 8);
    matchP.forEach(p => items.push(p));
    if (q.length >= 2) {
      for(const [kind,rows,key] of [["inv",d.empInvoices,"Emp_Inv_ID"],["receipt",d.empPayments,"Receipt_No"]]) {
        (rows||[]).filter(x=>!isTrue(x.Is_Voided) && String(x[key]).toLowerCase().includes(q)).slice(0,5)
          .forEach(x=>items.push({kind,id:x[key],icon:"receipt",title:x[key],sub:"موظف "+x.Emp_ID+" · "+(x.Phase_ID||x.Emp_Inv_ID)}));
      }
      (d.employees || []).filter(e => `${e.Full_Name || ""} ${e.Emp_ID || ""} ${e.Department || ""}`.toLowerCase().includes(q)).slice(0, 6)
        .forEach(e => items.push({ kind: "emp", id: e.Emp_ID, icon: "user", title: e.Full_Name || e.Emp_ID, sub: `${e.Emp_ID}${e.Department ? " · " + e.Department : ""}` }));
      (d.books || []).filter(b => `${b.Book_Name || ""} ${b.Publisher || ""} ${b.Subject || ""} ${b.Book_ID || ""}`.toLowerCase().includes(q)).slice(0, 6)
        .forEach(b => items.push({ kind: "book", id: b.Book_ID, icon: "book-open", title: b.Book_Name || b.Book_ID, sub: `${b.Book_ID}${b.Grade ? " · " + b.Grade : ""}` }));
    }
    if (idx >= items.length) idx = 0;
    const tag = { inv:["فاتورة","bg-brand-50 text-brand-700"],receipt:["إيصال","bg-emerald-50 text-emerald-700"], page: ["شاشة", "bg-brand-50 text-brand-700"], emp: ["موظف", "bg-sky-50 text-sky-700"], book: ["كتاب", "bg-amber-50 text-amber-700"] };
    listEl.innerHTML = items.length ? items.map((it, i) => `<button type="button" data-ci="${i}" class="adm-cmd-item ${i === idx ? "is-active" : ""}">
      <span class="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${tag[it.kind][1]}">${ic(it.icon)}</span>
      <span class="flex-1 min-w-0"><span class="block font-bold text-[13.5px] text-slate-900 truncate">${esc(it.title)}</span><span class="block text-[11.5px] text-slate-500 truncate">${esc(it.sub)}</span></span>
      <span class="text-[10.5px] font-bold px-2 py-0.5 rounded-full ${tag[it.kind][1]}">${tag[it.kind][0]}</span>
    </button>`).join("") : `<div class="py-8 text-center text-sm text-slate-400">لا توجد نتائج مطابقة</div>`;
    $$("[data-ci]", listEl).forEach(b => { b.onclick = () => run(items[+b.dataset.ci]); });
  };
  inp.addEventListener("input", () => { idx = 0; draw(); });
  inp.addEventListener("keydown", e => {
    if (e.key === "ArrowDown") { e.preventDefault(); idx = (idx + 1) % Math.max(1, items.length); draw(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); idx = (idx - 1 + Math.max(1, items.length)) % Math.max(1, items.length); draw(); }
    else if (e.key === "Enter" && items[idx]) { e.preventDefault(); run(items[idx]); }
  });
  draw();
}
on("admCmd", openAdminCmd);
document.addEventListener("keydown", e => {
  if ((e.ctrlKey || e.metaKey) && String(e.key).toLowerCase() === "k" && APP.user && APP.user.userType === "ADMIN") {
    e.preventDefault();
    if (!UI._stack.length) openAdminCmd();
  }
});

// ============================================================ بوابة المكتبة / المورّد المصغّرة (#sup=<token>)
let _supTok = "";
async function renderSupplierPortal(tok) {
  _supTok = tok;
  const root = document.getElementById("app"); if (!root) return;
  const sp = document.getElementById("splash"); if (sp) sp.remove();
  root.innerHTML = `<div class="min-h-screen bg-slate-50 p-4 sm:p-6 max-w-4xl mx-auto"><div class="card p-6 text-center">${UI.skeleton(3)}</div></div>`;
  const r = await call("GET_SUPPLIER_PORTAL", { supplierToken: tok });
  if (!r.success) {
    root.innerHTML = `<div class="min-h-screen bg-slate-50 p-6 flex items-center justify-center"><div class="card p-6 max-w-md w-full text-center"><div class="text-3xl mb-2">🔒</div><h1 class="font-bold text-lg text-slate-900">رابط المكتبة غير صالح</h1><p class="text-sm text-slate-500 mt-1">${esc(r.message || "تحقق من الرابط مع منسق المبادرة")}</p></div></div>`;
    return;
  }
  const items = r.items || [], totQty = items.reduce((s, x) => s + n(x.orderedQty), 0), doneCnt = items.filter(x => x.status && x.status !== "Pending").length;
  const stBadge = s => s === "Available" ? pill("", "متوفر بالكامل", "green") : s === "Partial" ? pill("", "متوفر جزئياً", "amber") : s === "Out_Of_Stock" ? pill("", "غير متوفر", "red") : pill("", "بانتظار الرد", "gray");
  root.innerHTML = `<div class="min-h-screen bg-slate-50 p-4 sm:p-6 max-w-4xl mx-auto space-y-4">
    <header class="hero rounded-3xl text-white p-5 shadow-sm">
      <div class="text-xs text-brand-200">بوابة المكتبة — تحديث أمر التوريد</div>
      <h1 class="font-display font-bold text-xl sm:text-2xl mt-1">${esc(r.supplierName || "المكتبة")}</h1>
      <div class="text-xs text-brand-100 mt-1">${esc(r.phaseName || "")} · <span class="num">${fmt(items.length)}</span> صنف · <span class="num">${fmt(totQty)}</span> نسخة · تم الرد على <span class="num">${fmt(doneCnt)}</span></div>
    </header>
    <div class="card overflow-hidden"><div class="divide-y divide-slate-100">${items.length ? items.map(it => `<div class="p-4 flex flex-wrap items-center justify-between gap-3">
      <div class="flex-1 min-w-[200px]">
        <div class="flex flex-wrap items-center gap-1.5"><b class="text-[14px] text-slate-900">${esc(it.name)}</b>${stBadge(it.status)}</div>
        <div class="text-xs text-slate-500 mt-0.5 num">${esc(it.bookId)} · ${esc(it.publisher)} · ${esc(it.grade)} · المطلوب: <b>${fmt(it.orderedQty)}</b> نسخة${it.availQty !== it.orderedQty ? ` · المتاح: <b class="text-brand-700">${fmt(it.availQty)}</b>` : ""}${it.shipDate ? ` · الشحن: ${esc(it.shipDate)}` : ""}</div>
        ${it.note ? `<div class="text-[11.5px] text-slate-600 mt-1">ملاحظة: ${esc(it.note)}</div>` : ""}
      </div>
      <button type="button" class="btn btn-primary btn-xs shrink-0" data-act="supEditItem" data-id="${esc(it.bookId)}|${it.orderedQty}|${esc(it.status)}|${it.availQty}|${esc(it.shipDate)}|${esc(it.note)}">${ic("pencil")} تحديث التوفر</button>
    </div>`).join("") : `<div class="p-8 text-center text-slate-500">لا توجد أصناف في أمر التوريد لهذه المرحلة حالياً.</div>`}</div></div>
  </div>`;
}
on("supEditItem", async arg => {
  const [bookId, ord, st, av, sd, ...notes] = String(arg || "").split("|");
  const v = await UI.form({
    title: "تحديث توفر الكتاب", sub: bookId + " · المطلوب " + ord + " نسخة", ok: "حفظ التحديث", icon: "package-check",
    fields: [
      { name: "status", label: "حالة التوفر", type: "select", value: st === "Pending" ? "Available" : st, options: [["Available", "متوفر بالكامل"], ["Partial", "متوفر جزئياً"], ["Out_Of_Stock", "غير متوفر حالياً"]] },
      { name: "availQty", label: "الكمية المتوفرة للشحن", type: "number", value: av || ord, min: 0 },
      { name: "shipDate", label: "تاريخ الشحن المتوقع", type: "date", value: sd || "" },
      { name: "note", label: "سبب النقص أو ملاحظة للإدارة", value: notes.join("|"), placeholder: "مثال: الطبعة الجديدة تصل الثلاثاء" }
    ]
  });
  if (!v) return;
  const r = await call("SUPPLIER_UPDATE_PO_ITEM", { supplierToken: _supTok, bookId, status: v.status, availQty: v.availQty, shipDate: v.shipDate, note: v.note }, { block: true });
  toast(r.message, r.success ? "success" : "danger");
  if (r.success) renderSupplierPortal(_supTok);
});
function checkSupplierHash() {
  const m = String(location.hash || "").match(/^#sup=(.+)$/);
  if (m && m[1]) { renderSupplierPortal(decodeURIComponent(m[1])); return true; }
  return false;
}
window.addEventListener("hashchange", checkSupplierHash);
setTimeout(checkSupplierHash, 0);

