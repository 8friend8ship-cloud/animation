// Isolated real Chromium test. No provider calls, no user's browser, no credentials.
const assert=require('node:assert/strict');
const fs=require('node:fs'), os=require('node:os'), path=require('node:path');
const http=require('node:http');
const {spawn,spawnSync}=require('node:child_process');
const ts=require('typescript');
const registry=require('../config/animation-style-unified-registry-v2.json');
const moduleText=fs.readFileSync('bridge/sceneStylePlan.ts','utf8').replace("import registry from '../config/animation-style-unified-registry-v2.json';",'const registry = '+JSON.stringify(registry)+';');
const moduleJS=ts.transpileModule(moduleText,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
const page=`<!doctype html><html><body><script type="module">
import {createImageJobs,resolveImageResults,normalizeScenePlan,sha256Bytes} from '/plan.js';
const checks=[];
const check=(name,ok)=>{if(!ok)throw Error(name);checks.push(name);};
const rejects=async(fn)=>{try{await fn();return false;}catch{return true;}};
(async()=>{
 const plan=[{title:'one',prompt:'first',styleId:'SKETCH',durationMs:3000},{title:'two',prompt:'second',styleId:'DIAGRAM',durationMs:7000},{title:'three',prompt:'third',styleId:'WATERCOLOR',durationMs:5000}];
 const snapshot={sceneData:normalizeScenePlan(plan,3,15000),frames:[null,null,null],aspectRatio:'16:9'};
 const jobs=await createImageJobs(snapshot,id=>id);
 const pending=new Map(jobs.map(j=>[j.jobId,j]));
 const results=[];
 for(let i=0;i<3;i++){
  const canvas=document.createElement('canvas');canvas.width=96;canvas.height=54;
  const ctx=canvas.getContext('2d');ctx.fillStyle=['#c04040','#40c040','#4040c0'][i];ctx.fillRect(0,0,96,54);
  const dataUrl=canvas.toDataURL('image/png');
  const bytes=Uint8Array.from(atob(dataUrl.split(',')[1]),c=>c.charCodeAt(0));
  const j=jobs[i];
  results.push({schema:'P14_USER_IMAGE_RESULT_V2',jobId:j.jobId,sceneIndex:j.sceneIndex,sceneFingerprint:j.sceneFingerprint,source:'USER_SELECTED_LOCAL_FILE',sha256:await sha256Bytes(bytes.buffer),dataUrl});
 }
 check('three real PNGs with distinct SHA256',new Set(results.map(x=>x.sha256)).size===3);
 check('15s timeline, nonuniform durations',snapshot.sceneData.map(s=>s.durationMs).join(',')==='3000,7000,5000');
 const run=async()=>{const mapped=await resolveImageResults([...results].reverse(),pending,snapshot);const frames=[null,null,null];for(const r of mapped)frames[r.index]=r.image;
  return frames;};
 const a=await run(), b=await run();
 check('real browser decode & reverse-order placement X1',a.every((v,i)=>v===results[i].dataUrl));
 check('real browser decode & reverse-order placement X2',b.every((v,i)=>v===a[i]));
 for(let i=0;i<3;i++){const bm=await createImageBitmap(await (await fetch(a[i])).blob());check('actual PNG dimensions '+(i+1),bm.width===96&&bm.height===54);bm.close();}
 check('real browser rejects tampered result',await rejects(()=>resolveImageResults([results[0],{...results[1],sha256:'0'.repeat(64)}],pending,snapshot)));
 const broken=new Uint8Array([1,2,3]);const hash=await sha256Bytes(broken.buffer);
 check('real browser rejects corrupt image even with matching SHA',await rejects(()=>resolveImageResults([{...results[0],sha256:hash,dataUrl:'data:image/png;base64,AQID'}],pending,snapshot)));
 check('no partial commit on failure',snapshot.frames.every(v=>v===null)&&pending.size===3);
 window.__p14Result={ok:true,checks};
})().catch(e=>window.__p14Result={ok:false,error:String(e),checks});
</script></body></html>`;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function main(){
 assert.equal(typeof WebSocket,'function','Node WebSocket missing; run with --experimental-websocket');
 const browser=process.env.CHROME_BIN||['google-chrome','chromium','chromium-browser','google-chrome-stable'].find(x=>spawnSync('which',[x]).status===0);
 assert.ok(browser,'Chrome/Chromium not installed');
 const server=http.createServer((req,res)=>{res.setHeader('Content-Type',req.url==='/plan.js'?'text/javascript':'text/html');res.end(req.url==='/plan.js'?moduleJS:page);});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'p14-browser-'));
 const chrome=spawn(browser,['--headless','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--remote-debugging-address=127.0.0.1','--remote-debugging-port=0','--user-data-dir='+root,'about:blank'],{stdio:'ignore'});
 let ws;
 try{
  const portFile=path.join(root,'DevToolsActivePort');
  for(let i=0;i<100&&!fs.existsSync(portFile);i++)await sleep(100);
  assert.ok(fs.existsSync(portFile),'Chrome DevTools port not ready');
  const port=fs.readFileSync(portFile,'utf8').split('\n')[0];
  const tabs=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  const tab=tabs.find(x=>x.type==='page');assert.ok(tab);
  ws=new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true});});
  let n=0;const awaiting=new Map();
  ws.addEventListener('message',e=>{const x=JSON.parse(e.data);const p=awaiting.get(x.id);if(p){awaiting.delete(x.id);clearTimeout(p.timer);if(x.error)p.reject(Error(JSON.stringify(x.error)));else p.resolve(x.result);}});
  const cdp=(method,params={})=>new Promise((resolve,reject)=>{const id=++n;const timer=setTimeout(()=>{awaiting.delete(id);reject(Error('CDP timeout '+method));},10000);awaiting.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params}));});
  await cdp('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/'});
  let result;
  for(let i=0;i<100;i++){const r=await cdp('Runtime.evaluate',{expression:'window.__p14Result',returnByValue:true});result=r.result?.value;if(result)break;await sleep(100);}
  assert.ok(result&&result.ok,JSON.stringify(result));console.log('P14 REAL CHROMIUM '+result.checks.length+'/'+result.checks.length+' PASS\n'+result.checks.join('\n'));
 }finally{if(ws)ws.close();chrome.kill();server.close();await sleep(200);try{fs.rmSync(root,{recursive:true,force:true});}catch{}}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
