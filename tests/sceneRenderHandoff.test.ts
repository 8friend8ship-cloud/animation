import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { reviewSceneRenderHandoff, type ReviewInput } from '../bridge/sceneRenderHandoff.ts';

const registry = JSON.parse(readFileSync(new URL('../config/animation-style-unified-registry-v2.json',import.meta.url),'utf8'));
const ids: string[] = registry.styleFamilies.flatMap((f:{styles:{id:string}[]})=>f.styles.map(s=>s.id));
const base = (): ReviewInput => ({
 projectId:'synthetic',taskId:'T1',nodeId:'N1',sourceSha256:'a'.repeat(64),
 method:'HYBRID',registryStyleIds:ids,
 scenes:[{id:1,startSec:0,endSec:3,styleId:'SKETCH',visualIntent:'Show the cause'}]
});
test('all 49 registry styles can be checked individually without issuing requests',()=>{
 assert.equal(ids.length,49); assert.equal(new Set(ids).size,49);
 for(const id of ids) {
  const c=base();c.scenes[0].styleId=id;
  if(id==='THREE_D_RENDER')c.method='SPATIAL';
  const result=reviewSceneRenderHandoff(c);
  assert.equal(result.status,'REVIEW_ONLY',id);
  assert.equal(result.requests[0].styleId,id);
  assert.ok(['REVIEW_ONLY','REQUEST_NOT_ISSUED'].includes(result.requests[0].state));
 }
});
test('spatial scenes carry identity and timings to the existing Dot owner',()=>{
 const c=base();c.method='SPATIAL';c.scenes[0].needsSpatial=true;
 const r=reviewSceneRenderHandoff(c);
 assert.equal(r.requests[0].route,'EXISTING_DOT_3D_OWNER');
 assert.equal(r.requests[0].state,'REQUEST_NOT_ISSUED');
 assert.equal(r.requests[0].sourceSha256,c.sourceSha256);
 assert.equal(r.requests[0].endSec,3);
 assert.ok('ownerReference' in r.requests[0]);
 assert.equal(r.requests[0].ownerReference?.table,'UNREAL_ASSET_TO_SPACE_BRIDGE');
});
test('character motion uses the existing MetaHuman contract',()=>{
 const c=base();c.method='SPATIAL';
 c.scenes[0].engineContext={needsIdentityLock:true,needsPreciseMotion:true};
 const r=reviewSceneRenderHandoff(c);
 assert.ok('ownerReference' in r.requests[0]);
 assert.equal(r.requests[0].ownerReference?.contract,'3D_METAHUMAN_ASSEMBLE_V1');
});
test('ordinary scenes stay local and paid routes require explicit opt-in',()=>{
 const c=base();
 assert.equal(reviewSceneRenderHandoff(c).requests[0].route,'LOCAL_FREE');
 c.scenes[0].engineContext={needsCinematicGeneration:true,allowPaidApi:false};
 assert.equal(reviewSceneRenderHandoff(c).requests[0].route,'PROVIDER_REVIEW');
 c.allowGenerativeRoute=true;
 assert.equal(reviewSceneRenderHandoff(c).requests[0].route,'VEO');
 c.scenes[0].engineContext={allowPaidApi:true};
 assert.equal(reviewSceneRenderHandoff(c).requests[0].route,'LOCAL_FREE');
 c.allowPaidApi=true;
 assert.equal(reviewSceneRenderHandoff(c).requests[0].route,'PAID_API');
});
test('invalid lineage, unknown styles, overlaps and approved changes hold',()=>{
 const mutations: ((c:ReviewInput)=>void)[]=[
  c=>{c.sourceSha256='bad'},c=>{c.scenes[0].styleId='missing'},
  c=>{c.scenes.push({...c.scenes[0],id:2,startSec:2,endSec:5})},
  c=>{c.scenes[0].approved=true;c.scenes[0].previousStyleId='WHITEBOARD_LIVE_DRAW'},
  c=>{c.scenes[0].needsSpatial=true},
  c=>{c.scenes[0].approved=true},
  c=>{c.scenes[0].engineContext={needsEditableRealtimeScene:true}},
  c=>{c.method='SINGLE_STYLE';c.scenes.push({...c.scenes[0],id:2,startSec:3,endSec:5,styleId:'WATERCOLOR'})}
 ];
 for(const f of mutations){const c=base();f(c);const r=reviewSceneRenderHandoff(c);
  assert.equal(r.status,'HOLD');assert.equal(r.requests.length,0);}
});
test('approved templates reuse the existing internal route',()=>{
 const c=base();c.scenes[0].engineContext={hasApprovedTemplate:true,needsCinematicGeneration:true};
 assert.equal(reviewSceneRenderHandoff(c).requests[0].route,'INTERNAL');
});
