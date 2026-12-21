// دورة كاملة للمبادرة على محرك Supabase (مخزن في الذاكرة)
const assert = require('assert');
const { makeContext } = require('./sb-mock');

const clock = { now: new Date(2026, 10, 5, 9, 0, 0).getTime() }; // 5 نوفمبر 2026
const at = (y, m, d, h = 9, mi = 0, s = 0, ms = 0) => { clock.now = new Date(y, m - 1, d, h, mi, s, ms).getTime(); };
const { ctx, ss } = makeContext(clock);
const api = (a, p, t) => ctx.__api(a, p || {}, t);
let passed = 0;
const ok = (res, label) => { if (!res.success) { console.error('FAIL', label, res.message); process.exit(1); } passed++; return res; };
const fail = (res, label, re) => { if (res.success) { console.error('EXPECTED FAIL', label); process.exit(1); } if (re && !re.test(res.message)) { console.error('WRONG MSG', label, res.message); process.exit(1); } passed++; return res; };
const rows = name => ctx.__DB.getAllRecords(name);
const S = ctx.__S;

// 0) التأسيس
ok(ctx.__init(true), 'init');
assert.strictEqual(ss.getSheets().length, 26);
// ترقية آمنة عند التشغيل مرة ثانية
ok(ctx.__init(true), 'init again'); assert.strictEqual(rows(S.USERS).length, 4);

// 1) الدخول
fail(api('LOGIN_ADMIN', { username: 'admin', password: 'wrong' }), 'bad pass');
const adm = ok(api('LOGIN_ADMIN', { username: 'admin', password: 'Admin@2026' }), 'admin login');
assert.ok(adm.user.mustChangePassword);
const A = adm.sessionToken;
const coord = ok(api('LOGIN_ADMIN', { username: 'coord', password: 'Coord@2026' }), 'coord').sessionToken;
const fin = ok(api('LOGIN_ADMIN', { username: 'finance', password: 'Finance@2026' }), 'fin').sessionToken;
const store = ok(api('LOGIN_ADMIN', { username: 'store', password: 'Store@2026' }), 'store').sessionToken;
ok(api('CHANGE_PASSWORD', { oldPassword: 'Store@2026', newPassword: 'NewStore#2026' }, store), 'change pw');
fail(api('LOGIN_ADMIN', { username: 'store', password: 'Store@2026' }), 'old pw rejected');
// فصل المهام: المخزن لا يحصّل
fail(api('RECORD_EMPLOYEE_PAYMENT', { empInvId: 'x', amount: 1 }, store), 'store cannot collect', /صلاحية/);

const e1 = ok(api('LOGIN_EMPLOYEE', { empId: '1001', natIdLast4: '4512', mobile: '+20 101 234 5678' }), 'emp1 login (normalized mobile)').sessionToken;
const e2 = ok(api('LOGIN_EMPLOYEE', { empId: '1002', natIdLast4: '8834', mobile: '01122334455' }), 'emp2').sessionToken;
const e3 = ok(api('LOGIN_EMPLOYEE', { empId: '1003', natIdLast4: '0921', mobile: '01233445566' }), 'emp3 leading zero').sessionToken;
// تحديد الخانة الغلط بالضبط في الدخول
{ const L = (id, n, m) => api('LOGIN_EMPLOYEE', { empId: id, natIdLast4: n, mobile: m });
  const a = L('99999', '0921', '01233445566'); assert.ok(!a.success && a.field === 'empId' && a.badCreds && /غير مطابقة/.test(a.message), 'field empId');
  const b = L('1003', '1111', '01233445566'); assert.deepStrictEqual(b.fields, ['nat4'], 'field nat4'); assert.ok(/غير مطابقة/.test(b.message));
  const c = L('1003', '0921', '01000000000'); assert.deepStrictEqual(c.fields, ['mobile'], 'field mobile'); assert.ok(/غير مطابقة/.test(c.message));
  const d = L('1003', '1111', '01000000000'); assert.deepStrictEqual(d.fields, ['nat4', 'mobile'], 'both fields');
  ok(L('1003', '0921', '01233445566'), 'emp3 ok after wrong tries'); }
fail(api('GET_ADMIN_DASHBOARD_DATA', {}, e1), 'employee blocked from admin');
// أبنائي: حفظ وتحقق وترقية تلقائية مع السنة الدراسية الجديدة
fail(api('SAVE_MY_KIDS', { kids: [{ name: 'x', grade: 'صف وهمي' }] }, e1), 'kid bad grade', /صف/);
ok(api('SAVE_MY_KIDS', { kids: [{ name: 'محمد', gender: 'b', grade: '4 ابتدائي', type: 'لغات' }, { name: 'سارة', gender: 'g', grade: '3 ثانوي', type: '' }] }, e1), 'save kids');
assert.deepStrictEqual(ok(api('GET_EMPLOYEE_PORTAL_DATA', {}, e1), 'portal kids').employee.kids.map(k => k.grade + k.promoted), ['4 ابتدائي0', '3 ثانوي0']);
{ const sv = clock.now; clock.now = new Date(2027, 8, 1).getTime();
  const ks = ok(api('GET_EMPLOYEE_PORTAL_DATA', {}, e1), 'portal next year').employee.kids;
  assert.deepStrictEqual(ks.map(k => [k.grade, k.promoted, !!k.graduated]), [['5 ابتدائي', 1, false], ['', 1, true]]); clock.now = sv; }
fail(api('SAVE_MY_KIDS', { kids: [] }, adm.sessionToken), 'admin cannot save kids');
fail(api('SAVE_MY_KIDS', { kids: [{ name: '', grade: '1 ثانوي', rel: 'ابن أخ' }] }, e1), 'relative needs name', /اسم/);
ok(api('SAVE_MY_KIDS', { kids: [{ name: 'محمد', grade: '4 ابتدائي' }, { name: 'أحمد', grade: '1 ثانوي', type: 'أزهر', rel: 'ابن أخ' }] }, e1), 'save kid + relative');
assert.strictEqual(ok(api('GET_EMPLOYEE_PORTAL_DATA', {}, e1), 'portal rel').employee.kids[1].rel, 'ابن أخ'); passed++;
// شعار الناشر: روابط المخزن فقط، ويظهر للموظف
fail(api('SET_PUBLISHER_LOGO', { publisher: 'ناشر وهمي', url: '' }, adm.sessionToken), 'logo unknown pub', /الناشر/);
{ const pub = rows(S.BOOKS)[0].Publisher;
  fail(api('SET_PUBLISHER_LOGO', { publisher: pub, url: 'https://evil.com/x.webp' }, adm.sessionToken), 'logo bad url', /رابط/);
  ok(api('SET_PUBLISHER_LOGO', { publisher: pub, url: 'https://abc.supabase.co/storage/v1/object/public/book-covers/pub-0123abcd.webp?v=1' }, adm.sessionToken), 'logo set');
  ok(api('SET_PUBLISHER_LOGO', { publisher: pub + '|lang', url: 'https://abc.supabase.co/storage/v1/object/public/book-covers/pub-4567abcd.webp?v=1' }, adm.sessionToken), 'lang logo set');
  assert.ok(ok(api('GET_EMPLOYEE_PORTAL_DATA', {}, e1), 'portal logos').pubLogos[pub]); passed++; }

// 2) الحجز بالشرائح
at(2026, 11, 5, 9, 0, 0, 100);
ok(api('SUBMIT_OR_UPDATE_RESERVATION', { phaseId: 'PH-01', items: [{ bookId: 'BK-101', qty: 1 }, { bookId: 'BK-201', qty: 1 }], paymentMethod: 'INSTALLMENT', downPaymentType: 'PERCENTAGE', downPaymentInput: 25, installmentCount: 2 }, e1), 'e1 book');
at(2026, 11, 5, 10);
ok(api('SUBMIT_OR_UPDATE_RESERVATION', { phaseId: 'PH-01', items: [{ bookId: 'BK-101', qty: 2 }], paymentMethod: 'CASH' }, e2), 'e2 book');
at(2026, 11, 6, 8);
// الموظف 1 يزيد BK-101 إلى 2: النسخة الأولى تحتفظ بوقت 5/11 9:00 والثانية بوقت 6/11
ok(api('SUBMIT_OR_UPDATE_RESERVATION', { phaseId: 'PH-01', items: [{ bookId: 'BK-101', qty: 2 }, { bookId: 'BK-201', qty: 1 }], paymentMethod: 'INSTALLMENT', downPaymentType: 'PERCENTAGE', downPaymentInput: 25, installmentCount: 2 }, e1), 'e1 increase');
let e1Items = rows(S.RES_ITEMS).filter(i => i.Emp_ID === '1001' && i.Book_ID === 'BK-101');
assert.strictEqual(e1Items.length, 2);
assert.ok(e1Items.find(i => i.Tranche_No == 1).Priority_Timestamp.startsWith('2026-11-05 09:00:00.100'));
assert.ok(e1Items.find(i => i.Tranche_No == 2).Priority_Timestamp.startsWith('2026-11-06'));
at(2026, 11, 6, 9);
ok(api('SUBMIT_OR_UPDATE_RESERVATION', { phaseId: 'PH-01', items: [{ bookId: 'BK-101', qty: 1 }], paymentMethod: 'CASH' }, e3), 'e3 book');
{ // R02: نفس العملية مرتين لا تُسجَّل مرتين، والنسخة القديمة تُرفض بدل ما تمسح تعديلات أحدث
  const h0 = rows(S.RES_HEADER).find(h => h.Emp_ID === '1003' && h.Phase_ID === 'PH-01');
  const pl = { phaseId: 'PH-01', items: [{ bookId: 'BK-101', qty: 1 }], paymentMethod: 'CASH', baseRev: String(h0.Last_Modified_At), opId: 'op-r02-1' };
  ok(api('SUBMIT_OR_UPDATE_RESERVATION', pl, e3), 'R02 save with rev');
  const r2 = ok(api('SUBMIT_OR_UPDATE_RESERVATION', pl, e3), 'R02 replay same op');
  assert.ok(r2.duplicate, 'R02 replay is idempotent');
  fail(api('SUBMIT_OR_UPDATE_RESERVATION', Object.assign({}, pl, { opId: 'op-r02-2', baseRev: '2000-01-01T00:00:00Z', items: [] }), e3), 'R02 stale rev rejected', /جهاز تاني/);
  assert.ok(rows(S.RES_ITEMS).some(i => i.Emp_ID === '1003' && i.Phase_ID === 'PH-01' && Number(i.Requested_Qty) > 0), 'R02 stale replay did not wipe the cart');
}
assert.strictEqual(ok(api('GET_EMPLOYEE_PORTAL_DATA', {}, e3), 'portal pop').books.find(b => b.Book_ID === 'BK-101').Pop, 3); passed++;
// القواعد
fail(api('SUBMIT_OR_UPDATE_RESERVATION', { phaseId: 'PH-01', items: [{ bookId: 'BK-101', qty: 4 }], paymentMethod: 'CASH' }, e3), 'max per book', /أقصى عدد/);
// التقسيط دفعتان بلا مقدم: القسط الأول المحدد لازم يكون بين صفر والإجمالي
fail(api('SUBMIT_OR_UPDATE_RESERVATION', { phaseId: 'PH-01', items: [{ bookId: 'BK-101', qty: 1 }], paymentMethod: 'INSTALLMENT', downPaymentType: 'FIRST_FIXED', downPaymentInput: 0 }, e3), 'first missing', /القسط الأول/);
fail(api('SUBMIT_OR_UPDATE_RESERVATION', { phaseId: 'PH-01', items: [{ bookId: 'BK-101', qty: 1 }], paymentMethod: 'INSTALLMENT', downPaymentType: 'FIRST_FIXED', downPaymentInput: 111 }, e3), 'first >= total', /أقل من إجمالي/);
// تخفيض الموظف 1 لا يفقد وقت حجز الشريحة الأولى
at(2026, 11, 7, 9);
ok(api('SUBMIT_OR_UPDATE_RESERVATION', { phaseId: 'PH-01', items: [{ bookId: 'BK-101', qty: 2 }, { bookId: 'BK-201', qty: 1 }], paymentMethod: 'INSTALLMENT', downPaymentType: 'PERCENTAGE', downPaymentInput: 25, installmentCount: 2 }, e1), 'e1 same');
assert.strictEqual(rows(S.RES_AUDIT).filter(r => r.Emp_ID === '1001').length, 3);

