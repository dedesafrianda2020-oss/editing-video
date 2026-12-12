import { GoogleGenAI, Type } from '@google/genai';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import type {
  CameraMotionSegment,
  ColorGradePresetId,
  MusicStyleId,
  StoryBeat,
  SubtitleCue,
} from '../src/types/editor';

export interface DirectorAnalysisResult {
  title: string;
  summary: string;
  recommendedColorPreset: ColorGradePresetId;
  recommendedMusicStyle: MusicStyleId;
  subtitleVerticalPosition: number;
  ctaText: string;
  ctaSubtext: string;
  subtitles: SubtitleCue[];
  storyBeats: StoryBeat[];
  cameraSegments: CameraMotionSegment[];
  directorNotes: string[];
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY belum terkonfigurasi di server. Pastikan kunci API tersedia di panel Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.webm') return 'video/webm';
  if (ext === '.mov') return 'video/quicktime';
  return 'video/mp4';
}

export async function analyzeVideoWithGemini(
  videoAbsPath: string,
  durationSec: number
): Promise<DirectorAnalysisResult> {
  const ai = getGeminiClient();
  const stat = await fs.stat(videoAbsPath);

  if (stat.size > 18 * 1024 * 1024) {
    throw new Error(
      'Ukuran video melebihi batas analisis langsung 18 MB. Gunakan video pendek vertikal di bawah 18 MB.'
    );
  }

  const videoBytes = await fs.readFile(videoAbsPath);
  const base64Data = videoBytes.toString('base64');

  const prompt = `Analisis video vertikal berdurasi ${durationSec.toFixed(1)} detik ini sebagai Senior Professional Video Editor, Creative Director, dan Social Media Content Strategist untuk TikTok, Instagram Reels, Facebook Reels, dan YouTube Shorts.

Tugas Anda:
1. Transkripsikan seluruh narasi suara dengan ejaan bahasa Indonesia (dan istilah Arab bila ada) yang tepat, sinkron dengan waktu (detik), tanpa mengubah makna narasi asli.
2. Untuk setiap segmen subtitle, pilih 1-3 kata kunci emosional/penting pada array highlightWords agar disorot warna kuning.
3. Susun 3-4 babak storytelling (phase: "hook", "build", "climax", "cta") yang mencakup 1-3 detik pertama sebagai HOOK kuat hingga penutup.
4. Susun 3-4 segmen gerak kamera halus (startScale & endScale antara 1.00 sampai 1.12, natural dan tidak berlebihan).
5. Tentukan posisi vertikal subtitle paling aman (subtitleVerticalPosition antara 28 sampai 76 persen dari atas) agar TIDAK menutupi wajah, objek utama, atau judul bawaan video.
6. Berikan CTA penutup yang relevan, halus, dan tidak memaksa.
7. Berikan 4 catatan penyuntingan profesional (directorNotes) dalam Bahasa Indonesia yang lugas, konkret, dan tidak menjanjikan FYP.

Seluruh teks keluaran wajib dalam Bahasa Indonesia yang bersih dan profesional.`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: getMimeType(videoAbsPath),
            data: base64Data,
          },
        },
        { text: prompt },
      ],
    },
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          summary: { type: Type.STRING },
          recommendedColorPreset: {
            type: Type.STRING,
            description: 'One of: warm_cinematic, vibrant_modern, soft_film, original',
          },
          recommendedMusicStyle: {
            type: Type.STRING,
            description: 'One of: acoustic_reflective, cinematic_ambient, lofi_calm, none',
          },
          subtitleVerticalPosition: { type: Type.NUMBER },
          ctaText: { type: Type.STRING },
          ctaSubtext: { type: Type.STRING },
          subtitles: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                startTime: { type: Type.NUMBER },
                endTime: { type: Type.NUMBER },
                text: { type: Type.STRING },
                highlightWords: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
              },
              required: ['startTime', 'endTime', 'text', 'highlightWords'],
            },
          },
          storyBeats: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                phase: { type: Type.STRING },
                title: { type: Type.STRING },
                startTime: { type: Type.NUMBER },
                endTime: { type: Type.NUMBER },
                visualNote: { type: Type.STRING },
                retentionReason: { type: Type.STRING },
              },
              required: ['phase', 'title', 'startTime', 'endTime', 'visualNote', 'retentionReason'],
            },
          },
          cameraSegments: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                label: { type: Type.STRING },
                startTime: { type: Type.NUMBER },
                endTime: { type: Type.NUMBER },
                startScale: { type: Type.NUMBER },
                endScale: { type: Type.NUMBER },
              },
              required: ['label', 'startTime', 'endTime', 'startScale', 'endScale'],
            },
          },
          directorNotes: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: [
          'title',
          'summary',
          'recommendedColorPreset',
          'recommendedMusicStyle',
          'subtitleVerticalPosition',
          'ctaText',
          'ctaSubtext',
          'subtitles',
          'storyBeats',
          'cameraSegments',
          'directorNotes',
        ],
      },
    },
  });

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error('Model AI tidak mengembalikan hasil analisis.');
  }

  const parsed = JSON.parse(rawText);

  const validPresets: ColorGradePresetId[] = [
    'warm_cinematic',
    'vibrant_modern',
    'soft_film',
    'original',
  ];
  const validMusic: MusicStyleId[] = [
    'acoustic_reflective',
    'cinematic_ambient',
    'lofi_calm',
    'none',
  ];
  const validPhases = new Set(['hook', 'build', 'climax', 'cta']);

  const clampTime = (val: unknown, fallback: number) => {
    const num = Number(val);
    if (!Number.isFinite(num)) return fallback;
    return Math.max(0, Math.min(durationSec, Math.round(num * 100) / 100));
  };

  return {
    title: String(parsed.title || 'Proyek Video Vertikal').slice(0, 100),
    summary: String(parsed.summary || '').slice(0, 420),
    recommendedColorPreset: validPresets.includes(parsed.recommendedColorPreset)
      ? parsed.recommendedColorPreset
      : 'warm_cinematic',
    recommendedMusicStyle: validMusic.includes(parsed.recommendedMusicStyle)
      ? parsed.recommendedMusicStyle
      : 'acoustic_reflective',
    subtitleVerticalPosition: Math.max(
      24,
      Math.min(80, Math.round(Number(parsed.subtitleVerticalPosition) || 30))
    ),
    ctaText: String(parsed.ctaText || 'Simpan & amalkan pesan ini').slice(0, 80),
    ctaSubtext: String(parsed.ctaSubtext || '').slice(0, 100),
    subtitles: Array.isArray(parsed.subtitles)
      ? parsed.subtitles.map((cue: Record<string, unknown>, idx: number) => {
          const s = clampTime(cue.startTime, 0);
          const e = Math.max(s + 0.3, clampTime(cue.endTime, Math.min(durationSec, s + 2)));
          return {
            id: `ai-sub-${idx + 1}`,
            startTime: s,
            endTime: Math.min(durationSec, e),
            text: String(cue.text || '').trim(),
            highlightWords: Array.isArray(cue.highlightWords)
              ? cue.highlightWords.map((w) => String(w).trim()).filter(Boolean)
              : [],
          };
        })
      : [],
    storyBeats: Array.isArray(parsed.storyBeats)
      ? parsed.storyBeats.map((b: Record<string, unknown>, idx: number) => {
          const s = clampTime(b.startTime, 0);
          const e = Math.max(s + 0.4, clampTime(b.endTime, durationSec));
          const phase = validPhases.has(String(b.phase))
            ? (String(b.phase) as StoryBeat['phase'])
            : idx === 0
              ? 'hook'
              : idx === parsed.storyBeats.length - 1
                ? 'cta'
                : 'climax';
          return {
            id: `ai-beat-${idx + 1}`,
            phase,
            title: String(b.title || `Babak ${idx + 1}`),
            startTime: s,
            endTime: Math.min(durationSec, e),
            visualNote: String(b.visualNote || ''),
            retentionReason: String(b.retentionReason || ''),
          };
        })
      : [],
    cameraSegments: Array.isArray(parsed.cameraSegments)
      ? parsed.cameraSegments.map((c: Record<string, unknown>, idx: number) => {
          const s = clampTime(c.startTime, 0);
          const e = Math.max(s + 0.4, clampTime(c.endTime, durationSec));
          return {
            id: `ai-cam-${idx + 1}`,
            label: String(c.label || `Gerak ${idx + 1}`),
            startTime: s,
            endTime: Math.min(durationSec, e),
            startScale: Math.max(1, Math.min(1.15, Number(c.startScale) || 1.0)),
            endScale: Math.max(1, Math.min(1.15, Number(c.endScale) || 1.06)),
            panX: 0,
            panY: 0,
          };
        })
      : [],
    directorNotes: Array.isArray(parsed.directorNotes)
      ? parsed.directorNotes.map((n: unknown) => String(n)).filter(Boolean).slice(0, 6)
      : [],
  };
}
