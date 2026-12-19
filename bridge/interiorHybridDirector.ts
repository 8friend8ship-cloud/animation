// Planning adapter for the existing V-tube -> Animation -> Dot handoff.
// Registry entries must be supplied by the owning pack's readback adapter.
// This function never opens Chrome, grants approval, renders, or publishes.
import { DRYWRITER_REUSE_STYLES } from '../hybrid/presets.ts';
import { reviewSceneRenderHandoff } from './sceneRenderHandoff.ts';

type Platform = 'YOUTUBE_LONG' | 'YOUTUBE_SHORTS' | 'INSTAGRAM_REELS' | 'TIKTOK' | 'NAVER_CLIP' | 'THREADS';
type Intent = 'SPACE_TOUR' | 'PROCESS' | 'DETAIL' | 'COMPARISON' | 'EXPLAIN' | 'STORY' | 'SPATIAL';
type Use = 'PRIVATE_REVIEW' | 'PUBLIC_VIDEO';
type Asset = {
  id: string;
  kind: 'SITE_VIDEO' | 'SITE_PHOTO' | 'STOCK_VIDEO' | 'ILLUSTRATION' | 'ORIGINAL_3D';
  uri: string;
  sha256: string;
  receiptId: string;
  allowedUses: Use[];
  platforms: Platform[];
  licenseReceiptId?: string;
  availableEndSec?: number;
};
type Reference = {
  id: string;
  url: string;
  state: 'METADATA_REVIEWED' | 'PLUGIN_REPORTED' | 'DIRECT_MEDIA_REVIEWED';
  receiptId: string;
  startMs?: number;
  endMs?: number;
};
type Persona = { id: string; state: string; approvalReceiptId: string; voiceIds: string[]; allowedUses: Use[] };
type Voice = { id: string; state: string; approvalReceiptId: string; sha256: string; allowedUses: Use[] };
type Space = {
  id: string; state: string; owner: string; approvalReceiptId: string;
  projectId: string; sourceSha256: string; sceneIds: number[];
  existingMap: string; assetManifest: string; anchors: string; materials: string;
  approvedCharacterId?: string;
};
type ChromeRoute = {
  id: string; state: string; kind: 'FLOW_IMAGE' | 'VEO_VIDEO';
  receiptId: string; governorId: string; maxParallel: number; paid: boolean;
};
type Audio = { id: string; kind: 'SFX' | 'BGM'; licenseReceiptId: string; allowedUses: Use[] };
type Scene = {
  id: number; startSec: number; endSec: number; intent: Intent; visualIntent: string;
  assetId: string; referenceIds: string[]; showPersona?: boolean;
  sourceRange?: {startSec: number; endSec: number};
  personaMotion?: 'IDLE' | 'NOD' | 'POINT';
  spatialPlanId?: string; lockedStyleId?: string; sfxId?: string;
  annotation?: { text: string; x: number; y: number; startSec: number; endSec: number };
  generation?: { kind: 'FLOW_IMAGE' | 'VEO_VIDEO'; routeId: string };
};
export type InteriorDirectionInput = {
  projectId: string; contentId: string; taskId: string; nodeId: string; sourceSha256: string; synopsis: string;
  platform: Platform; use: Use; scenes: Scene[]; references: Reference[];
  registry: {
    styleIds: string[]; assets: Asset[]; personas: Persona[]; voices: Voice[];
    spaces: Space[]; chromeRoutes: ChromeRoute[]; audio: Audio[];
  };
  personaId?: string; voiceId?: string; bgmId?: string;
  thumbnailAssetId: string; seriesId?: string;
};

const platforms: Platform[] = ['YOUTUBE_LONG','YOUTUBE_SHORTS','INSTAGRAM_REELS','TIKTOK','NAVER_CLIP','THREADS'];
const intents: Intent[] = ['SPACE_TOUR','PROCESS','DETAIL','COMPARISON','EXPLAIN','STORY','SPATIAL'];
const text = (v: unknown): v is string => typeof v === 'string' && !!v.trim();
const sha = (v: unknown): v is string => typeof v === 'string' && /^[a-f0-9]{64}$/i.test(v);
const hold = (code: string): never => { throw new Error('HOLD_INTERIOR_DIRECTION_' + code); };
const byId = <T extends {id: string}>(items: T[], id: string, label: string): T => {
  const matches = items.filter(x => x.id === id);
  if (matches.length !== 1) return hold(label);
  return matches[0];
};