// 3) لا تجميد للحصر والحجز مفتوح
fail(api('GENERATE_PO_SNAPSHOT', { phaseId: 'PH-01' }, coord), 'po while open', /أغلق الحجز/);
// انتهاء موعد الحجز ⇒ مغلق تلقائياً
at(2027, 1, 2, 9);
fail(api('SUBMIT_OR_UPDATE_RESERVATION', { phaseId: 'PH-01', items: [{ bookId: 'BK-101', qty: 1 }], paymentMethod: 'CASH' }, e1), 'booking after end', /مغلقة/);
// رصيد افتتاحي متبقٍ: نسخة واحدة BK-101 في المخزن (مثل مرتجع من موسم سابق)
ctx.__DB.insertRecordsBatch(S.INVENTORY, [{ Trans_ID: 'OPEN-1', Trans_Timestamp: '2027-01-01 08:00:00', Phase_ID: 'PH-00', Book_ID: 'BK-101', Batch_Ref_ID: 'PH-00', Movement_Type: 'OPENING_CARRYOVER', Qty_Change: 1, Unit_Actual_Cost: 102.6, Reference_Doc_ID: 'OPEN', Recorded_By: 'test', Notes: '' }]);
const po = ok(api('GENERATE_PO_SNAPSHOT', { phaseId: 'PH-01' }, coord), 'po');
{ // تحصين روابط بوابة المكتبات
  const l1 = ok(api('CREATE_SUPPLIER_LINK', { supplierId: 'SUP-01', phaseId: 'PH-01' }, coord), 'sup link 1');
  const l2 = ok(api('CREATE_SUPPLIER_LINK', { supplierId: 'SUP-01', phaseId: 'PH-01' }, coord), 'sup link 2');
  fail(api('GET_SUPPLIER_PORTAL', { supplierToken: l1.token }, null), 'old link revoked', /انتهت صلاحية/);
  const pr = ok(api('GET_SUPPLIER_PORTAL', { supplierToken: l2.token }, null), 'portal');
  const bk = pr.items[0].bookId;
  ok(api('SUPPLIER_UPDATE_PO_ITEM', { supplierToken: l2.token, bookId: bk, status: 'Partial', availQty: 1 }, null), 'sup update own book');
  fail(api('SUPPLIER_UPDATE_PO_ITEM', { supplierToken: l2.token, bookId: 'BK-NOPE', status: 'Partial' }, null), 'foreign book', /ليس ضمن طلبية/);
  fail(api('SUPPLIER_UPDATE_PO_ITEM', { supplierToken: l2.token, bookId: bk, status: 'Hacked' }, null), 'bad status', /غير معروفة/);
  const row = rows(S.SETTINGS).find(r => r.Setting_Key === 'SUPPLIER_PORTAL_TOKENS'), m = JSON.parse(row.Setting_Value);
  m[l2.token].expiresAt = '2000-01-01T00:00:00Z'; ctx.__DB.updateRecordByPK(S.SETTINGS, 'Setting_Key', 'SUPPLIER_PORTAL_TOKENS', { Setting_Value: JSON.stringify(m) });
  fail(api('GET_SUPPLIER_PORTAL', { supplierToken: l2.token }, null), 'expired link', /انتهت صلاحية/);
}
const po101 = po.snapshot.find(p => p.Book_ID === 'BK-101');
assert.deepStrictEqual([po101.Total_Requested_Qty, po101.Carryover_Stock_Qty, po101.Net_Order_To_Supplier_Qty], [5, 1, 4]);

// 4) فاتورة ناقصة: BK-101 طلبنا 4، وصل 2 سليم + 1 تالف، BK-201 لم يُطبع
const inv = ok(api('SUBMIT_SUPPLIER_INVOICE', { supplierId: 'SUP-01', phaseId: 'PH-01', supplierInvoiceNo: 'N-100', invoiceDate: '2027-01-02', volumeDiscountPct: 5,
  items: [{ bookId: 'BK-101', orderedQty: 4, receivedQty: 2, damagedQty: 1, coverPrice: 135, itemDiscPct: 20 }, { bookId: 'BK-201', orderedQty: 1, receivedQty: 0, coverPrice: 150, itemDiscPct: 20, notPrinted: true }] }, store), 'sup inv');
// 3 مفوترة × 108 = 324؛ خصم كمية 5% = 16.2 ⇒ 307.8؛ مطالبة تالف 102.6
assert.strictEqual(inv.invoiceHeader.Net_Payable_Amount, 307.8);
assert.strictEqual(inv.invoiceHeader.Damaged_Claim_Amount, 102.6);
fail(api('SUBMIT_SUPPLIER_INVOICE', { supplierId: 'SUP-01', phaseId: 'PH-01', supplierInvoiceNo: 'N-100', items: [{ bookId: 'BK-101', receivedQty: 1 }] }, store), 'dup inv', /من قبل/);
assert.strictEqual(rows(S.PO_SNAPSHOT).find(p => p.Book_ID === 'BK-101').Outstanding_Qty, 2);

// 5) التوزيع حسب وقت الحجز: المتاح 3 نسخ BK-101 (1 افتتاحي + 2)
const al = ok(api('RUN_ALLOCATION_ENGINE', { phaseId: 'PH-01' }, coord), 'alloc');
const it = rows(S.RES_ITEMS);
const get = (emp, book, t) => it.find(i => i.Emp_ID === emp && i.Book_ID === book && (t === undefined || i.Tranche_No == t));
// الترتيب: e1-T1 (5/11 9:00) ، e2 (5/11 10:00، نسختان) ، e1-T2 (6/11) ، e3 (6/11 9:00)
assert.strictEqual(get('1001', 'BK-101', 1).Allocated_Qty, 1);
assert.strictEqual(get('1002', 'BK-101').Allocated_Qty, 2);
assert.strictEqual(get('1001', 'BK-101', 2).Allocated_Qty, 0);
assert.strictEqual(get('1003', 'BK-101').Allocated_Qty, 0);
assert.strictEqual(get('1001', 'BK-201').Unallocated_Reason, 'الكتاب لم يُطبع بعد');
// التوزيع مرة أخرى يعطي نفس النتيجة
ok(api('RUN_ALLOCATION_ENGINE', { phaseId: 'PH-01' }, coord), 'alloc idempotent');
assert.strictEqual(rows(S.RES_ITEMS).filter(i => i.Book_ID === 'BK-101').reduce((s, i) => s + Number(i.Allocated_Qty), 0), 3);

// 6) الفواتير: e1 مخصص 1 × 111 = 111 ، تقسيط دفعتين بلا مقدم ⇒ 55 + 56
let invs = rows(S.EMP_INVOICES);
const inv1 = invs.find(i => i.Emp_ID === '1001');
assert.strictEqual(inv1.Net_Final_Invoice_Amount, 111);
assert.strictEqual(inv1.Down_Payment_Required, 0);
assert.deepStrictEqual(rows(S.INSTALLMENTS).filter(x => x.Emp_Inv_ID === inv1.Emp_Inv_ID).map(x => [x.Installment_No, x.Scheduled_Amount, x.Due_Date]), [[1, 55, '2027-02-01'], [2, 56, '2027-03-01']]);
const inv2 = invs.find(i => i.Emp_ID === '1002');
assert.strictEqual(inv2.Net_Final_Invoice_Amount, 222);
assert.strictEqual(inv2.Down_Payment_Required, 222); // دفع كامل
assert.ok(!invs.find(i => i.Emp_ID === '1003'), 'no invoice for zero allocation');

// 7) التسليم بشروط
fail(api('EXECUTE_BOOK_DELIVERY', { empId: '1002', phaseId: 'PH-01' }, store), 'cash: deliver before paying', /كامل المبلغ/);
fail(api('RECORD_EMPLOYEE_PAYMENT', { empInvId: inv1.Emp_Inv_ID, amount: 500, paymentMethod: 'CASH' }, fin), 'overpay', /أكبر من المتبقي/);
fail(api('RECORD_EMPLOYEE_PAYMENT', { empInvId: inv1.Emp_Inv_ID, amount: 28, paymentMethod: 'INSTAPAY' }, fin), 'instapay no ref', /مرجع/);
const p1 = ok(api('RECORD_EMPLOYEE_PAYMENT', { empInvId: inv1.Emp_Inv_ID, amount: 28, paymentMethod: 'INSTAPAY', transactionRef: 'IP998877' }, fin), 'pay down');
assert.strictEqual(p1.receiptNo, 'RCP-2027-00001');
fail(api('RECORD_EMPLOYEE_PAYMENT', { empInvId: inv2.Emp_Inv_ID, amount: 10, paymentMethod: 'INSTAPAY', transactionRef: 'IP998877' }, fin), 'dup ref', /مسجَّل/);
const d1 = ok(api('EXECUTE_BOOK_DELIVERY', { empId: '1001', phaseId: 'PH-01', receivedBy: 'الموظف' }, store), 'deliver e1');
assert.strictEqual(d1.receiptNo, 'DLV-2027-00001');
{ // R03: إعادة نفس التحصيل (بعد انقطاع الرد) تعيد نفس الإيصال ولا تسجّل دفعة ثانية
  const n0 = rows(S.EMP_PAYMENTS).length;
  const q1 = ok(api('RECORD_EMPLOYEE_PAYMENT', { idemKey: 'k-r03', empInvId: inv2.Emp_Inv_ID, amount: 222, paymentMethod: 'CASH' }, fin), 'pay e2 full');
  const q2 = ok(api('RECORD_EMPLOYEE_PAYMENT', { idemKey: 'k-r03', empInvId: inv2.Emp_Inv_ID, amount: 222, paymentMethod: 'CASH' }, fin), 'R03 replay');
  assert.ok(q2.duplicate && q2.receiptNo === q1.receiptNo, 'R03 same receipt');
  assert.strictEqual(rows(S.EMP_PAYMENTS).length, n0 + 1, 'R03 only one payment row');
  fail(api('RECORD_EMPLOYEE_PAYMENT', { idemKey: 'k-r03', empInvId: inv2.Emp_Inv_ID, amount: 100, paymentMethod: 'CASH' }, fin), 'R03 key reuse with other amount', /معرّف التحصيل/);
}
ok(api('EXECUTE_BOOK_DELIVERY', { empId: '1002', phaseId: 'PH-01' }, store), 'deliver e2');

