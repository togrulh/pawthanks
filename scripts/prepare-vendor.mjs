import {mkdir,cp} from 'node:fs/promises';
await mkdir('public/vendor/ort-1.31.1',{recursive:true});
for(const name of ['ort.wasm.min.mjs','ort-wasm-simd-threaded.mjs','ort-wasm-simd-threaded.wasm'])await cp('node_modules/onnxruntime-web/dist/'+name,'public/vendor/ort-1.31.1/'+name);
