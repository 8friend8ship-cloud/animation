/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
/* tslint:disable */
import React, {ChangeEvent, useEffect, useRef, useState, useCallback} from 'react';
import {GoogleGenAI, Modality, Type} from '@google/genai';
import GIF from 'gif.js';
import JSZip from 'jszip';
import {styleCatalog, styleIds, styleById, extraPrompts, normalizeScenePlan, createImageJobs, resolveImageResults, ImageBridgeJob, P14_PENDING_KEY, parsePendingImageJobs, serializePendingImageJobs, readReviewProject} from './bridge/sceneStylePlan';
import {createBrowserH264MP4Encoder} from './bridge/h264BrowserEncoder';
import {
  ArrowLeft,
  Bot,
  Brush,
  Download,
  Eraser,
  Feather,
  FileText,
  Film,
  Grid3X3,
  Hand,
  ImageUp,
  Laugh,
  LoaderCircle,
  Music2,
  Palette,
  Pause,
  PenTool,
  PersonStanding,
  Play,
  Plus,
  RectangleHorizontal,
  RectangleVertical,
  RotateCcw,
  SendHorizontal,
  Settings2,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  X,
  Clapperboard,
  Droplet,
  Cuboid,
  Paintbrush,
  Camera,
  RadioTower,
  PaintBucket,
  GalleryThumbnails,
  Smile,
  Moon,
  Box,
  Scroll,
  Stamp,
  Sticker,
  Zap,
  Scissors,
  Edit3,
  Newspaper,
  Paperclip,
  Layers,
  Signpost,
  BarChart3,
  TriangleAlert,
  Monitor,
  Presentation,
  Network,
  MonitorPlay,
  Shapes,
} from 'lucide-react';

const getAI = () => {
  const key = process.env.GEMINI_API_KEY || process.env.API_KEY;
  if (!key) {
    throw new Error('Gemini API 키가 설정되지 않았습니다. 설정(Settings) 메뉴의 Secrets 섹션에서 GEMINI_API_KEY를 추가해 주세요.');
  }
  return new GoogleGenAI({ apiKey: key });
};

// Resolve the existing Gemini client only when a provider operation is requested.

const BLUE_TIE_BASE_IMAGE_DATA_URL = 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI5NjAiIGhlaWdodD0iNTQwIiB2aWV3Qm94PSIwIDAgOTYwIDU0MCI+CiAgPHJlY3Qgd2lkdGg9Ijk2MCIgaGVpZGhodD0iNTQwIiIGZpbGw9Im5vbmUiLz4KICA8ZyBzdHJva2U9IiMwMDAiIHN0cm9rZS13aWR0aD0iMTAiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCI+CiAgICA8cGF0aCBkPSJNNDgwIDMzMHYxMDAiIGZpbGw9Im5vbmUiLz4KICAgIDxwYXRoIGQ9Im00MjAgMzgwIDYwLTMwIDYwIDMwIiBmaWxsPSJub25lIi8+CiAgICA8cGF0aCBkPSJtNDQwIDQ4MCA0MC01MCA0MCA1MCINCiAgICAgIGZpbGw9Im5vbmUiLz4KICAgIDxjaXJjbGUgY3g9IjQ4MCIgY3k9IjI1MCIgcj0iODAiIGZpbGw9IiM0Mjg1ZjQiLz4KICAgIDxwYXRoIGQ9Im00ODAgMzMwLTIwIDIwIDIwIDQwIDIwLTQwLTIwLTIweiIgZmlsbD0iI2RiNDQzNyIgc3Ryb2tlLXdpZHRoPSI1Ii8+CiAgPC9nPgo8L3N2Zz4=';
const RED_TIE_TEDDY_BASE_IMAGE_DATA_URL = 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI5NjAiIGhlaWdodD0iNTQwIiB2aWV3Qm94PSIwIDAgOTYwIDU0MCI+CiAgPHJlY3Qgd2lkdGg9Ijk2MCIgaGVpZ2h0PSI1NDAiIGZpbGw9Im5vbmUiLz4KICA8ZyB0cmFuc2Zvcm09InRyYW5zbGF0ZSg0ODAgMjcwKSBzY2FsZSgxLjUpIiBzdHJva2U9IiMwMDAiIHN0cm9rZS13aWR0aD0iNiIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIiBzdHJva2UtbGluZWpvaW49InJvdW5kIj4KICAgIDxnIGZpbGw9IiM4ZDZlNjMiPgogICAgICA8Y2lyY2xlIGN4PSIwIiBjeT0iLTMwIiByPSI3MCIvPgogICAgICA8Y2lyY2xlIGN4PSItNjAiIGN5PSItODAiIHI9IjI1Ii8+CiAgICAgIDxjaXJjbGUgY3g9IjYwIiBjeT0iLTgwIiByPSIyNSIvPgogICAgICA8ZWxsaXBzZSBjeD0iMCIgY3k9IjgwIiByeD0iNTAiIHJ5PSI2MCIvPgogICAgPC9nPgogICAgPGNpcmNsZSBjeD0iLTI1IiBjeT0iLTQwIiByPSIxMCIgZmlsbD0iI2ZmZiIvPgogICAgPGNpcmNsZSBjeD0iMjUiIGN5PSItNDAiIHI9IjEwIiBmaWxsPSIjZmZmIi8+CiAgICA8Y2lyY2xlIGN4PSItMjUiIGN5PSItNDAiIHI9IjQiIGZpbGw9IiMwMDAiLz4KICAgIDxjaXJjbGUgY3g9IjI1IiBjeT0iLTQwIiByPSI0IiBmaWxsPSIjMDAwIi8+CiAgICA8ZWxsaXBzZSBjeD0iMCIgY3k9Ii01IiByeD0iMjUiIHJ5PSIyMCIgZmlsbD0iI2VmZWJlOSIvPgogICAgPHBhdGggZD0iTTAgLTUgcSA1IDUgMCAxMCBxIC01IC01IDAgLTEweiIgZmlsbD0iIzAwMCIvPgogICAgPHBhdGggZD0iTS0yMCAyMCBBIDIwIDEwIDAgMCAwIDIwIDIwIiBmaWxsPSJub25lIiBzdHJva2Utd2lkdGg9IjQiLz4KICA8L2c+Cjwvc3ZnPg==';


function parseError(error: unknown): string {
  if (typeof error === 'string') {
    try {
      const parsed = JSON.parse(error);
      return parsed.message || error;
    } catch (e) {
      return error;
    }
  }
  if (error instanceof Error) {
    return error.message;
  }
  return '알 수 없는 오류가 발생했습니다.';
}

const blobToBase64 = (blob: Blob): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64string = reader.result as string;
      resolve(base64string.split(',')[1]);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
};

class IndexedDBHelper {
  private dbName = 'animation_studio_indexed_db';
  private dbVersion = 1;

  private getDB(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(this.dbName, this.dbVersion);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('media')) {
          db.createObjectStore('media');
        }
      };
    });
  }

  async set(key: string, value: any): Promise<void> {
    try {
      const db = await this.getDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction('media', 'readwrite');
        const store = tx.objectStore('media');
        const req = store.put(value, key);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
    } catch (e) {
      console.warn('IndexedDB set failed:', e);
    }
  }

  async get(key: string): Promise<any> {
    try {
      const db = await this.getDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction('media', 'readonly');
        const store = tx.objectStore('media');
        const req = store.get(key);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    } catch (e) {
      console.warn('IndexedDB get failed:', e);
      return null;
    }
  }

  async delete(key: string): Promise<void> {
    try {
      const db = await this.getDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction('media', 'readwrite');
        const store = tx.objectStore('media');
        const req = store.delete(key);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
    } catch (e) {
      console.warn('IndexedDB delete failed:', e);
    }
  }

  async clear(): Promise<void> {
    try {
      const db = await this.getDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction('media', 'readwrite');
        const store = tx.objectStore('media');
        const req = store.clear();
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
    } catch (e) {
      console.warn('IndexedDB clear failed:', e);
    }
  }
}

const idb = new IndexedDBHelper();

const CREATIVE_IMAGE_SYSTEM_INSTRUCTION =
  'You are an expert digital artist and illustrator. Your task is to create a visually appealing and high-quality image based on the user\'s prompt. CRITICAL RULE: The output MUST be a purely visual image. It must NOT contain any text, letters, numbers, or characters of ANY language. This is absolute. You MUST strictly adhere to the requested aspect ratio.';

const SCENE_ANIMATION_SYSTEM_INSTRUCTION = `You are a world-class animation director. Transform a single static keyframe into a short animated scene.
- Return the complete sequence of images as requested (frame count).
- Maintain object permanence and visual consistency.
- No text allowed.`;

// Helper to get a stable preview URL for styles
const getStylePreviewUrl = (_styleName:string,_prompt:string) => 'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="#e2e8f0"/><path d="M50 240L140 100L200 180L250 120V240Z" fill="#94a3b8"/><text x="150" y="280" text-anchor="middle" font-size="14">PREVIEW NOT VERIFIED</text></svg>');

type StyleCategory = '캐릭터/애니' | '예술/회화' | '3D/질감' | '디자인/심볼' | '분위기' | '교육/전문';

const STYLE_CATEGORIES: StyleCategory[] = ['캐릭터/애니', '예술/회화', '3D/질감', '디자인/심볼', '분위기', '교육/전문'];

const LEGACY_ANIMATION_STYLES: { name: string; prompt: string; icon: React.ElementType; category: StyleCategory; baseImage?: string }[] = [
  // 캐릭터/애니
  { name: '블루 타이', prompt: 'Rough SD character style with blue round head and red tie, black hand-drawn outlines.', icon: Bot, category: '캐릭터/애니', baseImage: BLUE_TIE_BASE_IMAGE_DATA_URL },
  { name: '레드타이 테디', prompt: 'Meme-style comical reaction cartoon, exaggerated expressions, rough black outlines.', icon: Laugh, category: '캐릭터/애니', baseImage: RED_TIE_TEDDY_BASE_IMAGE_DATA_URL },
  { name: '애니메이션', prompt: 'Modern Japanese anime style, vibrant colors, sharp lines.', icon: Film, category: '캐릭터/애니' },
  { name: '카툰', prompt: 'Bubbly American cartoon style, soft rounded shapes, simple bright colors.', icon: Brush, category: '캐릭터/애니' },
  { name: '픽셀아트', prompt: 'Retro 16-bit pixel art style.', icon: Grid3X3, category: '캐릭터/애니' },
  { name: '막대인간', prompt: 'Simple black and white stick figure minimalist style.', icon: PersonStanding, category: '캐릭터/애니' },
  
  // 예술/회화
  { name: '아이가 그린 그림', prompt: 'Children\'s crayon drawing style, colorful, messy, creative, white paper background, simple shapes.', icon: Smile, category: '예술/회화' },
  { name: '지브리', prompt: 'Painterly Ghibli-inspired style, soft lighting, nostalgic feel.', icon: Feather, category: '예술/회화' },
  { name: '스케치', prompt: 'Rough pencil sketch style, energetic hatching.', icon: PenTool, category: '예술/회화' },
  { name: '수채화', prompt: 'Soft watercolor painting, bleeding colors, textured paper.', icon: Droplet, category: '예술/회화' },
  { name: '유화', prompt: 'Classic oil painting style, visible brushstrokes, rich textures.', icon: GalleryThumbnails, category: '예술/회화' },
  { name: '판화', prompt: 'Traditional woodblock print style, bold lines, limited color palette.', icon: Stamp, category: '예술/회화' },
  { name: '팝아트', prompt: 'Bold and colorful pop art style, inspired by Andy Warhol, using Ben-Day dots and vibrant colors.', icon: PaintBucket, category: '예술/회화' },
  { name: '칠판 낙서', prompt: 'White chalk drawing on a green blackboard, dusty texture, rough lines.', icon: Edit3, category: '예술/회화' },

  // 3D/질감
  { name: '3D 렌더', prompt: 'High-quality 3D render, cinematic lighting, detailed textures.', icon: Cuboid, category: '3D/질감' },
  { name: '클레이', prompt: 'Digital claymation style, visible fingerprints, stop-motion look.', icon: Paintbrush, category: '3D/질감' },
  { name: '종이접기', prompt: 'Origami style, folded paper texture, geometric shapes, soft shadows.', icon: Scroll, category: '3D/질감' },
  { name: '로우 폴리', prompt: 'Low poly 3D art, flat shading, geometric aesthetic, minimalistic.', icon: Box, category: '3D/질감' },
  { name: '페이퍼 컷아웃', prompt: 'Paper cut-out animation style, visible scissor cuts, construction paper texture, lo-fi aesthetic, South Park style, flat layers with drop shadows.', icon: Scissors, category: '3D/질감' },
  { name: '콜라주', prompt: 'Mixed media collage style, cut-out paper texture, eclectic mix of elements.', icon: Layers, category: '3D/질감' },
  { name: '스티커', prompt: 'Die-cut sticker art style, white borders, vibrant vector colors.', icon: Sticker, category: '3D/질감' },
  { name: '랜섬 노트', prompt: 'Ransom note style, letters cut out from magazines with different fonts and sizes, chaotic layout, paper textures, collage aesthetic.', icon: Newspaper, category: '3D/질감' },
  { name: '믹스드 미디어', prompt: 'Mixed media collage style, stick figures interacting with real receipts, graphs, and newspaper clippings, dry and factual aesthetic, 2D and photo blend.', icon: Paperclip, category: '3D/질감' },

  // 디자인/심볼 (New additions)
  { name: '픽토그램', prompt: 'Pictogram style, simple black and white, universal symbol design, flat shapes, no detail, clear communication.', icon: Signpost, category: '디자인/심볼' },
  { name: '아이소타입', prompt: 'Isotype style, statistical graphic symbol, simplified repeated figures, flat design, infographic aesthetic.', icon: BarChart3, category: '디자인/심볼' },
  { name: '세이프티 사인', prompt: 'Safety signage style, high contrast yellow black red, warning symbol aesthetic, bold geometric shapes.', icon: TriangleAlert, category: '디자인/심볼' },
  { name: '플랫 일러스트', prompt: 'Flat illustration style, 2D, no gradients, clean lines, modern digital art, minimalist.', icon: Monitor, category: '디자인/심볼' },
  { name: '벡터 아이콘', prompt: 'Vector icon style, flat color background, simple geometric construction, clean lines, app icon aesthetic.', icon: Shapes, category: '디자인/심볼' },
  { name: '코퍼레이트', prompt: 'Corporate PowerPoint design style, clean layout, professional, bullet points visual style, charts, blue and grey tones.', icon: Presentation, category: '디자인/심볼' },
  { name: '다이어그램', prompt: 'Diagrammatic style, flowcharts, arrows, geometric shapes, logical connection lines, schematic look.', icon: Network, category: '디자인/심볼' },
  { name: '미니멀리즘', prompt: 'Minimalist keynote slide style, vast negative space, single focal point, high impact, Steve Jobs presentation style.', icon: MonitorPlay, category: '디자인/심볼' },

  // 분위기
  { name: '흑백 만화', prompt: 'High contrast black and white comic book style, ink lines, manga style, screen tones.', icon: Moon, category: '분위기' },
  { name: '필름 누아르', prompt: 'High-contrast black and white, dramatic shadows, 1940s film noir style.', icon: Camera, category: '분위기' },
  { name: '사이버펑크', prompt: 'Cyberpunk art style, neon lights, futuristic cityscapes, high-tech details.', icon: RadioTower, category: '분위기' },
  { name: '네온', prompt: 'Glowing neon lines against a dark background, futuristic and bright.', icon: Zap, category: '분위기' },
];


