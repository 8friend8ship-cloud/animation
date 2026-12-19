import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildStoryboardDirectionReview} from '../bridge/storyboardDirectionReview.ts';
import {REVIEW_STYLE_IDS,rankReviewStyles} from '../bridge/styleDirectionContract.ts';
import {validateStoryboardBridgeForExport,buildStoryboardBridgeDocument} from '../bridge/storyboardBridge.ts';
const hash='a'.repeat(64);
const scene=(id,styleId,startSec,endSec)=>({id,styleId,startSec,endSec,visualIntent:'Review'});
const input={projectId:'P',taskId:'T',nodeId:'N',sourceSha256:hash,method:'HYBRID',
 registryStyleIds:[...REVIEW_STYLE_IDS],scenes:[scene(1,'SKETCH',0,3),scene(2,'WATERCOLOR',3,5)]};
test('49 styles are registered and review requires evidence',()=>{
 assert.equal(REVIEW_STYLE_IDS.length,49);
 assert.equal(buildStoryboardDirectionReview(input,{}).status,'HOLD');
});
test('valid review attaches to matching storyboard only',()=>{
 const r=buildStoryboardDirectionReview(input,{SKETCH:hash,WATERCOLOR:hash});
 assert.equal(r.status,'REVIEW_ONLY');
 const doc=buildStoryboardBridgeDocument({projectId:'P',projectName:'P',approvalState:'REVIEW',
 language:'ko',synopsis:'test',fullScript:'test',directionReview:r.review,
 scenes:input.scenes.map(s=>({...s,durationSec:s.endSec-s.startSec,narrationText:'test',narrationMode:'TTS_IMAGE_EXPLAINER',approved:false}))});
 assert.deepEqual(validateStoryboardBridgeForExport(doc),[]);
 doc.scenes[1].endSec=6;
 assert.ok(validateStoryboardBridgeForExport(doc).includes('DIRECTION_SCENE_MISMATCH'));
});
test('spatial work stays with its owner and paid work holds',()=>{
 const r=buildStoryboardDirectionReview({...input,method:'SPATIAL',scenes:[scene(1,'THREE_D_RENDER',0,3)]},{});
 assert.equal(r.review.scenes[0].route,'DOT_3D_OWNER_REQUIRED');
 const q=buildStoryboardDirectionReview({...input,method:'SINGLE_STYLE',scenes:[{...scene(1,'SKETCH',0,3),engineContext:{needsCinematicGeneration:true}}]},{SKETCH:hash});
 assert.equal(q.status,'HOLD');
});
test('ranking requires intent and evidence',()=>{
 assert.deepEqual(rankReviewStyles(['DRAW'],[{styleId:'SKETCH',intentTags:['DRAW'],evidenceSha256:hash},
 {styleId:'WATERCOLOR',intentTags:['DRAW']}]).map(x=>x.candidate.styleId),['SKETCH']);
});
import {selectStoryboardDirectionReview} from '../bridge/storyboardDirectionReview.ts';
test('automatic choice uses intent and evidence, then selects the method',()=>{
 const candidates=[{styleId:'SKETCH',intentTags:['DRAW'],evidenceSha256:hash},
 {styleId:'WATERCOLOR',intentTags:['WASH'],evidenceSha256:hash},
 {styleId:'THREE_D_RENDER',intentTags:['SPACE'],ownerContract:'3D_UE_ASSEMBLE_V1'}];
 const scenes=[{id:1,startSec:0,endSec:2,visualIntent:'draw',intentTags:['DRAW']},
 {id:2,startSec:2,endSec:4,visualIntent:'wash',intentTags:['WASH']}];
 const r=selectStoryboardDirectionReview({...input,method:'AUTO',scenes},candidates);
 assert.equal(r.status,'REVIEW_ONLY');assert.equal(r.review.scenes[0].method,'HYBRID');
 assert.deepEqual(r.review.scenes.map(s=>s.styleId),['SKETCH','WATERCOLOR']);
 const spatial=selectStoryboardDirectionReview({...input,method:'AUTO',scenes:[
 {id:1,startSec:0,endSec:2,visualIntent:'space',intentTags:['SPACE'],needsSpatial:true}]},candidates);
 assert.equal(spatial.review.scenes[0].route,'DOT_3D_OWNER_REQUIRED');
 assert.equal(selectStoryboardDirectionReview({...input,method:'AUTO',scenes:[{...scenes[0],intentTags:['UNKNOWN']}]},candidates).status,'HOLD');
});

test('automatic selection cannot change an approved scene',()=>{
 const r=selectStoryboardDirectionReview({...input,method:'AUTO',scenes:[
 {id:1,startSec:0,endSec:2,visualIntent:'draw',intentTags:['DRAW'],approved:true,
 previousStyleId:'SKETCH',styleId:'WATERCOLOR'}]},[
 {styleId:'SKETCH',intentTags:['DRAW'],evidenceSha256:hash},
 {styleId:'WATERCOLOR',intentTags:['DRAW'],evidenceSha256:hash}]);
 assert.equal(r.status,'HOLD');
});
