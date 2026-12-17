// لا يتلقى مخزن الإنتاج أو جلسة المستخدم. يعيد ملخصات رقمية فقط.
import {createRuntime,memoryStore} from "./engine.js";

export function trainingRun(code,sha256,shortage=true) {
  let now=new Date(2026,10,5,10).getTime();
  class TrainingDate extends Date {
    constructor(...args){ super(...(args.length?args:[now])); }
    static now(){return now;}
  }
  const rt=createRuntime({code,sha256,DateClass:TrainingDate}), store=memoryStore();
  const run=(key,fn)=>rt.runSync(store,key,fn);
  run("INIT",g=>{g.seedInitialData_();return {success:true};});
  const admin={userType:"ADMIN",userId:"USR-01",role:"Admin",fullName:"مدير التدريب"};
  const phaseId="PH-01", ids=["1001","1002"], steps=[];
  function call(action,args={},empId) {
    const user=empId?{userType:"EMPLOYEE",role:"Employee",empId,fullName:"عضو تدريب"}:admin;
    const r=run(action,rt.apiFn(action,{phaseId,...args},user));
    if(!r.success) throw new Error(action+" · "+r.message);
    return r;
  }
  const rows=key=>run(key,g=>g.DB_Engine.getAllRecords(rt.S[key]));
  function record(title,detail){
    const items=rows("RES_ITEMS"),inv=rows("EMP_INVOICES");
    const sum=(list,k)=>list.reduce((s,x)=>s+(Number(x[k])||0),0);
    steps.push({title,detail,ordered:steps[0]?.ordered ?? sum(items.filter(i=>i.Phase_ID===phaseId),"Requested_Qty"),
      allocated:sum(items,"Allocated_Qty"),delivered:sum(items,"Delivered_Qty"),
      next:sum(items.filter(i=>i.Phase_ID==="PH-02"),"Requested_Qty"),
      billed:sum(inv,"Net_Final_Invoice_Amount"),paid:sum(inv,"Total_Paid_Amount")});
  }
  for (const id of ids) {
    call("SUBMIT_OR_UPDATE_RESERVATION",{items:[{bookId:"BK-101",qty:1},{bookId:"BK-102",qty:1}],paymentMethod:"CASH"},id);
    now+=60000;
  }
  record("تسجيل حجزين","طلب كل عضو نسختين. أولوية الحجز الأول محفوظة.");
  now=new Date(2027,0,2,10).getTime();
  const po=call("GENERATE_PO_SNAPSHOT");
  record("تجميد الحصر","راجع إجمالي الطلب قبل استلام فاتورة المكتبة.");
  call("SUBMIT_SUPPLIER_INVOICE",{supplierId:"SUP-01",supplierInvoiceNo:"TRAIN-1",invoiceDate:"2027-01-02",items:po.snapshot.map(x=>({
    bookId:x.Book_ID,orderedQty:x.Net_Order_To_Supplier_Qty,receivedQty:x.Net_Order_To_Supplier_Qty-(shortage && x.Book_ID==="BK-102"?1:0),coverPrice:0,itemDiscPct:20}))});
  call("RUN_ALLOCATION_ENGINE");
  record("التوريد والتخصيص",shortage?"وردت ثلاث نسخ. النسخة الرابعة في الانتظار ولا تُحصّل قيمتها.":"وردت الكمية كاملة وصدرت فاتورتان.");
  now=new Date(2027,0,7,10).getTime();
  for(const i of rows("EMP_INVOICES")){
    call("TOGGLE_PARCEL_PACKED",{empId:i.Emp_ID,packed:true});
    call("RECORD_EMPLOYEE_PAYMENT",{empInvId:i.Emp_Inv_ID,amount:i.Net_Final_Invoice_Amount,paymentMethod:"CASH"});
  }
  record("التجهيز والتحصيل","تم تجهيز الطردين وتحصيل صافي الفاتورتين نقدًا.");
  for (const empId of ids) call("EXECUTE_BOOK_DELIVERY",{empId,receivedBy:"عضو تدريب"});
  record("التسليم","طابق عدد النسخ المسلّمة مع المخصّصة وتحقق من سداد الفواتير.");
  now=new Date(2027,0,21,10).getTime();
  call("SAVE_PHASE",{phaseId:"PH-02",phaseName:"الثانية",startDate:"2027-01-21",endDate:"2027-01-31"});
  if(shortage){
    call("WAITLIST_DECISION",{choice:"carry"},ids[1]);
  }
  record("فتح المرحلة الثانية",shortage?"انتقلت النسخة الناقصة بعد اختيار العضو الترحيل.":"اكتمل التسليم ولم تُرحّل أي نسخة.");
  return {success:true,steps};
}
