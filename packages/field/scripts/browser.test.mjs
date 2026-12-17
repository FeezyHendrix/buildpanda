import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {fixture,allGrants} from './browser-fixture.mjs';
const base=process.env.FIELD_TEST_URL??'http://localhost:5183';let browser;
before(async()=>{browser=await chromium.launch();});after(async()=>{await browser?.close();});
async function ready(page){await page.getByRole('heading',{name:'RFIs',exact:true}).waitFor();}
async function refresh(page){await page.evaluate(async()=>{await(await import('/scripts/browser-entry.ts')).refreshProjectAccess();});}

test('Overview links to permitted records and hides forbidden tools and creation actions', async () => {
 const f = await fixture(browser, base);
 try {
  f.setGrants({ ...allGrants, dailyLog: ['view'], tasks: [] });
  await f.page.goto(base + '/overview');
  await f.page.getByRole('heading', { name: 'Today on site' }).waitFor();
  const dailyLog = f.page.getByRole('link', { name: "Open Today's daily log" });
  await dailyLog.waitFor();
  assert.equal(await f.page.getByText('My tasks', { exact: true }).count(), 0);
  assert.equal(await f.page.getByText("Start today's log", { exact: true }).count(), 0);
  await f.page.setViewportSize({ width: 320, height: 730 });
  const project = f.page.getByRole('button', { name: /Project: Field fixture/ }).getByText('Field fixture');
  await f.page.evaluate(() => document.fonts.ready);
  assert.equal(await project.evaluate((label) => label.scrollWidth > label.clientWidth), false);
  await dailyLog.click();
  await f.page.waitForURL('**/tools/daily-log');

  await f.page.goto(base + '/tools/daily-log/new');
  await f.page.getByText('You do not have permission to open this view.').waitFor();
  await f.page.goto(base + '/overview');
  await dailyLog.waitFor();
  f.setGrants({ ...allGrants, dailyLog: [], tasks: [] });
  await refresh(f.page);
  await dailyLog.waitFor({ state: 'hidden' });
  await f.page.getByRole('link', { name: 'All tools' }).click();
  await f.page.waitForURL('**/tools');
  assert.deepEqual(f.errors, []);
 } finally { await f.context.close(); }
});

test('a saved identity cannot open the project picker after the server ends the session', async () => {
 const f = await fixture(browser, base);
 try {
  f.endSession();
  await f.page.goto(base + '/select-project');
  await f.page.waitForURL('**/sign-in');
  assert.equal(f.requests.filter(({ path }) => path === '/projects').length, 0);
  await f.page.waitForFunction(() => !localStorage.getItem('buildpanda_session_user'));

  await f.page.getByLabel('Email address').fill('crew@example.com');
  await f.page.getByLabel('Password', { exact: true }).fill('fixture-password');
  await f.page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await f.page.waitForURL('**/overview');
  await f.page.goto(base + '/select-project');
  await f.page.getByText('Field fixture', { exact: true }).waitFor();
  assert.deepEqual(f.errors, []);
 } finally { await f.context.close(); }
});

test('a project list 401 retries once after the session refresh succeeds', async () => {
 const f = await fixture(browser, base);
 try {
  f.rejectProjectList('once');
  await f.page.goto(base + '/select-project');
  await f.page.getByText('Field fixture', { exact: true }).waitFor();
  assert.equal(f.requests.filter(({ path }) => path === '/projects').length, 2);
  const refreshes = f.requests.filter(({ path }) => path === '/api/auth/get-session');
  assert.ok(refreshes.length >= 2);
  assert.deepEqual(f.errors, []);
 } finally { await f.context.close(); }
});

test('a failed session refresh or a second 401 sends Field back to sign-in', async () => {
 for (const [mode, attempts] of [['expired', 1], ['unavailable', 1], ['always', 2]]) {
  const f = await fixture(browser, base);
  try {
   f.rejectProjectList(mode);
   await f.page.goto(base + '/select-project');
   await f.page.waitForURL('**/sign-in');
   assert.equal(f.requests.filter(({ path }) => path === '/projects').length, attempts, mode);
   await f.page.waitForFunction(() => !localStorage.getItem('buildpanda_session_user'));
   assert.deepEqual(f.errors, []);
  } finally { await f.context.close(); }
 }
});

