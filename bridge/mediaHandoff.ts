// Describe requested media for VTube's shared queue. This does not generate media.
export interface AnimationMediaScene {
  id:number;
  styleId:string;
  imagePrompt?:string;
  flowPrompt?:string;
  media?: { sceneId?:string; output?:'IMAGE'|'VIDEO'; imagePrompt?:string; videoPrompt?:string;
    referenceSha256?:string[]; needsNotebookResearch?:boolean };
}
export interface AnimationMediaLineage { taskId:string; nodeId:string; sourceSha256:string }

export function buildAnimationMediaRequests(projectId:string, scenes:AnimationMediaScene[], lineage?:AnimationMediaLineage) {
  return scenes.map(scene => ({ projectId, taskId:lineage?.taskId, nodeId:lineage?.nodeId,
    sourceSha256:lineage?.sourceSha256, sceneId:scene.media?.sceneId ?? String(scene.id),
    styleId:scene.styleId, output:scene.media?.output ?? 'VIDEO',
    imagePrompt:scene.media?.imagePrompt ?? scene.imagePrompt,
    videoPrompt:scene.media?.videoPrompt ?? scene.flowPrompt,
    referenceSha256:scene.media?.referenceSha256 ?? [],
    needsNotebookResearch:scene.media?.needsNotebookResearch === true }));
}
