import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {Journal,executeOperation} from '../public/operations.mjs';
class MemoryStorage{
  constructor(){this.map=new Map();this.denyWrite=false;this.denyRead=false;}
  getItem(k){if(this.denyRead)throw Error('denied');return this.map.get(k)??null;}
  setItem(k,v){if(this.denyWrite)throw Error('denied');this.map.set(k,v);}
  removeItem(k){this.map.delete(k);}
}
const results=[];
async function check(name,fn){try{await fn();results.push({name,status:'PASS'});}catch(error){results.push({name,status:'FAIL',error:String(error)});}}
const payload={donor:'Synthetic custom donor',amount_azn:50,outcome:'success'};
const campaign='a'.repeat(32),id='b'.repeat(32),scope='support:'+campaign;
function fixture(){const storage=new MemoryStorage(),journal=new Journal(()=>storage);return {storage,journal};}

await check('commit response lost, reload restores custom payload and recovers without second send',async()=>{
  const {storage,journal}=fixture();let calls=0,serverRecord=null;
  await assert.rejects(executeOperation(journal,scope,payload,async()=>null,async()=>{calls++;serverRecord={id,status:'demo_confirmed'};throw Error('response lost');}));
  const reloaded=new Journal(()=>storage);assert.deepEqual(reloaded.load(scope).payload,payload);
  const result=await executeOperation(reloaded,scope,payload,async()=>serverRecord,async()=>{calls++;throw Error('must not send');});
  assert.equal(calls,1);assert.equal(result.id,id);
});
await check('pending changed amount cannot silently rotate operation identity',async()=>{
  const {journal}=fixture();const first=journal.start(scope,payload);let calls=0;
  await assert.rejects(executeOperation(journal,scope,{...payload,amount_azn:20},async()=>null,async()=>{calls++;}));
  assert.equal(journal.load(scope).key,first.key);assert.equal(calls,0);assert.throws(()=>journal.fresh(scope));
});
await check('storage denied before send causes no mutation and no stale in-memory key',async()=>{
  const {storage,journal}=fixture();storage.denyWrite=true;let calls=0;
  await assert.rejects(executeOperation(journal,scope,payload,async()=>null,async()=>{calls++;}));
  assert.equal(calls,0);storage.denyWrite=false;assert.equal(journal.load(scope),null);
});
await check('corrupt journal is not treated as first visit',async()=>{
  const {storage,journal}=fixture();storage.setItem(journal.prefix+scope,'{bad');let calls=0;
  await assert.rejects(executeOperation(journal,scope,payload,async()=>null,async()=>{calls++;}));
  assert.equal(calls,0);assert.equal(storage.getItem(journal.prefix+scope),'{bad');
});
await check('storage write readback mismatch prevents post',async()=>{
  const storage={getItem:()=>null,setItem:()=>{}};const journal=new Journal(()=>storage);let calls=0;
  await assert.rejects(executeOperation(journal,scope,payload,async()=>null,async()=>{calls++;}));assert.equal(calls,0);
});
await check('terminal storage failure retains recovery anchor after server commit',async()=>{
  const {storage,journal}=fixture();let calls=0;
  await assert.rejects(executeOperation(journal,scope,payload,async()=>null,async()=>{calls++;storage.denyWrite=true;return {id,status:'demo_confirmed'};}));
  storage.denyWrite=false;const pending=journal.load(scope);assert.equal(pending.result,null);
  await executeOperation(journal,scope,payload,async()=>({id,status:'demo_confirmed'}),async()=>{calls++;});assert.equal(calls,1);
});
await check('old receipt does not clear or overwrite a newer pending operation',async()=>{
  const {journal}=fixture();const current=journal.start(scope,payload);
  assert.equal(journal.receipt(scope,{request_key:'old-operation-key-001',campaign_id:campaign,id,status:'demo_confirmed'}),false);
  assert.equal(journal.load(scope).key,current.key);assert.equal(journal.load(scope).result,null);
  assert.equal(journal.receipt(scope,{request_key:current.key,campaign_id:'c'.repeat(32),id,status:'demo_confirmed'}),false);
});
await check('resolved same payload still requires explicit new operation',async()=>{
  const {journal}=fixture();let sends=0;
  const send=async()=>{sends++;return {id,status:'demo_confirmed'};};
  await executeOperation(journal,scope,payload,async()=>null,send);const first=journal.load(scope).key;
  await executeOperation(journal,scope,payload,async()=>null,send);assert.equal(sends,1);
  journal.fresh(scope,journal.load(scope).key);await executeOperation(journal,scope,payload,async()=>null,send);
  assert.equal(sends,2);assert.notEqual(journal.load(scope).key,first);
});
await check('lost failed response recovers failed, then explicit fresh attempt succeeds',async()=>{
  const {journal}=fixture();const failure={...payload,outcome:'failure'};let calls=0;
  await assert.rejects(executeOperation(journal,scope,failure,async()=>null,async()=>{calls++;throw Error('lost failed reply');}));
  const r=await executeOperation(journal,scope,failure,async()=>({id,status:'demo_failed'}),async()=>{calls++;});
  assert.equal(r.status,'demo_failed');assert.equal(calls,1);
  journal.fresh(scope,journal.load(scope).key);const success=await executeOperation(journal,scope,payload,async()=>null,async()=>({id:'d'.repeat(32),status:'demo_confirmed'}));assert.equal(success.status,'demo_confirmed');
});
await check('create response loss recovers id; changed photo digest preserves original key',async()=>{
  const {storage,journal}=fixture();const photo={title:'Synthetic',animal:'Test',beneficiary:'Example',need:'Food',story:'Synthetic test description',goal_azn:500,photo_sha256:'a'.repeat(64)};let calls=0;
  await assert.rejects(executeOperation(journal,'create',photo,async()=>null,async()=>{calls++;throw Error('lost');}));
  const first=journal.load('create').key;
  await assert.rejects(executeOperation(journal,'create',{...photo,photo_sha256:'b'.repeat(64)},async()=>null,async()=>{calls++;}));
  assert.equal(journal.load('create').key,first);
  await executeOperation(new Journal(()=>storage),'create',photo,async()=>({id,status:'created'}),async()=>{calls++;});assert.equal(calls,1);
});
await check('malformed terminal reply cannot overwrite pending recovery information',async()=>{
  const {journal}=fixture();const r=journal.start(scope,payload);
  assert.throws(()=>journal.complete(scope,r.key,{id:'bad',status:'unknown'}));assert.equal(journal.load(scope).result,null);
});
await check('valid JSON with wrong payload schema or cross-scope status fails closed',async()=>{
  const {storage,journal}=fixture();const r=journal.start(scope,payload);
  storage.setItem(journal.prefix+scope,JSON.stringify({...r,result:{id,status:'created'}}));assert.throws(()=>journal.load(scope));
  storage.setItem(journal.prefix+scope,JSON.stringify({...r,payload:{donor:'Only a name'}}));assert.throws(()=>journal.load(scope));
  storage.setItem(journal.prefix+scope,JSON.stringify({...r,payload:{...payload,amount_azn:'50'}}));assert.throws(()=>journal.load(scope));
});
await check('two journal instances with actual Web Locks cannot overwrite pending identity',async()=>{
  const {storage,journal}=fixture();const other=new Journal(()=>storage);let sends=0;
  const send=async()=>{sends++;await new Promise(resolve=>setTimeout(resolve,5));return {id,status:'demo_confirmed'};};
  const results=await Promise.allSettled([
    executeOperation(journal,scope,payload,async()=>null,send),
    executeOperation(other,scope,{...payload,amount_azn:20},async()=>null,send)
  ]);
  assert.equal(sends,1);assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  assert.equal(journal.load(scope).payload.amount_azn,50);
});
await check('two same-payload instances serialize to one terminal result',async()=>{
  const {storage,journal}=fixture();const other=new Journal(()=>storage);let sends=0;
  const send=async()=>{sends++;await new Promise(resolve=>setTimeout(resolve,5));return {id,status:'demo_confirmed'};};
  const result=await Promise.all([executeOperation(journal,scope,payload,async()=>null,send),executeOperation(other,scope,payload,async()=>null,send)]);
  assert.equal(sends,1);assert.equal(result[0].id,result[1].id);
});
await check('stale new-operation or recovery cannot clear or send a newer record',async()=>{
  const {journal}=fixture();const first=journal.start(scope,payload);journal.complete(scope,first.key,{id,status:'demo_confirmed'});
  journal.fresh(scope,first.key);const next=journal.start(scope,payload);
  assert.throws(()=>journal.fresh(scope,first.key));let sends=0;
  await assert.rejects(executeOperation(journal,scope,payload,async()=>null,async()=>{sends++;},first.key));
  assert.equal(sends,0);assert.equal(journal.load(scope).key,next.key);
});
await check('stale create retry after another view completes and clears cannot issue a new UUID',async()=>{
  const {journal}=fixture();const photo={title:'Synthetic',animal:'Test',beneficiary:'Example',need:'Food',story:'Synthetic test description',goal_azn:500,photo_sha256:'a'.repeat(64)};
  const stale=journal.start('create',photo);journal.complete('create',stale.key,{id,status:'created'});journal.fresh('create',stale.key);
  let sends=0;await assert.rejects(executeOperation(journal,'create',photo,async()=>null,async()=>{sends++;return {id,status:'created'};},stale.key));
  assert.equal(sends,0);assert.equal(journal.load('create'),null);
});
const report={status:results.every(r=>r.status==='PASS')?'PASS':'FAIL',tests:results.length,results,
  boundary:'Executed actual production Journal/executeOperation module using fault-injected transport/storage, not a claim of browser network interception'};

console.log(JSON.stringify(report));process.exitCode=report.status==='PASS'?0:1;
