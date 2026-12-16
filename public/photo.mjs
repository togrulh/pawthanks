// Inference stays on the visitor CPU; only a normalized campaign JPEG is uploaded
// if the visitor explicitly creates a campaign. A failed check never blocks it.
let worker=null,active=null,nextId=0;
function stop(){if(worker)worker.terminate();worker=null;if(active){clearTimeout(active.timer);active.resolve({warning:null,qualification:'unavailable',blocks_photo:false});active=null;}}
async function analyze(width,height,pixels){
 if(active)stop();
 try{
  if(!worker){worker=new Worker('/blur-worker.mjs',{type:'module'});worker.onmessage=({data})=>{if(active?.id!==data.id)return;clearTimeout(active.timer);const done=active.resolve;active=null;done(data);};worker.onerror=()=>stop();}
  return await new Promise(resolve=>{const id=++nextId,timer=setTimeout(stop,60000);active={id,resolve,timer};worker.postMessage({id,width,height,pixels:pixels.buffer},[pixels.buffer]);});
 }catch{stop();return {warning:null,qualification:'unavailable',blocks_photo:false};}
}
export function dimensions(width,height){
 if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||Math.min(width,height)<32||width*height>20000000)throw Error('Photo dimensions are invalid. Each side must be at least 32 pixels, with no more than 20 million pixels in total.');
 const scale=256/Math.min(width,height);
 if(Math.floor(width*scale)*Math.floor(height*scale)>4000000)throw Error('The photo is too long and narrow. Choose a less extreme aspect ratio.');
}
export async function preparePhoto(blob){
 if(!blob.size||blob.size>10000000||!['image/jpeg','image/png','image/webp'].includes(blob.type))throw Error('Choose a JPEG, PNG or WEBP photo under 10 MB.');
 const image=await createImageBitmap(blob);
 try{
  dimensions(image.width,image.height);
  const scale=Math.min(1,1280/Math.max(image.width,image.height)),canvas=document.createElement('canvas');
  canvas.width=image.width;canvas.height=image.height;
  let ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0);
  const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
  canvas.width=Math.round(image.width*scale);canvas.height=Math.round(image.height*scale);
  if(Math.min(canvas.width,canvas.height)<32)throw Error('The photo is too long and narrow to share without distortion. Choose another photo.');
  ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
  // Raster re-encoding removes source metadata and provides bounded public uploads.
  const normalized=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.85));
  if(!normalized||normalized.size>1000000)throw Error('The photo is too large. Choose a smaller photo.');
  return {blob:normalized,...await analyze(image.width,image.height,pixels)};
 }finally{image.close();}
}
