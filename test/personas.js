// سيناريو الفئات: موظف · معاش (من النقابة ومسجّل ذاتياً) · تعهيد · زائر — بأبناء وبدون، من التسجيل حتى المرتجع والترحيل.
// node personas.js — على محرك الذاكرة (بيانات تجريبية فقط). يطبع سرداً ويجمع «ملاحظات» بدل التوقف.
const { makeContext } = require('./sb-mock');
const clock = { now: new Date(2026, 10, 5, 9).getTime() };
const at = (y, m, d, h = 9, mi = 0) => { clock.now = new Date(y, m - 1, d, h, mi).getTime(); };
const { ctx } = makeContext(clock);
const api = (a, p, t) => { try { return ctx.__api(a, p || {}, t); } catch (e) { return { success: false, message: 'EXC ' + e.message }; } };
const rows = n => ctx.__DB.getAllRecords(n), S = ctx.__S;
const notes = []; let n = 0;
const step = (r, l) => { n++; console.log(r.success ? '✓' : '✗', l, r.message ? '— ' + r.message : ''); return r; };
const must = (r, l) => { step(r, l); if (!r.success) notes.push('فشل غير متوقع: ' + l + ' ← ' + r.message); return r; };
const deny = (r, l) => { n++; if (r.success) { notes.push('قُبل وكان المفروض يُرفض: ' + l); console.log('⚠', l, '(قُبل)'); } else console.log('✓', l, '← رُفض:', r.message); return r; };
const note = s => { notes.push(s); console.log('⚠', s); };

ctx.__init(true);
const A = api('LOGIN_ADMIN', { username: 'admin', password: 'Admin@2026' }).sessionToken;
const coord = api('LOGIN_ADMIN', { username: 'coord', password: 'Coord@2026' }).sessionToken;
const fin = api('LOGIN_ADMIN', { username: 'finance', password: 'Finance@2026' }).sessionToken;
const store = api('LOGIN_ADMIN', { username: 'store', password: 'Store@2026' }).sessionToken;
// معاش قادم من النقابة (Member_State = معاش) — مثل 157 حالة حقيقية
must(api('BULK_IMPORT_EMPLOYEES', { employeesArray: [{ Emp_ID: '2001', Full_Name: 'محمود سعيد عبد الله', National_ID_Last4: '3311', Mobile: '01055556666', Department: 'سنترال المنصورة', Member_State: 'معاش' }] }, A), 'استيراد معاش النقابة 2001');

console.log('\n══ 1) الدخول والتسجيل ══');
const E = must(api('LOGIN_EMPLOYEE', { empId: '1001', natIdLast4: '4512', mobile: '01012345678', category: 'emp' }), 'موظف 1001 يدخل').sessionToken;
deny(api('LOGIN_EMPLOYEE', { empId: '2001', natIdLast4: '3311', mobile: '01055556666', category: 'emp' }), 'معاش النقابة يدخل من تبويب الموظفين');
const Rn = must(api('LOGIN_EMPLOYEE', { empId: '2001', natIdLast4: '3311', mobile: '01055556666', category: 'retiree' }), 'معاش النقابة يدخل من تبويب المعاشات');
console.log('   فئته:', Rn.user && Rn.user.category, '· تقسيط مسموح:', Rn.user && Rn.user.installmentAllowed);
const RnT = Rn.sessionToken;

