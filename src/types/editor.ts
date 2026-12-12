export type ColorGradePresetId =
  | 'warm_cinematic'
  | 'vibrant_modern'
  | 'soft_film'
  | 'original';

export type MusicStyleId =
  | 'acoustic_reflective'
  | 'cinematic_ambient'
  | 'lofi_calm'
  | 'none';

export type SubtitleAnimationId = 'fade_up' | 'soft_pop' | 'clean_fade';

export type StoryPhase = 'hook' | 'build' | 'climax' | 'cta';

export interface CameraMotionSegment {
  id: string;
  label: string;
  startTime: number;
  endTime: number;
  startScale: number;
  endScale: number;
  panX: number; // -0.05 to 0.05
  panY: number; // -0.05 to 0.05
}

export interface StoryBeat {
  id: string;
  phase: StoryPhase;
  title: string;
  startTime: number;
  endTime: number;
  visualNote: string;
  retentionReason: string;
}

export interface SubtitleCue {
  id: string;
  startTime: number;
  endTime: number;
  text: string;
  highlightWords: string[];
}

export interface TrimSettings {
  startTime: number;
  endTime: number;
  tightenDeadAir: boolean;
  deadAirStart: number;
  deadAirEnd: number;
  deadAirSpeed: number; // e.g., 1.25x during quiet transitions
}

export interface ColorSettings {
  preset: ColorGradePresetId;
  warmth: number; // -25 to 25
  contrast: number; // 0.85 to 1.25
  saturation: number; // 0.75 to 1.35
  brightness: number; // -0.08 to 0.08
  sharpen: number; // 0 to 1.5
  vignette: number; // 0 to 0.45
}

export interface AudioSettings {
  denoise: boolean;
  vocalClarity: boolean;
  normalizeLoudness: boolean;
  narratorGain: number; // 0.6 to 1.8
  musicStyle: MusicStyleId;
  musicVolume: number; // 0 to 0.45
  autoDucking: boolean;
  sfxEnabled: boolean;
  sfxVolume: number; // 0 to 0.6
}

export interface SubtitleSettings {
  enabled: boolean;
  fontSize: number; // 42 to 72 (in 1080x1920 px)
  verticalPosition: number; // 24 to 82 (% from top)
  animation: SubtitleAnimationId;
  accentColor: string;
  showShadow: boolean;
  cues: SubtitleCue[];
}

export interface CtaSettings {
  enabled: boolean;
  text: string;
  subtext: string;
  startTime: number;
  endTime: number;
}

export interface EditProject {
  id: string;
  title: string;
  summary: string;
  sourceVideoUrl: string;
  sourceVideoName: string;
  duration: number;
  nativeWidth: number;
  nativeHeight: number;
  nativeFps: number;
  trim: TrimSettings;
  color: ColorSettings;
  cameraEnabled: boolean;
  cameraIntensity: number; // 0 to 1.5 multiplier
  cameraSegments: CameraMotionSegment[];
  audio: AudioSettings;
  subtitles: SubtitleSettings;
  cta: CtaSettings;
  storyBeats: StoryBeat[];
  directorNotes: string[];
}

export interface RenderResult {
  id: string;
  url: string;
  downloadUrl: string;
  filename: string;
  sizeBytes: number;
  width: number;
  height: number;
  fps: number;
  duration: number;
  createdAt: string;
}

export const COLOR_PRESETS: Record<
  ColorGradePresetId,
  {
    label: string;
    description: string;
    values: Omit<ColorSettings, 'preset'>;
  }
> = {
  warm_cinematic: {
    label: 'Hangat Sinematik & Teduh',
    description: 'Nuansa emas hangat alami, bayangan lembut, ketajaman terjaga.',
    values: {
      warmth: 12,
      contrast: 1.07,
      saturation: 1.06,
      brightness: 0.01,
      sharpen: 0.55,
      vignette: 0.22,
    },
  },
  vibrant_modern: {
    label: 'Kontras Tajam & Modern',
    description: 'Warna lebih hidup dan jernih untuk feed cepat Reels & TikTok.',
    values: {
      warmth: 4,
      contrast: 1.13,
      saturation: 1.16,
      brightness: 0.02,
      sharpen: 0.8,
      vignette: 0.14,
    },
  },
  soft_film: {
    label: 'Lembut Minimalis & Elegan',
    description: 'Kontras halus dengan warna tenang bergaya film dokumenter.',
    values: {
      warmth: 7,
      contrast: 1.02,
      saturation: 0.94,
      brightness: 0.015,
      sharpen: 0.35,
      vignette: 0.26,
    },
  },
  original: {
    label: 'Warna Asli Video',
    description: 'Mempertahankan warna mentah tanpa koreksi tambahan.',
    values: {
      warmth: 0,
      contrast: 1.0,
      saturation: 1.0,
      brightness: 0,
      sharpen: 0,
      vignette: 0,
    },
  },
};

