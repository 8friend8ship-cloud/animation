// Review-only 2D forward/inverse kinematics. Coordinates use x right, y down.
// No renderer, voice service, approval mutation or production execution is performed here.
const rad = n => n * Math.PI / 180;
const clamp = (x,a,b) => Math.max(a,Math.min(b,x));
const smooth = x => {x=clamp(x,0,1);return x*x*(3-2*x)};
const add = (p,x,y) => ({x:p.x+x,y:p.y+y});
const down = (p,len,a) => add(p,len*Math.sin(a),len*Math.cos(a));
const up = (p,len,a) => add(p,len*Math.sin(a),-len*Math.cos(a));
const mix = (a,b,t) => a+(b-a)*t;
const finite = Number.isFinite;
const KINDS = new Set(['PRESENT_ONE','EXPLAIN_BOTH','EMPHASIS','REST']);
const VISEMES = {
  REST:[0,0.75,0], M:[0,0.75,0], A:[0.85,0.9,0], I:[0.27,1.2,0],
  U:[0.38,0.62,1], E:[0.45,1.12,0], O:[0.65,0.75,0.9],
};

export function validateTimeline(input) {
  if (!input || !finite(input.duration) || input.duration<=0 || !Array.isArray(input.cues))
    return ['INVALID_TIMELINE'];
  const errors=[]; let last=0;
  for (const c of input.cues) {
    if (!c || !KINDS.has(c.kind) || !finite(c.start) || !finite(c.end) ||
        c.start<last-1e-6 || c.start<0 || c.end<=c.start || c.end>input.duration)
      {errors.push('INVALID_OR_OVERLAPPING_CUE');continue}
    last=c.end;
    if (c.end-c.start<0.6) errors.push('CUE_TOO_SHORT_FOR_TRANSITION');
    if (c.kind==='PRESENT_ONE' && (!c.target || !finite(c.target.x) || !finite(c.target.y) ||
      Math.abs(c.target.x)>1.2 || c.target.y<0 || c.target.y>0.75 || Math.abs(c.target.x)<0.45))
      errors.push('VALID_EXTERNAL_TARGET_REQUIRED');
  }
  if (input.blinkTimes!==undefined && (!Array.isArray(input.blinkTimes) ||
      input.blinkTimes.some((b,n,a)=>!finite(b)||b<0||b+0.2>input.duration||
        (n>0 && b-a[n-1]<0.4)))) errors.push('INVALID_BLINK_TIMELINE');
  if (input.visemes!==undefined) {
    if (!Array.isArray(input.visemes)) errors.push('INVALID_VISEME_TIMELINE');
    else {
      let end=0;
      for (const v of input.visemes) {
        if (!v||!Object.hasOwn(VISEMES,v.shape)||!finite(v.start)||!finite(v.end)||
            v.start<end-1e-6||v.start<0||v.end<=v.start||v.end>input.duration)
          errors.push('INVALID_VISEME_TIMELINE');
        if (v) end=v.end;
      }
    }
  }
  return [...new Set(errors)];
}
function envelope(t,c,delay=0) {
  if (!c || t<c.start+delay || t>=c.end) return 0;
  const ramp=Math.min(0.42,(c.end-c.start-delay)/2);
  return ramp>0 ? smooth((t-c.start-delay)/ramp)*smooth((c.end-t)/ramp) : 0;
}
// Solve a two-link arm toward a target, keeping lengths exact and the elbow on one side.
function solveArm(shoulder,target,side) {
  const a=0.18,b=0.16;
  const dx=target.x-shoulder.x,dy=target.y-shoulder.y;
  const angle=Math.atan2(dx,dy);
  const d=clamp(Math.hypot(dx,dy),Math.abs(a-b)+1e-5,a+b-1e-5);
  const alpha=Math.acos(clamp((d*d+a*a-b*b)/(2*d*a),-1,1));
  const beta=Math.acos(clamp((d*d+b*b-a*a)/(2*d*b),-1,1));
  return [angle+side*alpha,angle-side*beta];
}
function blinkAt(t, times) {
  let v=0;
  for (const b of times) {
    const u=(t-b)/0.20;
    if (u>=0 && u<=1) v=Math.max(v, u<0.42 ? smooth(u/0.42) : 1-smooth((u-0.42)/0.58));
  }
  return v;
}
function mouthAt(t, visemes) {
  const v=visemes.find(s=>t>=s.start&&t<s.end);
  const rest=VISEMES.REST;
  if (!v) return {open:rest[0],width:rest[1],round:rest[2],shape:'REST'};
  // A short transition at either edge avoids single-frame jumps.
  const ramp=Math.min(0.045,(v.end-v.start)/3);
  const w=smooth((t-v.start)/ramp)*smooth((v.end-t)/ramp);
  const [open,width,round]=VISEMES[v.shape].map((x,i)=>mix(rest[i],x,w));
  return {open,width,round,shape:v.shape};
}
// blinkTimes are explicit scene cues. They are review defaults, not universal human timing.
export function sampleMotion(input,t) {
  const errors=validateTimeline(input);
  if (errors.length || !finite(t) || t<0 || t>input.duration) throw Error(errors.join(',')||'INVALID_TIME');
  const cue=input.cues.find(c=>t>=c.start&&t<c.end);
  const w=envelope(t,cue), hw=envelope(t,cue,0.08), bw=envelope(t,cue,0.16);
  const point=cue?.kind==='PRESENT_ONE';
  const tx=point ? cue.target.x : 0, ty=point ? cue.target.y : 0.30;
  const gx=clamp(tx,-1,1)*w, gy=clamp((ty-0.28)*2,-1,1)*w;
  const torsoAngle=rad(7)*clamp(tx,-1,1)*bw;
  const headAngle=rad(6)*clamp(tx,-1,1)*hw;
  // A 2D projection of a turn. A real rig must supply its own yaw control.
  const headYaw=0.45*clamp(tx,-1,1)*hw;
  const hip={x:0,y:0.55};
  const shoulderMid=up(hip,0.27,torsoAngle);
  const neck=up(shoulderMid,0.045,torsoAngle);
  const head=up(neck,0.075,headAngle);
  const headRadius=0.065;
  const joints={hip,shoulderMid,neck,head};
  for (const side of [-1,1]) {
    const label=side<0?'L':'R';
    const shoulder=add(shoulderMid,side*0.088*Math.cos(torsoAngle),side*0.088*Math.sin(torsoAngle));
    const idleUpper=side*0.12+torsoAngle, idleLower=side*0.05+torsoAngle;
    let upper=idleUpper, lower=idleLower;
    if (point && Math.sign(tx)===side) {
      const [u,l]=solveArm(shoulder,cue.target,side<0?1:-1);
      upper=mix(idleUpper,u,w); lower=mix(idleLower,l,w);
    } else if (cue?.kind==='EXPLAIN_BOTH' || cue?.kind==='EMPHASIS') {
      const strength=cue.kind==='EMPHASIS'?1.05:0.72;
      upper=mix(idleUpper,side*strength+torsoAngle,w);
      lower=mix(idleLower,side*(strength+0.38)+torsoAngle,w);
    }
    const elbow=down(shoulder,0.18,upper), wrist=down(elbow,0.16,lower);
    const hand=down(wrist,0.055,lower);
    const hipSide=add(hip,side*0.055,0);
    const knee=add(hipSide,side*0.016,0.17);
    const ankle=add(knee,-side*0.008,0.16);
    const toe=add(ankle,side*0.045,0.01);
    Object.assign(joints,{['shoulder'+label]:shoulder,['elbow'+label]:elbow,
      ['wrist'+label]:wrist,['hand'+label]:hand,['hip'+label]:hipSide,
      ['knee'+label]:knee,['ankle'+label]:ankle,['toe'+label]:toe});
  }
  const blinkTimes=Array.isArray(input.blinkTimes)?input.blinkTimes:[];
  return {joints,face:{center:head,radius:headRadius,headAngle,headYaw,torsoAngle,
    eyeX:clamp(gx*0.7,-0.7,0.7),eyeY:clamp(gy*0.5,-0.5,0.5),
    brow:cue?.kind==='EMPHASIS' ? 0.6*w : 0,
    mouth:mouthAt(t,input.visemes??[]),blink:blinkAt(t,blinkTimes)},cue:cue?.kind??'REST',weight:w};
}
export const demoTimeline = {
  duration:8, blinkTimes:[1.60,4.05,6.52],
  // Synthetic timing fixture only, with no recorded or generated voice.
  visemes:[
    {start:0.30,end:0.62,shape:'A'},{start:0.68,end:0.90,shape:'I'},
    {start:0.95,end:1.20,shape:'M'},{start:1.22,end:1.52,shape:'O'},
    {start:1.83,end:2.15,shape:'E'},{start:2.20,end:2.48,shape:'U'},
    {start:2.96,end:3.22,shape:'A'},{start:3.28,end:3.52,shape:'I'},
    {start:3.60,end:3.89,shape:'O'},{start:4.20,end:4.48,shape:'A'},
    {start:4.51,end:4.77,shape:'M'},{start:5.22,end:5.55,shape:'E'},
    {start:5.60,end:5.95,shape:'O'},{start:6.02,end:6.30,shape:'A'},
    {start:6.40,end:6.73,shape:'I'},{start:7.15,end:7.45,shape:'A'},
    {start:7.49,end:7.75,shape:'O'}
  ],
  cues:[
    {kind:'PRESENT_ONE',start:0.25,end:2.65,target:{x:-0.96,y:0.19}},
    {kind:'EXPLAIN_BOTH',start:2.9,end:4.9},
    {kind:'PRESENT_ONE',start:5.15,end:6.95,target:{x:-0.62,y:0.40}},
    {kind:'EMPHASIS',start:7.1,end:7.9}
  ]
};
