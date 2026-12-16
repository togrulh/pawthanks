// Public deployment deliberately does not distribute competition-trained weights.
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
  canvas.width=Math.max(32,Math.round(image.width*scale));canvas.height=Math.max(32,Math.round(image.height*scale));
  const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
  // Raster re-encoding removes source metadata and provides bounded public uploads.
  const normalized=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.85));
  if(!normalized||normalized.size>1000000)throw Error('The photo is too large. Choose a smaller photo.');
  return {blob:normalized,qualification:'unavailable',warning:null,blocks_photo:false};
 }finally{image.close();}
}
