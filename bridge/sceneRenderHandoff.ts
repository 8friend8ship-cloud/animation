// Review-only adapter for the existing storyboard, engine router and Dot owner.
// It never calls a provider, starts a render or changes an approved scene.
import { routeAnimationEngine, type EngineRouteContext } from './animationPackEngineRouter.ts';

export type SceneMethod = 'SINGLE_STYLE' | 'HYBRID' | 'SPATIAL';
export type ReviewScene = {
  id: number;
  startSec: number;
  endSec: number;
  styleId: string;
  visualIntent: string;
  approved?: boolean;
  previousStyleId?: string;
  needsSpatial?: boolean;
  engineContext?: EngineRouteContext;
};
export type ReviewInput = {
  projectId: string;
  taskId: string;
  nodeId: string;
  sourceSha256: string;
  method: SceneMethod;
  scenes: ReviewScene[];
  registryStyleIds: string[];
  allowGenerativeRoute?: boolean;
  allowPaidApi?: boolean;
};

// Reference only. The owner's live execution and GPU lease remain unverified.
const DOT_OWNER_REFERENCE = {
  sheetId:'15VZRWjlOFxwULsWDnkbH3Iai0ehjLuTBEw3vIJrRRAA',
  table:'UNREAL_ASSET_TO_SPACE_BRIDGE',
  contract:'3D_UE_ASSEMBLE_V1',
  requiredInputs:['existing_map','asset_manifest','anchors','materials'],
  execution:'OWNER_RUNTIME_AND_GPU_LEASE_UNVERIFIED',
} as const;
const DOT_CHARACTER_REFERENCE = {
  ...DOT_OWNER_REFERENCE,
  contract:'3D_METAHUMAN_ASSEMBLE_V1',
  requiredInputs:['approved_character_id','front_canonical_ref','skeletal_LOD_target','clothes'],
} as const;

export function reviewSceneRenderHandoff(input: ReviewInput) {
  const errors: string[] = [];
  const nonempty = (v?: string) => typeof v === 'string' && !!v.trim();
  if (![input.projectId,input.taskId,input.nodeId].every(nonempty) ||
      !/^[a-f0-9]{64}$/i.test(input.sourceSha256)) errors.push('SOURCE_LINEAGE_REQUIRED');
  if (!['SINGLE_STYLE','HYBRID','SPATIAL'].includes(input.method)) errors.push('METHOD_REQUIRED');
  if (!input.scenes?.length) errors.push('SCENES_REQUIRED');
  const known = new Set(input.registryStyleIds);
  const seen = new Set<number>();
  const spatial = (s: ReviewScene) => {
    const c=s.engineContext || {};
    const reuse=c.hasApprovedTemplate || c.hasQualifiedSeed;
    return !!(s.needsSpatial || s.styleId==='THREE_D_RENDER' ||
      (!reuse && (c.needsEditableRealtimeScene || (c.needsIdentityLock && c.needsPreciseMotion))));
  };
  const scenes = input.scenes || [];
  for (const [i,s] of scenes.entries()) {
    if (!Number.isInteger(s.id) || seen.has(s.id)) errors.push('INVALID_SCENE_ID:' + s.id);
    seen.add(s.id);
    if (!Number.isFinite(s.startSec) || !Number.isFinite(s.endSec) ||
        s.startSec < 0 || s.endSec <= s.startSec ||
        (i > 0 && s.startSec < scenes[i-1].endSec - 0.001)) errors.push('INVALID_TIMING:' + s.id);
    if (!known.has(s.styleId)) errors.push('UNKNOWN_STYLE:' + s.id);
    if (!nonempty(s.visualIntent)) errors.push('VISUAL_INTENT_REQUIRED:' + s.id);
    if (s.approved && (!s.previousStyleId || s.previousStyleId !== s.styleId))
      errors.push('APPROVED_SCENE_STYLE_LOCK:' + s.id);
    if (spatial(s) && input.method !== 'SPATIAL')
      errors.push('SPATIAL_METHOD_REQUIRED:' + s.id);
  }
  if (input.method === 'SINGLE_STYLE' && new Set(scenes.map(s=>s.styleId)).size > 1)
    errors.push('SINGLE_STYLE_MISMATCH');
  if (input.method === 'SPATIAL' && !scenes.some(spatial))
    errors.push('SPATIAL_SCENE_REQUIRED');
  if (errors.length) return {status:'HOLD' as const, errors:[...new Set(errors)], requests:[]};

  const requests = scenes.map(s => {
    const lineage = {projectId:input.projectId,taskId:input.taskId,nodeId:input.nodeId,
      sourceSha256:input.sourceSha256,sceneId:s.id,startSec:s.startSec,endSec:s.endSec,
      styleId:s.styleId,visualIntent:s.visualIntent};
    if (spatial(s)) {
      return {...lineage,route:'EXISTING_DOT_3D_OWNER' as const,state:'REQUEST_NOT_ISSUED' as const,
        ownerReference: s.engineContext?.needsIdentityLock && s.engineContext?.needsPreciseMotion
          ? DOT_CHARACTER_REFERENCE : DOT_OWNER_REFERENCE};
    }
    const c = s.engineContext || {};
    const route = routeAnimationEngine({...c,allowPaidApi:c.allowPaidApi === true && input.allowPaidApi === true});
    if ((route.engine === 'FLOW' || route.engine === 'VEO') && !input.allowGenerativeRoute)
      return {...lineage,route:'PROVIDER_REVIEW' as const,state:'PROVIDER_ROUTE_NOT_AUTHORIZED' as const};
    if (route.engine === 'PAID_API' && (c.allowPaidApi !== true || input.allowPaidApi !== true))
      return {...lineage,route:'PROVIDER_REVIEW' as const,state:'PAID_ROUTE_NOT_AUTHORIZED' as const};
    // Unreal and MetaHuman require their existing owner routes as well.
    if (route.engine === 'UNREAL' || route.engine === 'METAHUMAN')
      return {...lineage,route:'EXISTING_DOT_3D_OWNER' as const,state:'REQUEST_NOT_ISSUED' as const,
        ownerReference: s.engineContext?.needsIdentityLock && s.engineContext?.needsPreciseMotion
          ? DOT_CHARACTER_REFERENCE : DOT_OWNER_REFERENCE};
    return {...lineage,route:route.engine,state:'REVIEW_ONLY' as const};
  });
  return {status:'REVIEW_ONLY' as const,errors:[],requests};
}
