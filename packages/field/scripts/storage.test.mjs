import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {fixture} from './browser-fixture.mjs';
const base=process.env.FIELD_PRODUCTION_URL??'http://localhost:5184';
const opened=page=>page.getByRole('heading',{name:'RFIs',exact:true}).waitFor({timeout:15000});
test('the website opens in two tabs, survives quick reloads and keeps nothing on the device',{timeout:90000},async()=>{
 const browser=await chromium.launch();const f=await fixture(browser,base);try{
  // What a phone that used the old version still holds.
  await f.page.goto(base+'/manifest.webmanifest');
  await f.page.evaluate(async()=>{localStorage.setItem('buildpanda_cache_u1','old');await(await caches.open('field-shell-old')).put('/x',new Response('old'));await new Promise(resolve=>{const request=indexedDB.open('buildpanda-doc-cache-v1',1);request.onsuccess=()=>{request.result.close();resolve();};});await(await navigator.storage.getDirectory()).getDirectoryHandle('old-records',{create:true});});
  await f.page.goto(base+'/tools/rfis');await opened(f.page);
  const second=await f.context.newPage();second.on('pageerror',error=>f.errors.push(error.message));await second.goto(base+'/tools/rfis');await opened(second);
  for(let count=0;count<5;count++){void f.page.reload().catch(()=>{});await f.page.waitForTimeout(150);}
  // The last reload may still be loading; what counts is that the page then opens.
  await opened(f.page);await second.reload();await opened(second);
  await f.page.waitForTimeout(1000);
  const left=await f.page.evaluate(async()=>{const files=[];for await(const name of(await navigator.storage.getDirectory()).keys())files.push(name);return{files,databases:(await indexedDB.databases()).map(item=>item.name),caches:await caches.keys(),workers:(await navigator.serviceWorker.getRegistrations()).length,answers:Object.keys(localStorage).filter(key=>key.startsWith('buildpanda_cache'))};});
  // The old record file may hold unsent work, so it is the one thing left alone.
  assert.deepEqual(left,{files:['old-records'],databases:[],caches:[],workers:0,answers:[]});
  assert.equal(await f.page.getByText(/could not start|offline store/i).count(),0);assert.deepEqual(f.errors,[]);
 }finally{await f.context.close();await browser.close();}
});