const STYLE_NAME_ALIAS: Record<string,string> = {'지브리':'GHIBLI_LIKE'};
const legacyWithIds = LEGACY_ANIMATION_STYLES.map(s=>({...s,id:STYLE_NAME_ALIAS[s.name] ?? styleCatalog.find(c=>c.nameKo===s.name)?.id ?? ''}));
const ANIMATION_STYLES = [...legacyWithIds, ...styleCatalog.filter(c=>!legacyWithIds.some(s=>s.id===c.id)).map(c=>({id:c.id,name:c.nameKo,prompt:extraPrompts[c.id]??c.nameKo,icon:Palette,category:'교육/전문' as StyleCategory,baseImage:undefined}))];
const stylePromptFor = (id:string|undefined,fallback:string|null)=>ANIMATION_STYLES.find(s=>s.id===id)?.prompt ?? fallback ?? 'detailed digital art';

type AspectRatio = '16:9' | '9:16';
type ActiveTool = 'pen' | 'eraser' | 'ai-eraser' | 'pan';
type SynopsisScene = { title: string; prompt: string; styleId?: string; durationMs?: number };
type ViewMode = 'timeline' | 'editor';
type GenerationConfig = { type: 'audio' | 'script'; data: any };

type Mp4Resolution = 540 | 720 | 1080;
const mp4Dimensions = (aspect: AspectRatio, shortEdge: Mp4Resolution) => {
  const longEdge = Math.round(shortEdge * 16 / 9);
  return aspect === '16:9' ? {width: longEdge, height: shortEdge} : {width: shortEdge, height: longEdge};
};

const ASPECT_RATIOS = {
  '16:9': {width: 960, height: 540},
  '9:16': {width: 540, height: 960},
};

function decode(base64: string) {
  const binaryString = atob(base64);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number,
  numChannels: number,
): Promise<AudioBuffer> {
  const dataInt16 = new Int16Array(data.buffer);
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
}

function createWavBlob(pcmData: Uint8Array, sampleRate: number, numChannels: number): Blob {
  const bitsPerSample = 16;
  const dataSize = pcmData.length;
  const buffer = new ArrayBuffer(44);
  const view = new DataView(buffer);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const byteRate = sampleRate * blockAlign;
  view.setUint32(0, 0x52494646, false);
  view.setUint32(4, 36 + dataSize, true);
  view.setUint32(8, 0x57415645, false);
  view.setUint32(12, 0x666d7420, false);
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  return new Blob([view.buffer, pcmData], {type: 'audio/wav'});
}

