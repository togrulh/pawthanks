// Separable antialiased bilinear sampling with 22-bit weights and uint8 passes.
// This explicit path matches the PIL RGB Resize(256)/CenterCrop(224) training
// transform, rather than relying on browser-dependent Canvas resize filters.
const UNIT=4194304;
function coefficients(input,output,start,count){
 const scale=input/output,filter=Math.max(1,scale),support=filter;
 return Array.from({length:count},(_,i)=>{
  const center=(start+i+.5)*scale;
  const first=Math.max(0,Math.floor(center-support+.5)),last=Math.min(input,Math.floor(center+support+.5));
  const raw=Array.from({length:last-first},(_,j)=>Math.max(0,1-Math.abs((first+j-center+.5)/filter)));
  const sum=raw.reduce((a,b)=>a+b,0);
  return {first,weights:raw.map(w=>Math.floor(w/sum*UNIT+.5))};
 });
}
const roundEvenHalf=n=>Math.floor(n/2)+(n%4===3?1:0);
const byte=sum=>Math.max(0,Math.min(255,Math.floor((sum+UNIT/2)/UNIT)));
export function preprocess(width,height,rgba){
 if(rgba.length!==width*height*4)throw Error('Invalid pixel buffer');
 const scale=256/Math.min(width,height),rw=Math.floor(width*scale),rh=Math.floor(height*scale);
 if(Math.min(width,height)<32||rw*rh>4000000)throw Error('Invalid image shape');
 const xs=coefficients(width,rw,roundEvenHalf(rw-224),224),ys=coefficients(height,rh,roundEvenHalf(rh-224),224);
 const firstY=ys[0].first,last=ys.at(-1),lastY=last.first+last.weights.length;
 const horizontal=new Uint8Array((lastY-firstY)*224*3);
 for(let sy=firstY;sy<lastY;sy++)for(let x=0;x<224;x++){
  const c=xs[x];
  for(let channel=0;channel<3;channel++){
   let sum=0;for(let k=0;k<c.weights.length;k++)sum+=rgba[(sy*width+c.first+k)*4+channel]*c.weights[k];
   horizontal[((sy-firstY)*224+x)*3+channel]=byte(sum);
  }
 }
 const mean=[.485,.456,.406].map(Math.fround),std=[.229,.224,.225].map(Math.fround),tensor=new Float32Array(3*224*224);
 for(let y=0;y<224;y++)for(let x=0;x<224;x++)for(let channel=0;channel<3;channel++){
  const c=ys[y];let sum=0;for(let k=0;k<c.weights.length;k++)sum+=horizontal[((c.first+k-firstY)*224+x)*3+channel]*c.weights[k];
  const pixel=byte(sum);tensor[channel*224*224+y*224+x]=Math.fround(Math.fround(Math.fround(pixel/255)-mean[channel])/std[channel]);
 }
 return tensor;
}
