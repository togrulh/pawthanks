// Durable immutable operation identity. Corrupt/unavailable storage never means an empty journal.
const validKey=value=>typeof value==='string'&&/^[a-zA-Z0-9-]{16,64}$/.test(value);
const validId=value=>typeof value==='string'&&/^[a-f0-9]{32}$/.test(value);
const signature=value=>JSON.stringify(Object.keys(value).sort().map(key=>[key,value[key]]));
const validText=(v,min,max)=>typeof v==='string'&&v.trim().length>=min&&v.length<=max&&!/[\uD800-\uDFFF]/u.test(v);
function validPayload(scope,p){
  if(!p||typeof p!=='object'||Array.isArray(p))return false;
  const keys=Object.keys(p).sort().join(',');
  if(scope==='create')return keys==='animal,beneficiary,goal_azn,need,photo_sha256,story,title'&&
    validText(p.title,3,80)&&validText(p.beneficiary,2,60)&&validText(p.animal,1,24)&&validText(p.need,2,40)&&validText(p.story,10,600)&&
    Number.isInteger(p.goal_azn)&&p.goal_azn>=1&&p.goal_azn<=100000&&/^[a-f0-9]{64}$/.test(p.photo_sha256);
  return /^support:[a-f0-9]{32}$/.test(scope)&&keys==='amount_azn,donor,outcome'&&validText(p.donor,1,28)&&
    Number.isInteger(p.amount_azn)&&p.amount_azn>=1&&p.amount_azn<=100000&&['success','failure'].includes(p.outcome);
}
const terminalAllowed=(scope,status)=>scope==='create'?status==='created':['demo_confirmed','demo_failed'].includes(status);
export class Journal {
  constructor(storage){this.storage=storage;this.prefix='pawthanks-operation-v1:';}
  load(scope){
    let raw;
    try{raw=this.storage().getItem(this.prefix+scope);}catch{throw new Error('Recovery storage is unavailable. No new attempt was sent.');}
    if(raw===null)return null;
    try{
      const r=JSON.parse(raw);
      if(!r||!validKey(r.key)||!validPayload(scope,r.payload))throw new Error();
      if(r.result!==null&&(!r.result||!validId(r.result.id)||!terminalAllowed(scope,r.result.status)))throw new Error();
      return r;
    }catch{throw new Error('The recovery record could not be read. It was not replaced with a new attempt.');}
  }
  write(scope,record){
    const raw=JSON.stringify(record);
    try{const storage=this.storage();storage.setItem(this.prefix+scope,raw);if(storage.getItem(this.prefix+scope)!==raw)throw new Error();}
    catch{throw new Error('The recovery record could not be saved. Check again; no new attempt identity will be created.');}
    return record;
  }
  start(scope,payload){
    if(!validPayload(scope,payload))throw new Error('The attempt details are invalid. No new attempt was sent.');
    const existing=this.load(scope);
    if(existing){if(signature(existing.payload)!==signature(payload))throw new Error('The previous attempt is unresolved. Its details were not changed and no new attempt was created.');return existing;}
    return this.write(scope,{key:crypto.randomUUID(),payload:JSON.parse(JSON.stringify(payload)),result:null});
  }
  complete(scope,key,result){
    const r=this.load(scope);
    if(!r||r.key!==key)throw new Error('The result does not match the current attempt.');
    if(!result||!validId(result.id)||!terminalAllowed(scope,result.status))throw new Error('The result could not be read. The previous attempt has been preserved.');
    if(r.result&&(r.result.id!==result.id||r.result.status!==result.status))throw new Error('The previous result is different and was not changed.');
    return this.write(scope,{...r,result});
  }
  fresh(scope,expectedKey){
    const r=this.load(scope);if(!r||r.key!==expectedKey)throw new Error('The attempt changed in another tab. Check it before continuing.');
    if(!r.result)throw new Error('Recover the pending attempt first.');
    try{const storage=this.storage();storage.removeItem(this.prefix+scope);if(storage.getItem(this.prefix+scope)!==null)throw new Error();}
    catch{throw new Error('Storage is not ready for a new attempt.');}
  }
  receipt(scope,receipt){
    const r=this.load(scope);
    if(!r||scope!=='support:'+receipt.campaign_id||r.key!==receipt.request_key)return false;
    if(r.result&&r.result.id!==receipt.id)return false;
    this.complete(scope,r.key,{id:receipt.id,status:receipt.status});return true;
  }
  async run(scope,fn){
    if(!globalThis.navigator?.locks)throw new Error('Safe attempt recovery is unavailable in this browser. No new attempt was sent.');
    return navigator.locks.request(this.prefix+scope,{mode:'exclusive'},fn);
  }
}
export async function executeOperation(journal,scope,payload,recover,send,expectedKey=null){
  return journal.run(scope,async()=>{
    if(expectedKey&&journal.load(scope)?.key!==expectedKey)throw new Error('The previous attempt changed in another tab. No new attempt was sent.');
    const r=journal.start(scope,payload);
    if(r.result)return r.result;
    const result=await recover(r.key)||await send(r.key,r.payload);
    journal.complete(scope,r.key,result);
    return result;
  });
}
