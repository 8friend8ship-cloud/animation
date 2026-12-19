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
