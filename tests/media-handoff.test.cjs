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
  }, Date, Error });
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
  assert.equal(doc.approvalState, 'DRAFT');
});
test('missing lineage remains unbound and research is opt-in', () => {
  const { buildAnimationMediaRequests } = load('mediaHandoff');
  const r = buildAnimationMediaRequests('P', [{ id:2, styleId:'S', imagePrompt:'frame' }])[0];
  assert.equal(r.nodeId, undefined); assert.equal(r.sourceSha256, undefined);
  assert.equal(r.needsNotebookResearch, false);
});
