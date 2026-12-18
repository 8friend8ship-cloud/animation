import test from 'node:test';
import assert from 'node:assert/strict';
import {buildPresenterOverlayPlan} from '../bridge/presenterOverlayContract.ts';
const rigFor=(actorId)=>({version:'SINGLE_FK_V2',actorId,joints:Object.entries({
  TORSO:null,NECK:'TORSO',HEAD:'NECK',UPPER_ARM_L:'TORSO',FOREARM_L:'UPPER_ARM_L',HAND_L:'FOREARM_L',
  UPPER_ARM_R:'TORSO',FOREARM_R:'UPPER_ARM_R',HAND_R:'FOREARM_R'
}).map(([role,parent])=>({role,parent,actorId}))});
const fixture=()=>({sceneId:'scene',duration:1,mode:'PREVIEW',
  persona:{id:'test-persona',revision:'r1',status:'CANDIDATE'},
  voice:{id:'test-voice',sha256:'a'.repeat(64),personaId:'test-persona',usage:'VALIDATION'},
  motionPack:{id:'test-motion',personaId:'test-persona',sourceId:'test-source',sourcePersonaId:'source',
    status:'CANDIDATE',retargetRef:'test-retarget'},alignment:'RMS_HANGUL_ESTIMATE',
  frames:[{start:0,end:.5,speaking:true,mouth:'OPEN'},{start:.5,end:1,speaking:false,mouth:'CLOSED'}],
  cues:[{start:0,end:1,motionId:'PRESENT_ONE',targetId:'chart'}],
  layout:{width:100,height:100,presenter:{x:75,y:10,w:25,h:70},protectedAreas:[{x:0,y:10,w:70,h:70}],
    targets:{chart:{x:10,y:20,w:20,h:20}}},renderer:'LOCAL_2D',rig:rigFor('test-persona')});
test('preview plans but does not execute',()=>{const r=buildPresenterOverlayPlan(fixture());
  assert.equal(r.status,'REVIEW_ONLY');assert.equal(r.plan.execution,'NOT_STARTED');
  assert.equal(r.plan.frames[0].motionId,'PRESENT_ONE');assert.equal(r.plan.frames[1].mouth,'CLOSED');
  assert.equal(r.plan.frames[1].motionId,'TALK_HIP');});
for(const [name,mutate,error] of [
  ['identity',f=>f.voice.personaId='other','VOICE_IDENTITY_OR_HASH_INVALID'],
  ['retarget',f=>delete f.motionPack.retargetRef,'MOTION_PERSONA_BINDING_REQUIRED'],
  ['production',f=>f.mode='PRODUCTION','EXISTING_APPROVED_PERSONA_VOICE_BINDING_REQUIRED'],
  ['layout',f=>f.layout.presenter.x=60,'OVERLAY_COLLISION_OR_BOUNDS'],
  ['target',f=>delete f.cues[0].targetId,'PRESENT_TARGET_REQUIRED'],
  ['timeline',f=>f.frames[1].start=.4,'INVALID_VOICE_FRAME'],
  ['silence',f=>f.frames[1].mouth='OPEN','INVALID_VOICE_FRAME'],
  ['owner',f=>f.renderer='ADOBE_CHARACTER_ANIMATOR','ADOBE_OWNER_ADAPTER_UNVERIFIED'],
]) test('holds invalid '+name,()=>{const f=fixture();mutate(f);const r=buildPresenterOverlayPlan(f);
  assert.equal(r.status,'HOLD');assert.ok(r.errors.includes(error));});

test('duplicate actor or disconnected arm is held',()=>{const f=fixture();f.rig.joints[4].actorId='second';
  assert.ok(buildPresenterOverlayPlan(f).errors.includes('SINGLE_CONNECTED_RIG_REQUIRED'));
  const g=fixture();g.rig.joints[5].parent='TORSO';assert.equal(buildPresenterOverlayPlan(g).status,'HOLD');});
