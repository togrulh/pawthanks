const MAX_BODY=1500000,MAX_PHOTO=1000000;
const id=()=>crypto.randomUUID().replaceAll('-','');
class UserError extends Error{constructor(status,message){super(message);this.status=status;}}
const fail=(status,message)=>{throw new UserError(status,message);};
const json=(value,status=200)=>Response.json(value,{status});
const validId=v=>typeof v==='string'&&/^[a-f0-9]{32}$/.test(v);
function key(v){if(typeof v!=='string'||!/^[a-zA-Z0-9-]{16,64}$/.test(v))fail(422,'The attempt identifier is invalid.');return v;}
function text(v,min,max){if(typeof v!=='string')fail(422,'Please complete the text fields.');v=v.trim().replace(/\s+/gu,' ');if([...v].length<min||[...v].length>max||/[\uD800-\uDFFF\x00-\x1f]/u.test(v))fail(422,'Please check the text fields.');return v;}
function amount(v){if(!Number.isSafeInteger(v)||v<1||v>100000)fail(422,'The amount must be a whole number between 1 and 100,000.');return v;}
async function payload(request,limit){
 const length=Number(request.headers.get('content-length')||0);if(!Number.isSafeInteger(length)||length<0)fail(400,'The request size is invalid.');if(length>limit)fail(413,'The request is too large.');
 const reader=request.body?.getReader();if(!reader)fail(422,'No data was provided.');const chunks=[];let total=0;
 while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>limit){await reader.cancel();fail(413,'The request is too large.');}chunks.push(value);}
 const all=new Uint8Array(total);let offset=0;for(const chunk of chunks){all.set(chunk,offset);offset+=chunk.length;}
 let data;try{data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(all));}catch{fail(422,'The data could not be read.');}
 if(!data||typeof data!=='object'||Array.isArray(data))fail(422,'The data format is invalid.');return data;
}
async function digest(bytes){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(v=>v.toString(16).padStart(2,'0')).join('');}
function photo(value){
 if(typeof value!=='string'||value.length>1400000||!/^[A-Za-z0-9+/]*={0,2}$/.test(value))fail(422,'The photo could not be read.');
 let decoded;try{decoded=Uint8Array.from(atob(value),c=>c.charCodeAt(0));}catch{fail(422,'The photo could not be read.');}
 if(decoded.length<20||decoded.length>MAX_PHOTO||decoded[0]!==255||decoded[1]!==216)fail(422,'Choose a JPEG photo under 1 MB.');
 // Strip JPEG metadata segments without allocating an expanded raster; preserve compressed scan bytes.
 const parts=[decoded.subarray(0,2)];let at=2,dimensions=null,scan=false;
 while(at<decoded.length){
  const start=at;if(decoded[at++]!==255)fail(422,'The JPEG photo could not be read.');while(decoded[at]===255)at++;
  const marker=decoded[at++];if(marker===217){parts.push(decoded.subarray(start,at));break;}
  if(marker===218){const size=(decoded[at]<<8)|decoded[at+1];if(size<6||at+size>=decoded.length||decoded.at(-2)!==255||decoded.at(-1)!==217)fail(422,'The JPEG photo could not be read.');scan=true;parts.push(decoded.subarray(start));break;}
  if(marker===216||marker===0||marker<192)fail(422,'The JPEG photo could not be read.');
  const size=(decoded[at]<<8)|decoded[at+1];if(size<2||at+size>decoded.length)fail(422,'The JPEG photo could not be read.');
  if([192,193,194].includes(marker)){if(size<8)fail(422,'The JPEG photo could not be read.');const h=(decoded[at+3]<<8)|decoded[at+4],w=(decoded[at+5]<<8)|decoded[at+6];dimensions={w,h};}
  if(!(marker>=224&&marker<=239)&&marker!==254)parts.push(decoded.subarray(start,at+size));at+=size;
 }
 if(!scan||!dimensions||dimensions.w<32||dimensions.h<32||dimensions.w>1600||dimensions.h>1600)fail(422,'The photo dimensions are invalid.');
 const bytes=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));let out=0;for(const p of parts){bytes.set(p,out);out+=p.length;}return bytes;
}
const campaignSQL=`SELECT c.id,c.title,c.beneficiary,c.animal,c.need,c.story,c.goal_qepik,c.created_at,
 COALESCE(SUM(CASE WHEN s.status='demo_confirmed' THEN s.amount_qepik ELSE 0 END),0) supported_qepik,
 COUNT(CASE WHEN s.status='demo_confirmed' THEN 1 END) support_count
 FROM campaigns c LEFT JOIN supports s ON s.campaign_id=c.id WHERE c.id=? GROUP BY c.id`;