const reg = (cat, name, nid, mob, org) => api('REGISTER_MEMBER', { category: cat, name, nationalId: nid, mobile: mob, org });
const Rs = must(reg('retiree', 'فاطمة علي حسن', '26501011234567', '01066667777', 'سنترال طلخا'), 'معاش جديد يسجّل ذاتياً');
console.log('   رقم العضوية:', Rs.newMemberId, '· تقسيط مسموح:', Rs.user && Rs.user.installmentAllowed);
const O = must(reg('outsource', 'حسام عادل محمود', '29001011234568', '01077778888', 'Tedata'), 'تعهيد يسجّل');
const G = must(reg('guest', 'نادية سمير فؤاد', '28801011234569', '01088889999', ''), 'زائر يسجّل بلا جهة عمل');
deny(reg('outsource', 'شخص تجريبي اختبار', '29001011234570', '01011110000', 'شركة وهمية'), 'تعهيد بشركة خارج القائمة');
deny(reg('guest', 'نادية سمير فؤاد', '28801011234569', '01088889999', ''), 'نفس الزائر يسجّل مرة ثانية بنفس الموبايل');
deny(reg('guest', 'نادية سمير فؤاد', '28801011234569', '01099990000', ''), 'نفس الزائر (نفس القومي) بموبايل آخر ⇒ حساب ثانٍ');
deny(reg('guest', 'أحمد محمد عبد الرحمن', '28501011234512', '01000001111', ''), 'موظف 1001 يسجّل كزائر بموبايل آخر');
deny(reg('retiree', 'محمود سعيد عبد الله', '26001011233311', '01022223333', 'سنترال المنصورة'), 'معاش النقابة 2001 يسجّل ذاتياً بموبايل آخر');
{ const r = reg('guest', 'سامح فاروق سليم', '29001011239999', '01055556666', '');
  console.log('   زائر جديد بموبايل معاش النقابة (قومي مختلف):', r.success ? 'قُبل' : 'رُفض — ' + r.message); }
const RsT = Rs.sessionToken, OT = O.sessionToken, GT = G.sessionToken;

console.log('\n══ 2) الأبناء ══');
must(api('SAVE_MY_KIDS', { kids: [{ name: 'محمد', gender: 'b', grade: '4 ابتدائي', type: 'لغات' }, { name: 'سارة', gender: 'g', grade: '3 ثانوي' }] }, E), 'الموظف يسجّل ابنين');
must(api('SAVE_MY_KIDS', { kids: [{ name: 'عمر', gender: 'b', grade: '3 إعدادي' }] }, RnT), 'معاش النقابة يسجّل ابن');
must(api('SAVE_MY_KIDS', { kids: [{ name: 'يوسف', grade: '3 ثانوي', rel: 'حفيد' }] }, RsT), 'المعاش الجديد يسجّل حفيداً (قريب)');
// التعهيد والزائر لا يسجّلون أبناء في البداية
const pG = must(api('GET_EMPLOYEE_PORTAL_DATA', {}, GT), 'بوابة الزائر بلا أبناء');
console.log('   الزائر: أبناء', (pG.employee.kids || []).length, '· كتب ظاهرة', pG.books.length, '· مرحلة مفتوحة', (pG.phases || []).filter(p => p.Phase_Status === 'Open').length);

