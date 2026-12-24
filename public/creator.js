'use strict';
const el=id=>document.getElementById(id), canvas=el('screen'),ctx=canvas.getContext('2d');
const hostApp='Content OS';
const names={vtube:'V-tube',animation:'Animation',creator:'Content OS'};
const preferred='animation';
const target=new URLSearchParams(location.search).get('tool')||preferred;
const tool=hostApp==='Content OS'&&Object.hasOwn(names,target)?target:'creator';
const draftKey=tool===preferred?'creator':tool==='creator'?'reference':tool;
const app=el('app').textContent=tool==='creator'?hostApp:names[tool];
if(hostApp==='Content OS'){
 el('tools').hidden=false;
 if(tool!=='creator')el(tool).hidden=true;
}
const say=s=>el('status').textContent=s;
let pack,photo,busy=false,dirty=false;
const str=(v,n)=>typeof v==='string'&&v.length<=n;
const modes=['portrait','wide','motion'];
const captions=[0,1,2,3].map(i=>{
 const l=document.createElement('label'),t=document.createElement('input');
 l.textContent='장면 '+(i+1)+' 자막';t.maxLength=100;l.append(t);el('cuts').append(l);
 t.oninput=()=>{el('seek').value=String(i*250+120);draw()};return t;
});
const local=el('autosave');
let stamp=0,serial=0,blocked=false,queue=Promise.resolve();
const database=new Promise((ok,no)=>{
 const r=indexedDB.open('Johnson.Workspace.v2',1);
 r.onupgradeneeded=()=>r.result.createObjectStore('drafts');
 r.onsuccess=()=>ok(r.result);r.onerror=r.onblocked=()=>no(Error());
});
const main=tool==='vtube', styleOnly=tool==='animation';
el('heading').textContent=main?'브이튜브 · 영상 제작':styleOnly?'애니메이션 · 스타일 연출':'존슨 영상 편집실';
el('direct').hidden=!main;
if(main)el('save').textContent='최종 존슨 저장';
if(styleOnly){
 for(const id of ['save','movie','studio','mode','seconds','personaId','voiceId','script','cuts'])el(id).hidden=true;
 for(const id of ['mode','seconds','personaId','voiceId','script'])el(id).parentElement.hidden=true;
 el('vtube').textContent='연출 적용 후 브이튜브 복귀';
}
if(!main)el('animation').hidden=true;
el('studio').hidden=true;
if(!styleOnly)el('look').disabled=true;
el('brief').hidden=!main;
el('look').onchange=()=>draw();
function fresh(topic,body=''){
 const story=['도입','목표','계기','시도','근거','전환','행동','결과'].map((x,i)=>[x,i?'':topic]);
 const storyboard=['도입','전개','비교','마무리'].map((slot,i)=>({slot,visual:'',camera:'',framing:'',message:'',subtitle:i?'':topic}));
 return {schema:'ContentOS.Johnson/2',topic,seed:'LOCAL',format:'쇼츠',audience:'',story,storyboard,action:'',checks:[],
 thumbnail:{caption:topic.slice(0,24),style:'질문형',left:'',right:''},editor:{body,query:topic,goal:'',proof:'',outcome:'',position:50,photo:''},
 bridge:{id:crypto.randomUUID(),revision:1,from:'V-tube',mode:'portrait',seconds:30,history:[]}};
}
el('create').onclick=async()=>{
 const topic=el('topic').value.trim();
 if(!topic)return say('새 영상 제목을 입력하세요.');
 if(dirty||busy)return say('저장 상태를 먼저 확인하세요.');
 if(pack&&!confirm('현재 편집을 교체할까요? 미완성 작업은 먼저 파일로 저장하세요.'))return;
 await openPack(new Blob([JSON.stringify(fresh(topic))]),false);
};
async function masters(){
 const db=await database;
 return new Promise((ok,no)=>{
 const req=db.transaction('drafts').objectStore('drafts').getAll(IDBKeyRange.bound('master:','master:~'));
 req.onsuccess=()=>ok(req.result);req.onerror=()=>no(Error());
 });
}
async function list(){
 if(!main)return;
 const menu=el('library');
 menu.length=1;
 for(const {pack:p} of await masters())menu.add(new Option(p.topic+' · v'+p.bridge.revision,p.bridge.id));
}
el('library').onchange=async e=>{
 const id=e.target.value;e.target.value='';
 if(!id||dirty||busy)return;
 const row=(await masters()).find(x=>x.pack.bridge.id===id);
 if(row&&(!pack||confirm('선택한 최종본으로 편집을 이어갈까요?')))await openPack(new Blob([JSON.stringify(row.pack)]),false);
};
el('brief').onclick=()=>{
 if(!valid())return say('길이와 ID를 확인하세요.');
 const v=snapshot(false);
 const notes=[v.topic,'프로젝트 '+v.bridge.id+' · v'+v.bridge.revision,
 '아래 원고와 장면별 연출을 검토하고 수정안을 텍스트로 제안해 주세요.',v.editor.body,
 ...v.storyboard.map((x,i)=>[i+1,x.subtitle,x.visual].join(' · '))].join('\n\n');
 download(new Blob([notes],{type:'text/plain;charset=utf-8'}),'VTube-'+v.bridge.id+'.txt');
};
function jobFor(v){
 const b=v.bridge;
 return {job_id:'VTUBE-'+b.id+'-r'+b.revision,project_id:b.id,version:'v1.0-20260912',source_id:v.seed,language:'ko',
 voice_id:b.voiceId||null,persona_id:b.personaId||null,output_format:'webm',status:'DRAFT',api_allowed:false,
 consistency_lock:{character:true,space:true,camera:true,object:true,style:true,voice:true},
 bridges:["VIDEO_PACK","IMAGE_PACK","PERSONA_PACK","MOTION_PACK","VOICE_PACK","LANGUAGE_PACK","FLOW_PACK","VEO_PACK","NOTEBOOKLM_PACK","SEARCH_PACK","LEARNING_PACK","TEMPLATE_PACK","SEED_PACK","SHOPPING_PACK","DATA_PACK","PUBLISH_PACK","WORKFLOW_PACK","WORKFLOW_MAP_PACK","MCP_PACK","GEMINI_PACK"],
 scene_plan:v.storyboard.map((s,i)=>({scene_id:'SCENE_00'+(i+1),subtitle:s.subtitle,visual:s.visual,style:v.look,engine_strategy:'local_canvas',asset_ids:[b.personaId,b.voiceId].filter(Boolean),qc_status:'PENDING'})),
 receipt:{receipt:'PENDING',qc_result:'PENDING',api_usage:{},output_video_id:null,publish_target:null}};
}