async function campaign(env,cid){const r=await env.DB.prepare(campaignSQL).bind(cid).first();if(!r)fail(404,'Campaign not found.');return r;}
async function creation(env,token){const r=await env.DB.prepare('SELECT id FROM campaigns WHERE request_key=?').bind(token).first();if(!r)fail(404,'No completed result has been found for this attempt yet.');return {request_key:token,campaign:await campaign(env,r.id)};}
async function receipt(env,rid,failedAllowed=false){
 const r=await env.DB.prepare(`SELECT s.id,s.request_key,s.campaign_id,s.donor,s.amount_qepik,s.status,s.created_at,c.title,c.animal,c.beneficiary FROM supports s JOIN campaigns c ON c.id=s.campaign_id WHERE s.id=?`).bind(rid).first();
 if(!r)fail(404,'Record not found.');if(!failedAllowed&&r.status!=='demo_confirmed')fail(409,'This demo attempt did not succeed.');return r;
}
async function create(request,env){
 const p=await payload(request,MAX_BODY),token=key(p.request_key),fields={title:text(p.title,3,80),beneficiary:text(p.beneficiary,2,60),animal:text(p.animal,1,24),need:text(p.need,2,40),story:text(p.story,10,600),goal_azn:amount(p.goal_azn)};
 const raw=photo(p.photo_base64),fingerprint=await digest(new TextEncoder().encode(JSON.stringify(fields)+'\0'+await digest(raw)));
 const previous=await env.DB.prepare('SELECT id,fingerprint FROM campaigns WHERE request_key=?').bind(token).first();
 if(previous){if(previous.fingerprint!==fingerprint)fail(409,'This campaign attempt was already recorded with different details.');return json(await campaign(env,previous.id),201);}
 const cid=id(),object='campaign/'+await digest(new TextEncoder().encode(token+'\0'+fingerprint))+'.jpg';await env.BUCKET.put(object,raw,{httpMetadata:{contentType:'image/jpeg'}});
 let result;
 try{
  const results=await env.DB.batch([
   env.DB.prepare(`INSERT INTO campaigns SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM campaigns)<200 ON CONFLICT(request_key) DO NOTHING`).bind(cid,token,fingerprint,fields.title,fields.beneficiary,fields.animal,fields.need,fields.story,fields.goal_azn*100,object,new Date().toISOString()),
   env.DB.prepare('SELECT id,fingerprint,photo_key FROM campaigns WHERE request_key=?').bind(token)
  ]);result=results[1].results[0];
 }catch(error){
  // A lost database response may follow a committed transaction. Retain the
  // uploaded object rather than risk deleting a committed campaign's photo.
  throw error;
 }
 if(!result||result.photo_key!==object)await env.BUCKET.delete(object);
 if(!result)fail(429,'The demo campaign limit has been reached. You can still view existing campaigns.');
 if(result.fingerprint!==fingerprint)fail(409,'This campaign attempt was already recorded with different details.');
 return json(await campaign(env,result.id),201);
}
async function support(request,env,cid){
 const p=await payload(request,4096),token=key(p.request_key),donor=text(p.donor,1,28),qepik=amount(p.amount_azn)*100;
 if(!['success','failure'].includes(p.outcome))fail(422,'The demo outcome is invalid.');const status=p.outcome==='success'?'demo_confirmed':'demo_failed';
 await campaign(env,cid);const rid=id();
 const rows=await env.DB.batch([
  env.DB.prepare(`INSERT INTO supports SELECT ?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM supports)<5000 ON CONFLICT(campaign_id,request_key) DO NOTHING`).bind(rid,cid,token,donor,qepik,status,new Date().toISOString()),
  env.DB.prepare('SELECT id,donor,amount_qepik,status FROM supports WHERE campaign_id=? AND request_key=?').bind(cid,token)
 ]);const r=rows[1].results[0];if(!r)fail(429,'The demo support limit has been reached.');
 if(r.donor!==donor||r.amount_qepik!==qepik||r.status!==status)fail(409,'This attempt was already recorded with different details.');
 return json({receipt_id:r.id,status:r.status});
}
async function handle(request,env){
 const url=new URL(request.url),path=url.pathname;
 if(request.method==='POST'){const origin=request.headers.get('origin');if(origin&&origin!==url.origin)fail(403,'Origin not allowed');}
 if(path==='/health')return json({status:'ready',mode:'public demo',payments:false,revision:'ml-release-3',storage:'D1/R2',photo_check:'experimental: browser CPU/WASM'});
 if(request.method==='POST'&&path==='/api/campaigns')return create(request,env);
 let m;
 if(request.method==='GET'&&(m=path.match(/^\/api\/campaign-operations\/([A-Za-z0-9-]{16,64})$/)))return json(await creation(env,m[1]));
 if((m=path.match(/^\/api\/campaigns\/([a-f0-9]{32})(?:\/(photo|support|attempts)(?:\/([A-Za-z0-9-]{16,64}))?)?$/))){
  const [,cid,action,token]=m;
  if(!action&&request.method==='GET')return json(await campaign(env,cid));
  if(action==='support'&&request.method==='POST')return support(request,env,cid);
  if(action==='attempts'&&request.method==='GET'){key(token);const row=await env.DB.prepare('SELECT id FROM supports WHERE campaign_id=? AND request_key=?').bind(cid,token).first();if(!row)fail(404,'No completed result has been found for this attempt yet.');return json(await receipt(env,row.id,true));}
  if(action==='photo'&&request.method==='GET'){const row=await env.DB.prepare('SELECT photo_key FROM campaigns WHERE id=?').bind(cid).first();if(!row)fail(404,'Photo not found.');const object=await env.BUCKET.get(row.photo_key);if(!object)fail(404,'Photo not found.');return new Response(object.body,{headers:{'Content-Type':'image/jpeg'}});}
 }
 if(request.method==='GET'&&(m=path.match(/^\/api\/receipts\/([a-f0-9]{32})$/)))return json(await receipt(env,m[1]));
 if(path.startsWith('/api/'))fail(404,'Record not found.');
 if(request.method!=='GET'&&request.method!=='HEAD')fail(405,'This request method is not supported.');
 const target=path==='/'||path==='/create'||/^\/(c|thanks)\/[a-f0-9]{32}$/.test(path)?'/':path;
 return env.ASSETS.fetch(new Request(new URL(target,url.origin),request));
}
export default {async fetch(request,env){
 let response;try{response=await handle(request,env);}catch(error){response=json({detail:error instanceof UserError?error.message:'The service is temporarily unavailable. If your attempt was saved, recover it before trying again.'},error instanceof UserError?error.status:503);}
 response=new Response(response.body,response);response.headers.set('X-Content-Type-Options','nosniff');response.headers.set('Referrer-Policy','no-referrer');response.headers.set('Cache-Control',new URL(request.url).pathname.startsWith('/vendor/ort-1.31.1/')||new URL(request.url).pathname==='/models/mnv3_small_ee0052fb.onnx'?'public, max-age=31536000, immutable':'no-store');
 response.headers.set('Content-Security-Policy',"default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'");
 return response;
}};
export {photo,text,amount};
