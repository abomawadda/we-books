// كل حالة تبدأ بقاعدة معزولة، بلا اتصالات أو بيانات حقيقية.
const assert = require('node:assert/strict');
const { makeContext } = require('./sb-mock');
const source='PH-01', target='PH-02';
const phase={phaseId:target,phaseName:'المرحلة الثانية',startDate:'2027-01-21',endDate:'2027-01-31'};
function scenario(scheduled=false) {
  const clock={now:+new Date(2026,10,5,10)}, {ctx}=makeContext(clock);
  ctx.__init(true);
  const S=ctx.__S, rows=t=>ctx.__DB.getAllRecords(t);
  const call=(action,payload,token)=>ctx.__api(action,payload,token);
  const ok=(...args)=>{const r=call(...args);assert.equal(r.success,true,args[0]+' '+r.message);return r;};
  const admin=ok('LOGIN_ADMIN',{username:'admin',password:'Admin@2026'}).sessionToken;
  const emp=ok('LOGIN_EMPLOYEE',{empId:'1001',natIdLast4:'4512',mobile:'01012345678'}).sessionToken;
  const submit=(phaseId,qty)=>ok('SUBMIT_OR_UPDATE_RESERVATION',{phaseId,items:[{bookId:'BK-101',qty}],paymentMethod:'CASH'},emp);
  submit(source,2);
  const original=rows(S.RES_ITEMS)[0];
  clock.now=+new Date(2027,0,10);
  ok('WAITLIST_DECISION',{phaseId:source,choice:'carry'},emp);
  if(scheduled)ok('SAVE_PHASE',phase,admin);
  clock.now=+new Date(2027,0,21,9);
  if(!scheduled)ok('SAVE_PHASE',phase,admin);
  return {S,rows,call,ok,admin,emp,submit,original,clock,ctx};
}
{
  const {S,rows,call,ok,admin,emp,original,ctx}=scenario();
  const moved=rows(S.RES_ITEMS).find(i=>i.Phase_ID===target);
  assert.equal(moved.Priority_Timestamp,original.Priority_Timestamp);
  assert.equal(moved.Carried_From_Item_ID,original.Res_Item_ID);
  assert.equal(moved.Requested_Qty,2);
  const header=id=>rows(S.RES_HEADER).find(h=>h.Phase_ID===id);
  assert.equal(header(target).Total_Emp_Value,222);
  assert.equal(header(source).Total_Emp_Value,0);
  assert.equal(header(target).Calculated_Down_Payment,222);
  assert.equal(ok('GET_EMPLOYEE_PORTAL_DATA',{},emp).myReservationItems.filter(i=>i.Phase_ID===target).length,1);
  ctx.__job();ctx.__job();
  assert.equal(rows(S.RES_ITEMS).length,2);
  assert.equal(call('CARRY_WAITLIST_TO_PHASE',{fromPhaseId:target,toPhaseId:source},admin).success,false);
  ok('SET_PHASE_STATUS',{phaseId:target,status:'Closed'},admin);
  assert.match(call('CARRY_WAITLIST_TO_PHASE',{fromPhaseId:source,toPhaseId:target},admin).message,/مفتوحة/);
}
{
  const {ctx,S,rows}=scenario(true);
  ctx.__job();
  assert.equal(rows(S.RES_ITEMS).filter(i=>i.Phase_ID===target).length,1);
}
{
  const {ctx,submit,ok,call,admin,clock,S,rows}=scenario(true);
  submit(target,3);
  ctx.__job();
  assert.match(rows(S.RES_ITEMS).find(i=>i.Phase_ID===source).Unallocated_Reason,/حد النسخ/);
  assert.equal(call('SET_PHASE_STATUS',{phaseId:target,status:'Closed'},admin).success,false);
  clock.now=+new Date(2027,1,2);
  assert.match(call('GENERATE_PO_SNAPSHOT',{phaseId:target},admin).message,/ترحيل/);
  ok('SAVE_PHASE',{...phase,endDate:'2027-02-03'},admin);
  submit(target,1);
  ctx.__job();
  assert.equal(rows(S.RES_HEADER).find(i=>i.Phase_ID===target).Total_Emp_Value,333);
  submit(target,2);
  assert.equal(rows(S.RES_ITEMS).find(i=>i.Carried_From_Item_ID).Requested_Qty,2);
}
{
  const {admin,emp,ok,call,S,rows}=scenario();
  const lock={key:'RESET_LOCKED',value:true};
  ok('SAVE_SETTING',lock,admin);
  const action='RESET_OPERATIONAL_DATA', payload={confirm:'تصفير',review:'2/2/2/0',unlockOnce:'تصفير بيانات التشغيل'};
  const coord=ok('LOGIN_ADMIN',{username:'coord',password:'Coord@2026'}).sessionToken;
  for(const t of [coord,emp]) assert.equal(call(action,payload,t).success,false);
  assert.equal(call('SAVE_SETTING',{...lock,value:false},admin).success,false);
  for(const change of [{review:'1/0/0/0'},{unlockOnce:''},{confirm:'X'}]) assert.equal(call(action,{...payload,...change},admin).success,false);
  assert.equal(rows(S.RES_HEADER).length,2);
  const kept=[S.BOOKS,S.EMPLOYEES,S.USERS,S.SUPPLIERS].map(rows);
  ok(action,payload,admin);
  assert.deepEqual([S.BOOKS,S.EMPLOYEES,S.USERS,S.SUPPLIERS].map(rows),kept);
  assert.equal(rows(S.PHASES).length+rows(S.RES_HEADER).length+rows(S.RES_ITEMS).length,0);
  assert.equal(ok('GET_ADMIN_DASHBOARD_DATA',{},admin).settingsMap.RESET_LOCKED,true);
  assert.equal(call(action,payload,admin).success,false);
}
{
  const {ctx,S,rows,admin,ok,call}=scenario(true);
  const update=(id,values)=>ctx.__DB.updateRecordByPK(S.PHASES,'Phase_ID',id,values);
  update(source,{Term:'الأول'});
  update(target,{Term:'الثاني'});
  ctx.__job();
  assert.match(rows(S.RES_ITEMS)[0].Unallocated_Reason,/الترم/);
  update(target,{Term:'الأول',Allowed_Grades:'الصف الثاني الابتدائي'});
  ctx.__job();
  assert.match(rows(S.RES_ITEMS)[0].Unallocated_Reason,/الصف/);
  assert.equal(rows(S.RES_ITEMS).length,1);
  update(target,{Allowed_Grades:'ALL'});
  ctx.__DB.updateRecordByPK(S.BOOKS,'Book_ID','BK-101',{Emp_Selling_Price:116});
  ctx.__job();
  assert.equal(rows(S.RES_HEADER).find(h=>h.Phase_ID===target).Total_Emp_Value,232);
}
{
  const {ctx,S,rows,admin,ok,call,original}=scenario(true);
  ctx.__DB.updateRecordByPK(S.RES_ITEMS,'Res_Item_ID',original.Res_Item_ID,{Waitlist_Choice:''});
  ctx.__job();
  assert.equal(rows(S.RES_ITEMS).length,1);
  const request={fromPhaseId:source,toPhaseId:target,includeUndecided:true};
  assert.match(call('CARRY_WAITLIST_TO_PHASE',request,admin).message,/سبب/);
  ok('CARRY_WAITLIST_TO_PHASE',{...request,reason:'موافقة العضو في المكتب'},admin);
  assert.equal(rows(S.RES_ITEMS).length,2);
}
console.log('PASS transfer, protections, scheduled opening, totals, reset');
