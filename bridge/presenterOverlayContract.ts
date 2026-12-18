// Portable review contract. Canonical source lives in Animation's review branch.
// Pure planning only. It does not invoke Adobe, TTS, Veo, or a publishing service.
export type Rect = { x:number; y:number; w:number; h:number };
export type MotionId = 'TALK_NEUTRAL' | 'TALK_HIP' |
  'EXPLAIN_BOTH' | 'PRESENT_ONE' | 'EMPHASIS_WIDE';
export type RigRole = 'TORSO'|'NECK'|'HEAD'|'UPPER_ARM_L'|'FOREARM_L'|'HAND_L'|
  'UPPER_ARM_R'|'FOREARM_R'|'HAND_R';
export type PresenterRig = {
  version:'SINGLE_FK_V2'; actorId:string;
  joints:Array<{role:RigRole; parent:RigRole|null; actorId:string}>;
};
export type PresenterInput = {
  sceneId:string; duration:number; mode:'PREVIEW'|'PRODUCTION';
  persona:{id:string; revision:string; status:'CANDIDATE'|'APPROVED'};
  voice:{id:string; sha256:string; personaId:string; usage:'VALIDATION'|'APPROVED'; approvalRef?:string};
  motionPack:{id:string; personaId:string; sourceId:string; sourcePersonaId:string; status:'CANDIDATE'|'APPROVED'; retargetRef?:string};
  alignment:'RMS_HANGUL_ESTIMATE'|'TIMED_VISEMES';
  alignmentRef?:string;
  frames:Array<{start:number; end:number; speaking:boolean; mouth:string}>;
  cues:Array<{start:number; end:number; motionId:MotionId; targetId?:string}>;
  layout:{width:number; height:number; presenter:Rect; protectedAreas:Rect[]; targets:Record<string,Rect>};
  renderer:'LOCAL_2D'|'ADOBE_CHARACTER_ANIMATOR'; adobeOwnerReady?:boolean;
  rig?:PresenterRig;
};
const PARENT:Record<RigRole,RigRole|null> = {
  TORSO:null, NECK:'TORSO', HEAD:'NECK', UPPER_ARM_L:'TORSO', FOREARM_L:'UPPER_ARM_L',
  HAND_L:'FOREARM_L', UPPER_ARM_R:'TORSO', FOREARM_R:'UPPER_ARM_R', HAND_R:'FOREARM_R',
};
export function validSingleRig(r:PresenterRig|undefined, actorId:string):boolean {
  if (!r || r.version!=='SINGLE_FK_V2' || r.actorId!==actorId || !Array.isArray(r.joints) ||
      r.joints.length!==Object.keys(PARENT).length) return false;
  const seen=new Set<string>();
  return r.joints.every(j=>{
    if (!j || !Object.hasOwn(PARENT,j.role) || seen.has(j.role) ||
        j.actorId!==actorId || j.parent!==PARENT[j.role]) return false;
    seen.add(j.role); return true;
  });
}
const PRIORITY:Record<MotionId,number> = {
  TALK_NEUTRAL:50, TALK_HIP:100,
  EXPLAIN_BOTH:70, PRESENT_ONE:80, EMPHASIS_WIDE:90,
};
const nonempty = (s:unknown):s is string => typeof s==='string' && s.trim().length>0;
const validRect = (r:Rect|undefined,w:number,h:number) => !!r &&
  [r.x,r.y,r.w,r.h].every(Number.isFinite) && r.x>=0 && r.y>=0 && r.w>0 && r.h>0 && r.x+r.w<=w && r.y+r.h<=h;
const overlaps = (a:Rect,b:Rect) => a.x<b.x+b.w && a.x+a.w>b.x && a.y<b.y+b.h && a.y+a.h>b.y;
const validTime = (a:number,b:number,d:number) => Number.isFinite(a)&&Number.isFinite(b)&&a>=0&&b>a&&b<=d+1e-6;

