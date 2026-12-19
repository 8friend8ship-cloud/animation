import {reviewSceneRenderHandoff, type ReviewInput} from './sceneRenderHandoff.ts';
import {STYLE_REGISTRY_BLOB, validateDirectionReview, type DirectionReview, type SceneDirectionReview} from './styleDirectionContract.ts';

// The caller supplies hashes from separately checked render receipts.
// A returned review cannot authorize a production render or publish operation.
export function buildStoryboardDirectionReview(input:ReviewInput,evidenceByStyle:Record<string,string>):
 {status:'HOLD';errors:string[];review:null}|{status:'REVIEW_ONLY';errors:[];review:DirectionReview} {
  const handoff=reviewSceneRenderHandoff(input);
  if(handoff.status!=='REVIEW_ONLY') return {status:'HOLD',errors:handoff.errors,review:null};
  const scenes:SceneDirectionReview[]=[];
  const errors:string[]=[];
  for(const r of handoff.requests) {
    const base={schema:'STYLE_DIRECTION_REVIEW_V1' as const,status:'REVIEW_ONLY' as const,
      registryBlob:STYLE_REGISTRY_BLOB,projectId:r.projectId,taskId:r.taskId,nodeId:r.nodeId,
      sourceSha256:r.sourceSha256,sceneId:String(r.sceneId),startSec:r.startSec,endSec:r.endSec,
      styleId:r.styleId,method:input.method};
    if(r.route==='EXISTING_DOT_3D_OWNER' && 'ownerReference' in r && r.ownerReference) {
      scenes.push({...base,route:'DOT_3D_OWNER_REQUIRED',ownerContract:r.ownerReference.contract});
    } else if(r.route==='LOCAL_FREE'||r.route==='INTERNAL') {
      scenes.push({...base,route:'LOCAL_REVIEW',evidenceSha256:evidenceByStyle[r.styleId]});
    } else errors.push('PROVIDER_REVIEW_REQUIRED:'+r.sceneId);
  }
  if(errors.length)return {status:'HOLD',errors,review:null};
  const review:DirectionReview={schema:'STYLE_DIRECTION_REVIEW_V1',status:'REVIEW_ONLY',scenes};
  errors.push(...validateDirectionReview(review,input.projectId,input.scenes));
  return errors.length?{status:'HOLD',errors,review:null}:{status:'REVIEW_ONLY',errors:[],review};
}

import {rankReviewStyles, type StyleCandidate} from './styleDirectionContract.ts';
import type {ReviewScene, SceneMethod} from './sceneRenderHandoff.ts';
export type IntentScene = Omit<ReviewScene,'styleId'> & {styleId?:string;intentTags:string[]};
export type IntentDirectionInput = Omit<ReviewInput,'scenes'|'method'> & {
  method?:SceneMethod|'AUTO'; scenes:IntentScene[];
};
// Intent tags and evidence come from the caller's verified scene analysis.
// This function never infers a transcript or launches a renderer.
export function selectStoryboardDirectionReview(input:IntentDirectionInput,candidates:StyleCandidate[]) {
  const selected:ReviewScene[]=[];
  const errors:string[]=[];
  const evidence:Record<string,string>={};
  for(const scene of input.scenes) {
    if(scene.approved && (!scene.previousStyleId || (scene.styleId && scene.styleId!==scene.previousStyleId))) {
      errors.push('APPROVED_SCENE_STYLE_LOCK:'+scene.id);continue;
    }
    const spatial=scene.needsSpatial===true || scene.styleId==='THREE_D_RENDER';
    const eligible=candidates.filter(c=>spatial ? !!c.ownerContract : !c.ownerContract);
    const fixed=scene.approved ? scene.previousStyleId : scene.styleId;
    const chosen=fixed ? eligible.find(c=>c.styleId===fixed)
      : rankReviewStyles(scene.intentTags,eligible)[0]?.candidate;
    if(!chosen) {errors.push('STYLE_EVIDENCE_OR_INTENT_REQUIRED:'+scene.id);continue;}
    if(chosen.evidenceSha256)evidence[chosen.styleId]=chosen.evidenceSha256;
    const owner=!!chosen.ownerContract;
    const engineContext=owner && chosen.ownerContract==='3D_METAHUMAN_ASSEMBLE_V1'
      ? {...scene.engineContext,needsIdentityLock:true,needsPreciseMotion:true} : scene.engineContext;
    const {intentTags:_,...rest}=scene;
    selected.push({...rest,styleId:chosen.styleId,needsSpatial:spatial||owner,engineContext});
  }
  if(errors.length)return {status:'HOLD' as const,errors,review:null};
  const inferred:SceneMethod=selected.some(s=>s.needsSpatial) ? 'SPATIAL'
    : new Set(selected.map(s=>s.styleId)).size<=1 ? 'SINGLE_STYLE' : 'HYBRID';
  return buildStoryboardDirectionReview({...input,method:!input.method||input.method==='AUTO'?inferred:input.method,
    scenes:selected},evidence);
}
