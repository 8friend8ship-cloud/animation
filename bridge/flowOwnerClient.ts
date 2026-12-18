export type MediaScope={projectId:string;sceneId:string;sourceMaterial:string};
export function stableMediaSource(value:unknown):string {
  const ordered=(v:any):any=>Array.isArray(v)?v.map(ordered):v&&typeof v==='object'
    ?Object.fromEntries(Object.keys(v).sort().map(k=>[k,ordered(v[k])])):v;
  return JSON.stringify(ordered(value));
}
export async function scopeForOwner(scope?:MediaScope) {
  if(!scope?.projectId || !scope.sceneId || !scope.sourceMaterial) throw new Error('기존 프로젝트와 장면 기록 연결이 필요합니다.');
  const bytes=new TextEncoder().encode(scope.sourceMaterial);
  const sum=await crypto.subtle.digest('SHA-256',bytes);
  return {projectId:scope.projectId,sceneId:scope.sceneId,
    sourceSha256:Array.from(new Uint8Array(sum),b=>b.toString(16).padStart(2,'0')).join('')};
}
export async function referenceHashes(urls:string[]):Promise<string[]> {
  return Promise.all(urls.map(async url=>{
    const m=/^data:(?:image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(url);
    if(!m) throw new Error('참조 이미지 형식이 올바르지 않습니다.');
    const bytes=Uint8Array.from(atob(m[1]),c=>c.charCodeAt(0));
    const sum=await crypto.subtle.digest('SHA-256',bytes);
    return Array.from(new Uint8Array(sum),b=>b.toString(16).padStart(2,'0')).join('');
  }));
}
export async function postFlowOwner<T>(operation:'resolve'|'execute',input:unknown):Promise<T> {
  if(typeof location==='undefined'||location.protocol!=='http:'||
    !['localhost','127.0.0.1','[::1]'].includes(location.hostname))
    throw new Error('Flow 로컬 실행 경로가 연결되지 않았습니다.');
  const r=await fetch('/__hd_media_owner_v1/'+operation,{method:'POST',credentials:'same-origin',
    headers:{'Content-Type':'application/json','X-HD-Media-Owner':'1'},body:JSON.stringify(input)});
  let data:any;
  try {data=await r.json();} catch {throw new Error('Flow 로컬 소유자 응답을 확인할 수 없습니다.');}
  if(!r.ok) throw new Error('Flow 작업 보류 · '+(data.error||'OWNER_UNAVAILABLE'));
  return data as T;
}