test('with no connection a save is refused, the text stays, and it sends once after reconnecting',async()=>{
 const f=await fixture(browser,base);try{
  await f.page.goto(base+'/tools/rfis');await ready(f.page);await f.page.evaluate(()=>import('/scripts/browser-entry.ts'));await f.page.getByRole('button',{name:'New RFI',exact:true}).click();
  await f.page.getByLabel('Subject',{exact:true}).fill('Clarify beam reinforcement');await f.page.locator('[contenteditable=true]').fill('Confirm lap length before casting.');
  const rows=table=>f.page.evaluate(async table=>{const {openDb}=await import('/scripts/browser-entry.ts');const db=await openDb('u1');return db.$client.getAllSync(`select * from ${table}`).length;},table);
  await f.setOffline(true);await f.page.getByText('No connection. You cannot save until you are back online.').waitFor();
  await f.page.getByRole('button',{name:'Raise RFI',exact:true}).click();await f.page.getByText(/Nothing was saved/).waitFor();
  assert.equal(await rows('outbox'),0);assert.equal(await rows('rfis'),0);assert.equal(f.posts.length,0);
  assert.equal(await f.page.getByLabel('Subject',{exact:true}).inputValue(),'Clarify beam reinforcement');
  await f.setOffline(false);await f.page.getByText('No connection. You cannot save until you are back online.').waitFor({state:'detached'});
  await f.page.getByRole('button',{name:'Raise RFI',exact:true}).click();await f.page.getByText('Clarify beam reinforcement',{exact:true}).waitFor();
  for(let tries=0;tries<50&&await rows('outbox');tries++)await f.page.waitForTimeout(100);
  assert.equal(await rows('outbox'),0);assert.equal(f.posts.length,1);assert.match(f.posts[0].questionHtml,/<p>Confirm lap length before casting\.<\/p>/);
  assert.equal(await f.page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);assert.deepEqual(f.errors,[]);
 }finally{await f.context.close();}
});
test('typed text survives leaving the app and coming back, and goes when the grant is removed',async()=>{
 const f=await fixture(browser,base);try{
  await f.page.goto(base+'/tools/rfis');await ready(f.page);await f.page.evaluate(()=>import('/scripts/browser-entry.ts'));await f.page.getByRole('button',{name:'New RFI',exact:true}).click();
  const subject=f.page.getByLabel('Subject',{exact:true});await subject.fill('Half written');await f.page.locator('[contenteditable=true]').fill('Still thinking.');
  const checks=()=>f.requests.filter(request=>request.path==='/projects/p1/access').length;
  for(let count=0;count<3;count++){const before=checks();await f.page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));for(let tries=0;tries<50&&checks()===before;tries++)await f.page.waitForTimeout(50);assert.ok(checks()>before,'coming back rechecks access');await subject.waitFor();}
  assert.equal(await subject.inputValue(),'Half written');assert.equal((await f.page.locator('[contenteditable=true]').innerText()).trim(),'Still thinking.');
  f.setGrants({...allGrants,rfis:['view']});await refresh(f.page);await f.page.getByText('You do not have permission to open this view.').waitFor();assert.equal(await subject.count(),0);assert.deepEqual(f.errors,[]);
 }finally{await f.context.close();}
});
test('the next person to sign in on the same page gets an empty store',async()=>{
 const f=await fixture(browser,base);try{
  await f.page.goto(base+'/tools/rfis');await ready(f.page);
  const tables=await f.page.evaluate(async()=>{const {openDb}=await import('/scripts/browser-entry.ts');await (await openDb('u1')).$client.execAsync('create table secret(id)');const other=await openDb('u2');return other.$client.getAllSync("select name from sqlite_master where type='table'").length;});
  assert.equal(tables,0);assert.deepEqual(f.errors,[]);
 }finally{await f.context.close();}
});
test('read-only, denied deep links, unknown access and revocation hide protected data',async()=>{
 const f=await fixture(browser,base);try{
  f.setGrants({...allGrants,rfis:['view']});await f.page.goto(base+'/tools/rfis');await ready(f.page);assert.equal(await f.page.getByRole('button',{name:'New RFI',exact:true}).count(),0);
  await f.page.goto(base+'/tools/rfis/new');await f.page.getByText('You do not have permission to open this view.').waitFor();assert.equal(await f.page.getByLabel('Subject',{exact:true}).count(),0);
  f.setGrants(allGrants);await refresh(f.page);await f.page.getByLabel('Subject',{exact:true}).waitFor();
  f.setGrants({...allGrants,rfis:[]});await refresh(f.page);await f.page.getByText('You do not have permission to open this view.').waitFor();assert.equal(await f.page.getByLabel('Subject',{exact:true}).count(),0);
  const result=await f.page.evaluate(async()=>{const {openDb}=await import('/scripts/browser-entry.ts');const {rfisRepository}=await import('/scripts/browser-entry.ts');const db=await openDb('u1');try{await rfisRepository.createLocal(db,'p1',{subject:'Forbidden',question:'Cannot queue this'});return false;}catch(error){return error.name==='AccessDeniedError';}});assert.equal(result,true);
  await f.page.evaluate(async()=>{const {projectAccess}=await import('/scripts/browser-entry.ts');projectAccess.invalidate('unknown');});assert.equal(await f.page.getByLabel('Subject',{exact:true}).count(),0);assert.deepEqual(f.errors,[]);
 }finally{await f.context.close();}
});
test('downloaded plans render with a real PDF worker and respect the selected scope',async()=>{
 const f=await fixture(browser,base);try{
  await f.page.goto(base+'/tools/rfis');await ready(f.page);
  const document=makePdf();
  const uri=await f.page.evaluate(async bytes=>{const {cacheVersionBytes,projectAccess}=await import('/scripts/browser-entry.ts');return cacheVersionBytes(projectAccess.getState().scope,'version-1',new Blob([new Uint8Array(bytes)],{type:'application/pdf'}));},[...document]);
  await f.page.evaluate(path=>{history.pushState({},'',path);dispatchEvent(new PopStateEvent('popstate'));},'/tools/documents/view?'+new URLSearchParams({uri,name:'Site plan.pdf'}));await f.page.waitForFunction(()=>{const canvas=document.querySelector('canvas');if(!canvas)return false;const pixel=canvas.getContext('2d').getImageData(canvas.width/4,canvas.height*3/4,1,1).data;return pixel[2]>200&&pixel[0]<100;});
  assert.ok(f.page.workers().some(worker=>worker.url().includes('pdf.worker')),'PDF parsing uses a separate browser worker');
  await f.page.evaluate(async()=>{const {projectAccess}=await import('/scripts/browser-entry.ts');projectAccess.setScope({userId:'u1',organizationId:'o1',projectId:'other-project'});});
  assert.equal(await f.page.locator('canvas').count(),0);assert.deepEqual(f.errors,[]);
 }finally{await f.context.close();}
});
function makePdf(){
 const stream='0 0 1 rg 10 10 160 100 re f\n';const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 140] /Resources << >> /Contents 4 0 R >>',`<< /Length ${stream.length} >>\nstream\n${stream}endstream`];let file='%PDF-1.4\n';const offsets=[0];objects.forEach((body,index)=>{offsets.push(file.length);file+=`${index+1} 0 obj\n${body}\nendobj\n`;});const start=file.length;file+=`xref\n0 5\n0000000000 65535 f \n${offsets.slice(1).map(offset=>String(offset).padStart(10,'0')+' 00000 n \n').join('')}trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n${start}\n%%EOF`;return new TextEncoder().encode(file);
}
test('conversation files require online membership even with a cached project snapshot',async()=>{
 const f=await fixture(browser,base);try{
  f.setGrants({...allGrants,documents:[]});await f.page.goto(base+'/tools/rfis');await ready(f.page);
  const result=await f.page.evaluate(async()=>{const {cacheFileById,readCachedFileDataUrl}=await import('/scripts/browser-entry.ts');const uri=await cacheFileById('file-message','attachment.txt','messages');const data=await readCachedFileDataUrl(uri);return{uri,data};});assert.match(result.data,/^data:/);
  await f.setOffline(true);const denied=await f.page.evaluate(async uri=>{try{await(await import('/scripts/browser-entry.ts')).readCachedFileDataUrl(uri);return false;}catch(error){return error.name==='AccessDeniedError';}},result.uri);assert.equal(denied,true);assert.deepEqual(f.errors,[]);
 }finally{await f.context.close();}
});
test('Field Tools detects backend recovery while the browser stays connected to Wi-Fi',async()=>{
 const f=await fixture(browser,base);try{
  await f.page.goto(base+'/tools/rfis');await ready(f.page);f.failHealth(true);await f.page.evaluate(async()=>{await(await import('/scripts/browser-entry.ts')).netInfo.refresh();});
  await f.page.goto(base+'/tools');const strip=f.page.getByText('No connection. You cannot save until you are back online.');await strip.waitFor();f.failHealth(false);await strip.waitFor({state:'detached',timeout:12000});assert.deepEqual(f.errors,[]);
 }finally{await f.context.close();}
});