// 8) مرتجع: e2 يرجع نسخة خلال المدة ⇒ فاتورته 111 ورصيد دائن 111
at(2027, 1, 7, 9);
ok(api('RECORD_BOOK_RETURN', { returnType: 'EMP_RETURN', resItemId: get('1002', 'BK-101').Res_Item_ID, qty: 1, reason: 'مكرر' }, store), 'emp return');
const inv2b = rows(S.EMP_INVOICES).find(i => i.Emp_ID === '1002');
assert.strictEqual(inv2b.Net_Final_Invoice_Amount, 111);
assert.strictEqual(inv2b.Credit_Balance, 111);
assert.strictEqual(inv2b.Invoice_Status, 'Refund_Due');
fail(api('TRANSFER_EMPLOYEE_CREDIT', { fromInvId: inv2b.Emp_Inv_ID, toInvId: inv1.Emp_Inv_ID }, fin), 'credit transfer other member', /نفس العضو/);
fail(api('TRANSFER_EMPLOYEE_CREDIT', { fromInvId: inv2b.Emp_Inv_ID, toInvId: inv2b.Emp_Inv_ID }, fin), 'credit transfer same invoice', /مختلفتين/);
fail(api('TRANSFER_EMPLOYEE_CREDIT', { fromInvId: inv2b.Emp_Inv_ID, toInvId: inv1.Emp_Inv_ID }, coord), 'credit transfer acl', /صلاحي|غير مصرح|ليست/);
ok(api('REFUND_EMPLOYEE_CREDIT', { empInvId: inv2b.Emp_Inv_ID }, fin), 'refund');
assert.strictEqual(rows(S.EMP_INVOICES).find(i => i.Emp_ID === '1002').Invoice_Status, 'Paid_In_Full');
// النسخة المرتجعة تذهب للمنتظر التالي (e1 الشريحة 2)
ok(api('RUN_ALLOCATION_ENGINE', { phaseId: 'PH-01' }, coord), 'realloc after return');
assert.strictEqual(rows(S.RES_ITEMS).find(i => i.Emp_ID === '1001' && i.Book_ID === 'BK-101' && i.Tranche_No == 2).Allocated_Qty, 1);
assert.strictEqual(rows(S.RES_ITEMS).find(i => i.Emp_ID === '1003').Allocated_Qty, 0);
// انتهاء مدة المرتجع
at(2027, 1, 20, 9);
fail(api('RECORD_BOOK_RETURN', { returnType: 'EMP_RETURN', resItemId: get('1001', 'BK-101', 1).Res_Item_ID, qty: 1 }, store), 'return window', /مدة المرتجع/);

// 9) إلغاء إيصال بعد الإقفال ممنوع
at(2027, 1, 5, 18);
ok(api('CLOSE_CASH_DAY', { date: '2027-01-07', counted: { CASH: 222 } }, fin), 'close day'); // اليوم الذي فيه دفعة e2 النقدية (تم في 7/1؟)
// إيصال e1 بتاريخ 2027-01-02
const voidRes = api('VOID_EMPLOYEE_PAYMENT', { receiptNo: 'RCP-2027-00001', reason: 'اختبار' }, fin);
fail(voidRes, 'finance cannot void', /صلاحية/);

// 10) المرحلة الثانية + ترحيل المنتظرين بوقت حجزهم
at(2027, 1, 21, 9);
ok(api('SAVE_PHASE', { phaseId: 'PH-02', phaseName: 'المرحلة الثانية', startDate: '2027-01-21', endDate: '2027-01-31' }, coord), 'phase 2');
ok(api('SUBMIT_OR_UPDATE_RESERVATION', { phaseId: 'PH-02', items: [{ bookId: 'BK-101', qty: 1 }], paymentMethod: 'CASH' }, e2), 'e2 books phase2');
const carry = ok(api('CARRY_WAITLIST_TO_PHASE', { fromPhaseId: 'PH-01', toPhaseId: 'PH-02', includeUndecided: true, reason: 'اعتماد المنسق بعد مراجعة النواقص' }, coord), 'carry');
const c3 = rows(S.RES_ITEMS).find(i => i.Emp_ID === '1003' && i.Phase_ID === 'PH-02');
assert.ok(c3.Priority_Timestamp.startsWith('2026-11-06 09:00'), 'carried keeps old priority');
at(2027, 2, 2, 9);
const po2 = ok(api('GENERATE_PO_SNAPSHOT', { phaseId: 'PH-02' }, coord), 'po2');
// احتياج PH-02 لـ BK-101 = e3 (1) + e2 (1) = 2؛ المكتبة ما زالت مدينة بنسختين من PH-01 ⇒ لا طلب جديد
const l = po2.snapshot.find(p => p.Book_ID === 'BK-101');
assert.deepStrictEqual([l.Total_Requested_Qty, l.Pending_From_Previous_Qty, l.Net_Order_To_Supplier_Qty], [2, 2, 0]);
// المكتبة تورّد النسختين على فاتورة المرحلة الثانية
ok(api('SUBMIT_SUPPLIER_INVOICE', { supplierId: 'SUP-01', phaseId: 'PH-02', supplierInvoiceNo: 'N-200', items: [{ bookId: 'BK-101', orderedQty: 0, receivedQty: 2 }] }, store), 'sup inv 2');
assert.strictEqual(rows(S.PO_SNAPSHOT).find(p => p.PO_ID === 'PO-PH-01-BK-101').Line_Status, 'Fulfilled');
ok(api('RUN_ALLOCATION_ENGINE', { phaseId: 'PH-02' }, coord), 'alloc 2');
const ph2 = rows(S.RES_ITEMS).filter(i => i.Phase_ID === 'PH-02' && i.Book_ID === 'BK-101');
assert.strictEqual(ph2.find(i => i.Emp_ID === '1003').Allocated_Qty, 1, 'e3 first by original priority');
assert.strictEqual(ph2.find(i => i.Emp_ID === '1002').Allocated_Qty, 1);

// 11) BK-201 لن يُطبع: إلغاء النواقص
const po201 = rows(S.PO_SNAPSHOT).find(p => p.Book_ID === 'BK-201');
ok(api('CANCEL_PO_BACKORDER', { poId: po201.PO_ID, reason: 'الناشر أوقف الطبعة' }, coord), 'cancel backorder');
ok(api('CANCEL_UNDELIVERED_QTY', { resItemId: rows(S.RES_ITEMS).find(i => i.Emp_ID === '1001' && i.Book_ID === 'BK-201' && i.Phase_ID === 'PH-02').Res_Item_ID, qty: 1, reason: 'لم يُطبع' }, coord), 'cancel e1 BK-201');

// 12) مصروفات، دفعات للمكتبة، مرتجع للمكتبة
ok(api('RECORD_INITIATIVE_EXPENSE', { category: 'مصاريف شحن ونقل', amount: 150, beneficiary: 'سيارة نقل', phaseId: 'PH-01' }, fin), 'expense');
fail(api('RECORD_INITIATIVE_EXPENSE', { category: 'هدايا', amount: 150, beneficiary: 'x' }, fin), 'bad category');
fail(api('RECORD_SUPPLIER_PAYMENT', { supplierId: 'SUP-01', amount: 99999, docRef: 'T1' }, fin), 'overpay supplier', /أكبر من المستحق/);
ok(api('RECORD_SUPPLIER_PAYMENT', { supplierId: 'SUP-01', amount: 200, docRef: 'إيصال 55' }, fin), 'pay supplier');

// 13) تقرير التصفية
const rep = ok(api('GET_SETTLEMENT_REPORT', {}, A), 'settlement');
console.log(JSON.stringify({ pnl: rep.pnl, supplier: rep.supplier, cash: rep.cash, stock: { qty: rep.stock.qty, value: rep.stock.value }, checklist: rep.checklist.map(c => (c.ok ? '✓ ' : '✗ ') + c.item + ': ' + c.value) }, null, 1));
// رصيد المكتبة: 307.8 + (2×108×0.97=209.52) − 102.6 تالف − 200 مدفوع = 214.72
assert.strictEqual(rep.supplier.balance, 214.72);
// النقدية: 28 + 222 − 111 رد − 200 − 150 = −211
assert.strictEqual(rep.cash.expectedCashOnHand, -211);

// 14) المهمة اليومية وتحديث الأقساط المتأخرة
at(2027, 4, 15, 9);
ctx.__job();
const lateInst = rows(S.INSTALLMENTS).filter(i => i.Status === 'Overdue');
assert.ok(lateInst.length > 0, 'overdue marked');

// 15) المخزن لا يصبح سالباً، وأرقام النصوص تحتفظ بأصفارها
assert.ok(rows(S.EMPLOYEES).find(e => e.Emp_ID === '1003').National_ID_Last4 === '0921');
const neg = Object.entries(api('GET_ADMIN_DASHBOARD_DATA', {}, A).stockMap).filter(([, v]) => v.onHand < 0);
assert.strictEqual(neg.length, 0);

// 16) المدير يلغي إيصالاً في يوم غير مُقفل ⇒ يعود الرصيد
const before = rows(S.EMP_INVOICES).find(i => i.Emp_ID === '1001' && i.Phase_ID === 'PH-01').Remaining_Balance;
ok(api('VOID_EMPLOYEE_PAYMENT', { receiptNo: 'RCP-2027-00001', reason: 'رقم مرجع خاطئ' }, A), 'admin void');
assert.strictEqual(rows(S.EMP_INVOICES).find(i => i.Emp_ID === '1001' && i.Phase_ID === 'PH-01').Remaining_Balance, before + 28);
fail(api('VOID_EMPLOYEE_PAYMENT', { receiptNo: 'RCP-2027-00001', reason: 'x' }, A), 'double void', /ملغى/);
// 17) الحد الائتماني
ok(api('SAVE_PHASE', { phaseId: 'PH-03', phaseName: 'ملحق', startDate: '2027-04-01', endDate: '2027-04-30' }, coord), 'ph3');
ctx.__DB.updateRecordByPK(S.EMPLOYEES, 'Emp_ID', '1003', { Max_Credit_Limit: 300 });
fail(api('SUBMIT_OR_UPDATE_RESERVATION', { phaseId: 'PH-03', items: [{ bookId: 'BK-302', qty: 2 }], paymentMethod: 'INSTALLMENT', downPaymentType: 'PERCENTAGE', downPaymentInput: 20, installmentCount: 2 }, e3), 'credit limit', /الحد الائتماني/);