function chooseStyle(intent: Intent, kind: Asset['kind'], available: Set<string>): string {
  if (intent === 'SPATIAL') return available.has('THREE_D_RENDER') ? 'THREE_D_RENDER' : hold('STYLE');
  // Reuse the existing Animation presets. Scene choices follow the synopsis and source.
  const preference = kind === 'SITE_PHOTO'
    ? ['photo-parallax','hybrid']
    : kind === 'ILLUSTRATION' && intent === 'EXPLAIN' ? ['whiteboard','hybrid']
    : kind === 'ILLUSTRATION' && intent === 'STORY' ? ['motion-comic','hybrid']
    : ['hybrid'];
  const presetIds = new Set(DRYWRITER_REUSE_STYLES.map(s => s.id as string));
  return preference.find(s => available.has(s) && presetIds.has(s)) || hold('STYLE');
}

function styleReason(styleId: string, intent: Intent): string {
  if (styleId === 'photo-parallax') return '사진의 소재와 공간 깊이를 중심으로 세부를 설명한다.';
  if (styleId === 'whiteboard') return '설명에 필요한 도식만 순서대로 표시한다.';
  if (styleId === 'motion-comic') return '장면의 반응과 이야기 순서를 간단한 컷으로 보여준다.';
  if (styleId === 'THREE_D_RENDER') return '승인된 공간 계획의 카메라와 동작을 Dot에 전달한다.';
  return intent === 'PROCESS' || intent === 'COMPARISON'
    ? '실제 자료의 동작과 비교를 중심으로 필요한 표시만 덧붙인다.'
    : '현장 화면을 중심으로 시선 이동과 짧은 설명을 연결한다.';
}