test('recorder controls pause, resume, release the microphone and hand audio to review',async()=>{
 const f=await fixture(browser,base);try{
  await f.page.addInitScript(()=>{
   window.liveMicTracks=0;
   navigator.mediaDevices.getUserMedia=async()=>{window.liveMicTracks++;let stopped=false;return{getTracks:()=>[{stop(){if(!stopped){stopped=true;window.liveMicTracks--;}}}]};};
   window.AudioContext=class{resume(){return Promise.resolve();}close(){return Promise.resolve();}createAnalyser(){return{fftSize:256,getByteTimeDomainData(values){values.fill(128);}};}createMediaStreamSource(){return{connect(){}};}};
   window.MediaRecorder=class{static isTypeSupported(){return true;}state='inactive';mimeType='audio/webm';start(){this.state='recording';}pause(){this.state='paused';}resume(){this.state='recording';}stop(){this.state='inactive';setTimeout(()=>{this.ondataavailable?.({data:new Blob(['fixture audio'],{type:this.mimeType})});this.onstop?.();},0);}};
  });
  await f.page.goto(base+'/tools');
  await f.page.getByRole('button',{name:'Capture a site record',exact:true}).click();
  await f.page.getByText('Listening…',{exact:true}).waitFor();
  await f.page.getByRole('button',{name:'Pause',exact:true}).click();await f.page.getByText('Paused',{exact:true}).waitFor();
  await f.page.getByRole('button',{name:'Resume',exact:true}).click();await f.page.getByText('Listening…',{exact:true}).waitFor();
  await f.page.getByRole('button',{name:'Finish and review',exact:true}).waitFor();
  await f.page.getByRole('button',{name:'Cancel recording',exact:true}).click();assert.equal(await f.page.locator('dialog[open]').count(),0);assert.equal(await f.page.evaluate(()=>window.liveMicTracks),0);
  await f.page.getByRole('button',{name:'Capture a site record',exact:true}).click();await f.page.getByText('Listening…',{exact:true}).waitFor();
  await f.page.getByRole('button',{name:'Finish and review',exact:true}).click();await f.page.waitForURL('**/capture?**');assert.equal(await f.page.evaluate(()=>window.liveMicTracks),0);assert.deepEqual(f.errors,[]);
 }finally{await f.context.close();}
});

test('a picture stays in the text after a refused save',async()=>{
 const f=await fixture(browser,base);try{
  await f.page.goto(base+'/tools/rfis');await ready(f.page);await f.page.getByRole('button',{name:'New RFI',exact:true}).click();await f.page.getByLabel('Subject',{exact:true}).fill('Site photo');await f.page.locator('[contenteditable=true]').fill('Check this beam.');await f.page.evaluate(()=>import('/scripts/browser-entry.ts'));await f.setOffline(true);
  await f.page.locator('input[type=file]').setInputFiles({name:'site.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jK1sAAAAASUVORK5CYII=','base64')});
  const picture=f.page.locator('[contenteditable=true] img[data-file-id^=local_image_]');await picture.waitFor();await f.page.getByRole('button',{name:'Raise RFI',exact:true}).click();await f.page.getByText(/Nothing was saved/).waitFor();
  assert.equal(await picture.count(),1);assert.equal(f.posts.length,0);assert.deepEqual(f.errors,[]);
 }finally{await f.context.close();}
});
