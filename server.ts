import 'dotenv/config';
import express from 'express';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import { DEFAULT_VIDEO_URL, type EditProject, type MusicStyleId } from './src/types/editor';
import { generateBgmWav, generateSfxWav } from './server/audioSynth';
import { probeVideo, renderProjectToMp4 } from './server/ffmpegRenderer';
import { analyzeVideoWithGemini } from './server/geminiDirector';

const PORT = 3000;
const ROOT_DIR = process.cwd();
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const DATA_DIR = path.join(ROOT_DIR, '.karsacut_data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const RENDERS_DIR = path.join(DATA_DIR, 'renders');

const ALLOWED_VIDEO_MIMES = new Set([
  'video/mp4',
  'video/quicktime',
  'video/webm',
  'application/octet-stream',
]);

async function ensureDirs() {
  await fs.mkdir(UPLOADS_DIR, { recursive: true });
  await fs.mkdir(RENDERS_DIR, { recursive: true });
}

function resolveSourceVideoPath(sourceVideoUrl: string): string {
  if (sourceVideoUrl === DEFAULT_VIDEO_URL) {
    return path.join(PUBLIC_DIR, 'assets/aistudio/gemini_generated_video_5d2c6aae_9647d315.mp4');
  }
  if (sourceVideoUrl.startsWith('/api/uploads/')) {
    const filename = path.basename(sourceVideoUrl);
    if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
      throw new Error('Nama berkas video tidak valid.');
    }
    const candidate = path.resolve(UPLOADS_DIR, filename);
    if (!candidate.startsWith(path.resolve(UPLOADS_DIR))) {
      throw new Error('Akses berkas tidak diizinkan.');
    }
    return candidate;
  }
  throw new Error('Sumber video tidak dikenali.');
}

