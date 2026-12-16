import * as ort from '/vendor/ort-1.31.1/ort.wasm.min.mjs';
import {preprocess} from '/preprocess.mjs';
ort.env.wasm.numThreads=1;
ort.env.wasm.proxy=false;
ort.env.wasm.wasmPaths='/vendor/ort-1.31.1/';
let engine;
async function model(){
 if(!engine)engine=Promise.all([
  ort.InferenceSession.create('/models/mnv3_small_ee0052fb.onnx',{executionProviders:['wasm'],graphOptimizationLevel:'all'}),
  fetch('/models/blur_head.json').then(async r=>{if(!r.ok)throw Error('Model unavailable');return r.json();})
 ]).then(([session,head])=>{if(head.w?.length!==576||!Number.isFinite(head.b)||!Number.isFinite(head.threshold))throw Error('Model invalid');return {session,head};}).catch(error=>{engine=null;throw error;});
 return engine;
}
self.onmessage=async({data})=>{
 try{
  const {session,head}=await model(),pixels=new Uint8ClampedArray(data.pixels),input=preprocess(data.width,data.height,pixels);
  const result=await session.run({[session.inputNames[0]]:new ort.Tensor('float32',input,[1,3,224,224])});
  const embedding=result[session.outputNames[0]].data;
  if(embedding.length!==576||!embedding.every(Number.isFinite))throw Error('Inference failed');
  let score=head.b;for(let i=0;i<576;i++)score+=embedding[i]*head.w[i];
  const probability=1/(1+Math.exp(-Math.max(-40,Math.min(40,score))));
  self.postMessage({id:data.id,warning:probability>=head.threshold,qualification:'experimental',blocks_photo:false});
 }catch{self.postMessage({id:data.id,warning:null,qualification:'unavailable',blocks_photo:false});}
};
