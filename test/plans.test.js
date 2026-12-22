// التقسيط دفعتان بلا مقدم · إضافة المرحلة الجديدة على القسط المتبقي · استثناء المدير · التحصيل على حساب العضو كله
const assert = require('assert');
const { makeContext } = require('./sb-mock');
const clock = { now: new Date(2026, 10, 5, 9).getTime() };
const at = (y, m, d, h = 9) => { clock.now = new Date(y, m - 1, d, h).getTime(); };
const { ctx } = makeContext(clock), S = ctx.__S, api = (a, p, t) => ctx.__api(a, p || {}, t), rows = n => ctx.__DB.getAllRecords(n);
let passed = 0;
const ok = (r, l) => { assert.ok(r.success, l + ': ' + r.message); passed++; return r; };
const fail = (r, l, re) => { assert.ok(!r.success, 'كان المفروض يُرفض: ' + l); if (re) assert.match(r.message, re, l); passed++; };
const eq = (a, b, l) => { assert.deepStrictEqual(a, b, l); passed++; };
const inv = (e, ph) => rows(S.EMP_INVOICES).find(i => i.Emp_ID === e && i.Phase_ID === ph);
const inst = (e, ph) => rows(S.INSTALLMENTS).filter(i => i.Emp_ID === e && String(i.Emp_Inv_ID).includes('-' + ph + '-')).map(i => [i.Due_Date, i.Scheduled_Amount, i.Remaining_Inst_Amount]);
const sumRem = e => rows(S.INSTALLMENTS).filter(i => i.Emp_ID === e).reduce((s, i) => s + i.Remaining_Inst_Amount, 0);

ok(ctx.__init(true), 'init');
const login = (u, p) => ok(api('LOGIN_ADMIN', { username: u, password: p }), u).sessionToken;
const A = login('admin', 'Admin@2026'), coord = login('coord', 'Coord@2026'), fin = login('finance', 'Finance@2026'), store = login('store', 'Store@2026');
const E = {}; [['1001', '4512', '01012345678'], ['1002', '8834', '01122334455'], ['1003', '0921', '01233445566']].forEach(([id, l4, m]) => { E[id] = ok(api('LOGIN_EMPLOYEE', { empId: id, natIdLast4: l4, mobile: m }), id).sessionToken; });
const book = (e, ph, items, x, t) => api('SUBMIT_OR_UPDATE_RESERVATION', Object.assign({ empId: e, phaseId: ph, items: items.map(b => ({ bookId: b[0], qty: b[1] })), paymentMethod: 'INSTALLMENT' }, x), t || E[e]);
let invNo = 0;
/** توريد كامل ثم توزيع */
const supply = (ph, date) => {
  const po = ok(api('GENERATE_PO_SNAPSHOT', { phaseId: ph }, coord), 'po ' + ph).snapshot.filter(p => p.Net_Order_To_Supplier_Qty > 0), bk = {}; rows(S.BOOKS).forEach(b => { bk[b.Book_ID] = b; });
  if (po.length) ok(api('SUBMIT_SUPPLIER_INVOICE', { supplierId: 'SUP-01', phaseId: ph, supplierInvoiceNo: 'T-' + (++invNo), invoiceDate: date, volumeDiscountPct: 3,
    items: po.map(p => ({ bookId: p.Book_ID, orderedQty: p.Net_Order_To_Supplier_Qty, receivedQty: p.Net_Order_To_Supplier_Qty, coverPrice: bk[p.Book_ID].Cover_Price, itemDiscPct: 20 })) }, store), 'supply ' + ph);
  ok(api('RUN_ALLOCATION_ENGINE', { phaseId: ph }, coord), 'alloc ' + ph);
};

// ---- 1) الحجز: متساويان / الأول بمبلغ
const p = ok(api('GET_EMPLOYEE_PORTAL_DATA', {}, E['1001']), 'portal').settings; eq([p.MAX_INSTALLMENT_COUNT, p.MIN_DOWN_PAYMENT_PCT], [2, 0], 'portal settings');
let r = ok(book('1001', 'PH-01', [['BK-101', 1], ['BK-102', 1]], { downPaymentType: 'EQUAL' }), 'equal');
eq([r.reservationHeader.Down_Payment_Type, r.reservationHeader.Calculated_Down_Payment, r.reservationHeader.Installment_Count, r.installmentPlan.schedule.length], ['EQUAL', 0, 2, 2], 'no down, two parts');
const T1 = r.reservationHeader.Total_Emp_Value;
r = ok(book('1002', 'PH-01', [['BK-101', 2]], { downPaymentType: 'FIRST_FIXED', downPaymentInput: 150 }), 'first fixed');
eq(r.installmentPlan.schedule.map(x => x.amount), [150, r.reservationHeader.Total_Emp_Value - 150], 'first + rest');
[0, -5, 'abc'].forEach(v => fail(book('1002', 'PH-01', [['BK-101', 2]], { downPaymentType: 'FIRST_FIXED', downPaymentInput: v }), 'first ' + v, /القسط الأول/));
fail(book('1002', 'PH-01', [['BK-101', 2]], { downPaymentType: 'FIRST_FIXED', downPaymentInput: 5000 }), 'first > total', /أقل من إجمالي/);
// نسخة قديمة من التطبيق ترسل مقدماً أو 9 أقساط ⇒ دفعتان متساويتان
r = ok(book('1003', 'PH-01', [['BK-101', 1]], { downPaymentType: 'PERCENTAGE', downPaymentInput: 25, installmentCount: 9 }), 'legacy payload');
eq([r.reservationHeader.Down_Payment_Type, r.reservationHeader.Installment_Count], ['EQUAL', 2], 'legacy normalized');
// حجز محفوظ قبل التحديث بمقدم 25%
ctx.__DB.updateRecordByPK(S.RES_HEADER, 'Res_ID', r.resId, { Down_Payment_Type: 'PERCENTAGE', Down_Payment_Input: 25, Calculated_Down_Payment: 28 });

