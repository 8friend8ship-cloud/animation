'use strict';
const $=id=>document.getElementById(id);
let job=null,image=null,busy=false;
function status(s){$('status').textContent=s;}
function sync(){$('copy').disabled=!job||busy;$('save').disabled=!job||!image||busy;}
$('job').addEventListener('change',async()=>{
 job=null;$('prompt').value='';sync();
 try{
  const f=$('job').files[0];if(!f||f.size>1000000)throw Error('작업 JSON 선택/용량 확인');
  const j=JSON.parse(await f.text());
  if(j.schema!=='P14_USER_IMAGE_JOB_V1'||!/^([a-f0-9]{64})$/.test(j.sceneFingerprint)||!Number.isInteger(j.sceneIndex)||j.sceneIndex<0||!['16:9','9:16'].includes(j.aspectRatio)||typeof j.prompt!=='string'||!j.prompt.trim())throw Error('잘못된 장면 작업');
  job=j;$('prompt').value=j.prompt+'\nAspect ratio: '+j.aspectRatio;status('장면 '+(j.sceneIndex+1)+' 작업 확인. 이미지 생성은 사용자가 직접 진행합니다.');
 }catch(e){status(e.message);}sync();
});
$('image').addEventListener('change',()=>{image=$('image').files[0]||null;sync();});
$('copy').addEventListener('click',async()=>{try{await navigator.clipboard.writeText($('prompt').value);status('프롬프트 복사 완료');}catch(e){$('prompt').select();status('복사가 제한되었습니다. 선택된 프롬프트를 직접 복사하세요.');}});
$('save').addEventListener('click',async()=>{
 if(busy||!job||!image)return;busy=true;sync();
 const j=job,f=image;
 try{
  if(!['image/png','image/jpeg','image/webp'].includes(f.type)||!f.size||f.size>20000000)throw Error('PNG/JPEG/WebP, 최대 20MB');
  const bitmap=await createImageBitmap(f);
  try{if(bitmap.width*bitmap.height>40000000)throw Error('이미지 픽셀 제한 초과');}finally{bitmap.close();}
  const digest=await crypto.subtle.digest('SHA-256',await f.arrayBuffer());
  const sha256=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
  const dataUrl=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(f);});
  if(job!==j||image!==f)throw Error('작업 또는 이미지가 변경되었습니다.');
  const result={schema:'P14_USER_IMAGE_RESULT_V1',sceneFingerprint:j.sceneFingerprint,source:'USER_SELECTED_LOCAL_FILE',sha256,dataUrl};
  const url=URL.createObjectURL(new Blob([JSON.stringify(result)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='p14-image-result-'+(j.sceneIndex+1)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);status('결과 파일 저장을 요청했습니다. 애니메이션앱에서 가져오세요.');
 }catch(e){status(String(e.message||e));}finally{busy=false;sync();}
});