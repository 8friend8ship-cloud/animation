'use strict';
const $=id=>document.getElementById(id);
let jobs=[],job=null,image=null,busy=false,loadEpoch=0;
function status(s){$('status').textContent=s;}
function sync(){$('copy').disabled=!job||busy;$('save').disabled=!job||!image||busy;$('scene').disabled=!jobs.length||busy;}
function selectJob(){
 job=jobs.find(j=>j.jobId===$('scene').value)||null;
 image=null;$('image').value='';
 $('prompt').value=job?job.prompt+'\nAspect ratio: '+job.aspectRatio:'';
 if(job)status('장면 '+(job.sceneIndex+1)+' 선택. 이미지 파일을 직접 선택하세요.');
 sync();
}
$('job').addEventListener('change',async()=>{
 const epoch=++loadEpoch;
 jobs=[];job=null;image=null;$('scene').replaceChildren();$('image').value='';$('prompt').value='';sync();
 try{
  const f=$('job').files[0];if(!f||f.size>1000000)throw Error('작업 JSON 선택/용량 확인');
  const batch=JSON.parse(await f.text());
  if(epoch!==loadEpoch)return;
  if(batch.schema!=='P14_USER_IMAGE_BATCH_V2'||!Array.isArray(batch.jobs)||!batch.jobs.length||batch.jobs.length>50)throw Error('V2 작업 목록 필요');
  const ids=new Set(),indices=new Set();
  for(const j of batch.jobs){
   if(!j||j.schema!=='P14_USER_IMAGE_JOB_V2'||!(/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(j.jobId))||!(/^[a-f0-9]{64}$/.test(j.sceneFingerprint))||!Number.isInteger(j.sceneIndex)||j.sceneIndex<0||!['16:9','9:16'].includes(j.aspectRatio)||typeof j.prompt!=='string'||!j.prompt.trim()||ids.has(j.jobId)||indices.has(j.sceneIndex))throw Error('작업 ID 또는 장면 중복/오류');
   ids.add(j.jobId);indices.add(j.sceneIndex);
  }
  jobs=batch.jobs;
  for(const j of jobs){const o=document.createElement('option');o.value=j.jobId;o.textContent='장면 '+(j.sceneIndex+1)+' · '+j.styleId;$('scene').appendChild(o);}
  selectJob();
 }catch(e){if(epoch===loadEpoch)status(e.message);}sync();
});
$('scene').addEventListener('change',selectJob);
$('image').addEventListener('change',()=>{image=$('image').files[0]||null;sync();});
$('copy').addEventListener('click',async()=>{try{await navigator.clipboard.writeText($('prompt').value);status('프롬프트 복사 완료');}catch(e){$('prompt').select();status('복사가 제한되었습니다. 선택된 프롬프트를 직접 복사하세요.');}});
$('save').addEventListener('click',async()=>{
 if(busy||!job||!image)return;busy=true;sync();
 const j=job,f=image;
 try{
  if(!['image/png','image/jpeg','image/webp'].includes(f.type)||!f.size||f.size>20000000)throw Error('PNG/JPEG/WebP, 최대 20MB');
  const bitmap=await createImageBitmap(f);
  try{if(bitmap.width<1||bitmap.height<1||bitmap.width*bitmap.height>40000000)throw Error('이미지 픽셀 제한 초과');const expected=j.aspectRatio==='16:9'?16/9:9/16;if(Math.abs(bitmap.width/bitmap.height/expected-1)>0.02)throw Error('이미지 비율 불일치: '+j.aspectRatio+' 원본을 선택하세요');}finally{bitmap.close();}
  const digest=await crypto.subtle.digest('SHA-256',await f.arrayBuffer());
  const sha256=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
  const dataUrl=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(f);});
  if(job!==j||image!==f)throw Error('작업 또는 이미지가 변경되었습니다.');
  const result={schema:'P14_USER_IMAGE_RESULT_V2',jobId:j.jobId,sceneFingerprint:j.sceneFingerprint,sceneIndex:j.sceneIndex,source:'USER_SELECTED_LOCAL_FILE',sha256,dataUrl};
  const url=URL.createObjectURL(new Blob([JSON.stringify(result)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='p14-image-result-'+(j.sceneIndex+1)+'-'+j.jobId+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);status('결과 파일 저장 요청. 다른 장면을 선택하거나 앱에서 가져오세요.');
 }catch(e){status(String(e.message||e));}finally{busy=false;sync();}
});