import registry from '../config/animation-style-unified-registry-v2.json';

export const styleCatalog = registry.styleFamilies.flatMap(f => f.styles.map(s => ({...s, family:f.family})));
export const styleIds = styleCatalog.map(s=>s.id);
export const styleById = new Map(styleCatalog.map(s=>[s.id,s]));
export const extraPrompts: Record<string,string> = {
 MOTION_COMIC:'Original sequential comic panels, readable composition, distinct action poses',
 WHITEBOARD_LIVE_DRAW:'Clean whiteboard line illustration, clear sequential diagram, white background',
 PHOTO_PARALLAX:'Layered photographic composition with separated foreground, middle ground and background',
 FLOW_CINEMATIC:'Cinematic photographic composition, coherent camera perspective and lighting',
 KINETIC_TEXT:'Clean visual backing for separately composited kinetic typography, generous safe space',
 NOTEBOOKLM_EDU:'Educational visual explanation with simple visual hierarchy and clear objects',
 PRESENTATION_PDF:'Minimal educational presentation illustration with safe space for separately rendered labels',
 DOCS_SHEETS_DATA:'Data explanation diagram with reserved space for separately rendered verified figures',
 COOKING_CHARACTER_REAL:'Photoreal cooking scene, consistent original character, realistic utensils and food',
 DAILY_MEDITATION_SITCOM:'Warm everyday original character scene, subtle comic reaction and consistent setting',
 INTERIOR_WALKTHROUGH:'Photoreal interior architectural perspective, consistent floor plan and materials',
 INTERIOR_STORE_SHOWCASE:'Photoreal retail interior, accurate layout and coherent materials',
 INTERIOR_DESIGN_TO_REALITY:'Architectural design visualization, consistent geometry and camera alignment',
 HYBRID_TIMELINE:'Coherent mixed-media illustration combining approved photographic and original graphic assets'
};
export type ScenePlan = {title:string; prompt:string; styleId:string; durationMs:number};
export function normalizeScenePlan(raw:unknown, expectedCount:number, audioMs?:number): ScenePlan[] {
 if (!Number.isInteger(expectedCount)||expectedCount<1||expectedCount>50||!Array.isArray(raw)||raw.length!==expectedCount) throw Error('장면 수 불일치');
 const rows=raw.map((r:any)=>{
   if (!r||typeof r.title!=='string'||!r.title.trim()||typeof r.prompt!=='string'||!r.prompt.trim()||!styleById.has(r.styleId)||!Number.isFinite(r.durationMs)||r.durationMs<=0) throw Error('장면 제목, 프롬프트, 스타일 또는 시간 오류');
   return {title:r.title.trim(),prompt:r.prompt.trim(),styleId:r.styleId as string,durationMs:Math.max(1,Math.round(r.durationMs))};
 });
 if(audioMs!==undefined){
   const total=Math.round(audioMs), sum=rows.reduce((a,r)=>a+r.durationMs,0);
   if(!Number.isFinite(total)||total<rows.length||Math.abs(sum-total)>Math.max(1000,total*.1)) throw Error('음성 시간 불일치');
   // Preserve relative semantic durations, correcting rounding only within bounded tolerance.
   let prev=0,acc=0;
   return rows.map((r,i)=>{acc+=r.durationMs;const end=i===rows.length-1?total:Math.round(acc/sum*total);const durationMs=end-prev;prev=end;if(durationMs<=0)throw Error('장면 시간 오류');return {...r,durationMs};});
 }
 return rows;
}
export async function sha256Bytes(bytes: ArrayBuffer):Promise<string>{
 const hash=await crypto.subtle.digest('SHA-256',bytes);
 return Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('');
}
export async function sceneFingerprint(scene: {title:string;prompt:string;styleId?:string}, index:number, ratio:string):Promise<string>{
 return sha256Bytes(new TextEncoder().encode(JSON.stringify([index,ratio,scene.title,scene.prompt,scene.styleId??''])).buffer as ArrayBuffer);
}
export async function readBridgeImage(raw:unknown, expected:string, ratio?:'16:9'|'9:16'):Promise<string>{
 const p=raw as any;
 if(!p||p.schema!=='P14_USER_IMAGE_RESULT_V1'||p.sceneFingerprint!==expected||p.source!=='USER_SELECTED_LOCAL_FILE'||typeof p.sha256!=='string'||typeof p.dataUrl!=='string')throw Error('이미지 요청 불일치');
 const m=/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(p.dataUrl);
 if(!m||m[2].length>28_000_000)throw Error('이미지 형식/용량 오류');
 const b=Uint8Array.from(atob(m[2]),c=>c.charCodeAt(0));
 if(!b.length||b.length>20_000_000||await sha256Bytes(b.buffer)!==p.sha256)throw Error('이미지 SHA 불일치');
 const bitmap=await createImageBitmap(new Blob([b],{type:m[1]}));
 try{if(bitmap.width<1||bitmap.height<1||bitmap.width*bitmap.height>40_000_000)throw Error('이미지 픽셀 오류');if(ratio&&!matchesImageRatio(bitmap.width,bitmap.height,ratio))throw Error('이미지 비율 불일치: 원본 비율을 확인하고 다시 선택하세요');}finally{bitmap.close();}
 return p.dataUrl;
}

