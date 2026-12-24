// الحصر المجمّع بلا قفل (liveDemand في admin.js) = نفس أرقام تجميد طلب التوريد على الخادم، ولا يغيّر أي بيانات
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const { makeContext } = require('./sb-mock');
const src = fs.readFileSync(path.join(__dirname, '../web/js/admin.js'), 'utf8');
const cut = name => { const i = src.indexOf('function ' + name + '('); assert.ok(i > 0, name); return src.slice(i, src.indexOf('\n}\n', i) + 2); };
const box = vm.createContext({ n: v => Number(v) || 0, r2: v => Math.round((Number(v) || 0) * 100) / 100, by: (a, k) => Object.fromEntries(a.map(x => [x[k], x])) });
vm.runInContext(cut('liveDemand') + cut('resPlanRows'), box);
let passed = 0; const eq = (a, b, l) => { assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), b, l); passed++; }, ok = (r, l) => { assert.ok(r.success, l + ': ' + r.message); passed++; return r; };
const clock = { now: new Date(2026, 10, 5, 9).getTime() }, { ctx } = makeContext(clock), S = ctx.__S, rows = t => ctx.__DB.getAllRecords(t);
const api = (a, p, t) => { clock.now += 6e4; return ctx.__api(a, p || {}, t); };
ok(ctx.__init(true), 'init');
const A = ok(api('LOGIN_ADMIN', { username: 'admin', password: 'Admin@2026' }), 'admin').sessionToken;
const E = {}; [['1001', '4512', '01012345678'], ['1002', '8834', '01122334455'], ['1003', '0921', '01233445566']].forEach(([id, l, m]) => { E[id] = ok(api('LOGIN_EMPLOYEE', { empId: id, natIdLast4: l, mobile: m }), id).sessionToken; });
const book = (e, ph, items, x) => ok(api('SUBMIT_OR_UPDATE_RESERVATION', Object.assign({ phaseId: ph, items: items.map(b => ({ bookId: b[0], qty: b[1] })), paymentMethod: 'INSTALLMENT', downPaymentType: 'EQUAL' }, x), E[e]), 'book ' + e);
const live = ph => { const d = ok(api('GET_ADMIN_DASHBOARD_DATA', {}, A), 'dash'); return vm.runInContext('liveDemand', box)(d, ph); };
const key = l => l.sort((a, b) => a[0].localeCompare(b[0]));
/** الحصر الحي ثم التجميد الرسمي: نفس المطلوب والمغطى من المخزن والنواقص لكل كتاب */
const same = (ph, tag) => {
  const before = JSON.stringify([rows(S.PHASES), rows(S.PO_SNAPSHOT), rows(S.RES_ITEMS)]), l = live(ph);
  eq(JSON.stringify([rows(S.PHASES), rows(S.PO_SNAPSHOT), rows(S.RES_ITEMS)]) === before, true, tag + ' untouched');
  const po = ok(api('GENERATE_PO_SNAPSHOT', { phaseId: ph }, A), tag + ' freeze').snapshot;
  eq(key(l.filter(r => r.stock + r.pend + r.qty > 0).map(r => [r.id, r.sid, r.stock, r.pend, r.qty])), key(po.map(p => [p.Book_ID, p.Supplier_ID, p.Carryover_Stock_Qty, p.Pending_From_Previous_Qty, p.Net_Order_To_Supplier_Qty])), tag + ' same as frozen');
  return po;
};
book('1001', 'PH-01', [['BK-101', 2], ['BK-102', 1]]); book('1002', 'PH-01', [['BK-101', 1], ['BK-201', 2]]); book('1003', 'PH-01', [['BK-202', 1]]);
eq(live('PH-01').map(r => [r.id, r.emps, r.req])[0], ['BK-101', 2, 3], 'grouped'); eq(rows(S.PHASES)[0].Phase_Status, 'Open', 'phase stays open');
clock.now = new Date(2027, 0, 2, 9).getTime();
const po = same('PH-01', 'first');
// زيادة في كتاب (رصيد حر) + نقص في كتاب (نواقص مستحقة) + كتاب لم يُطبع
ok(api('SUBMIT_SUPPLIER_INVOICE', { supplierId: 'SUP-01', phaseId: 'PH-01', supplierInvoiceNo: 'B-1', invoiceDate: '2027-01-02', volumeDiscountPct: 0, items: po.map(p => ({ bookId: p.Book_ID, orderedQty: p.Net_Order_To_Supplier_Qty, receivedQty: p.Net_Order_To_Supplier_Qty + ({ 'BK-102': 2, 'BK-201': -1, 'BK-202': -1 }[p.Book_ID] || 0), coverPrice: 200, itemDiscPct: 20 })) }, A), 'supply');
ok(api('RUN_ALLOCATION_ENGINE', { phaseId: 'PH-01' }, A), 'alloc'); ok(api('SET_PHASE_STATUS', { phaseId: 'PH-01', status: 'Delivering' }, A), 'delivering');
ok(api('SAVE_PHASE', { phaseId: 'PH-02', phaseName: '2', startDate: '2027-01-02', endDate: '2027-01-20' }, A), 'p2'); ok(api('SET_PHASE_STATUS', { phaseId: 'PH-02', status: 'Open' }, A), 'open');
book('1001', 'PH-02', [['BK-102', 3], ['BK-201', 2]]); book('1003', 'PH-02', [['BK-101', 1], ['BK-202', 2]]);
clock.now = new Date(2027, 0, 22, 9).getTime(); same('PH-02', 'second');
// القسطان في الفاتورة المبدئية وطلب الحجز = تقسيم الخادم
const plan = (h, t) => vm.runInContext('resPlanRows', box)(h, t).map(x => x.amount);
eq(plan({ Payment_Method_Selected: 'INSTALLMENT', Down_Payment_Type: 'EQUAL' }, 427), [213, 214], 'equal'); eq(plan({ Payment_Method_Selected: 'INSTALLMENT', Down_Payment_Type: 'FIRST_FIXED', Down_Payment_Input: 150 }, 427), [150, 277], 'first fixed');
eq(plan({ Payment_Method_Selected: 'INSTALLMENT', Down_Payment_Type: 'PERCENTAGE', Down_Payment_Input: 25 }, 400), [200, 200], 'legacy'); eq(plan({ Payment_Method_Selected: 'CASH' }, 400), [], 'cash');
console.log('BUNDLES ALL PASSED:', passed, 'checks');