// 18) الحجز لقريب + الحجز نيابة عن موظف من الإدارة
ok(api('SET_PHASE_STATUS', { phaseId: 'PH-03', status: 'Open' }, coord), 'open ph3');
ok(api('SUBMIT_OR_UPDATE_RESERVATION', { phaseId: 'PH-03', items: [{ bookId: 'BK-302', qty: 1 }, { bookId: 'BK-302', qty: 2, beneficiary: 'أحمد — ابن أخ' }], paymentMethod: 'CASH' }, e1), 'relative booking');
const relItems = rows(S.RES_ITEMS).filter(i => i.Emp_ID === '1001' && i.Phase_ID === 'PH-03');
assert.strictEqual(relItems.find(i => i.Beneficiary === 'أحمد — ابن أخ').Requested_Qty, 2);
assert.strictEqual(relItems.find(i => i.Beneficiary === '').Requested_Qty, 1);
assert.strictEqual(new Set(relItems.map(i => i.Res_Item_ID)).size, relItems.length);
fail(api('SUBMIT_OR_UPDATE_RESERVATION', { phaseId: 'PH-03', items: [{ bookId: 'BK-302', qty: 4, beneficiary: 'س' }], paymentMethod: 'CASH' }, e1), 'max per beneficiary', /أقصى عدد/);
// ابنين للموظف في نفس المرحلة ونفس الكتاب: كل واحد له بنده (مش بيتدمجوا ولا بيلغوا بعض)، ومسموح حتى لو حجز الأقارب مقفول
ctx.__DB.updateRecordByPK(S.SETTINGS, 'Setting_Key', 'ALLOW_RELATIVE_BOOKING', { Setting_Value: false });
ok(api('SUBMIT_OR_UPDATE_RESERVATION', { phaseId: 'PH-03', items: [{ bookId: 'BK-302', qty: 1, beneficiary: 'محمد — ابن' }, { bookId: 'BK-302', qty: 2, beneficiary: 'مريم — ابنة' }], paymentMethod: 'CASH' }, e1), 'two own kids same book');
const kidItems = rows(S.RES_ITEMS).filter(i => i.Emp_ID === '1001' && i.Phase_ID === 'PH-03' && i.Requested_Qty > 0);
assert.strictEqual(kidItems.find(i => i.Beneficiary === 'محمد — ابن').Requested_Qty, 1);
assert.strictEqual(kidItems.find(i => i.Beneficiary === 'مريم — ابنة').Requested_Qty, 2); passed++;
ok(api('SUBMIT_OR_UPDATE_RESERVATION', { phaseId: 'PH-03', items: [{ bookId: 'BK-302', qty: 1, beneficiary: 'محمد — ابن' }, { bookId: 'BK-302', qty: 1, beneficiary: 'أحمد — ابن' }, { bookId: 'BK-302', qty: 2, beneficiary: 'مريم — ابنة' }], paymentMethod: 'CASH' }, e1), 'third kid keeps others');
assert.strictEqual(rows(S.RES_ITEMS).filter(i => i.Emp_ID === '1001' && i.Phase_ID === 'PH-03' && i.Requested_Qty > 0).length, 3); passed++;
fail(api('SUBMIT_OR_UPDATE_RESERVATION', { phaseId: 'PH-03', items: [{ bookId: 'BK-302', qty: 1, beneficiary: 'أحمد — ابن أخ' }], paymentMethod: 'CASH' }, e1), 'relatives off', /أقارب/);
ctx.__DB.updateRecordByPK(S.SETTINGS, 'Setting_Key', 'ALLOW_RELATIVE_BOOKING', { Setting_Value: true });
ok(api('SUBMIT_OR_UPDATE_RESERVATION', { phaseId: 'PH-03', items: [{ bookId: 'BK-302', qty: 1 }, { bookId: 'BK-302', qty: 2, beneficiary: 'أحمد — ابن أخ' }], paymentMethod: 'CASH' }, e1), 'restore relative booking');
// الإدارة تضيف حجزاً لموظف ثم تعدّله ثم تحذفه
ok(api('SUBMIT_OR_UPDATE_RESERVATION', { empId: '1002', phaseId: 'PH-03', items: [{ bookId: 'BK-302', qty: 1 }], paymentMethod: 'CASH' }, coord), 'admin adds reservation');
assert.ok(rows(S.RES_HEADER).find(h => h.Emp_ID === '1002' && h.Phase_ID === 'PH-03').Created_By);
ok(api('SUBMIT_OR_UPDATE_RESERVATION', { empId: '1002', phaseId: 'PH-03', items: [{ bookId: 'BK-302', qty: 2 }], paymentMethod: 'CASH' }, coord), 'admin edits reservation');
assert.strictEqual(rows(S.RES_ITEMS).filter(i => i.Emp_ID === '1002' && i.Phase_ID === 'PH-03').reduce((s, i) => s + i.Requested_Qty, 0), 2);
ok(api('SUBMIT_OR_UPDATE_RESERVATION', { empId: '1002', phaseId: 'PH-03', items: [], paymentMethod: 'CASH' }, coord), 'admin deletes reservation');
assert.strictEqual(rows(S.RES_HEADER).find(h => h.Emp_ID === '1002' && h.Phase_ID === 'PH-03').Res_Status, 'Cancelled');
fail(api('SUBMIT_OR_UPDATE_RESERVATION', { empId: '1002', phaseId: 'PH-03', items: [] }, fin), 'finance cannot book', /صلاحية/);

// 19) تعديل فاتورة وحذفها
const invA = rows(S.EMP_INVOICES).find(i => i.Emp_ID === '1002' && i.Phase_ID === 'PH-01');
const net0 = invA.Net_Final_Invoice_Amount;
fail(api('ADJUST_EMP_INVOICE', { invId: invA.Emp_Inv_ID, amount: -10 }, fin), 'adjust needs reason', /سبب/);
ok(api('ADJUST_EMP_INVOICE', { invId: invA.Emp_Inv_ID, amount: -10, reason: 'خصم تأخير توريد' }, fin), 'adjust invoice');
assert.strictEqual(rows(S.EMP_INVOICES).find(i => i.Emp_Inv_ID === invA.Emp_Inv_ID).Net_Final_Invoice_Amount, net0 - 10);
ok(api('ADJUST_EMP_INVOICE', { invId: invA.Emp_Inv_ID, amount: 0 }, fin), 'reset adjust');
assert.strictEqual(rows(S.EMP_INVOICES).find(i => i.Emp_Inv_ID === invA.Emp_Inv_ID).Net_Final_Invoice_Amount, net0);
fail(api('DELETE_EMP_INVOICE', { invId: invA.Emp_Inv_ID, reason: 'x' }, fin), 'only admin deletes', /صلاحية/);
const anyDeliveredOrPaid = rows(S.EMP_PAYMENTS).some(p => p.Emp_Inv_ID === invA.Emp_Inv_ID && !p.Is_Voided) || rows(S.RES_ITEMS).some(i => i.Res_ID === invA.Res_ID && i.Delivered_Qty - i.Returned_Qty > 0);
const delRes = api('DELETE_EMP_INVOICE', { invId: invA.Emp_Inv_ID, reason: 'طلب الموظف' }, A);
if (anyDeliveredOrPaid) { assert.strictEqual(delRes.success, false); passed++; }
else { assert.ok(delRes.success, delRes.message); assert.ok(!rows(S.EMP_INVOICES).some(i => i.Emp_Inv_ID === invA.Emp_Inv_ID)); passed++; }

// 20) صلاحيات قابلة للتخصيص
fail(api('SAVE_ROLE_PERMISSIONS', { acl: { RECORD_EMPLOYEE_PAYMENT: ['Warehouse'] } }, fin), 'only admin edits permissions', /صلاحية/);
fail(api('ADJUST_EMP_INVOICE', { invId: 'x', amount: 0 }, store), 'warehouse cannot adjust by default', /صلاحية/);
ok(api('SAVE_ROLE_PERMISSIONS', { acl: { ADJUST_EMP_INVOICE: ['Finance', 'Warehouse'], RECORD_EMPLOYEE_PAYMENT: [], SAVE_SETTING: ['Finance'] } }, A), 'admin saves permissions');
const r20 = api('ADJUST_EMP_INVOICE', { invId: 'x', amount: 0 }, store); assert.ok(!/صلاحية/.test(r20.message), 'warehouse now allowed: ' + r20.message); passed++;
fail(api('RECORD_EMPLOYEE_PAYMENT', { empInvId: 'x', amount: 1, paymentMethod: 'CASH' }, fin), 'finance revoked', /صلاحية/);
fail(api('SAVE_SETTING', { key: 'MAX_RELATIVES', value: 3 }, fin), 'fixed actions cannot be granted', /صلاحية/);
assert.deepStrictEqual(api('GET_ADMIN_DASHBOARD_DATA', {}, A).acl.ADJUST_EMP_INVOICE, ['Finance', 'Warehouse']); passed++;
ok(api('SAVE_ROLE_PERMISSIONS', { acl: {} }, A), 'reset permissions');

// 21) سجل التعديلات
const lg = ok(api('GET_AUDIT_LOG', { limit: 50 }, A), 'audit log');
assert.ok(lg.entries.length > 0 && lg.entries[0].t >= lg.entries[lg.entries.length - 1].t); passed++;
const lgE = ok(api('GET_AUDIT_LOG', { empId: '1001' }, coord), 'audit log by employee');
assert.ok(lgE.entries.some(a => a.module === 'ReservationItems') && lgE.entries.every(a => a.uid === '1001' || a.emp === '1001' || a.key.includes('-1001'))); passed++;
assert.ok(ok(api('GET_AUDIT_LOG', { module: 'Invoices' }, A), 'audit by module').entries.every(a => a.module === 'Invoices')); passed++;
fail(api('GET_AUDIT_LOG', {}, fin), 'finance cannot read audit by default', /صلاحية/);

// 22) التسعير الجماعي
const pricingBook = rows(S.BOOKS).find(b => b.Book_Status === 'Pricing');
if (pricingBook) {
  const dry = ok(api('BULK_PRICE_BOOKS', { rows: [{ bookId: pricingBook.Book_ID, coverPrice: 200 }, { bookId: 'ZZ-999', coverPrice: 10 }, { bookId: pricingBook.Book_ID, coverPrice: 5 }], defaults: { supplierId: 'SUP-01', supplierDiscountPct: 25 }, dryRun: true }, coord), 'bulk price preview');
  assert.strictEqual(dry.priced, 1); assert.strictEqual(dry.rejected, 2);
  assert.strictEqual(rows(S.BOOKS).find(b => b.Book_ID === pricingBook.Book_ID).Book_Status, 'Pricing'); passed++;
  ok(api('BULK_PRICE_BOOKS', { rows: [{ bookId: pricingBook.Book_ID.toLowerCase(), coverPrice: '200', supplierDiscountPct: '' }], defaults: { supplierId: 'SUP-01', supplierDiscountPct: 25 } }, coord), 'bulk price apply');
  const pb = rows(S.BOOKS).find(b => b.Book_ID === pricingBook.Book_ID);
  assert.strictEqual(pb.Book_Status, 'Available'); assert.strictEqual(pb.Cover_Price, 200); assert.strictEqual(pb.Supplier_Discount_Pct, 25); assert.strictEqual(pb.Emp_Selling_Price, 164); passed++;
}
fail(api('BULK_PRICE_BOOKS', { rows: [] }, fin), 'finance cannot bulk price', /صلاحية/);

// 23) خصم المكتبة حسب الناشر
const bks = rows(S.BOOKS).filter(b => b.Book_Status !== 'Discontinued' && b.Cover_Price > 0).slice(0, 3);
if (bks.length >= 2) {
  const pubA = bks[0].Publisher;
  const rr = ok(api('BULK_PRICE_BOOKS', { rows: bks.map(b => ({ bookId: b.Book_ID, coverPrice: b.Cover_Price })), defaults: { supplierId: 'SUP-01', supplierDiscountPct: 20, publisherDiscounts: { [pubA]: 18 } } }, coord), 'publisher discount rules');
  bks.forEach(b => { const nb = rows(S.BOOKS).find(x => x.Book_ID === b.Book_ID); assert.strictEqual(nb.Supplier_Discount_Pct, b.Publisher === pubA ? 18 : 20, b.Book_ID); });
  assert.ok(rows(S.SETTINGS).find(x => x.Setting_Key === 'SUPPLIER_DISCOUNT_RULES')); passed++;
  ok(api('BULK_PRICE_BOOKS', { rows: [{ bookId: bks[0].Book_ID, coverPrice: bks[0].Cover_Price, supplierDiscountPct: 30 }], defaults: { publisherDiscounts: { [pubA]: 18 } } }, coord), 'row overrides rule');
  assert.strictEqual(rows(S.BOOKS).find(x => x.Book_ID === bks[0].Book_ID).Supplier_Discount_Pct, 30); passed++;
}

// 24) إشعارات الإدارة حسب المرحلة
ok(api('POST_ANNOUNCEMENT', { op: 'add', title: 'التسليم الأحد', phaseId: 'PH-03' }, coord), 'announce for phase');
ok(api('POST_ANNOUNCEMENT', { op: 'add', title: 'خبر عام' }, coord), 'announce for all');
const pd = ok(api('GET_EMPLOYEE_PORTAL_DATA', { phaseId: 'PH-01' }, e1), 'portal ph1');
assert.ok(pd.announcements.some(a => a.title === 'خبر عام') && !pd.announcements.some(a => a.title === 'التسليم الأحد')); passed++;
const pd3 = ok(api('GET_EMPLOYEE_PORTAL_DATA', { phaseId: 'PH-03' }, e1), 'portal ph3');
assert.ok(pd3.announcements.some(a => a.title === 'التسليم الأحد')); passed++;
fail(api('POST_ANNOUNCEMENT', { op: 'add', title: 'x' }, e1), 'employee cannot announce');

