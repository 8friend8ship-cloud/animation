const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const vm = require('node:vm');
function load(name) {
  const source = fs.readFileSync(path.join(__dirname, '../bridge', name + '.ts'), 'utf8');
  const code = ts.transpileModule(source, { compilerOptions:{ module:ts.ModuleKind.CommonJS } }).outputText;
  const exports = {};
  vm.runInNewContext(code, { exports, require:id => {
    if (id === './mediaHandoff') return load('mediaHandoff');
    throw Error('Unexpected import: '+id);
  }, Date, Error, TextEncoder, Uint8Array, atob, crypto:require('node:crypto').webcrypto });
  return exports;
}
test('storyboard emits source-bound media requests without generating', () => {
  const { buildStoryboardBridgeDocument } = load('storyboardBridge');
  const doc = buildStoryboardBridgeDocument({ projectId:'P', projectName:'test', approvalState:'DRAFT',
    language:'ko', synopsis:'', fullScript:'scene', metadata:{ mediaLineage:{ taskId:'T', nodeId:'N', sourceSha256:'a'.repeat(64) } },
    scenes:[{ id:1, startSec:0, endSec:4, durationSec:4, narrationText:'scene', styleId:'S',
      narrationMode:'STOCK_TTS', visualIntent:'room', approved:false,
      media:{ sceneId:'S1', output:'VIDEO', imagePrompt:'frame', videoPrompt:'move' } }] });
  const request = doc.metadata.mediaRequests[0];
  assert.equal(request.projectId, 'P'); assert.equal(request.sceneId, 'S1');
  assert.equal(request.nodeId, 'N'); assert.equal(request.videoPrompt, 'move');
  assert.equal(request.renderSpec.aspectRatio, '16:9'); assert.equal(request.renderSpec.durationSeconds, 8);
  assert.equal(doc.approvalState, 'DRAFT');
});
test('Flow requires a bound owner and verifies returned bytes and job identity', async () => {
  const {createHash}=require('node:crypto');
  const sha=s=>createHash('sha256').update(s).digest('hex');
  const flow=load('flowMediaRuntime'),work={purpose:'FRAME_IMAGE',sceneIndex:1,prompt:'frame',
    aspectRatio:'16:9',references:[],output:'IMAGE'};
  const context={projectId:'P',taskId:'T',nodeId:'N',sceneId:'S',styleId:'C',sourceSha256:sha('source')};
  await assert.rejects(flow.requestAnimationFlow(work),/연결되지/);
  flow.configureAnimationFlowOwner({resolve:async()=>context,execute:async plan=>{
    const material=JSON.stringify(['HD_MEDIA_PIPELINE_V1','P','T','N','S',sha('source'),'C',[],
      ['16:9','image/png',null],'FLOW_IMAGE','frame',null,'']);
    return {key:sha(material),sha256:sha('hello'),qc:'PASS',dataUrl:'data:image/png;base64,aGVsbG8='};
  }});
  assert.equal(await flow.requestAnimationFlow(work),'data:image/png;base64,aGVsbG8=');
  flow.configureAnimationFlowOwner({resolve:async()=>context,execute:async()=>({
    key:'0'.repeat(64),sha256:sha('hello'),qc:'PASS',dataUrl:'data:image/png;base64,aGVsbG8='})});
  await assert.rejects(flow.requestAnimationFlow(work),/RECEIPT_MISMATCH/);
  await assert.rejects(flow.requestAnimationFlow({...work,output:'VIDEO',durationSeconds:8}),/IMAGE_BINDING_REQUIRED/);
});
test('missing lineage remains unbound and research is opt-in', () => {
  const { buildAnimationMediaRequests } = load('mediaHandoff');
  const r = buildAnimationMediaRequests('P', [{ id:2, styleId:'S', imagePrompt:'frame' }])[0];
  assert.equal(r.nodeId, undefined); assert.equal(r.sourceSha256, undefined);
  assert.equal(r.needsNotebookResearch, false);
});