async function startServer() {
  await ensureDirs();

  const app = express();
  app.use(express.json({ limit: '4mb' }));

  const uploadStorage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
    filename: (_req, file, cb) => {
      const rawExt = path.extname(file.originalname).toLowerCase();
      const safeExt = ['.mp4', '.mov', '.webm'].includes(rawExt) ? rawExt : '.mp4';
      cb(null, `upload_${Date.now()}_${Math.random().toString(36).slice(2, 7)}${safeExt}`);
    },
  });

  const upload = multer({
    storage: uploadStorage,
    limits: { fileSize: 80 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      if (ALLOWED_VIDEO_MIMES.has(file.mimetype) || ['.mp4', '.mov', '.webm'].includes(ext)) {
        cb(null, true);
      } else {
        cb(new Error('Format video harus MP4, MOV, atau WebM.'));
      }
    },
  });

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Synthesized studio BGM WAV endpoint (used by real-time browser preview)
  app.get('/api/audio/bgm/:style', (req, res) => {
    const style = req.params.style as MusicStyleId;
    const allowed: MusicStyleId[] = [
      'acoustic_reflective',
      'cinematic_ambient',
      'lofi_calm',
      'none',
    ];
    if (!allowed.includes(style)) {
      res.status(400).json({ error: 'Gaya musik tidak dikenal.' });
      return;
    }
    const duration = Math.max(3, Math.min(180, Number(req.query.duration) || 12));
    const wav = generateBgmWav(style, duration);
    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('Content-Length', String(wav.length));
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(wav);
  });

  // Synthesized studio SFX WAV endpoint (used by real-time browser preview)
  app.get('/api/audio/sfx', (req, res) => {
    const duration = Math.max(3, Math.min(180, Number(req.query.duration) || 12));
    const transition = req.query.transition ? Number(req.query.transition) : undefined;
    const climax = req.query.climax ? Number(req.query.climax) : undefined;
    const cta = req.query.cta ? Number(req.query.cta) : undefined;
    const wav = generateSfxWav(duration, { transition, climax, cta });
    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('Content-Length', String(wav.length));
    res.setHeader('Cache-Control', 'no-cache');
    res.send(wav);
  });

  // Serve user uploaded videos cleanly with byte-range streaming
  app.get('/api/uploads/:filename', async (req, res) => {
    const filename = path.basename(req.params.filename);
    if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
      res.status(400).json({ error: 'Nama berkas tidak valid.' });
      return;
    }
    const absPath = path.resolve(UPLOADS_DIR, filename);
    if (!absPath.startsWith(path.resolve(UPLOADS_DIR))) {
      res.status(403).json({ error: 'Akses ditolak.' });
      return;
    }
    try {
      await fs.access(absPath);
      res.sendFile(absPath);
    } catch {
      res.status(404).json({ error: 'Berkas video tidak ditemukan.' });
    }
  });

  // List already rendered MP4 files (newest first)
  app.get('/api/renders', async (_req, res) => {
    try {
      const files = await fs.readdir(RENDERS_DIR);
      const mp4s = files.filter((f) => f.endsWith('.mp4'));
      const items = await Promise.all(
        mp4s.map(async (filename) => {
          const abs = path.join(RENDERS_DIR, filename);
          const stat = await fs.stat(abs);
          const probe = await probeVideo(abs).catch(() => ({
            width: 1080,
            height: 1920,
            fps: 30,
            duration: 10,
          }));
          return {
            id: filename.replace(/_1080x1920_30fps\.mp4$/, ''),
            url: `/api/renders/${filename}`,
            downloadUrl: `/api/renders/${filename}?download=1`,
            filename,
            sizeBytes: stat.size,
            width: probe.width,
            height: probe.height,
            fps: Math.round(probe.fps),
            duration: Number(probe.duration.toFixed(2)),
            createdAt: stat.mtime.toISOString(),
          };
        })
      );
      items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      res.json({ renders: items.slice(0, 10) });
    } catch {
      res.json({ renders: [] });
    }
  });

  // Serve rendered MP4 files (preview or direct attachment download)
  app.get('/api/renders/:filename', async (req, res) => {
    const filename = path.basename(req.params.filename);
    if (!/^[a-zA-Z0-9._-]+\.mp4$/.test(filename)) {
      res.status(400).json({ error: 'Nama berkas ekspor tidak valid.' });
      return;
    }
    const absPath = path.resolve(RENDERS_DIR, filename);
    if (!absPath.startsWith(path.resolve(RENDERS_DIR))) {
      res.status(403).json({ error: 'Akses ditolak.' });
      return;
    }
    try {
      await fs.access(absPath);
      if (req.query.download === '1') {
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      }
      res.setHeader('Content-Type', 'video/mp4');
      res.sendFile(absPath);
    } catch {
      res.status(404).json({ error: 'Berkas hasil render tidak ditemukan.' });
    }
  });

  // Upload a new custom video
  app.post('/api/upload', upload.single('video'), async (req, res) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: 'Tidak ada berkas video yang diunggah.' });
        return;
      }
      const probe = await probeVideo(req.file.path);
      res.json({
        sourceVideoUrl: `/api/uploads/${req.file.filename}`,
        sourceVideoName: req.file.originalname,
        duration: Number(probe.duration.toFixed(2)),
        width: probe.width,
        height: probe.height,
        fps: Math.round(probe.fps),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memproses video yang diunggah.';
      res.status(500).json({ error: msg });
    }
  });

  // AI Director multimodal analysis via Gemini 4 Hydrogen
  app.post('/api/analyze-video', async (req, res) => {
    try {
      const sourceVideoUrl = String(req.body?.sourceVideoUrl || DEFAULT_VIDEO_URL);
      const videoAbsPath = resolveSourceVideoPath(sourceVideoUrl);
      await fs.access(videoAbsPath);
      const probe = await probeVideo(videoAbsPath);
      const analysis = await analyzeVideoWithGemini(videoAbsPath, probe.duration);
      res.json({ analysis, probe });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menganalisis video dengan AI.';
      const status = msg.includes('403') || msg.includes('API_KEY') ? 403 : 500;
      res.status(status).json({ error: msg });
    }
  });

  // Render full 1080x1920 9:16 30 FPS MP4 via FFmpeg
  app.post('/api/render', async (req, res) => {
    try {
      const project = req.body?.project as EditProject | undefined;
      if (!project || !project.sourceVideoUrl) {
        res.status(400).json({ error: 'Data proyek tidak lengkap untuk proses render.' });
        return;
      }
      const sourceAbsPath = resolveSourceVideoPath(project.sourceVideoUrl);
      await fs.access(sourceAbsPath);
      const result = await renderProjectToMp4(project, sourceAbsPath, RENDERS_DIR);
      res.json({ render: result });
    } catch (err) {
      console.error('[Render Error]', err);
      const msg = err instanceof Error ? err.message : 'Terjadi kesalahan saat merender video MP4.';
      res.status(500).json({ error: msg });
    }
  });

  // Mount Vite middleware in development or static dist in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.use('/assets', express.static(path.join(PUBLIC_DIR, 'assets')));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`KarsaCut Studio berjalan pada http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Gagal memulai server KarsaCut Studio:', err);
  process.exit(1);
});
