import type { CtaSettings, SubtitleSettings } from '../src/types/editor';

function formatAssTime(seconds: number): string {
  const safe = Math.max(0, seconds);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = Math.floor(safe % 60);
  const cs = Math.floor((safe - Math.floor(safe)) * 100);
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

/**
 * Converts #RRGGBB hex into ASS BGR color format (&H00BBGGRR&).
 */
function hexToAssColor(hex: string): string {
  const cleaned = hex.replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return '&H0015CCFA&'; // Default #FACC15 golden yellow
  }
  const r = cleaned.slice(0, 2);
  const g = cleaned.slice(2, 4);
  const b = cleaned.slice(4, 6);
  return `&H00${b}${g}${r}&`.toUpperCase();
}

function escapeAssText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\{/g, '\\{')
    .replace(/\}/g, '\\}')
    .replace(/\r?\n/g, '\\N');
}

function normalizeWord(word: string): string {
  return word.toLowerCase().replace(/^[^a-z0-9\u00c0-\u024f]+|[^a-z0-9\u00c0-\u024f]+$/gi, '');
}

/**
 * Formats a subtitle line with crisp white text and yellow highlight on emotional keywords,
 * plus automatic clean 2-line wrapping for 1080x1920 vertical readability.
 */
function formatStyledLine(
  text: string,
  highlightWords: string[],
  accentAssColor: string
): string {
  const highlightSet = new Set(highlightWords.map((w) => normalizeWord(w)).filter(Boolean));
  const rawHighlightSet = new Set(highlightWords.map((w) => w.toLowerCase().trim()));
  const words = text.trim().split(/\s+/).filter(Boolean);

  // Wrap cleanly into max ~24 characters per line so text never touches screen edges
  const lines: string[][] = [];
  let currentLine: string[] = [];
  let currentLen = 0;

  for (const w of words) {
    if (currentLine.length > 0 && currentLen + 1 + w.length > 24) {
      lines.push(currentLine);
      currentLine = [w];
      currentLen = w.length;
    } else {
      currentLine.push(w);
      currentLen += (currentLen > 0 ? 1 : 0) + w.length;
    }
  }
  if (currentLine.length > 0) lines.push(currentLine);

  return lines
    .map((lineWords) =>
      lineWords
        .map((w) => {
          const escaped = escapeAssText(w);
          const isHighlight =
            highlightSet.has(normalizeWord(w)) ||
            rawHighlightSet.has(w.toLowerCase());
          if (isHighlight) {
            return `{\\c${accentAssColor}\\b1}${escaped}{\\c&H00FFFFFF&\\b1}`;
          }
          return escaped;
        })
        .join(' ')
    )
    .join('\\N');
}

/**
 * Generates an Advanced SubStation Alpha (.ass) subtitle file rendered by FFmpeg libass
 * at full 1080x1920 resolution with crisp Noto Sans Bold typography, white + yellow keywords,
 * smooth entrance animation, and subtle closing CTA.
 */
export function buildAssSubtitles(
  subtitles: SubtitleSettings,
  cta: CtaSettings,
  trimStart: number,
  effectiveDuration: number
): string {
  const accentAss = hexToAssColor(subtitles.accentColor || '#FACC15');
  const shadowVal = subtitles.showShadow ? 3 : 0;
  const outlineVal = subtitles.showShadow ? 4.5 : 3.0;
  const fontSize = Math.max(40, Math.min(76, Math.round(subtitles.fontSize)));

  // Convert verticalPosition % (0..100 from top) to exact Y coordinate on 1920px canvas
  const subY = Math.round((Math.max(20, Math.min(84, subtitles.verticalPosition)) / 100) * 1920);
  const subX = 540; // centered horizontally on 1080px width

  const lines: string[] = [
    '[Script Info]',
    'Title: KarsaCut Studio Export',
    'ScriptType: v4.00+',
    'PlayResX: 1080',
    'PlayResY: 1920',
    'WrapStyle: 2',
    'ScaledBorderAndShadow: yes',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    `Style: MainSub,Noto Sans,${fontSize},&H00FFFFFF,&H00FFFFFF,&H00121418,&H900B0D10,-1,0,0,0,100,100,0.4,0,1,${outlineVal},${shadowVal},5,96,96,120,1`,
    `Style: CtaTitle,Noto Sans,40,${accentAss},${accentAss},&H00101216,&HB00B0D10,-1,0,0,0,100,100,0.6,0,1,3.5,2,5,90,90,120,1`,
    'Style: CtaSub,Noto Sans,30,&H00F4F6FA,&H00F4F6FA,&H00101216,&HA00B0D10,0,0,0,0,100,100,0.3,0,1,2.5,2,5,90,90,120,1',
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ];

  if (subtitles.enabled) {
    for (const cue of subtitles.cues) {
      const s = Math.max(0, cue.startTime - trimStart);
      const e = Math.min(effectiveDuration, cue.endTime - trimStart);
      if (e <= s + 0.05 || !cue.text.trim()) continue;

      const styled = formatStyledLine(cue.text, cue.highlightWords, accentAss);

      let animTag = `{\\an5\\pos(${subX},${subY})\\fad(130,110)}`;
      if (subtitles.animation === 'fade_up') {
        animTag = `{\\an5\\move(${subX},${subY + 26},${subX},${subY},0,190)\\fad(150,110)}`;
      } else if (subtitles.animation === 'soft_pop') {
        animTag = `{\\an5\\pos(${subX},${subY})\\fscx90\\fscy90\\t(0,160,\\fscx103\\fscy103)\\t(160,260,\\fscx100\\fscy100)\\fad(100,100)}`;
      }

      lines.push(
        `Dialogue: 2,${formatAssTime(s)},${formatAssTime(e)},MainSub,,0,0,0,,${animTag}${styled}`
      );
    }
  }

  if (cta.enabled && cta.text.trim()) {
    const s = Math.max(0, cta.startTime - trimStart);
    const e = Math.min(effectiveDuration, cta.endTime - trimStart);
    if (e > s + 0.1) {
      // Positioned cleanly in lower safe zone (above TikTok bottom bar, below character)
      const ctaY = 1565;
      lines.push(
        `Dialogue: 3,${formatAssTime(s)},${formatAssTime(e)},CtaTitle,,0,0,0,,{\\an5\\move(540,${ctaY + 24},540,${ctaY},0,240)\\fad(220,180)}${escapeAssText(cta.text.trim())}`
      );
      if (cta.subtext.trim()) {
        lines.push(
          `Dialogue: 3,${formatAssTime(s)},${formatAssTime(e)},CtaSub,,0,0,0,,{\\an5\\move(540,${ctaY + 76},540,${ctaY + 52},0,260)\\fad(260,180)}${escapeAssText(cta.subtext.trim())}`
        );
      }
    }
  }

  return lines.join('\n') + '\n';
}
