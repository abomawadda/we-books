// إخفاء الأسعار عن العضو حتى الفاتورة النهائية + تصفير أسعار تيرم
const assert = require('assert');
const { makeContext } = require('./sb-mock');

const clock = { now: new Date(2026, 10, 5, 9, 0, 0).getTime() };
const { ctx } = makeContext(clock);
const api = (a, p, t) => ctx.__api(a, p || {}, t);
let passed = 0;
const ok = (res, label) => { if (!res.success) { console.error('FAIL', label, res.message); process.exit(1); } passed++; return res; };
const fail = (res, label, re) => { if (res.success) { console.error('EXPECTED FAIL', label); process.exit(1); } if (re && !re.test(res.message)) { console.error('WRONG MSG', label, res.message); process.exit(1); } passed++; return res; };
const rows = name => ctx.__DB.getAllRecords(name);
const S = ctx.__S;

ok(ctx.__init(true), 'init');
const coord = ok(api('LOGIN_ADMIN', { username: 'coord', password: 'Coord@2026' }), 'coord').sessionToken;
const e1 = ok(api('LOGIN_EMPLOYEE', { empId: '1001', natIdLast4: '4512', mobile: '01012345678' }), 'emp1').sessionToken;
ctx.__DB.updateRecordByPK(S.PHASES, 'Phase_ID', 'PH-01', { Academic_Year: '2026/2027', Term: 'الترم الأول' });

// 1) إخفاء الأسعار: العضو لا يستلم أي سعر من الخادم
fail(api('SET_PHASE_PRICE_VISIBILITY', { phaseId: 'PH-01', hide: true }, e1), 'employee cannot hide');
ok(api('SET_PHASE_PRICE_VISIBILITY', { phaseId: 'PH-01', hide: true }, coord), 'hide prices');
let p = ok(api('GET_EMPLOYEE_PORTAL_DATA', { phaseId: 'PH-01' }, e1), 'portal hidden');
assert.strictEqual(p.pricesHidden, true);
assert.ok(p.books.length && p.books.every(b => !Number(b.Emp_Selling_Price) && !Number(b.Cover_Price) && b.Price_Hidden)); passed++;

const sv = ok(api('SUBMIT_OR_UPDATE_RESERVATION', { phaseId: 'PH-01', items: [{ bookId: 'BK-101', qty: 1 }], paymentMethod: 'INSTALLMENT', downPaymentType: 'PERCENTAGE', downPaymentInput: 0, installmentCount: 2 }, e1), 'reserve hidden (no min-down error)');
assert.strictEqual(sv.pricesHidden, true);
assert.ok(sv.reservationItems.every(i => i.Unit_Emp_Price === 0) && sv.reservationHeader.Total_Emp_Value === 0 && sv.installmentPlan.hidden); passed++;
// الخادم نفسه محتفظ بالسعر الحقيقي
assert.ok(Number(rows(S.RES_ITEMS).find(i => i.Emp_ID === '1001').Unit_Emp_Price) > 0); passed++;
p = ok(api('GET_EMPLOYEE_PORTAL_DATA', { phaseId: 'PH-01' }, e1), 'portal after reserve');
assert.ok(p.myReservationItems.every(i => !Number(i.Unit_Emp_Price))); assert.strictEqual(p.myInvoices.filter(v => v.Phase_ID === 'PH-01').length, 0); passed++;
// الإدارة (الحجز نيابةً) ترى الأسعار
assert.strictEqual(ok(api('ADMIN_EMP_PORTAL', { empId: '1001', phaseId: 'PH-01' }, coord), 'admin portal').pricesHidden, false); passed++;