export default function Home() {
  const [viewMode, setViewMode] = useState<ViewMode>('timeline');
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const [activeTool, setActiveTool] = useState<ActiveTool>('pen');
  const [penColor, setPenColor] = useState('#000000');
  const [penSize, setPenSize] = useState(5);
  const [eraserSize, setEraserSize] = useState(30);
  const [prompt, setPrompt] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showErrorModal, setShowErrorModal] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [selectedModel, setSelectedModel] = useState('gemini-2.5-flash-image');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>(() => {
    try {
      const saved = localStorage.getItem('animation_studio_aspectRatio');
      return saved === '16:9' || saved === '9:16' ? (saved as AspectRatio) : '16:9';
    } catch {
      return '16:9';
    }
  });
  
  const [frames, setFrames] = useState<(string | string[] | null)[]>(() => {
    try {
      const saved = localStorage.getItem('animation_studio_frames');
      return saved ? JSON.parse(saved) : [null];
    } catch {
      return [null];
    }
  });
  const [currentFrameIndex, setCurrentFrameIndex] = useState(0);
  const [sceneData, setSceneData] = useState<SynopsisScene[]>(() => {
    try {
      const saved = localStorage.getItem('animation_studio_sceneData');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [frameDurations, setFrameDurations] = useState<number[]>(() => {
    try {
      const saved = localStorage.getItem('animation_studio_frameDurations');
      return saved ? JSON.parse(saved) : [1000];
    } catch {
      return [1000];
    }
  });
  const [fps, setFps] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('animation_studio_fps');
      return saved ? Number(saved) : 8;
    } catch {
      return 8;
    }
  });
  const imageJobRef = useRef<HTMLInputElement>(null);
  const reviewProjectRef = useRef<HTMLInputElement>(null);
  const [restoredJobs] = useState(()=>{
    try{return parsePendingImageJobs(sessionStorage.getItem(P14_PENDING_KEY));}
    catch(e){console.warn('P14 pending ledger invalid:',e);return new Map<string,ImageBridgeJob>();}
  });
  const pendingImageJobs = useRef<Map<string,ImageBridgeJob>>(restoredJobs);
  const [pendingImageCount,setPendingImageCount] = useState(restoredJobs.size);
  const [bridgeHydrated,setBridgeHydrated] = useState(false);
  const clearPendingImageJobs=()=>{
    sessionStorage.removeItem(P14_PENDING_KEY);
    pendingImageJobs.current.clear();setPendingImageCount(0);
  };
  const batchLock = useRef(false);
  const latestScene = useRef({sceneData,frames,aspectRatio,currentFrameIndex});
  latestScene.current={sceneData,frames,aspectRatio,currentFrameIndex};
  const [isPlaying, setIsPlaying] = useState(false);
  const [subFrameIndex, setSubFrameIndex] = useState(0);
  
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [cast, setCast] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('animation_studio_cast');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [selectedCharacterIndices, setSelectedCharacterIndices] = useState<number[]>([]);
  const [selectedStyle, setSelectedStyle] = useState<string | null>(() => {
    try {
      return localStorage.getItem('animation_studio_selectedStyle');
    } catch {
      return null;
    }
  });

  const [audioInfo, setAudioInfo] = useState<{ url: string; duration: number; name: string; blob: Blob; } | null>(null);
  const [audioHydrated,setAudioHydrated]=useState(false);
  const [isGeneratingNarration, setIsGeneratingNarration] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [mp4Resolution, setMp4Resolution] = useState<Mp4Resolution>(540);
  
  const [isExporting, setIsExporting] = useState(false);
  const [isExportingWebM, setIsExportingWebM] = useState(false);
  const [isExportingMp4, setIsExportingMp4] = useState(false);
  
  const [showScriptModal, setShowScriptModal] = useState(false);
  const [scriptText, setScriptText] = useState<string>(() => {
    try {
      return localStorage.getItem('animation_studio_scriptText') || '';
    } catch {
      return '';
    }
  });
  const [isGeneratingSynopsis, setIsGeneratingSynopsis] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showAnimateModal, setShowAnimateModal] = useState(false);
  const [animationTargetIndex, setAnimationTargetIndex] = useState(-1);
  const [animationFrameCount, setAnimationFrameCount] = useState(8);
  const [isAnimatingFrame, setIsAnimatingFrame] = useState(-1);
  const [showAspectRatioConfirm, setShowAspectRatioConfirm] = useState(false);
  const [targetAspectRatio, setTargetAspectRatio] = useState<AspectRatio | null>(null);

  const [history, setHistory] = useState<{ [key: number]: (string | string[])[] }>({});
  const [historyIndex, setHistoryIndex] = useState<{ [key: number]: number }>({});
  
  const [showGenerationSettingsModal, setShowGenerationSettingsModal] = useState(false);
  const [generationConfig, setGenerationConfig] = useState<GenerationConfig | null>(null);

  const [hoveredStyle, setHoveredStyle] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState<StyleCategory>('캐릭터/애니');

  const isInteracting = useRef(false);
  const lastPosition = useRef({ x: 0, y: 0 });
  const skipCanvasRedrawRef = useRef(false);
  const playbackTimeoutRef = useRef<number | null>(null);
  const subFramePlaybackRef = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const colorInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'error'>('saved');

  // Load initial state from IndexedDB on mount
  useEffect(() => {
    const restoreFrames=idb.get('frames').then((savedFrames) => {
      if (savedFrames && Array.isArray(savedFrames)) {
        setFrames(savedFrames);
        const initialHistory: { [key: number]: (string | string[])[] } = {};
        const initialHistoryIndex: { [key: number]: number } = {};
        savedFrames.forEach((frame, idx) => {
          if (frame) {
            initialHistory[idx] = [frame];
            initialHistoryIndex[idx] = 0;
          }
        });
        setHistory(initialHistory);
        setHistoryIndex(initialHistoryIndex);
      }
    });

    idb.get('cast').then((savedCast) => {
      if (savedCast && Array.isArray(savedCast)) {
        setCast(savedCast);
      }
    });

    const restoreScenes=idb.get('sceneData').then((savedSceneData) => {
      if (savedSceneData && Array.isArray(savedSceneData)) {
        setSceneData(savedSceneData);
      }
    });

    Promise.all([restoreFrames,restoreScenes]).then(()=>setBridgeHydrated(true)).catch(e=>console.warn('P14 restore failed:',e));

    idb.get('audioInfo').then((savedAudio) => {
      if (savedAudio && savedAudio.blob) {
        try {
          const url = URL.createObjectURL(savedAudio.blob);
          setAudioInfo({
            url,
            duration: savedAudio.duration,
            name: savedAudio.name,
            blob: savedAudio.blob
          });
        } catch (e) {
          console.warn('Failed to restore audio URL from blob:', e);
        }
      }
    }).then(()=>setAudioHydrated(true)).catch(e=>console.warn('Audio restore failed:',e));
  }, []);

  // Save audioInfo to IndexedDB whenever it changes
  useEffect(() => {
    if(!audioHydrated)return;
    if (audioInfo) {
      idb.set('audioInfo', {
        duration: audioInfo.duration,
        name: audioInfo.name,
        blob: audioInfo.blob
      });
    } else {
      idb.delete('audioInfo');
    }
  }, [audioInfo,audioHydrated]);

  // Auto-save sync effects
  useEffect(() => {
    setSaveStatus('saving');
    const timer = setTimeout(() => {
      try {
        localStorage.setItem('animation_studio_frames', JSON.stringify(frames));
        setSaveStatus('saved');
      } catch (e) {
        console.warn('Failed to auto-save frames:', e);
        setSaveStatus('error');
      }
      idb.set('frames', frames);
    }, 300);
    return () => clearTimeout(timer);
  }, [frames]);

  useEffect(() => {
    setSaveStatus('saving');
    const timer = setTimeout(() => {
      try {
        localStorage.setItem('animation_studio_sceneData', JSON.stringify(sceneData));
        setSaveStatus('saved');
      } catch (e) {
        console.warn('Failed to auto-save sceneData:', e);
        setSaveStatus('error');
      }
      idb.set('sceneData', sceneData);
    }, 300);
    return () => clearTimeout(timer);
  }, [sceneData]);

  useEffect(() => {
    setSaveStatus('saving');
    const timer = setTimeout(() => {
      try {
        localStorage.setItem('animation_studio_frameDurations', JSON.stringify(frameDurations));
        setSaveStatus('saved');
      } catch (e) {
        console.warn('Failed to auto-save frameDurations:', e);
        setSaveStatus('error');
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [frameDurations]);

  useEffect(() => {
    setSaveStatus('saving');
    const timer = setTimeout(() => {
      try {
        localStorage.setItem('animation_studio_cast', JSON.stringify(cast));
        setSaveStatus('saved');
      } catch (e) {
        console.warn('Failed to auto-save cast:', e);
        setSaveStatus('error');
      }
      idb.set('cast', cast);
    }, 300);
    return () => clearTimeout(timer);
  }, [cast]);

  useEffect(() => {
    try {
      localStorage.setItem('animation_studio_aspectRatio', aspectRatio);
    } catch (e) {
      console.warn('Failed to auto-save aspectRatio:', e);
    }
  }, [aspectRatio]);

  useEffect(() => {
    try {
      if (selectedStyle !== null) {
        localStorage.setItem('animation_studio_selectedStyle', selectedStyle);
      } else {
        localStorage.removeItem('animation_studio_selectedStyle');
      }
    } catch (e) {
      console.warn('Failed to auto-save selectedStyle:', e);
    }
  }, [selectedStyle]);

  useEffect(() => {
    setSaveStatus('saving');
    const timer = setTimeout(() => {
      try {
        localStorage.setItem('animation_studio_scriptText', scriptText);
        setSaveStatus('saved');
      } catch (e) {
        console.warn('Failed to auto-save scriptText:', e);
        setSaveStatus('error');
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [scriptText]);

  useEffect(() => {
    try {
      localStorage.setItem('animation_studio_fps', String(fps));
    } catch (e) {
      console.warn('Failed to auto-save fps:', e);
    }
  }, [fps]);

  const handleResetProject = () => {
    if(batchLock.current||isGeneratingSynopsis||isLoading)return;
    if (window.confirm("정말로 모든 작업을 초기화하고 새 프로젝트를 시작하시겠습니까? 이 작업은 되돌릴 수 없습니다.")) {
      try {
        localStorage.removeItem('animation_studio_frames');
        localStorage.removeItem('animation_studio_sceneData');
        localStorage.removeItem('animation_studio_frameDurations');
        localStorage.removeItem('animation_studio_cast');
        localStorage.removeItem('animation_studio_selectedStyle');
        localStorage.removeItem('animation_studio_scriptText');
        localStorage.removeItem('animation_studio_fps');
        localStorage.removeItem('animation_studio_aspectRatio');
      } catch (e) {
        console.warn('Failed to clear localStorage on reset:', e);
      }
      
      try{clearPendingImageJobs();}catch(e){setErrorMessage(parseError(e));setShowErrorModal(true);return;}
      // Clear IndexedDB store
      idb.clear();

      setFrames([null]);
      setSceneData([]);
      setFrameDurations([1000]);
      setCast([]);
      setSelectedCharacterIndices([]);
      setSelectedStyle(null);
      setScriptText('');
      setFps(8);
      setAspectRatio('16:9');
      setCurrentFrameIndex(0);
      setHistory({});
      setHistoryIndex({});
      setAudioInfo(null);
    }
  };

  const handleScenePromptChange = (idx: number, newPrompt: string) => {
    if(batchLock.current||isGeneratingSynopsis||isLoading)return;
    setSceneData(prev => {
      const next = [...prev];
      while (next.length <= idx) {
        next.push({ title: '', prompt: '' });
      }
      next[idx] = { ...next[idx], prompt: newPrompt };
      return next;
    });
  };

  const handleSceneTitleChange = (idx: number, newTitle: string) => {
    if(batchLock.current||isGeneratingSynopsis||isLoading)return;
    setSceneData(prev => {
      const next = [...prev];
      while (next.length <= idx) {
        next.push({ title: '', prompt: '' });
      }
      next[idx] = { ...next[idx], title: newTitle };
      return next;
    });
  };

  // Sync the prompt field with the active scene's prompt when scene index changes
  useEffect(() => {
    setPrompt(sceneData[currentFrameIndex]?.prompt || '');
  }, [currentFrameIndex, sceneData.length]);


  const currentFrameData = frames[currentFrameIndex];
  const displayImage = Array.isArray(currentFrameData) ? currentFrameData[subFrameIndex] : currentFrameData;
  const currentCanvasDimensions = ASPECT_RATIOS[aspectRatio];

  const drawCanvasContent = useCallback((canvas: HTMLCanvasElement | null, dataUrl: string | string[] | null) => {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    ctx.globalCompositeOperation = 'source-over';
    
    const imageUrl = Array.isArray(dataUrl) ? dataUrl[0] : dataUrl;
    if (imageUrl) {
      const img = new Image();
      img.crossOrigin = 'Anonymous';
      img.onload = () => ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      img.src = imageUrl;
    }
  }, []);

  useEffect(() => {
    if (viewMode === 'editor' && !skipCanvasRedrawRef.current) {
      drawCanvasContent(canvasRef.current, currentFrameData);
    }
    skipCanvasRedrawRef.current = false;
  }, [currentFrameIndex, viewMode, currentFrameData, drawCanvasContent, aspectRatio]);

  useEffect(() => {
    if (subFramePlaybackRef.current) clearInterval(subFramePlaybackRef.current);
    if (Array.isArray(currentFrameData)) {
      let idx = 0;
      subFramePlaybackRef.current = window.setInterval(() => {
        idx = (idx + 1) % currentFrameData.length;
        setSubFrameIndex(idx);
      }, 1000 / fps);
    } else {
      setSubFrameIndex(0);
    }
    return () => { if (subFramePlaybackRef.current) clearInterval(subFramePlaybackRef.current); };
  }, [currentFrameData, fps]);

  const handleDownloadCurrentImage = () => {
    if (!displayImage) return;
    const a = document.createElement('a');
    a.href = displayImage;
    a.download = `scene_${currentFrameIndex + 1}.png`;
    a.click();
  };

  // 1. Play/Pause control for Audio when isPlaying state changes
  useEffect(() => {
    if (!audioRef.current || !audioInfo) return;
    if (isPlaying) {
      // Sync the audio currentTime to the beginning of the active frame on playback start
      const expectedTime = frameDurations.slice(0, currentFrameIndex).reduce((sum, d) => sum + d, 0) / 1000;
      audioRef.current.currentTime = expectedTime;
      audioRef.current.play().catch(err => console.log("Audio play error:", err));
    } else {
      audioRef.current.pause();
    }
  }, [isPlaying]);

  // 2. Track changes to currentFrameIndex to update audio seek time
  useEffect(() => {
    if (!audioRef.current || !audioInfo) return;
    const expectedTime = frameDurations.slice(0, currentFrameIndex).reduce((sum, d) => sum + d, 0) / 1000;
    
    if (isPlaying) {
      // Only seek when playing if we are significantly desynced (more than 1.5 seconds) - e.g. manual timeline clicking
      if (Math.abs(audioRef.current.currentTime - expectedTime) > 1.5) {
        audioRef.current.currentTime = expectedTime;
      }
    } else {
      // If paused, always sync the audio currentTime to the frame start time
      audioRef.current.currentTime = expectedTime;
    }
  }, [currentFrameIndex, isPlaying, audioInfo]);

  // 3. Keep the video frames progression timer running while isPlaying is active
  useEffect(() => {
    if (!isPlaying) return;

    const duration = frameDurations[currentFrameIndex] || 1000;
    const timer = setTimeout(() => {
      if (currentFrameIndex < frames.length - 1) {
        setCurrentFrameIndex(currentFrameIndex + 1);
      } else {
        setIsPlaying(false);
        setCurrentFrameIndex(0);
        if (audioRef.current) {
          audioRef.current.pause();
          audioRef.current.currentTime = 0;
        }
      }
    }, duration);

    return () => clearTimeout(timer);
  }, [isPlaying, currentFrameIndex, frameDurations, frames.length]);

  const getCoordinates = (e: React.MouseEvent | React.TouchEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    
    let clientX = 0;
    let clientY = 0;
    
    if ('touches' in e && e.touches.length > 0) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else if ('changedTouches' in e && e.changedTouches.length > 0) {
      clientX = e.changedTouches[0].clientX;
      clientY = e.changedTouches[0].clientY;
    } else if ('clientX' in e) {
      clientX = (e as React.MouseEvent).clientX;
      clientY = (e as React.MouseEvent).clientY;
    }

    const x = (clientX - rect.left) * (canvas.width / rect.width);
    const y = (clientY - rect.top) * (canvas.height / rect.height);
    return { x, y };
  };

  const startInteraction = (e: React.MouseEvent | React.TouchEvent) => {
    if (isPlaying) setIsPlaying(false);
    isInteracting.current = true;
    
    if (activeTool === 'pan') {
      let clientX = 0;
      let clientY = 0;
      if ('touches' in e && e.touches.length > 0) {
        clientX = e.touches[0].clientX;
        clientY = e.touches[0].clientY;
      } else if ('clientX' in e) {
        clientX = (e as React.MouseEvent).clientX;
        clientY = (e as React.MouseEvent).clientY;
      }
      lastPosition.current = { x: clientX, y: clientY };
    } else {
      const { x, y } = getCoordinates(e);
      const ctx = activeTool === 'ai-eraser' ? overlayCanvasRef.current?.getContext('2d') : canvasRef.current?.getContext('2d');
      if (!ctx) return;
      
      ctx.beginPath();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      
      if (activeTool === 'pen') {
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = penColor;
        ctx.lineWidth = penSize;
      } else if (activeTool === 'eraser') {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.lineWidth = eraserSize;
      } else if (activeTool === 'ai-eraser') {
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = 'rgba(255, 255, 0, 0.4)';
        ctx.lineWidth = eraserSize;
      }
      
      ctx.moveTo(x, y);
      ctx.lineTo(x, y);
      ctx.stroke();
    }
  };

  const moveInteraction = (e: React.MouseEvent | React.TouchEvent) => {
    if (!isInteracting.current) return;
    
    if (activeTool === 'pan') {
      let clientX = 0;
      let clientY = 0;
      if ('touches' in e && e.touches.length > 0) {
        clientX = e.touches[0].clientX;
        clientY = e.touches[0].clientY;
      } else if ('clientX' in e) {
        clientX = (e as React.MouseEvent).clientX;
        clientY = (e as React.MouseEvent).clientY;
      }
      
      const dx = clientX - lastPosition.current.x;
      const dy = clientY - lastPosition.current.y;
      setPan(prev => ({ x: prev.x + dx, y: prev.y + dy }));
      lastPosition.current = { x: clientX, y: clientY };
    } else {
      const { x, y } = getCoordinates(e);
      const ctx = activeTool === 'ai-eraser' ? overlayCanvasRef.current?.getContext('2d') : canvasRef.current?.getContext('2d');
      if (!ctx) return;
      
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x, y);
    }
  };

  const stopInteraction = () => {
    if (!isInteracting.current) return;
    isInteracting.current = false;
    if (activeTool === 'pan') return;

    if (activeTool === 'ai-eraser') {
      handleAiInpaint();
    } else {
      const dataUrl = canvasRef.current?.toDataURL('image/png') || null;
      if (dataUrl) {
        skipCanvasRedrawRef.current = true;
        setFrames(prev => { const next = [...prev]; next[currentFrameIndex] = dataUrl; return next; });
        updateHistory(dataUrl);
      }
    }
  };

  const handleAiInpaint = async () => {
    const mainCanvas = canvasRef.current;
    const overlayCanvas = overlayCanvasRef.current;
    if (!mainCanvas || !overlayCanvas) return;
    const mCtx = mainCanvas.getContext('2d');
    if (!mCtx) return;
    mCtx.globalCompositeOperation = 'destination-out';
    mCtx.drawImage(overlayCanvas, 0, 0);
    mCtx.globalCompositeOperation = 'source-over';
    overlayCanvas.getContext('2d')?.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);
    
    const erasedData = mainCanvas.toDataURL('image/png');
    setIsLoading(true);
    try {
      const res = await getAI().models.generateContent({
        model: selectedModel,
        contents: { parts: [{ inlineData: { data: erasedData.split(',')[1], mimeType: 'image/png' } }, { text: `Fill the erased area in this ${aspectRatio} image. Prompt: ${prompt}` }] },
        config: { imageConfig: { aspectRatio } }
      });
      const generated = res.candidates?.[0]?.content?.parts.find(p => p.inlineData)?.inlineData?.data;
      if (generated) {
        const url = `data:image/png;base64,${generated}`;
        setFrames(prev => { const next = [...prev]; next[currentFrameIndex] = url; return next; });
        drawCanvasContent(mainCanvas, url);
        updateHistory(url);
      }
    } catch (e) {
      setErrorMessage(parseError(e));
      setShowErrorModal(true);
    } finally { setIsLoading(false); }
  };

  const updateHistory = (data: string | string[] | null, replace = false) => {
    setHistory(prev => {
      const cur = prev[currentFrameIndex] || [];
      const idx = historyIndex[currentFrameIndex] ?? -1;
      const next = replace ? (data ? [data] : []) : (data ? [...cur.slice(0, idx + 1), data] : cur.slice(0, idx + 1));
      return { ...prev, [currentFrameIndex]: next };
    });
    setHistoryIndex(prev => ({ ...prev, [currentFrameIndex]: replace ? (data ? 0 : -1) : (data ? (prev[currentFrameIndex] ?? -1) + 1 : (prev[currentFrameIndex] ?? -1)) }));
  };

  const handleUndo = () => {
    const idx = historyIndex[currentFrameIndex] ?? 0;
    if (idx <= 0) return;
    const nextIdx = idx - 1;
    setHistoryIndex(prev => ({ ...prev, [currentFrameIndex]: nextIdx }));
    const data = history[currentFrameIndex][nextIdx];
    setFrames(prev => { const next = [...prev]; next[currentFrameIndex] = data; return next; });
  };

  const generateFrameImage = async (frameIdx: number, promptText: string, stylePrompt: string | null, characterIndices: number[]) => {
    if (!promptText) return;
    setIsLoading(true);
    setIsAnimatingFrame(frameIdx);
    try {
      const parts: any[] = [];
      characterIndices.forEach(idx => {
        if (cast[idx]) {
          parts.push({ inlineData: { data: cast[idx].split(',')[1], mimeType: 'image/png' } });
        }
      });
      
      let characterInstruction = "";
      if (characterIndices.length > 0) {
        characterInstruction = "\n\nCRITICAL STYLE CONSISTENCY INSTRUCTION: The input image(s) provided are your reference for character design, features, style, colors, and clothing. You MUST generate the new image such that the main character matches this reference perfectly. Keep face, hair, outfit, and style consistent with the reference image.";
      }

      let finalPrompt = `${CREATIVE_IMAGE_SYSTEM_INSTRUCTION}${characterInstruction}\n\nCreate an image in ${aspectRatio} ratio. ${promptText}. Style: ${stylePrompt || 'detailed digital art'}. NO TEXT.`;
      parts.push({ text: finalPrompt });

      const res = await getAI().models.generateContent({
        model: selectedModel,
        contents: { parts },
        config: { imageConfig: { aspectRatio } }
      });
      const generated = res.candidates?.[0]?.content?.parts.find(p => p.inlineData)?.inlineData?.data;
      if (generated) {
        const url = `data:image/png;base64,${generated}`;
        setFrames(prev => {
          const next = [...prev];
          next[frameIdx] = url;
          return next;
        });
        if (frameIdx === currentFrameIndex && viewMode === 'editor') {
          drawCanvasContent(canvasRef.current, url);
        }
        updateHistory(url, true);
        setSceneData(prev => {
          const next = [...prev];
          while (next.length <= frameIdx) next.push({ title: '', prompt: '' });
          next[frameIdx].prompt = promptText;
          return next;
        });
      }
    } catch (e) {
      setErrorMessage(parseError(e));
      setShowErrorModal(true);
    } finally {
      setIsLoading(false);
      setIsAnimatingFrame(-1);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt) return;
    await generateFrameImage(currentFrameIndex, prompt, stylePromptFor(sceneData[currentFrameIndex]?.styleId,selectedStyle), selectedCharacterIndices);
  };

  const handleAspectRatioChange = (newRatio: AspectRatio) => {
    if(batchLock.current||isGeneratingSynopsis||isLoading)return;
    if (newRatio === aspectRatio) return;
    if (frames.some(f => f !== null)) {
      setTargetAspectRatio(newRatio);
      setShowAspectRatioConfirm(true);
    } else {
      try{clearPendingImageJobs();}catch(e){setErrorMessage(parseError(e));setShowErrorModal(true);return;}
      setAspectRatio(newRatio);
      setFrames(Array(frames.length).fill(null));
      setHistory({});
      setHistoryIndex({});
    }
  };

  const handleConfirmAspectRatioChange = () => {
    if(batchLock.current||isLoading||isGeneratingSynopsis)return;
    if (targetAspectRatio) {
      try{clearPendingImageJobs();}catch(e){setErrorMessage(parseError(e));setShowErrorModal(true);return;}
      setAspectRatio(targetAspectRatio);
      setFrames(Array(frames.length).fill(null));
      setHistory({});
      setHistoryIndex({});
      setCurrentFrameIndex(0);
    }
    setShowAspectRatioConfirm(false);
  };

  const addFrame = () => {
    if(batchLock.current||isGeneratingSynopsis||isLoading)return;
    try{clearPendingImageJobs();}catch(e){setErrorMessage(parseError(e));setShowErrorModal(true);return;}
    setFrames(prev => { const next = [...prev]; next.splice(currentFrameIndex + 1, 0, null); return next; });
    setSceneData(prev => { const next = [...prev]; next.splice(currentFrameIndex + 1, 0, {title: '', prompt: ''}); return next; });
    setFrameDurations(prev => { const next = [...prev]; next.splice(currentFrameIndex + 1, 0, 1000); return next; });
    setCurrentFrameIndex(currentFrameIndex + 1);
  };

  const deleteFrame = (idx: number) => {
    if(batchLock.current||isGeneratingSynopsis||isLoading)return;
    if (frames.length <= 1) return;
    try{clearPendingImageJobs();}catch(e){setErrorMessage(parseError(e));setShowErrorModal(true);return;}
    setFrames(prev => prev.filter((_, i) => i !== idx));
    setSceneData(prev => prev.filter((_, i) => i !== idx));
    setFrameDurations(prev => prev.filter((_, i) => i !== idx));
    if (currentFrameIndex >= idx) setCurrentFrameIndex(Math.max(0, currentFrameIndex - 1));
  };

  const handleImageUpload = (e: ChangeEvent<HTMLInputElement>) => {
    if(batchLock.current||isGeneratingSynopsis||isLoading)return;
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      const newFrames = [...frames];
      newFrames[currentFrameIndex] = dataUrl;
      setFrames(newFrames);
      updateHistory(dataUrl, true);
      setViewMode('editor');
    };
    reader.readAsDataURL(file);
    if (e.target) e.target.value = '';
  };
  
  const handleAudioUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file=e.target.files?.[0];e.target.value='';
    if(!file||!audioHydrated||batchLock.current||isGeneratingSynopsis||isLoading||isTranscribing||isExportingMp4)return;
    batchLock.current=true;setIsTranscribing(true);
    let context:AudioContext|undefined;
    try{
      if(!file.size||file.size>100_000_000)throw Error('음성 파일 크기 오류(최대 100MB)');
      context=new AudioContext();
      const buffer=await context.decodeAudioData(await file.arrayBuffer());
      if(!Number.isFinite(buffer.duration)||buffer.duration<=0)throw Error('음성 길이 오류');
      const url=URL.createObjectURL(file);
      if(audioInfo)URL.revokeObjectURL(audioInfo.url);
      setAudioInfo({url,duration:buffer.duration,name:file.name,blob:file});
      // Local media attachment only. No provider call or implicit approval.
    }catch(err){setErrorMessage(parseError(err));setShowErrorModal(true);}
    finally{if(context)await context.close().catch(()=>{});batchLock.current=false;setIsTranscribing(false);}
  };
  const handleAnalyzeAttachedAudio=async()=>{
    if(!audioInfo||batchLock.current||isLoading||isGeneratingSynopsis||isTranscribing||isExportingMp4)return;
    if(!window.confirm('선택한 음성 파일을 기존 Gemini API에 전송합니다. 사용 권한·한도·비용을 확인했습니까?'))return;
    batchLock.current=true;setIsTranscribing(true);
    try{
      const data=await blobToBase64(audioInfo.blob);
      const res=await getAI().models.generateContent({model:'gemini-3-flash-preview',contents:{parts:[{inlineData:{data,mimeType:audioInfo.blob.type||'audio/wav'}},{text:'이 오디오를 한글로 전사해줘.'}]}});
      if(!res.text?.trim())throw Error('음성 변환 실패');
      setGenerationConfig({type:'audio',data:{transcript:res.text,duration:audioInfo.duration}});
      setShowGenerationSettingsModal(true);
    }catch(e){setErrorMessage(parseError(e));setShowErrorModal(true);}
    finally{batchLock.current=false;setIsTranscribing(false);}
  };
  const handleRemoveAudio=()=>{if(batchLock.current||isTranscribing||isExportingMp4)return;if(audioInfo)URL.revokeObjectURL(audioInfo.url);setAudioInfo(null);};

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
    setFrames(prev => {
      const next = [...prev];
      next[currentFrameIndex] = null;
      return next;
    });
    updateHistory(null, true);
  };

  const handleSaveCharacter = () => {
    if (typeof currentFrameData === 'string' && currentFrameData) {
      setCast(prev => [...prev, currentFrameData]);
    }
  };

  const handleSelectCharacter = (idx: number) => {
    setSelectedCharacterIndices(prev => 
      prev.includes(idx) ? prev.filter(i => i !== idx) : [...prev, idx]
    );
  };

  const handleRemoveCharacter = (e: React.MouseEvent, idx: number) => {
    e.stopPropagation();
    setCast(prev => prev.filter((_, i) => i !== idx));
    setSelectedCharacterIndices(prev => prev.filter(i => i !== idx));
  };

  const handleGenerateNarration = async () => {
    const textToSpeak = sceneData[currentFrameIndex]?.prompt || prompt;
    if (!textToSpeak) return;
    
    setIsGeneratingNarration(true);
    try {
      const res = await getAI().models.generateContent({
        model: 'gemini-2.5-flash-preview-tts',
        contents: [{ parts: [{ text: `Say this naturally for an animation: ${textToSpeak}` }] }],
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
          },
        },
      });

      const base64Audio = res.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (base64Audio) {
        const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)({sampleRate: 24000});
        const decodedBytes = decode(base64Audio);
        const audioBuffer = await decodeAudioData(decodedBytes, audioContext, 24000, 1);
        const wavBlob = createWavBlob(decodedBytes, 24000, 1);
        const url = URL.createObjectURL(wavBlob);
        setAudioInfo({ url, duration: audioBuffer.duration, name: `narration_scene_${currentFrameIndex + 1}.wav`, blob: wavBlob });
      }
    } catch (e) {
      setErrorMessage(parseError(e));
      setShowErrorModal(true);
    } finally {
      setIsGeneratingNarration(false);
    }
  };
  
  const handleConfirmGeneration = async (settings: { sceneCount: number; generateImages?: boolean }) => {
    if (!generationConfig || batchLock.current || isLoading || isGeneratingSynopsis) return;
    if (frames.some(f=>f!==null) && !window.confirm('새 장면 계획으로 현재 프레임을 교체하시겠습니까? 기존 결과를 먼저 저장하세요.')) return;
    setIsGeneratingSynopsis(true);
    setShowGenerationSettingsModal(false);
    try {
        const { type, data } = generationConfig;
        let finalPrompt = '';

        if (type === 'audio') {
            finalPrompt = `다음 스크립트를 분석하여 총 ${settings.sceneCount}개의 애니메이션 장면으로 나눠주세요. 오디오 총 길이는 ${data.duration.toFixed(1)}초입니다. 길이를 고려하여 장면 수를 적절히 조절해주세요. 각 장면에 대해 짧고 설명적인 'title'과 AI 이미지 생성기를 위한 상세한 시각적 'prompt'를 제공해주세요. 프롬프트는 핵심 액션, 캐릭터, 설정, 분위기를 포착해야 합니다. 각 객체에 'title'과 'prompt' 키가 있는 객체의 JSON 배열로 응답해주세요. 프롬프트는 반드시 한국어로 작성해주세요. 스크립트: ${data.transcript}`;
        } else { // script
            finalPrompt = `다음 스크립트를 분석하여 총 ${settings.sceneCount}개의 애니메이션 장면으로 나눠주세요. 각 장면에 대해 짧고 설명적인 'title'과 AI 이미지 생성기를 위한 상세한 시각적 'prompt'를 제공해주세요. 프롬프트는 핵심 액션, 캐릭터, 설정, 분위기를 포착해야 합니다. 각 객체에 'title'과 'prompt' 키가 있는 객체의 JSON 배열로 응답해주세요. 프롬프트는 반드시 한국어로 작성해주세요. 스크립트: ${data.script}`;
        }

        finalPrompt += '\n추가 필수 필드: styleId(다음 목록의 정확한 ID), durationMs(양의 정수, 의미/감정 변화에 따른 예상 장면 길이). 기존 장면별 대본과 스타일을 유지하고 고정 시간 분할 금지. 음성 총 길이에 맞출 것. 스타일 후보 목록: '+JSON.stringify(styleCatalog.map(s=>({id:s.id,name:s.nameKo,family:s.family})));
        const res = await getAI().models.generateContent({
            model: 'gemini-3-flash-preview',
            contents: finalPrompt,
            config: {
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.ARRAY,
                    items: {
                        type: Type.OBJECT,
                        properties: {
                            title: { type: Type.STRING },
                            prompt: { type: Type.STRING },
                            styleId: { type: Type.STRING, enum: styleIds },
                            durationMs: { type: Type.INTEGER }
                        },
                        required: ["title", "prompt", "styleId", "durationMs"]
                    }
                }
            }
        });
        const synopsis = normalizeScenePlan(JSON.parse(res.text ?? ''), settings.sceneCount, type==='audio'?data.duration*1000:undefined);
        const blank = Array<null>(synopsis.length).fill(null);
        clearPendingImageJobs();
        setSceneData(synopsis);
        setFrames(blank);
        setFrameDurations(synopsis.map(s=>s.durationMs));
        setCurrentFrameIndex(0);
        if(settings.generateImages) await handleGenerateAllScenes(synopsis,blank);

    } catch (e) {
        setErrorMessage(parseError(e));
        setShowErrorModal(true);
    } finally {
        setIsGeneratingSynopsis(false);
        setGenerationConfig(null);
    }
};

  const handleGenerateAllScenes = async (planned: SynopsisScene[] = sceneData, existing: (string|string[]|null)[] = frames) => {
      if(batchLock.current) return;
      batchLock.current=true;
      setIsLoading(true);
      const newFrames = [...existing];
      let generatedCount = 0;
      for (let i = 0; i < planned.length; i++) {
          if (existing[i] !== null) continue;
          
          if (generatedCount > 0) {
              // 무료 티어의 분당 호출 속도 제한(RPM)을 초과하지 않도록 각 프레임 사이에 12초 대기 시간을 둡니다.
              // 만약 429 오류가 여전히 발생하는 경우 수동으로 장면을 나누어 생성하는 것을 권장합니다.
              await new Promise(resolve => setTimeout(resolve, 12000));
          }
          
          setIsAnimatingFrame(i);
          try {
              const parts: any[] = [];
              selectedCharacterIndices.forEach(idx => {
                if (cast[idx]) {
                  parts.push({ inlineData: { data: cast[idx].split(',')[1], mimeType: 'image/png' } });
                }
              });
              
              let characterInstruction = "";
              if (selectedCharacterIndices.length > 0) {
                characterInstruction = "\n\nCRITICAL STYLE CONSISTENCY INSTRUCTION: The input image(s) provided are your reference for character design, features, style, colors, and clothing. You MUST generate the new image such that the main character matches this reference perfectly. Keep face, hair, outfit, and style consistent with the reference image.";
              }

              let finalPrompt = `${CREATIVE_IMAGE_SYSTEM_INSTRUCTION}${characterInstruction}\n\nCreate an image in ${aspectRatio} ratio. ${planned[i].prompt}. Style: ${stylePromptFor(planned[i].styleId,selectedStyle)}. NO TEXT.`;
              parts.push({ text: finalPrompt });

              const res = await getAI().models.generateContent({
                  model: selectedModel,
                  contents: { parts },
                  config: { imageConfig: { aspectRatio } }
              });
              const generated = res.candidates?.[0]?.content?.parts.find(p => p.inlineData)?.inlineData?.data;
              if (generated) {
                  newFrames[i] = `data:image/png;base64,${generated}`;
                  setFrames([...newFrames]);
                  generatedCount++;
              } else { throw Error('이미지 응답 누락'); }
          } catch (e) {
              setErrorMessage(`${i+1}번째 장면 생성 중 오류 발생: ${parseError(e)}`);
              setShowErrorModal(true);
              break; 
          }
      }
      setIsAnimatingFrame(-1);
      setIsLoading(false);
      batchLock.current=false;
  };


  const handleExportFrames = async () => {
    const zip = new JSZip();
    frames.forEach((f, i) => {
      if (Array.isArray(f)) {
        f.forEach((sub, j) => {
          zip.file(`scene_${i+1}_frame_${j+1}.png`, sub.split(',')[1], {base64: true});
        });
      } else if (f) {
        zip.file(`scene_${i+1}.png`, f.split(',')[1], {base64: true});
      }
    });
    const content = await zip.generateAsync({type: "blob"});
    const a = document.createElement('a');
    a.href = URL.createObjectURL(content);
    a.download = 'frames.zip';
    a.click();
    setShowExportModal(false);
  };

  const handleExportGif = async () => {
    if (isExporting) return;
    const allFrames = frames.flat().filter((f): f is string => f !== null);
    if (allFrames.length === 0) return;
    setIsExporting(true);
    const gif = new GIF({ workers: 2, quality: 10, width: currentCanvasDimensions.width, height: currentCanvasDimensions.height, workerScript: 'https://cdnjs.cloudflare.com/ajax/libs/gif.js/0.2.0/gif.worker.js' });
    const imgs = await Promise.all(allFrames.map(url => new Promise<HTMLImageElement>((res) => { const i = new Image(); i.onload = () => res(i); i.src = url; })));
    let imgIdx = 0;
    for (let i = 0; i < frames.length; i++) {
      const f = frames[i]; if (!f) continue;
      const sub = Array.isArray(f) ? f : [f];
      const d = (frameDurations[i] || 1000) / sub.length;
      for (const _ of sub) { gif.addFrame(imgs[imgIdx++], { delay: d }); }
    }
    gif.on('finished', (blob: Blob) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'animation.gif'; a.click(); setIsExporting(false); setShowExportModal(false); });
    gif.render();
  };

  const handleExportWebM = async () => {
    setIsExportingWebM(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = currentCanvasDimensions.width;
      canvas.height = currentCanvasDimensions.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      
      const all = frames.flat().filter((f): f is string => f !== null);
      const imgs = await Promise.all(all.map(url => new Promise<HTMLImageElement>((res, rej) => { 
        const i = new Image(); 
        i.onload = () => res(i); 
        i.onerror = (e) => rej(e);
        i.src = url; 
      })));
      
      const stream = canvas.captureStream(30);
      let combinedStream = stream;
      let audioNode: HTMLAudioElement | null = null;
      let audioCtx: AudioContext | null = null;

      if (audioInfo) {
        audioNode = new Audio(audioInfo.url);
        audioNode.crossOrigin = "anonymous";
        
        audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
        const source = audioCtx.createMediaElementSource(audioNode);
        const dest = audioCtx.createMediaStreamDestination();
        source.connect(dest);
        
        const audioTrack = dest.stream.getAudioTracks()[0];
        if (audioTrack) {
          combinedStream = new MediaStream([
            ...stream.getVideoTracks(),
            audioTrack
          ]);
        }
      }

      let mimeType = 'video/webm;codecs=vp9,opus';
      if (!MediaRecorder.isTypeSupported(mimeType)) {
        mimeType = 'video/webm;codecs=vp8,opus';
      }
      if (!MediaRecorder.isTypeSupported(mimeType)) {
        mimeType = 'video/webm';
      }

      const recorder = new MediaRecorder(combinedStream, { mimeType });
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunks.push(e.data);
        }
      };
      
      recorder.onstop = () => { 
        const a = document.createElement('a'); 
        a.href = URL.createObjectURL(new Blob(chunks, { type: mimeType })); 
        a.download = 'animation.webm'; 
        a.click(); 
        setIsExportingWebM(false); 
        setShowExportModal(false); 
        if (audioCtx) audioCtx.close();
      };

      recorder.start();
      
      if (audioNode) {
        audioNode.currentTime = 0;
        await audioNode.play().catch(err => console.log("Recording audio play error:", err));
      }

      let idx = 0;
      for (let i = 0; i < frames.length; i++) {
        const f = frames[i]; if (!f) continue;
        const sub = Array.isArray(f) ? f : [f];
        const dur = (frameDurations[i] || 1000) / sub.length;
        for (const _ of sub) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(imgs[idx++], 0, 0, canvas.width, canvas.height);
          await new Promise(r => setTimeout(r, dur));
        }
      }
      
      if (audioNode) {
        audioNode.pause();
      }
      recorder.stop();
    } catch (e) { 
      setErrorMessage(parseError(e)); 
      setIsExportingWebM(false); 
    }
  };

  const handleExportMp4 = async () => {
    if (isExportingMp4) return;
    const allFrames = frames.flat().filter((f): f is string => f !== null);
    if (allFrames.length === 0) return;
    setIsExportingMp4(true);
    const output = mp4Dimensions(aspectRatio, mp4Resolution);
    const outputKbps = mp4Resolution === 1080 ? 8000 : mp4Resolution === 720 ? 6000 : 4000;
    
    try {
      if (!audioInfo) {
        // Fallback to fast offline silent MP4 generation using h264-mp4-encoder if there is no audio loaded
        const encoder = await createBrowserH264MP4Encoder();
        try {
        const videoWidth = output.width;
        const videoHeight = output.height;
        
        const targetFps = fps || 10;
        encoder.width = videoWidth;
        encoder.height = videoHeight;
        encoder.frameRate = targetFps;
        encoder.kbps = outputKbps;
        encoder.initialize();
        
        const canvas = document.createElement('canvas');
        canvas.width = videoWidth;
        canvas.height = videoHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas 2D context not available');
        
        const imgs = await Promise.all(allFrames.map(url => new Promise<HTMLImageElement>((res, rej) => {
          const i = new Image();
          i.onload = () => res(i);
          i.onerror = (err) => rej(err);
          i.src = url;
        })));
        
        let imgIdx = 0;
        for (let i = 0; i < frames.length; i++) {
          const f = frames[i];
          if (!f) continue;
          const sub = Array.isArray(f) ? f : [f];
          const dur = (frameDurations[i] || 1000) / sub.length;
          const frameTimeMs = 1000 / targetFps;
          const repeatCount = Math.max(1, Math.round(dur / frameTimeMs));
          
          for (const _ of sub) {
            const img = imgs[imgIdx++];
            if (!img) continue;
            ctx.clearRect(0, 0, videoWidth, videoHeight);
            ctx.drawImage(img, 0, 0, videoWidth, videoHeight);
            const imgData = ctx.getImageData(0, 0, videoWidth, videoHeight);
            for (let r = 0; r < repeatCount; r++) {
              encoder.addFrameRgba(imgData.data);
            }
          }
        }
        
        encoder.finalize();
        const uint8Array = encoder.FS.readFile(encoder.outputFilename);
        const blob = new Blob([uint8Array], { type: 'video/mp4' });
        
        const a = document.createElement('a');
        const url = URL.createObjectURL(blob);
        a.href = url;
        a.download = 'animation.mp4';
        try { a.click(); } finally { setTimeout(() => URL.revokeObjectURL(url), 30000); }
        } finally { encoder.delete(); }
        setIsExportingMp4(false);
        setShowExportModal(false);
        return;
      }

      // Local audio: never silently export an incomplete/silent result.
      if(frames.some(f=>!f||(Array.isArray(f)&&!f.length)))throw Error('음성 영상은 모든 장면 이미지가 필요합니다');
      const totalMs=frames.reduce((n,_,i)=>n+(frameDurations[i]||1000),0);
      if(Math.abs(totalMs-audioInfo.duration*1000)>250)throw Error('장면 총길이와 음성 길이가 다릅니다 (250ms 이내로 맞추세요)');
      const canvas=document.createElement('canvas');canvas.width=output.width;canvas.height=output.height;
      const ctx=canvas.getContext('2d');if(!ctx)throw Error('Canvas 2D context not available');
      const audioCtx=new AudioContext();
      let stream:MediaStream|undefined,combined:MediaStream|undefined,source:AudioBufferSourceNode|undefined,recorder:MediaRecorder|undefined;
      try{
        let resumeTimer:number|undefined;
        try{await Promise.race([audioCtx.resume(),new Promise<never>((_,reject)=>{resumeTimer=window.setTimeout(()=>reject(Error('음성 재생 권한 대기 시간 초과: 다시 직접 클릭하세요')),5000);})]);}finally{if(resumeTimer!==undefined)window.clearTimeout(resumeTimer);}
        if(audioCtx.state!=='running')throw Error('음성 재생 권한을 확인하세요');
        const imgs=await Promise.all(allFrames.map(url=>new Promise<HTMLImageElement>((res,rej)=>{const im=new Image();im.onload=()=>res(im);im.onerror=rej;im.src=url;})));
        const buffer=await audioCtx.decodeAudioData(await audioInfo.blob.arrayBuffer());
        if(Math.abs(totalMs-buffer.duration*1000)>250)throw Error('실제 디코딩 음성과 장면 시간 불일치');
        const dest=audioCtx.createMediaStreamDestination();
        source=audioCtx.createBufferSource();source.buffer=buffer;source.connect(dest);
        ctx.drawImage(imgs[0],0,0,canvas.width,canvas.height);
        stream=canvas.captureStream(30);
        const track=dest.stream.getAudioTracks()[0];if(!track)throw Error('오디오 트랙 없음');
        combined=new MediaStream([...stream.getVideoTracks(),track]);
        const mimeType=['video/mp4;codecs=h264,aac','video/mp4','video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'].find(m=>MediaRecorder.isTypeSupported(m));
        if(!mimeType)throw Error('지원되는 영상·음성 컨테이너 없음');
        recorder=new MediaRecorder(combined,{mimeType,...(mp4Resolution===540?{}:{videoBitsPerSecond:outputKbps*1000})});
        const chunks:Blob[]=[];
        const done=new Promise<Blob>((resolve,reject)=>{
          recorder!.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
          recorder!.onerror=()=>reject(Error('영상 녹화 실패'));
          recorder!.onstop=()=>resolve(new Blob(chunks,{type:recorder!.mimeType||mimeType}));
        });done.catch(()=>{});
        recorder.start();const startTime=performance.now();source.start();
        let imgIdx=0,elapsed=0;
        for(let i=0;i<frames.length;i++){
          const sub=Array.isArray(frames[i])?frames[i] as string[]:[frames[i] as string];
          const dur=(frameDurations[i]||1000)/sub.length;
          for(const _ of sub){
            ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(imgs[imgIdx++],0,0,canvas.width,canvas.height);
            elapsed+=dur;await new Promise(r=>setTimeout(r,Math.max(0,startTime+elapsed-performance.now())));
          }
        }
        if(recorder.state!=='recording')throw Error('녹화가 중단되었습니다');
        recorder.stop();const finalBlob=await done;
        if(!finalBlob.size)throw Error('빈 영상 출력');
        const extension=finalBlob.type.startsWith('video/mp4')?'mp4':'webm';
        const url=URL.createObjectURL(finalBlob);const a=document.createElement('a');a.href=url;a.download='animation.'+extension;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
        setIsExportingMp4(false);setShowExportModal(false);
      }finally{
        if(recorder?.state==='recording')recorder.stop();
        try{source?.stop();}catch{}
        combined?.getTracks().forEach(t=>t.stop());stream?.getTracks().forEach(t=>t.stop());await audioCtx.close().catch(()=>{});
      }

    } catch (e) {
      console.error(e);
      setErrorMessage(parseError(e));
      setShowErrorModal(true);
      setIsExportingMp4(false);
    }
  };

  const handleAnimateFrame = async (idx: number, count: number) => {
    const src = frames[idx]; if (typeof src !== 'string' || !src) return;
    setShowAnimateModal(false);
    setIsAnimatingFrame(idx);
    try {
      const res = await getAI().models.generateContent({
        model: selectedModel,
        contents: { parts: [{ inlineData: { data: src.split(',')[1], mimeType: 'image/png' } }, { text: `Generate ${count} frames animation.` }] },
        config: { systemInstruction: SCENE_ANIMATION_SYSTEM_INSTRUCTION, imageConfig: { aspectRatio } }
      });
      const subs: string[] = [];
      for (const part of res.candidates?.[0]?.content?.parts || []) { if (part.inlineData) subs.push(`data:image/png;base64,${part.inlineData.data}`); }
      if (subs.length > 1) {
        setFrames(prev => { const next = [...prev]; next[idx] = subs; return next; });
        updateHistory(subs, true);
      }
    } finally { setIsAnimatingFrame(-1); }
  };

  const closeErrorModal = () => setShowErrorModal(false);

  const handleSelectStyle = (style: {id:string;name:string;prompt:string}) => {
    if (batchLock.current || isLoading || isGeneratingSynopsis) return;
    if (frames[currentFrameIndex]!==null) { setErrorMessage('기존 이미지가 있는 장면은 스타일을 변경하기 전에 별도로 백업하고 비워주세요.'); setShowErrorModal(true); return; }
    setSelectedStyle(style.prompt);
    setSceneData(prev=>prev.map((row,i)=>i===currentFrameIndex?{...row,styleId:style.id}:row));
  };

  const exportImageJob = async () => {
    if(!bridgeHydrated||batchLock.current||isLoading||isGeneratingSynopsis)return;
    if(pendingImageJobs.current.size&&!window.confirm('새 작업 목록을 발급하면 이전에 발급한 미수신 작업 ID는 만료됩니다. 계속하시겠습니까?'))return;
    batchLock.current=true;setIsLoading(true);
    try {
      const snapshot=latestScene.current;
      const jobs=await createImageJobs(snapshot,id=>stylePromptFor(id,null));
      const now=latestScene.current;
      if(now.sceneData!==snapshot.sceneData||now.frames!==snapshot.frames||now.aspectRatio!==snapshot.aspectRatio)throw Error('작업 도중 장면 변경');
      const payload=serializePendingImageJobs(jobs);
      // Save the exact issuance before requesting a download. No provider replay on reload.
      sessionStorage.setItem(P14_PENDING_KEY,payload);
      pendingImageJobs.current=new Map(jobs.map(j=>[j.jobId,j]));setPendingImageCount(jobs.length);
      const url=URL.createObjectURL(new Blob([payload],{type:'application/json'}));
      const a=document.createElement('a');a.href=url;a.download='p14-image-jobs.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    }catch(e){setErrorMessage(parseError(e));setShowErrorModal(true);}
    finally{batchLock.current=false;setIsLoading(false);}
  };
  const importImageJob = async (event:ChangeEvent<HTMLInputElement>) => {
    const files=Array.from(event.target.files??[]) as File[];event.target.value='';if(!files.length)return;
    if(!bridgeHydrated||batchLock.current||isLoading||isGeneratingSynopsis)return;
    batchLock.current=true;setIsLoading(true);
    try{
      if(files.length>50||files.some(f=>f.size>30_000_000)||files.reduce((n,f)=>n+f.size,0)>60_000_000)throw Error('결과 파일 수 또는 총 용량 초과(60MB)');
      const snapshot=latestScene.current;
      const results=await resolveImageResults(await Promise.all(files.map(async f=>JSON.parse(await f.text()))),pendingImageJobs.current,snapshot);
      const now=latestScene.current;
      if(now.sceneData!==snapshot.sceneData||now.frames!==snapshot.frames||now.aspectRatio!==snapshot.aspectRatio)throw Error('장면 변경으로 가져오기 중단');
      const next=snapshot.frames.slice();
      for(const r of results)next[r.index]=r.image;
      setFrames(next);
      // Keep the issued ledger in sessionStorage until reissue/reset. If the
      // existing asynchronous frame save is interrupted, the same receipt can be recovered.
      // Occupied frames are always rejected by resolveImageResults.
      setPendingImageCount([...pendingImageJobs.current.values()].filter(j=>next[j.sceneIndex]===null).length);
    }catch(e){setErrorMessage(parseError(e));setShowErrorModal(true);}
    finally{batchLock.current=false;setIsLoading(false);}
  };

  const canImportReviewProject=bridgeHydrated&&audioHydrated&&!isLoading&&!isGeneratingSynopsis&&!isTranscribing&&!isGeneratingNarration&&!isExportingMp4&&!isExporting&&!isExportingWebM&&!isPlaying&&isAnimatingFrame<0&&frames.length===1&&frames[0]===null&&sceneData.length===0&&cast.length===0&&!audioInfo&&!scriptText.trim()&&!prompt.trim()&&pendingImageJobs.current.size===0;
  const importReviewProject=async(event:ChangeEvent<HTMLInputElement>)=>{
    const file=event.target.files?.[0];event.target.value='';
    if(!file||!canImportReviewProject||batchLock.current)return;
    if(!window.confirm('빈 프로젝트에 검수용 이미지와 장면을 불러옵니다. 승인된 공급자 영수증 또는 공개 승인으로 처리하지 않습니다. 계속하시겠습니까?'))return;
    batchLock.current=true;setIsLoading(true);
    try{
      if(file.size>25_000_000)throw Error('검수 프로젝트 용량 초과(25MB)');
      const snapshot=latestScene.current;
      const result=await readReviewProject(JSON.parse(await file.text()));
      const now=latestScene.current;
      if(now.sceneData!==snapshot.sceneData||now.frames!==snapshot.frames||now.aspectRatio!==snapshot.aspectRatio||pendingImageJobs.current.size)throw Error('작업 변경: 기존 프로젝트 보호');
      setAspectRatio(result.aspectRatio);setSceneData(result.plan);setFrameDurations(result.plan.map(x=>x.durationMs));setFrames(result.frames);
      setCurrentFrameIndex(0);setFps(24);setPrompt(result.plan[0].prompt);setViewMode('timeline');
      setHistory(Object.fromEntries(result.frames.map((image,i)=>[i,[image]])));setHistoryIndex(Object.fromEntries(result.frames.map((_,i)=>[i,0])));
    }catch(e){setErrorMessage(parseError(e));setShowErrorModal(true);}
    finally{batchLock.current=false;setIsLoading(false);}
  };

  const renderTimelineView = () => (
    <div className="flex-grow w-full flex flex-col md:flex-row items-stretch gap-4 md:overflow-hidden min-h-0">
      <div className="flex-grow flex flex-col items-center justify-center p-4 bg-slate-200 rounded-xl min-h-[40vh] md:min-h-[50vh] relative flex-shrink-0">
        <div className="w-full max-w-full max-h-full relative bg-white shadow-xl flex items-center justify-center rounded-lg overflow-hidden" style={{ aspectRatio: aspectRatio.replace(':', ' / ') }}>
          <div className="absolute inset-0 bg-[conic-gradient(#ccc_25%,#eee_0_50%,#ccc_0_75%,#eee_0)] bg-[length:20px_20px]"></div>
          {(isAnimatingFrame > -1 || isGeneratingSynopsis) && <div className="absolute inset-0 bg-black/50 flex flex-col items-center justify-center z-20 text-white"><LoaderCircle className="w-10 h-10 animate-spin mb-4"/><p className="font-bold">{isGeneratingSynopsis ? "장면 분석 중..." : `${isAnimatingFrame + 1}번 장면 생성 중...`}</p></div>}
          {displayImage ? <img src={displayImage} className="absolute inset-0 w-full h-full object-contain z-10" /> : <p className="text-slate-400 font-bold z-10">빈 프레임</p>}
        </div>
        <div className="mt-4 flex gap-4 z-20">
          <button onClick={() => setIsPlaying(!isPlaying)} className="w-14 h-14 bg-white shadow-lg rounded-full flex items-center justify-center hover:scale-110 transition-transform">
            {isPlaying ? <Pause className="text-slate-700"/> : <Play className="ml-1 text-slate-700"/>}
          </button>
          {displayImage && (
            <button 
              onClick={handleDownloadCurrentImage} 
              title="현재 장면 이미지 다운로드" 
              className="w-14 h-14 bg-white shadow-lg rounded-full flex items-center justify-center hover:scale-110 transition-transform text-blue-600"
            >
              <Download className="w-6 h-6"/>
            </button>
          )}
        </div>
      </div>
      <aside className="w-full md:w-[400px] flex flex-col gap-4 md:min-h-0 md:overflow-hidden">
        <div className="bg-white/70 p-4 rounded-xl shadow-sm flex justify-between items-center flex-shrink-0">
          <div>
            <h1 className="font-bold text-lg flex items-center gap-2">
              Animation Studio
              {saveStatus === 'saved' && (
                <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" title="모든 변경사항이 로컬에 저장되었습니다" />
              )}
              {saveStatus === 'saving' && (
                <span className="w-2 h-2 rounded-full bg-yellow-500 animate-ping" title="자동 저장 중..." />
              )}
              {saveStatus === 'error' && (
                <span className="w-2 h-2 rounded-full bg-red-500 animate-bounce" title="저장 실패 (로컬 스토리지 한도 초과)" />
              )}
            </h1>
            <div className="flex items-center gap-1.5 mt-0.5">
              <p className="text-xs text-slate-500">Native Gemini Image Gen</p>
              <span className="text-[10px] text-slate-400">•</span>
              <span className="text-[10px] text-slate-400 font-medium">
                {saveStatus === 'saved' && "자동 저장 완료"}
                {saveStatus === 'saving' && "저장 중..."}
                {saveStatus === 'error' && "용량 제한 초과"}
              </span>
            </div>
          </div>
          <button onClick={() => setShowSettings(!showSettings)} className="p-2 hover:bg-slate-200 rounded-full transition-colors"><Settings2 className="w-5 h-5"/></button>
        </div>
        {showSettings && (
          <div className="bg-white p-4 rounded-xl shadow-lg space-y-4 flex-shrink-0">
            <div><label className="text-xs font-bold block mb-1">모델</label><select value={selectedModel} onChange={e => setSelectedModel(e.target.value)} className="w-full p-2 border rounded text-sm"><option value="gemini-2.5-flash-image">Gemini 2.5 Flash</option><option value="gemini-3-pro-image-preview">Gemini 3.0 Pro</option></select></div>
            <button onClick={() => setShowExportModal(true)} className="w-full py-2 bg-slate-800 text-white rounded text-sm font-bold flex items-center justify-center gap-2"><Download className="w-4 h-4"/>콘텐츠 내보내기</button>
            <div className="border-t border-slate-200 pt-3">
              <button onClick={handleResetProject} className="w-full py-2 bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 rounded text-sm font-bold flex items-center justify-center gap-2 transition-colors"><Trash2 className="w-4 h-4"/>프로젝트 완전히 초기화</button>
            </div>
          </div>
        )}
        <div className="flex-grow bg-white/70 p-4 rounded-xl shadow-sm flex flex-col md:overflow-hidden md:min-h-0">
          <div className="flex justify-between items-center mb-3 flex-shrink-0">
              <h3 className="font-bold text-sm">타임라인</h3>
              <div className="flex gap-2">
                  <button onClick={() => setShowScriptModal(true)} className="text-xs flex items-center gap-1 bg-white px-3 py-1.5 rounded-full shadow-sm hover:bg-slate-50"><FileText className="w-3 h-3"/> 스크립트</button>
                  <button onClick={addFrame} className="text-xs flex items-center gap-1 bg-white px-3 py-1.5 rounded-full shadow-sm hover:bg-slate-50"><Plus className="w-3 h-3"/> 프레임 추가</button>
              </div>
          </div>
          {sceneData.length > 0 && frames.some(f => f === null) && (
              <button onClick={()=>{if(window.confirm('기존 Gemini 이미지 API의 현재 한도와 비용을 확인했습니까?'))void handleGenerateAllScenes();}} disabled={isLoading||isGeneratingSynopsis} className="w-full mb-2 py-2 bg-blue-600 text-white rounded-lg text-sm font-bold flex items-center justify-center gap-2 hover:bg-blue-700 disabled:bg-slate-400 flex-shrink-0">
                  {isLoading ? <><LoaderCircle className="w-4 h-4 animate-spin"/> 생성 중...</> : <><Clapperboard className="w-4 h-4"/> 모든 장면 생성</>}
              </button>
          )}
          <div className="flex gap-2 mb-2">
            <button disabled={!bridgeHydrated||isLoading||isGeneratingSynopsis} onClick={exportImageJob} className="flex-1 border rounded p-2 text-xs">빈 장면 작업 일괄 JSON</button>
            <button disabled={!bridgeHydrated||isLoading||isGeneratingSynopsis} onClick={()=>imageJobRef.current?.click()} className="flex-1 border rounded p-2 text-xs">결과 여러 개 자동 배치 ({[...pendingImageJobs.current.values()].filter(j=>frames[j.sceneIndex]===null).length})</button>
            <input ref={imageJobRef} type="file" accept=".json,application/json" multiple hidden onChange={importImageJob}/>
          </div>
          <button disabled={!canImportReviewProject} onClick={()=>reviewProjectRef.current?.click()} className="w-full border rounded p-2 mb-2 text-xs disabled:opacity-50" title="빈 프로젝트 전용 · 실제 이미지 파일 해시 및 비율 검수 · 공개 승인 아님">검수 프로젝트 가져오기 (빈 프로젝트 전용)</button>
          <input ref={reviewProjectRef} data-p14-review-project="true" type="file" accept=".json,application/json" hidden onChange={importReviewProject}/>
          <div className="flex-grow overflow-y-auto space-y-2 pr-2 min-h-[250px] md:min-h-0">
            {frames.map((f, i) => (
              <div key={i} onClick={() => setCurrentFrameIndex(i)} onDoubleClick={() => setViewMode('editor')} className={`relative flex items-center gap-3 p-2 rounded-lg cursor-pointer border-2 transition-all ${currentFrameIndex === i ? 'border-blue-500 bg-blue-50' : 'border-transparent bg-white'}`}>
                {isAnimatingFrame === i && <div className="absolute inset-0 bg-blue-500/20 rounded-lg flex items-center justify-center"><LoaderCircle className="w-5 h-5 text-white animate-spin"/></div>}
                <div className="w-20 h-12 bg-slate-200 rounded overflow-hidden flex items-center justify-center">{f ? <img src={Array.isArray(f) ? f[0] : f} className="w-full h-full object-contain"/> : <span className="text-[10px] text-slate-400">빈 프레임</span>}</div>
                <div className="flex-grow min-w-0 space-y-1.5" onClick={(e) => e.stopPropagation()}>
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-slate-700 whitespace-nowrap">장면 {i+1}</span><span className="text-[10px]">{styleById.get(sceneData[i]?.styleId??'')?.nameKo??'미지정'}</span>
                    <input
                      type="text"
                      value={sceneData[i]?.title || ''}
                      onChange={(e) => handleSceneTitleChange(i, e.target.value)}
                      placeholder="제목..."
                      className="text-[10px] px-1.5 py-0.5 border border-slate-200 rounded bg-white w-full max-w-[120px] font-normal focus:outline-none focus:border-blue-400"
                    />
                  </div>
                  <textarea
                    value={sceneData[i]?.prompt || ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      handleScenePromptChange(i, val);
                      if (i === currentFrameIndex) {
                        setPrompt(val);
                      }
                    }}
                    placeholder="프롬프트/대본 내용..."
                    rows={2}
                    className="w-full text-[10px] p-1 border border-slate-200 rounded bg-white resize-y focus:outline-none focus:border-blue-400 leading-tight"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <button onClick={(e) => { e.stopPropagation(); setAnimationTargetIndex(i); setShowAnimateModal(true); }} className="p-1 hover:bg-blue-200 rounded"><Sparkles className="w-3 h-3 text-blue-500"/></button>
                  <button onClick={(e) => { e.stopPropagation(); deleteFrame(i); }} className="p-1 hover:bg-red-200 rounded"><Trash2 className="w-3 h-3 text-red-500"/></button>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-3 pt-3 border-t space-y-3">
            <div className="flex items-center gap-2"><span className="text-[10px] font-bold">FPS</span><input type="range" min="1" max="24" value={fps} onChange={e => setFps(Number(e.target.value))} className="flex-grow"/><span className="text-[10px] w-4">{fps}</span></div>
            <div className="flex justify-between items-center"><div className="flex items-center gap-1"><span className="text-[10px]">시간:</span><input type="number" step="0.1" value={((frameDurations[currentFrameIndex] || 1000)/1000).toFixed(1)} onChange={e => { const v = Number(e.target.value); if(v>0){ const n = [...frameDurations]; n[currentFrameIndex] = v*1000; setFrameDurations(n); } }} className="w-10 text-[10px] border rounded p-0.5 text-center"/></div><button onClick={handleGenerateNarration} disabled={isGeneratingNarration} className="p-2 bg-white shadow rounded-full hover:scale-110 disabled:opacity-50">{isGeneratingNarration ? <LoaderCircle className="w-4 h-4 animate-spin"/> : <Sparkles className="w-4 h-4 text-blue-500"/>}</button></div>
            {audioInfo && <div className="p-2 bg-blue-50 border rounded-lg space-y-1"><p className="text-xs break-all">로컬 음성: {audioInfo.name} ({audioInfo.duration.toFixed(2)}초)</p><div className="flex items-center gap-2"><audio src={audioInfo.url} ref={audioRef} controls className="h-6 flex-grow"/><button onClick={handleRemoveAudio} disabled={isExportingMp4||isTranscribing}><Trash2 className="w-4 h-4 text-slate-400"/></button></div><button onClick={handleAnalyzeAttachedAudio} disabled={isTranscribing||isLoading||isExportingMp4} className="w-full text-xs border rounded p-1">Gemini로 음성 분석 (선택)</button></div>}
            <div className="grid grid-cols-2 gap-2">
                <button onClick={() => imageInputRef.current?.click()} className="w-full py-2 bg-white border border-slate-200 rounded-lg text-xs font-bold hover:bg-slate-50 flex items-center justify-center gap-2">
                    <ImageUp className="w-4 h-4"/> 이미지 업로드
                </button>
                <button onClick={() => audioInputRef.current?.click()} disabled={!audioHydrated||isTranscribing||isExportingMp4} className="w-full py-2 bg-white border border-slate-200 rounded-lg text-xs font-bold hover:bg-slate-50 flex items-center justify-center gap-2 disabled:opacity-50">
                    {isTranscribing ? <><LoaderCircle className="w-4 h-4 animate-spin"/> 처리 중...</> : <><Music2 className="w-4 h-4"/> 로컬 음성 연결</>}
                </button>
            </div>
            <input type="file" ref={audioInputRef} className="hidden" accept="audio/*" onChange={handleAudioUpload}/>
            <input type="file" ref={imageInputRef} className="hidden" accept="image/*" onChange={handleImageUpload}/>
          </div>
        </div>
      </aside>
    </div>
  );

  const renderEditorView = () => (
    <div className="flex-grow flex flex-col gap-4 md:overflow-hidden min-h-0">
      <header className="flex justify-between items-center flex-shrink-0">
        <div className="flex gap-2 items-center">
          <button onClick={() => setViewMode('timeline')} className="h-12 px-6 bg-white shadow-md rounded-full flex items-center gap-2 font-bold text-sm hover:scale-105 transition-transform"><ArrowLeft className="w-4 h-4"/> 타임라인으로 돌아가기</button>
          {displayImage && (
            <button type="button" onClick={handleDownloadCurrentImage} className="h-12 px-4 bg-white shadow-md rounded-full flex items-center justify-center gap-2 font-bold text-sm hover:scale-105 transition-transform text-blue-600"><Download className="w-4 h-4"/> 이미지 다운로드</button>
          )}
          <span className="text-[11px] text-slate-500 bg-white shadow-sm px-3 py-1.5 rounded-full flex items-center gap-1.5 ml-2 font-medium">
            {saveStatus === 'saved' && <><span className="w-2 h-2 rounded-full bg-green-500 animate-pulse"/> 자동 저장 완료</>}
            {saveStatus === 'saving' && <><span className="w-2 h-2 rounded-full bg-yellow-500 animate-ping"/> 저장 중...</>}
            {saveStatus === 'error' && <><span className="w-2 h-2 rounded-full bg-red-500 animate-bounce"/> 용량 제한 초과</>}
          </span>
        </div>
        <div className="flex p-1 bg-slate-200 rounded-full">
            <button onClick={() => handleAspectRatioChange('16:9')} className={`p-3 rounded-full transition-all ${aspectRatio === '16:9' ? 'bg-white shadow' : ''}`}>
                <RectangleHorizontal className="w-5 h-5"/>
            </button>
            <button onClick={() => handleAspectRatioChange('9:16')} className={`p-3 rounded-full transition-all ${aspectRatio === '9:16' ? 'bg-white shadow' : ''}`}>
                <RectangleVertical className="w-5 h-5"/>
            </button>
        </div>
      </header>
      <div className="flex-grow flex flex-col md:flex-row gap-4 md:overflow-hidden min-h-0">
        <aside className="w-full md:w-20 flex flex-row md:flex-col gap-2 p-2 bg-white/70 rounded-xl shadow-sm border border-white flex-shrink-0 overflow-x-auto md:overflow-x-visible">
          <button onClick={() => setActiveTool('pen')} className={`p-4 rounded-xl transition-all flex-shrink-0 ${activeTool === 'pen' ? 'bg-blue-600 text-white scale-110 shadow-lg' : 'bg-white hover:bg-slate-100'}`}><PenTool className="w-5 h-5"/></button>
          <button onClick={() => setActiveTool('eraser')} className={`p-4 rounded-xl transition-all flex-shrink-0 ${activeTool === 'eraser' ? 'bg-blue-600 text-white scale-110 shadow-lg' : 'bg-white hover:bg-slate-100'}`}><Eraser className="w-5 h-5"/></button>
          <button onClick={() => setActiveTool('ai-eraser')} className={`p-4 rounded-xl transition-all flex-shrink-0 ${activeTool === 'ai-eraser' ? 'bg-blue-600 text-white scale-110 shadow-lg' : 'bg-white hover:bg-slate-100'}`} title="AI 지우개"><Sparkles className="w-5 h-5"/></button>
          <button onClick={() => setActiveTool('pan')} className={`p-4 rounded-xl transition-all flex-shrink-0 ${activeTool === 'pan' ? 'bg-blue-600 text-white scale-110 shadow-lg' : 'bg-white hover:bg-slate-100'}`}><Hand className="w-5 h-5"/></button>
          <div className="h-px bg-slate-300 mx-2 my-2 hidden md:block"></div>
          <button onClick={() => colorInputRef.current?.click()} className="p-4 rounded-xl bg-white shadow-sm flex justify-center hover:scale-105 flex-shrink-0"><div className="w-6 h-6 rounded-full border-2 border-white shadow-inner" style={{backgroundColor: penColor}}></div></button>
          <input type="color" ref={colorInputRef} className="hidden" value={penColor} onChange={e => setPenColor(e.target.value)}/>
          <button onClick={handleUndo} className="p-4 rounded-xl bg-white disabled:opacity-30 hover:scale-105 flex-shrink-0" disabled={!(historyIndex[currentFrameIndex] > 0)}><RotateCcw className="w-5 h-5"/></button>
          <button onClick={clearCanvas} className="p-4 rounded-xl bg-white hover:bg-red-50 hover:text-red-500 transition-colors flex-shrink-0"><Trash2 className="w-5 h-5"/></button>
        </aside>

        <div className="flex-grow flex flex-col gap-4 md:overflow-hidden min-h-0">
          <div className="flex-grow h-[350px] md:h-auto relative bg-white overflow-hidden rounded-xl shadow-inner flex items-center justify-center p-4 md:p-8 border-4 border-white">
            <div className="absolute inset-0 bg-[conic-gradient(#ccc_25%,#eee_0_50%,#ccc_0_75%,#eee_0)] bg-[length:24px_24px]"></div>
            <div className="relative shadow-2xl z-10 bg-white max-w-full max-h-full" style={{ aspectRatio: `${currentCanvasDimensions.width} / ${currentCanvasDimensions.height}`, width: aspectRatio === '16:9' ? '100%' : 'auto', height: aspectRatio === '16:9' ? 'auto' : '100%' }}>
              <canvas ref={canvasRef} width={currentCanvasDimensions.width} height={currentCanvasDimensions.height} onMouseDown={startInteraction} onMouseMove={moveInteraction} onMouseUp={stopInteraction} onMouseLeave={stopInteraction} onTouchStart={startInteraction} onTouchMove={moveInteraction} onTouchEnd={stopInteraction} className="absolute top-0 left-0 w-full h-full z-20 touch-none cursor-crosshair" style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, transformOrigin: 'top left' }} />
              <canvas ref={overlayCanvasRef} width={currentCanvasDimensions.width} height={currentCanvasDimensions.height} className="absolute top-0 left-0 w-full h-full z-30 pointer-events-none" style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, transformOrigin: 'top left' }} />
            </div>
          </div>
          <form onSubmit={handleSubmit} className="relative group flex-shrink-0">
            <input 
              type="text" 
              value={prompt} 
              onChange={e => {
                const val = e.target.value;
                setPrompt(val);
                setSceneData(prev => {
                  const next = [...prev];
                  while (next.length <= currentFrameIndex) next.push({ title: '', prompt: '' });
                  next[currentFrameIndex] = { ...next[currentFrameIndex], prompt: val };
                  return next;
                });
              }} 
              placeholder="만들고 싶은 이미지를 설명하세요..." 
              className="w-full h-16 pl-6 pr-20 bg-white shadow-xl rounded-2xl border-2 border-transparent focus:border-blue-500 focus:outline-none transition-all font-medium text-lg" 
            />
            <button type="submit" disabled={isLoading} className="absolute right-3 top-1/2 -translate-y-1/2 w-12 h-12 bg-blue-600 text-white rounded-xl shadow-lg hover:bg-blue-700 disabled:bg-slate-300 transition-all flex items-center justify-center">
              {isLoading ? <LoaderCircle className="w-6 h-6 animate-spin"/> : <SendHorizontal className="w-6 h-6"/>}
            </button>
          </form>
        </div>

        <aside className="w-full md:w-80 md:overflow-hidden bg-white/70 p-4 rounded-xl shadow-sm border border-white flex flex-col gap-4 relative md:min-h-0 flex-shrink-0">
          {/* Styles segment */}
          <div className="flex-1 flex flex-col md:min-h-0 min-h-[300px]">
            <h4 className="text-sm font-bold mb-3 flex items-center gap-2 flex-shrink-0"><Palette className="w-4 h-4"/> 스타일</h4>
            
            {/* Category Tabs */}
            <div className="flex overflow-x-auto gap-2 mb-3 pb-2 -mx-2 px-2 scrollbar-thin scrollbar-thumb-slate-300 flex-shrink-0">
              {STYLE_CATEGORIES.map(category => (
                <button
                  key={category}
                  onClick={() => setActiveCategory(category)}
                  className={`px-3 py-1.5 rounded-full text-[10px] font-bold whitespace-nowrap transition-all flex-shrink-0 ${
                    activeCategory === category 
                      ? 'bg-slate-800 text-white shadow-md' 
                      : 'bg-white text-slate-500 border border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {category}
                </button>
              ))}
            </div>

            <div className="flex-grow overflow-y-auto pr-1 md:min-h-0">
              <div className="grid grid-cols-2 gap-2 relative">
                {ANIMATION_STYLES.filter(s => s.category === activeCategory).map(s => (
                  <div key={s.name} className="relative group">
                    <button 
                      onClick={() => handleSelectStyle(s)} 
                      onMouseEnter={() => setHoveredStyle(s.name)}
                      onMouseLeave={() => setHoveredStyle(null)}
                      className={`w-full p-2 rounded-xl border-2 flex items-center gap-2 text-[10px] font-bold transition-all text-left ${selectedStyle === s.prompt ? 'border-blue-500 bg-blue-50 text-blue-600' : 'border-slate-100 bg-white text-slate-500 hover:border-slate-200'}`}
                    >
                      <div className="w-8 h-8 rounded-lg overflow-hidden bg-slate-100 flex-shrink-0 border border-slate-200">
                          <img src={getStylePreviewUrl(s.prompt, "")} alt={s.name} className="w-full h-full object-cover" />
                      </div>
                      <span className="truncate">{s.name}</span>
                    </button>
                    {/* Hover Preview Card - Adjusted position to be relative to viewport/container better */}
                    {hoveredStyle === s.name && (
                      <div className="fixed z-50 right-[350px] top-1/2 -translate-y-1/2 w-64 bg-white rounded-xl shadow-2xl p-3 border border-slate-200 pointer-events-none animate-in fade-in zoom-in-95 duration-200">
                          <div className="w-full aspect-square rounded-lg overflow-hidden bg-slate-100 mb-3 relative">
                              <img src={getStylePreviewUrl(s.prompt, "")} alt={s.name} className="w-full h-full object-cover" />
                              <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent flex items-end p-2">
                                  <span className="text-white text-xs font-bold">Preview</span>
                              </div>
                          </div>
                          <h5 className="font-bold text-sm mb-1">{s.name}</h5>
                          <p className="text-[10px] text-slate-500 leading-tight">{s.prompt}</p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Characters segment */}
          <div className="md:h-[25vh] min-h-[150px] flex flex-col md:min-h-0 border-t pt-4 flex-shrink-0">
            <div className="flex justify-between items-center mb-3 flex-shrink-0">
              <h4 className="text-sm font-bold flex items-center gap-2"><Users className="w-4 h-4"/> 캐릭터</h4>
              <button onClick={handleSaveCharacter} title="현재 프레임을 캐릭터로 저장" className="p-1 hover:bg-slate-200 rounded transition-colors"><UserPlus className="w-4 h-4"/></button>
            </div>
            <div className="flex-grow overflow-y-auto min-h-0 pr-1">
              {cast.length === 0 ? (
                <div className="h-full flex items-center justify-center border-2 border-dashed border-slate-200 rounded-xl p-4 text-center bg-slate-50/50">
                  <p className="text-[10px] text-slate-400">현재 프레임을 캐릭터로 등록하여 일관된 스타일로 생성할 수 있습니다.</p>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  {cast.map((c, i) => (
                    <div key={i} onClick={() => handleSelectCharacter(i)} className={`relative p-1 rounded-xl border-2 cursor-pointer transition-all ${selectedCharacterIndices.includes(i) ? 'border-blue-500 bg-blue-50' : 'border-slate-100 bg-white'}`}>
                      <img src={c} className="w-full aspect-square object-contain rounded-lg"/>
                      <button onClick={e => handleRemoveCharacter(e, i)} className="absolute -top-1 -right-1 bg-red-500 text-white rounded-full w-5 h-5 text-[10px] flex items-center justify-center shadow-lg hover:scale-110">X</button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );

  const errorModal = showErrorModal && (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
        <div className="bg-white p-6 rounded-xl shadow-lg w-full max-w-md">
            <div className="flex justify-between items-center mb-4">
                <h3 className="font-bold text-lg text-red-600">오류 발생</h3>
                <button onClick={closeErrorModal} className="p-1 hover:bg-slate-200 rounded-full"><X className="w-5 h-5"/></button>
            </div>
            <p className="text-sm text-slate-700 bg-red-50 p-3 rounded-lg">{errorMessage}</p>
            <button onClick={closeErrorModal} className="w-full mt-6 py-2 bg-slate-800 text-white rounded-lg font-bold text-sm">닫기</button>
        </div>
    </div>
  );

  const aspectRatioConfirmationModal = showAspectRatioConfirm && (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white p-6 rounded-xl shadow-lg w-full max-w-sm text-center">
        <h3 className="font-bold text-lg mb-2">화면 비율 변경</h3>
        <p className="text-sm text-slate-600 mb-6">화면 비율을 변경하면 모든 프레임이 삭제됩니다. 계속하시겠습니까?</p>
        <div className="flex gap-4">
          <button onClick={() => setShowAspectRatioConfirm(false)} className="flex-1 py-2 bg-slate-200 rounded-lg font-bold text-sm hover:bg-slate-300 transition-colors">취소</button>
          <button onClick={handleConfirmAspectRatioChange} className="flex-1 py-2 bg-red-500 text-white rounded-lg font-bold text-sm hover:bg-red-600 transition-colors">삭제하고 변경</button>
        </div>
      </div>
    </div>
  );
  
  const scriptModal = showScriptModal && (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
        <div className="bg-white p-6 rounded-xl shadow-lg w-full max-w-2xl flex flex-col h-[80vh]">
            <div className="flex justify-between items-center mb-4">
                <h3 className="font-bold text-lg flex items-center gap-2"><FileText className="w-5 h-5"/> 스크립트로 장면 만들기</h3>
                <button onClick={() => setShowScriptModal(false)} className="p-1 hover:bg-slate-200 rounded-full"><X className="w-5 h-5"/></button>
            </div>
            <textarea value={scriptText} onChange={e => setScriptText(e.target.value)} placeholder="여기에 이야기나 시나리오를 붙여넣으세요..." className="flex-grow w-full p-4 border rounded-lg resize-none text-sm leading-relaxed"></textarea>
            <button 
              onClick={() => {
                setGenerationConfig({ type: 'script', data: { script: scriptText } });
                setShowGenerationSettingsModal(true);
                setShowScriptModal(false);
              }} 
              disabled={!scriptText}
              className="w-full mt-6 py-3 bg-blue-600 text-white rounded-lg font-bold text-sm flex items-center justify-center gap-2 hover:bg-blue-700 disabled:bg-slate-400">
                <Settings2 className="w-5 h-5"/> 다음
            </button>
        </div>
    </div>
  );
  
  const generationSettingsModal = showGenerationSettingsModal && generationConfig && (
      <GenerationSettingsModal
          isOpen={showGenerationSettingsModal}
          onClose={() => setShowGenerationSettingsModal(false)}
          config={generationConfig}
          onSubmit={handleConfirmGeneration}
      />
  );

  const exportModal = showExportModal && (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white p-6 rounded-xl shadow-lg w-full max-w-md">
        <div className="flex justify-between items-center mb-4">
          <h3 className="font-bold text-lg flex items-center gap-2"><Download className="w-5 h-5"/> 콘텐츠 내보내기</h3>
          <button onClick={() => setShowExportModal(false)} className="p-1 hover:bg-slate-200 rounded-full"><X className="w-5 h-5"/></button>
        </div>
        <p className="text-sm text-slate-500 mb-6">애니메이션 프로젝트를 원하는 형식으로 내보내세요.</p>
        <div className="space-y-3">
          <button 
            onClick={handleExportFrames}
            className="w-full py-3 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg font-bold text-sm flex items-center justify-center gap-2 transition-colors"
          >
            <Download className="w-4 h-4"/> PNG 프레임 다운로드 (ZIP)
          </button>
          <button 
            onClick={handleExportGif}
            disabled={isExporting}
            className="w-full py-3 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
          >
            {isExporting ? <LoaderCircle className="w-4 h-4 animate-spin"/> : <Download className="w-4 h-4"/>} GIF 애니메이션 다운로드
          </button>
          <button 
            onClick={handleExportWebM}
            disabled={isExportingWebM}
            className="w-full py-3 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
          >
            {isExportingWebM ? <LoaderCircle className="w-4 h-4 animate-spin"/> : <Download className="w-4 h-4"/>} WebM 동영상 다운로드
          </button>
          <label className="block text-sm font-bold text-slate-700">
            MP4 출력 해상도
            <select data-p14-mp4-resolution="true" aria-label="MP4 출력 해상도" value={mp4Resolution} disabled={isExportingMp4} onChange={e=>{const n=Number(e.target.value);if(n===540||n===720||n===1080)setMp4Resolution(n);}} className="block mt-1 w-full border border-slate-300 rounded-lg p-2 disabled:opacity-50">
              {([540,720,1080] as const).map(n=>{const d=mp4Dimensions(aspectRatio,n);return <option key={n} value={n}>{n}p · {d.width}×{d.height}{n===540?' (기본)':''}</option>;})}
            </select>
            <span className="block mt-1 text-xs font-normal text-slate-500">원본보다 큰 해상도는 확대 출력이며, 고해상도는 처리 시간과 메모리 사용량이 증가합니다. 음성 포함 출력은 브라우저에 따라 WebM으로 저장될 수 있습니다.</span>
          </label>
          <button 
            onClick={handleExportMp4}
            disabled={isExportingMp4}
            className="w-full py-3 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
          >
            {isExportingMp4 ? <LoaderCircle className="w-4 h-4 animate-spin"/> : <Download className="w-4 h-4"/>} MP4 동영상 다운로드
          </button>
        </div>
        <button 
          onClick={() => setShowExportModal(false)}
          className="w-full mt-6 py-2 bg-slate-800 text-white rounded-lg font-bold text-sm hover:bg-slate-900 transition-colors"
        >
          닫기
        </button>
      </div>
    </div>
  );

  return (
    <div className="w-full min-h-screen md:h-screen md:max-h-screen p-4 flex flex-col font-sans text-slate-800 overflow-y-auto md:overflow-hidden bg-slate-100">
        {errorModal}
        {aspectRatioConfirmationModal}
        {scriptModal}
        {generationSettingsModal}
        {exportModal}
        {viewMode === 'timeline' ? renderTimelineView() : renderEditorView()}
    </div>
  );
}

function GenerationSettingsModal({ isOpen, onClose, config, onSubmit }) {
    const [activeTab, setActiveTab] = useState<'simple' | 'detailed'>('simple');
    const [sceneCount, setSceneCount] = useState(5);
    const [secondsPerScene, setSecondsPerScene] = useState(5);
    const [charsPerScene, setCharsPerScene] = useState(150);

    const sourceText = config.type === 'audio' ? `오디오 (${config.data.duration.toFixed(1)}초)` : `스크립트 (${config.data.script.length}자)`;

    useEffect(() => {
        if (config.type === 'audio') {
            const calculatedScenes = Math.max(1, Math.round(config.data.duration / secondsPerScene));
            setSceneCount(calculatedScenes);
        } else {
            const calculatedScenes = Math.max(1, Math.round(config.data.script.length / charsPerScene));
            setSceneCount(calculatedScenes);
        }
    }, [config, secondsPerScene, charsPerScene]);

    const handleDetailedSceneCountChange = (value) => {
        const count = Number(value);
        if (count > 0) {
            setSceneCount(count);
            if (config.type === 'audio') {
                setSecondsPerScene(config.data.duration / count);
            } else {
                setCharsPerScene(config.data.script.length / count);
            }
        }
    }

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white p-6 rounded-xl shadow-lg w-full max-w-lg">
                <div className="flex justify-between items-center mb-4">
                    <h3 className="font-bold text-lg">장면 생성 설정 ({sourceText})</h3>
                    <button onClick={onClose} className="p-1 hover:bg-slate-200 rounded-full"><X className="w-5 h-5"/></button>
                </div>

                <div className="border-b border-slate-200 mb-4">
                    <nav className="-mb-px flex space-x-6">
                        <button onClick={() => setActiveTab('simple')} className={`py-2 px-1 border-b-2 font-medium text-sm ${activeTab === 'simple' ? 'border-blue-500 text-blue-600' : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'}`}>간단 설정</button>
                        <button onClick={() => setActiveTab('detailed')} className={`py-2 px-1 border-b-2 font-medium text-sm ${activeTab === 'detailed' ? 'border-blue-500 text-blue-600' : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'}`}>세부 설정</button>
                    </nav>
                </div>

                <div className="space-y-4">
                    {activeTab === 'simple' && (
                        <div>
                            <label className="block text-sm font-medium text-slate-700">장면 수: {sceneCount}</label>
                            <input type="range" min="1" max="50" value={sceneCount} onChange={e => handleDetailedSceneCountChange(e.target.value)} className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer"/>
                        </div>
                    )}
                    {activeTab === 'detailed' && (
                        <div className="space-y-4">
                            {config.type === 'audio' && (
                                <div>
                                    <label className="block text-sm font-medium text-slate-700">장면 당 평균 시간 (초)</label>
                                    <input type="number" value={secondsPerScene.toFixed(1)} onChange={e => setSecondsPerScene(Number(e.target.value))} className="mt-1 block w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-sm shadow-sm placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"/>
                                </div>
                            )}
                             {config.type === 'script' && (
                                <div>
                                    <label className="block text-sm font-medium text-slate-700">장면 당 평균 글자 수</label>
                                    <input type="number" value={Math.round(charsPerScene)} onChange={e => setCharsPerScene(Number(e.target.value))} className="mt-1 block w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-sm shadow-sm placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"/>
                                </div>
                            )}
                             <div>
                                <label className="block text-sm font-bold text-slate-700">총 장면 수 (직접 입력)</label>
                                <input type="number" value={sceneCount} onChange={e => handleDetailedSceneCountChange(e.target.value)} className="mt-1 block w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-sm shadow-sm placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"/>
                            </div>
                        </div>
                    )}
                </div>

                <div className="flex justify-end gap-4 mt-8">
                    <button onClick={onClose} className="px-6 py-2 bg-slate-200 text-slate-800 rounded-lg font-bold text-sm hover:bg-slate-300">취소</button>
                    <button onClick={() => onSubmit({ sceneCount })} className="px-4 py-2 bg-slate-600 text-white rounded-lg font-bold text-sm">장면 계획</button><button onClick={() => {if(window.confirm('기존 Gemini 이미지 API로 빈 장면을 생성합니다. 현재 한도 및 비용을 확인했습니까?'))onSubmit({sceneCount,generateImages:true});}} className="px-4 py-2 bg-blue-600 text-white rounded-lg font-bold text-sm">장면+이미지 생성</button>
                </div>
            </div>
        </div>
    );
}