// ---- 2) الفاتورة والتسليم بلا مقدم
at(2027, 1, 2); supply('PH-01', '2027-01-02');
eq(inst('1001', 'PH-01'), [['2027-01-31', Math.floor(T1 / 2), Math.floor(T1 / 2)], ['2027-02-28', T1 - Math.floor(T1 / 2), T1 - Math.floor(T1 / 2)]], 'equal schedule');
eq(inst('1002', 'PH-01').map(x => x[1]), [150, inv('1002', 'PH-01').Net_Final_Invoice_Amount - 150], 'fixed schedule');
eq([inv('1003', 'PH-01').Down_Payment_Required, inst('1003', 'PH-01').length], [0, 2], 'old header: no down');
ok(api('EXECUTE_BOOK_DELIVERY', { empId: '1001', phaseId: 'PH-01' }, store), 'deliver without down payment'); ['1002', '1003'].forEach(e => ok(api('EXECUTE_BOOK_DELIVERY', { empId: e, phaseId: 'PH-01' }, store), 'deliver ' + e));
ok(api('RECORD_EMPLOYEE_PAYMENT', { empInvId: inv('1001', 'PH-01').Emp_Inv_ID, amount: Math.floor(T1 / 2), paymentMethod: 'CASH' }, fin), 'pay 1st');

// ---- 3) مرحلة جديدة: تُضاف على القسط المتبقي
at(2027, 1, 5); ok(api('SET_PHASE_STATUS', { phaseId: 'PH-01', status: 'Delivering' }, coord), 'ph1 delivering');
ok(api('SAVE_PHASE', { phaseId: 'PH-02', phaseName: 'الثانية', startDate: '2027-01-05', endDate: '2027-01-20' }, coord), 'ph2'); ok(api('SET_PHASE_STATUS', { phaseId: 'PH-02', status: 'Open' }, coord), 'open 2');
ok(book('1001', 'PH-02', [['BK-301', 1]], { downPaymentType: 'EQUAL' }), 'e1 ph2'); ok(book('1002', 'PH-02', [['BK-301', 1]], { downPaymentType: 'FIRST_FIXED', downPaymentInput: 40 }), 'e2 ph2');
at(2027, 1, 22); supply('PH-02', '2027-01-22');
const N1 = inv('1001', 'PH-02').Net_Final_Invoice_Amount, rest1 = T1 - Math.floor(T1 / 2);
eq(inst('1001', 'PH-02'), [['2027-02-28', N1, N1]], 'new phase lands on the single remaining installment');
eq(inv('1001', 'PH-02').Plan_Merged_With, inv('1001', 'PH-01').Emp_Inv_ID, 'merged marker');
eq(inst('1002', 'PH-02'), [['2027-01-31', 40, 40], ['2027-02-28', N1 - 40, N1 - 40]], 'two remaining: member split kept');
// السداد لا يحرّك المواعيد بعد الإصدار
const share = rows(S.INSTALLMENTS).filter(i => i.Emp_ID === '1001' && i.Due_Date === '2027-02-28').reduce((s, i) => s + i.Remaining_Inst_Amount, 0); eq(share, N1 + rest1, 'consolidated February');

// ---- 4) تحصيل على الحساب كله
fail(api('RECORD_EMPLOYEE_PAYMENT', { empInvId: inv('1001', 'PH-01').Emp_Inv_ID, amount: share + 1, paymentMethod: 'CASH', account: true }, fin), 'over account', /حساب العضو/);
fail(api('RECORD_EMPLOYEE_PAYMENT', { empInvId: inv('1001', 'PH-01').Emp_Inv_ID, amount: rest1 + 10, paymentMethod: 'CASH' }, fin), 'single invoice limit kept', /على الفاتورة/);
const pay = { empInvId: inv('1001', 'PH-02').Emp_Inv_ID, amount: rest1 + 10, paymentMethod: 'INSTAPAY', transactionRef: 'IP-ALL-1', account: true, idemKey: 'k1' };
r = ok(api('RECORD_EMPLOYEE_PAYMENT', pay, fin), 'account pay'); eq(r.receipts.length, 2, 'two receipts');
eq([inv('1001', 'PH-01').Remaining_Balance, inv('1001', 'PH-02').Remaining_Balance], [0, N1 - 10], 'oldest first');
const again = ok(api('RECORD_EMPLOYEE_PAYMENT', pay, fin), 'replay'); eq([again.duplicate, again.receipts], [true, r.receipts], 'idempotent');
eq(inst('1001', 'PH-02').map(x => x[0]), ['2027-02-28'], 'due date is stable after old invoice is paid');
fail(api('RECORD_EMPLOYEE_PAYMENT', Object.assign({}, pay, { idemKey: 'k2', amount: 5 }), fin), 'dup ref', /مسجَّل/);
ok(api('VOID_EMPLOYEE_PAYMENT', { receiptNo: r.receipts[1], reason: 'خطأ' }, A), 'void group');
eq([inv('1001', 'PH-01').Remaining_Balance, inv('1001', 'PH-02').Remaining_Balance], [rest1, N1], 'whole payment voided');
// تحويل من الموظف أكبر من فاتورة واحدة: يُعتمد ويتوزع
fail(api('SUBMIT_PAYMENT_CLAIM', { amount: 99999, paymentMethod: 'INSTAPAY', transactionRef: 'IP-BIG' }, E['1001']), 'claim over total', /أكبر من المتبقي/);
r = ok(api('SUBMIT_PAYMENT_CLAIM', { amount: share, paymentMethod: 'INSTAPAY', transactionRef: 'IP-CL-1' }, E['1001']), 'claim');
ok(api('REVIEW_PAYMENT_CLAIM', { claimId: r.claim.id, decision: 'Approved' }, A), 'approve claim'); eq(sumRem('1001'), 0, 'all settled');