export function buildPresenterOverlayPlan(i:PresenterInput) {
  const errors:string[]=[];
  if (!i || !i.persona || !i.voice || !i.motionPack || !i.layout || !Array.isArray(i.frames) || !Array.isArray(i.cues))
    return {schema:'PRESENTER_OVERLAY_V1' as const,status:'HOLD' as const,errors:['INVALID_INPUT'],plan:null};
  if (!nonempty(i.sceneId)||!Number.isFinite(i.duration)||i.duration<=0 ||
      !nonempty(i.persona.id)||!nonempty(i.persona.revision)) errors.push('SCENE_PERSONA_REQUIRED');
  if (!nonempty(i.voice.id)||!(/^[a-f0-9]{64}$/i.test(i.voice.sha256)) || i.voice.personaId!==i.persona.id)
    errors.push('VOICE_IDENTITY_OR_HASH_INVALID');
  if (!nonempty(i.motionPack.id)||!nonempty(i.motionPack.sourceId)||!nonempty(i.motionPack.sourcePersonaId)||i.motionPack.personaId!==i.persona.id||
      !['CANDIDATE','APPROVED'].includes(i.motionPack.status)||
      (i.persona.id!==i.motionPack.sourcePersonaId&&!nonempty(i.motionPack.retargetRef)))
    errors.push('MOTION_PERSONA_BINDING_REQUIRED');
  if (!['PREVIEW','PRODUCTION'].includes(i.mode)||!['CANDIDATE','APPROVED'].includes(i.persona.status)||
      !['VALIDATION','APPROVED'].includes(i.voice.usage)) errors.push('INVALID_USAGE');
  if (!['RMS_HANGUL_ESTIMATE','TIMED_VISEMES'].includes(i.alignment)) errors.push('INVALID_ALIGNMENT');
  if (i.mode==='PRODUCTION' && (i.persona.status!=='APPROVED'||i.voice.usage!=='APPROVED'||
      i.motionPack.status!=='APPROVED'||!nonempty(i.voice.approvalRef)))
    errors.push('EXISTING_APPROVED_PERSONA_VOICE_BINDING_REQUIRED');
  if (i.mode==='PRODUCTION' && (i.alignment!=='TIMED_VISEMES'||!nonempty(i.alignmentRef))) errors.push('VERIFIED_VISEMES_REQUIRED');
  const {width,height,presenter,protectedAreas,targets}=i.layout;
  if (!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0||
      !validRect(presenter,width,height)||!Array.isArray(protectedAreas)||!targets ||
      protectedAreas.some(r=>!validRect(r,width,height)||overlaps(presenter,r))) errors.push('OVERLAY_COLLISION_OR_BOUNDS');
  if (targets && Object.values(targets).some(r=>!validRect(r,width,height)||
      (validRect(presenter,width,height)&&overlaps(presenter,r)))) errors.push('TARGET_BOUNDS');
  let last=0;
  if (!i.frames.length) errors.push('VOICE_TIMELINE_REQUIRED');
  for (const f of i.frames) {
    if (!f||!validTime(f.start,f.end,i.duration)||f.start<last-1e-6||typeof f.speaking!=='boolean'||
        !nonempty(f.mouth)||(!f.speaking&&f.mouth!=='CLOSED')) errors.push('INVALID_VOICE_FRAME');
    if (f) last=f.end;
  }
  for (const c of i.cues) {
    if (!c||!validTime(c.start,c.end,i.duration)||!Object.hasOwn(PRIORITY,c.motionId)) errors.push('INVALID_MOTION_CUE');
    else if (c.motionId==='PRESENT_ONE' && (!nonempty(c.targetId)||!targets?.[c.targetId]))
      errors.push('PRESENT_TARGET_REQUIRED');
  }
  if (!['LOCAL_2D','ADOBE_CHARACTER_ANIMATOR'].includes(i.renderer)) errors.push('INVALID_RENDERER');
  if (i.renderer==='LOCAL_2D' && !validSingleRig(i.rig,i.persona.id))
    errors.push('SINGLE_CONNECTED_RIG_REQUIRED');
  if (i.renderer==='ADOBE_CHARACTER_ANIMATOR' && i.adobeOwnerReady!==true) errors.push('ADOBE_OWNER_ADAPTER_UNVERIFIED');
  if (errors.length) return {schema:'PRESENTER_OVERLAY_V1' as const,status:'HOLD' as const,errors:[...new Set(errors)],plan:null};
  let quietSince:number|undefined;
  const frames=i.frames.map(f=>{
    const mid=(f.start+f.end)/2;
    if (f.speaking) quietSince=undefined;
    else if (quietSince===undefined) quietSince=f.start;
    const candidates=i.cues.filter(c=>c.start<=mid&&mid<c.end)
      .sort((a,b)=>PRIORITY[b.motionId]-PRIORITY[a.motionId]);
    const cue=candidates[0];
    // Close the mouth immediately. Let a gesture finish across brief pauses.
    const longSilence=quietSince!==undefined && f.end-quietSince>=0.5-1e-6;
    const motion=longSilence ? 'TALK_HIP' : (cue?.motionId ?? 'TALK_NEUTRAL');
    return {...f,mouth:f.speaking?f.mouth:'CLOSED',motionId:motion,
      targetId:motion==='PRESENT_ONE' ? cue?.targetId : undefined};
  });
  return {schema:'PRESENTER_OVERLAY_V1' as const,status:i.mode==='PREVIEW'?'REVIEW_ONLY' as const:'OWNER_HANDOFF_READY' as const,
    errors:[],plan:{sceneId:i.sceneId,persona:{...i.persona},voice:{...i.voice},motionPack:{...i.motionPack},
      rig:i.rig,renderer:i.renderer,
      duration:i.duration,alignment:i.alignment,layout:i.layout,frames,execution:'NOT_STARTED' as const}};
}