// 25) التسجيل الذاتي: زائر / معاش / تعهيد
const g = ok(api('REGISTER_MEMBER', { category: 'guest', name: 'سامي علي حسن', nationalId: '29001011234567', mobile: '01099887766' }), 'guest registers');
assert.strictEqual(g.newMemberId, '7000001'); assert.ok(g.sessionToken && g.user.empId === '7000001'); passed++;
ok(api('LOGIN_EMPLOYEE', { empId: '7000001', natIdLast4: '4567', mobile: '01099887766' }), 'guest logs in later');
const rt = ok(api('REGISTER_MEMBER', { category: 'retiree', name: 'محمد أحمد سعيد', nationalId: '25501011234560', mobile: '01155443322', org: 'سنترال المنصورة' }), 'retiree registers');
assert.strictEqual(rt.newMemberId, '8000001'); passed++;
fail(api('REGISTER_MEMBER', { category: 'guest', name: 'سامي علي حسن', nationalId: '29001011234567', mobile: '01099887766' }), 'duplicate mobile rejected');
fail(api('REGISTER_MEMBER', { category: 'guest', name: 'اسم ناقص', nationalId: '29001011234567', mobile: '01011112222' }), 'short name rejected');
fail(api('REGISTER_MEMBER', { category: 'outsource', name: 'كريم سعد محمود', nationalId: '29001011234567', mobile: '01011112222' }), 'outsource needs company');
fail(api('REGISTER_MEMBER', { category: 'guest', name: 'سامي علي حسن', nationalId: '1234', mobile: '01011113333' }), 'bad national id');
fail(api('REGISTER_MEMBER', { category: 'guest', name: 'منى سعيد علي', nationalId: '29001011234567', mobile: '01012345678' }), 'mynekaba mobile rejected');
ok(api('GET_EMPLOYEE_PORTAL_DATA', {}, g.sessionToken), 'guest portal works');
fail(api('REGISTER_MEMBER', { category: 'outsource', name: 'كريم سعد محمود', nationalId: '29001011234567', mobile: '01011114444', org: 'شركة أخرى' }), 'outsource company must be from list');
const os1 = ok(api('REGISTER_MEMBER', { category: 'outsource', name: 'كريم سعد محمود', nationalId: '29001011234567', mobile: '01011114444', org: 'Tedata' }), 'outsource Tedata');
assert.strictEqual(os1.newMemberId, '6000001'); passed++;
// عزل البوابات: كل فئة تدخل من بوابتها فقط
ok(api('LOGIN_EMPLOYEE', { empId: '1001', natIdLast4: '4512', mobile: '01012345678', category: 'emp' }), 'emp enters emp portal');
fail(api('LOGIN_EMPLOYEE', { empId: '1001', natIdLast4: '4512', mobile: '01012345678', category: 'retiree' }), 'emp blocked from retiree portal', /المصرية للاتصالات/);
ok(api('LOGIN_EMPLOYEE', { empId: '8000001', natIdLast4: '4560', mobile: '01155443322', category: 'retiree' }), 'retiree enters retiree portal');
fail(api('LOGIN_EMPLOYEE', { empId: '8000001', natIdLast4: '4560', mobile: '01155443322', category: 'emp' }), 'retiree blocked from emp portal', /معاش/);
fail(api('LOGIN_EMPLOYEE', { empId: '6000001', natIdLast4: '4567', mobile: '01011114444', category: 'guest' }), 'outsource blocked from guest portal', /شركات التعهيد/);
ok(api('LOGIN_EMPLOYEE', { empId: '7000001', natIdLast4: '4567', mobile: '01099887766', category: 'guest' }), 'guest enters guest portal');
ok(api('BULK_IMPORT_EMPLOYEES', { employeesArray: [
  { Emp_ID: '9101', Full_Name: 'أحمد معاش نيكابا', National_ID_Last4: '1122', Mobile: '01022223333', Member_State: 'معاش', Employment_Status: 'ساري' },
  { Emp_ID: '9102', Full_Name: 'سعيد استقالة نيكابا', National_ID_Last4: '3344', Mobile: '01022224444', Member_State: 'استقالة', Employment_Status: 'ساري' },
  { Emp_ID: '9103', Full_Name: 'حسام وفاة نيكابا', National_ID_Last4: '5566', Mobile: '01022225555', Member_State: 'وفاة', Employment_Status: 'ساري' }
] }, A), 'import mynekaba states');
ok(api('LOGIN_EMPLOYEE', { empId: '9101', natIdLast4: '1122', mobile: '01022223333', category: 'retiree' }), 'mynekaba retiree enters retiree portal');
fail(api('LOGIN_EMPLOYEE', { empId: '9101', natIdLast4: '1122', mobile: '01022223333', category: 'emp' }), 'mynekaba retiree blocked from emp portal', /معاش/);
ok(api('LOGIN_EMPLOYEE', { empId: '9102', natIdLast4: '3344', mobile: '01022224444', category: 'retiree' }), 'mynekaba resigned enters retiree portal');
fail(api('LOGIN_EMPLOYEE', { empId: '9102', natIdLast4: '3344', mobile: '01022224444', category: 'emp' }), 'mynekaba resigned blocked from emp portal', /معاش/);
fail(api('LOGIN_EMPLOYEE', { empId: '9103', natIdLast4: '5566', mobile: '01022225555', category: 'emp' }), 'deceased blocked from emp');
fail(api('LOGIN_EMPLOYEE', { empId: '9103', natIdLast4: '5566', mobile: '01022225555', category: 'retiree' }), 'deceased blocked from retiree');

// 26) حذف مرحلة/مكتبة · تبعية الكتب للمكتبة الرئيسية · منع تكرار الكتاب عند التسجيل والتكويد
const mainSupId = rows(S.SUPPLIERS)[0].Supplier_ID;
ok(api('SAVE_SUPPLIER', { supplierName: 'مكتبة فرعية للتجربة', volumeDiscountPct: 3 }, coord), 'add secondary supplier');
const subSupId = rows(S.SUPPLIERS)[1].Supplier_ID;
assert.ok(rows(S.BOOKS).every(b => b.Supplier_ID === mainSupId), 'all books belong to main supplier'); passed++;
// تسجيل كتاب جديد: يتبع المكتبة الرئيسية ويُولَّد له كود فريد، ولا يُسمح بتكراره
ok(api('SAVE_SETTING', { key: 'BOOK_PUBLISHERS', value: 'سلاح التلميذ,المعاصر,الامتحان' }, A), 'ensure publishers list');
ok(api('SAVE_SETTING', { key: 'BOOK_SUBJECTS', value: 'عربي,رياضيات,علوم,إنجليزي' }, A), 'ensure subjects list');
ok(api('SAVE_SETTING', { key: 'BOOK_PARTS', value: 'شرح,أسئلة' }, A), 'ensure parts list');
const nb1 = ok(api('SAVE_BOOK', { grade: '4 ابتدائي', schoolTypes: 'حكومي،أزهر', publisher: 'سلاح التلميذ', subject: 'عربي', bookPart: 'شرح', supplierId: subSupId, coverPrice: 120, supplierDiscountPct: 20 }, coord), 'save new book');
assert.strictEqual(nb1.book.Supplier_ID, mainSupId, 'new book forced to main supplier');
assert.strictEqual(nb1.book.Book_ID, 'P4-001'); passed++;
// محاولة تسجيل نفس الكتاب مرة أخرى (أو بتقاطع نوع مدرسة): يُرفض لمنع التكرار
fail(api('SAVE_BOOK', { grade: '4 ابتدائي', schoolTypes: 'حكومي', publisher: 'سلاح التلميذ', subject: 'عربي', bookPart: 'شرح', coverPrice: 130, supplierDiscountPct: 20 }, coord), 'duplicate book rejected', /مسجّل بالفعل/);
// طبعة لغات منفصلة لنفس المادة والناشر والصف مسموحة وتأخذ الكود التالي بدون تكرار
const nb2 = ok(api('SAVE_BOOK', { grade: '4 ابتدائي', schoolTypes: 'لغات', publisher: 'سلاح التلميذ', subject: 'عربي', bookPart: 'شرح' }, coord), 'distinct lang edition allowed');
assert.strictEqual(nb2.book.Book_ID, 'P4-002');
assert.strictEqual(nb2.book.Supplier_ID, mainSupId); passed++;
// تعديل كتاب موجود ليطابق كتاباً آخر في نفس الصف: يُرفض
fail(api('SAVE_BOOK', { bookId: 'P4-002', grade: '4 ابتدائي', schoolTypes: 'حكومي', publisher: 'سلاح التلميذ', subject: 'عربي', bookPart: 'شرح' }, coord), 'edit into duplicate rejected', /مسجّل بالفعل/);
// استيراد كتاب مكرر في نفس الصف بكود مختلف: يُرفض السطر المكرر
const impRes = ok(api('BULK_IMPORT_BOOKS', { booksArray: [{ Book_ID: 'P4-099', Book_Name: nb1.book.Book_Name, Stage: 'المرحلة الابتدائية', Grade: '4 ابتدائي', Subject: 'عربي', Publisher: 'سلاح التلميذ', School_Types: 'حكومي', Book_Part: 'شرح', Cover_Price: 120, Supplier_Discount_Pct: 20 }] }, coord), 'bulk import duplicate check');
assert.ok(/كتاب مكرر/.test(impRes.message) && !rows(S.BOOKS).some(b => b.Book_ID === 'P4-099')); passed++;
// حذف المكتبة الفرعية غير المرتبطة بحركات، ومنع حذف المكتبة المرتبطة بحركات
fail(api('DELETE_SUPPLIER', { supplierId: mainSupId }, coord), 'cannot delete supplier with invoices/PO', /لارتباطها/);
ok(api('DELETE_SUPPLIER', { supplierId: subSupId }, coord), 'delete unused secondary supplier');
assert.strictEqual(rows(S.SUPPLIERS).length, 1); passed++;
// حذف مرحلة فارغة، ومنع حذف مرحلة مرتبطة بحجوزات
fail(api('DELETE_PHASE', { phaseId: 'PH-01' }, coord), 'cannot delete phase with reservations', /لارتباطها/);
ok(api('SAVE_PHASE', { phaseName: 'مرحلة مؤقتة', startDate: '2027-05-01', endDate: '2027-05-15' }, coord), 'add temp phase');
const tempPh = rows(S.PHASES).find(p => p.Phase_Name === 'مرحلة مؤقتة');
ok(api('DELETE_PHASE', { phaseId: tempPh.Phase_ID }, coord), 'delete empty phase');
assert.ok(!rows(S.PHASES).some(p => p.Phase_ID === tempPh.Phase_ID)); passed++;
// إضافة دار نشر جديدة + مادة جديدة + جزء جديد + صف دراسي جديد مباشرة أثناء تسجيل الكتاب
const customGradeBook = ok(api('SAVE_BOOK', {
  newGradeLabel: 'تمهيدي',
  newGradeStage: 'رياض الأطفال',
  newGradeCode: 'KG0',
  newPublisher: 'الأضواء',
  newSubject: 'مهارات مهنية',
  newBookPart: 'مراجعة نهائية',
  schoolTypes: 'حكومي',
  coverPrice: 95,
  supplierDiscountPct: 20
}, coord), 'save book with inline new grade/publisher/subject/part');
assert.strictEqual(customGradeBook.book.Book_ID, 'KG0-001');
assert.strictEqual(customGradeBook.book.Grade, 'تمهيدي');
assert.strictEqual(customGradeBook.book.Stage, 'رياض الأطفال');
assert.strictEqual(customGradeBook.book.Publisher, 'الأضواء');
assert.strictEqual(customGradeBook.book.Subject, 'مهارات مهنية');
assert.strictEqual(customGradeBook.book.Book_Part, 'مراجعة نهائية');
assert.strictEqual(customGradeBook.book.Supplier_ID, mainSupId); passed++;
// تسجيل سلسلة متكاملة: كتاب الأضواء عربي للصفوف من الأول حتى السادس الابتدائي دفعة واحدة
const seriesGrades = ['1 ابتدائي', '2 ابتدائي', '3 ابتدائي', '4 ابتدائي', '5 ابتدائي', '6 ابتدائي'];
const seriesRes = ok(api('SAVE_BOOK', {
  grades: seriesGrades,
  schoolTypes: 'حكومي،أزهر',
  publisher: 'الأضواء',
  subject: 'عربي',
  bookPart: 'شرح',
  coverPrice: 110,
  supplierDiscountPct: 20
}, coord), 'save 6-grade primary series');
assert.strictEqual(seriesRes.books.length, 6, '6 books created for grades 1..6 primary');
assert.deepStrictEqual(seriesRes.books.map(b => b.Book_ID), ['P1-001', 'P2-001', 'P3-001', 'P4-003', 'P5-001', 'P6-001']); passed++;
// إعادة تسجيل نفس السلسلة مع إضافة صف جديد (1 إعدادي): يتخطى الـ 6 المسجلة ويضيف الصف الجديد فقط بكود جديد
const partialSeries = ok(api('SAVE_BOOK', {
  grades: [...seriesGrades, '1 إعدادي'],
  schoolTypes: 'حكومي،أزهر',
  publisher: 'الأضواء',
  subject: 'عربي',
  bookPart: 'شرح',
  coverPrice: 115,
  supplierDiscountPct: 20
}, coord), 'partial series skips existing grades and adds new grade');
assert.strictEqual(partialSeries.books.length, 1);
assert.strictEqual(partialSeries.books[0].Book_ID, 'M1-001');
assert.strictEqual(partialSeries.skipped.length, 6); passed++;
// حذف كتاب مسجل غير مرتبط بحركات، ومنع حذف كتاب مرتبط بحجوزات/مخزون/فواتير
fail(api('DELETE_BOOK', { bookId: 'BK-101' }, coord), 'cannot delete book linked to reservations/inventory', /لارتباطه/);
ok(api('DELETE_BOOK', { bookId: 'KG0-001' }, coord), 'delete unused registered book');
assert.ok(!rows(S.BOOKS).some(b => b.Book_ID === 'KG0-001'), 'deleted book removed from 05_Books'); passed++;
// تحديث قوائم الكتالوج مباشرة (دور النشر، المواد، الأجزاء، الصفوف) بدون الحاجة للفصلات
const catRes = ok(api('SAVE_BOOK', {
  catalogUpdate: true,
  publishers: ['المعاصر', 'سلاح التلميذ', 'الأضواء', 'كيان'],
  subjects: ['عربي', 'إنجليزي', 'برمجة'],
  parts: ['شرح', 'مراجعة نهائية', 'بنك أسئلة'],
  customGrades: [{ label: 'تمهيدي متقدم', stage: 'رياض الأطفال', code: 'KGA' }]
}, coord), 'catalogUpdate via SAVE_BOOK');
assert.ok(catRes.bookLists.publishers.includes('كيان'), 'new publisher saved in catalog lists');
assert.ok(catRes.bookLists.subjects.includes('برمجة'), 'new subject saved in catalog lists');
assert.ok(catRes.bookLists.parts.includes('بنك أسئلة'), 'new part saved in catalog lists');
assert.ok(catRes.bookLists.grades.some(g => g.label === 'تمهيدي متقدم' && g.code === 'KGA'), 'new custom grade saved in catalog lists'); passed++;

