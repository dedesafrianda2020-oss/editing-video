import { execFile } from 'node:child_process';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import type { EditProject, RenderResult } from '../src/types/editor';
import { buildAssSubtitles } from './assBuilder';
import { generateBgmWav, generateSfxWav } from './audioSynth';

const execFileAsync = promisify(execFile);

export interface VideoProbeInfo {
  duration: number;
  width: number;
  height: number;
  fps: number;
  hasAudio: boolean;
}

export async function probeVideo(filePath: string): Promise<VideoProbeInfo> {
  const { stdout } = await execFileAsync('ffprobe', [
    '-v',
    'quiet',
    '-print_format',
    'json',
    '-show_format',
    '-show_streams',
    filePath,
  ]);
  const data = JSON.parse(stdout);
  const vStream = (data.streams || []).find((s: { codec_type: string }) => s.codec_type === 'video');
  const aStream = (data.streams || []).find((s: { codec_type: string }) => s.codec_type === 'audio');

  let fps = 30;
  if (vStream?.avg_frame_rate && vStream.avg_frame_rate.includes('/')) {
    const [num, den] = vStream.avg_frame_rate.split('/').map(Number);
    if (den > 0 && num > 0) fps = Math.round((num / den) * 100) / 100;
  }

  const duration = Number(data.format?.duration || vStream?.duration || 10);
  return {
    duration: Number.isFinite(duration) && duration > 0 ? duration : 10,
    width: Number(vStream?.width || 720),
    height: Number(vStream?.height || 1280),
    fps,
    hasAudio: Boolean(aStream),
  };
}

/**
 * Builds a piecewise cosine-eased FFmpeg zoompan expression evaluated per frame at 30 FPS.
 * `on/30` gives exact elapsed output time in seconds when `d=1` on a 30fps stream.
 */
function buildZoompanExpression(project: EditProject, trimStart: number): string {
  if (!project.cameraEnabled || project.cameraIntensity <= 0.01 || project.cameraSegments.length === 0) {
    return '1.0';
  }

  const intensity = Math.max(0, Math.min(1.5, project.cameraIntensity));
  const segs = [...project.cameraSegments].sort((a, b) => a.startTime - b.startTime);

  let expr = '1.0';
  for (let i = segs.length - 1; i >= 0; i--) {
    const seg = segs[i];
    const s = Math.max(0, seg.startTime - trimStart);
    const e = Math.max(s + 0.05, seg.endTime - trimStart);
    const z0 = Math.max(1, 1 + (seg.startScale - 1) * intensity);
    const z1 = Math.max(1, 1 + (seg.endScale - 1) * intensity);
    const dur = Math.max(0.05, e - s);
    // Smooth cosine interpolation using output frame timestamp (on/30)
    const tExpr = '(on/30)';
    const lerp = `(${z0.toFixed(4)}+(${(z1 - z0).toFixed(4)})*(0.5-0.5*cos(PI*min(1,max(0,(${tExpr}-${s.toFixed(3)})/${dur.toFixed(3)})))))`;
    expr = `if(between(${tExpr},${s.toFixed(3)},${e.toFixed(3)}),${lerp},${expr})`;
  }
  return expr;
}

/**
 * Escapes a file path for FFmpeg's libass filter argument.
 */