console.log('\n══ 3) الحجز ══');
at(2026, 11, 5, 9, 5);
must(api('SUBMIT_OR_UPDATE_RESERVATION', { phaseId: 'PH-01', items: [{ bookId: 'BK-101', qty: 1 }], paymentMethod: 'CASH' }, GT), 'الزائر يحجز بلا أبناء مسجّلين (الأسبق)');
at(2026, 11, 5, 10);
must(api('SUBMIT_OR_UPDATE_RESERVATION', { phaseId: 'PH-01', items: [{ bookId: 'BK-101', qty: 1 }, { bookId: 'BK-102', qty: 1 }, { bookId: 'BK-301', qty: 1 }], paymentMethod: 'INSTALLMENT', downPaymentType: 'PERCENTAGE', downPaymentInput: 25, installmentCount: 3 }, E), 'الموظف يحجز لابنيه تقسيط 3');
must(api('SUBMIT_OR_UPDATE_RESERVATION', { phaseId: 'PH-01', items: [{ bookId: 'BK-201', qty: 1 }, { bookId: 'BK-202', qty: 1 }], paymentMethod: 'INSTALLMENT', downPaymentType: 'PERCENTAGE', downPaymentInput: 25, installmentCount: 2 }, RnT), 'معاش النقابة يحجز إعدادي تقسيط');
must(api('SUBMIT_OR_UPDATE_RESERVATION', { phaseId: 'PH-01', items: [{ bookId: 'BK-301', qty: 1 }], paymentMethod: 'INSTALLMENT', downPaymentType: 'PERCENTAGE', downPaymentInput: 25, installmentCount: 2 }, RsT), 'المعاش المسجّل ذاتياً يحجز بالتقسيط');
must(api('SUBMIT_OR_UPDATE_RESERVATION', { phaseId: 'PH-01', items: [{ bookId: 'BK-301', qty: 1, beneficiary: 'يوسف — حفيد' }, { bookId: 'BK-302', qty: 1, beneficiary: 'يوسف — حفيد' }], paymentMethod: 'CASH' }, RsT), 'المعاش الجديد يحجز لحفيده كاش');
deny(api('SUBMIT_OR_UPDATE_RESERVATION', { phaseId: 'PH-01', items: [{ bookId: 'BK-201', qty: 1 }], paymentMethod: 'INSTALLMENT', downPaymentType: 'PERCENTAGE', downPaymentInput: 25, installmentCount: 2 }, OT), 'التعهيد يحاول التقسيط');
must(api('SUBMIT_OR_UPDATE_RESERVATION', { phaseId: 'PH-01', items: [{ bookId: 'BK-201', qty: 1 }], paymentMethod: 'CASH' }, OT), 'التعهيد يحجز بلا أبناء كاش');
must(api('SAVE_MY_KIDS', { kids: [{ name: 'لينا', gender: 'g', grade: '3 إعدادي' }] }, OT), 'التعهيد يضيف بنته بعد الحجز');
must(api('SUBMIT_OR_UPDATE_RESERVATION', { phaseId: 'PH-01', items: [{ bookId: 'BK-201', qty: 1 }, { bookId: 'BK-202', qty: 1 }], paymentMethod: 'CASH' }, OT), 'التعهيد يزوّد كتاباً بعد إضافة البنت');
{ const it = rows(S.RES_ITEMS).find(i => i.Emp_ID === O.newMemberId && i.Book_ID === 'BK-201'); console.log('   وقت أسبقية كتاب التعهيد الأول محفوظ:', it && it.Priority_Timestamp); }
{ const pr = rows(S.RES_ITEMS).filter(i => ['1001', G.newMemberId].includes(i.Emp_ID) && i.Book_ID === 'BK-101').map(i => i.Emp_ID + '=' + i.Unit_Emp_Price);
  console.log('   سعر BK-101 للموظف وللزائر:', pr.join(' · ')); }

console.log('\n══ 4) الإغلاق والتوريد (BK-101 نسخة واحدة فقط، BK-302 لم يُطبع) ══');
at(2027, 1, 2, 9);
const po = must(api('GENERATE_PO_SNAPSHOT', { phaseId: 'PH-01' }, coord), 'تجميد طلب التوريد');
must(api('SUBMIT_SUPPLIER_INVOICE', { supplierId: 'SUP-01', phaseId: 'PH-01', supplierInvoiceNo: 'P-1', invoiceDate: '2027-01-02', volumeDiscountPct: 0,
  items: po.snapshot.map(p => p.Book_ID === 'BK-302' ? { bookId: p.Book_ID, orderedQty: p.Net_Order_To_Supplier_Qty, receivedQty: 0, coverPrice: 280, itemDiscPct: 20, notPrinted: true }
    : { bookId: p.Book_ID, orderedQty: p.Net_Order_To_Supplier_Qty, receivedQty: p.Book_ID === 'BK-101' ? 1 : p.Net_Order_To_Supplier_Qty, coverPrice: 0, itemDiscPct: 20 }) }, store), 'فاتورة المكتبة');
must(api('RUN_ALLOCATION_ENGINE', { phaseId: 'PH-01' }, coord), 'التوزيع بالأسبقية');
{ const w = rows(S.RES_ITEMS).filter(i => i.Book_ID === 'BK-101').map(i => i.Emp_ID + ':' + i.Allocated_Qty); console.log('   BK-101 (نسخة واحدة):', w.join(' · '));
  const gotG = rows(S.RES_ITEMS).find(i => i.Book_ID === 'BK-101' && i.Emp_ID === G.newMemberId);
  if (gotG && Number(gotG.Allocated_Qty) === 1) note('الزائر (غير عضو) أخذ النسخة الوحيدة من BK-101 قبل الموظف العضو — لا أولوية للأعضاء');
  else console.log('   ✓ الموظف العضو أخذ النسخة رغم أن الزائر حجز قبله (أولوية الأعضاء)'); }
