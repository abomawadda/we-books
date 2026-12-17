const assert=require('node:assert/strict'), fs=require('node:fs'),crypto=require('node:crypto');
const {trainingRun}=require('../supabase/functions/books-api/training.js');
const code=fs.readFileSync(__dirname+'/../supabase/functions/books-api/logic.js','utf8');
const hash=s=>Array.from(crypto.createHash('sha256').update(s).digest());
for(const shortage of [true,false,true]){
  const {steps}=trainingRun(code,hash,shortage);
  const end=steps.at(-1);
  assert.ok(steps.every(s=>s.ordered===4));
  assert.equal(steps[0].paid,0);
  assert.equal(end.delivered,shortage?3:4);
  assert.equal(end.next,shortage?1:0);
  assert.equal(end.billed,end.paid);
  assert.ok(end.paid>0);
}
console.log('Training scenarios passed');