// ---- 5) استثناء المدير
const tot = sumRem('1002');
fail(api('EXTEND_EMP_PLAN', { empId: '1002', months: 4, reason: 'x' }, fin), 'finance cannot extend', /صلاحية/);
fail(api('CUSTOMIZE_EMP_INSTALLMENTS', { resId: inv('1002', 'PH-02').Res_ID, paymentMethod: 'INSTALLMENT', downPaymentType: 'EQUAL', installmentCount: 5 }, fin), 'finance > 2 months', /مدير/);
fail(api('EXTEND_EMP_PLAN', { empId: '1002', months: 4 }, A), 'reason', /سبب/); fail(api('EXTEND_EMP_PLAN', { empId: '1002', months: 13, reason: 'x' }, A), '13', /12/);
fail(api('EXTEND_EMP_PLAN', { empId: '1002', monthlyAmount: 5, reason: 'x' }, A), 'too small', /أقل دفعة مناسبة/); fail(api('EXTEND_EMP_PLAN', { empId: '1002', months: 3, startMonth: '2027-01', reason: 'x' }, A), 'past start', /الشهر القادم/);
fail(api('EXTEND_EMP_PLAN', { empId: '1001', months: 3, reason: 'x' }, A), 'nothing due', /لا يوجد/);
const before = JSON.stringify(rows(S.INSTALLMENTS)); ok(api('EXTEND_EMP_PLAN', { empId: '1002', months: 4, preview: true }, A), 'preview'); eq(JSON.stringify(rows(S.INSTALLMENTS)), before, 'preview writes nothing');
r = ok(api('EXTEND_EMP_PLAN', { empId: '1002', monthlyAmount: 100, reason: 'ظروف' }, A), 'extend by amount');
eq([r.months, r.schedule[0].due, r.schedule[0].amount, r.schedule.reduce((s, x) => s + x.amount, 0)], [Math.ceil(tot / 100), '2027-02-28', 100, tot], 'months follow the payment');
const byDue = {}; rows(S.INSTALLMENTS).filter(i => i.Emp_ID === '1002').forEach(i => { byDue[i.Due_Date] = (byDue[i.Due_Date] || 0) + i.Remaining_Inst_Amount; }); eq(Object.keys(byDue).sort().map(k => byDue[k]), r.schedule.map(x => x.amount), 'invoices add up to the monthly amount');
eq(inv('1002', 'PH-01').Remaining_Balance + inv('1002', 'PH-02').Remaining_Balance, tot, 'balances unchanged');
ok(api('RECORD_EMPLOYEE_PAYMENT', { empInvId: inv('1002', 'PH-02').Emp_Inv_ID, amount: 100, paymentMethod: 'CASH', account: true }, fin), 'pay month 1'); eq(inst('1002', 'PH-01')[0][2], 0, 'first month paid');
// بعد دفعة: مد ثانٍ، والمدفوع يظل محسوباً
r = ok(api('EXTEND_EMP_PLAN', { empId: '1002', months: 6, startMonth: '2027-03', reason: 'مد ثاني' }, A), 'extend again'); eq([r.total, sumRem('1002'), r.schedule.length], [tot - 100, tot - 100, 6], 'paid part kept');
eq(rows(S.INSTALLMENTS).filter(i => i.Emp_ID === '1002' && i.Status === 'Overdue').length, 0, 'nothing overdue');
// خصم على الفاتورة يُخصم من آخر قسط، والعضو لا يرى سبب الاستثناء
ok(api('ADJUST_EMP_INVOICE', { invId: inv('1002', 'PH-02').Emp_Inv_ID, amount: -10, reason: 'خصم' }, fin), 'adjust'); eq(sumRem('1002'), tot - 110, 'schedule follows net');
{ const v = ok(api('GET_EMPLOYEE_PORTAL_DATA', {}, E['1002']), 'portal 2').myInvoices.find(i => i.Plan_Exception); eq([JSON.parse(v.Plan_Exception).months, /مد ثاني/.test(v.Plan_Exception)], [6, false], 'reason private'); }