export function planInteriorDirection(input: InteriorDirectionInput) {
  if (![input.projectId,input.contentId,input.taskId,input.nodeId,input.synopsis].every(text) || !sha(input.sourceSha256) ||
      !platforms.includes(input.platform) || !['PRIVATE_REVIEW','PUBLIC_VIDEO'].includes(input.use) ||
      !Array.isArray(input.scenes) || !input.scenes.length) hold('IDENTITY');
  const r = input.registry;
  if (!r || ![r.styleIds,r.assets,r.personas,r.voices,r.spaces,r.chromeRoutes,r.audio,input.references].every(Array.isArray))
    hold('REGISTRY_REQUIRED');
  const styles = new Set(r.styleIds);
  const refs = new Map<string, Reference>();
  const warnings: string[] = [];
  for (const ref of input.references) {
    if (!text(ref.id) || refs.has(ref.id) || !/^https:\/\//.test(ref.url) || !text(ref.receiptId) ||
        !['METADATA_REVIEWED','PLUGIN_REPORTED','DIRECT_MEDIA_REVIEWED'].includes(ref.state)) hold('REFERENCE');
    if (ref.state !== 'METADATA_REVIEWED' &&
        (!Number.isFinite(ref.startMs) || !Number.isFinite(ref.endMs) || ref.startMs! < 0 || ref.endMs! <= ref.startMs!))
      hold('REFERENCE_TIMECODE');
    if (ref.state === 'METADATA_REVIEWED') warnings.push('VISUAL_REVIEW_PENDING:' + ref.id);
    if (ref.state === 'PLUGIN_REPORTED') warnings.push('DIRECT_VISUAL_REVIEW_PENDING:' + ref.id);
    refs.set(ref.id, ref);
  }
  const checkAsset = (id: string) => {
    const a = byId(r.assets,id,'ASSET');
    if (!sha(a.sha256) || !text(a.uri) || !text(a.receiptId) || !a.allowedUses.includes(input.use) ||
        !a.platforms.includes(input.platform) ||
        (a.kind === 'STOCK_VIDEO' && !text(a.licenseReceiptId))) hold('ASSET_RIGHTS');
    return a;
  };
  let voice: Voice | undefined;
  let persona: Persona | undefined;
  if (input.voiceId) {
    voice = byId(r.voices,input.voiceId,'VOICE');
    if (voice.state !== 'APPROVED' || !text(voice.approvalReceiptId) || !sha(voice.sha256) ||
        !voice.allowedUses.includes(input.use)) hold('VOICE_APPROVAL');
  } else warnings.push('VOICE_APPROVAL_PENDING');
  if (input.personaId) {
    persona = byId(r.personas,input.personaId,'PERSONA');
    if (persona.state !== 'APPROVED' || !text(persona.approvalReceiptId) ||
        !persona.allowedUses.includes(input.use) || !voice || !persona.voiceIds.includes(voice.id))
      hold('PERSONA_VOICE_APPROVAL');
  }
  const checkAudio = (id: string, kind: Audio['kind']) => {
    const a = byId(r.audio,id,'AUDIO');
    if (a.kind !== kind || !text(a.licenseReceiptId) || !a.allowedUses.includes(input.use)) hold('AUDIO_RIGHTS');
    return a.id;
  };
  const bgmId = input.bgmId ? checkAudio(input.bgmId,'BGM') : undefined;
  let end = 0;
  const ids = new Set<number>();
  const scenes = input.scenes.map(s => {
    if (!Number.isInteger(s.id) || ids.has(s.id) || !Number.isFinite(s.startSec) ||
        !Number.isFinite(s.endSec) || s.startSec !== end || s.endSec <= s.startSec ||
        !intents.includes(s.intent) || !text(s.visualIntent)) hold('SCENE');
    ids.add(s.id);
    end = s.endSec;
    const asset = checkAsset(s.assetId);
    if (asset.kind === 'SITE_VIDEO' || asset.kind === 'STOCK_VIDEO') {
      const range = s.sourceRange;
      if (!range || !Number.isFinite(range.startSec) || !Number.isFinite(range.endSec) ||
          !Number.isFinite(asset.availableEndSec) || range.startSec < 0 ||
          range.endSec <= range.startSec || range.endSec > asset.availableEndSec!) hold('SOURCE_RANGE');
    }
    if (!Array.isArray(s.referenceIds) || !s.referenceIds.length || s.referenceIds.some(id => !refs.has(id)))
      hold('SCENE_REFERENCE');
    if (s.showPersona && !persona) hold('PERSONA_REQUIRED');
    if (s.personaMotion && (!s.showPersona || !['IDLE','NOD','POINT'].includes(s.personaMotion)))
      hold('PERSONA_MOTION');
    const styleId = chooseStyle(s.intent,asset.kind,styles);
    if (s.lockedStyleId && s.lockedStyleId !== styleId) hold('APPROVED_STYLE_LOCK');
    let space: Space | undefined;
    if (s.intent === 'SPATIAL') {
      if (!s.spatialPlanId) hold('DOT_PLAN');
      space = byId(r.spaces,s.spatialPlanId!,'DOT_PLAN');
      if (space.state !== 'APPROVED' || space.owner !== 'DOT' || !text(space.approvalReceiptId) ||
          space.projectId !== input.projectId || space.sourceSha256 !== input.sourceSha256 ||
          !space.sceneIds.includes(s.id) ||
          ![space.existingMap,space.assetManifest,space.anchors,space.materials].every(text)) hold('DOT_PLAN_SCOPE');
      if (s.showPersona && space.approvedCharacterId !== persona?.id) hold('DOT_CHARACTER_SCOPE');
    }
    if (s.showPersona && !space && asset.kind !== 'SITE_PHOTO') hold('PHOTO_EXPLAINER_REQUIRED');
    if (s.annotation) {
      const a = s.annotation;
      if (!text(a.text) || ![a.x,a.y,a.startSec,a.endSec].every(Number.isFinite) ||
          a.x < 0 || a.x > 1 || a.y < 0 || a.y > 1 ||
          a.startSec < s.startSec || a.endSec > s.endSec || a.endSec <= a.startSec) hold('ANNOTATION');
    }
    let chrome: undefined | {routeId: string; kind: ChromeRoute['kind']; governorId: string; maxInFlight: number};
    if (s.generation) {
      if (space) hold('DOT_CHROME_CONFLICT');
      const route = byId(r.chromeRoutes,s.generation.routeId,'CHROME_ROUTE');
      if (route.state !== 'VERIFIED' || route.kind !== s.generation.kind || route.paid !== false ||
          !text(route.receiptId) || !text(route.governorId) ||
          !Number.isInteger(route.maxParallel) || route.maxParallel < 1) hold('CHROME_ROUTE');
      chrome = {routeId:route.id,kind:route.kind,governorId:route.governorId,maxInFlight:Math.min(15,route.maxParallel)};
    }
    return {
      id:s.id,startSec:s.startSec,endSec:s.endSec,styleId,visualIntent:s.visualIntent,
      assetId:asset.id,assetUri:asset.uri,assetSha256:asset.sha256,assetReceiptId:asset.receiptId,
      ...(s.sourceRange ? {sourceRange:s.sourceRange} : {}),
      referenceIds:[...s.referenceIds],styleReason:styleReason(styleId,s.intent),
      presentation:s.showPersona ? (space ? 'SPATIAL_METAHUMAN' : 'PHOTO_SIDE_EXPLAINER') : 'VOICE_OVER',
      ...(s.showPersona ? {personaId:persona!.id,motion:s.personaMotion ?? 'IDLE',
        ...(space ? {} : {side:'RIGHT',maxWidthPct:20})} : {}),
      ...(space ? {spatialPlanId:space.id,spatialApprovalReceiptId:space.approvalReceiptId} : {}),
      ...(s.annotation ? {arrow:s.annotation} : {}),
      ...(s.sfxId ? {sfxId:checkAudio(s.sfxId,'SFX'),sfxAtSec:s.startSec} : {}),
      ...(chrome ? {chrome} : {}),
    };
  });
  const thumbnail = checkAsset(input.thumbnailAssetId);
  if (thumbnail.kind !== 'SITE_PHOTO' && thumbnail.kind !== 'ILLUSTRATION' && thumbnail.kind !== 'ORIGINAL_3D')
    hold('THUMBNAIL_STILL_REQUIRED');
  const spatial = scenes.some(s => !!s.spatialPlanId);
  const method = spatial ? 'SPATIAL' : new Set(scenes.map(s=>s.styleId)).size > 1 ? 'HYBRID' : 'SINGLE_STYLE';
  const handoff = reviewSceneRenderHandoff({
    projectId:input.projectId,taskId:input.taskId,nodeId:input.nodeId,sourceSha256:input.sourceSha256,
    method,registryStyleIds:r.styleIds,allowGenerativeRoute:false,allowPaidApi:false,
    scenes:scenes.map(s => ({
      id:s.id,startSec:s.startSec,endSec:s.endSec,styleId:s.styleId,visualIntent:s.visualIntent,
      needsSpatial:!!s.spatialPlanId,
      engineContext:{hasQualifiedSeed:true,needsIdentityLock:!!s.personaId,needsPreciseMotion:!!s.personaId},
    })),
  });
  if (handoff.status === 'HOLD') hold('ANIMATION_HANDOFF:' + handoff.errors.join(','));
  return {
    schema:'INTERIOR_HYBRID_DIRECTION_V1' as const,status:'REVIEW_ONLY' as const,
    projectId:input.projectId,contentId:input.contentId,taskId:input.taskId,nodeId:input.nodeId,
    sourceSha256:input.sourceSha256,synopsis:input.synopsis,
    platform:input.platform,use:input.use,method,scenes,voiceId:voice?.id ?? null,
    voiceSha256:voice?.sha256 ?? null,voiceApprovalReceiptId:voice?.approvalReceiptId ?? null,
    personaId:persona?.id ?? null,personaApprovalReceiptId:persona?.approvalReceiptId ?? null,
    bgm: bgmId ? {id:bgmId,duckUnderVoice:true} : null,
    thumbnail:{assetId:thumbnail.id,uri:thumbnail.uri,sha256:thumbnail.sha256,seriesId:input.seriesId ?? null,
      aspect:input.platform === 'YOUTUBE_LONG' ? '16:9' : '9:16'},
    renderHandoff:handoff, warnings:[...new Set(warnings)],
  };
}