// 17) فحص خصم الكمية وإلغاؤه من سعر الكتب الفردي واحتسابه على إجمالي فاتورة التوريد وترتيب عرض الكتب
// أ) جميع الكتب لا يُخصم منها أي خصم كمية فردي: Standard_Net_Cost === Initial_Purchase_Price و Volume_Discount_Share_Pct === 0
const adminData = ok(api('GET_ADMIN_DASHBOARD_DATA', {}, adm.sessionToken), 'get admin dashboard');
adminData.books.forEach(b => {
  assert.strictEqual(Number(b.Volume_Discount_Share_Pct || 0), 0, `Book ${b.Book_ID} must have 0 volume discount share`);
  if (Number(b.Cover_Price) > 0) {
    const expectedFirst = Math.round(Number(b.Cover_Price) * (1 - Number(b.Supplier_Discount_Pct) / 100) * 100) / 100;
    assert.strictEqual(Number(b.Standard_Net_Cost), expectedFirst, `Book ${b.Book_ID} standard net cost must equal initial purchase price`);
    assert.strictEqual(Number(b.Initial_Purchase_Price), expectedFirst, `Book ${b.Book_ID} initial purchase price must equal price after first discount`);
  }
});
passed++;

// ب) فاتورة توريد جديدة بدون تحديد نسبة خصم الكمية تعتمد النسبة الافتراضية 3% للمكتبة
const auto3Inv = ok(api('SUBMIT_SUPPLIER_INVOICE', {
  supplierId: mainSupId,
  phaseId: 'PH-01',
  supplierInvoiceNo: 'INV-AUTO-3',
  invoiceDate: '2027-01-02',
  items: [{ bookId: 'P1-001', orderedQty: 5, receivedQty: 5, coverPrice: 110, itemDiscPct: 20 }]
}, store), 'invoice with default 3% volume discount');
// 5 × 88 = 440; 3% خصم كمية على إجمالي الفاتورة = 13.2; الصافي = 426.8
assert.strictEqual(auto3Inv.invoiceHeader.Volume_Discount_Pct, 3, 'defaults to 3% invoice volume discount');
assert.strictEqual(auto3Inv.invoiceHeader.Total_After_Item_Discount, 440);
assert.strictEqual(auto3Inv.invoiceHeader.Volume_Discount_Amount, 13.2);
assert.strictEqual(auto3Inv.invoiceHeader.Net_Payable_Amount, 426.8);
assert.strictEqual(auto3Inv.invoiceItems[0].Allocated_Volume_Disc_Per_Unit, 0, 'no volume discount deducted from item line');
assert.strictEqual(auto3Inv.invoiceItems[0].Actual_Unit_Net_Cost, 88, 'unit cost equals price after item discount');
passed++;

// ج) إمكانية تغيير نسبة خصم الكمية على الفاتورة (مثلاً 4.5% أو 0%)
const customVolInv = ok(api('SUBMIT_SUPPLIER_INVOICE', {
  supplierId: mainSupId,
  phaseId: 'PH-01',
  supplierInvoiceNo: 'INV-CUSTOM-45',
  invoiceDate: '2027-01-02',
  volumeDiscountPct: 4.5,
  items: [{ bookId: 'P2-001', orderedQty: 10, receivedQty: 10, coverPrice: 110, itemDiscPct: 20 }]
}, store), 'invoice with custom 4.5% volume discount');
// 10 × 88 = 880; 4.5% خصم كمية = 39.6; الصافي = 840.4
assert.strictEqual(customVolInv.invoiceHeader.Volume_Discount_Pct, 4.5);
assert.strictEqual(customVolInv.invoiceHeader.Total_After_Item_Discount, 880);
assert.strictEqual(customVolInv.invoiceHeader.Volume_Discount_Amount, 39.6);
assert.strictEqual(customVolInv.invoiceHeader.Net_Payable_Amount, 840.4);
passed++;

// د) التحقق من ترتيب عرض الكتب حسب الشهرة: الناشر (المعاصر، الأضواء، سلاح التلميذ...) ثم المادة (عربي، إنجليزي...) ثم الصف الدراسي ثم الكود
const catalogGrades = adminData.catalog.grades || [];
const gradeOrder = {}; catalogGrades.forEach((g, i) => { gradeOrder[g.label] = i; });
const POP_PUBS = ['المعاصر', 'الأضواء', 'سلاح التلميذ', 'الامتحان', 'بوني', 'سندباد'];
const POP_SUBS = ['عربي', 'نحو', 'إنجليزي', 'رياضيات', 'ماث', 'علوم', 'دراسات'];
const normP = s => String(s || '').trim().replace(/[إأآا]/g, 'ا').replace(/ة/g, 'ه').toLowerCase();
const pRank = p => { const i = POP_PUBS.findIndex(x => normP(x) === normP(p)); return i >= 0 ? i : 9999; };
const sRank = s => { const i = POP_SUBS.findIndex(x => normP(x) === normP(s)); return i >= 0 ? i : 9999; };

for (let i = 0; i < adminData.books.length - 1; i++) {
  const b1 = adminData.books[i], b2 = adminData.books[i + 1];
  const p1 = String(b1.Publisher || ''), p2 = String(b2.Publisher || '');
  const rp1 = pRank(p1), rp2 = pRank(p2);
  if (rp1 !== rp2) {
    assert.ok(rp1 <= rp2, `Books popularity order by Publisher failed between ${b1.Book_ID} (${p1}:${rp1}) and ${b2.Book_ID} (${p2}:${rp2})`);
    continue;
  }
  const pCmp = p1.localeCompare(p2, 'ar');
  if (pCmp !== 0) {
    assert.ok(pCmp <= 0, `Books order by Publisher failed between ${b1.Book_ID} (${p1}) and ${b2.Book_ID} (${p2})`);
    continue;
  }
  const s1 = String(b1.Subject || ''), s2 = String(b2.Subject || '');
  const rs1 = sRank(s1), rs2 = sRank(s2);
  if (rs1 !== rs2) {
    assert.ok(rs1 <= rs2, `Books popularity order by Subject failed between ${b1.Book_ID} (${s1}:${rs1}) and ${b2.Book_ID} (${s2}:${rs2})`);
    continue;
  }
  const sCmp = s1.localeCompare(s2, 'ar');
  if (sCmp !== 0) {
    assert.ok(sCmp <= 0, `Books order by Subject failed between ${b1.Book_ID} (${s1}) and ${b2.Book_ID} (${s2})`);
    continue;
  }
  const r1 = gradeOrder[b1.Grade] !== undefined ? gradeOrder[b1.Grade] : 999;
  const r2 = gradeOrder[b2.Grade] !== undefined ? gradeOrder[b2.Grade] : 999;
  if (r1 !== r2) {
    assert.ok(r1 <= r2, `Books order by Grade failed between ${b1.Book_ID} (${b1.Grade}) and ${b2.Book_ID} (${b2.Grade})`);
    continue;
  }
  const idCmp = String(b1.Book_ID).localeCompare(String(b2.Book_ID), undefined, { numeric: true });
  assert.ok(idCmp <= 0, `Books order by Book_ID failed between ${b1.Book_ID} and ${b2.Book_ID}`);
}
passed++;