const inv = id => rows(S.EMP_INVOICES).find(i => i.Emp_ID === id);
const who = { 'الموظف': '1001', 'معاش النقابة': '2001', 'المعاش الجديد': Rs.newMemberId, 'التعهيد': O.newMemberId, 'الزائر': G.newMemberId };
Object.entries(who).forEach(([k, id]) => { const i = inv(id); console.log(`   ${k} (${id}): ${i ? `صافي ${i.Net_Final_Invoice_Amount} · مقدم ${i.Down_Payment_Required} · ${i.Payment_Method || ''}` : 'لا فاتورة'}`); });
if (!inv(G.newMemberId)) console.log('   (الزائر لم يُخصَّص له شيء فلا فاتورة)');

console.log('\n══ 5) الدفع ══');
at(2027, 1, 5, 10);
{ const i = inv(G.newMemberId) || inv(O.newMemberId);
  const c = must(api('SUBMIT_PAYMENT_CLAIM', { empInvId: inv(O.newMemberId).Emp_Inv_ID, amount: inv(O.newMemberId).Net_Final_Invoice_Amount, paymentMethod: 'INSTAPAY', transactionRef: 'IP-O-1001', note: 'تحويل' }, OT), 'التعهيد يسجّل تحويل إنستاباي');
  { const r = api('SUBMIT_PAYMENT_CLAIM', { empInvId: inv('1001').Emp_Inv_ID, amount: 10, paymentMethod: 'INSTAPAY', transactionRef: 'IP-X-2002' }, OT);
    console.log('   تحويل التعهيد على فاتورة الموظف:', r.success ? 'سُجّل على فاتورته هو ' + r.claim.invId + ' (لا تسرّب)' : 'رُفض — ' + r.message);
    if (r.success && r.claim.invId === inv('1001').Emp_Inv_ID) note('التعهيد سجّل تحويلاً على فاتورة غيره'); }
  must(api('REVIEW_PAYMENT_CLAIM', { claimId: c.claim.id, decision: 'Approved', note: 'مطابق' }, A), 'الإدارة تعتمد تحويل التعهيد'); }
must(api('RECORD_EMPLOYEE_PAYMENT', { empInvId: inv('1001').Emp_Inv_ID, amount: Math.floor(inv('1001').Net_Final_Invoice_Amount / 2), paymentMethod: 'INSTAPAY', transactionRef: 'IP-E-1' }, fin), 'الموظف يدفع القسط الأول');
must(api('RECORD_EMPLOYEE_PAYMENT', { empInvId: inv('2001').Emp_Inv_ID, amount: Math.floor(inv('2001').Net_Final_Invoice_Amount / 2), paymentMethod: 'CASH' }, fin), 'معاش النقابة يدفع القسط الأول كاش');
if (inv(Rs.newMemberId)) must(api('RECORD_EMPLOYEE_PAYMENT', { empInvId: inv(Rs.newMemberId).Emp_Inv_ID, amount: inv(Rs.newMemberId).Net_Final_Invoice_Amount, paymentMethod: 'CASH' }, fin), 'المعاش الجديد يدفع كاش');
if (inv(G.newMemberId)) must(api('RECORD_EMPLOYEE_PAYMENT', { empInvId: inv(G.newMemberId).Emp_Inv_ID, amount: inv(G.newMemberId).Net_Final_Invoice_Amount, paymentMethod: 'CASH' }, fin), 'الزائر يدفع كاش');

console.log('\n══ 6) الاستلام ══');
at(2027, 1, 7, 10);
Object.entries(who).forEach(([k, id]) => { if (inv(id)) step(api('EXECUTE_BOOK_DELIVERY', { empId: id, phaseId: 'PH-01', receivedBy: k }, store), 'تسليم ' + k); });