// 2) الإصدار لا يتم والحجز مفتوح / قبل التوزيع
fail(api('REVEAL_PHASE_PRICES', { phaseId: 'PH-01' }, coord), 'reveal while open', /الحجز|التوزيع/);
ok(api('SET_PHASE_STATUS', { phaseId: 'PH-01', status: 'Closed' }, coord), 'close booking');
fail(api('REVEAL_PHASE_PRICES', { phaseId: 'PH-01' }, coord), 'reveal before alloc', /التوزيع/);
ok(api('GENERATE_PO_SNAPSHOT', { phaseId: 'PH-01' }, coord), 'freeze');
ok(api('SUBMIT_SUPPLIER_INVOICE', { supplierId: 'SUP-01', phaseId: 'PH-01', supplierInvoiceNo: 'INV-HIDE-1', items: [{ bookId: 'BK-101', receivedQty: 1, coverPrice: 150, discountPct: 20 }] }, coord), 'supply');
const allocRes = ok(api('RUN_ALLOCATION_ENGINE', { phaseId: 'PH-01' }, coord), 'alloc auto-reveals');
assert.strictEqual(allocRes.autoRevealed, true, 'prices auto-revealed when invoices issued');
p = ok(api('GET_EMPLOYEE_PORTAL_DATA', { phaseId: 'PH-01' }, e1), 'portal auto-revealed');
assert.strictEqual(p.pricesHidden, false);
assert.ok(p.revealedPhases && p.revealedPhases['PH-01'], 'revealedPhases populated');
assert.ok((p.announcements || []).some(a => a.id === 'REV-PH-01'), 'auto announcement posted');
assert.ok(p.myReservationItems.some(i => Number(i.Unit_Emp_Price) > 0)); passed++;
// مرونة الإدارة: إعادة إخفاء الأسعار ثم إظهارها في أي وقت
ok(api('SET_PHASE_PRICE_VISIBILITY', { phaseId: 'PH-01', hide: true }, coord), 'flex re-hide');
assert.strictEqual(ok(api('GET_EMPLOYEE_PORTAL_DATA', { phaseId: 'PH-01' }, e1), 're-hidden').pricesHidden, true); passed++;
ok(api('SET_PHASE_PRICE_VISIBILITY', { phaseId: 'PH-01', hide: false }, coord), 'flex re-show');
assert.strictEqual(ok(api('GET_EMPLOYEE_PORTAL_DATA', { phaseId: 'PH-01' }, e1), 're-shown').pricesHidden, false); passed++;

// 3) تصفير أسعار التيرم
fail(api('RESET_TERM_PRICES', { academicYear: '2026/2027', term: 'الترم الأول', confirm: 'لا' }, coord), 'reset needs confirm', /تصفير/);
fail(api('RESET_TERM_PRICES', { academicYear: '2026/2027', term: 'الترم الأول', confirm: 'تصفير' }, e1), 'employee cannot reset');
const r = ok(api('RESET_TERM_PRICES', { academicYear: '2026/2027', term: 'الترم الأول', confirm: 'تصفير' }, coord), 'reset term');
assert.ok(r.books > 0 && r.backupKey);
assert.ok(rows(S.BOOKS).filter(b => b.Book_Status !== 'Discontinued').every(b => b.Book_Status === 'Pricing' && !Number(b.Emp_Selling_Price))); passed++;
const bk = rows(S.SETTINGS).find(s => s.Setting_Key === r.backupKey);
assert.ok(bk && JSON.parse(bk.Setting_Value).books.some(b => Number(b.Emp_Selling_Price) > 0)); passed++;
const items = rows(S.RES_ITEMS).filter(i => i.Phase_ID === 'PH-01' && !(Number(i.Delivered_Qty) > 0));
assert.ok(items.every(i => !Number(i.Unit_Emp_Price))); passed++;
// إعادة التسعير تُطبَّق تلقائياً على الحجوزات
ok(api('BULK_PRICE_BOOKS', { rows: [{ bookId: 'BK-101', coverPrice: 200, supplierDiscountPct: 20 }] }, coord), 'reprice after reset');
assert.ok(Number(rows(S.RES_ITEMS).find(i => i.Book_ID === 'BK-101' && i.Phase_ID === 'PH-01').Unit_Emp_Price) > 0); passed++;

console.log('\nPRICE VISIBILITY / RESET PASSED:', passed, 'checks');
