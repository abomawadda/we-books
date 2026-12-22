/* ============================================================================
 * مساعدة الموظف: «مش قادر أدخل؟» و«نسيت بياناتي» والأسئلة الشائعة
 * لا يُكتب شيء على الخادم: طلب المساعدة يذهب للمسؤول على واتساب مباشرة
 * ========================================================================== */
"use strict";
const FAQ = [
  ["إزاي أدخل؟", "اختار فئتك الأول (المصرية للاتصالات / معاش / تعهيد / زائر). الموظف بيدخل بالرقم الوظيفي + آخر 4 أرقام من الرقم القومي + الموبايل المسجّل في النقابة، والباقي بيسجّل مرة واحدة وياخد رقم عضوية. لو أي بيان اتغيّر (موبايل جديد مثلاً) كلّم المسؤول يحدّثه في منظومة النقابة."],
  ["كتبت بياناتي صح ومش راضي يدخلني", "غالباً بياناتك في منظومة النقابة ناقصة (موبايل أو رقم قومي) أو مسجّلة بشكل مختلف. اضغط «نسيت بياناتي / مش قادر أدخل» وابعت طلب للمسؤول وهيظبطها لك."],
  ["أقدر أعدّل حجزي؟", "أيوه، تزوّد وتقلّل وتغيّر طول ما الحجز مفتوح. بعد قفل الحجز التعديل بيبقى عن طريق المسؤول بس، والتقليل ممكن يترفض لو الكتب اتطلبت من المكتبة خلاص."],
  ["لو ألغيت بعد قفل الحجز؟", "الكتب بتتطلب من المكتبة بعدد الحجوزات، فالإلغاء بعد القفل مش مضمون. كلّم المسؤول الأول قبل ما تقرر."],
  ["الكتاب مكتوب عليه «السعر جاي مع الشحنة»؟", "يعني ناشره لسه ما أعلنش السعر. احجزه عادي، وسعره بيتثبّت لما فاتورة المكتبة توصل — وبخصم العاملين برضه. هتشوف السعر النهائي في حجوزاتي قبل الاستلام."],
  ["إمتى أستلم الكتب؟", "لما الكتب توصل وتتوزع هيظهر لك في الرئيسية «كتبك جاهزة» ومعاه موعدك ومكان الاستلام ورمز الاستلام (QR)."],
  ["الكتاب ما وصلش أو ناقص؟", "التوزيع حسب وقت الحجز: اللي حجز الأول بياخد الأول. لو نسختك ما وصلتش هتفضل في قائمة الانتظار لحد التوريد التاني، ومش هتدفع تمنها إلا لما تستلمها."],
  ["هدفع إمتى وإزاي؟", "الكاش: كامل المبلغ يوم الاستلام. التقسيط: دفعتين على شهرين — قسطين متساويين، أو الأول بمبلغ تحدده والتاني بالباقي. القسط الأول مع الاستلام، والتاني الشهر اللي بعده في أي يوم فيه. الدفع نقداً أو إنستاباي أو محفظة، وتابع كل ده من «مدفوعاتي»."],
  ["عليّ قسط من مرحلة سابقة وعايز أحجز تاني؟", "احجز عادي. قيمة الحجز الجديد بتتضاف على القسط المتبقي في نفس شهره، وبيظهر لك المطلوب كل شهر في «مدفوعاتي». لو محتاج مدة أطول كلّم المسؤول."],
  ["أقدر أحجز لأولاد أخويا أو قرايبي؟", "أيوه، من «العائلة» تضيف قريب وتحجز له — بتتحسب عليك انت."],
  ["لو دفعت زيادة أو رجّعت كتاب؟", "الفلوس الزيادة بتتحسب رصيد ليك ويرجّعها لك المسؤول أو تتخصم من أقساطك. المرتجع مقبول خلال أيام قليلة من الاستلام لو الكتاب سليم."],
  ["حد تاني ممكن يستلم بدالي؟", "أيوه — من بطاقة «كتبك جاهزة» اضغط «حد هيستلم بدالي» وابعت له الرسالة على واتساب، وهيتسجّل اسمه كمستلم."]
];
function faqHTML() {
  return '<div class="space-y-2">' + FAQ.map(q => '<details class="rounded-2xl ring-1 ring-slate-200 bg-white group"><summary class="cursor-pointer list-none flex items-center gap-3 px-4 py-3.5 font-semibold text-[14.5px] text-slate-800"><span class="w-7 h-7 rounded-full bg-brand-50 text-brand-700 text-[13px] flex items-center justify-center shrink-0">؟</span><span class="flex-1">' + esc(q[0]) + '</span>' + ic("chevron-down", "text-slate-400 transition group-open:rotate-180") + '</summary><div class="px-4 pb-4 -mt-1 text-[13.5px] text-slate-600 leading-relaxed">' + esc(q[1]) + '</div></details>').join("") + '</div>'
    + '<button class="btn btn-outline w-full mt-4" data-act="helpForm">' + ic("headset") + ' سؤالك مش هنا؟ ابعت للمسؤول</button>';
}
on("faq", () => UI.open(faqHTML(), { title: "أسئلة شائعة" }));
const adminWa = () => Brand.get().whatsapp || Brand.get().phone;
/** «نسيت بياناتي / مش قادر أدخل»: نموذج قصير يُرسل للمسؤول على واتساب */
on("helpForm", async () => {
  const v = await UI.form({ title: "نسيت بياناتي / مش قادر أدخل", intro: "اكتب اللي تعرفه وهنبعته للمسؤول على واتساب، وهيرد عليك ويظبط بياناتك.",
    fields: [{ name: "name", label: "اسمك بالكامل", required: true }, { name: "work", label: "جهة العمل", required: true }, { name: "mobile", label: "موبايلك الحالي", type: "tel", required: true },
      { name: "empId", label: "رقمك الوظيفي (لو فاكره)" }, { name: "issue", label: "المشكلة", type: "select", value: "login", options: [["login", "بكتب بياناتي ومش بيدخل"], ["forgotId", "نسيت رقمي الوظيفي"], ["mobile", "غيّرت رقم الموبايل"], ["other", "حاجة تانية"]] }],
    ok: "ابعت على واتساب", icon: "send" });
  if (!v) return;
  const iss = { login: "بكتب بياناتي ومش بيدخلني", forgotId: "نسيت رقمي الوظيفي", mobile: "غيّرت رقم الموبايل وعايز أحدّثه", other: "محتاج مساعدة في الدخول" }[v.issue];
  const txt = "طلب مساعدة — منصة حجز الكتب\nالاسم: " + v.name + "\nجهة العمل: " + v.work + "\nالموبايل: " + v.mobile + (v.empId ? "\nالرقم الوظيفي: " + v.empId : "") + "\nالمشكلة: " + iss;
  window.open(Brand.waLink(adminWa(), txt), "_blank");
});
/** رقم المسؤول لمشاكل الدخول */
const LOGIN_HELP_WA = "01550100025";
const LG_CAT = { emp: "الموظفين (المصرية للاتصالات)", retiree: "المعاشات / الاستقالة", outsource: "شركات التعهيد", guest: "الزوار" };
/** شرح كل مشكلة: نص تحت الخانة + عنوان البطاقة + وصفها وطلبها في رسالة واتساب */
const LG_ISSUE = {
  empId:  { inline: id => id + " مش مسجّل عندنا — راجعه أو جرّب بوابة تانية.", title: "الرقم مش مسجّل", wa: "الرقم اللي بكتبه بيظهر إنه غير مسجّل في المنظومة.", ask: "برجاء التأكد من تسجيلي وإفادتي بالرقم الصحيح." },
  nat4:   { inline: () => "آخر ٤ أرقام مش مطابقة للمسجّل على حسابك.", title: "آخر ٤ أرقام من القومي غلط", wa: "آخر 4 أرقام من الرقم القومي بتظهر غير مطابقة للمسجّل.", ask: "برجاء مراجعة الرقم القومي المسجّل على حسابي (أقدر أبعت صورة البطاقة لو لزم)." },
  mobile: { inline: () => "الموبايل ده مش هو المسجّل على حسابك.", title: "رقم الموبايل غير مسجّل", wa: "رقم الموبايل بيظهر غير مسجّل على حسابي.", ask: "غالباً رقمي المسجّل قديم؛ برجاء تحديثه للرقم المكتوب في الرسالة." },
  both:   { title: "القومي والموبايل غير مطابقين", wa: "آخر 4 أرقام من القومي ورقم الموبايل الاتنين بيظهروا غير مطابقين.", ask: "برجاء مراجعة الرقم القومي والموبايل المسجّلين على حسابي وتحديثهم." },
  record: { inline: () => "بياناتك عند النقابة ناقصة — المسؤول يكمّلها لك.", title: "بيانات حسابك ناقصة", wa: "المنظومة بتقول إن بيانات حسابي غير مكتملة (الرقم القومي مش مسجّل).", ask: "برجاء استكمال بياناتي عشان أقدر أدخل." },
  blocked:{ title: "الحساب موقوف", wa: "المنظومة بتقول إن حسابي موقوف / غير متاح للدخول.", ask: "برجاء مراجعة السبب وإعادة تفعيل الحساب لو أمكن." },
  locked: { title: "الدخول اتقفل مؤقتاً", wa: "الدخول اتقفل مؤقتاً بعد أكتر من محاولة.", ask: "برجاء مساعدتي في مراجعة بياناتي قبل ما أحاول تاني." },
  other:  { title: "تعذّر الدخول", wa: "ظهرت لي رسالة خطأ ومش قادر أدخل.", ask: "برجاء المساعدة." }
};
const LG_INPUT = { empId: "lgEmp", record: "lgEmp", nat4: "lgNat", mobile: "lgMob" };
/** نص رسالة واتساب احترافية حسب المشكلة (لا تتضمن أرقام القومي) */
function loginHelpText(kind, x) {
  const I = LG_ISSUE[kind] || LG_ISSUE.other, ver = (window.APP_CONFIG || {}).APP_VERSION || "";
  let when = ""; try { when = new Date().toLocaleString("ar-EG", { dateStyle: "medium", timeStyle: "short" }); } catch (_) { when = new Date().toISOString().slice(0, 16); }
  return ["السلام عليكم ورحمة الله،", "بحاول أدخل منصة حجز الكتب ومش قادر، ودي تفاصيل المشكلة:", "",
    "▪️ البوابة: " + (LG_CAT[x.cat] || LG_CAT.emp),
    "▪️ " + x.idLabel + ": " + (x.id || "—"),
    "▪️ الموبايل المكتوب: " + (x.mob || "—"),
    "▪️ المشكلة: " + I.wa,
    x.msg ? "▪️ رسالة المنظومة: «" + x.msg + "»" : "", "",
    I.ask, "", "الاسم: ………………", "", "شكراً لحضرتك 🙏",
    "— من شاشة الدخول · " + when + (ver ? " · إصدار " + ver : "")].filter((l, i, a) => l !== "" || a[i - 1] !== "").join("\n");
}
/** تعليم الخانة الغلط بنص واضح تحتها */
function lgMark(inputId, text) {
  const inp = document.getElementById(inputId); if (!inp) return;
  const f = inp.closest(".f"); if (!f) return;
  f.classList.add("bad"); inp.setAttribute("aria-invalid", "true");
  let m = f.querySelector(".lg-err-msg");
  if (!m) { m = document.createElement("p"); m.className = "lg-err-msg"; m.id = inputId + "Err"; m.setAttribute("role", "alert"); f.appendChild(m); inp.setAttribute("aria-describedby", m.id); }
  m.innerHTML = ic("circle-alert") + "<span>" + esc(text) + "</span>";
}
/** إزالة علامة الخطأ من خانة (أو من الكل مع بطاقة المشكلة) */
function lgClear(inputId) {
  const inp = inputId ? document.getElementById(inputId) : null;
  const fs = inp ? [inp.closest(".f")] : $$("#fEmp .f.bad, #fReg .f.bad");
  fs.forEach(f => {
    if (!f) return; f.classList.remove("bad");
    const m = f.querySelector(".lg-err-msg"); if (m) m.parentNode.removeChild(m);
    const i = f.querySelector("input,select"); if (i) { i.removeAttribute("aria-invalid"); i.removeAttribute("aria-describedby"); }
  });
  if (!inputId) { const t = $("#lgTrouble"); if (t) t.parentNode.removeChild(t); }
}
/** بطاقة المشكلة داخل نموذج الدخول + زر واتساب برسالة جاهزة */
function lgTrouble(kind, x) {
  const I = LG_ISSUE[kind] || LG_ISSUE.other, form = $("#fEmp"); if (!form) return;
  const old = $("#lgTrouble"); if (old) old.parentNode.removeChild(old);
  const href = Brand.waLink(LOGIN_HELP_WA, loginHelpText(kind, x));
  form.insertAdjacentHTML("beforeend", '<div id="lgTrouble" class="lg-trouble" role="alert"><div class="lg-tr-h">' + ic("circle-alert") + '<b>' + esc(I.title) + '</b></div>'
    + '<p>' + esc(x.marked ? "صحّح الخانة المعلّمة بالأحمر وجرّب تاني — ولو متأكد إن بياناتك صح، ابعت للمسؤول يراجعها." : (x.msg || "")) + '</p>'
    + '<a class="lg-wa" target="_blank" rel="noopener" href="' + esc(href) + '">' + ic("message-circle") + '<span>ابعت المشكلة للمسؤول على واتساب</span></a>'
    + '<small>هتتفتح رسالة جاهزة فيها تفاصيل مشكلتك — راجعها واضغط إرسال.</small></div>');
}
Shell.loginEmployee = async function () {
  const id = $("#lgEmp").value.trim(), nat = $("#lgNat").value.trim(), mob = $("#lgMob").value.trim();
  const cat = (Shell.loginTab && Shell.loginTab !== "pick") ? Shell.loginTab : "emp";
  const idLabel = cat === "emp" ? "الرقم الوظيفي" : "رقم العضوية";
  lgClear();
  const miss = !id ? ["lgEmp", "اكتب " + idLabel] : nat.length !== 4 ? ["lgNat", "اكتب آخر ٤ أرقام من الرقم القومي"] : !/^01[0125]\d{8}$/.test(mob) ? ["lgMob", "اكتب رقم موبايل صحيح (11 رقم يبدأ بـ 01)"] : null;
  if (miss) { lgMark(miss[0], miss[1]); const e = $("#" + miss[0]); if (e) e.focus(); return; }
  const r = await call("LOGIN_EMPLOYEE", { empId: id, natIdLast4: nat, mobile: mob, category: cat }, { block: true });
  if (!r.success) {
    if (r.wrongCategory) {
      Shell.loginTab = r.wrongCategory; Shell.regMode = "login"; Shell.renderLogin();
      setTimeout(() => {
        const e1 = $("#lgEmp"), e2 = $("#lgNat"), e3 = $("#lgMob");
        if (e1) e1.value = id;
        if (e2) e2.value = nat;
        if (e3) e3.value = mob;
      }, 30);
      return toast(r.message + " (تم تحويلك تلقائياً للبوابة الصحيحة — اضغط دخول الآن)", "warning", 6000);
    }
    const fields = r.fields || (r.field ? [r.field] : []);
    const kind = /إيقاف الدخول مؤقتاً|المحاولات/.test(r.message || "") ? "locked"
      : fields.length > 1 ? "both" : (fields[0] || "other");
    const idTxt = idLabel + " «" + id + "»";
    fields.forEach(f => { const I = LG_ISSUE[f]; if (I && I.inline) lgMark(LG_INPUT[f] || "lgEmp", I.inline(idTxt)); });
    lgTrouble(kind, { cat, id, mob, idLabel, msg: r.message, marked: fields.some(f => LG_ISSUE[f] && LG_ISSUE[f].inline) });
    const first = LG_INPUT[fields[0]], el = first && $("#" + first);
    if (el) { el.focus(); try { el.select(); } catch (_) {} }
    return;
  }
  const rem = $("#lgRemember");
  if (rem && rem.checked) {
    try { localStorage.setItem("wb_remember", JSON.stringify({ empId: id, mobile: mob, category: cat })); } catch (_) {}
  } else {
    try { localStorage.removeItem("wb_remember"); } catch (_) {}
  }
  Shell.enter(r);
};
