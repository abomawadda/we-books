// اختبار شامل للواجهة الجديدة (v3) داخل jsdom مربوطة بالخادم المحاكى: كل الصفحات + دورة كاملة
const fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
const { makeContext } = require('./sb-mock');

const clock = { now: new Date(2026, 10, 5, 9).getTime() };
const { ctx } = makeContext(clock);
ctx.__init(true);

const WEB = path.join(__dirname, '..', 'web');
const scripts = ['js/icons.js', 'js/core.js', 'js/app.js', 'js/art.js', 'js/docs.js', 'js/employee.js', 'js/admin.js', 'js/reports.js', 'js/insights.js', 'js/pickup.js', 'js/admin-pickup.js', 'js/close.js', 'js/books-pro.js', 'js/help.js', 'js/entry.js', 'js/emp-extra.js'].map(f => fs.readFileSync(path.join(WEB, f), 'utf8'));
let html = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8').replace(/<script src=[^>]+><\/script>/g, '').replace(/<link[^>]+>/g, '');
html = html.replace('</body>', () => '<script>window.APP_CONFIG={API_URL:"https://x/exec"}</script>' + scripts.map(s => '<script>' + s.replace(/<\/script>/g, '<\\/script>') + '</script>').join('') + '</body>');

const errors = [], prints = [];
const dom = new JSDOM(html, {
  url: 'https://we-books.test/', runScripts: 'dangerously', pretendToBeVisual: true,
  beforeParse(w) {
    w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {} });
    w.CSS = { escape: s => String(s).replace(/[^\w-]/g, c => '\\' + c) };
    w.scrollTo = () => {};
    w.open = () => { const d = new JSDOM('<!doctype html><html><head></head><body></body></html>').window; d.print = () => prints.push(d.document.body.textContent.slice(0, 60)); d.focus = () => {}; return d; };
    w.URL.createObjectURL = () => 'blob:'; w.URL.revokeObjectURL = () => {};
    w.HTMLAnchorElement.prototype.click = function () {};
    w.fetch = (url, opt) => !opt ? Promise.resolve({ json: () => Promise.resolve({ success: true, jobs: { SYNC_MEMBERS: { ok: true, last: "2026-11-12T00:00:00Z" } } }) }) : new Promise(res => setTimeout(() => { const t = ctx.__doPost({ postData: { contents: opt.body } }); res({ text: () => Promise.resolve(t) }); }, 1));
    w.addEventListener('error', ev => errors.push(ev.error || ev.message));
    w.console.error = (...a) => errors.push(a.join(' '));
  }
});
const w = dom.window, d = w.document;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const settle = async () => { for (let i = 0; i < 40; i++) { await sleep(8); if (d.getElementById('topProgress') && d.getElementById('topProgress').classList.contains('hidden')) break; } await sleep(15); };
const click = async (sel, root) => { const el = (root || d).querySelector(sel); if (!el) throw new Error('missing element: ' + sel); el.dispatchEvent(new w.MouseEvent('click', { bubbles: true })); await settle(); return el; };
const go = async h => { w.location.hash = h; await sleep(5); await settle(); };
const dialog = () => [...d.querySelectorAll('[role=dialog]')].pop();
const fill = (name, v) => { const f = dialog().querySelector(`[name="${name}"]`); if (!f) throw new Error('no field ' + name); f.value = v; f.dispatchEvent(new w.Event('input', { bubbles: true })); };
const ok = async () => { const b = dialog() && dialog().querySelector('[data-ok]'); if (!b) throw new Error('no dialog ok button'); b.dispatchEvent(new w.MouseEvent('click', { bubbles: true })); await settle(); await settle(); };
const closeAll = async () => { while (dialog()) { dialog().parentNode.querySelector('[data-bd]').dispatchEvent(new w.MouseEvent('click', { bubbles: true })); await settle(); } };
const view = () => d.getElementById('view').textContent;
const toasts = () => [...d.querySelectorAll('#toasts > div')].map(t => t.textContent.trim());
const expectNoErrorToasts = tag => { const bad = [...d.querySelectorAll('#toasts > div.bg-rose-600')].map(t => t.textContent.trim()); if (bad.length) throw new Error(tag + ' error toast: ' + bad.join(' | ')); };
const check = (cond, msg) => { if (!cond) throw new Error('CHECK FAILED: ' + msg); console.log('  ✓ ' + msg); };

