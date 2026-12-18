import type { AnimationFlowOwner, FlowWork } from './flowMediaRuntime';
import {scopeForOwner,referenceHashes,postFlowOwner} from './flowOwnerClient';

export function createAnimationFlowOwner():AnimationFlowOwner {
  const request=async(work:FlowWork)=>({app:'ANIMATION',purpose:work.purpose,output:work.output,
    scope:await scopeForOwner(work.scope),referenceSha256:await referenceHashes(work.references)});
  return {
    resolve:async work=>postFlowOwner('resolve',await request(work)),
    execute:async (plan,work)=>postFlowOwner('execute',{...await request(work),
      prompt:work.prompt,renderSpec:plan.renderSpec})
  };
}
