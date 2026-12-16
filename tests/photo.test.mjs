import test from 'node:test';
import assert from 'node:assert/strict';
function browserMocks(WorkerType){
 globalThis.Worker=WorkerType;
 globalThis.createImageBitmap=async()=>({width:256,height:256,close(){}});
 globalThis.document={createElement(){return {width:0,height:0,getContext(){return {fillRect(){},drawImage(){},getImageData(){return {data:new Uint8ClampedArray(256*256*4)};}};},toBlob(done){done(new Blob([new Uint8Array(100)],{type:'image/jpeg'}));}};}};
}
test('a failed CPU worker is unavailable and does not block the valid photo',async()=>{
 browserMocks(class{constructor(){throw Error('Worker unavailable');}});
 const {preparePhoto}=await import('../public/photo.mjs?worker-failure');
 const result=await preparePhoto(new Blob(['synthetic decoder fixture'],{type:'image/jpeg'}));
 assert.equal(result.qualification,'unavailable');assert.equal(result.warning,null);assert.equal(result.blocks_photo,false);assert.equal(result.blob.type,'image/jpeg');
});
test('an experimental warning survives the worker boundary and remains nonblocking',async()=>{
 browserMocks(class{postMessage(data){queueMicrotask(()=>this.onmessage({data:{id:data.id,qualification:'experimental',warning:true,blocks_photo:false}}));}terminate(){}});
 const {preparePhoto}=await import('../public/photo.mjs?worker-warning');
 const result=await preparePhoto(new Blob(['synthetic decoder fixture'],{type:'image/jpeg'}));
 assert.equal(result.qualification,'experimental');assert.equal(result.warning,true);assert.equal(result.blocks_photo,false);assert.ok(result.blob.size>0);
});
