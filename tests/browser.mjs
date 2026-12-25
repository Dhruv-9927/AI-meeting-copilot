import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || '@playwright/test');
const browser=await chromium.launch({headless:true, ...(process.env.CHROME_PATH ? {executablePath:process.env.CHROME_PATH}:{}),args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']});
const context=await browser.newContext({viewport:{width:1440,height:1000},permissions:['microphone']});
const user={id:'11111111-1111-4111-8111-111111111111',email:'asha@example.test',aud:'authenticated',role:'authenticated',user_metadata:{full_name:'Asha Rao'}};
const token=['eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9',Buffer.from(JSON.stringify({sub:user.id,exp:Math.floor(Date.now()/1000)+3600,role:'authenticated'})).toString('base64url'),'offline'].join('.');
await context.addInitScript(({token,user})=>['sb-localhost-auth-token','sb-127-auth-token'].forEach(key=>localStorage.setItem(key,JSON.stringify({access_token:token,refresh_token:'offline',expires_at:Math.floor(Date.now()/1000)+3600,expires_in:3600,token_type:'bearer',user}))),{token,user});
await context.route(/^http:\/\/(localhost|127\.0\.0\.1):54321\//,async route=>{const url=route.request().url();await route.fulfill({json:url.includes('/auth/v1/user')?user:{}});});
const id='22222222-2222-4222-8222-222222222222',sid='33333333-3333-4333-8333-333333333333';
let meeting={id,title:'Product launch review',status:'ready',created_at:'2026-12-10T09:00:00Z',meeting_at:'2026-12-10T09:00:00Z',source:'transcript',audio_path:null};
let segments=[{id:sid,start_ms:12000,end_ms:18000,text:'Asha will share the launch plan by Friday.',speaker_label:'Asha',timestamp_verified:true}];
let task={id:'44444444-4444-4444-8444-444444444444',meeting_id:id,meeting_title:meeting.title,text:'Share the launch plan',owner_name:'Asha',due_text:'Friday',due_at:'2026-12-11T18:29:59.123456Z',status:'open',needs_review:true,evidence_segment_ids:[sid]};
let intelligence={status:'ready',intelligence:{summary:'The team agreed to prepare the launch plan.',minutes:['Asha owns the launch plan.'],decisions:[{text:'Prepare the launch plan',evidence_segment_ids:[sid]}],action_items:[{text:task.text,owner_name:'Asha',due_text:'Friday',evidence_segment_ids:[sid]}],open_questions:[],async_update:'Asha will share the launch plan by Friday.'}};
let imports=0, previewsFail=false, patchBody=null, deleted=false;
await context.route('http://localhost:8000/**',async route=>{
 const request=route.request(),path=new URL(request.url()).pathname,method=request.method();
 if(method==='OPTIONS'){await route.fulfill({status:200,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'}});return;}
 let data;
 if(path==='/health')data={status:'healthy'};
 else if(path==='/meetings'&&method==='GET')data=deleted?[]:[meeting];
 else if(path==='/meetings'&&method==='POST')data={id,audio_path:user.id+'/'+id+'/recording.webm'};
 else if(path==='/transcripts'){imports++;data={id};}
 else if(path.endsWith('/process'))data={queued:true};
 else if(path==='/tasks'||path.endsWith('/tasks'))data=[task];
 else if(path.endsWith('/approve')){task={...task,needs_review:false};data=task;}
 else if(path.startsWith('/tasks/')&&method==='PATCH'){patchBody=request.postDataJSON();task={...task,...patchBody};data=task;}
 else if(path==='/ask')data={claims:[{text:'Asha owns the launch plan.',sources:[{...segments[0],meeting_id:id,title:meeting.title}]}],insufficient_evidence:false,searched_segments:1};
 else if(path.endsWith('/export'))data={meeting,segments,tasks:[task],intelligence};
 else if(path.includes('/segments/')&&method==='PATCH'){segments=[{...segments[0],...request.postDataJSON()}];intelligence={status:'pending',intelligence:null,is_stale:true};task={...task,evidence_stale:true};data={saved:true};}
 else if(path.endsWith('/segments'))data=segments;
 else if(path.endsWith('/intelligence'))data=intelligence;
 else if(path==='/meetings/'+id&&method==='DELETE'){deleted=true;data={deleted:true};}
 else if(path==='/meetings/'+id)data=meeting;
 else throw new Error('Unexpected request '+method+' '+path);
 await route.fulfill({json:data,headers:{'access-control-allow-origin':'*'}});
});
await context.routeWebSocket('ws://localhost:8000/live',ws=>{ws.onMessage(message=>{if(typeof message==='string'){if(previewsFail){ws.send('{malformed');}else ws.send(JSON.stringify({type:'ready'}));}else{ws.send(JSON.stringify({type:'transcript',window_start_ms:0,segments:[{text:'Synthetic live preview received.',start_ms:0,end_ms:1000,speaker_label:null}]}));}});});
const page=await context.newPage();
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
const base=process.env.UI_BASE_URL||'http://localhost:3000';
await mkdir('test-results',{recursive:true});
async function check(name,run){try{await run();console.log('PASS '+name);}catch(e){await page.screenshot({path:'test-results/failure.png',fullPage:true});console.log(await page.locator('main').innerText());await browser.close();throw e;}}
await check('overview and real empty/error-safe layout',async()=>{await page.goto(base);await page.getByRole('heading',{name:'Less meeting. More doing.'}).waitFor();await page.getByText('Product launch review',{exact:true}).waitFor();await page.screenshot({path:'test-results/overview.png',fullPage:true});});
await check('task approval and completion',async()=>{await page.goto(base+'/tasks');await page.getByRole('button',{name:'Approve action'}).click();await page.getByRole('button',{name:'Mark completed'}).click();await page.getByRole('button',{name:'Reopen',exact:true}).waitFor();assert.equal(task.status,'done');});
await check('task search, statistics and open filter',async()=>{
 await page.getByText('Total actions',{exact:true}).waitFor();
 await page.getByLabel('Search tasks').fill('no match');await page.getByRole('heading',{name:'No actions in this view'}).waitFor();
 await page.getByLabel('Search tasks').fill('Asha');await page.getByRole('heading',{name:task.text}).waitFor();
 await page.getByRole('button',{name:'Open',exact:true}).click();await page.getByRole('heading',{name:'No actions in this view'}).waitFor();
 await page.getByRole('button',{name:'Completed',exact:true}).click();await page.getByRole('heading',{name:task.text}).waitFor();
});
await check('unchanged deadline keeps seconds and fractional precision',async()=>{
 const original=task.due_at;await page.getByRole('button',{name:'Edit',exact:true}).click();
 await page.getByLabel('Owner',{exact:true}).fill('Asha Rao');await page.getByRole('button',{name:'Save changes',exact:true}).click();
 await page.getByRole('button',{name:'Edit',exact:true}).waitFor();assert.equal(patchBody.due_at,original);
});
await check('grounded answer links back to transcript',async()=>{await page.goto(base+'/ask');await page.getByLabel('Your question').fill('Who owns the launch plan?');await page.getByRole('button',{name:'Ask your meetings'}).click();await page.getByText('Asha owns the launch plan.',{exact:true}).waitFor();assert.ok((await page.getByRole('link',{name:/Product launch review/}).getAttribute('href')).includes('#segment-'));await page.screenshot({path:'test-results/ask.png',fullPage:true});});
await check('transcript import submits consent and content',async()=>{await page.goto(base+'/meetings/new');await page.getByRole('button',{name:'Import transcript',exact:true}).click();await page.getByLabel('Meeting title').fill('Synthetic review');await page.getByRole('checkbox').check();await page.getByLabel('Or paste the transcript').fill('Asha: I will share the draft tomorrow.');await page.getByRole('button',{name:'Save and process meeting'}).click();await page.waitForURL('**/meetings/'+id);assert.equal(imports,1);});
await check('meeting evidence and export',async()=>{await page.getByRole('heading',{name:'Original conversation'}).waitFor();const download=page.waitForEvent('download');await page.getByRole('button',{name:'Export meeting',exact:true}).click();assert.ok((await download).suggestedFilename().endsWith('.json'));await page.screenshot({path:'test-results/meeting.png',fullPage:true});});
await check('transcript correction invalidates AI display',async()=>{await page.getByRole('button',{name:'Edit',exact:true}).click();await page.getByLabel('Transcript',{exact:true}).fill('Asha will share the launch plan by Monday.');page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Save correction'}).click();await page.getByText('Asha will share the launch plan by Monday.',{exact:true}).waitFor();await page.getByRole('button',{name:'Generate intelligence'}).waitFor();});
await check('completed task survives correction and shows stale evidence',async()=>{
 await page.goto(base+'/tasks');await page.getByText('Source transcript corrected.',{exact:false}).waitFor();
 assert.equal(task.status,'done');await page.getByRole('link',{name:'Evidence 1'}).waitFor();
});
await check('microphone recording, WebSocket preview, stop and downloadable audio',async()=>{await page.goto(base+'/meetings/new');await page.getByRole('button',{name:'Record live',exact:true}).click();await page.getByLabel('Meeting title').fill('Synthetic mic test');await page.getByRole('checkbox').check();await page.getByRole('button',{name:'Start recording',exact:true}).click();await page.getByRole('button',{name:'Stop recording',exact:true}).waitFor();await page.getByText('Synthetic live preview received.').waitFor({timeout:25000});await page.getByRole('button',{name:'Stop recording',exact:true}).click();await page.getByRole('heading',{name:'Recording ready',exact:true}).waitFor();const download=page.waitForEvent('download');await page.getByRole('button',{name:'Download recording'}).click();assert.ok((await download).suggestedFilename().includes('recording'));await page.screenshot({path:'test-results/live.png',fullPage:true});});
await check('malformed preview preserves stop download and save',async()=>{
 previewsFail=true;await page.goto(base+'/meetings/new');await page.getByRole('button',{name:'Record live',exact:true}).click();
 await page.getByLabel('Meeting title').fill('Preview failure fixture');await page.getByRole('checkbox').check();
 await page.getByRole('button',{name:'Start recording',exact:true}).click();
 await page.getByText('Preview message unavailable.',{exact:false}).waitFor();
 await page.waitForTimeout(1500);await page.getByRole('button',{name:'Stop recording',exact:true}).click();
 await page.getByRole('heading',{name:'Recording ready',exact:true}).waitFor();
 const downloaded=page.waitForEvent('download');await page.getByRole('button',{name:'Download recording'}).click();await downloaded;
 await page.getByRole('button',{name:'Save and process meeting'}).click();await page.waitForURL('**/meetings/'+id);previewsFail=false;
});
await check('mobile layout has no horizontal overflow',async()=>{await page.setViewportSize({width:390,height:844});await page.goto(base+'/tasks');await page.getByRole('heading',{name:'Actions that move work forward'}).waitFor();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));await page.screenshot({path:'test-results/mobile.png',fullPage:true});});
await check('recorded meeting can be exported and deleted after save',async()=>{
 await page.goto(base+'/meetings/'+id);await page.getByRole('heading',{name:'Original conversation'}).waitFor();
 const downloaded=page.waitForEvent('download');await page.getByRole('button',{name:'Export meeting',exact:true}).click();await downloaded;
 page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Delete meeting',exact:true}).click();
 await page.waitForURL('**/meetings');assert.equal(deleted,true);
});
assert.deepEqual(errors,[]);
console.log('13 browser checks passed; all service responses mocked, microphone synthetic.');
await browser.close();
