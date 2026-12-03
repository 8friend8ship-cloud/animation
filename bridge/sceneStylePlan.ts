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
export async function readBridgeImage(raw:unknown, expected:string):Promise<string>{
 const p=raw as any;
 if(!p||p.schema!=='P14_USER_IMAGE_RESULT_V1'||p.sceneFingerprint!==expected||p.source!=='USER_SELECTED_LOCAL_FILE'||typeof p.sha256!=='string'||typeof p.dataUrl!=='string')throw Error('이미지 요청 불일치');
 const m=/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(p.dataUrl);
 if(!m||m[2].length>28_000_000)throw Error('이미지 형식/용량 오류');
 const b=Uint8Array.from(atob(m[2]),c=>c.charCodeAt(0));
 if(!b.length||b.length>20_000_000||await sha256Bytes(b.buffer)!==p.sha256)throw Error('이미지 SHA 불일치');
 const bitmap=await createImageBitmap(new Blob([b],{type:m[1]}));
 try{if(bitmap.width<1||bitmap.height<1||bitmap.width*bitmap.height>40_000_000)throw Error('이미지 픽셀 오류');}finally{bitmap.close();}
 return p.dataUrl;
}
