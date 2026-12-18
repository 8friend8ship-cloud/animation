import type { MediaScope } from './flowOwnerClient';
// Browser boundary for the same HD_MEDIA_PIPELINE_V1 owner used by V-tube.
// A host must register the actual owner and source lineage before work can run.
export type FlowWork = {
  purpose:string; sceneIndex:number; prompt:string; aspectRatio:'16:9'|'9:16';
  references:string[]; output:'IMAGE'|'VIDEO'; durationSeconds?:number; scope?:MediaScope;
};
export type FlowOwnerContext = {
  projectId:string; taskId:string; nodeId:string; sceneId:string; sourceSha256:string; styleId:string;
  imageAsset?:{ approved:true; ref:string; sha256:string };
};
export type FlowPlan = {
  schema:'HD_MEDIA_PIPELINE_V1'; projectId:string; taskId:string; nodeId:string; sceneId:string;
  sourceSha256:string; styleId:string; referenceSha256:string[];
  renderSpec:{aspectRatio:string; mimeType:string; durationSeconds?:number};
  output:'IMAGE'|'VIDEO'; steps:Record<string,unknown>[]; status:'PLAN_READY';
};
export interface AnimationFlowOwner {
  resolve(work:FlowWork):Promise<FlowOwnerContext>;
  execute(plan:FlowPlan,work:FlowWork):Promise<{key:string;sha256:string;qc:'PASS';dataUrl:string}>;
}
let owner:AnimationFlowOwner|undefined;
export function configureAnimationFlowOwner(value:AnimationFlowOwner|undefined) { owner=value; }
const shaPattern=/^[a-f0-9]{64}$/i;
async function hash(bytes:Uint8Array):Promise<string> {
  const result=await crypto.subtle.digest('SHA-256',bytes as BufferSource);
  return Array.from(new Uint8Array(result),n=>n.toString(16).padStart(2,'0')).join('');
}
function bytes(url:string,kind:'image'|'video'):Uint8Array {
  const m=/^data:(image\/(?:png|jpeg|webp)|video\/(?:mp4|webm));base64,([A-Za-z0-9+/=]+)$/.exec(url);
  if(!m||!m[1].startsWith(kind+'/'))throw new Error('FLOW_MEDIA_DATA_REQUIRED');
  return Uint8Array.from(atob(m[2]),c=>c.charCodeAt(0));
}
export async function requestAnimationFlow(work:FlowWork):Promise<string> {
  if(!owner)throw new Error('Flow 실행 경로가 연결되지 않았습니다. 기존 미디어 작업 소유자를 연결해 주세요.');
  const active=owner,ctx=await active.resolve(work);
  if(![ctx.projectId,ctx.taskId,ctx.nodeId,ctx.sceneId,ctx.styleId].every(s=>typeof s==='string'&&s.trim())||
     !shaPattern.test(ctx.sourceSha256)||!['16:9','9:16'].includes(work.aspectRatio)||!work.prompt.trim())
    throw new Error('FLOW_SOURCE_BINDING_REQUIRED');
  const refs=await Promise.all(work.references.map(r=>hash(bytes(r,'image'))));
  const video=work.output==='VIDEO', image=ctx.imageAsset;
  if(video&&(!image?.approved||!image.ref||!shaPattern.test(image.sha256)||
    refs.length!==1||refs[0]!==image.sha256||work.durationSeconds!==8))
    throw new Error('FLOW_APPROVED_IMAGE_BINDING_REQUIRED');
  const step=video?{stage:'VEO_VIDEO',prompt:work.prompt}:{stage:'FLOW_IMAGE',prompt:work.prompt};
  const steps:Record<string,unknown>[]=video
    ?[{stage:'REUSE_IMAGE',assetRef:image!.ref,assetSha256:image!.sha256},step]:[step];
  const renderSpec={aspectRatio:work.aspectRatio,mimeType:video?'video/mp4':'image/png',
    ...(video?{durationSeconds:8}:{})};
  const plan:FlowPlan={schema:'HD_MEDIA_PIPELINE_V1',projectId:ctx.projectId,taskId:ctx.taskId,
    nodeId:ctx.nodeId,sceneId:ctx.sceneId,sourceSha256:ctx.sourceSha256,styleId:ctx.styleId,
    referenceSha256:video?[]:refs,renderSpec,output:work.output,steps,status:'PLAN_READY'};
  // Matches mediaKeyMaterial in V-tube, including the reused image hash.
  const material=JSON.stringify([plan.schema,plan.projectId,plan.taskId,plan.nodeId,plan.sceneId,
    plan.sourceSha256.toLowerCase(),plan.styleId,plan.referenceSha256.map(s=>s.toLowerCase()),
    [renderSpec.aspectRatio,renderSpec.mimeType,renderSpec.durationSeconds??null],
    step.stage,step.prompt,video?['REUSE_IMAGE','',image!.sha256]:null,'']);
  const key=await hash(new TextEncoder().encode(material)),result=await active.execute(plan,work);
  if(result?.key!==key||result.qc!=='PASS'||await hash(bytes(result.dataUrl,video?'video':'image'))!==result.sha256)
    throw new Error('FLOW_OUTPUT_RECEIPT_MISMATCH');
  return result.dataUrl;
}
export async function sampleFlowVideo(dataUrl:string,count:number):Promise<string[]> {
  if(!Number.isInteger(count)||count<2||count>24)throw new Error('FLOW_FRAME_COUNT_INVALID');
  const video=document.createElement('video');video.muted=true;video.preload='auto';
  const wait=(event:string)=>new Promise<void>((resolve,reject)=>{
    const timeout=window.setTimeout(()=>finish(new Error('FLOW_VIDEO_DECODE_TIMEOUT')),20000);
    const done=()=>finish(),error=()=>finish(new Error('FLOW_VIDEO_DECODE_FAILED'));
    function finish(e?:Error){clearTimeout(timeout);video.removeEventListener(event,done);video.removeEventListener('error',error);e?reject(e):resolve();}
    video.addEventListener(event,done,{once:true});video.addEventListener('error',error,{once:true});
  });
  try {
    const loaded=wait('loadeddata');video.src=dataUrl;await loaded;
    if(!Number.isFinite(video.duration)||!video.videoWidth||!video.videoHeight)throw new Error('FLOW_VIDEO_METADATA_INVALID');
    const canvas=document.createElement('canvas');canvas.width=video.videoWidth;canvas.height=video.videoHeight;
    const ctx=canvas.getContext('2d');if(!ctx)throw new Error('FLOW_CANVAS_UNAVAILABLE');
    const frames:string[]=[];
    for(let i=0;i<count;i++){
      if(i){const seek=wait('seeked');video.currentTime=Math.min(video.duration-0.03,video.duration*i/count);await seek;}
      ctx.drawImage(video,0,0);frames.push(canvas.toDataURL('image/png'));
    }
    return frames;
  } finally {video.removeAttribute('src');video.load();}
}
