import test from 'node:test';
import assert from 'node:assert/strict';
import { planInteriorDirection } from '../bridge/interiorHybridDirector.ts';

const hash = 'a'.repeat(64);
function fixture() {
  const asset = (id,kind) => ({id,kind,uri:'test:'+id,availableEndSec:60,sha256:hash,receiptId:'asset-receipt',
    allowedUses:['PRIVATE_REVIEW'],platforms:['YOUTUBE_LONG'],licenseReceiptId:'license-receipt'});
  return {
    projectId:'P06_TEST',contentId:'TEST_01',taskId:'TASK_01',nodeId:'NODE_01',
    sourceSha256:hash,synopsis:'공간을 먼저 보여주고 사진으로 시공 포인트를 설명한다.',
    platform:'YOUTUBE_LONG',use:'PRIVATE_REVIEW',
    personaId:'persona',voiceId:'voice',thumbnailAssetId:'photo',seriesId:'series',
    references:[{id:'ref',url:'https://example.org/video',state:'DIRECT_MEDIA_REVIEWED',
      receiptId:'review',startMs:0,endMs:8000}],
    registry:{
      styleIds:['hybrid','photo-parallax','whiteboard','THREE_D_RENDER'],
      assets:[asset('video','SITE_VIDEO'),asset('photo','SITE_PHOTO'),asset('drawing','ILLUSTRATION')],
      personas:[{id:'persona',state:'APPROVED',approvalReceiptId:'p-approval',voiceIds:['voice'],allowedUses:['PRIVATE_REVIEW']}],
      voices:[{id:'voice',state:'APPROVED',approvalReceiptId:'v-approval',sha256:hash,allowedUses:['PRIVATE_REVIEW']}],
      spaces:[{id:'space',state:'APPROVED',owner:'DOT',approvalReceiptId:'space-approval',
        projectId:'P06_TEST',sourceSha256:hash,sceneIds:[3],existingMap:'map',assetManifest:'assets',anchors:'anchors',materials:'materials'}],
      chromeRoutes:[{id:'flow',state:'VERIFIED',kind:'FLOW_IMAGE',receiptId:'route-receipt',governorId:'existing-governor',maxParallel:20,paid:false}],
      audio:[{id:'click',kind:'SFX',licenseReceiptId:'audio-license',allowedUses:['PRIVATE_REVIEW']}]
    },
    scenes:[
      {id:1,startSec:0,endSec:12,intent:'SPACE_TOUR',visualIntent:'거실 동선',assetId:'video',referenceIds:['ref'],sourceRange:{startSec:0,endSec:12}},
      {id:2,startSec:12,endSec:24,intent:'DETAIL',visualIntent:'사진으로 조명 설명',assetId:'photo',referenceIds:['ref'],
        showPersona:true,personaMotion:'POINT',sfxId:'click',annotation:{text:'조명',x:0.4,y:0.3,startSec:13,endSec:15}},
      {id:3,startSec:24,endSec:36,intent:'SPATIAL',visualIntent:'가상 공간 비교',assetId:'drawing',
        referenceIds:['ref'],spatialPlanId:'space'}
    ]
  };
}
test('selects existing styles, preserves photo-led side explanation and Dot ownership',()=>{
  const p=planInteriorDirection(fixture());
  assert.equal(p.method,'SPATIAL');
  assert.deepEqual(p.scenes.map(s=>s.styleId),['hybrid','photo-parallax','THREE_D_RENDER']);
  assert.equal(p.scenes[1].motion,'POINT');
  assert.equal(p.scenes[1].maxWidthPct,20);
  assert.equal(p.renderHandoff.requests[2].route,'EXISTING_DOT_3D_OWNER');
  assert.equal(p.renderHandoff.requests[2].state,'REQUEST_NOT_ISSUED');
  assert.equal(p.status,'REVIEW_ONLY');
});
test('unapproved voice and persona are rejected',()=>{
  const p=fixture();p.registry.voices[0].state='PENDING';
  assert.throws(()=>planInteriorDirection(p),/VOICE_APPROVAL/);
  const q=fixture();q.registry.personas[0].voiceIds=[];
  assert.throws(()=>planInteriorDirection(q),/PERSONA_VOICE_APPROVAL/);
});
test('Dot plan must match project, source and scene',()=>{
  const p=fixture();p.registry.spaces[0].sceneIds=[2];
  assert.throws(()=>planInteriorDirection(p),/DOT_PLAN_SCOPE/);
});
test('reference-only metadata stays a warning',()=>{
  const p=fixture();p.references[0].state='METADATA_REVIEWED';
  assert.ok(planInteriorDirection(p).warnings.some(w=>w.startsWith('VISUAL_REVIEW_PENDING')));
});
test('rejects stock without a license or public usage outside scope',()=>{
  const p=fixture();p.registry.assets[0].kind='STOCK_VIDEO';delete p.registry.assets[0].licenseReceiptId;
  assert.throws(()=>planInteriorDirection(p),/ASSET_RIGHTS/);
  const q=fixture();q.use='PUBLIC_VIDEO';assert.throws(()=>planInteriorDirection(q),/VOICE_APPROVAL/);
});
test('existing Chrome route is bounded and cannot invoke paid generation',()=>{
  const p=fixture();p.scenes[0].generation={kind:'FLOW_IMAGE',routeId:'flow'};
  assert.equal(planInteriorDirection(p).scenes[0].chrome.maxInFlight,15);
  p.registry.chromeRoutes[0].paid=true;assert.throws(()=>planInteriorDirection(p),/CHROME_ROUTE/);
});
test('rejects overlapping timing, unlocked style replacement and invalid arrows',()=>{
  const p=fixture();p.scenes[1].startSec=11;assert.throws(()=>planInteriorDirection(p),/SCENE/);
  const q=fixture();q.scenes[1].lockedStyleId='hybrid';assert.throws(()=>planInteriorDirection(q),/STYLE_LOCK/);
  const r=fixture();r.scenes[1].annotation.x=2;assert.throws(()=>planInteriorDirection(r),/ANNOTATION/);
});
test('can prepare a photo-led plan without an unapproved persona or voice',()=>{
  const p=fixture();delete p.personaId;delete p.voiceId;p.scenes[1].showPersona=false;delete p.scenes[1].personaMotion;
  const d=planInteriorDirection(p);assert.equal(d.personaId,null);assert.equal(d.voiceId,null);
  assert.ok(d.warnings.includes('VOICE_APPROVAL_PENDING'));
});