function store(v,final=false){

 const seq=++serial;
 dirty=true;local.textContent='저장 중…';
 queue=queue.then(async()=>{
  if(blocked)throw Error();
  const db=await database;
  await new Promise((ok,no)=>{
   const tx=db.transaction('drafts','readwrite'),s=tx.objectStore('drafts'),r=s.get(draftKey);
   tx.oncomplete=()=>{stamp++;ok()};tx.onabort=()=>no(Error());
   r.onsuccess=()=>{
    if((r.result?.stamp||0)!==stamp){tx.abort();return}
    if(final){
     const key='master:'+v.bridge.id,old=s.get(key);
     old.onsuccess=()=>{
      if(old.result?.pack.bridge.revision>=v.bridge.revision){tx.abort();return}
      s.put({pack:v},key);
     };
    }
    if(main&&!v)s.delete(IDBKeyRange.bound('master:','master:~'));
    s.put({stamp:stamp+1,pack:v},draftKey);
   };
  });
  if(serial===seq){dirty=false;local.textContent='이 기기에 자동 저장됨'}
 }).catch(()=>{blocked=true;local.textContent='다른 탭의 변경 또는 저장 공간 문제로 자동 저장이 중단됐습니다. JSON으로 저장하세요.'});
 return queue;
}
function validID(x){return typeof x==='string'&&/^[a-zA-Z0-9_.:-]{1,100}$/.test(x)}
function valid(){
 if(!el('seconds').value||!el('seconds').checkValidity())return false;
 return ['voiceId','personaId'].every(k=>!el(k).value||validID(el(k).value));
}
function snapshot(advance){
 const b=pack.bridge;
 const history=b?.history||[];
 const {pack_job,finalOwner,...data}=pack;
 return {...data,look:el('look').value,editor:{...pack.editor,body:el('script').value},
  storyboard:pack.storyboard.map((x,i)=>({...x,subtitle:captions[i].value})),
  bridge:{mix:b.mix,id:b.id,revision:b.revision+(advance?1:0),mode:el('mode').value,seconds:+el('seconds').value,
   from:advance?app:b.from,voiceId:el('voiceId').value||undefined,personaId:el('personaId').value||undefined,
   history:advance&&b.revision?[...history,{revision:b.revision,from:b.from}].slice(-50):history}};
}
el('edit').oninput=e=>{
 if(e.target===el('seek')||!pack)return;
 if(!valid()){serial++;dirty=true;local.textContent='길이 또는 ID를 확인하세요. ID는 영문·숫자·점·하이픈·밑줄·콜론만 허용됩니다.';return}
 store(snapshot(false))
};
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
window.onbeforeunload=e=>{if(dirty||busy){e.preventDefault();e.returnValue=''}};
el('file').onchange=async e=>{
 const file=e.target.files[0];e.target.value='';
 if(!file||busy||pack&&!confirm('현재 편집을 닫고 다른 파일을 열까요?'))return;
 await openPack(file,false);
};
async function openPack(file,resume,prior=pack){
 el('controls').disabled=true;
 try{
  if(file.size>(main?64000000:4500000))throw Error();
  const input=JSON.parse(await file.text());if(file.size>4500000&&(input.schema||input.johnson))throw Error();
  let v=input.schema?input:input.johnson;
  if(!v&&main&&input.sourceVideo&&Array.isArray(input.brief?.fullScript)){
   const parts=input.brief.fullScript;
   if(!parts.every(x=>typeof x.script==='string'))throw Error();
   v=fresh(input.projectName||input.sourceVideo.title,parts.map(x=>x.script).join('\n'));
   parts.slice(0,4).forEach((x,i)=>v.storyboard[i].subtitle=x.script.slice(0,100));
   if(input.contentFormat==='long'){v.format='롱폼';v.bridge.mode='wide'}
   v.sourceProjectId=String(input.id||'').slice(0,100);
  }
  const d=v.editor,b=v.bridge;
  if(v.schema!=='ContentOS.Johnson/2'||!/^S-COS\d{3,5}$|^LOCAL$/.test(v.seed)||
   !['쇼츠','롱폼','블로그'].includes(v.format)||!str(v.topic,100)||!str(v.audience,80)||
   !str(d.body,20000)||!str(d.query,100)||![d.goal,d.proof,d.outcome].every(x=>str(x,300))||
   !str(d.photo,4000000)||!str(v.thumbnail.caption,80)||!['질문형','비교형'].includes(v.thumbnail.style)||
   !Array.isArray(v.story)||v.story.length!==8||!Array.isArray(v.storyboard)||v.storyboard.length!==4||
   !v.storyboard.every(x=>str(x.subtitle,100))||b!==undefined&&(!modes.includes(b.mode)||!Number.isInteger(b.seconds)||b.seconds<8||b.seconds>480||!Number.isSafeInteger(b.revision)||b.revision<(resume?0:1)||b.revision>=Number.MAX_SAFE_INTEGER-1||!validID(b.id)||!str(b.from,64)||
     ![b.voiceId,b.personaId].every(x=>x===undefined||validID(x))||
     b.history!==undefined&&(!Array.isArray(b.history)||b.history.length>50||!b.history.every(x=>x.revision>0&&Number.isSafeInteger(x.revision)&&x.revision<b.revision&&str(x.from,64)))))throw Error();
  let img=null;
  if(d.photo){
   if(!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(d.photo))throw Error();
   img=new Image();img.src=d.photo;await img.decode();if(img.width>1600||img.height>1600)throw Error();
  }
  if(!resume&&prior&&prior.bridge.id===b?.id&&prior.bridge.revision>b.revision){
   if(!confirm('이전 수정본을 여시겠습니까?'))return;
   Object.assign(b,{revision:prior.bridge.revision,history:prior.bridge.history,from:prior.bridge.from});
  }
  v.bridge=b||{id:crypto.randomUUID(),revision:0,from:app,mode:v.format==='롱폼'?'wide':'portrait',seconds:30};
  el('look').value=['base','warm','mono'].includes(v.look)?v.look:'base';
  pack=v;photo=img;previewMaster(v);dirty=false;
  for(const key of ['voiceId','personaId'])el(key).value=b?.[key]||'';
  el('title').textContent=v.topic+' · '+v.seed+' · 수정 '+(b?.revision||0);
  el('script').value=d.body;el('mode').value=b?.mode||(v.format==='롱폼'?'wide':'portrait');
  el('seconds').value=b?.seconds||30;
  captions.forEach((t,i)=>t.value=v.storyboard[i].subtitle);
  el('edit').hidden=false;el('seek').value='0';draw();say(resume?'마지막 편집을 복원했습니다.':'기획을 불러왔습니다.');
  if(!resume)await store(v);
  else local.textContent='이 기기에 자동 저장됨';
  return true;
 }catch{say('파일을 읽을 수 없습니다. 기존 작업은 유지됩니다.')}
 finally{el('controls').disabled=false}
};
function draw(t=Number(el('seek').value)/1000){
 if(!pack)return;
 const mode=el('mode').value,wide=mode==='wide',w=wide?1280:720,h=wide?720:1280;
 if(canvas.width!==w){canvas.width=w;canvas.height=h}
 const c=ctx,i=Math.min(3,Math.floor(t*4)),u=t*4-i,m=mode==='motion';
 const look=el('look').value;
 c.filter=look==='mono'?'grayscale(1)':look==='warm'?'sepia(.65)':'none';
 c.fillStyle='#0b1929';c.fillRect(0,0,w,h);
 const accent=['#72efce','#ffce76','#95caff','#f4ad9e'][i];
 if(photo){
  const k=Math.max(w/photo.width,h/photo.height)*(1+.08*u);
  c.drawImage(photo,(w-photo.width*k)/2,(h-photo.height*k)/2,photo.width*k,photo.height*k);
  const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'#071525ed');g.addColorStop(.4,'#07152545');g.addColorStop(1,'#071525fa');c.fillStyle=g;c.fillRect(0,0,w,h);
 }else{
  c.save();c.translate(w/2,h*.385);const scale=(wide?.82:1)*(1+.05*u);c.scale(scale,scale);
  c.rotate((m?.14:.035)*(u-.5));c.fillStyle='#1f354c';c.fillRect(-243,-151,486,302);
  c.fillStyle='#eaf4ff';c.fillRect(-223,-165,446,300);
  for(let j=0;j<4;j++){c.fillStyle=j===i?'#16695e':'#a5b6c7';c.fillRect(-180,-115+j*63,265,22);
   c.strokeStyle='#295268';c.lineWidth=5;c.strokeRect(121,-121+j*63,33,33);
   if(j<i||j===i&&u>.2){c.beginPath();c.moveTo(126,-104+j*63);c.lineTo(138,-92+j*63);c.lineTo(165,-130+j*63);c.stroke()}}
  c.restore();
 }
 c.fillStyle=accent;c.font='bold 28px sans-serif';c.fillText('0'+(i+1)+'   /   04     '+pack.topic,44,62,w-88);
 const lines=[];let line='';c.font='bold 52px sans-serif';
 for(const ch of captions[i].value){if(c.measureText(line+ch).width>w-94){lines.push(line);line=''}line+=ch}lines.push(line);
 const step=Math.min(68,(h*.39)/lines.length);
 c.font='bold '+Math.min(52,step*.81)+'px sans-serif';
 c.fillStyle='#081524e6';c.fillRect(0,h-105-step*lines.length,w,step*lines.length+105);
 c.fillStyle='white';lines.forEach((s,j)=>c.fillText(s,44,h-82-step*(lines.length-j-1),w-88));
 c.fillStyle=accent;c.fillRect(0,h-12,w*t,12);
}
el('seek').oninput=el('mode').onchange=()=>draw();
function download(blob,name){
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
async function commit(destination){
 if(!valid())return say('길이 또는 식별자 형식을 확인하세요.');
 const next=snapshot(true);
 if(main&&!destination){next.finalOwner='V-tube';next.pack_job=jobFor(next)}
 delete next.parentStamp;
 if(main&&destination==='animation'){
  el('controls').disabled=true;await queue;el('controls').disabled=false;
  next.parentStamp=stamp+1;
 }
 if(styleOnly&&pack.parentStamp!==undefined)next.parentStamp=pack.parentStamp;
 const raw=JSON.stringify(next),file=new Blob([raw],{type:'application/json'});
 if(file.size>4500000)return say('파일이 큽니다. 사진 크기를 줄여 주세요.');
 
 pack=next;el('controls').disabled=true;
 el('title').textContent=pack.topic+' · '+pack.seed+' · 수정 '+next.bridge.revision;
 await store(next,main&&!destination);el('controls').disabled=false;
 if(!destination){
  download(file,(main?'VTube-':'Creator-')+next.bridge.id+'-v'+next.bridge.revision+'.johnson.json');
  if(blocked)return say('기기 저장 충돌 · 파일 사본만 저장했습니다.');
  await list();
 }
 if(!destination){dirty=false;return say('저장한 파일을 다른 기기에서 불러올 수 있습니다.')}
 if(blocked)return;
 try{
  sessionStorage.setItem('cos:send:'+destination,raw);
  location.assign(destination==='studio'?'/#return-project':'/creator.html?tool='+destination+'#receive');
 }catch{say('전달 공간이 부족합니다. 파일로 저장해 주세요.')}
}
el('save').onclick=()=>commit();
for(const name of ['vtube','animation','studio'])el(name).onclick=()=>commit(name);
el('erase').onclick=async()=>{
 if(!confirm('이 편집실의 기기 저장본을 지울까요? 저장한 JSON 파일은 유지됩니다.'))return;
 if(main&&!confirm('이 기기의 브이튜브 최종본도 모두 삭제합니다. 계속할까요?'))return;
 await store(null);if(!blocked){dirty=false;location.reload()}
};
(async()=>{
 el('controls').disabled=true;
 let previous=null;
 try{
  const db=await database;
  const row=await new Promise((ok,no)=>{const r=db.transaction('drafts').objectStore('drafts').get(draftKey);r.onsuccess=()=>ok(r.result);r.onerror=no});
  stamp=row?.stamp||0;previous=row?.pack;await list();
 }catch{blocked=true;local.textContent='자동 저장을 사용할 수 없습니다. JSON으로 저장하세요.'}
 try{
  const key='cos:send:'+tool,raw=hostApp==='Content OS'&&location.hash==='#receive'&&sessionStorage.getItem(key);
  if(raw){
   let payload=raw;
   const incoming=JSON.parse(raw);
   if(main&&incoming.bridge?.from==='Animation'&&incoming.parentStamp!==undefined){
    if(incoming.parentStamp!==stamp||previous?.bridge.id!==incoming.bridge.id){
     if(previous)await openPack(new Blob([JSON.stringify(previous)]),true);
     say('브이튜브 원본이 변경되어 연출 병합을 중단했습니다. 최신본에서 다시 연출하세요.');return;
    }
    payload=JSON.stringify({...previous,look:incoming.look,bridge:{...previous.bridge,revision:incoming.bridge.revision,history:incoming.bridge.history,from:'Animation'}});
   }
   const accepted=await openPack(new Blob([payload]),false,previous);
   if(!accepted&&previous){await openPack(new Blob([JSON.stringify(previous)]),true);say('전달을 취소했거나 파일을 읽지 못해 기존 작업을 유지했습니다.')}
   if(accepted&&!blocked){sessionStorage.removeItem(key);history.replaceState(null,'',location.pathname+location.search)}
  }else if(previous)await openPack(new Blob([JSON.stringify(previous)]),true);
 }finally{el('controls').disabled=false}
})();
el('stop').onclick=()=>window.speechSynthesis?.cancel();
el('listen').onclick=()=>{
 const s=window.speechSynthesis,v=s?.getVoices().find(x=>x.localService&&/^ko/i.test(x.lang));
 if(!v)return say('사용 가능한 한국어 기기 음성이 없습니다.');
 s.cancel();const a=new SpeechSynthesisUtterance((el('script').value||captions.map(x=>x.value).join('. ')).slice(0,200));a.voice=v;a.lang=v.lang;s.speak(a);
};
el('movie').onclick=()=>{
 if(busy||!el('seconds').value||!el('seconds').reportValidity())return;
 let stream,rec,frame,failed=false;
 const finish=()=>{cancelAnimationFrame(frame);stream?.getTracks().forEach(t=>t.stop());busy=false;el('controls').disabled=false};
 const fail=()=>{failed=true;finish();say('녹화를 완료하지 못했습니다. Chrome에서 탭을 유지해 주세요.')};
 try{
  draw(0);stream=canvas.captureStream(24);rec=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8',videoBitsPerSecond:2400000});
  const buffers=[],ms=Number(el('seconds').value)*1000;busy=true;el('controls').disabled=true;
  rec.ondataavailable=e=>{if(e.data.size)buffers.push(e.data)};
  rec.onerror=fail;rec.onstop=()=>{finish();if(failed||!buffers.length)return fail();download(new Blob(buffers,{type:'video/webm'}),'Creator-'+pack.seed+'.webm');say('무음 영상 다운로드를 시작했습니다.')};
  rec.start(1000);const start=performance.now();
  function tick(){const p=Math.min(1,(performance.now()-start)/ms);draw(p);say('녹화 중 '+Math.floor(100*p)+'%');if(p>=1)rec.stop();else frame=requestAnimationFrame(tick)}
  tick();
 }catch{fail()}
};

// A private, device-only script catalogue. Never include a user's source data in this bundle.
if(main){
 const key='private-index:1', menu=el('sources');
 let rows=[];
 const update=()=>{
  menu.length=1;
  rows.forEach((p,i)=>menu.add(new Option((p.segments?'':'[도입만] ')+p.title,String(i))));
  menu.options[0].textContent=rows.length?'원장 '+rows.length+'개 · 프로젝트 선택':'연결한 원장이 없습니다';
 };
 const ready=database.then(db=>new Promise((ok,no)=>{
  const req=db.transaction('drafts').objectStore('drafts').get(key);
  req.onsuccess=()=>{rows=req.result||[];update();ok()};req.onerror=()=>no(Error());
 })).catch(()=>say('원장 복원 실패 · 파일을 다시 연결하세요.'));
 async function replace(next){
  await ready;
  const db=await database;
  await new Promise((ok,no)=>{
   const tx=db.transaction('drafts','readwrite'),s=tx.objectStore('drafts');
   tx.oncomplete=ok;tx.onabort=()=>no(Error());
   if(next.length)s.put(next,key);else s.delete(key);
  });
  rows=next;update();
 }
 el('indexFile').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';if(!file)return;
  try{
   if(file.size>12000000)throw Error();
   const index=JSON.parse(await file.text()),a=index.projects;
   if(index.schema!=='VTube.PrivateIndex/1'||!Array.isArray(a)||!a.length||a.length>5000||
     !a.every(p=>str(p.title,500)&&p.title.trim()&&str(p.body,20000)&&str(p.id,150)&&p.id&&Number.isSafeInteger(p.segments)&&p.segments>=0&&typeof p.hash==='string'&&/^[a-f0-9]{64}$/.test(p.hash))||
     new Set(a.map(p=>p.id)).size!==a.length)throw Error();
   await ready;
   if(rows.length&&!confirm('이 기기의 원장 목록을 교체할까요? 기존 최종본은 유지됩니다.'))return;
   await replace(a);say(a.length+'개 연결 · 원고와 원본 식별자만 이 기기에 저장했습니다.');
  }catch{say('원장 형식이나 기기 저장 공간을 확인하세요.')}
 };
 menu.onchange=async()=>{
  const p=rows[Number(menu.value)];if(!menu.value||!p||busy||dirty)return;
  menu.value='';
  if(pack&&!confirm('현재 편집을 닫고 원장에서 새 편집본을 만들까요?'))return;
  const v=fresh(p.title.slice(0,100),p.body);
  v.sourceProjectId=p.id;v.sourceSHA256=p.hash;v.sourceTitle=p.title;
  if(p.format==='long'){v.format='롱폼';v.bridge.mode='wide'}
  if(await openPack(new Blob([JSON.stringify(v)]),false))say(p.segments?'원고 연결 완료 · 원본 미디어는 별도 보관됩니다.':'도입부만 있는 원본입니다. 본문을 작성해 주세요.');
 };
 el('detach').onclick=async()=>{
  if(confirm('이 기기에 연결한 원장 목록을 지울까요?'))try{await replace([]);say('원장 연결을 해제했습니다.')}catch{say('원장 연결 해제 실패')}
 };
}

let masterUrl='',masterSeq=0;
async function previewMaster(v){
 const sequence=++masterSeq;
 const panel=el('masterPanel'),video=el('masterVideo');
 panel.hidden=true;video.pause();video.removeAttribute('src');video.load();
 if(masterUrl){URL.revokeObjectURL(masterUrl);masterUrl=''}
 const media=v.renderMaster;
 if(!main||!media||media.mime!=='video/mp4'||typeof media.data!=='string')return;
 try{
  const bytes=Uint8Array.from(atob(media.data),x=>x.charCodeAt(0));
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
  if(sequence!==masterSeq)return;
  if(hash!==media.sha256||String.fromCharCode(...bytes.slice(4,8))!=='ftyp')throw Error();
  masterUrl=URL.createObjectURL(new Blob([bytes],{type:'video/mp4'}));
  video.src=masterUrl;el('masterDownload').href=masterUrl;panel.hidden=false;
 }catch{if(sequence===masterSeq)say('원본 영상 무결성을 확인할 수 없습니다.')}
}