function escapeFilterPath(filePath: string): string {
  return filePath
    .replace(/\\/g, '/')
    .replace(/:/g, '\\:')
    .replace(/'/g, "\\'");
}

export async function renderProjectToMp4(
  project: EditProject,
  sourceAbsPath: string,
  rendersDir: string
): Promise<RenderResult> {
  await fs.mkdir(rendersDir, { recursive: true });

  const renderId = `karsacut_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const workDir = path.join(rendersDir, `tmp_${renderId}`);
  await fs.mkdir(workDir, { recursive: true });

  try {
    const probe = await probeVideo(sourceAbsPath);
    const trimStart = Math.max(0, Math.min(probe.duration - 0.5, project.trim.startTime));
    const trimEnd = Math.max(trimStart + 0.5, Math.min(probe.duration, project.trim.endTime));
    const effectiveDuration = Math.max(0.5, trimEnd - trimStart);

    // 1. Write ASS subtitles (white + golden-yellow highlight + CTA)
    const assPath = path.join(workDir, 'subtitles.ass');
    const assContent = buildAssSubtitles(project.subtitles, project.cta, trimStart, effectiveDuration);
    await fs.writeFile(assPath, assContent, 'utf8');

    // 2. Synthesize BGM & SFX WAV tracks matching preview
    const bgmPath = path.join(workDir, 'bgm.wav');
    const sfxPath = path.join(workDir, 'sfx.wav');
    const hasMusic = project.audio.musicStyle !== 'none' && project.audio.musicVolume > 0.005;
    const hasSfx = project.audio.sfxEnabled && project.audio.sfxVolume > 0.005;

    if (hasMusic) {
      await fs.writeFile(bgmPath, generateBgmWav(project.audio.musicStyle, effectiveDuration + 0.3));
    }
    if (hasSfx) {
      const transitionBeat = project.storyBeats.find((b) => b.phase === 'build');
      const climaxBeat = project.storyBeats.find((b) => b.phase === 'climax');
      const ctaBeat = project.storyBeats.find((b) => b.phase === 'cta');
      await fs.writeFile(
        sfxPath,
        generateSfxWav(effectiveDuration + 0.3, {
          transition: transitionBeat ? Math.max(0.2, transitionBeat.startTime - trimStart) : undefined,
          climax: climaxBeat ? Math.max(0.5, climaxBeat.startTime - trimStart + 1.2) : undefined,
          cta: ctaBeat ? Math.max(0.5, ctaBeat.startTime - trimStart) : undefined,
        })
      );
    }

    // 3. Build Video Filtergraph -> 1080x1920 @ 30 FPS + Smooth Zoom + Warm Cinematic Grade + ASS Subtitles
    const vFilters: string[] = [];

    // Standardize to 30 FPS and crisp 9:16 aspect fill without distortion
    vFilters.push('fps=30');
    if (project.cameraEnabled && project.cameraIntensity > 0.01) {
      // Oversample slightly above 1080x1920 for smooth sub-pixel zoom with fast render speed
      vFilters.push('scale=1260:2240:force_original_aspect_ratio=increase:flags=lanczos');
      vFilters.push('crop=1260:2240');
      const zExpr = buildZoompanExpression(project, trimStart);
      vFilters.push(
        `zoompan=z='${zExpr}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=1080x1920:fps=30`
      );
    } else {
      vFilters.push('scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos');
      vFilters.push('crop=1080:1920');
    }
    vFilters.push('setsar=1');

    // Color grading: EQ (brightness, contrast, saturation)
    const { contrast, saturation, brightness, warmth, sharpen, vignette } = project.color;
    if (
      Math.abs(contrast - 1) > 0.005 ||
      Math.abs(saturation - 1) > 0.005 ||
      Math.abs(brightness) > 0.002
    ) {
      vFilters.push(
        `eq=contrast=${contrast.toFixed(3)}:saturation=${saturation.toFixed(3)}:brightness=${brightness.toFixed(3)}`
      );
    }

    // Warmth / Color Balance (Warm golden tone for Hangat Sinematik & Teduh)
    if (Math.abs(warmth) > 0.5) {
      const wNorm = Math.max(-0.25, Math.min(0.25, warmth / 120));
      const rs = (wNorm * 0.45).toFixed(3);
      const rm = (wNorm * 0.65).toFixed(3);
      const rh = (wNorm * 0.75).toFixed(3);
      const bs = (-wNorm * 0.45).toFixed(3);
      const bm = (-wNorm * 0.55).toFixed(3);
      const bh = (-wNorm * 0.65).toFixed(3);
      const gm = (wNorm * 0.14).toFixed(3);
      vFilters.push(`colorbalance=rs=${rs}:rm=${rm}:rh=${rh}:gm=${gm}:bs=${bs}:bm=${bm}:bh=${bh}`);
    }

    // Natural sharpening (crisp illustration/subject without over-sharpening)
    if (sharpen > 0.05) {
      const amt = Math.min(1.5, sharpen).toFixed(2);
      vFilters.push(`unsharp=5:5:${amt}:5:5:0.0`);
    }

    // Subtle cinematic vignette
    if (vignette > 0.02) {
      const angle = (Math.PI / 5 + vignette * 0.55).toFixed(3);
      vFilters.push(`vignette=angle=${angle}:mode=backward`);
    }

    // Burn crisp ASS subtitles + CTA on top
    vFilters.push(`ass='${escapeFilterPath(assPath)}'`);

    // 4. Build Audio Filtergraph -> Denoise + Vocal Clarity + Narrator Dominance + Auto-Ducking BGM + SFX + EBU R128
    const ffmpegInputs: string[] = [
      '-ss',
      trimStart.toFixed(3),
      '-t',
      effectiveDuration.toFixed(3),
      '-i',
      sourceAbsPath,
    ];

    let nextInputIdx = 1;
    let bgmIdx = -1;
    let sfxIdx = -1;

    if (hasMusic) {
      ffmpegInputs.push('-t', effectiveDuration.toFixed(3), '-i', bgmPath);
      bgmIdx = nextInputIdx++;
    }
    if (hasSfx) {
      ffmpegInputs.push('-t', effectiveDuration.toFixed(3), '-i', sfxPath);
      sfxIdx = nextInputIdx++;
    }

    const filterParts: string[] = [];
    filterParts.push(`[0:v]${vFilters.join(',')}[vout]`);

    if (probe.hasAudio) {
      const voiceChain: string[] = [
        'aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo',
      ];
      if (project.audio.denoise) {
        voiceChain.push('highpass=f=85');
        voiceChain.push('afftdn=nr=11:nf=-30');
      }
      if (project.audio.vocalClarity) {
        // Warm low-mid clarity + 3kHz presence lift + gentle vocal compression
        voiceChain.push('equalizer=f=240:t=q:w=1.2:g=-1.8');
        voiceChain.push('equalizer=f=3100:t=q:w=1.3:g=3.2');
        voiceChain.push('equalizer=f=9500:t=q:w=1.2:g=1.4');
        voiceChain.push('acompressor=threshold=-20dB:ratio=2.8:attack=8:release=140:makeup=2');
      }
      voiceChain.push(`volume=${Math.max(0.2, Math.min(2.2, project.audio.narratorGain)).toFixed(2)}`);
      voiceChain.push('aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo');

      if (hasMusic && project.audio.autoDucking) {
        filterParts.push(`[0:a]${voiceChain.join(',')},asplit=2[vmain][vsc]`);
        filterParts.push(
          `[${bgmIdx}:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,volume=${project.audio.musicVolume.toFixed(3)}[bgmraw]`
        );
        filterParts.push(
          `[bgmraw][vsc]sidechaincompress=threshold=0.03:ratio=4.5:attack=25:release=320[bgmduck]`
        );

        const mixInputs = ['[vmain]', '[bgmduck]'];
        if (hasSfx) {
          filterParts.push(
            `[${sfxIdx}:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,volume=${project.audio.sfxVolume.toFixed(3)}[sfxvol]`
          );
          mixInputs.push('[sfxvol]');
        }
        const finalNorm = project.audio.normalizeLoudness
          ? ',loudnorm=I=-14:TP=-1.5:LRA=9'
          : ',alimiter=limit=0.95';
        filterParts.push(
          `${mixInputs.join('')}amix=inputs=${mixInputs.length}:duration=first:dropout_transition=0:weights='${mixInputs.map(() => '1').join(' ')}'${finalNorm}[aout]`
        );
      } else {
        filterParts.push(`[0:a]${voiceChain.join(',')}[vmain]`);
        const mixInputs = ['[vmain]'];
        if (hasMusic) {
          filterParts.push(
            `[${bgmIdx}:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,volume=${project.audio.musicVolume.toFixed(3)}[bgmvol]`
          );
          mixInputs.push('[bgmvol]');
        }
        if (hasSfx) {
          filterParts.push(
            `[${sfxIdx}:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,volume=${project.audio.sfxVolume.toFixed(3)}[sfxvol]`
          );
          mixInputs.push('[sfxvol]');
        }
        const finalNorm = project.audio.normalizeLoudness
          ? ',loudnorm=I=-14:TP=-1.5:LRA=9'
          : ',alimiter=limit=0.95';
        if (mixInputs.length > 1) {
          filterParts.push(
            `${mixInputs.join('')}amix=inputs=${mixInputs.length}:duration=first:dropout_transition=0:weights='${mixInputs.map(() => '1').join(' ')}'${finalNorm}[aout]`
          );
        } else {
          filterParts.push(`[vmain]anull${finalNorm}[aout]`);
        }
      }
    } else if (hasMusic || hasSfx) {
      const mixInputs: string[] = [];
      if (hasMusic) {
        filterParts.push(
          `[${bgmIdx}:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,volume=${project.audio.musicVolume.toFixed(3)}[bgmvol]`
        );
        mixInputs.push('[bgmvol]');
      }
      if (hasSfx) {
        filterParts.push(
          `[${sfxIdx}:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,volume=${project.audio.sfxVolume.toFixed(3)}[sfxvol]`
        );
        mixInputs.push('[sfxvol]');
      }
      if (mixInputs.length > 1) {
        filterParts.push(
          `${mixInputs.join('')}amix=inputs=${mixInputs.length}:duration=first:weights='1 1',alimiter=limit=0.95[aout]`
        );
      } else {
        filterParts.push(`${mixInputs[0]}alimiter=limit=0.95[aout]`);
      }
    } else {
      filterParts.push(`anullsrc=channel_layout=stereo:sample_rate=48000,atrim=0:${effectiveDuration.toFixed(3)}[aout]`);
    }

    const outputFilename = `${renderId}_1080x1920_30fps.mp4`;
    const outputAbsPath = path.join(rendersDir, outputFilename);

    const ffmpegArgs = [
      '-y',
      ...ffmpegInputs,
      '-filter_complex',
      filterParts.join(';'),
      '-map',
      '[vout]',
      '-map',
      '[aout]',
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '20',
      '-pix_fmt',
      'yuv420p',
      '-r',
      '30',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-ar',
      '48000',
      '-movflags',
      '+faststart',
      outputAbsPath,
    ];

    await execFileAsync('ffmpeg', ffmpegArgs, { maxBuffer: 10 * 1024 * 1024 });

    const stat = await fs.stat(outputAbsPath);
    const outProbe = await probeVideo(outputAbsPath);

    return {
      id: renderId,
      url: `/api/renders/${outputFilename}`,
      downloadUrl: `/api/renders/${outputFilename}?download=1`,
      filename: outputFilename,
      sizeBytes: stat.size,
      width: outProbe.width,
      height: outProbe.height,
      fps: Math.round(outProbe.fps),
      duration: Number(outProbe.duration.toFixed(2)),
      createdAt: new Date().toISOString(),
    };
  } finally {
    // Clean up temporary working files (keep final MP4)
    await fs.rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
}