console.log('\n══ 7) المرتجع ══');
at(2027, 1, 9, 10);
{ const it = rows(S.RES_ITEMS).find(i => i.Emp_ID === O.newMemberId && i.Book_ID === 'BK-202');
  must(api('EMP_RETURN_REQUEST', { resItemId: it.Res_Item_ID, qty: 1, reason: 'المدرسة وزعته', condition: 'GOOD' }, OT), 'التعهيد يطلب مرتجعاً');
  const b = inv(O.newMemberId).Net_Final_Invoice_Amount;
  must(api('RESOLVE_RETURN_REQUEST', { resItemId: it.Res_Item_ID, approve: true, condition: 'GOOD' }, coord), 'المنسق يعتمد المرتجع');
  const a = inv(O.newMemberId); console.log(`   فاتورة التعهيد ${b} ← ${a.Net_Final_Invoice_Amount} · رصيد له ${a.Credit_Balance} · متبقٍ ${a.Remaining_Balance}`);
  if (Number(a.Credit_Balance) > 0) console.log('   ⇒ المبلغ الزائد رصيد له يُرد أو يُرحّل (REFUND_EMPLOYEE_CREDIT / TRANSFER_EMPLOYEE_CREDIT)'); }

console.log('\n══ 8) الترحيل لمرحلة أخرى (BK-302 لم يُطبع، BK-101 لم يكفِ) ══');
must(api('WAITLIST_DECISION', { phaseId: 'PH-01', choice: 'carry' }, RsT), 'المعاش الجديد: رحّل كتاب حفيده');
must(api('WAITLIST_DECISION', { phaseId: 'PH-01', choice: 'carry' }, GT), 'الزائر: رحّل BK-101 الذي لم يلحقه');
must(api('SET_PHASE_STATUS', { phaseId: 'PH-01', status: 'Closed' }, coord), 'إغلاق المرحلة الأولى');
at(2027, 1, 21, 10);
must(api('SAVE_PHASE', { phaseId: 'PH-02', phaseName: 'المرحلة الثانية', startDate: '2027-01-21', endDate: '2027-01-31' }, coord), 'إنشاء المرحلة الثانية');
must(api('SET_PHASE_STATUS', { phaseId: 'PH-02', status: 'Open' }, coord), 'فتح المرحلة الثانية');
const cr = step(api('CARRY_WAITLIST_TO_PHASE', { fromPhaseId: 'PH-01', toPhaseId: 'PH-02' }, coord), 'ترحيل يدوي إضافي (المفروض لا شيء متبقٍ لأن إنشاء المرحلة رحّل تلقائياً)');
{ const c = rows(S.RES_ITEMS).filter(i => i.Phase_ID === 'PH-02').map(i => i.Emp_ID + ':' + i.Book_ID + (i.Beneficiary ? '(' + i.Beneficiary + ')' : ''));
  console.log('   في المرحلة الثانية:', c.join(' · ') || 'لا شيء');
  if (!c.some(x => x.startsWith(Rs.newMemberId))) note('كتاب حفيد المعاش الجديد لم يُرحّل للمرحلة الثانية');
  if (c.some(x => x.startsWith(Rs.newMemberId)) && !c.some(x => x.includes('حفيد'))) note('الترحيل أسقط اسم المستفيد (الحفيد)'); }

console.log('\n══ 9) ما يراه كل واحد في النهاية ══');
[['الموظف', E], ['معاش النقابة', RnT], ['المعاش الجديد', RsT], ['التعهيد', OT], ['الزائر', GT]].forEach(([k, t]) => {
  const p = api('GET_EMPLOYEE_PORTAL_DATA', {}, t);
  if (!p.success) return note(k + ': البوابة لم تفتح ← ' + p.message);
  console.log(`   ${k}: أبناء ${(p.employee.kids || []).length} · حجوزات ${p.myReservations.length} · فواتير ${p.myInvoices.length} · إيصالات ${p.myPayments.length}`);
});
console.log(`\n${notes.length ? 'ملاحظات (' + notes.length + '):\n - ' + notes.join('\n - ') : 'بلا ملاحظات'}\nPERSONAS DONE: ${n} خطوة`);
if (notes.length) process.exitCode = 1;
