// Review-only scene contract. It validates metadata and never executes a provider.
export const STYLE_REGISTRY_BLOB = 'f2ee4b6cc846a6de35fce3aaab4b4535a88baaf8';
export const REVIEW_STYLE_IDS = [
  "BLUE_TIE",
  "RED_TIE_TEDDY",
  "ANIME",
  "CARTOON",
  "PIXEL_ART",
  "STICK_FIGURE",
  "MOTION_COMIC",
  "CHILD_DRAWING",
  "GHIBLI_LIKE",
  "SKETCH",
  "WATERCOLOR",
  "OIL_PAINT",
  "WOODBLOCK_PRINT",
  "POP_ART",
  "CHALKBOARD",
  "WHITEBOARD_LIVE_DRAW",
  "THREE_D_RENDER",
  "CLAY",
  "FILM_NOIR",
  "CYBERPUNK",
  "PHOTO_PARALLAX",
  "FLOW_CINEMATIC",
  "ORIGAMI",
  "LOW_POLY",
  "PAPER_CUTOUT",
  "COLLAGE",
  "STICKER",
  "RANSOM_NOTE",
  "MIXED_MEDIA",
  "BLACK_WHITE_COMIC",
  "NEON",
  "KINETIC_TEXT",
  "NOTEBOOKLM_EDU",
  "PRESENTATION_PDF",
  "DOCS_SHEETS_DATA",
  "COOKING_CHARACTER_REAL",
  "DAILY_MEDITATION_SITCOM",
  "INTERIOR_WALKTHROUGH",
  "INTERIOR_STORE_SHOWCASE",
  "INTERIOR_DESIGN_TO_REALITY",
  "HYBRID_TIMELINE",
  "PICTOGRAM",
  "ISOTYPE",
  "SAFETY_SIGN",
  "FLAT_ILLUSTRATION",
  "VECTOR_ICON",
  "CORPORATE",
  "DIAGRAM",
  "MINIMALISM"
] as const;
const known = new Set<string>(REVIEW_STYLE_IDS);
const sha = (s:unknown):s is string => typeof s==='string' && /^[a-f0-9]{64}$/i.test(s);
const nonempty = (s:unknown):s is string => typeof s==='string' && s.trim().length>0;
export type DirectionMethod = 'SINGLE_STYLE'|'HYBRID'|'SPATIAL';
export type SceneDirectionReview = {
  schema:'STYLE_DIRECTION_REVIEW_V1'; status:'REVIEW_ONLY'; registryBlob:string;
  projectId:string; taskId:string; nodeId:string; sourceSha256:string;
  sceneId:string; startSec:number; endSec:number; styleId:string; method:DirectionMethod;
  route:'LOCAL_REVIEW'|'DOT_3D_OWNER_REQUIRED'; evidenceSha256?:string; ownerContract?:string;
};
export type DirectionReview = {
  schema:'STYLE_DIRECTION_REVIEW_V1'; status:'REVIEW_ONLY'; scenes:SceneDirectionReview[];
};
export type ExpectedScene = {sceneId:string; projectId?:string; styleId?:string; startSec?:number; endSec?:number};
export function validateSceneDirection(value:unknown, expected:ExpectedScene):string[] {
  const d=value as Partial<SceneDirectionReview>|null;
  if(!d || typeof d!=='object') return ['DIRECTION_REQUIRED'];
  const errors:string[]=[];
  if(d.schema!=='STYLE_DIRECTION_REVIEW_V1'||d.status!=='REVIEW_ONLY'||d.registryBlob!==STYLE_REGISTRY_BLOB)
    errors.push('DIRECTION_SCHEMA_OR_REGISTRY');
  if(!nonempty(d.projectId)||!nonempty(d.taskId)||!nonempty(d.nodeId)||!sha(d.sourceSha256))
    errors.push('DIRECTION_LINEAGE');
  if(d.sceneId!==expected.sceneId || (expected.projectId!==undefined&&d.projectId!==expected.projectId) ||
     d.styleId!==expected.styleId || d.startSec!==expected.startSec || d.endSec!==expected.endSec)
    errors.push('DIRECTION_SCENE_MISMATCH');
  if(!nonempty(d.styleId)||!known.has(d.styleId)||!['SINGLE_STYLE','HYBRID','SPATIAL'].includes(d.method||''))
    errors.push('DIRECTION_STYLE_OR_METHOD');
  if(!Number.isFinite(d.startSec)||!Number.isFinite(d.endSec)||d.startSec!<0||d.endSec!<=d.startSec!)
    errors.push('DIRECTION_TIMING');
  if(d.route==='LOCAL_REVIEW') {
    if(!sha(d.evidenceSha256)||d.styleId==='THREE_D_RENDER') errors.push('RENDER_EVIDENCE_REQUIRED');
  } else if(d.route==='DOT_3D_OWNER_REQUIRED') {
    if(d.method!=='SPATIAL'||!['3D_UE_ASSEMBLE_V1','3D_METAHUMAN_ASSEMBLE_V1'].includes(d.ownerContract||''))
      errors.push('DOT_OWNER_CONTRACT_REQUIRED');
  } else errors.push('DIRECTION_ROUTE');
  return errors;
}
export function validateDirectionReview(value:DirectionReview,projectId:string,scenes:Array<{
 id:number;styleId:string;startSec:number;endSec:number
}>):string[] {
  if(!value || value.schema!=='STYLE_DIRECTION_REVIEW_V1'||value.status!=='REVIEW_ONLY'||!Array.isArray(value.scenes))
    return ['DIRECTION_ENVELOPE'];
  if(value.scenes.length!==scenes.length) return ['DIRECTION_SCENE_COUNT'];
  const errors:string[]=[];
  for(let i=0;i<scenes.length;i++) {
    const s=scenes[i],r=value.scenes[i];
    errors.push(...validateSceneDirection(r,{sceneId:String(s.id),projectId,styleId:s.styleId,startSec:s.startSec,endSec:s.endSec}));
    if(i && (scenes[i-1].endSec>s.startSec+1e-6 || scenes[i-1].id===s.id)) errors.push('DIRECTION_SCENE_OVERLAP');
  }
  if(new Set(scenes.map(s=>s.id)).size!==scenes.length) errors.push('DIRECTION_DUPLICATE_SCENE');
  const first=value.scenes[0];
  if(first&&value.scenes.some(s=>s.projectId!==first.projectId||s.taskId!==first.taskId||
    s.nodeId!==first.nodeId||s.sourceSha256!==first.sourceSha256||s.method!==first.method)) errors.push('DIRECTION_LINEAGE_MISMATCH');
  if(first?.method==='SINGLE_STYLE'&&new Set(value.scenes.map(s=>s.styleId)).size>1) errors.push('DIRECTION_SINGLE_STYLE_MISMATCH');
  return [...new Set(errors)];
}
export type StyleCandidate = {styleId:string;intentTags:string[];evidenceSha256?:string;ownerContract?:string};
export function rankReviewStyles(intentTags:string[], candidates:StyleCandidate[]) {
  const wanted=new Set(intentTags.filter(nonempty));
  return candidates.filter(c=>known.has(c.styleId)&&((sha(c.evidenceSha256)&&c.styleId!=='THREE_D_RENDER')||
      ['3D_UE_ASSEMBLE_V1','3D_METAHUMAN_ASSEMBLE_V1'].includes(c.ownerContract||'')))
    .map(c=>({candidate:c,score:[...new Set(c.intentTags)].filter(t=>wanted.has(t)).length}))
    .filter(x=>x.score>0).sort((a,b)=>b.score-a.score||a.candidate.styleId.localeCompare(b.candidate.styleId)).slice(0,3);
}