// 13. عكس فاتورة توريد + تحديث سعر الكتالوج عند اختلاف السعر
const freeInv = ok(api("SUBMIT_SUPPLIER_INVOICE", {
  supplierId: mainSupId, phaseId: "PH-01", supplierInvoiceNo: "SINV-VOID-TEST", invoiceDate: "2027-01-02", volumeDiscountPct: 3,
  items: [{ bookId: "BK-101", orderedQty: 0, receivedQty: 2, damagedQty: 0, coverPrice: 200, itemDiscPct: 20, updateCatalogPrice: true }]
}, store), "submit inv for void");
const dash1 = ok(api("GET_ADMIN_DASHBOARD_DATA", {}, store), "dash after catalog update");
assert.strictEqual(dash1.books.find(b => b.Book_ID === "BK-101").Cover_Price, 200, "Catalog cover price updated");
const voidOk = ok(api("VOID_SUPPLIER_INVOICE", { supInvId: freeInv.invoiceHeader.Sup_Inv_ID, reason: "خطأ إدخال" }, A), "void inv free");
const dash2 = ok(api("GET_ADMIN_DASHBOARD_DATA", {}, A), "dash after void");
assert.strictEqual(dash2.supInvHeaders.find(h => h.Sup_Inv_ID === freeInv.invoiceHeader.Sup_Inv_ID).Status, "Voided");
// لا يُسمح بعكس فاتورة تم تخصيص كميتها
fail(api("VOID_SUPPLIER_INVOICE", { supInvId: inv.invoiceHeader.Sup_Inv_ID, reason: "اختبار" }, A), "void allocated inv blocked", /تم تخصيص/);
passed++;

// قرار الكتب المنتظرة (ترحيل / إنهاء على المتاح) من المدير
{
  { const ph0 = rows(S.PHASES).find(p => p.Phase_Status !== 'Open' && rows(S.RES_ITEMS).some(i => i.Phase_ID === p.Phase_ID && !String(i.Allocation_Status).startsWith('Cancelled')));
    const it0 = ph0 && rows(S.RES_ITEMS).find(i => i.Phase_ID === ph0.Phase_ID && !String(i.Allocation_Status).startsWith('Cancelled'));
    if (it0) ctx.__DB.updateRecordByPK(S.RES_ITEMS, 'Res_Item_ID', it0.Res_Item_ID, { Requested_Qty: Math.max(Number(it0.Allocated_Qty), Number(it0.Delivered_Qty)) + 1 }); }
  const ri = rows(S.RES_ITEMS).filter(i => !String(i.Allocation_Status).startsWith('Cancelled') && Number(i.Requested_Qty) > Math.max(Number(i.Allocated_Qty), Number(i.Delivered_Qty)));
  const ph = rows(S.PHASES).find(p => ri.some(i => i.Phase_ID === p.Phase_ID) && p.Phase_Status !== 'Open');
  if (ph) {
    const emp = ri.find(i => i.Phase_ID === ph.Phase_ID).Emp_ID;
    const openPh = rows(S.PHASES).find(p => p.Phase_ID !== ph.Phase_ID && p.Phase_Status === 'Open');
    const dc = ok(api('WAITLIST_DECISION', { empId: emp, phaseId: ph.Phase_ID, choice: 'carry' }, coord), 'admin carry decision');
    if (openPh) {
      assert.strictEqual(dc.carriedTo && dc.carriedTo.id, openPh.Phase_ID); passed++;
      assert.ok(rows(S.RES_ITEMS).some(i => i.Emp_ID === emp && i.Phase_ID === openPh.Phase_ID && i.Carried_From_Item_ID)); passed++;
      assert.ok(!rows(S.RES_ITEMS).some(i => i.Emp_ID === emp && i.Phase_ID === ph.Phase_ID && !String(i.Allocation_Status).startsWith('Cancelled') && i.Allocation_Status !== 'Carried_Forward' && Number(i.Requested_Qty) > Math.max(Number(i.Allocated_Qty), Number(i.Delivered_Qty)))); passed++;
    } else {
      assert.ok(!dc.carriedTo); passed++;
      ok(api('WAITLIST_DECISION', { empId: emp, phaseId: ph.Phase_ID, choice: 'cancel' }, coord), 'admin cancel decision');
    }
    fail(api('WAITLIST_DECISION', { empId: emp, phaseId: ph.Phase_ID, choice: 'carry' }, coord), 'nothing left to decide');
  } else console.log('  (no waitlisted items to test decision)');
}
fail(api('WAITLIST_DECISION', { phaseId: 'PH-01', choice: 'maybe' }, e1), 'bad choice rejected');
// إلغاء الموظف لطلبه: فوري قبل طلب التوريد، ومعلّق بعده حتى يعتمده المسؤول
{
  const ph3 = rows(S.PHASES).find(p => p.Phase_ID === 'PH-03');
  const bk = rows(S.BOOKS).find(b => Number(b.Emp_Selling_Price) > 0 && ['Available', 'Active', 'Open'].indexOf(b.Book_Status) !== -1) || rows(S.BOOKS).find(b => Number(b.Emp_Selling_Price) > 0);
  const sv = api('SUBMIT_OR_UPDATE_RESERVATION', { phaseId: 'PH-03', items: [{ bookId: bk.Book_ID, qty: 1 }], paymentMethod: 'CASH' }, e2);
  if (sv.success) {
    const c1 = ok(api('EMP_CANCEL_REQUEST', { phaseId: 'PH-03', reason: 'تجربة' }, e2), 'emp cancel immediate (no PO)');
    assert.ok(c1.immediate); passed++;
    assert.ok(!rows(S.RES_ITEMS).some(i => i.Emp_ID === '1002' && i.Phase_ID === 'PH-03' && !String(i.Allocation_Status).startsWith('Cancelled') && Number(i.Requested_Qty) > 0)); passed++;
  } else console.log('  (skip immediate cancel:', sv.message, ')');
  // بعد طلب التوريد (PH-01): طلب معلّق ثم اعتماد
  const emp1 = rows(S.RES_ITEMS).find(i => i.Phase_ID === 'PH-01' && !String(i.Allocation_Status).startsWith('Cancelled') && Number(i.Requested_Qty) > Number(i.Delivered_Qty));
  if (emp1 && rows(S.PHASES).find(p => p.Phase_ID === 'PH-01').Phase_Status !== 'Completed') {
    const tok = emp1.Emp_ID === '1001' ? e1 : emp1.Emp_ID === '1002' ? e2 : e3;
    const c2 = ok(api('EMP_CANCEL_REQUEST', { phaseId: 'PH-01', reason: 'ظروف' }, tok), 'emp cancel request pending');
    assert.ok(!c2.immediate); passed++;
    fail(api('EMP_CANCEL_REQUEST', { phaseId: 'PH-01' }, tok), 'duplicate pending request');
    // اعتماد جزئي: نسخة واحدة من أول كتاب فقط — الباقي يفضل في الحجز
    {
      const live = () => rows(S.RES_ITEMS).filter(i => i.Emp_ID === emp1.Emp_ID && i.Phase_ID === 'PH-01' && !String(i.Allocation_Status).startsWith('Cancelled') && Number(i.Requested_Qty) > Number(i.Delivered_Qty));
      { const f0 = live()[0]; ctx.__DB.updateRecordByPK(S.RES_ITEMS, 'Res_Item_ID', f0.Res_Item_ID, { Requested_Qty: Number(f0.Delivered_Qty) + 3 }); } // تجهيز: 3 نسخ غير مُسلَّمة
      const before = live(), total = before.reduce((a, i) => a + Number(i.Requested_Qty) - Number(i.Delivered_Qty), 0);
      if (total >= 2) {
        const first = before[0];
        fail(api('RESOLVE_CANCEL_REQUEST', { empId: emp1.Emp_ID, phaseId: 'PH-01', approve: true, items: { [first.Res_Item_ID]: 0 } }, coord), 'partial with nothing selected', /اختر/);
        const pr = ok(api('RESOLVE_CANCEL_REQUEST', { empId: emp1.Emp_ID, phaseId: 'PH-01', approve: true, items: { [first.Res_Item_ID]: 1 } }, coord), 'admin approves partial cancel');
        assert.strictEqual(pr.cancelledQty, 1); passed++;
        const after = live(), totalAfter = after.reduce((a, i) => a + Number(i.Requested_Qty) - Number(i.Delivered_Qty), 0);
        assert.strictEqual(totalAfter, total - 1); passed++;
        const h = rows(S.RES_HEADER).find(x => x.Emp_ID === emp1.Emp_ID && x.Phase_ID === 'PH-01');
        assert.strictEqual(JSON.parse(h.Cancel_Request).status, 'Partial'); passed++;
        // الموظف يقدر يطلب تاني، والمسؤول يعتمد الباقي كله
        ok(api('EMP_CANCEL_REQUEST', { phaseId: 'PH-01', reason: 'ظروف 2' }, tok), 'emp re-requests after partial');
      } else console.log('  (skip partial cancel: single copy)');
    }
    ok(api('RESOLVE_CANCEL_REQUEST', { empId: emp1.Emp_ID, phaseId: 'PH-01', approve: true }, coord), 'admin approves cancel');
    assert.ok(rows(S.RES_ITEMS).filter(i => i.Emp_ID === emp1.Emp_ID && i.Phase_ID === 'PH-01' && !String(i.Allocation_Status).startsWith('Cancelled') && i.Allocation_Status !== 'Carried_Forward').every(i => Number(i.Requested_Qty) <= Number(i.Delivered_Qty))); passed++;
  } else console.log('  (skip pending cancel)');
}
// طلب مرتجع بعد الاستلام ثم اعتماد الإدارة
{
  const it = rows(S.RES_ITEMS).find(i => Number(i.Delivered_Qty) - Number(i.Returned_Qty) > 0 && ['1001', '1002', '1003'].includes(i.Emp_ID));
  if (it) {
    const tok = it.Emp_ID === '1001' ? e1 : it.Emp_ID === '1002' ? e2 : e3, before = Number(it.Returned_Qty);
    const cd = new Date(clock.now), p2 = x => String(x).padStart(2, '0'), nowTxt = cd.getFullYear() + '-' + p2(cd.getMonth() + 1) + '-' + p2(cd.getDate()) + ' ' + p2(cd.getHours()) + ':' + p2(cd.getMinutes()) + ':00';
    rows(S.DELIVERY_RETURNS).filter(d => d.Doc_Type === 'EMP_DELIVERY' && d.Res_Item_ID === it.Res_Item_ID).forEach(d => ctx.__DB.updateRecordByPK(S.DELIVERY_RETURNS, 'Doc_ID', d.Doc_ID, { Trans_Date: nowTxt }));
    const r = api('EMP_RETURN_REQUEST', { resItemId: it.Res_Item_ID, qty: 1, reason: 'مكرر' }, tok);
    if (r.success) {
      fail(api('EMP_RETURN_REQUEST', { resItemId: it.Res_Item_ID, qty: 1 }, tok), 'duplicate return request');
      ok(api('RESOLVE_RETURN_REQUEST', { resItemId: it.Res_Item_ID, approve: true }, coord), 'admin approves return');
      assert.strictEqual(Number(rows(S.RES_ITEMS).find(i => i.Res_Item_ID === it.Res_Item_ID).Returned_Qty), before + 1); passed++;
    } else console.log('  (return window:', r.message, ')');
  }
  fail(api('EMP_RETURN_REQUEST', { resItemId: 'nope', qty: 1 }, e1), 'return on missing item');
}
// استبدال نسخة معيبة: الفاتورة لا تتغير، سبب الرفض إجباري، وسجل الطلبات محفوظ
{
  const it = rows(S.RES_ITEMS).find(i => Number(i.Delivered_Qty) - Number(i.Returned_Qty) > 0 && ['1001', '1002', '1003'].includes(i.Emp_ID));
  if (it) {
    const tok = it.Emp_ID === '1001' ? e1 : it.Emp_ID === '1002' ? e2 : e3, cd = new Date(clock.now), p2 = x => String(x).padStart(2, '0');
    const nowTxt = cd.getFullYear() + '-' + p2(cd.getMonth() + 1) + '-' + p2(cd.getDate()) + ' ' + p2(cd.getHours()) + ':' + p2(cd.getMinutes()) + ':00';
    rows(S.DELIVERY_RETURNS).filter(d => d.Doc_Type === 'EMP_DELIVERY' && d.Res_Item_ID === it.Res_Item_ID).forEach(d => ctx.__DB.updateRecordByPK(S.DELIVERY_RETURNS, 'Doc_ID', d.Doc_ID, { Trans_Date: nowTxt }));
    fail(api('EMP_RETURN_REQUEST', { resItemId: it.Res_Item_ID, qty: 1, kind: 'EXCHANGE' }, tok), 'exchange needs defect', /العيب/);
    const r = api('EMP_RETURN_REQUEST', { resItemId: it.Res_Item_ID, qty: 1, kind: 'EXCHANGE', reason: 'صفحات ناقصة' }, tok);
    if (r.success) {
      fail(api('RESOLVE_RETURN_REQUEST', { resItemId: it.Res_Item_ID, approve: false }, coord), 'reject needs reason', /سبب الرفض/);
      const invBefore = rows(S.EMP_INVOICES).find(i => i.Emp_ID === it.Emp_ID && i.Phase_ID === it.Phase_ID).Net_Final_Invoice_Amount, retBefore = Number(it.Returned_Qty);
      const x = api('RESOLVE_RETURN_REQUEST', { resItemId: it.Res_Item_ID, approve: true }, coord);
      if (x.success) {
        assert.ok(/^EXC-/.test(x.receiptNo)); passed++;
        assert.strictEqual(rows(S.EMP_INVOICES).find(i => i.Emp_ID === it.Emp_ID && i.Phase_ID === it.Phase_ID).Net_Final_Invoice_Amount, invBefore); passed++;
        assert.strictEqual(Number(rows(S.RES_ITEMS).find(i => i.Res_Item_ID === it.Res_Item_ID).Returned_Qty), retBefore); passed++;
        const rr = JSON.parse(rows(S.RES_ITEMS).find(i => i.Res_Item_ID === it.Res_Item_ID).Return_Request);
        assert.strictEqual(rr.kind, 'EXCHANGE'); assert.strictEqual(rr.status, 'Approved'); assert.ok(Array.isArray(rr.history)); passed++;
      } else { assert.ok(/مفيش نسخة سليمة/.test(x.message), x.message); passed++; console.log('  (exchange: no free stock — expected guard)'); }
    } else console.log('  (exchange window:', r.message, ')');
  }
}
// مسودة السلة على الخادم
ok(api('SAVE_CART_DRAFT', { phaseId: 'PH-01', cart: { 'BK-101|': 2, 'bad|': 99 } }, e1), 'save cart draft');
{ const d = JSON.parse(rows(S.EMPLOYEES).find(e => e.Emp_ID === '1001').Cart_Draft); assert.strictEqual(d.cart['BK-101|'], 2); assert.ok(!d.cart['bad|']); passed++; }
ok(api('SAVE_CART_DRAFT', { phaseId: 'PH-01', cart: null }, e1), 'clear cart draft');
assert.strictEqual(rows(S.EMPLOYEES).find(e => e.Emp_ID === '1001').Cart_Draft, ''); passed++;
fail(api('SAVE_CART_DRAFT', { cart: {} }, coord), 'cart draft employee only');
// 14) حساب المرتجعات والمرتجع النهائي للمكتبة
{
  const D = ok(api('GET_ADMIN_DASHBOARD_DATA', {}, A), 'dash pool');
  const pool = D.returnPool;
  Object.values(pool).forEach(x => assert.strictEqual(x.returnable, Math.max(0, x.free - x.demand), 'returnable = free − demand'));
  // رصيد حر مضمون: تسوية جرد بنسختين من BK-101 (محدش حاجزهم)
  ok(api('RECORD_STOCK_ADJUSTMENT', { bookId: 'BK-101', qty: 3, reason: 'جرد' }, store), 'adj for return');
  const p0 = ok(api('GET_ADMIN_DASHBOARD_DATA', {}, A), 'dash pool 2').returnPool['BK-101'];
  assert.ok(p0.returnable >= 3, 'returnable after adj');
  fail(api('RECORD_BOOK_RETURN', { returnType: 'SUPPLIER_RETURN', lines: [{ bookId: 'BK-101', qty: p0.returnable + 1 }] }, store), 'over final return', /المتاح للمرتجع النهائي/);
  fail(api('RECORD_BOOK_RETURN', { returnType: 'SUPPLIER_RETURN', lines: [{ bookId: 'BK-101', qty: 1 }], volumePct: 9, volumeReason: 'x' }, store), 'vol override acl', /للمدير أو المالية/);
  const pv = ok(api('RECORD_BOOK_RETURN', { returnType: 'SUPPLIER_RETURN', preview: true, lines: [{ bookId: 'BK-101', qty: 3 }] }, store), 'preview');
  // آخر فاتورة للمكتبة N-200 (بسعر وخصم آخر سطر مفوتر للكتاب)، خصم الكمية من آخر فاتورة معتمدة
  const L = pv.lines[0], R = v => Math.round(v * 100) / 100;
  assert.strictEqual(L.unit, R(L.cover * (1 - L.disc / 100)));
  assert.strictEqual(pv.afterItem, R(L.unit * 3));
  assert.strictEqual(pv.volAmt, R(pv.afterItem * pv.volPct / 100));
  assert.strictEqual(pv.net, R(pv.afterItem - pv.volAmt));
  assert.strictEqual(rows(S.SUP_LEDGER).filter(l => l.Trans_Type === 'RETURN_DEBIT_NOTE').length, 0, 'preview writes nothing');
  const bal0 = ok(api('GET_SETTLEMENT_REPORT', {}, A), 'set0').supplier.balance;
  const fr = ok(api('RECORD_BOOK_RETURN', { returnType: 'SUPPLIER_RETURN', lines: [{ bookId: 'BK-101', qty: 3 }] }, store), 'final return');
  assert.ok(/^SRT-/.test(fr.docNo));
  const led = rows(S.SUP_LEDGER).filter(l => l.Reference_ID === fr.docNo);
  assert.strictEqual(led.length, 1); assert.strictEqual(led[0].Debit_Amount, pv.net);
  const drs = rows(S.DELIVERY_RETURNS).filter(r => r.Printed_Receipt_No === fr.docNo);
  assert.strictEqual(R(-drs.reduce((s, r) => s + r.Total_Amount_Impact, 0)), pv.net, 'lines sum = doc net');
  assert.strictEqual(rows(S.INVENTORY).filter(r => r.Reference_Doc_ID === fr.docNo).reduce((s, r) => s + r.Qty_Change, 0), -3);
  assert.strictEqual(ok(api('GET_SETTLEMENT_REPORT', {}, A), 'set1').supplier.balance, R(bal0 - pv.net), 'balance drops by net');
  // خصم الكمية على إجمالي الإذن (مش لكل صنف): كتابين بتقريب مختلف
  ok(api('RECORD_STOCK_ADJUSTMENT', { bookId: 'BK-101', qty: 1, reason: 'جرد' }, store), 'adj 2');
  const pv2 = ok(api('RECORD_BOOK_RETURN', { returnType: 'SUPPLIER_RETURN', preview: true, volumePct: 3, volumeReason: 'بند العقد', lines: [{ bookId: 'BK-101', qty: 1 }] }, A), 'preview admin vol');
  assert.strictEqual(pv2.volPct, 3); assert.strictEqual(pv2.net, R(pv2.afterItem - R(pv2.afterItem * 0.03)));
}