export const MUSIC_STYLE_META: Record<
  MusicStyleId,
  { label: string; description: string; bpm: string }
> = {
  acoustic_reflective: {
    label: 'Akustik Lembut & Reflektif',
    description: 'Petikan akustik hangat dengan pad tenang yang menyatu dengan narasi.',
    bpm: '76 BPM · D Mayor',
  },
  cinematic_ambient: {
    label: 'Ambience Sinematik Emosional',
    description: 'Lapisan string lembut yang membangun kekhusyukan di bagian klimaks.',
    bpm: '68 BPM · D Mayor',
  },
  lofi_calm: {
    label: 'Lo-Fi Tenang & Modern',
    description: 'Akor electric piano hangat dan ritme ringan untuk kenyamanan menonton.',
    bpm: '82 BPM · D Mayor',
  },
  none: {
    label: 'Tanpa Musik Latar',
    description: 'Fokus penuh pada kejernihan suara narator dan aksen SFX.',
    bpm: 'Vokal Saja',
  },
};

export const DEFAULT_VIDEO_URL =
  '/assets/aistudio/gemini_generated_video_5d2c6aae_9647d315.mp4';

export function createDefaultProject(): EditProject {
  return {
    id: 'doa-rasulullah-directors-cut',
    title: 'Doa Paling Sering Dibaca Rasulullah',
    summary:
      'Penyuntingan vertikal 9:16 siap tayang dengan Hook 2,3 detik pertama, gerak kamera halus, color grading hangat sinematik, mastering vokal + musik akustik reflektif, subtitle putih beraksen kuning, serta CTA penutup yang teduh.',
    sourceVideoUrl: DEFAULT_VIDEO_URL,
    sourceVideoName: 'gemini_generated_video_5d2c6aae_9647d315.mp4',
    duration: 10.0,
    nativeWidth: 720,
    nativeHeight: 1280,
    nativeFps: 24,
    trim: {
      startTime: 0,
      endTime: 10.0,
      tightenDeadAir: false,
      deadAirStart: 2.35,
      deadAirEnd: 3.45,
      deadAirSpeed: 1.25,
    },
    color: {
      preset: 'warm_cinematic',
      ...COLOR_PRESETS.warm_cinematic.values,
    },
    cameraEnabled: true,
    cameraIntensity: 1.0,
    cameraSegments: [
      {
        id: 'cam-hook',
        label: 'Hook Zoom-In',
        startTime: 0,
        endTime: 2.3,
        startScale: 1.0,
        endScale: 1.07,
        panX: 0,
        panY: -0.015,
      },
      {
        id: 'cam-transition',
        label: 'Transisi Sajadah',
        startTime: 2.3,
        endTime: 3.6,
        startScale: 1.07,
        endScale: 1.02,
        panX: 0,
        panY: 0.01,
      },
      {
        id: 'cam-climax',
        label: 'Push-In Klimaks Doa',
        startTime: 3.6,
        endTime: 8.65,
        startScale: 1.02,
        endScale: 1.11,
        panX: 0,
        panY: -0.01,
      },
      {
        id: 'cam-cta',
        label: 'Pull-Out Penutup',
        startTime: 8.65,
        endTime: 10.0,
        startScale: 1.11,
        endScale: 1.03,
        panX: 0,
        panY: 0,
      },
    ],
    audio: {
      denoise: true,
      vocalClarity: true,
      normalizeLoudness: true,
      narratorGain: 1.25,
      musicStyle: 'acoustic_reflective',
      musicVolume: 0.2,
      autoDucking: true,
      sfxEnabled: true,
      sfxVolume: 0.24,
    },
    subtitles: {
      enabled: true,
      fontSize: 54,
      verticalPosition: 30,
      animation: 'fade_up',
      accentColor: '#FACC15',
      showShadow: true,
      cues: [
        {
          id: 'sub-1',
          startTime: 0.05,
          endTime: 2.3,
          text: 'Mau bahagia dunia sekaligus selamat di akhirat?',
          highlightWords: ['bahagia', 'dunia', 'selamat', 'akhirat?'],
        },
        {
          id: 'sub-2',
          startTime: 3.65,
          endTime: 5.55,
          text: 'Rabbana atina fid-dunya hasanah,',
          highlightWords: ['hasanah,'],
        },
        {
          id: 'sub-3',
          startTime: 5.55,
          endTime: 7.05,
          text: 'wa fil-akhirati hasanah,',
          highlightWords: ['fil-akhirati', 'hasanah,'],
        },
        {
          id: 'sub-4',
          startTime: 7.05,
          endTime: 8.7,
          text: 'wa qina adzaban-nar.',
          highlightWords: ['adzaban-nar.'],
        },
        {
          id: 'sub-5',
          startTime: 8.75,
          endTime: 9.95,
          text: 'Aamiin.',
          highlightWords: ['Aamiin.'],
        },
      ],
    },
    cta: {
      enabled: true,
      text: 'Simpan & amalkan doa ini',
      subtext: 'Bagikan kebaikan untuk orang tersayang',
      startTime: 8.4,
      endTime: 10.0,
    },
    storyBeats: [
      {
        id: 'beat-hook',
        phase: 'hook',
        title: 'Hook Pertanyaan Emosional',
        startTime: 0.0,
        endTime: 2.3,
        visualNote:
          'Zoom-in halus 1.00x → 1.07x langsung sejak detik 0 tanpa intro lambat agar tatapan penonton terkunci pada pertanyaan pembuka.',
        retentionReason:
          'Menggugah rasa ingin tahu dalam 2,3 detik pertama dengan sorotan kata kunci kuning pada "bahagia dunia" dan "selamat di akhirat".',
      },
      {
        id: 'beat-build',
        phase: 'build',
        title: 'Transisi Suasana Khusyuk',
        startTime: 2.3,
        endTime: 3.6,
        visualNote:
          'Kamera sedikit mundur (1.07x → 1.02x) memberi ruang penuh saat sajadah muncul dan karakter duduk bersiap berdoa, diperkuat aksen SFX kilau lembut.',
        retentionReason:
          'Menjaga alur jeda tetap terasa hidup secara visual dan auditori sehingga penonton tidak menggeser layar.',
      },
      {
        id: 'beat-climax',
        phase: 'climax',
        title: 'Klimaks Inti Doa Sapu Jagat',
        startTime: 3.6,
        endTime: 8.65,
        visualNote:
          'Slow push-in emosional (1.02x → 1.11x) selaras dengan ekspresi haru karakter; subtitle ditempatkan di ruang bersih 30% atas agar wajah & tangan tetap utuh.',
        retentionReason:
          'Kombinasi vokal jernih, musik akustik yang merunduk halus, dan penekanan ejaan doa yang utuh membuat penonton bertahan hingga akhir.',
      },
      {
        id: 'beat-cta',
        phase: 'cta',
        title: 'Penutup Hangat & CTA Halus',
        startTime: 8.65,
        endTime: 10.0,
        visualNote:
          'Pull-out tenang (1.11x → 1.03x) mengiringi "Aamiin" dan gestur jempol, disertai kartu CTA tipis di zona aman bawah.',
        retentionReason:
          'Ajakan "Simpan & amalkan doa ini" terasa tulus, relevan dengan doa, dan mendorong simpan/bagikan organik tanpa terasa memaksa.',
      },
    ],
    directorNotes: [
      'Upscale tajam 720×1280 @ 24 FPS menjadi standar rilis 1080×1920 @ 30 FPS menggunakan filter Lanczos.',
      'Posisi subtitle dikunci di area 30% atas (tepat di bawah judul dan di atas kepala karakter) agar 100% bebas dari tombol kanan & keterangan bawah TikTok/Reels.',
      'Ejaan doa diselaraskan secara akurat menjadi "Rabbana atina fid-dunya hasanah, wa fil-akhirati hasanah, wa qina adzaban-nar" tanpa mengubah makna narasi.',
      'Audio vokal dibersihkan dari noise latar, dijernihkan pada pita kehadiran suara (3 kHz), dan diseimbangkan ke -14 LUFS agar narasi selalu lebih dominan dari musik akustik.',
    ],
  };
}
