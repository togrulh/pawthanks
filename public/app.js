'use strict';
import {Journal,executeOperation} from '/operations.mjs';
import {preparePhoto} from '/photo.mjs';
const journal=new Journal(()=>window.localStorage);
const $=id=>document.getElementById(id);
const money=q=>(q/100).toLocaleString('en-US',{maximumFractionDigits:0})+' AZN';
const keyOK=k=>/^[a-f0-9]{32}$/.test(k||'');
async function api(url,options={}){const response=await fetch(url,options);const body=await response.json();if(!response.ok){const error=new Error(body.detail||'The request could not be completed. Please try again.');error.status=response.status;throw error;}return body;}
async function lookup(url){try{return await api(url);}catch(error){if(error.status===404)return null;throw error;}}
const supportResult=r=>({id:r.id||r.receipt_id,status:r.status});
async function recoverSupport(id,key){const r=await lookup('/api/campaigns/'+id+'/attempts/'+key);return r?supportResult(r):null;}
async function recoverCreate(key){const r=await lookup('/api/campaign-operations/'+key);return r?{id:r.campaign.id,status:'created'}:null;}
async function photoDigest(blob){const hash=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());return Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('');}
function post(data){return {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)};}
function notice(id,text,kind=''){const el=$(id);el.textContent=text;el.className='analysis '+kind;}
function set(id,text){$(id).textContent=text;}
function errorPage(error){$('app').innerHTML='<section class="intro"><h1>This page could not be opened.</h1><p id="error-detail"></p><a class="primary" href="/">Back to home</a></section>';set('error-detail',error.message);}
function home(){
  $('app').innerHTML=`<section class="intro home"><p class="eyebrow">A CLEAR PATH FROM SHELTER TO SUPPORTER</p><h1>Support starts<br>with a campaign.</h1><p class="lead">Bring a photo and a specific need together.<br>Share the campaign link and try the support demo.</p><a class="primary" href="/create">Create a shelter campaign</a><a id="recent" class="secondary inline" hidden>Open your last campaign</a></section>
  <section class="role-grid"><article class="info-card"><span class="eyebrow">01 / SHELTER</span><h2>Describe the need</h2><p>Add a pet photo, the purpose of the support and a target. Get a campaign link to share.</p></article><article class="info-card"><span class="eyebrow">02 / SUPPORTER</span><h2>Open a campaign</h2><p>Supporters see the need, choose an amount and try simulated support. No photo upload is needed.</p></article><article class="info-card"><span class="eyebrow">03 / THANK YOU</span><h2>A keepsake after support</h2><p>After a successful demo attempt, a personal thank-you card is made with the campaign photo.</p></article></section>`;
  $('recent').insertAdjacentHTML('beforebegin','<a id="example" class="secondary inline" hidden>Try the sample campaign</a>');
  lookup('/api/campaign-operations/public-example-campaign-en-v1').then(r=>{if(r){$('example').href='/c/'+r.campaign.id;$('example').hidden=false;}}).catch(()=>{});
  try{const last=localStorage.getItem('pawthanks-last-campaign');if(keyOK(last)){$('recent').href='/c/'+last;$('recent').hidden=false;}}catch{}
}
async function create(){
  $('app').innerHTML=`<section class="intro"><p class="eyebrow">FOR SHELTERS</p><h1>Share a need.<br>Make support possible.</h1><p class="lead">One photo, a clear purpose and a campaign page you can share.</p></section>
  <div class="workspace"><section class="controls"><div class="step"><span>1</span><h2>Campaign photo</h2></div><p class="sub">Supporters will see this photo. Photo notices do not prevent you from using it.</p><div class="upload"><label class="primary" for="photo">Choose a photo</label><input id="photo" type="file" accept="image/jpeg,image/png,image/webp"><button id="sample" class="secondary">Use the sample photo</button></div><p class="hint">JPEG, PNG or WEBP · up to 10 MB · resized for sharing</p><div id="analysis" class="analysis" role="status" aria-live="polite">Choose a photo to begin.</div>
  <form id="campaign-form"><div class="step second"><span>2</span><h2>Describe the need</h2></div><label for="title">Campaign title<input id="title" value="Food support for Cotton" minlength="3" maxlength="80" required></label><div class="fields"><label for="beneficiary">Shelter / beneficiary<input id="beneficiary" value="Example shelter" minlength="2" maxlength="60" required></label><label for="animal">Pet name<input id="animal" value="Cotton" maxlength="24" required></label></div>
  <div class="fields"><label for="need">Support purpose<select id="need"><option>Food</option><option>Care</option><option>Veterinary care</option><option>Shelter facilities</option></select></label><label for="goal">Target amount (AZN)<input id="goal" type="number" value="500" min="1" max="100000" step="1" required></label></div><label for="story">Brief description of the need<textarea id="story" rows="4" minlength="10" maxlength="600" required>Sample campaign: try a support flow to help feed Cotton. This is a fictional demonstration, not a real appeal.</textarea></label><p class="privacy left">Creating a campaign saves your photo and text in this public demo. Anyone with the link can view them. Only use content you have permission to share. Do not include personal or confidential information.</p><button id="publish" class="primary wide" type="submit" disabled>Create campaign and get link</button><div id="create-status" class="analysis" role="status" hidden></div></form></section>
  <aside class="preview"><div class="preview-heading"><span>CAMPAIGN PHOTO</span><span>YOUR CHOICE</span></div><div class="card"><div id="empty" class="empty"><span>♡</span><p>Start with a photo.</p></div><img id="chosen" alt="Photo selected for the campaign" hidden><div class="card-copy"><p>WHAT WILL THE LINK SHOW?</p><h2>The need, in one place.</h2><p>A photo, a description, a target and a demo support form. Supporters do not upload photos.</p><span class="card-demo">SHARE THE CAMPAIGN LINK WITH OTHERS</span></div></div></aside></div>`;
  $('campaign-form').insertAdjacentHTML('afterend','<div id="create-recovery"><button id="recover-create" type="button" class="secondary inline" hidden>Check previous attempt</button><a id="previous-campaign" class="secondary inline" hidden>Open previous campaign</a><button id="new-create" type="button" class="secondary inline" hidden>Create another campaign</button></div>');
  let selected=null,url=null,sequence=0,busy=false,blocked=false,selectedDigest=null,shownCreateKey=null;
  const scope='create';
  function fields(){const clean=id=>$(id).value.trim().replace(/\s+/g,' ');return {title:clean('title'),beneficiary:clean('beneficiary'),animal:clean('animal'),need:clean('need'),story:clean('story'),goal_azn:Number($('goal').value)};}
  function lock(value){['title','beneficiary','animal','need','story','goal'].forEach(id=>$(id).disabled=value);}
  function restore(payload){
    // A pending operation may contain a visitor-entered purpose. Restore it
    // verbatim so a language update never changes an immutable retry payload.
    if(!Array.from($('need').options).some(option=>option.value===payload.need))$('need').add(new Option(payload.need,payload.need));
    for(const id of ['title','beneficiary','animal','need','story'])$(id).value=payload[id];$('goal').value=payload.goal_azn;
  }
  function error(error){blocked=true;$('publish').disabled=true;$('create-status').hidden=false;notice('create-status',error.message,'error');$('recover-create').hidden=false;}
  function terminal(result,key){shownCreateKey=key;$('previous-campaign').href='/c/'+result.id;$('previous-campaign').hidden=false;$('new-create').hidden=false;$('publish').disabled=true;lock(true);notice('create-status','Your previous campaign was created. Open it or explicitly start a new campaign.');}
  async function recover(){
    $('create-status').hidden=false;
    try{await journal.run(scope,async()=>{blocked=false;const r=journal.load(scope);if(!r){
        if(shownCreateKey){const result=await recoverCreate(shownCreateKey);if(result){terminal(result,shownCreateKey);return;}throw new Error('The recovery record for your previous attempt was not found. No new attempt was sent.');}
        lock(false);$('publish').disabled=!selected;notice('create-status','Ready for a new campaign.');return;}
      shownCreateKey=r.key;restore(r.payload);lock(true);$('recover-create').hidden=false;
      const result=await recoverCreate(r.key);
      if(result){journal.complete(scope,r.key,result);terminal(result,r.key);}
      else{notice('create-status','Your previous attempt is pending. Select the same photo to continue that attempt.');$('publish').textContent='Continue previous campaign attempt';$('publish').disabled=!selected||selectedDigest!==r.payload.photo_sha256;}});
    }catch(e){error(e);}
  }
  async function choose(blob){
    if(busy)return;const own=++sequence;selected=null;selectedDigest=null;$('publish').disabled=true;if(url){URL.revokeObjectURL(url);url=null;}$('chosen').hidden=true;$('empty').hidden=false;
    if(blob.size>10000000){notice('analysis','The photo exceeds the 10 MB limit.','error');return;}notice('analysis','Preparing photo and checking it… First use may take longer.');
    try{const result=await preparePhoto(blob);blob=result.blob;if(own!==sequence)return;
      const test=new Image(),newURL=URL.createObjectURL(blob);await new Promise((resolve,reject)=>{test.onload=resolve;test.onerror=()=>reject(new Error('The photo could not be displayed.'));test.src=newURL;});if(own!==sequence){URL.revokeObjectURL(newURL);return;}
      const digest=await photoDigest(blob);if(own!==sequence){URL.revokeObjectURL(newURL);return;}
      const pending=journal.load(scope);
      if(pending&&pending.payload.photo_sha256!==digest){URL.revokeObjectURL(newURL);throw new Error('Select the same photo for your previous attempt. No new attempt was created.');}
      if(pending){shownCreateKey=pending.key;restore(pending.payload);lock(true);}
      selected=blob;selectedDigest=digest;url=newURL;$('chosen').src=url;$('chosen').hidden=false;$('empty').hidden=true;
      notice('analysis',result.qualification==='unavailable'?'Photo ready. Automatic checking could not be completed. You can still use this photo.':result.warning?'Experimental photo note: this image may be blurry. Review it or keep it; notices can be wrong.':'The experimental check did not flag blur. This is not a guarantee of photo quality.',result.warning?'warning':'');$('publish').disabled=blocked||Boolean(pending&&pending.result);
    }catch(error){if(own===sequence)notice('analysis',error.message,'error');}
  }
  $('photo').addEventListener('change',e=>{if(e.target.files[0])choose(e.target.files[0]);});$('sample').addEventListener('click',async()=>{try{const r=await fetch('/sample.jpg');await choose(await r.blob());}catch{notice('analysis','The sample photo could not be opened.','error');}});
  $('campaign-form').addEventListener('submit',async event=>{
    event.preventDefault();if(busy||blocked||!selected||!$('campaign-form').reportValidity())return;
    const values=fields();restore(values);if(!$('campaign-form').reportValidity())return;
    const blob=selected,captured={...values,photo_sha256:selectedDigest},expectedKey=shownCreateKey;busy=true;lock(true);$('publish').disabled=true;$('photo').disabled=true;$('sample').disabled=true;$('create-status').hidden=false;notice('create-status','Creating campaign…');
    try{const result=await executeOperation(journal,scope,captured,recoverCreate,async(key,payload)=>{
        shownCreateKey=key;
        const photo=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=reject;reader.readAsDataURL(blob);});
        const {photo_sha256,...values}=payload;const data=await api('/api/campaigns',post({...values,request_key:key,photo_base64:photo}));return {id:data.id,status:'created'};
      },expectedKey);
      try{localStorage.setItem('pawthanks-last-campaign',result.id);}catch{}window.location.href='/c/'+result.id;
    }catch(e){try{if(!shownCreateKey)shownCreateKey=journal.load(scope)?.key||null;}catch{}notice('create-status',e.message+' Check the previous attempt before continuing.','error');$('recover-create').hidden=false;}
    finally{busy=false;$('photo').disabled=false;$('sample').disabled=false;try{const r=journal.load(scope);$('publish').disabled=blocked||Boolean(r&&r.result);if(!r)lock(false);}catch(e){error(e);}}
  });
  $('recover-create').addEventListener('click',recover);
  $('new-create').addEventListener('click',async()=>{try{await journal.run(scope,()=>{if(journal.load(scope))journal.fresh(scope,shownCreateKey);});window.location.reload();}catch(e){error(e);}});
  try{if(journal.load(scope))await recover();}catch(e){error(e);}
}
async function campaign(id){
  const c=await api('/api/campaigns/'+id);
  $('app').innerHTML=`<section class="intro compact"><p class="eyebrow">CAMPAIGN / SUPPORTER PAGE</p><h1 id="campaign-title"></h1><p class="lead" id="campaign-beneficiary"></p></section><div class="workspace"><section><img class="campaign-photo" id="campaign-photo" alt="Pet shown in the campaign"><div class="story-box"><span class="tag" id="need-label"></span><h2>What is the support for?</h2><p id="campaign-story" class="story"></p><small>This information was provided by the campaign creator and has not been independently verified.</small></div><div class="share-box"><strong>Share the campaign</strong><label for="share-link">Campaign link anyone can open<input id="share-link" readonly></label><button id="copy-link" class="secondary">Copy link</button><span id="copy-status" role="status"></span></div></section>
  <aside class="controls"><p class="eyebrow">SUPPORT TARGET</p><h2 id="goal-line" class="amount-line"></h2><progress id="progress" max="100" value="0"></progress><p id="support-count" class="sub"></p><div class="destination"><strong>Who is the intended beneficiary?</strong><p id="destination-name"></p><small>This is the intended recipient. No money is transferred in this demo.</small></div><form id="support-form"><label for="donor">Nickname on the card<input id="donor" value="A friend" maxlength="28" required></label><label for="amount">Demo support amount (AZN)<input id="amount" type="number" value="20" min="1" max="100000" step="1" required></label><div class="quick-amounts"><button type="button" data-amount="10">10 AZN</button><button type="button" data-amount="20">20 AZN</button><button type="button" data-amount="50">50 AZN</button></div><button id="support-success" class="primary wide" type="submit">Complete demo support</button><button id="support-failure" class="text-button" type="button">Try a failed attempt</button><p class="privacy left">No card details are needed. No real money is charged. A thank-you card is created only after a successful demo attempt.</p><div id="support-status" class="analysis" hidden role="status"></div></form></aside></div>`;
  set('campaign-title',c.title);set('campaign-beneficiary',c.beneficiary+' · demo campaign');set('campaign-story',c.story);set('need-label',c.need);set('destination-name',c.beneficiary);$('campaign-photo').src='/api/campaigns/'+id+'/photo';set('goal-line',money(c.supported_qepik)+' / '+money(c.goal_qepik));$('progress').value=Math.min(100,100*c.supported_qepik/c.goal_qepik);set('support-count','Successful demo support attempts: '+c.support_count+' · not real donations');$('share-link').value=window.location.origin+'/c/'+id;
  $('copy-link').addEventListener('click',async()=>{try{await navigator.clipboard.writeText($('share-link').value);set('copy-status','Link copied.');}catch{$('share-link').select();set('copy-status','Select the link and copy it manually.');}});document.querySelectorAll('[data-amount]').forEach(button=>button.addEventListener('click',()=>{$('amount').value=button.dataset.amount;}));
  $('support-form').insertAdjacentHTML('beforeend','<button id="recover-support" class="secondary inline" type="button" hidden>Continue previous attempt</button><a id="previous-receipt" class="secondary inline" hidden>Open previous thank-you card</a><button id="new-support" class="secondary inline" type="button" hidden>Start a new support attempt</button>');
  const scope='support:'+id;let busy=false,shownSupportKey=null;
  function lock(value){['donor','amount','support-success','support-failure'].forEach(key=>$(key).disabled=value);document.querySelectorAll('[data-amount]').forEach(button=>button.disabled=value);}
  function show(record){
    shownSupportKey=record?.key||null;
    lock(Boolean(record));$('new-support').hidden=!record?.result;$('recover-support').hidden=!record||Boolean(record.result);$('previous-receipt').hidden=true;
    if(!record){$('support-status').hidden=true;return;}
    $('donor').value=record.payload.donor;$('amount').value=record.payload.amount_azn;$('support-status').hidden=false;
    if(!record.result)notice('support-status','Recovering your previous attempt with its original nickname and amount. No new attempt is being created.');
    else if(record.result.status==='demo_confirmed'){
      notice('support-status','Your previous support was recorded successfully and was not counted twice. Explicitly start a new attempt to support again.');$('previous-receipt').href='/thanks/'+record.result.id;$('previous-receipt').hidden=false;
    }else notice('support-status','Your previous attempt failed. No amount was added and no card was created. You can explicitly start a new attempt.','warning');
  }
  function failed(error){lock(true);$('support-status').hidden=false;notice('support-status',error.message,'error');$('recover-support').hidden=false;}
  async function send(key,payload){shownSupportKey=key;return supportResult(await api('/api/campaigns/'+id+'/support',post({...payload,request_key:key})));}
  async function recover(retry){
    if(busy)return;busy=true;lock(true);
    try{let record=null,result=null;
      await journal.run(scope,async()=>{record=journal.load(scope);if(shownSupportKey&&record?.key!==shownSupportKey)throw new Error('The previous attempt changed in another tab. Refresh this page and check the current attempt. No new support was sent.');if(!record){show(null);return;}show(record);if(record.result){result=record.result;return;}
        result=await recoverSupport(id,record.key);if(result)journal.complete(scope,record.key,result);
      });
      if(!record)return;
      if(!result&&retry)result=await executeOperation(journal,scope,record.payload,key=>recoverSupport(id,key),send,record.key);
      if(result&&retry&&result.status==='demo_confirmed'){window.location.href='/thanks/'+result.id;return;}
      show(journal.load(scope));
    }catch(error){failed(error);}finally{busy=false;}
  }
  async function support(outcome){
    if(busy)return;$('donor').value=$('donor').value.trim().replace(/\s+/g,' ');if(!$('support-form').reportValidity())return;
    busy=true;lock(true);$('support-status').hidden=false;notice('support-status','Recording demo attempt…');
    try{const payload={donor:$('donor').value,amount_azn:Number($('amount').value),outcome};
      const result=await executeOperation(journal,scope,payload,key=>recoverSupport(id,key),send);
      if(result.status==='demo_confirmed'){window.location.href='/thanks/'+result.id;return;}show(journal.load(scope));
    }catch(error){failed(error);}finally{busy=false;}
  }
  $('support-form').addEventListener('submit',e=>{e.preventDefault();support('success');});$('support-failure').addEventListener('click',()=>support('failure'));
  $('recover-support').addEventListener('click',()=>recover(true));
  $('new-support').addEventListener('click',async()=>{try{await journal.run(scope,()=>journal.fresh(scope,shownSupportKey));show(null);}catch(error){failed(error);}});
  await recover(false);
}
async function thanks(id){
  const r=await api('/api/receipts/'+id);
  let journalError=null;try{await journal.run('support:'+r.campaign_id,()=>journal.receipt('support:'+r.campaign_id,r));}catch(error){journalError=error;}
  $('app').innerHTML=`<section class="intro compact"><p class="eyebrow">AFTER SUPPORT</p><h1>Keep a memory<br>of your support.</h1><p class="lead">Your successful demo support was recorded. No real money was transferred.</p></section><div class="workspace"><section class="controls"><div class="receipt-mark">✓</div><h2>Thank you.</h2><p id="receipt-summary" class="lead"></p><div class="destination"><strong>Intended beneficiary</strong><p id="receipt-beneficiary"></p><small>This is not a real payment receipt.</small></div><p class="sub">The card uses the campaign photo. No additional photo upload is needed.</p><button id="download" class="primary wide" disabled>Preparing your card…</button><a id="back-campaign" class="secondary inline" href="/">Back to campaign</a><p class="privacy left">Refreshing this page does not create another support attempt.</p><div id="card-status" class="analysis" role="status">Preparing your card…</div></section><section class="preview"><div class="preview-heading"><span>A PERSONAL THANK YOU</span><span>DEMO</span></div><canvas id="card" width="1200" height="1500" aria-label="Thank-you card created after demo support"></canvas></section></div>`;
  set('receipt-summary',r.donor+' · '+money(r.amount_qepik)+' demo support');set('receipt-beneficiary',r.beneficiary);$('back-campaign').href='/c/'+r.campaign_id;
  const image=new Image();await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(new Error('The campaign photo could not be loaded.'));image.src='/api/campaigns/'+r.campaign_id+'/photo';});drawCard($('card'),image,r);set('download','Download thank-you card');$('download').disabled=false;notice('card-status',journalError?'Your card is ready. '+journalError.message:'Your card is ready. You can save and share it.',journalError?'warning':'');
  $('download').addEventListener('click',()=>{$('card').toBlob(blob=>{if(!blob)return;const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='thank-you.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);},'image/png');});
}
function drawCard(canvas,image,r){
  const ctx=canvas.getContext('2d');ctx.fillStyle='#f4f0e4';ctx.fillRect(0,0,1200,1500);ctx.fillStyle='#e1e7da';ctx.fillRect(55,55,1090,850);const scale=Math.min(1090/image.naturalWidth,850/image.naturalHeight),w=image.naturalWidth*scale,h=image.naturalHeight*scale;ctx.drawImage(image,55+(1090-w)/2,55+(850-h)/2,w,h);
  function line(text,y,size,color,font='Segoe UI'){ctx.fillStyle=color;let n=size;do{ctx.font=n+'px '+font;n--;}while(ctx.measureText(text).width>1050&&n>14);ctx.fillText(text,75,y);}
  line('A LITTLE KINDNESS LEAVES A MARK',978,18,'#a47b54');line('A thank you for '+r.animal+'.',1078,64,'#203d37','Georgia');line(r.donor+', thank you for your support.',1150,30,'#203d37');line('Demo support: '+money(r.amount_qepik),1220,24,'#6f7d65');line(r.beneficiary+' · simulation only',1270,20,'#6f7d65');line('DEMO SUPPORT · NOT A REAL PAYMENT RECEIPT',1390,18,'#8a907c');line('PawThanks',1450,22,'#203d37');
}
async function route(){const parts=window.location.pathname.split('/').filter(Boolean);try{if(!parts.length)home();else if(parts[0]==='create'&&parts.length===1)await create();else if(parts[0]==='c'&&parts.length===2&&keyOK(parts[1]))await campaign(parts[1]);else if(parts[0]==='thanks'&&parts.length===2&&keyOK(parts[1]))await thanks(parts[1]);else throw new Error('This link was not found.');}catch(error){errorPage(error);}}
route();
if(document.modelContext?.registerTool){
 const lifecycle=new AbortController();
 try{Promise.resolve(document.modelContext.registerTool({
  name:'get_campaign',title:'View campaign',description:'Read a public demo campaign and its simulated support progress. Does not create support or move money.',
  inputSchema:{type:'object',properties:{campaign_id:{type:'string',pattern:'^[a-f0-9]{32}$'}},required:['campaign_id'],additionalProperties:false},
  annotations:{readOnlyHint:true,untrustedContentHint:true},
  async execute(input){if(!input||Object.keys(input).length!==1||!keyOK(input.campaign_id))throw Error('Invalid campaign identifier');const c=await api('/api/campaigns/'+input.campaign_id);return {...c,simulated:true,real_payment:false};}
 },{signal:lifecycle.signal})).catch(()=>{});}catch{}
 window.addEventListener('pagehide',()=>lifecycle.abort(),{once:true});
}