export type ImageBridgeJob = {
 schema:'P14_USER_IMAGE_JOB_V2'; jobId:string; sceneFingerprint:string; sceneIndex:number;
 aspectRatio:'16:9'|'9:16'; prompt:string; styleId:string; status:'USER_ACTION_REQUIRED';
};
type ImageBridgeScene={title:string;prompt:string;styleId?:string};
type ImageBridgeSnapshot={sceneData:ImageBridgeScene[];frames:unknown[];aspectRatio:'16:9'|'9:16'};
const uuidPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export async function createImageJobs(snapshot:ImageBridgeSnapshot, stylePrompt:(id:string)=>string, newId:()=>string=()=>crypto.randomUUID()):Promise<ImageBridgeJob[]>{
 const jobs:ImageBridgeJob[]=[];
 for(let i=0;i<snapshot.sceneData.length;i++){
   const s=snapshot.sceneData[i];
   if(snapshot.frames[i]!==null||!s?.prompt?.trim()||!s.styleId||!styleById.has(s.styleId))continue;
   const id=newId();
   if(!uuidPattern.test(id)||jobs.some(j=>j.jobId===id))throw Error('작업 ID 오류');
   jobs.push({schema:'P14_USER_IMAGE_JOB_V2',jobId:id,sceneFingerprint:await sceneFingerprint(s,i,snapshot.aspectRatio),
      sceneIndex:i,aspectRatio:snapshot.aspectRatio,prompt:s.prompt+'\nStyle: '+stylePrompt(s.styleId),styleId:s.styleId,status:'USER_ACTION_REQUIRED'});
 }
 if(!jobs.length)throw Error('생성할 빈 장면 없음: 프롬프트와 스타일을 먼저 지정하세요');
 if(jobs.length>50)throw Error('장면 작업 수 제한 초과');
 return jobs;
}
// Validate every result before changing any frames. Never search by image order or active selection.
export async function resolveImageResults(raws:unknown[], pending:ReadonlyMap<string,ImageBridgeJob>, snapshot:ImageBridgeSnapshot):Promise<{index:number;jobId:string;image:string}[]>{
 if(!raws.length||raws.length>50)throw Error('결과 파일 수 오류');
 const seen=new Set<string>(),indices=new Set<number>(),out:{index:number;jobId:string;image:string}[]=[];
 for(const raw of raws){
   const p=raw as any;
   if(!p||p.schema!=='P14_USER_IMAGE_RESULT_V2'||typeof p.jobId!=='string'||!uuidPattern.test(p.jobId)||seen.has(p.jobId))throw Error('이미지 작업 ID 누락/중복');
   const job=pending.get(p.jobId);
   if(!job||job.sceneFingerprint!==p.sceneFingerprint||job.sceneIndex!==p.sceneIndex||job.aspectRatio!==snapshot.aspectRatio||indices.has(job.sceneIndex))throw Error('만료 또는 다른 작업 결과');
   const i=job.sceneIndex, scene=snapshot.sceneData[i];
   if(!scene||snapshot.frames[i]!==null||await sceneFingerprint(scene,i,snapshot.aspectRatio)!==job.sceneFingerprint)throw Error('장면 변경 또는 기존 프레임 보호');
   const image=await readBridgeImage({...p,schema:'P14_USER_IMAGE_RESULT_V1'},job.sceneFingerprint,job.aspectRatio);
   seen.add(p.jobId);indices.add(i);out.push({index:i,jobId:p.jobId,image});
 }
 return out;
}

