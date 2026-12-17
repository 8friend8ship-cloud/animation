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
 const square=document.createElement('canvas');square.width=96;square.height=96;
 const squareURL=square.toDataURL('image/png');const squareBytes=Uint8Array.from(atob(squareURL.split(',')[1]),c=>c.charCodeAt(0));
 check('actual square image rejected for widescreen',await rejects(async()=>resolveImageResults([{...results[0],sha256:await sha256Bytes(squareBytes.buffer),dataUrl:squareURL}],pending,snapshot)));
 window.__p14Fixtures={plan,images:results.map(x=>x.dataUrl),square:squareURL};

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
 const chrome=spawn(browser,['--headless','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--remote-debugging-address=127.0.0.1','--remote-debugging-port=0','--user-data-dir='+root,'about:blank'],{stdio:['ignore','ignore','pipe']});
 let chromeLog='';chrome.stderr.on('data',d=>{chromeLog=(chromeLog+d.toString()).slice(-4000);});
 chrome.on('error',e=>{chromeLog=(chromeLog+' '+String(e)).slice(-4000);});
 let ws,vite;
 try{
  const portFile=path.join(root,'DevToolsActivePort');
  const startupDeadline=Date.now()+45000;
  while(!fs.existsSync(portFile)&&Date.now()<startupDeadline){if(chrome.exitCode!==null||chrome.signalCode!==null)throw Error('Chrome exited during startup: '+chrome.exitCode+'/'+chrome.signalCode+' '+chromeLog);await sleep(200);}
  assert.ok(fs.existsSync(portFile),'Chrome DevTools port not ready within 45s: '+chromeLog);
  const port=fs.readFileSync(portFile,'utf8').split('\n')[0];
  const tabs=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  const tab=tabs.find(x=>x.type==='page');assert.ok(tab);
  ws=new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true});});
  let n=0;const awaiting=new Map();
  ws.addEventListener('message',e=>{const x=JSON.parse(e.data);const p=awaiting.get(x.id);if(p){awaiting.delete(x.id);clearTimeout(p.timer);if(x.error)p.reject(Error(JSON.stringify(x.error)));else p.resolve(x.result);}});
  const cdp=(method,params={})=>new Promise((resolve,reject)=>{const id=++n;const timer=setTimeout(()=>{awaiting.delete(id);reject(Error('CDP timeout '+method));},30000);awaiting.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params}));});
  await cdp('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/'});
  let result;
  for(let i=0;i<100;i++){const r=await cdp('Runtime.evaluate',{expression:'window.__p14Result',returnByValue:true});result=r.result?.value;if(result)break;await sleep(100);}
  assert.ok(result&&result.ok,JSON.stringify(result));console.log('P14 REAL CHROMIUM '+result.checks.length+'/'+result.checks.length+' PASS\n'+result.checks.join('\n'));
  const evalJS=async(expression,userGesture=false)=>{const r=await cdp('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result?.value;};
  const until=async(fn,name)=>{for(let i=0;i<300;i++){const v=await fn();if(v)return v;await sleep(100);}throw Error('timeout '+name);};
  const fixture=await evalJS('window.__p14Fixtures');assert.ok(fixture);
  const dl=path.join(root,'downloads');fs.mkdirSync(dl);
  const fixtures=fixture.images.map((data,i)=>{const f=path.join(root,'scene-'+i+'.png');fs.writeFileSync(f,Buffer.from(data.split(',')[1],'base64'));return f;});
  const wrong=path.join(root,'square.png');fs.writeFileSync(wrong,Buffer.from(fixture.square.split(',')[1],'base64'));
  const navigate=async(url)=>{await cdp('Page.navigate',{url});await until(()=>evalJS('document.readyState==="complete"'),'page ready');};
  const setFiles=async(selector,files)=>{const d=await cdp('DOM.getDocument');const q=await cdp('DOM.querySelector',{nodeId:d.root.nodeId,selector});assert.ok(q.nodeId,selector);await cdp('DOM.setFileInputFiles',{nodeId:q.nodeId,files});};
  const click=async(selector)=>evalJS('document.querySelector('+JSON.stringify(selector)+').click()');
  const button=txt=>'Array.from(document.querySelectorAll("button")).find(b=>b.textContent.includes('+JSON.stringify(txt)+'))';
  const ready=txt=>until(()=>evalJS('!!('+button(txt)+')&&!('+button(txt)+').disabled'),txt);
  const getDownload=(prefix,suffix='.json')=>until(()=>{const file=fs.readdirSync(dl).find(x=>x.startsWith(prefix)&&x.endsWith(suffix));return file?path.join(dl,file):null;},prefix);
  await cdp('Page.setDownloadBehavior',{behavior:'allow',downloadPath:dl});
  const {createServer}=await import('vite');vite=await createServer({server:{host:'127.0.0.1',port:0,strictPort:false},logLevel:'error'});await vite.listen();
  const origin='http://127.0.0.1:'+vite.httpServer.address().port;
  // Seed only isolated test data, then exercise the actual built-in app UI.
  await navigate(origin+'/extensions/p14-user-image-bridge/popup.html');
  await evalJS('localStorage.setItem("animation_studio_sceneData",'+JSON.stringify(JSON.stringify(fixture.plan))+');localStorage.setItem("animation_studio_frames","[null,null,null]");localStorage.setItem("animation_studio_frameDurations","[3000,7000,5000]");localStorage.setItem("animation_studio_aspectRatio","16:9");');
  await navigate(origin+'/');await ready('빈 장면 작업 일괄 JSON');
  await evalJS(button('빈 장면 작업 일괄 JSON')+'.click()');
  const jobFile=await getDownload('p14-image-jobs');const batch=JSON.parse(fs.readFileSync(jobFile,'utf8'));assert.equal(batch.jobs.length,3);
  await navigate(origin+'/');await ready('결과 여러 개 자동 배치');
  await until(()=>evalJS('('+button('결과 여러 개 자동 배치')+')?.textContent.includes("(3)")'),'restored 3');
  const saved=await evalJS('sessionStorage.getItem("animation_studio_p14_pending_jobs_v2")');assert.deepEqual(JSON.parse(saved),batch);
  console.log('P14 UI PASS: actual app exports 3 jobs and same-tab reload restores exact IDs');
  // Use the extension popup HTML and actual handlers as a local isolated page.
  await navigate(origin+'/extensions/p14-user-image-bridge/popup.html');
  await setFiles('#job',[jobFile]);await until(()=>evalJS('document.querySelector("#scene").options.length===3'),'popup job load');
  await setFiles('#image',[wrong]);await click('#save');
  await until(()=>evalJS('document.querySelector("#status").textContent.includes("비율 불일치")'),'wrong ratio UI');
  console.log('P14 UI PASS: actual popup rejects square image');
  const outputs=[];
  for(const i of [2,0,1]){
    await evalJS('document.querySelector("#scene").value='+JSON.stringify(batch.jobs[i].jobId)+';document.querySelector("#scene").dispatchEvent(new Event("change"))');
    await setFiles('#image',[fixtures[i]]);await click('#save');
    outputs.push(await getDownload('p14-image-result-'+(i+1)+'-'+batch.jobs[i].jobId));
  }
  await navigate(origin+'/');await ready('결과 여러 개 자동 배치');
  await setFiles('input[type="file"][multiple][accept=".json,application/json"]',outputs);
  await until(()=>evalJS('('+button('결과 여러 개 자동 배치')+')?.textContent.includes("(0)")'),'app import 3');
  await until(()=>evalJS('(()=>{try{return JSON.parse(localStorage.getItem("animation_studio_frames")||"[]").filter(Boolean).length===3}catch{return false}})()'),'actual frames persisted');
  const persisted=await evalJS('JSON.parse(localStorage.getItem("animation_studio_frames"))');
  assert.deepEqual(persisted,fixture.images);
  console.log('P14 UI PASS: popup writes 3 real result files, actual app imports exact scenes in mixed order');
  await navigate(origin+'/');await ready('결과 여러 개 자동 배치');
  await until(()=>evalJS('('+button('결과 여러 개 자동 배치')+')?.textContent.includes("(0)")'),'completed frames restored');
  await until(()=>evalJS('!!document.querySelector("button:has(svg.lucide-settings-2)")'),'settings toggle');
  await click('button:has(svg.lucide-settings-2)');
  await ready('콘텐츠 내보내기');await evalJS(button('콘텐츠 내보내기')+'.click()');
  await ready('MP4 동영상 다운로드');await evalJS(button('MP4 동영상 다운로드')+'.click()');
  const mp4=await getDownload('animation','.mp4');
  const mp4bytes=fs.readFileSync(mp4);assert.ok(mp4bytes.length>1000);assert.equal(mp4bytes.subarray(4,8).toString(),'ftyp');
  // Decode actual downloaded file in Chrome; no model, no external upload.
  const mp4QA=await evalJS(`(async()=>{const video=document.createElement('video');video.muted=true;video.preload='auto';
    const wait=(name)=>new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('video '+name+' timeout')),8000);video.addEventListener(name,()=>{clearTimeout(timer);resolve();},{once:true});video.addEventListener('error',()=>{clearTimeout(timer);reject(Error('video decode'));},{once:true});});
    const data=Uint8Array.from(atob('`+mp4bytes.toString('base64')+`'),c=>c.charCodeAt(0));
    const url=URL.createObjectURL(new Blob([data],{type:'video/mp4'}));
    try{const ready=wait('loadeddata');video.src=url;await ready;const colors=[];
      const c=document.createElement('canvas');c.width=1;c.height=1;const ctx=c.getContext('2d');
      for(const time of [1,5,12]){const seek=wait('seeked');video.currentTime=time;await seek;ctx.drawImage(video,0,0,1,1);colors.push(Array.from(ctx.getImageData(0,0,1,1).data).slice(0,3));}
      return {duration:video.duration,width:video.videoWidth,height:video.videoHeight,colors};
    }finally{video.removeAttribute('src');video.load();URL.revokeObjectURL(url);}})()`);
  assert.ok(Math.abs(mp4QA.duration-15)<0.15,JSON.stringify(mp4QA));assert.equal(mp4QA.width,960);assert.equal(mp4QA.height,540);
  for(let i=0;i<3;i++)assert.ok(mp4QA.colors[i][i]>Math.max(...mp4QA.colors[i].filter((_,j)=>j!==i))+50,JSON.stringify(mp4QA));
  console.log('P14 UI PASS: actual silent MP4 export and 3 segment browser decode '+JSON.stringify({...mp4QA,bytes:mp4bytes.length}));
  await setFiles('input[type="file"][multiple][accept=".json,application/json"]',[outputs[0]]);
  await until(()=>evalJS('document.body.textContent.includes("장면 변경 또는 기존 프레임 보호")'),'duplicate protected');
  console.log('P14 UI PASS: reload retains images and duplicate result rejected');
  console.log('P14 APP + POPUP UI 5/5 PASS (local page, not installed Chrome extension; no provider call)');
  // Generated test signal only; not a persona or speech recording.
  const rate=16000,samples=rate*15,wav=Buffer.alloc(44+samples*2);
  wav.write('RIFF',0);wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(rate,24);wav.writeUInt32LE(rate*2,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(samples*2,40);
  for(let i=0;i<samples;i++)wav.writeInt16LE(Math.round(9000*Math.sin(2*Math.PI*(i<rate*3?440:i<rate*10?660:880)*i/rate)),44+2*i);
  const audioFile=path.join(root,'p14-test-tone.wav');fs.writeFileSync(audioFile,wav);
  await navigate(origin+'/');await ready('로컬 음성 연결');
  await setFiles('input[type="file"][accept="audio/*"]',[audioFile]);
  await until(()=>evalJS('document.body.textContent.includes("p14-test-tone.wav (15.00초)")'),'local audio attached');
  assert.ok(await evalJS('!document.body.textContent.includes("음성 변환 실패")'));
  await sleep(350);await navigate(origin+'/');await ready('로컬 음성 연결');
  await until(()=>evalJS('document.body.textContent.includes("p14-test-tone.wav (15.00초)")'),'local audio restored');
  console.log('P14 AUDIO PASS: local WAV attachment and reload, no transcription request');
  await until(()=>evalJS('!!document.querySelector("button:has(svg.lucide-settings-2)")'),'audio export settings');
  await click('button:has(svg.lucide-settings-2)');
  await ready('콘텐츠 내보내기');await evalJS(button('콘텐츠 내보내기')+'.click()');
  fs.unlinkSync(mp4);
  await ready('MP4 동영상 다운로드');await evalJS(button('MP4 동영상 다운로드')+'.click()',true);
  let audioVideo;try{audioVideo=await until(()=>{const x=fs.readdirSync(dl).find(x=>/^animation.*\.(mp4|webm)$/.test(x));return x?path.join(dl,x):null;},'audio video download');}catch(e){console.error('P14 AUDIO EXPORT UI DIAGNOSTIC',await evalJS('document.body.textContent.slice(-1500)'));throw e;}
  // Verify actual downloaded bytes using Chrome's own media decoders.
  // The verify runner does not provide ffprobe/ffmpeg; no skipped audio checks.
  const avBytes=fs.readFileSync(audioVideo),ext=path.extname(audioVideo);
  assert.ok(avBytes.length>1000);
  if(ext==='.mp4')assert.equal(avBytes.subarray(4,8).toString(),'ftyp');
  else{assert.equal(ext,'.webm');assert.equal(avBytes.subarray(0,4).toString('hex'),'1a45dfa3');}
  const avQA=await evalJS(`(async()=>{
    const raw=Uint8Array.from(atob('`+avBytes.toString('base64')+`'),c=>c.charCodeAt(0));
    const context=new OfflineAudioContext(1,16000*16,16000);
    const decoded=await context.decodeAudioData(raw.buffer.slice(0));
    const channel=decoded.getChannelData(0), rate=decoded.sampleRate;
    const regions=[1,5,12].map(sec=>{
      let total=0,cross=0;const start=Math.round(sec*rate),end=start+rate;
      if(end>channel.length)throw Error('missing audio region '+sec);
      for(let i=start;i<end;i++){const v=channel[i];total+=v*v;if(i>start&&channel[i-1]<=0&&v>0)cross++;}
      return {rms:Math.sqrt(total/rate),hz:cross};
    });
    const video=document.createElement('video');video.muted=true;video.preload='auto';
    const url=URL.createObjectURL(new Blob([raw],{type:'`+(ext==='.mp4'?'video/mp4':'video/webm')+`'}));
    const wait=name=>new Promise((res,rej)=>{const t=setTimeout(()=>rej(Error('AV '+name+' timeout')),6000);video.addEventListener(name,()=>{clearTimeout(t);res();},{once:true});video.addEventListener('error',()=>{clearTimeout(t);rej(Error('AV video decode'));},{once:true});});
    try{const loaded=wait('loadeddata');video.src=url;await loaded;const colors=[];
      const canvas=document.createElement('canvas');canvas.width=1;canvas.height=1;const ctx=canvas.getContext('2d');
      for(const time of [1,5,12]){const seek=wait('seeked');video.currentTime=time;await seek;ctx.drawImage(video,0,0,1,1);colors.push(Array.from(ctx.getImageData(0,0,1,1).data).slice(0,3));}
      return {duration:decoded.duration,videoDuration:Number.isFinite(video.duration)?video.duration:null,width:video.videoWidth,height:video.videoHeight,regions,colors};
    }finally{video.removeAttribute('src');video.load();URL.revokeObjectURL(url);}
  })()`);
  assert.ok(Math.abs(avQA.duration-15)<0.5,JSON.stringify(avQA));
  if(avQA.videoDuration!==null)assert.ok(Math.abs(avQA.videoDuration-15)<0.5,JSON.stringify(avQA));
  assert.equal(avQA.width,960);assert.equal(avQA.height,540);
  for(let i=0;i<3;i++){
    assert.ok(avQA.regions[i].rms>0.03,JSON.stringify(avQA));
    assert.ok(Math.abs(avQA.regions[i].hz-[440,660,880][i])<30,JSON.stringify(avQA));
    assert.ok(avQA.colors[i][i]>Math.max(...avQA.colors[i].filter((_,j)=>i!==j))+50,JSON.stringify(avQA));
  }
  console.log('P14 AUDIO PASS: downloaded A/V decoded by Chrome, three matched tone/color regions '+JSON.stringify({file:path.basename(audioVideo),...avQA,bytes:avBytes.length}));
  console.log('P14 LOCAL AUDIO UI 2/2 PASS (synthetic signal only, no persona/provider)');
  // New origin, empty review project. Never reset existing project or production data.
  const reviewOrigin=origin.replace('127.0.0.1','localhost');
  await navigate(reviewOrigin+'/');await ready('검수 프로젝트 가져오기');
  const review={schema:'P14_REVIEW_PROJECT_V1',status:'REVIEW_ONLY',publicRelease:false,sourceKind:'GPT_IMAGE_NATIVE_GENERATED_SHEET_DERIVED',sourceSha256:'a'.repeat(64),aspectRatio:'16:9',totalDurationMs:15000,scenes:fixture.plan.map((p,i)=>({...p,sceneIndex:i,sha256:require('node:crypto').createHash('sha256').update(Buffer.from(fixture.images[i].split(',')[1],'base64')).digest('hex'),dataUrl:fixture.images[i]}))};
  const bad=JSON.parse(JSON.stringify(review));bad.scenes[2].sha256='0'.repeat(64);
  const badFile=path.join(root,'bad-review.json'),goodFile=path.join(root,'good-review.json');
  fs.writeFileSync(badFile,JSON.stringify(bad));fs.writeFileSync(goodFile,JSON.stringify(review));
  await evalJS('window.confirm=()=>true');
  await setFiles('input[data-p14-review-project="true"]',[badFile]);
  await until(()=>evalJS('document.body.textContent.includes("이미지 SHA 불일치")'),'review corrupted image blocked');
  await evalJS('Array.from(document.querySelectorAll("button")).find(b=>b.textContent.trim()==="닫기").click()');
  await ready('검수 프로젝트 가져오기');
  await setFiles('input[data-p14-review-project="true"]',[goodFile]);
  await until(()=>evalJS('(()=>{try{return JSON.parse(localStorage.getItem("animation_studio_frames")||"[]").filter(Boolean).length===3}catch{return false}})()'),'review project persists frames');
  assert.deepEqual(await evalJS('JSON.parse(localStorage.getItem("animation_studio_frames"))'),fixture.images);
  await until(()=>evalJS('JSON.parse(localStorage.getItem("animation_studio_frameDurations")||"[]").join(",")==="3000,7000,5000"'),'review duration');
  assert.equal(await evalJS('('+button('검수 프로젝트 가져오기')+').disabled'),true);
  await navigate(reviewOrigin+'/');await ready('결과 여러 개 자동 배치');
  await until(()=>evalJS('document.querySelectorAll("input[placeholder=\'제목...\']").length===3'),'review scene restoration');
  assert.equal(await evalJS('('+button('검수 프로젝트 가져오기')+').disabled'),true);
  console.log('P14 REVIEW PROJECT UI 3/3 PASS: corrupt reject, valid image/duration import, existing project protection after reload (fixture only)');

  // Real silent app exports, not a metadata-only dimension test. Fixture images only.
  for(const [resolution,width,height] of [[720,1280,720],[1080,1920,1080]]){
    await navigate(reviewOrigin+'/');await ready('결과 여러 개 자동 배치');
    await until(()=>evalJS('!!document.querySelector("button:has(svg.lucide-settings-2)")'),'resolution export settings');
    await click('button:has(svg.lucide-settings-2)');
    await ready('콘텐츠 내보내기');await evalJS(button('콘텐츠 내보내기')+'.click()');
    await until(()=>evalJS('!!document.querySelector("[data-p14-mp4-resolution]")'),'resolution selector');
    assert.equal(await evalJS('document.querySelector("[data-p14-mp4-resolution]").value'),'540');
    await evalJS('(()=>{const s=document.querySelector("[data-p14-mp4-resolution]");s.value='+JSON.stringify(String(resolution))+';s.dispatchEvent(new Event("change",{bubbles:true}));})()');
    await until(()=>evalJS('document.querySelector("[data-p14-mp4-resolution]").value==='+JSON.stringify(String(resolution))),'selected resolution');
    // Delete only prior fixture downloads inside this temporary test directory.
    for(const name of fs.readdirSync(dl))if(/^animation.*\.mp4$/.test(name))fs.unlinkSync(path.join(dl,name));
    await ready('MP4 동영상 다운로드');await evalJS(button('MP4 동영상 다운로드')+'.click()',true);
    let highFile;const deadline=Date.now()+120000;
    while(!highFile&&Date.now()<deadline){const name=fs.readdirSync(dl).find(x=>/^animation.*\.mp4$/.test(x));if(name)highFile=path.join(dl,name);else await sleep(250);}
    assert.ok(highFile,'high resolution MP4 download timeout '+resolution);
    const highBytes=fs.readFileSync(highFile);assert.equal(highBytes.subarray(4,8).toString(),'ftyp');
    const highQA=await evalJS('(async()=>{const v=document.createElement("video");v.muted=true;const url=URL.createObjectURL(new Blob([Uint8Array.from(atob('+JSON.stringify(highBytes.toString('base64'))+'),c=>c.charCodeAt(0))],{type:"video/mp4"}));try{await new Promise((r,j)=>{const timer=setTimeout(()=>j(Error("video metadata timeout")),10000);v.onloadeddata=()=>{clearTimeout(timer);r()};v.onerror=()=>{clearTimeout(timer);j(Error("video decode"))};v.src=url;});return {width:v.videoWidth,height:v.videoHeight,duration:v.duration}}finally{v.removeAttribute("src");v.load();URL.revokeObjectURL(url)}})()');
    assert.equal(highQA.width,width);assert.equal(highQA.height,height);assert.ok(Math.abs(highQA.duration-15)<0.15,JSON.stringify(highQA));
    console.log('P14 HIGH RESOLUTION MP4 PASS '+JSON.stringify({resolution,...highQA,bytes:highBytes.length}));
  }




 }finally{if(ws)ws.close();chrome.kill();server.close();if(vite)await vite.close();await sleep(200);try{fs.rmSync(root,{recursive:true,force:true});}catch{}}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
