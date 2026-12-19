import test from 'node:test';
import assert from 'node:assert/strict';
import {sampleMotion,validateTimeline,demoTimeline} from '../bridge/presenterMotionReview.mjs';
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const frames=Array.from({length:192},(_,i)=>sampleMotion(demoTimeline,i/24));
test('valid fixture and deterministic sampling',()=>{
  assert.deepEqual(validateTimeline(demoTimeline),[]);
  assert.deepEqual(sampleMotion(demoTimeline,1),sampleMotion(demoTimeline,1));
});
test('every arm, leg, neck and torso segment remains connected at fixed length',()=>{
  for(const {joints:j} of frames){
    for(const s of ['L','R']){
      for(const [a,b,n] of [['shoulder','elbow',.18],['elbow','wrist',.16],
          ['wrist','hand',.055],['hip','knee',Math.hypot(.016,.17)],
          ['knee','ankle',Math.hypot(.008,.16)]])
        assert.ok(Math.abs(dist(j[a+s],j[b+s])-n)<1e-9,a+s+' '+b+s);
    }
    assert.ok(Math.abs(dist(j.hip,j.shoulderMid)-.27)<1e-9);
    assert.ok(Math.abs(dist(j.shoulderMid,j.neck)-.045)<1e-9);
    assert.ok(Math.abs(dist(j.neck,j.head)-.075)<1e-9);
  }
});
test('feet stay planted across all upper-body gestures',()=>{
  for(const f of frames) for(const s of ['L','R'])
    for(const n of ['ankle','toe']) assert.deepEqual(f.joints[n+s],frames[0].joints[n+s]);
});
test('gaze, head and torso stay in bounds',()=>{
  for(const {face:f} of frames){
    assert.ok(Math.abs(f.eyeX)<=.7 && Math.abs(f.eyeY)<=.5);
    assert.ok(Math.abs(f.headAngle)<=6*Math.PI/180+1e-9 && Math.abs(f.headYaw)<=.45);
    assert.ok(Math.abs(f.torsoAngle)<=7*Math.PI/180+1e-9);
    assert.ok(f.blink>=0 && f.blink<=1 && f.mouth.open>=0 && f.mouth.open<=1);
  }
});
test('eyes lead head and torso at cue onset',()=>{
  const f=sampleMotion(demoTimeline,.30).face;
  assert.ok(f.eyeX<0); assert.ok(Math.abs(f.headAngle)<1e-12); assert.ok(Math.abs(f.torsoAngle)<1e-12);
});
test('blink closes and reopens without holding closed',()=>{
  assert.ok(sampleMotion(demoTimeline,1.684).face.blink>.99);
  assert.equal(sampleMotion(demoTimeline,1.81).face.blink,0);
});
test('visemes close in gaps and for bilabials',()=>{
  assert.ok(sampleMotion(demoTimeline,.45).face.mouth.open>.8);
  assert.equal(sampleMotion(demoTimeline,1.05).face.mouth.open,0);
  assert.equal(sampleMotion(demoTimeline,2.7).face.mouth.open,0);
});
test('reject overlapping cues, missing targets and invalid times',()=>{
  assert.ok(validateTimeline({duration:2,cues:[{kind:'REST',start:0,end:1},{kind:'REST',start:.5,end:2}]}).length);
  assert.ok(validateTimeline({duration:2,cues:[{kind:'PRESENT_ONE',start:0,end:1}]}).length);
  assert.throws(()=>sampleMotion(demoTimeline,-1));
});
test('reject invalid blink and viseme sequences',()=>{
  assert.ok(validateTimeline({...demoTimeline,blinkTimes:[2,2.1]}).includes('INVALID_BLINK_TIMELINE'));
  assert.ok(validateTimeline({...demoTimeline,visemes:[{start:1,end:2,shape:'BAD'}]}).includes('INVALID_VISEME_TIMELINE'));
});
test('cue edges return to neutral without positional jumps',()=>{
  for(const c of demoTimeline.cues) for(const t of [c.start,c.end]){
    const a=sampleMotion(demoTimeline,Math.max(0,t-1e-5)).joints;
    const b=sampleMotion(demoTimeline,Math.min(demoTimeline.duration,t+1e-5)).joints;
    for(const k of Object.keys(a)) assert.ok(dist(a[k],b[k])<1e-5,k);
  }
});