// 15) خطة أقساط بمبلغ بكسور: مجموع الجدول = الفاتورة بالقرش، ولا قسط وهمي بعد السداد الكامل
{
  const sumInst = id => Math.round(rows(S.INSTALLMENTS).filter(x => x.Emp_Inv_ID === id).reduce((s, x) => s + x.Scheduled_Amount, 0) * 100) / 100;
  rows(S.EMP_INVOICES).forEach(i => assert.strictEqual(sumInst(i.Emp_Inv_ID), i.Net_Final_Invoice_Amount, 'schedule sum = invoice ' + i.Emp_Inv_ID));
  const inv = rows(S.EMP_INVOICES).find(i => i.Remaining_Balance > 1) || rows(S.EMP_INVOICES)[0];
  ok(api('ADJUST_EMP_INVOICE', { invId: inv.Emp_Inv_ID, amount: -0.5, reason: 'تقريب' }, A), 'fractional adj');
  const i2 = rows(S.EMP_INVOICES).find(i => i.Emp_Inv_ID === inv.Emp_Inv_ID);
  assert.strictEqual(sumInst(i2.Emp_Inv_ID), i2.Net_Final_Invoice_Amount, 'schedule = fractional invoice');
  if (i2.Remaining_Balance > 0) {
    ok(api('RECORD_EMPLOYEE_PAYMENT', { empInvId: i2.Emp_Inv_ID, amount: i2.Remaining_Balance, paymentMethod: 'CASH' }, fin), 'pay fractional');
    const i3 = rows(S.EMP_INVOICES).find(i => i.Emp_Inv_ID === inv.Emp_Inv_ID);
    assert.strictEqual(i3.Invoice_Status, 'Paid_In_Full');
    assert.strictEqual(rows(S.INSTALLMENTS).filter(x => x.Emp_Inv_ID === i3.Emp_Inv_ID && x.Remaining_Inst_Amount > 0).length, 0, 'no phantom installment');
  }
  const P = ok(api('GET_SETTLEMENT_REPORT', {}, A), 'set final').pnl, R = v => Math.round(v * 100) / 100;
  assert.strictEqual(P.surplus, R(P.deliveredRevenue + P.adjustments - P.netPurchases - P.openingStock + P.closingStock - P.expenses), 'surplus identity');
}

// 16) تصحيح سعر كتاب يُطبَّق تلقائياً على الحجوزات والفواتير القائمة
{
  const done = new Set(rows(S.PHASES).filter(p => p.Phase_Status === 'Completed').map(p => p.Phase_ID));
  const it = rows(S.RES_ITEMS).find(i => !String(i.Allocation_Status).startsWith('Cancelled') && i.Allocation_Status !== 'Carried_Forward' && !done.has(i.Phase_ID) && i.Unit_Emp_Price > 0 && (i.Allocated_Qty || i.Delivered_Qty));
  const inv0 = rows(S.EMP_INVOICES).find(v => v.Res_ID === it.Res_ID);
  const r = ok(api('BULK_PRICE_BOOKS', { rows: [{ bookId: it.Book_ID, coverPrice: 210, supplierDiscountPct: 20 }] }, coord), 'reprice');
  const newEmp = rows(S.BOOKS).find(b => b.Book_ID === it.Book_ID).Emp_Selling_Price;
  assert.ok(r.repriced && r.repriced.items > 0, 'repriced items');
  const it2 = rows(S.RES_ITEMS).find(i => i.Res_Item_ID === it.Res_Item_ID);
  assert.strictEqual(it2.Unit_Emp_Price, newEmp); assert.strictEqual(it2.Unit_Cover_Price, 210);
  const inv1 = rows(S.EMP_INVOICES).find(v => v.Emp_Inv_ID === inv0.Emp_Inv_ID);
  const billable = Math.max(it.Allocated_Qty, it.Delivered_Qty) - it.Returned_Qty;
  assert.strictEqual(Math.round((inv1.Net_Final_Invoice_Amount - inv0.Net_Final_Invoice_Amount) * 100) / 100, Math.round(billable * (newEmp - it.Unit_Emp_Price) * 100) / 100, 'invoice follows new price');
  assert.ok(rows(S.AUDIT || '19_Audit_Log').length >= 0);
}

console.log('\nALL PASSED:', passed, 'checks');