export function matchesImageRatio(width:number,height:number,ratio:'16:9'|'9:16'):boolean{
 const expected=ratio==='16:9'?16/9:9/16;
 return Number.isInteger(width)&&Number.isInteger(height)&&width>0&&height>0&&Math.abs(width/height/expected-1)<=0.02;
}
export const P14_PENDING_KEY='animation_studio_p14_pending_jobs_v2';
export function parsePendingImageJobs(raw:string|null):Map<string,ImageBridgeJob>{
 const out=new Map<string,ImageBridgeJob>();
 if(!raw)return out;
 if(raw.length>1_000_000)throw Error('저장 작업 크기 초과');
 const data=JSON.parse(raw);
 if(data?.schema!=='P14_USER_IMAGE_BATCH_V2'||!Array.isArray(data.jobs)||data.jobs.length>50)throw Error('저장 작업 형식 오류');
 const indices=new Set<number>();
 for(const j of data.jobs){
   if(!j||j.schema!=='P14_USER_IMAGE_JOB_V2'||typeof j.jobId!=='string'||!uuidPattern.test(j.jobId)||typeof j.sceneFingerprint!=='string'||!(/^[a-f0-9]{64}$/.test(j.sceneFingerprint))||!Number.isInteger(j.sceneIndex)||j.sceneIndex<0||j.sceneIndex>=50||!['16:9','9:16'].includes(j.aspectRatio)||typeof j.prompt!=='string'||!j.prompt.trim()||!styleById.has(j.styleId)||j.status!=='USER_ACTION_REQUIRED'||out.has(j.jobId)||indices.has(j.sceneIndex))throw Error('저장 작업 ID 또는 장면 오류');
   out.set(j.jobId,j);indices.add(j.sceneIndex);
 }
 return out;
}
export function serializePendingImageJobs(jobs:Iterable<ImageBridgeJob>):string{
 const value=JSON.stringify({schema:'P14_USER_IMAGE_BATCH_V2',jobs:[...jobs]});
 parsePendingImageJobs(value);
 return value;
}

/** User-selected review bundle, not a provider receipt or production approval. */
export async function readReviewProject(raw:unknown):Promise<{plan:ScenePlan[];frames:string[];aspectRatio:'16:9'|'9:16';sourceSha256:string}>{
 const p=raw as any;
 const hex=(x:unknown)=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
 if(!p||p.schema!=='P14_REVIEW_PROJECT_V1'||p.status!=='REVIEW_ONLY'||p.publicRelease!==false||p.sourceKind!=='GPT_IMAGE_NATIVE_GENERATED_SHEET_DERIVED'||!hex(p.sourceSha256)||!['16:9','9:16'].includes(p.aspectRatio)||!Array.isArray(p.scenes)||p.scenes.length<1||p.scenes.length>50)throw Error('검수 프로젝트 형식 또는 승인 상태 오류');
 const plan=normalizeScenePlan(p.scenes,p.scenes.length);
 if(!Number.isSafeInteger(p.totalDurationMs)||p.totalDurationMs>300000||plan.reduce((n,r)=>n+r.durationMs,0)!==p.totalDurationMs)throw Error('검수 프로젝트 시간 불일치');
 const snapshot={sceneData:plan,frames:plan.map(()=>null),aspectRatio:p.aspectRatio as '16:9'|'9:16'};
 const jobs=await createImageJobs(snapshot,id=>id);
 const pending=new Map(jobs.map(j=>[j.jobId,j]));
 const hashes=new Set<string>();let size=0;
 const receipts=jobs.map((j,i)=>{
   const row=p.scenes[i];
   if(row.sceneIndex!==i||!hex(row.sha256)||hashes.has(row.sha256)||typeof row.dataUrl!=='string')throw Error('검수 이미지 순서 또는 SHA 오류');
   hashes.add(row.sha256);size+=row.dataUrl.length;if(size>24_000_000)throw Error('검수 프로젝트 이미지 용량 초과');
   return {schema:'P14_USER_IMAGE_RESULT_V2',jobId:j.jobId,sceneIndex:i,sceneFingerprint:j.sceneFingerprint,source:'USER_SELECTED_LOCAL_FILE',sha256:row.sha256,dataUrl:row.dataUrl};
 });
 const results=await resolveImageResults(receipts,pending,snapshot);
 const frames=Array<string>(plan.length);for(const r of results)frames[r.index]=r.image;
 return {plan,frames,aspectRatio:snapshot.aspectRatio,sourceSha256:p.sourceSha256};
}
