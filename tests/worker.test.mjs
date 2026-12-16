import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import worker,{photo,text,amount} from '../src/worker.mjs';
import {dimensions} from '../public/photo.mjs';
test('JPEG metadata removed and corrupt/truncated input rejected',()=>{
 const jpeg=readFileSync(new URL('../public/sample.jpg',import.meta.url));
 const metadata=Buffer.from([255,225,0,8,69,120,105,102,0,0]);
 const input=Buffer.concat([jpeg.subarray(0,2),metadata,jpeg.subarray(2)]);
 const output=photo(input.toString('base64'));
 assert.deepEqual(Buffer.from(output),Buffer.from(photo(jpeg.toString('base64'))));
 assert.equal(Buffer.from(output).includes(Buffer.from('Exif')),false);
 assert.throws(()=>photo(jpeg.subarray(0,-2).toString('base64')));
 assert.throws(()=>photo('eA=='));
});
test('exact integer money, Unicode and bounded image shapes',()=>{
 assert.equal(amount(20),20);assert.throws(()=>amount(1.5));assert.throws(()=>amount('20'));
 assert.equal(text('  İşıq   üçün  ',1,30),'İşıq üçün');assert.throws(()=>text('\ud800',1,5));
 dimensions(1280,800);assert.throws(()=>dimensions(1,100));assert.throws(()=>dimensions(50000,32));assert.throws(()=>dimensions(10000,10000));
});
test('public health has no payment service and cross-origin posts rejected',async()=>{
 const r=await worker.fetch(new Request('https://demo.test/health'),{});assert.equal(r.status,200);assert.equal((await r.json()).payments,false);
 const forbidden=await worker.fetch(new Request('https://demo.test/api/campaigns',{method:'POST',headers:{Origin:'https://elsewhere.test'}}),{});assert.equal(forbidden.status,403);
});
test('database response loss does not delete potentially committed photo',async()=>{
 let puts=0,deletes=0;
 const env={DB:{prepare(){return {bind(){return this;},async first(){return null;}};},async batch(){throw Error('ambiguous response loss');}},BUCKET:{async put(){puts++;},async delete(){deletes++;}}};
 const body={request_key:'loss-test-campaign-123',title:'Synthetic',beneficiary:'Example',animal:'Cat',need:'Food',story:'Fictional testing only',goal_azn:500,photo_base64:readFileSync(new URL('../public/sample.jpg',import.meta.url)).toString('base64')};
 const r=await worker.fetch(new Request('https://demo.test/api/campaigns',{method:'POST',body:JSON.stringify(body)}),env);
 assert.equal(r.status,503);assert.equal(puts,1);assert.equal(deletes,0);
});