// ---- 6) متأخرات سابقة: الجديد لا يولد متأخراً، والتسليم يُمنع حتى السداد
at(2027, 4, 5); ok(api('SET_PHASE_STATUS', { phaseId: 'PH-02', status: 'Delivering' }, coord), 'ph2 delivering'); ctx.__job();
ok(api('SAVE_PHASE', { phaseId: 'PH-03', phaseName: 'الثالثة', startDate: '2027-04-05', endDate: '2027-04-20' }, coord), 'ph3'); ok(api('SET_PHASE_STATUS', { phaseId: 'PH-03', status: 'Open' }, coord), 'open 3');
ok(book('1003', 'PH-03', [['BK-301', 1]], { downPaymentType: 'EQUAL' }), 'e3 ph3'); at(2027, 4, 22); supply('PH-03', '2027-04-22');
eq(inst('1003', 'PH-03').map(x => x[0]), ['2027-04-30', '2027-05-31'], 'overdue debt is not a merge target'); eq(inv('1003', 'PH-03').Plan_Merged_With, '', 'not merged');
fail(api('EXECUTE_BOOK_DELIVERY', { empId: '1003', phaseId: 'PH-03' }, store), 'overdue blocks', /متأخرة/);
ok(api('EXTEND_EMP_PLAN', { empId: '1003', months: 5, reason: 'جدولة المتأخر' }, A), 'reschedule overdue'); ok(api('EXECUTE_BOOK_DELIVERY', { empId: '1003', phaseId: 'PH-03' }, store), 'delivery after exception');
// المدير يلغي الاستثناء على فاتورة بخطة جديدة
ok(api('CUSTOMIZE_EMP_INSTALLMENTS', { resId: inv('1003', 'PH-03').Res_ID, paymentMethod: 'INSTALLMENT', downPaymentType: 'FIRST_FIXED', downPaymentInput: 50, installmentCount: 3 }, A), 'custom 3');
eq(inst('1003', 'PH-03').map(x => x[1])[0], 50, 'custom first'); eq([inst('1003', 'PH-03').length, inv('1003', 'PH-03').Plan_Exception], [3, ''], 'custom replaces exception');
ok(api('CUSTOMIZE_EMP_INSTALLMENTS', { resId: inv('1003', 'PH-03').Res_ID, paymentMethod: 'CASH' }, fin), 'to cash'); eq(inst('1003', 'PH-03').length, 1, 'cash = one');
// الدفاتر متطابقة: لكل فاتورة تقسيط، مجموع الأقساط = الصافي والمتبقي = المتبقي
rows(S.EMP_INVOICES).forEach(i => { const x = rows(S.INSTALLMENTS).filter(k => k.Emp_Inv_ID === i.Emp_Inv_ID), t = k => Math.round(x.reduce((s, y) => s + y[k], 0) * 100) / 100; eq([t('Scheduled_Amount'), t('Remaining_Inst_Amount')], [i.Net_Final_Invoice_Amount, i.Remaining_Balance], 'reconcile ' + i.Emp_Inv_ID); });
// ---- 8) مراجعة 22 ديسمبر: إلغاء إيصال بعد المد · المرحلة الجديدة بعد المد · تعديل خطة فات موعدها
{
  const clock2 = { now: new Date(2026, 10, 5, 9).getTime() }, at2 = (y, m, d, h = 9) => { clock2.now = new Date(y, m - 1, d, h).getTime(); };
  const { ctx: c } = makeContext(clock2), T = c.__S, api2 = (a, p, t) => c.__api(a, p || {}, t), all = n => c.__DB.getAllRecords(n);
  ok(c.__init(true), 'init 8');
  const tok = (u, p) => ok(api2('LOGIN_ADMIN', { username: u, password: p }), u).sessionToken, A2 = tok('admin', 'Admin@2026'), co = tok('coord', 'Coord@2026'), fi = tok('finance', 'Finance@2026'), st = tok('store', 'Store@2026');
  const EE = {}; [['1001', '4512', '01012345678'], ['1002', '8834', '01122334455'], ['1003', '0921', '01233445566']].forEach(([id, l4, m]) => { EE[id] = ok(api2('LOGIN_EMPLOYEE', { empId: id, natIdLast4: l4, mobile: m }), id).sessionToken; });
  const bk2 = (e, ph, ids) => ok(api2('SUBMIT_OR_UPDATE_RESERVATION', { empId: e, phaseId: ph, items: ids.map(b => ({ bookId: b, qty: 1 })), paymentMethod: 'INSTALLMENT', downPaymentType: 'EQUAL' }, EE[e]), 'book ' + e);
  const iv = (e, ph) => all(T.EMP_INVOICES).find(i => i.Emp_ID === e && i.Phase_ID === ph), ins = (e, ph) => all(T.INSTALLMENTS).filter(i => i.Emp_Inv_ID === iv(e, ph).Emp_Inv_ID).sort((a, b) => a.Due_Date < b.Due_Date ? -1 : 1);
  const sup2 = (ph, date) => { const bm = {}; all(T.BOOKS).forEach(b => { bm[b.Book_ID] = b; }); const po = ok(api2('GENERATE_PO_SNAPSHOT', { phaseId: ph }, co), 'po').snapshot.filter(p => p.Net_Order_To_Supplier_Qty > 0);
    ok(api2('SUBMIT_SUPPLIER_INVOICE', { supplierId: 'SUP-01', phaseId: ph, supplierInvoiceNo: 'V-' + ph, invoiceDate: date, volumeDiscountPct: 0, items: po.map(p => ({ bookId: p.Book_ID, orderedQty: p.Net_Order_To_Supplier_Qty, receivedQty: p.Net_Order_To_Supplier_Qty, coverPrice: bm[p.Book_ID].Cover_Price, itemDiscPct: 20 })) }, st), 'inv');
    ok(api2('RUN_ALLOCATION_ENGINE', { phaseId: ph }, co), 'alloc'); };
  const pay2 = (e, ph, a) => ok(api2('RECORD_EMPLOYEE_PAYMENT', { empInvId: iv(e, ph).Emp_Inv_ID, amount: a, paymentMethod: 'CASH' }, fi), 'pay').receiptNo, undo = no => ok(api2('VOID_EMPLOYEE_PAYMENT', { receiptNo: no, reason: 'خطأ' }, A2), 'void');
  const good = (e, ph, l) => { const v = iv(e, ph), x = ins(e, ph), s = k => Math.round(x.reduce((a, i) => a + i[k], 0) * 100) / 100; eq([s('Scheduled_Amount'), s('Remaining_Inst_Amount'), x.filter(i => i.Status === 'Overdue').length], [v.Net_Final_Invoice_Amount, v.Remaining_Balance, 0], l); };
  ['1001', '1002', '1003'].forEach(e => bk2(e, 'PH-01', ['BK-101', 'BK-102'])); at2(2027, 1, 2); sup2('PH-01', '2027-01-02'); ['1001', '1002', '1003'].forEach(e => ok(api2('EXECUTE_BOOK_DELIVERY', { empId: e, phaseId: 'PH-01' }, st), 'dlv ' + e));
  // إيصالان قبل المد ودفعة بعده، ثم يُلغى أحد القديمين
  const r1 = pay2('1001', 'PH-01', 50); at2(2027, 1, 2, 10); const r2 = pay2('1001', 'PH-01', 20.5); at2(2027, 1, 3); ok(api2('EXTEND_EMP_PLAN', { empId: '1001', months: 6, reason: 'x' }, A2), 'ext');
  at2(2027, 1, 4); const first = ins('1001', 'PH-01').find(i => i.Installment_No === 1).Scheduled_Amount, r3 = pay2('1001', 'PH-01', first);
  at2(2027, 1, 10); undo(r1); good('1001', 'PH-01', 'void after extension: spread, not overdue');
  eq(ins('1001', 'PH-01').filter(i => i.Installment_No === 0).map(i => i.Scheduled_Amount), [20.5], 'paid line keeps only what is still paid');
  eq(ins('1001', 'PH-01').find(i => i.Installment_No === 1).Paid_Amount, first, 'later payment still counts for month 1');
  const snap = JSON.stringify(ins('1001', 'PH-01')); c.__job(); eq(JSON.stringify(ins('1001', 'PH-01')), snap, 'stable on re-sync');
  undo(r2); good('1001', 'PH-01', 'second void'); eq(ins('1001', 'PH-01').some(i => i.Installment_No === 0), false, 'paid line gone'); undo(r3); good('1001', 'PH-01', 'void of a later payment');
  pay2('1001', 'PH-01', 50); good('1001', 'PH-01', 'pay again'); eq(ins('1001', 'PH-01')[0].Paid_Amount > 0, true, 'new payment covers month 1');
  // مرحلة جديدة لعضو مدته ممدودة 6 شهور: على أول قسطين فقط
  ok(api2('SET_PHASE_STATUS', { phaseId: 'PH-01', status: 'Delivering' }, co), 'dlv'); ok(api2('SAVE_PHASE', { phaseId: 'PH-02', phaseName: 'ث', startDate: '2027-01-10', endDate: '2027-01-20' }, co), 'p2'); ok(api2('SET_PHASE_STATUS', { phaseId: 'PH-02', status: 'Open' }, co), 'open');
  bk2('1001', 'PH-02', ['BK-301']); bk2('1003', 'PH-02', ['BK-301']); at2(2027, 1, 22); sup2('PH-02', '2027-01-22');
  eq(ins('1001', 'PH-02').map(i => i.Due_Date), ['2027-03-31', '2027-04-30'], 'exception does not extend the new phase'); good('1001', 'PH-02', 'ph2 sums'); eq(iv('1001', 'PH-02').Plan_Merged_With, iv('1001', 'PH-01').Emp_Inv_ID, 'merged marker');
  // تعديل خطة: قبل أول قسط مسموح للمالية بنفس المواعيد، وبعده للمدير ومن الشهر القادم
  const plan = (e, t) => api2('CUSTOMIZE_EMP_INSTALLMENTS', { resId: iv(e, 'PH-01').Res_ID, paymentMethod: 'INSTALLMENT', downPaymentType: 'FIRST_FIXED', downPaymentInput: 60, installmentCount: 2 }, t);
  ok(plan('1002', fi), 'finance before first due'); eq(ins('1002', 'PH-01').map(i => i.Due_Date), ['2027-01-31', '2027-02-28'], 'dates kept');
  at2(2027, 4, 10); c.__job(); fail(plan('1002', fi), 'finance after first due', /لمدير المنظومة/);
  ok(plan('1002', A2), 'admin after first due'); eq(ins('1002', 'PH-01').map(i => i.Due_Date), ['2027-05-31', '2027-06-30'], 'starts next month'); good('1002', 'PH-01', 'nothing born overdue');
  // إلغاء إيصال بعد انتهاء كل مواعيد الجدول: قسط جديد الشهر القادم
  const r4 = pay2('1003', 'PH-01', 40); ok(api2('EXTEND_EMP_PLAN', { empId: '1003', months: 1, reason: 'x' }, A2), 'ext 1'); at2(2027, 5, 10); undo(r4);
  eq(ins('1003', 'PH-01').filter(i => i.Due_Date === '2027-06-30').map(i => i.Remaining_Inst_Amount), [40], 'late void lands next month');
}

