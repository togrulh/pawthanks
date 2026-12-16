// Public deployment deliberately does not distribute competition-trained weights.
export function dimensions(width,height){
 if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||Math.min(width,height)<32||width*height>20000000)throw Error('Foto ölçüləri uyğun deyil. Ən azı 32 piksel, ən çox 20 milyon piksel seçin.');
 const scale=256/Math.min(width,height);
 if(Math.floor(width*scale)*Math.floor(height*scale)>4000000)throw Error('Foto həddindən artıq uzun və nazikdir. Daha uyğun foto seçin.');
}
export async function preparePhoto(blob){
 if(!blob.size||blob.size>10000000||!['image/jpeg','image/png','image/webp'].includes(blob.type))throw Error('10 MB-dan kiçik JPEG, PNG və ya WEBP seçin.');
 const image=await createImageBitmap(blob);
 try{
  dimensions(image.width,image.height);
  const scale=Math.min(1,1280/Math.max(image.width,image.height)),canvas=document.createElement('canvas');
  canvas.width=Math.max(32,Math.round(image.width*scale));canvas.height=Math.max(32,Math.round(image.height*scale));
  const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
  // Raster re-encoding removes source metadata and provides bounded public uploads.
  const normalized=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.85));
  if(!normalized||normalized.size>1000000)throw Error('Foto çox böyükdür. Daha kiçik foto seçin.');
  return {blob:normalized,qualification:'unavailable',warning:null,blocks_photo:false};
 }finally{image.close();}
}
