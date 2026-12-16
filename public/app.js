'use strict';
import {Journal,executeOperation} from '/operations.mjs';
import {preparePhoto} from '/photo.mjs';
const journal=new Journal(()=>window.localStorage);
const $=id=>document.getElementById(id);
const money=q=>(q/100).toLocaleString('az-AZ',{maximumFractionDigits:0})+' AZN';
const keyOK=k=>/^[a-f0-9]{32}$/.test(k||'');
async function api(url,options={}){const response=await fetch(url,options);const body=await response.json();if(!response.ok){const error=new Error(body.detail||'Sorğu tamamlanmadı. Yenidən cəhd edin.');error.status=response.status;throw error;}return body;}
async function lookup(url){try{return await api(url);}catch(error){if(error.status===404)return null;throw error;}}
const supportResult=r=>({id:r.id||r.receipt_id,status:r.status});
async function recoverSupport(id,key){const r=await lookup('/api/campaigns/'+id+'/attempts/'+key);return r?supportResult(r):null;}
async function recoverCreate(key){const r=await lookup('/api/campaign-operations/'+key);return r?{id:r.campaign.id,status:'created'}:null;}
async function photoDigest(blob){const hash=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());return Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('');}
function post(data){return {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)};}
function notice(id,text,kind=''){const el=$(id);el.textContent=text;el.className='analysis '+kind;}
function set(id,text){$(id).textContent=text;}
function errorPage(error){$('app').innerHTML='<section class="intro"><h1>Səhifə açılmadı.</h1><p id="error-detail"></p><a class="primary" href="/">Əsas səhifəyə qayıt</a></section>';set('error-detail',error.message);}
function home(){
  $('app').innerHTML=`<section class="intro home"><p class="eyebrow">SIĞINACAQDAN DONORA, AYDIN BİR YOL</p><h1>Yardım bir<br>kampaniyadan başlayır.</h1><p class="lead">Foto və ehtiyacı bir səhifədə birləşdirin.<br>Paylaşım linkini alın, nümunə dəstək axınını sınayın.</p><a class="primary" href="/create">Sığınacaq üçün kampaniya yarat</a><a id="recent" class="secondary inline" hidden>Son kampaniyanı aç</a></section>
  <section class="role-grid"><article class="info-card"><span class="eyebrow">01 / SIĞINACAQ</span><h2>Ehtiyacı izah edin</h2><p>Heyvanın fotosunu, yardımın məqsədini və hədəfi əlavə edin. Hazır kampaniya linki alın.</p></article><article class="info-card"><span class="eyebrow">02 / DONOR</span><h2>Hazır kampaniyaya daxil olun</h2><p>Donor foto yükləmir. Ehtiyacı görür, məbləği seçir və demo dəstəyi sınayır.</p></article><article class="info-card"><span class="eyebrow">03 / TƏŞƏKKÜR</span><h2>Dəstəkdən sonra bir xatirə</h2><p>Uğurlu sınaq qeydindən sonra kampaniyanın fotosu ilə fərdi təşəkkür kartı yaranır.</p></article></section>`;
  $('recent').insertAdjacentHTML('beforebegin','<a id="example" class="secondary inline" hidden>Hazır nümunə kampaniyanı aç</a>');
  lookup('/api/campaign-operations/public-example-campaign-v1').then(r=>{if(r){$('example').href='/c/'+r.campaign.id;$('example').hidden=false;}}).catch(()=>{});
  try{const last=localStorage.getItem('pawthanks-last-campaign');if(keyOK(last)){$('recent').href='/c/'+last;$('recent').hidden=false;}}catch{}
}
async function create(){
  $('app').innerHTML=`<section class="intro"><p class="eyebrow">SIĞINACAQ ÜÇÜN</p><h1>Ehtiyacını paylaş.<br>Dəstəyə yol aç.</h1><p class="lead">Bir foto, aydın məqsəd və paylaşılabilən kampaniya səhifəsi.</p></section>
  <div class="workspace"><section class="controls"><div class="step"><span>1</span><h2>Kampaniyanın fotosu</h2></div><p class="sub">Bu fotonu donorlar görəcək. Xəbərdarlıq seçiminizi bloklamır.</p><div class="upload"><label class="primary" for="photo">Şəkil seç</label><input id="photo" type="file" accept="image/jpeg,image/png,image/webp"><button id="sample" class="secondary">Nümunə foto ilə sına</button></div><p class="hint">JPEG, PNG və ya WEBP · ən çox 10 MB · paylaşım üçün kiçildilir</p><div id="analysis" class="analysis" role="status" aria-live="polite">Bir foto seçin.</div>
  <form id="campaign-form"><div class="step second"><span>2</span><h2>Ehtiyacı izah edin</h2></div><label for="title">Kampaniyanın başlığı<input id="title" value="Pambıq üçün qida dəstəyi" minlength="3" maxlength="80" required></label><div class="fields"><label for="beneficiary">Sığınacaq / yardım alan<input id="beneficiary" value="Nümunə sığınacaq" minlength="2" maxlength="60" required></label><label for="animal">Heyvanın adı<input id="animal" value="Pambıq" maxlength="24" required></label></div>
  <div class="fields"><label for="need">Dəstək məqsədi<select id="need"><option>Qida</option><option>Qulluq</option><option>Baytarlıq xərci</option><option>Sığınacaq şəraiti</option></select></label><label for="goal">Hədəf məbləğ (AZN)<input id="goal" type="number" value="500" min="1" max="100000" step="1" required></label></div><label for="story">Ehtiyacın qısa təsviri<textarea id="story" rows="4" minlength="10" maxlength="600" required>Nümunə kampaniya: Pambığın qida ehtiyatı üçün dəstək axınını sınayırıq. Bu, real yardım müraciəti deyil.</textarea></label><p class="privacy left">Kampaniyanı yaradanda foto və yazdığınız məlumat açıq demoda saxlanacaq və linki açan hər kəsə görünəcək. Yalnız paylaşmağa icazəniz olan foto və mətnlərdən istifadə edin. Şəxsi və məxfi məlumat əlavə etməyin.</p><button id="publish" class="primary wide" type="submit" disabled>Kampaniyanı yarat və linki al</button><div id="create-status" class="analysis" role="status" hidden></div></form></section>
  <aside class="preview"><div class="preview-heading"><span>KAMPANİYANIN FOTOSU</span><span>İNSANIN SEÇİMİ</span></div><div class="card"><div id="empty" class="empty"><span>♡</span><p>Bir foto ilə başlayın.</p></div><img id="chosen" alt="Kampaniya üçün seçilmiş foto" hidden><div class="card-copy"><p>LINKDƏ NƏ OLACAQ?</p><h2>Ehtiyac bir yerdə.</h2><p>Foto, izah, hədəf və nümunə dəstək forması. Donor foto yükləməyəcək.</p><span class="card-demo">KAMPANİYA LINKİNİ BAŞQALARI İLƏ PAYLAŞA BİLƏRSİNİZ</span></div></div></aside></div>`;
  $('campaign-form').insertAdjacentHTML('afterend','<div id="create-recovery"><button id="recover-create" type="button" class="secondary inline" hidden>Əvvəlki cəhdi yoxla</button><a id="previous-campaign" class="secondary inline" hidden>Əvvəlki kampaniyanı aç</a><button id="new-create" type="button" class="secondary inline" hidden>Yeni kampaniya yarat</button></div>');
  let selected=null,url=null,sequence=0,busy=false,blocked=false,selectedDigest=null,shownCreateKey=null;
  const scope='create';
  function fields(){const clean=id=>$(id).value.trim().replace(/\s+/g,' ');return {title:clean('title'),beneficiary:clean('beneficiary'),animal:clean('animal'),need:clean('need'),story:clean('story'),goal_azn:Number($('goal').value)};}
  function lock(value){['title','beneficiary','animal','need','story','goal'].forEach(id=>$(id).disabled=value);}
  function restore(payload){for(const id of ['title','beneficiary','animal','need','story'])$(id).value=payload[id];$('goal').value=payload.goal_azn;}
  function error(error){blocked=true;$('publish').disabled=true;$('create-status').hidden=false;notice('create-status',error.message,'error');$('recover-create').hidden=false;}
  function terminal(result,key){shownCreateKey=key;$('previous-campaign').href='/c/'+result.id;$('previous-campaign').hidden=false;$('new-create').hidden=false;$('publish').disabled=true;lock(true);notice('create-status','Əvvəlki kampaniya yaradılıb. Onu aça və ya ayrıca yeni kampaniyaya başlaya bilərsiniz.');}
  async function recover(){
    $('create-status').hidden=false;
    try{await journal.run(scope,async()=>{blocked=false;const r=journal.load(scope);if(!r){
        if(shownCreateKey){const result=await recoverCreate(shownCreateKey);if(result){terminal(result,shownCreateKey);return;}throw new Error('Əvvəlki cəhdin bərpa qeydi tapılmadı. Yeni cəhd göndərilmədi.');}
        lock(false);$('publish').disabled=!selected;notice('create-status','Yeni kampaniya üçün hazırdır.');return;}
      shownCreateKey=r.key;restore(r.payload);lock(true);$('recover-create').hidden=false;
      const result=await recoverCreate(r.key);
      if(result){journal.complete(scope,r.key,result);terminal(result,r.key);}
      else{notice('create-status','Əvvəlki cəhd gözləyir. Eyni fotonu seçib həmin cəhdi davam etdirin.');$('publish').textContent='Əvvəlki kampaniya cəhdini davam etdir';$('publish').disabled=!selected||selectedDigest!==r.payload.photo_sha256;}});
    }catch(e){error(e);}
  }
  async function choose(blob){
    if(busy)return;const own=++sequence;selected=null;selectedDigest=null;$('publish').disabled=true;if(url){URL.revokeObjectURL(url);url=null;}$('chosen').hidden=true;$('empty').hidden=false;
    if(blob.size>10000000){notice('analysis','Foto 10 MB həddini keçir.','error');return;}notice('analysis','Foto yoxlanılır…');
    try{const result=await preparePhoto(blob);blob=result.blob;if(own!==sequence)return;
      const test=new Image(),newURL=URL.createObjectURL(blob);await new Promise((resolve,reject)=>{test.onload=resolve;test.onerror=()=>reject(new Error('Foto göstərilə bilmədi.'));test.src=newURL;});if(own!==sequence){URL.revokeObjectURL(newURL);return;}
      const digest=await photoDigest(blob);if(own!==sequence){URL.revokeObjectURL(newURL);return;}
      const pending=journal.load(scope);
      if(pending&&pending.payload.photo_sha256!==digest){URL.revokeObjectURL(newURL);throw new Error('Əvvəlki cəhd üçün eyni fotonu seçin. Yeni cəhd yaradılmadı.');}
      if(pending){shownCreateKey=pending.key;restore(pending.payload);lock(true);}
      selected=blob;selectedDigest=digest;url=newURL;$('chosen').src=url;$('chosen').hidden=false;$('empty').hidden=true;
      notice('analysis',result.qualification==='unavailable'?'Foto hazırdır. Bu açıq demoda avtomatik bulanıqlıq yoxlaması əlçatan deyil. Foto seçimi sizindir.':result.warning?'Sınaq yoxlaması: foto bulanıq görünə bilər. Yenə istifadə edə bilərsiniz.':'Sınaq yoxlamasında xəbərdarlıq yaranmadı; bu, fotonun keyfiyyət zəmanəti deyil.',result.warning?'warning':'');$('publish').disabled=blocked||Boolean(pending&&pending.result);
    }catch(error){if(own===sequence)notice('analysis',error.message,'error');}
  }
  $('photo').addEventListener('change',e=>{if(e.target.files[0])choose(e.target.files[0]);});$('sample').addEventListener('click',async()=>{try{const r=await fetch('/sample.jpg');await choose(await r.blob());}catch{notice('analysis','Nümunə foto açılmadı.','error');}});
  $('campaign-form').addEventListener('submit',async event=>{
    event.preventDefault();if(busy||blocked||!selected||!$('campaign-form').reportValidity())return;
    const values=fields();restore(values);if(!$('campaign-form').reportValidity())return;
    const blob=selected,captured={...values,photo_sha256:selectedDigest},expectedKey=shownCreateKey;busy=true;lock(true);$('publish').disabled=true;$('photo').disabled=true;$('sample').disabled=true;$('create-status').hidden=false;notice('create-status','Kampaniya hazırlanır…');
    try{const result=await executeOperation(journal,scope,captured,recoverCreate,async(key,payload)=>{
        shownCreateKey=key;
        const photo=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=reject;reader.readAsDataURL(blob);});
        const {photo_sha256,...values}=payload;const data=await api('/api/campaigns',post({...values,request_key:key,photo_base64:photo}));return {id:data.id,status:'created'};
      },expectedKey);
      try{localStorage.setItem('pawthanks-last-campaign',result.id);}catch{}window.location.href='/c/'+result.id;
    }catch(e){try{if(!shownCreateKey)shownCreateKey=journal.load(scope)?.key||null;}catch{}notice('create-status',e.message+' Əvvəlki cəhdi yoxlayıb davam edin.','error');$('recover-create').hidden=false;}
    finally{busy=false;$('photo').disabled=false;$('sample').disabled=false;try{const r=journal.load(scope);$('publish').disabled=blocked||Boolean(r&&r.result);if(!r)lock(false);}catch(e){error(e);}}
  });
  $('recover-create').addEventListener('click',recover);
  $('new-create').addEventListener('click',async()=>{try{await journal.run(scope,()=>{if(journal.load(scope))journal.fresh(scope,shownCreateKey);});window.location.reload();}catch(e){error(e);}});
  try{if(journal.load(scope))await recover();}catch(e){error(e);}
}
async function campaign(id){
  const c=await api('/api/campaigns/'+id);
  $('app').innerHTML=`<section class="intro compact"><p class="eyebrow">KAMPANİYA / DONOR SƏHİFƏSİ</p><h1 id="campaign-title"></h1><p class="lead" id="campaign-beneficiary"></p></section><div class="workspace"><section><img class="campaign-photo" id="campaign-photo" alt="Kampaniyada göstərilən heyvan"><div class="story-box"><span class="tag" id="need-label"></span><h2>Nə üçün dəstək lazımdır?</h2><p id="campaign-story" class="story"></p><small>Bu məlumatı kampaniyanı yaradan şəxs daxil edib; müstəqil təsdiqlənməyib.</small></div><div class="share-box"><strong>Kampaniyanı paylaş</strong><label for="share-link">Hamının aça biləcəyi kampaniya linki<input id="share-link" readonly></label><button id="copy-link" class="secondary">Linki kopyala</button><span id="copy-status" role="status"></span></div></section>
  <aside class="controls"><p class="eyebrow">DƏSTƏK MƏQSƏDİ</p><h2 id="goal-line" class="amount-line"></h2><progress id="progress" max="100" value="0"></progress><p id="support-count" class="sub"></p><div class="destination"><strong>Vəsait kimə çatmalıdır?</strong><p id="destination-name"></p><small>Planlanan ünvan budur. Bu demoda pul köçürülmür.</small></div><form id="support-form"><label for="donor">Kartda görünəcək ləqəb<input id="donor" value="Dostumuz" maxlength="28" required></label><label for="amount">Nümunə dəstək məbləği (AZN)<input id="amount" type="number" value="20" min="1" max="100000" step="1" required></label><div class="quick-amounts"><button type="button" data-amount="10">10 AZN</button><button type="button" data-amount="20">20 AZN</button><button type="button" data-amount="50">50 AZN</button></div><button id="support-success" class="primary wide" type="submit">Demo dəstəyini tamamla</button><button id="support-failure" class="text-button" type="button">Uğursuz dəstək sınağı</button><p class="privacy left">Kart məlumatı tələb olunmur. Real pul tutulmur. Təşəkkür kartı yalnız uğurlu sınaq qeydindən sonra yaranır.</p><div id="support-status" class="analysis" hidden role="status"></div></form></aside></div>`;
  set('campaign-title',c.title);set('campaign-beneficiary',c.beneficiary+' · nümunə kampaniya');set('campaign-story',c.story);set('need-label',c.need);set('destination-name',c.beneficiary);$('campaign-photo').src='/api/campaigns/'+id+'/photo';set('goal-line',money(c.supported_qepik)+' / '+money(c.goal_qepik));$('progress').value=Math.min(100,100*c.supported_qepik/c.goal_qepik);set('support-count',c.support_count+' uğurlu demo dəstək · real ianə deyil');$('share-link').value=window.location.origin+'/c/'+id;
  $('copy-link').addEventListener('click',async()=>{try{await navigator.clipboard.writeText($('share-link').value);set('copy-status','Link kopyalandı.');}catch{$('share-link').select();set('copy-status','Linki seçib kopyalaya bilərsiniz.');}});document.querySelectorAll('[data-amount]').forEach(button=>button.addEventListener('click',()=>{$('amount').value=button.dataset.amount;}));
  $('support-form').insertAdjacentHTML('beforeend','<button id="recover-support" class="secondary inline" type="button" hidden>Əvvəlki cəhdi davam etdir</button><a id="previous-receipt" class="secondary inline" hidden>Əvvəlki təşəkkür kartını aç</a><button id="new-support" class="secondary inline" type="button" hidden>Yeni dəstək cəhdi</button>');
  const scope='support:'+id;let busy=false,shownSupportKey=null;
  function lock(value){['donor','amount','support-success','support-failure'].forEach(key=>$(key).disabled=value);document.querySelectorAll('[data-amount]').forEach(button=>button.disabled=value);}
  function show(record){
    shownSupportKey=record?.key||null;
    lock(Boolean(record));$('new-support').hidden=!record?.result;$('recover-support').hidden=!record||Boolean(record.result);$('previous-receipt').hidden=true;
    if(!record){$('support-status').hidden=true;return;}
    $('donor').value=record.payload.donor;$('amount').value=record.payload.amount_azn;$('support-status').hidden=false;
    if(!record.result)notice('support-status','Əvvəlki cəhd bərpa olunur. Adı və məbləği dəyişib yeni cəhd yaratmırıq.');
    else if(record.result.status==='demo_confirmed'){
      notice('support-status','Əvvəlki dəstək uğurla qeydə alınıb. Təkrar sayılmadı. Yeni dəstək üçün ayrıca başlayın.');$('previous-receipt').href='/thanks/'+record.result.id;$('previous-receipt').hidden=false;
    }else notice('support-status','Əvvəlki sınaq uğursuz tamamlanıb. Məbləğ əlavə edilməyib və kart yaranmayıb. Yeni cəhdə ayrıca başlaya bilərsiniz.','warning');
  }
  function failed(error){lock(true);$('support-status').hidden=false;notice('support-status',error.message,'error');$('recover-support').hidden=false;}
  async function send(key,payload){shownSupportKey=key;return supportResult(await api('/api/campaigns/'+id+'/support',post({...payload,request_key:key})));}
  async function recover(retry){
    if(busy)return;busy=true;lock(true);
    try{let record=null,result=null;
      await journal.run(scope,async()=>{record=journal.load(scope);if(shownSupportKey&&record?.key!==shownSupportKey)throw new Error('Əvvəlki cəhd başqa səhifədə dəyişib. Səhifəni yeniləyib mövcud cəhdi yoxlayın; yeni dəstək göndərilmədi.');if(!record){show(null);return;}show(record);if(record.result){result=record.result;return;}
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
    busy=true;lock(true);$('support-status').hidden=false;notice('support-status','Sınaq qeydə alınır…');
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
  $('app').innerHTML=`<section class="intro compact"><p class="eyebrow">DƏSTƏKDƏN SONRA</p><h1>Dəstəyinizin<br>bir xatirəsi qalsın.</h1><p class="lead">Uğurlu demo dəstəyi qeydə alındı. Real pul köçürülmədi.</p></section><div class="workspace"><section class="controls"><div class="receipt-mark">✓</div><h2>Təşəkkür edirik.</h2><p id="receipt-summary" class="lead"></p><div class="destination"><strong>Planlanan yardım ünvanı</strong><p id="receipt-beneficiary"></p><small>Bu, real ödəniş qəbzi deyil.</small></div><p class="sub">Kart kampaniyanın fotosundan hazırlandı. Əlavə foto yükləməyə ehtiyac yoxdur.</p><button id="download" class="primary wide" disabled>Kart hazırlanır…</button><a id="back-campaign" class="secondary inline" href="/">Kampaniyaya qayıt</a><p class="privacy left">Səhifəni yeniləmək yeni dəstək yaratmır.</p><div id="card-status" class="analysis" role="status">Kart hazırlanır…</div></section><section class="preview"><div class="preview-heading"><span>SİZƏ ÖZƏL TƏŞƏKKÜR</span><span>DEMO</span></div><canvas id="card" width="1200" height="1500" aria-label="Dəstəkdən sonra yaranmış təşəkkür kartı"></canvas></section></div>`;
  set('receipt-summary',r.donor+' · '+money(r.amount_qepik)+' nümunə dəstək');set('receipt-beneficiary',r.beneficiary);$('back-campaign').href='/c/'+r.campaign_id;
  const image=new Image();await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(new Error('Kampaniya fotosu açılmadı.'));image.src='/api/campaigns/'+r.campaign_id+'/photo';});drawCard($('card'),image,r);set('download','Təşəkkür kartını yüklə');$('download').disabled=false;notice('card-status',journalError?'Kart hazırdır. '+journalError.message:'Kart hazırdır. İstəsəniz saxlaya və paylaşa bilərsiniz.',journalError?'warning':'');
  $('download').addEventListener('click',()=>{$('card').toBlob(blob=>{if(!blob)return;const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='tesekkur.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);},'image/png');});
}
function drawCard(canvas,image,r){
  const ctx=canvas.getContext('2d');ctx.fillStyle='#f4f0e4';ctx.fillRect(0,0,1200,1500);ctx.fillStyle='#e1e7da';ctx.fillRect(55,55,1090,850);const scale=Math.min(1090/image.naturalWidth,850/image.naturalHeight),w=image.naturalWidth*scale,h=image.naturalHeight*scale;ctx.drawImage(image,55+(1090-w)/2,55+(850-h)/2,w,h);
  function line(text,y,size,color,font='Segoe UI'){ctx.fillStyle=color;let n=size;do{ctx.font=n+'px '+font;n--;}while(ctx.measureText(text).width>1050&&n>14);ctx.fillText(text,75,y);}
  line('YAXŞILIĞIN İZİ QALIR',978,18,'#a47b54');line(r.animal+' üçün bir təşəkkür.',1078,64,'#203d37','Georgia');line(r.donor+', dəstəyiniz üçün təşəkkürlər.',1150,30,'#203d37');line('Nümunə dəstək: '+money(r.amount_qepik),1220,24,'#6f7d65');line(r.beneficiary+' · yalnız simulyasiya',1270,20,'#6f7d65');line('DEMO DƏSTƏYİ · REAL ÖDƏNİŞ QƏBZİ DEYİL',1390,18,'#8a907c');line('PawThanks',1450,22,'#203d37');
}
async function route(){const parts=window.location.pathname.split('/').filter(Boolean);try{if(!parts.length)home();else if(parts[0]==='create'&&parts.length===1)await create();else if(parts[0]==='c'&&parts.length===2&&keyOK(parts[1]))await campaign(parts[1]);else if(parts[0]==='thanks'&&parts.length===2&&keyOK(parts[1]))await thanks(parts[1]);else throw new Error('Bu keçid tapılmadı.');}catch(error){errorPage(error);}}
route();
if(document.modelContext?.registerTool){
 const lifecycle=new AbortController();
 try{Promise.resolve(document.modelContext.registerTool({
  name:'get_campaign',title:'Kampaniyaya bax',description:'Read a public demo campaign and its simulated support progress. Does not create support or move money.',
  inputSchema:{type:'object',properties:{campaign_id:{type:'string',pattern:'^[a-f0-9]{32}$'}},required:['campaign_id'],additionalProperties:false},
  annotations:{readOnlyHint:true,untrustedContentHint:true},
  async execute(input){if(!input||Object.keys(input).length!==1||!keyOK(input.campaign_id))throw Error('Invalid campaign identifier');const c=await api('/api/campaigns/'+input.campaign_id);return {...c,simulated:true,real_payment:false};}
 },{signal:lifecycle.signal})).catch(()=>{});}catch{}
 window.addEventListener('pagehide',()=>lifecycle.abort(),{once:true});
}
