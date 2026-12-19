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