// ---- 9) المواعيد بالشهر: القسط متأخر فقط لما شهره يخلص، والعرض اسم الشهر
{
  const k = { now: new Date(2026, 10, 5, 9).getTime() }, go = (y, m, d) => { k.now = new Date(y, m - 1, d, 9).getTime(); }, { ctx: c } = makeContext(k), T = c.__S, call = (a, p, t) => c.__api(a, p || {}, t);
  ok(c.__init(true), 'init 9'); const A9 = ok(call('LOGIN_ADMIN', { username: 'admin', password: 'Admin@2026' }), 'admin').sessionToken, e9 = ok(call('LOGIN_EMPLOYEE', { empId: '1001', natIdLast4: '4512', mobile: '01012345678' }), 'emp').sessionToken;
  ok(call('SUBMIT_OR_UPDATE_RESERVATION', { phaseId: 'PH-01', items: [{ bookId: 'BK-101', qty: 1 }], paymentMethod: 'INSTALLMENT', downPaymentType: 'EQUAL' }, e9), 'book 9'); go(2027, 1, 2);
  const po = ok(call('GENERATE_PO_SNAPSHOT', { phaseId: 'PH-01' }, A9), 'po 9').snapshot.filter(p => p.Net_Order_To_Supplier_Qty > 0);
  ok(call('SUBMIT_SUPPLIER_INVOICE', { supplierId: 'SUP-01', phaseId: 'PH-01', supplierInvoiceNo: 'M-1', invoiceDate: '2027-01-02', volumeDiscountPct: 0, items: po.map(p => ({ bookId: p.Book_ID, orderedQty: p.Net_Order_To_Supplier_Qty, receivedQty: p.Net_Order_To_Supplier_Qty, coverPrice: 200, itemDiscPct: 20 })) }, A9), 'inv 9'); ok(call('RUN_ALLOCATION_ENGINE', { phaseId: 'PH-01' }, A9), 'alloc 9');
  const late = () => c.__DB.getAllRecords(T.INSTALLMENTS).filter(i => i.Status === 'Overdue').length;
  const plan9 = () => c.__DB.getAllRecords(T.INSTALLMENTS).map(i => [i.Due_Date, i.Due_Label]).sort(), iv9 = () => c.__DB.getAllRecords(T.EMP_INVOICES)[0];
  // قبل الاستلام وأول دفعة: لا تاريخ معروض ولا تأخير مهما طال الوقت
  [[2027, 1, 5], [2027, 1, 31]].forEach(([y, m, d]) => { go(y, m, d); c.__job(); eq([late(), plan9().map(x => x[1])], [0, ['مع الاستلام', 'الشهر اللي بعده']], 'no date before receipt'); });
  // دفعة قبل الاستلام: شهرها هو الأول، وإلغاؤها يرجّع «مع الاستلام»، والاستلام يثبّت الشهر
  const pay9 = a => ok(call('RECORD_EMPLOYEE_PAYMENT', { empInvId: iv9().Emp_Inv_ID, amount: a, paymentMethod: 'CASH' }, A9), 'pay 9').receiptNo, void9 = no => ok(call('VOID_EMPLOYEE_PAYMENT', { receiptNo: no, reason: 'خطأ' }, A9), 'void 9');
  const half9 = () => { const f = c.__DB.getAllRecords(T.INSTALLMENTS).find(i => i.Installment_No === 1).Scheduled_Amount; return Math.ceil(f / 2 * 100) / 100; };
  let rc = pay9(half9() - 1); eq(plan9().map(x => x[1]), ['مع الاستلام', 'الشهر اللي بعده'], 'below half of first: no anchor'); void9(rc);
  k.now += 6e4; rc = pay9(half9()); eq(plan9(), [['2027-01-31', ''], ['2027-02-28', '']], 'first payment before receipt'); go(2027, 2, 1); void9(rc); eq(plan9().map(x => x[1]), ['مع الاستلام', 'الشهر اللي بعده'], 'void ⇒ back to receipt');
  go(2027, 2, 2); ok(call('EXECUTE_BOOK_DELIVERY', { empId: '1001', phaseId: 'PH-01' }, A9), 'deliver 9'); eq(plan9(), [['2027-02-28', ''], ['2027-03-31', '']], 'receipt month then next');
  [[2027, 2, 2, 0], [2027, 2, 28, 0], [2027, 3, 1, 1], [2027, 3, 31, 1], [2027, 4, 1, 2]].forEach(([y, m, d, x]) => { go(y, m, d); c.__job(); eq(late(), x, 'overdue on ' + [y, m, d]); });
  // أول دفعة متأخرة: القسط الأول شهرها والثاني اللي بعده، ودفعة لاحقة لا تحرّك شيئاً
  rc = pay9(10); eq([plan9().map(x => x[0]), late()], [['2027-02-28', '2027-03-31'], 2], 'small payment does not lift overdue'); go(2027, 4, 6);
  const rest9 = pay9(half9() - 10); eq([plan9(), late()], [[['2027-04-30', ''], ['2027-05-31', '']], 0], 'late first payment re-anchors'); go(2027, 5, 3); pay9(10); eq(plan9().map(x => x[0]), ['2027-04-30', '2027-05-31'], 'second payment moves nothing');
  void9(rest9); go(2027, 5, 4); eq(plan9().map(x => x[0]), ['2027-02-28', '2027-03-31'], 'void below half ⇒ back to receipt month');
  const core = require('fs').readFileSync(require('path').join(__dirname, '../web/js/core.js'), 'utf8'), src = core.slice(core.indexOf('const day = v'), core.indexOf('\n', core.indexOf('const dueTxt')));
  const dueTxt = new Function(src + ';return dueTxt')();
  eq(['2027-02-28', '2028-02-29', '2028-02-28', '2027-12-31', '2027-01-02', ''].map(x => dueTxt(x)), ['فبراير 2027', 'فبراير 2028', '2028-02-28', 'ديسمبر 2027', '2027-01-02', ''], 'month label'); eq(dueTxt('2027-01-31', 0), '2027-01-31', 'cash keeps its date');
}
// ---- 10) الدفع قبل الاستلام والاستلام متأخر: لا تأخير قبل الاستلام
{
  const scene = () => {
    const k = { now: new Date(2026, 10, 5, 9).getTime() }, { ctx: c } = makeContext(k), T = c.__S, call = (a, p, t) => { k.now += 6e4; return c.__api(a, p || {}, t); };
    ok(c.__init(true), 'init 10'); const A = ok(call('LOGIN_ADMIN', { username: 'admin', password: 'Admin@2026' }), 'admin').sessionToken, e = ok(call('LOGIN_EMPLOYEE', { empId: '1001', natIdLast4: '4512', mobile: '01012345678' }), 'emp').sessionToken;
    const go = (y, m, d) => { k.now = new Date(y, m - 1, d, 9).getTime(); c.__job(); }, inv = ph => c.__DB.getAllRecords(T.EMP_INVOICES).find(i => i.Phase_ID === (ph || 'PH-01'));
    const book = (ph, b) => ok(call('SUBMIT_OR_UPDATE_RESERVATION', { phaseId: ph, items: [{ bookId: b, qty: 2 }], paymentMethod: 'INSTALLMENT', downPaymentType: 'EQUAL' }, e), 'book ' + ph);
    const supply = (ph, d) => { const po = ok(call('GENERATE_PO_SNAPSHOT', { phaseId: ph }, A), 'po').snapshot.filter(p => p.Net_Order_To_Supplier_Qty > 0);
      ok(call('SUBMIT_SUPPLIER_INVOICE', { supplierId: 'SUP-01', phaseId: ph, supplierInvoiceNo: 'T-' + ph, invoiceDate: d, volumeDiscountPct: 0, items: po.map(p => ({ bookId: p.Book_ID, orderedQty: p.Net_Order_To_Supplier_Qty, receivedQty: p.Net_Order_To_Supplier_Qty, coverPrice: 200, itemDiscPct: 20 })) }, A), 'inv'); ok(call('RUN_ALLOCATION_ENGINE', { phaseId: ph }, A), 'alloc'); };
    book('PH-01', 'BK-101'); go(2027, 1, 2); supply('PH-01', '2027-01-02');
    const plan = ph => c.__DB.getAllRecords(T.INSTALLMENTS).filter(i => i.Emp_Inv_ID === inv(ph).Emp_Inv_ID).map(i => i.Due_Label || i.Due_Date.slice(0, 7)), late = () => c.__DB.getAllRecords(T.INSTALLMENTS).filter(i => i.Status === 'Overdue').length;
    return { go, inv, plan, late, call, A, book, supply, pay: a => ok(call('RECORD_EMPLOYEE_PAYMENT', { empInvId: inv().Emp_Inv_ID, amount: a, paymentMethod: 'CASH' }, A), 'pay'), dlv: () => ok(call('EXECUTE_BOOK_DELIVERY', { empId: '1001', phaseId: 'PH-01' }, A), 'dlv') };
  };
  let x = scene(), h = x.inv().Net_Final_Invoice_Amount / 2; const st = (l, p, n) => eq([x.plan(), x.late()], [p, n], l);
  x.pay(h); st('first paid early', ['2027-01', '2027-02'], 0); x.go(2027, 3, 5); st('receipt late: second waits', ['2027-01', 'مع الاستلام'], 0);
  x.dlv(); st('second in receipt month', ['2027-01', '2027-03'], 0); x.go(2027, 4, 1); st('late after receipt month', ['2027-01', '2027-03'], 1);
  x = scene(); x.pay(h); x.go(2027, 1, 20); x.dlv(); st('received same month: next month', ['2027-01', '2027-02'], 0); x.go(2027, 3, 1); st('normal overdue kept', ['2027-01', '2027-02'], 1);
  x = scene(); x.pay(Math.ceil(h / 2)); x.go(2027, 3, 5); st('part of first: nothing late', ['مع الاستلام', 'الشهر اللي بعده'], 0); x.dlv(); st('receipt then next', ['2027-03', '2027-04'], 0);
  x.pay(h - Math.ceil(h / 2)); st('completing first after receipt moves nothing', ['2027-03', '2027-04'], 0); x.go(2027, 5, 1); st('second late', ['2027-03', '2027-04'], 1);
  x = scene(); x.pay(h * 2); x.go(2027, 3, 5); eq([x.inv().Invoice_Status, x.late()], ['Paid_In_Full', 0], 'fully paid early'); x.dlv(); eq(x.late(), 0, 'still settled');
  // مرحلة جديدة مدمجة على قسط انتظر الاستلام: تتبعه
  x = scene(); x.pay(h); ok(x.call('SET_PHASE_STATUS', { phaseId: 'PH-01', status: 'Delivering' }, x.A), 'dlv st'); ok(x.call('SAVE_PHASE', { phaseId: 'PH-02', phaseName: '2', startDate: '2027-01-02', endDate: '2027-01-20' }, x.A), 'p2'); ok(x.call('SET_PHASE_STATUS', { phaseId: 'PH-02', status: 'Open' }, x.A), 'open');
  x.book('PH-02', 'BK-301'); x.go(2027, 1, 22); x.supply('PH-02', '2027-01-22'); eq(x.plan('PH-02'), ['2027-02'], 'merged'); x.go(2027, 3, 5); eq([x.plan('PH-02'), x.late()], [['2027-03'], 0], 'merged follows'); x.dlv(); eq([x.plan(), x.plan('PH-02'), x.late()], [['2027-01', '2027-03'], ['2027-03'], 0], 'both settle on receipt');
}
// ---- 11) أي تحديث (سعر · كمية · إلغاء) يحدّث خطة التقسيط: قبل الفاتورة وبعدها وبعد الدفع
{
  const k = { now: new Date(2026, 10, 5, 9).getTime() }, { ctx: c } = makeContext(k), T = c.__S, call = (a, p, t) => { k.now += 6e4; return c.__api(a, p || {}, t); };
  ok(c.__init(true), 'init 11'); const A = ok(call('LOGIN_ADMIN', { username: 'admin', password: 'Admin@2026' }), 'admin').sessionToken;
  const e = ok(call('LOGIN_EMPLOYEE', { empId: '1001', natIdLast4: '4512', mobile: '01012345678' }), 'e1').sessionToken, e2 = ok(call('LOGIN_EMPLOYEE', { empId: '1002', natIdLast4: '8834', mobile: '01122334455' }), 'e2').sessionToken;
  const res = (t, items, x) => call('SUBMIT_OR_UPDATE_RESERVATION', Object.assign({ phaseId: 'PH-01', items: items.map(b => ({ bookId: b[0], qty: b[1] })), paymentMethod: 'INSTALLMENT', downPaymentType: 'EQUAL' }, x), t);
  const hd = id => c.__DB.getAllRecords(T.RES_HEADER).find(h => h.Emp_ID === id), sums = id => { const h = hd(id); return [h.Total_Emp_Value, h.Calculated_Down_Payment, h.Installment_Value]; };
  const total = id => c.__DB.getAllRecords(T.RES_ITEMS).filter(i => i.Emp_ID === id && !String(i.Allocation_Status).startsWith('Cancelled')).reduce((a, i) => a + i.Requested_Qty * i.Unit_Emp_Price, 0);
  const good = (id, l) => { const t = total(id); eq(sums(id), [t, 0, Math.ceil(t / 2)], l); };
  const price = v => ok(call('BULK_PRICE_BOOKS', { rows: [{ bookId: 'BK-101', coverPrice: v, supplierDiscountPct: 20 }] }, A), 'price ' + v);
  ok(res(e, [['BK-101', 1], ['BK-102', 1]]), 'book'); ok(res(e2, [['BK-101', 1]], { paymentMethod: 'CASH' }), 'cash'); const t0 = total('1001'); good('1001', 'booked');
  price(400); assert.ok(total('1001') > t0); good('1001', 'price up'); eq(sums('1002'), [total('1002'), total('1002'), 0], 'cash follows price');
  c.__DB.updateRecordByPK(T.RES_HEADER, 'Res_ID', hd('1001').Res_ID, { Down_Payment_Type: 'PERCENTAGE', Down_Payment_Input: 25, Calculated_Down_Payment: 200, Installment_Value: 299 });
  price(300); good('1001', 'legacy down payment cleared on update');
  ok(res(e, [['BK-101', 2], ['BK-102', 1]]), 'qty'); good('1001', 'qty up'); ok(res(e, [['BK-101', 2]]), 'remove'); good('1001', 'book removed');
  // بعد الفاتورة: السعر يعيد توزيع القسطين، والمدفوع يفضل محسوب
  k.now = new Date(2027, 0, 2, 9).getTime(); const po = ok(call('GENERATE_PO_SNAPSHOT', { phaseId: 'PH-01' }, A), 'po').snapshot.filter(p => p.Net_Order_To_Supplier_Qty > 0);
  ok(call('SUBMIT_SUPPLIER_INVOICE', { supplierId: 'SUP-01', phaseId: 'PH-01', supplierInvoiceNo: 'R-1', invoiceDate: '2027-01-02', volumeDiscountPct: 0, items: po.map(p => ({ bookId: p.Book_ID, orderedQty: p.Net_Order_To_Supplier_Qty, receivedQty: p.Net_Order_To_Supplier_Qty, coverPrice: 300, itemDiscPct: 20 })) }, A), 'supply'); ok(call('RUN_ALLOCATION_ENGINE', { phaseId: 'PH-01' }, A), 'alloc');
  const iv = () => c.__DB.getAllRecords(T.EMP_INVOICES).find(i => i.Emp_ID === '1001'), ins = () => c.__DB.getAllRecords(T.INSTALLMENTS).filter(i => i.Emp_Inv_ID === iv().Emp_Inv_ID);
  const split = (paid, l) => { const v = iv(), n = v.Net_Final_Invoice_Amount, a = Math.floor(n / 2); eq([n, ins().map(i => i.Scheduled_Amount), v.Remaining_Balance, ins().reduce((s, i) => s + i.Remaining_Inst_Amount, 0)], [total('1001'), [a, n - a], n - paid, n - paid], l); good('1001', l + ' header'); };
  split(0, 'invoice'); price(360); split(0, 'price up after invoice');
  ok(call('RECORD_EMPLOYEE_PAYMENT', { empInvId: iv().Emp_Inv_ID, amount: 100, paymentMethod: 'CASH' }, A), 'pay'); split(100, 'payment'); price(320); split(100, 'price down after payment');
  ok(call('EXECUTE_BOOK_DELIVERY', { empId: '1001', phaseId: 'PH-01' }, A), 'dlv'); price(340); split(100, 'price after delivery');
  // سعر اتحدّث على قاعدة البيانات مباشرة: المراجعة الليلية تظبط البند والرأس والأقساط، ومرة تانية لا تغيّر شيئاً
  c.__DB.updateRecordByPK(T.BOOKS, 'Book_ID', 'BK-101', { Emp_Selling_Price: 410, Cover_Price: 480 }); c.__DB.updateRecordByPK(T.RES_HEADER, 'Res_ID', hd('1002').Res_ID, { Calculated_Down_Payment: 5 });
  c.__job(); eq(total('1001'), 820, 'direct price applied'); split(100, 'nightly heal'); eq(sums('1002'), [410, 410, 0], 'cash healed');
  const snap = JSON.stringify([c.__DB.getAllRecords(T.RES_HEADER), c.__DB.getAllRecords(T.RES_ITEMS)]); c.__job(); eq(JSON.stringify([c.__DB.getAllRecords(T.RES_HEADER), c.__DB.getAllRecords(T.RES_ITEMS)]), snap, 'heal is stable');
}
// ---- 12) كتاب محجوز وهو «جاري التسعير» ثم اتسعّر: يدخل الإجمالي والقسطين
{
  const k = { now: new Date(2026, 10, 5, 9).getTime() }, { ctx: c } = makeContext(k), T = c.__S, call = (a, p, t) => { k.now += 6e4; return c.__api(a, p || {}, t); };
  ok(c.__init(true), 'init 12'); const A = ok(call('LOGIN_ADMIN', { username: 'admin', password: 'Admin@2026' }), 'admin').sessionToken, e = ok(call('LOGIN_EMPLOYEE', { empId: '1001', natIdLast4: '4512', mobile: '01012345678' }), 'e').sessionToken;
  c.__DB.updateRecordByPK(T.BOOKS, 'Book_ID', 'BK-101', { Book_Status: 'Pricing', Emp_Selling_Price: '', Cover_Price: '' });
  const known = c.__DB.getAllRecords(T.BOOKS).find(b => b.Book_ID === 'BK-102').Emp_Selling_Price, h = () => { const x = c.__DB.getAllRecords(T.RES_HEADER)[0]; return [x.Total_Emp_Value, x.Calculated_Down_Payment, x.Installment_Value]; };
  ok(call('SUBMIT_OR_UPDATE_RESERVATION', { phaseId: 'PH-01', items: [{ bookId: 'BK-101', qty: 2 }, { bookId: 'BK-102', qty: 1 }], paymentMethod: 'INSTALLMENT', downPaymentType: 'EQUAL' }, e), 'book unpriced'); eq(h(), [known, 0, Math.ceil(known / 2)], 'only priced counted');
  const r = ok(call('BULK_PRICE_BOOKS', { rows: [{ bookId: 'BK-101', coverPrice: 250, supplierDiscountPct: 20 }] }, A), 'priced'), px = c.__DB.getAllRecords(T.BOOKS).find(b => b.Book_ID === 'BK-101').Emp_Selling_Price;
  assert.ok(px > 0 && r.repriced.items === 1); eq(h(), [known + 2 * px, 0, Math.ceil((known + 2 * px) / 2)], 'plan grows with new price');
}
console.log('PLANS ALL PASSED:', passed, 'checks');