(async () => {
  await settle();
  check(d.getElementById('fEmp'), 'login screen rendered');

  // بوابة الدخول: اختيار الفئة ثم تسجيل زائر
  check(d.getElementById('lgPick') && d.querySelectorAll('#lgPick [data-act="entryPick"]').length === 4 && !d.getElementById('fEmp').classList.contains('hidden'), 'entry: employee form + 4 category tabs');
  await click('[data-act="entryPick"][data-id="guest"]'); check(d.querySelector('[data-act="entryReg"]'), 'guest form');
  await click('[data-act="entryReg"]'); check(d.getElementById('fReg'), 'inline register form');
  d.getElementById('regName').value = 'سامي علي حسن'; d.getElementById('regNat').value = '29001011234567'; d.getElementById('regMob').value = '01099887766';
  d.getElementById('fReg').dispatchEvent(new w.Event('submit', { cancelable: true })); await settle(); await settle(); await sleep(900);
  check(w.location.hash.startsWith('#/e/') && /7000001/.test(d.body.textContent), 'guest registered + member id shown');
  d.querySelectorAll('[data-close]').forEach(b => b.click()); await settle();
  await w.eval('logout')(false); await settle(); await settle();
  w.eval('Shell').loginTab = 'emp'; w.eval('Shell').renderLogin(); await settle();
  // دخول ببيانات خاطئة ← نافذة «مش قادر تدخل؟»
  d.getElementById('lgEmp').value = '1001'; d.getElementById('lgNat').value = '7319'; d.getElementById('lgMob').value = '01000000000';
  d.getElementById('fEmp').dispatchEvent(new w.Event('submit', { cancelable: true })); await settle(); await settle();
  { const wa = d.querySelector('#lgTrouble .lg-wa');
    check(wa && /wa\.me\/201550100025\?text=/.test(wa.href) && d.querySelector('#lgNat').closest('.f').classList.contains('bad') && d.querySelector('#lgMob').closest('.f').classList.contains('bad') && !d.querySelector('#lgEmp').closest('.f').classList.contains('bad'), 'login trouble: exact fields + WhatsApp');
    check(!/7319/.test(decodeURIComponent(wa.href)), 'WhatsApp text has no national-id digits'); }
  d.querySelector('[data-close]') && d.querySelectorAll('[data-close]').forEach(b => b.click()); await settle();
  check(d.querySelector('[data-act="faq"]'), 'faq link on login');

  // ------------------------------------------------ الموظف
  d.getElementById('lgEmp').value = '1001'; d.getElementById('lgNat').value = '4512'; d.getElementById('lgMob').value = '01012345678';
  d.getElementById('fEmp').dispatchEvent(new w.Event('submit', { cancelable: true })); await settle(); await settle();
  check(w.location.hash === '#/e/home' && /الخير/.test(view()), 'employee home');
  check(d.querySelector('[data-act="kidsEdit"]'), 'kids invite on home');
  await click('[data-act="kidsEdit"]'); await click('[data-act="kdConfirmName"]', dialog()); await click('[data-act="kdStage"][data-id="المرحلة الابتدائية"]', dialog()); await click('[data-act="kdGrade"][data-id="4 ابتدائي"]', dialog()); await click('[data-act="kdType"][data-id="لغات"]', dialog());
  await click('[data-act="kdSave"]', dialog()); await settle(); await sleep(450); await settle();
  check(w.eval('APP').emp.employee.kids.length === 1 && w.eval('Emp').filter.grade === '4 ابتدائي', 'kids saved and opened');
  expectNoErrorToasts('save kids');
  check(w.eval("APP.emp.books.find(b=>b.Book_ID==='BK-101').Grade") === '4 ابتدائي', 'legacy grade mapped to catalog label');
  check(w.eval("typeOk({School_Types:''},'حكومي') && !typeOk({School_Types:'لغات'},'حكومي')"), 'unclassified books visible and incompatible schools excluded');
  w.eval('Emp').filter.grade = ''; w.eval('Emp').filter.type = ''; await go('/e/books'); w.eval('Shell').rerender(); await settle();
  check(d.querySelector('#bookGrid [data-act="gbOpen"]') && !d.querySelector('#bookGrid [data-act="fGrade"]'), 'booking by grade via questions (no fixed grade cards)');
  { const g = w.eval('APP').emp.books.find(b => b.Book_ID === 'BK-101').Grade; w.eval('ACTIONS').fGrade(g); await settle(); }
  check(/تحجز الآن لـ|بتحجز دلوقتي لـ/.test(view()), 'pinned «booking now for» bar for grade booking'); await click('[data-act="bookMode"][data-id="manual"]');
  check(d.querySelectorAll('#bookGrid article').length >= 1 && /الصف|رياض|تأسيس/.test(view()), 'grade books with clear title');
  check(d.querySelectorAll('[data-act="bookMode"][data-id="manual"]').length === 1 && d.querySelectorAll('[data-act="bagOpen"]').length === 1, 'booking methods shown once as a compact pill bar (no repeated choices)');
  // (لم يعد هناك زر «تغيير الطريقة» — شريط الطرق ظاهر دائماً)
  await click('[data-act="bagOpen"]'); check(dialog() && /الشنطة/.test(dialog().textContent), 'bag sheet opened');
  { const before = Object.keys(w.eval('APP').cart).length; await click('[data-act="bagPick"]', dialog()); await click('[data-act="bagAdd"]', dialog()); await settle(); check(Object.keys(w.eval('APP').cart).length > before, 'bag added to cart'); w.eval('APP').cart = {}; w.eval('refreshCartViews')(); }
  {
    const emp = w.eval('APP').emp, original = emp.books, filter = w.eval('Emp').filter;
    const sample = original.find(b => b.Book_ID === 'BK-101');
    emp.books = Array.from({ length: 125 }, (_, i) => ({ ...sample, Book_ID: 'EX-' + i, Book_Name: 'أَساسيات العلوم' }));
    filter.q = 'العلوم اساسيات';
    w.eval('renderBookGrid')();
    const cards = () => d.querySelectorAll('#bookGrid article').length;
    check(cards() === 24, 'Arabic search ignores word order and diacritics');
    for (let i = 0; i < 5; i++) d.querySelector('#bookGrid > div:last-child > button').click();
    check(cards() === 125 && !d.querySelector('#bookGrid > div:last-child > button'), 'all results reachable beyond 120');
    filter.q = 'EX-١٢٤';
    w.eval('renderBookGrid')();
    check(cards() === 1, 'Arabic digits in book code');
    emp.books = original;
  }
  w.eval('Emp').filter.q = 'BK'; w.eval('Emp').filter.grade = ''; w.eval('renderBookGrid')();
  check(d.querySelectorAll('#bookGrid article').length >= 5, 'search shows books across grades');
  await click('[data-act="cartInc"][data-id="BK-101"]');
  await click('[data-act="cartInc"][data-id="BK-201"]');
  // الحجز لقريب
  await click('[data-act="addRel"]');
  { const i = dialog().querySelector('#kdName'); i.value = 'أحمد'; i.dispatchEvent(new w.Event('input', { bubbles: true })); }
  await click('[data-act="kdConfirmName"]', dialog()); await click('[data-act="kdStage"][data-id="المرحلة الابتدائية"]', dialog()); await click('[data-act="kdGrade"][data-id="4 ابتدائي"]', dialog());
  await click('[data-act="kdSave"]', dialog()); await settle(); await sleep(450); await settle();
  check(w.eval('Emp').ben === 'أحمد — ابن أخ', 'relative profile selected as beneficiary');
  w.eval('Emp').filter.q = 'BK'; w.eval('Emp').filter.grade = ''; w.eval('Emp').filter.type = ''; w.eval('renderBookGrid')();
  await click('[data-act="cartInc"][data-id="BK-101"]');
  check(Object.keys(w.eval('APP').cart).some(k => k === 'BK-101|أحمد — ابن أخ'), 'relative line in cart');
  check(/BK-101|سلاح/.test(d.querySelector('.cart-body').textContent), 'cart updated');
  await click('[data-act="openCart"]');
  check(dialog() && /سلة الكتب/.test(dialog().textContent), 'cart sheet opened');
  check(!dialog().querySelector('[data-act="planMethod"]') && dialog().querySelector('[data-act="cartStep"][data-id="pay"]'), 'cart step 1: list only, no payment');
  await click('[data-act="cartStep"][data-id="pay"]', dialog());
  check(!/مقدم/.test(dialog().textContent) && /القسط الثاني/.test(dialog().textContent), 'two payments, no down payment');
  await click('[data-act="planDownType"][data-id="FIRST_FIXED"]', dialog());
  { const f = dialog().querySelector('#planDown'), btn = () => dialog().querySelector('[data-act="submitRes"]'); check(+f.value > 0, 'first installment prefilled');
    f.value = '999999'; f.dispatchEvent(new w.Event('input', { bubbles: true })); check(btn().disabled && /أقل من الإجمالي/.test(dialog().textContent), 'first >= total blocked');
    f.value = '30'; f.dispatchEvent(new w.Event('input', { bubbles: true })); check(!btn().disabled, 'valid first enables confirm'); }
  check(dialog().querySelector('[data-act="cartLater"]') && dialog().querySelector('[data-act="cartDelete"]'), 'cart step 2: pay + confirm/save/delete');
  await click('[data-act="submitRes"]', dialog());
  check(/حجزك اتسجل|تم تسجيل حجزك/.test(d.body.textContent), 'reservation saved with success dialog');
  expectNoErrorToasts('reservation');
  await closeAll();
  // زيادة كتاب محجوز: سؤال في كل طرق الحجز + تنبيه في السلة + رجوع لنسخة واحدة
  {
    const key = Object.keys(w.eval('APP').cart).find(k => k.startsWith('BK-101')), bid = key.split('|')[0], ben = key.split('|')[1] || '', cart = () => w.eval('APP').cart, E = w.eval('Emp'), BAGv = w.eval('BAG');
    check(cart()[key] === 1 && !w.eval('dupBoxHTML()'), 'no duplicate notice for single copies');
    const oldBen = E.ben; E.ben = ben; E._dupOk = {};
    const row = () => { BAGv.rows = [w.eval('bagRow')('x', [E.bookMap()[bid]], { [bid]: 1 })]; return BAGv.rows[0]; };
    let r = row(); w.eval('ACTIONS').bagQty(`0|${bid}|1`); await settle();
    check(dialog() && /حجزته قبل كده/.test(dialog().textContent) && r.sel[bid] === 1, 'bag asks before adding a booked copy');
    await closeAll(); await settle(); check(r.sel[bid] === 1, 'declined: bag count unchanged');
    r = row(); w.eval('ACTIONS').bagQty(`0|${bid}|1`); await settle(); await ok(); await settle();
    check(r.sel[bid] === 2, 'accepted: bag count increased');
    w.eval('ACTIONS').cartInc(key); await settle(); check(cart()[key] === 2, 'asked once per book');
    check(/نسخة واحدة/.test(w.eval('dupBoxHTML()')), 'duplicate notice before confirming');
    w.eval('ACTIONS').dupOne('*'); await settle(); check(cart()[key] === 1 && !w.eval('dupBoxHTML()'), 'back to one copy');
    E.ben = oldBen; BAGv.rows = []; E.resetCart(); await closeAll();
    const m = w.eval('Doc').mergeLines([{ code: 'A', ben: 'س', req: 1, alloc: 1, deliv: 1, ret: 0, price: 10, cover: 12 }, { code: 'A', ben: 'س', req: 2, alloc: 0, deliv: 0, ret: 0, price: 10, cover: 12 }, { code: 'A', ben: 'ص', req: 1, alloc: 1, deliv: 0, ret: 0, price: 10, cover: 12 }, { code: 'A', ben: 'س', req: 1, alloc: 1, deliv: 0, ret: 0, price: 11, cover: 12 }]);
    check(m.length === 3 && m[0].req === 3 && m[0].alloc === 1 && m[0].deliv === 1, 'invoice merges same book/member/price only');
  }
  for (const r of ['/e/orders', '/e/pay', '/e/me', '/e/home']) { await go(r); check(view().length > 50, 'employee page ' + r); }
  await go('/e/orders'); check(/التوفير المتوقع|وفّرت/.test(view()), 'savings card');
  check(/إدارة طلبي/.test(view()) && d.querySelector('[data-act="empCancel"]'), 'manage order on orders');
  await go('/e/home'); check(view().length > 50, 'home renders (manage order now lives in «حجوزاتي»)');
  {
    const emp = w.eval('APP').emp, original = emp.announcements;
    const items = w.eval('Emp.activeItems()'), saved = items.map(i => [i.Allocated_Qty, i.Delivered_Qty]);
    items.forEach(i => { i.Allocated_Qty = i.Delivered_Qty = i.Requested_Qty; });
    emp.announcements = [{ title: 'تنبيه', tone: 'warning' }];
    w.eval('Shell').rerender();
    check(d.querySelector('details[data-ann-wrap][open]'), 'warnings expanded on home');
    const ready = [...d.querySelectorAll('.kpi')].find(k => k.textContent.includes('جاهز للتسليم'));
    check(ready && ready.querySelector('.kpi-val').textContent === String(w.eval('fmt(0)')), 'delivered books excluded from ready count');
    items.forEach((item, i) => { [item.Allocated_Qty, item.Delivered_Qty] = saved[i]; });
    emp.announcements = original;
  }
  await go('/e/pay'); check(/حسابك في كل المراحل/.test(view()) && /إيصالات السداد/.test(view()), 'pay page all phases');
  const breakdown = d.querySelector('section[aria-labelledby="payBreakdownTitle"]');
  check(breakdown && !breakdown.closest('details') && /متوسط الفرد/.test(breakdown.textContent)
    && !breakdown.querySelector('summary'), 'savings and individual costs always visible');
  await go('/e/me'); await click('[data-act="bigText"]'); check(d.documentElement.style.fontSize === '112%', 'big text on');
  await click('[data-act="bigText"]'); check(!d.documentElement.style.fontSize, 'big text off');
  w.eval('wzClear')(); await go('/e/wiz'); check(/أولادك/.test(view()) || /الحجز مغلق/.test(view()), 'booking wizard renders');
  if (w.eval('Emp.open()')) {
    const g0 = w.eval('APP.emp.books[0].Grade');
    w.eval(`WZ.temp=[{name:"",grade:${JSON.stringify(g0)},type:""}]; wzGo("member", wzMembers().length - 1);`); await settle();
    check(!!d.querySelector('[data-act="wzMode"][data-id="guided"]'), 'guided mode button shown');
    await click('[data-act="wzMode"][data-id="guided"]');
    await settle(); { const _v = view() + (dialog() ? dialog().textContent : ''); check(/خطة|ترتيب المواد|يلا نبدأ|المواد المتاحة|نبدأ بمادة/.test(_v), 'guided plan renders'); }
    await click('[data-act="wgStart"]');
    check(/مادة 1 من/.test(view()), 'guided subject 1 renders');
    if (d.querySelector('[data-act="wgPickAndNext"]')) await click('[data-act="wgPickAndNext"]');
    else { await click('[data-act="wgPick"]'); await click('[data-act="wgDoneSubj"]'); }
    check(/مادة 2 من|شنطة .* جاهزة|جاهزة/.test(view()), 'guided next subject or summary renders');
    if (d.querySelector('[data-act="wgSkipSubj"]')) await click('[data-act="wgSkipSubj"]');
    if (d.querySelector('[data-act="wgSummary"]')) await click('[data-act="wgSummary"]');
    check(/جاهزة/.test(view()) && !!d.querySelector('[data-act="wzNext"]'), 'guided summary renders');
    await click('[data-act="wzNext"]');
    check(w.eval('WZ.step') === 'afterMember', 'multiple beneficiaries keep the family transition');
    w.eval('WZ.sel=[]; WZ.i=0; wzFinishMember()');
    check(w.eval('WZ.step') === 'review' && d.querySelector('[data-act="wzPay"]'), 'single beneficiary moves directly to review');
    w.eval('APP.cart={}; wzClear(); refreshCartViews();');
  }
  await click('[data-act="userMenu"]'); await click('[data-act="logout"]', dialog()); await settle();
  check(d.getElementById('fEmp'), 'logged out');

  // ------------------------------------------------ الإدارة
  clock.now = new Date(2027, 0, 2, 9).getTime();
  await click('[data-act="loginTab"][data-id="adm"]');
  d.getElementById('lgUser').value = 'admin'; d.getElementById('lgPass').value = 'Admin@2026';
  d.getElementById('fAdm').dispatchEvent(new w.Event('submit', { cancelable: true })); await settle(); await sleep(450); await settle();
  check(dialog() && /تغيير كلمة المرور/.test(dialog().textContent), 'forced password change dialog');
  fill('old', 'Admin@2026'); fill('nw', 'Admin@2026x'); fill('nw2', 'Admin@2026x'); await ok();
  expectNoErrorToasts('change password');
  check(/لوحة القيادة/.test(d.getElementById('hdTitle').textContent), 'admin dashboard');

  for (const [stage, first] of Object.entries({ Draft: 'books', Open: 'res', Closed: 'po', Ordered: 'receive', Receiving: 'alloc', Delivering: 'dday', Completed: 'reports' })) {
    const tiles = d.createElement('div');
    tiles.innerHTML = w.eval('dashQuickActions')(stage);
    check(tiles.querySelector('a').getAttribute('href') === '#/a/' + first, 'dashboard priority ' + stage);
  }
  const routes = ['dash', 'res', 'books', 'phases', 'suppliers', 'employees', 'settings', 'po', 'receive', 'alloc', 'delivery', 'collect', 'cash', 'supplier', 'expenses', 'reports', 'audit'];
  for (const r of routes) { await go('/a/' + r); check(view().length > 40 && !/تعذر عرض الصفحة/.test(view()), 'admin page ' + r); }

  await go('/a/settings');
  check(d.querySelectorAll('#settingGroups details').length >= 4 && !d.querySelector('#settingGroups details[open]'), 'settings grouped and collapsed');
  w.eval('ACTIONS').settingsQuery('الخصم');
  check(d.querySelector('#settingGroups details[open] [data-id="UNIFIED_EMP_DISCOUNT_PCT"]'), 'matching settings expanded');
  w.eval('ACTIONS').settingsQuery('');
  await go('/a/books');
  check(d.querySelector('details:not([open]) [data-act="resetTermPrices"]'), 'term reset separate from daily controls');

  // الحجوزات: تعديل حجز موظف من الإدارة
  check(w.eval('APP').adm.resItems.some(i => i.Emp_ID === '1001' && i.Beneficiary === 'أحمد — ابن أخ'), 'relative reservation stored');
  await go('/a/res'); check(/أحمد — ابن أخ/.test(view()), 'reservations page shows relative');
  await click('[data-act="resEdit"][data-id="1001"]');
  await settle();
  check(w.eval("APP.user._proxy && WZ.step==='review'") && d.querySelector('#wb-proxy'),'member review opens in proxy mode');
  w.eval('APP.cart["BK-102|"]=1; Emp.dirty=true');
  await w.eval("ACTIONS.submitRes()");await settle();
  check(w.eval('Emp.activeItems().some(i=>i.Book_ID==="BK-102" && +i.Requested_Qty===1)'),"proxy saved member cart");
  await closeAll();await click('[data-act="proxyExit"]');await settle();
  expectNoErrorToasts('admin edit reservation');
  check(w.eval('APP').adm.resItems.some(i => i.Emp_ID === '1001' && i.Book_ID === 'BK-102' && i.Requested_Qty === 1), 'admin edited reservation saved');
  // ملف الموظف
  await go('/a/employees'); await click('[data-act="empProfile"][data-id="1001"]');
  check(/الحجوزات/.test(dialog().textContent) && /أحمد — ابن أخ/.test(dialog().textContent), 'employee profile shows reservations');
  for (const t of ['inv', 'inst', 'pay', 'info', 'log']) { await click(`[data-act="epTab"][data-id="${t}"]`, dialog()); check(dialog().querySelector('#epBody').textContent.length > 20, 'profile tab ' + t); }
  await closeAll();
  await go('/a/audit'); await settle(); check(d.querySelectorAll('#audList li').length > 1, 'audit page lists changes');
  // التسعير الجماعي
  await go('/a/books'); await click('[data-act="bulkPrice"]');
  const pb = w.eval('APP').adm.books.find(b => b.Book_Status === 'Pricing') || w.eval('APP').adm.books[0];
  const ta = dialog().querySelector('[data-input="bpTxt"]'); ta.value = pb.Book_ID + '\t١٥٠\t20\nXX-1\t10'; ta.dispatchEvent(new w.Event('input', { bubbles: true }));
  await click('[data-act="bpPreview"]'); await settle();
  check(/سيُتاح للحجز|تحديث سعر/.test(dialog().textContent) && /كود غير موجود/.test(dialog().textContent), 'bulk price preview shows ok and errors');
  await click('[data-act="bpApply"]'); await settle(); await ok(); await settle();
  check(w.eval('APP').adm.books.find(b => b.Book_ID === pb.Book_ID).Cover_Price === 150, 'bulk price applied');
  await closeAll();
  // الحاجزون لكتاب
  await go('/a/books'); await click('[data-act="bookRes"][data-id="BK-101"]');
  check(/ملف الكتاب/.test(dialog().textContent) && /الحاجزون حسب وقت الحجز/.test(dialog().textContent) && dialog().querySelectorAll('ol li').length >= 1, 'book file lists reservers by priority');
  await click('[data-act="bookResList"][data-id="BK-101"]');
  check(/الحاجزون/.test(dialog().textContent) && dialog().querySelectorAll('#bookResList li').length >= 1, 'book reservers dialog lists employees');
  await click('[data-close]', dialog()); await settle();
  // كتاب جديد عبر النموذج
  await go('/a/books'); await click('[data-act="bookForm"]');
  fill('grade', '5 ابتدائي'); fill('schoolTypes', 'حكومي،لغات'); fill('publisher', 'الأضواء'); fill('subject', 'علوم'); fill('bookPart', 'شرح'); fill('coverPrice', '200'); fill('supplierDiscountPct', '30');
  check(/سعر الموظف/.test(dialog().textContent), 'live price preview');
  await ok(); expectNoErrorToasts('save book');
  check(w.eval('APP').adm.books.some(b => b.Book_ID === 'P5-001' && b.Book_Name === 'الأضواء — علوم (شرح)' && b.Stage === 'المرحلة الابتدائية'), 'book saved with generated code');
  // كتاب بلا سعر ← جاري التسعير
  await click('[data-act="bookForm"]');
  fill('grade', '1 ثانوي'); fill('schoolTypes', 'أزهر'); fill('publisher', 'المرشد'); fill('subject', 'تفسير');
  await ok(); expectNoErrorToasts('save unpriced book');
  check(w.eval('APP').adm.books.some(b => b.Book_ID === 'S1-001' && b.Book_Status === 'Pricing'), 'unpriced book saved as Pricing');
  // إضافة سلسلة متكاملة عبر النموذج الذكي واختيار المرحلة الابتدائية كاملة (1 إلى 6 ابتدائي)
  await click('[data-act="bookForm"]');
  dialog().querySelector('[data-quick-series="المرحلة الابتدائية"]').click(); await settle();
  fill('schoolTypes', 'حكومي'); fill('publisher', 'سلاح التلميذ'); fill('subject', 'دراسات'); fill('bookPart', 'شرح'); fill('coverPrice', '140'); fill('supplierDiscountPct', '20');
  await ok(); expectNoErrorToasts('save full primary series via UI');
  check(['P1', 'P2', 'P3', 'P4', 'P5', 'P6'].every(c => w.eval('APP').adm.books.some(b => b.Book_ID.startsWith(c + '-') && b.Publisher === 'سلاح التلميذ' && b.Subject === 'دراسات')), '6-grade primary series saved via UI without grade error');
  // نافذة إدارة قوائم الكتالوج التفاعلية بدون فصلات
  await click('[data-act="catalogMgr"]');
  check(/إدارة قوائم الكتالوج/.test(dialog().textContent), 'catalog manager modal opened');
  await closeAll();
  // التعديل الفوري للأسعار داخل الجدول (Inline Price Editing)
  await go('/a/books');
  await click('[data-act="bkQuickRow"][data-id="P5-001"]');
  const inlineCov = d.querySelector('[data-bk-inline="P5-001"][data-f="coverPrice"]');
  check(inlineCov, 'inline price input rendered inside table cell');
  inlineCov.value = '220'; inlineCov.dispatchEvent(new w.Event('input', { bubbles: true }));
  await click('[data-act="bkSaveRow"][data-id="P5-001"]'); await settle();
  expectNoErrorToasts('inline row price save');
  check(w.eval('APP').adm.books.find(b => b.Book_ID === 'P5-001').Cover_Price === 220, 'inline row price saved');
  // لوحة الإدخال السريع أعلى الجدول (Quick Entry Bar)
  await click('[data-act="toggleQuickEntry"]');
  const qBar = d.getElementById('quickBookPanel');
  check(qBar, 'quick entry bar opened above table');
  await click('[data-act="toggleQuickEntry"]');
  // الشريط الجانبي القابل للطي + أزرار الأيقونات المختصرة (.act-ic) والعمود اللاصق (.col-act)
  check(!d.getElementById('appShell').classList.contains('side-collapsed'), 'sidebar initially expanded');
  await click('#sideToggleBtn');
  check(d.getElementById('appShell').classList.contains('side-collapsed'), 'sidebar collapsed via toggleSide');
  await click('#hdSideToggle');
  check(!d.getElementById('appShell').classList.contains('side-collapsed'), 'sidebar re-expanded via header toggle');
  check(d.querySelectorAll('#booksList .act-ic').length >= 3 && d.querySelector('#booksList .col-act'), 'icon-only action buttons (.act-ic) and sticky action column (.col-act) rendered');

  // فحص ترتيب عرض الكتب في الجدول: الناشر ثم المادة ثم الصف ثم الكود
  const renderedBookIds = Array.from(d.querySelectorAll('#booksList tbody tr[data-id]')).map(tr => tr.dataset.id);
  const admBooks = w.eval('APP').adm.books;
  const renderedSorted = renderedBookIds.every((id, idx) => {
    if (idx === 0) return true;
    const prev = admBooks.find(b => b.Book_ID === renderedBookIds[idx - 1]);
    const curr = admBooks.find(b => b.Book_ID === id);
    if (!prev || !curr) return true;
    return w.eval('bookSortComparator')(prev, curr, w.eval('APP').adm.catalog) <= 0;
  });
  check(renderedSorted, 'books table rendered in strict Publisher -> Subject -> Grade -> Code order');

  // فحص الفلاتر الذكية والمتتالية وترتيب الشهرة (Cascading Smart Filters & Popularity Sorting)
  const selPub = d.querySelector('select[data-k="pub"]');
  check(selPub, 'publisher dropdown rendered');
  const allPubOpts = Array.from(d.querySelectorAll('select[data-k="pub"] option')).map(o => o.value).filter(Boolean);
  const moasserIdx = allPubOpts.indexOf('المعاصر'), adwaIdx = allPubOpts.indexOf('الأضواء'), selahIdx = allPubOpts.indexOf('سلاح التلميذ');
  if (moasserIdx >= 0 && adwaIdx >= 0 && selahIdx >= 0) {
    check(moasserIdx < adwaIdx && adwaIdx < selahIdx, 'publishers sorted by popularity: المعاصر -> الأضواء -> سلاح التلميذ');
  }

  selPub.value = 'الأضواء'; selPub.dispatchEvent(new w.Event('change', { bubbles: true })); await settle();
  const adwaSubOpts = Array.from(d.querySelectorAll('select[data-k="sub"] option')).map(o => o.value).filter(Boolean);
  const adwaBooks = admBooks.filter(b => b.Publisher === 'الأضواء');
  const actualSubs = [...new Set(adwaBooks.map(b => b.Subject))];
  check(adwaSubOpts.length === actualSubs.length && actualSubs.every(s => adwaSubOpts.includes(s)), 'subject dropdown cascades and shows only subjects published by selected publisher');

  // فحص الاختيار المتعدد (Multi-Select) واتجاه الكتابة RTL
  await click('[data-act="bkClearF"]'); await settle();
  await click('[data-act="bkMsTrigger"][data-id="pub"]'); await settle();
  const pubSearchInp = d.querySelector('[data-input="bkMsSearch"][data-id="pub"]');
  if (pubSearchInp) {
    check(pubSearchInp.getAttribute('dir') === 'rtl', 'dropdown search input text direction is RTL');
  }
  await click('[data-act="bkMsToggle"][data-id="pub|الأضواء"]'); await settle();
  await click('[data-act="bkMsToggle"][data-id="pub|سلاح التلميذ"]'); await settle();
  const multiPubF = w.eval('Q.bookF.pub');
  check(Array.isArray(multiPubF) && multiPubF.includes('الأضواء') && multiPubF.includes('سلاح التلميذ'), 'multi-select enabled for publishers');
  const multiBooks = w.eval('filteredBooksList')();
  check(multiBooks.length > 0 && multiBooks.every(b => b.Publisher === 'الأضواء' || b.Publisher === 'سلاح التلميذ'), 'multi-select filters books table by multiple chosen publishers');

  // مسح الفلاتر
  await click('[data-act="bkClearF"]'); await settle();
  const resetPubOpts = Array.from(d.querySelectorAll('select[data-k="pub"] option')).map(o => o.value).filter(Boolean);
  check(resetPubOpts.length === new Set(admBooks.map(b => b.Publisher).filter(Boolean)).size, 'all publishers restored on filter clear');

  // فحص إمكانية حذف وتعديل الكتب ودور النشر والمواد
  const bookDelBtns = d.querySelectorAll('[data-act="bookDel"]');
  check(bookDelBtns.length > 0, 'book delete/discontinue action button is available in books table');
  w.eval('ACTIONS.catalogMgr("publishers")'); await settle();
  const cmEditBtn = d.querySelector('[data-act="cmEditItem"]');
  const cmDelBtn = d.querySelector('[data-act="cmDelItem"]');
  check(cmEditBtn && cmDelBtn, 'catalog manager provides edit and delete action buttons for publishers and subjects');
  await closeAll();

  // فحص تبويبات قسم الكتب المطوّر: قوائم الأسعار التاريخية + المراحل والصفوف والشُّعب
  await click('[data-act="bkTab"][data-id="pricing"]'); await settle();
  check(/قوائم الأسعار التاريخية/.test(view()), 'books pricing history tab rendered');
  await click('[data-act="bkTab"][data-id="tracks"]'); await settle();
  check(/سجل شُعب وتخصصات/.test(view()), 'books dynamic stages & tracks tab rendered');
  await click('[data-act="bkTab"][data-id="catalog"]'); await settle();
  check(d.querySelectorAll('table tbody tr').length > 0, 'books catalog tab restored');

  // دورة التوريد
  await go('/a/po'); await click('[data-act="freezePO"]'); await ok(); expectNoErrorToasts('freeze');
  // تعديل حجز بعد التجميد ← تنبيه بالفرق
  check(!/تغيّرت الحجوزات بعد/.test(view()), 'no drift right after freeze');
  await w.eval('ACTIONS.resEdit("1003")'); await settle();
  check(w.eval('APP.user._proxy && Emp.open()'),"admin post-freeze member view");
  await click('[data-act="proxyExit"]');await settle();
  w.eval('ACTIONS.resEditQuick("1003")'); await settle(); w.eval('Ed.s.lines["BK-302|"] = (Ed.s.lines["BK-302|"] || 0) + 1');
  await click('[data-act="edSave"]', dialog()); await settle(); expectNoErrorToasts('edit after freeze');
  await go('/a/po'); check(/تغيّرت الحجوزات بعد تجميد طلب التوريد/.test(view()), 'PO page shows drift after late edit');
  await go('/a/dash'); check(/تغيّرت الحجوزات بعد طلب التوريد/.test(d.querySelector('[data-dashboard-alerts]').textContent), 'dashboard alert for late edit');
  check(w.eval('APP').adm.poSnapshots.length > 0, 'PO frozen');
  await go('/a/receive');
  check(d.getElementById('siVol') && d.getElementById('siVol').value === '3', 'receive defaults to 3% volume discount');
  check(d.querySelectorAll('[data-act="siVolPreset"]').length === 4, 'receive volume discount presets rendered');
  d.getElementById('siNo').value = 'INV-1';
  await click('[data-act="submitSI"]'); await ok(); expectNoErrorToasts('supplier invoice');
  check(w.eval('APP').adm.supInvHeaders.length === 1, 'supplier invoice recorded');
  await go('/a/alloc'); await click('[data-act="runAlloc"]'); await ok(); expectNoErrorToasts('allocation');
  check(w.eval('APP').adm.empInvoices.length > 0, 'employee invoice issued');

  // التحصيل ثم التسليم
  await go('/a/collect');
  const inv = w.eval('APP').adm.empInvoices[0];
  await click(`[data-act="collect"][data-id="${inv.Emp_Inv_ID}"]`);
  check(/تحصيل/.test(dialog().textContent), 'collect dialog');
  await ok(); expectNoErrorToasts('collect');
  check(w.eval('APP').adm.empPayments.length === 1, 'payment recorded');
  await go('/a/delivery'); await click('[data-act="deliver"][data-id="1001"]'); fill('by', 'الموظف نفسه'); await ok(); expectNoErrorToasts('deliver');
  check(w.eval('APP').adm.resItems.some(i => Number(i.Delivered_Qty) > 0), 'books delivered');

  // المصروفات ودفعة المكتبة
  await go('/a/expenses'); await click('[data-act="addExp"]'); fill('amount', '150'); fill('beneficiary', 'شركة نقل'); await ok(); expectNoErrorToasts('expense');
  await go('/a/supplier'); await click('[data-act="paySup"]'); fill('amount', '100'); fill('docRef', 'TR-1'); await ok(); expectNoErrorToasts('supplier payment');

  await go('/a/dday'); check(d.querySelector('[data-act="ddScan"]') && d.getElementById('ddLive'), 'dday scan + live');
  check(d.querySelector('#ddq').compareDocumentPosition(d.querySelector('#view .kpi')) & w.Node.DOCUMENT_POSITION_FOLLOWING, 'search before delivery metrics');
  await go('/a/slots'); await click('[data-act="slAuto"]'); await ok(); check(w.eval('SL').sc.slots.length === 3, 'slots auto');
  await click('[data-act="slSave"]'); await settle(); await settle(); expectNoErrorToasts('slots save');
  check(/slots/.test(w.eval('APP').adm.settingsMap.PICKUP_SCHEDULE || '') || (w.eval('APP').adm.settingsMap.PICKUP_SCHEDULE || '').length > 10, 'schedule saved');
  await go('/a/ask'); check(d.getElementById('askBody'), 'ask page');
  for (const st of ['none', 'down', 'ready', 'owes', 'rel']) { w.eval('ASK').st = st; w.eval('Shell').rerender(); await settle(); check(d.getElementById('askBody'), 'ask ' + st); }
  await go('/a/close'); await settle(); await settle(); check(/قائمة الإغلاق/.test(view()), 'close page');
  await click('[data-act="clArchive"]'); expectNoErrorToasts('archive');
  // نظرة المدير: الشريط اليومي والجاهزية وفجوة التوريد ومتابعة الأعضاء
  await go('/a/dash'); check(/حجوزات جديدة اليوم/.test(d.getElementById('view').textContent), 'today strip');
  await go('/a/gap'); check(/فجوة التوريد/.test(d.getElementById('view').textContent) && d.querySelector('#gapList'), 'gap page');
  await click('[data-act="gapF"][data-id="short"]'); check(d.querySelector('#gapList'), 'gap filter');
  await go('/a/people'); check(/لم يحجزوا/.test(d.getElementById('view').textContent), 'people page');
  await click('[data-act="pplTab"][data-id="skip"]'); await settle(); await settle(); check(!d.querySelector('#pplBody .skeleton'), 'skipped tab loads');
  await go('/a/dash');
  await click('[data-act="booksTraining"]');
  await click('[data-scenario="partial"]'); await settle();
  for(let i=1;i<6;i++) await click('[data-next]');
  check(dialog().textContent.includes('فتح المرحلة الثانية'),'training finishes with carry');
  await click('[data-clear]'); await settle();
  const sample=w.eval('APP').adm.empInvoices[0];
  if(sample) {
    const verifyBooks=()=>w.eval("bookExceptions")(w.eval("APP").adm,sample.Phase_ID);
    const baseline=verifyBooks();
    check(!baseline.length,"no false differences");
    const value=sample.Net_Final_Invoice_Amount;
    sample.Net_Final_Invoice_Amount=Number(value)+1;
    check(verifyBooks().length===baseline.length+1,"invoice drift detected");
    sample.Net_Final_Invoice_Amount=value;
  }
  const lines = w.eval('APP').adm.resItems;
  const delivered = lines.map(x=>x.Delivered_Qty);
  lines.forEach(x=>x.Delivered_Qty=0);
  check(w.eval('impactData().copies')===0,'no copies delivered before delivery');
  lines.forEach((x,i)=>x.Delivered_Qty=delivered[i]);
  // كل التقارير
  await go('/a/reports');
  for (const r of ['R00', 'R17', 'R18', 'R15', 'R16', 'R14', 'R01', 'R02', 'R03', 'R04', 'R05', 'R06', 'R07', 'R08', 'R09', 'R10', 'R11', 'R12', 'R13']) {
    w.eval('Rep').sel = r; w.eval('Shell').rerender(); await settle(); await settle();
    const a = d.getElementById('repArea');
    check(a && a.innerHTML.length > 60 && !a.querySelector('.skeleton'), 'report ' + r);
  }
  await go('/a/collect'); await click('[data-act="phasePrint"]');
  const printForm=d.getElementById('phasePrint');
  const reg=w.eval("phaseRegister(APP.adm,APP.phaseId)");
  const issued=reg.filter(x=>x.inv);
  check(issued.length>0 && reg.every(r=>r.pending||Math.abs(r.requested+r.discount-r.cover)<.01),'register math');
  const search=printForm.elements.q;
  search.value=issued[0].inv; search.dispatchEvent(new w.Event("input",{bubbles:true}));
  check(dialog().querySelector('[data-bills]').textContent.includes('(1)'),"filtered invoice");
  await click('[data-bills]',dialog()); await settle();
  let fr=[...d.querySelectorAll('iframe')].pop();
  check(fr.srcdoc.includes(issued[0].inv) && (fr.srcdoc.match(/data-invoice=/g)||[]).length===1,"single matched invoice");
  fr.closest('.fixed').remove();
  await click('[data-reset]',dialog());await click('[data-list]',dialog());await settle();
  fr=[...d.querySelectorAll('iframe')].pop();
  check(fr.srcdoc.includes('إجمالي الكشف') && fr.srcdoc.includes('A4 landscape'),"printed register");
  fr.closest('.fixed').remove();await closeAll();
  await go('/a/reports'); await settle(); await click('[data-act="printRep"]'); await sleep(800);
  check(prints.length > 0, 'print opened');
  // المستندات الاحترافية
  const docOpen = async (act, id, re, tag) => { w.eval(`ACTIONS.${act}(${id ? JSON.stringify(id) : ''})`); await settle(); if (act === 'printPO') { await new Promise(r => setTimeout(r, 1700)); await settle(); } const f = [...d.querySelectorAll('iframe')].pop(); check(f && re.test(f.srcdoc || ''), 'document ' + tag); f.closest('.fixed').remove(); };
  await go('/a/po'); await docOpen('printPO', null, /رقم الطلبية/, 'purchase order');
  const anyInv = w.eval('APP').adm.empInvoices[0]; if (anyInv) await docOpen('printInvA', anyInv.Emp_Inv_ID, /فاتورة بيع كتب/, 'invoice');
  const anyRc = w.eval('APP').adm.empPayments[0]; if (anyRc) await docOpen('printRcpt', anyRc.Receipt_No, /إيصال/, 'receipt');
  const anyRes = w.eval('APP').adm.resHeaders.find(h => h.Phase_ID === w.eval('APP').phaseId); if (anyRes) await docOpen('printResA', anyRes.Emp_ID, /طلب حجز كتب/, 'reservation request');

  // الملفات المجمّعة: الحصر بلا قفل + كل الفواتير (نهائية ومبدئية)
  const phaseWas = JSON.stringify(w.eval('APP').adm.phases);
  const lastDoc = () => [...d.querySelectorAll('iframe')].pop(), dropDoc = () => lastDoc().closest('.fixed').remove(), secs = re => (lastDoc().srcdoc.match(re) || []).length;
  await go('/a/dday'); await click('[data-act="invBundle"]'); const bf = dialog().querySelector('form').elements;
  await click('[data-go]', dialog()); const want = w.eval("phaseRegister(APP.adm,APP.phaseId)").filter(x => x.inv).map(x => x.inv).filter(id => w.eval('invoiceData')(id).lines.some(l => Math.max(l.alloc, l.deliv) - l.ret > 0));
  check(want.length > 0 && secs(/data-invoice="EINV/g) === want.length && /كشف تسليم الكتب/.test(lastDoc().srcdoc) && lastDoc().closest('.fixed').querySelector('[data-png]').style.display === 'none', 'all invoices in one file'); dropDoc();
  bf.mode.value = 'prelim'; bf.mode.dispatchEvent(new w.Event('input', { bubbles: true })); bf.sheet.checked = false; await click('[data-go]', dialog());
  check(secs(/data-invoice="RES/g) > 0 && /فاتورة مبدئية/.test(lastDoc().srcdoc) && !/insta-slot" data-amt/.test(lastDoc().srcdoc), 'preliminary invoices'); dropDoc(); await closeAll();
  check(JSON.stringify(w.eval('APP').adm.phases) === phaseWas, 'bundles leave the phase untouched');

  await go('/a/alloc'); await click('[data-act="carry"]');
  check(dialog() && /مركز الترحيلات/.test(dialog().textContent), 'transfer centre'); await closeAll();

  // قوائم الجوال
  await click('[data-act="moreMenu"]'); check(/كل الأقسام/.test(dialog().textContent), 'more menu sheet'); await closeAll();
  await click('[data-act="pickPhase"]'); check(/اختر المرحلة/.test(dialog().textContent), 'phase picker'); await closeAll();

  await go('/a/settings');
  await w.eval('act')('SAVE_SETTING',{key:'RESET_LOCKED',value:true}); await settle();
  await click('[data-act="resetOps"]'); await ok();
  check(/لمرة واحدة/.test(dialog().textContent),'locked reset requires explicit approval');
  fill('confirm','تصفير بيانات التشغيل'); await ok(); await settle(); await settle();
  check(w.eval('APP').adm.phases.length===0 && w.eval('APP').adm.settingsMap.RESET_LOCKED,'reset clears phases and restores lock');

  console.log('\nlast toasts:\n' + toasts().slice(-6).join('\n'));
  if (errors.length) { console.error('JS ERRORS:', errors); process.exit(1); }
  console.log('\nWEB V3 SMOKE PASSED');
  process.exit(0);
})().catch(e => { console.error('FAILED:', e.message); console.error('toasts:', toasts()); if (errors.length) console.error('JS ERRORS:', errors); process.exit(1); });
