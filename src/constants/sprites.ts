import { FIXED_PALETTE } from './palette';

// 大型中央タイマー用 16x26 カスタム・ピクセルディスプレイ書体
export const HERO_DIGIT_W = 16;
export const HERO_DIGIT_H = 26;
export const HERO_COLON_W = 6;
export const HERO_CHAR_GAP = 5;

export interface TimerTypographyPalette {
  rimColor: string;
  mainColor: string;
  midColor: string;
  shadowColor: string;
}

type SegmentKey = 'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g';

// 7セグメント的な構造をベースに各数字の特徴を持たせた定義
const DIGIT_SEGMENTS: Record<string, SegmentKey[]> = {
  '0': ['a', 'b', 'c', 'd', 'e', 'f'],
  '2': ['a', 'b', 'g', 'e', 'd'],
  '3': ['a', 'b', 'g', 'c', 'd'],
  '5': ['a', 'f', 'g', 'c', 'd'],
  '6': ['a', 'f', 'g', 'e', 'c', 'd'],
  '8': ['a', 'b', 'c', 'd', 'e', 'f', 'g'],
  '9': ['a', 'b', 'f', 'g', 'c', 'd'],
};

function fillMaskRect(mask: Uint8Array, w: number, h: number, x: number, y: number, rw: number, rh: number): void {
  for (let dy = 0; dy < rh; dy++) {
    const py = y + dy;
    if (py < 0 || py >= h) continue;
    for (let dx = 0; dx < rw; dx++) {
      const px = x + dx;
      if (px < 0 || px >= w) continue;
      mask[py * w + px] = 1;
    }
  }
}

function clearMaskPixel(mask: Uint8Array, w: number, h: number, x: number, y: number): void {
  if (x >= 0 && x < w && y >= 0 && y < h) {
    mask[y * w + x] = 0;
  }
}

/**
 * 16x26 の大型数字ピクセルマスクを生成（ストローク幅3px、45度1px面取り付き）
 */
function buildHeroDigitMask(ch: string): Uint8Array {
  const w = HERO_DIGIT_W;
  const h = HERO_DIGIT_H;
  const mask = new Uint8Array(w * h);

  if (ch === '1') {
    fillMaskRect(mask, w, h, 9, 0, 3, 26);
    fillMaskRect(mask, w, h, 6, 2, 3, 3);
    fillMaskRect(mask, w, h, 5, 23, 9, 3);
    clearMaskPixel(mask, w, h, 6, 2);
    clearMaskPixel(mask, w, h, 11, 0);
    clearMaskPixel(mask, w, h, 5, 23);
    clearMaskPixel(mask, w, h, 5, 25);
    clearMaskPixel(mask, w, h, 13, 23);
    clearMaskPixel(mask, w, h, 13, 25);
    return mask;
  }

  if (ch === '4') {
    fillMaskRect(mask, w, h, 0, 0, 3, 15);
    fillMaskRect(mask, w, h, 0, 12, 16, 3);
    fillMaskRect(mask, w, h, 13, 0, 3, 26);
    clearMaskPixel(mask, w, h, 0, 0);
    clearMaskPixel(mask, w, h, 2, 0);
    clearMaskPixel(mask, w, h, 0, 14);
    clearMaskPixel(mask, w, h, 13, 0);
    clearMaskPixel(mask, w, h, 15, 0);
    clearMaskPixel(mask, w, h, 13, 25);
    clearMaskPixel(mask, w, h, 15, 25);
    return mask;
  }

  if (ch === '7') {
    fillMaskRect(mask, w, h, 0, 0, 16, 3);
    fillMaskRect(mask, w, h, 0, 0, 3, 6);
    fillMaskRect(mask, w, h, 13, 0, 3, 26);
    clearMaskPixel(mask, w, h, 0, 0);
    clearMaskPixel(mask, w, h, 15, 0);
    clearMaskPixel(mask, w, h, 0, 5);
    clearMaskPixel(mask, w, h, 13, 25);
    clearMaskPixel(mask, w, h, 15, 25);
    return mask;
  }

  const segs = DIGIT_SEGMENTS[ch];
  if (!segs) return mask;

  const has = (s: SegmentKey) => segs.includes(s);
  if (has('a')) fillMaskRect(mask, w, h, 0, 0, 16, 3);
  if (has('g')) fillMaskRect(mask, w, h, 0, 12, 16, 3);
  if (has('d')) fillMaskRect(mask, w, h, 0, 23, 16, 3);
  if (has('f')) fillMaskRect(mask, w, h, 0, 0, 3, 15);
  if (has('b')) fillMaskRect(mask, w, h, 13, 0, 3, 15);
  if (has('e')) fillMaskRect(mask, w, h, 0, 12, 3, 14);
  if (has('c')) fillMaskRect(mask, w, h, 13, 12, 3, 14);

  clearMaskPixel(mask, w, h, 0, 0);
  clearMaskPixel(mask, w, h, 15, 0);
  clearMaskPixel(mask, w, h, 0, 25);
  clearMaskPixel(mask, w, h, 15, 25);

  if (!has('f') && has('a')) clearMaskPixel(mask, w, h, 0, 2);
  if (!has('b') && has('a')) clearMaskPixel(mask, w, h, 15, 2);
  if (!has('e') && has('d')) clearMaskPixel(mask, w, h, 0, 23);
  if (!has('c') && has('d')) clearMaskPixel(mask, w, h, 15, 23);
  if (has('g')) {
    if (!has('f')) clearMaskPixel(mask, w, h, 0, 12);
    if (!has('e')) clearMaskPixel(mask, w, h, 0, 14);
    if (!has('b')) clearMaskPixel(mask, w, h, 15, 12);
    if (!has('c')) clearMaskPixel(mask, w, h, 15, 14);
  }

  return mask;
}

function buildHeroColonMask(): Uint8Array {
  const w = HERO_COLON_W;
  const h = HERO_DIGIT_H;
  const mask = new Uint8Array(w * h);

  fillMaskRect(mask, w, h, 1, 7, 4, 4);
  fillMaskRect(mask, w, h, 1, 16, 4, 4);
  const corners = [
    [1, 7],
    [4, 7],
    [1, 10],
    [4, 10],
    [1, 16],
    [4, 16],
    [1, 19],
    [4, 19],
  ];
  for (const [cx, cy] of corners) {
    clearMaskPixel(mask, w, h, cx, cy);
  }
  return mask;
}

const HERO_GLYPH_MASKS: Record<string, { w: number; h: number; mask: Uint8Array }> = {};
for (const d of ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']) {
  HERO_GLYPH_MASKS[d] = { w: HERO_DIGIT_W, h: HERO_DIGIT_H, mask: buildHeroDigitMask(d) };
}
HERO_GLYPH_MASKS[':'] = { w: HERO_COLON_W, h: HERO_DIGIT_H, mask: buildHeroColonMask() };

/**
 * 16x26 カスタム・ピクセルディスプレイ書体を中央揃えで描画する
 * （アウトラインレス + 上端1pxリムライト + 3階調フラットシェーディング）
 */
export function drawHeroTimerDigits(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  centerY: number,
  palette: TimerTypographyPalette
): void {
  let totalWidth = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    totalWidth += ch === ':' || ch === ' ' ? HERO_COLON_W : HERO_DIGIT_W;
    if (i < text.length - 1) totalWidth += HERO_CHAR_GAP;
  }

  let cursorX = Math.round(centerX - totalWidth / 2);
  const startY = Math.round(centerY - HERO_DIGIT_H / 2);

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === ' ') {
      cursorX += HERO_COLON_W + HERO_CHAR_GAP;
      continue;
    }
    const glyph = HERO_GLYPH_MASKS[ch];
    if (glyph) {
      const { w, h, mask } = glyph;
      for (let py = 0; py < h; py++) {
        for (let px = 0; px < w; px++) {
          if (mask[py * w + px] === 0) continue;
          const upOff = py === 0 || mask[(py - 1) * w + px] === 0;
          const downOff = py === h - 1 || mask[(py + 1) * w + px] === 0;

          if (upOff) {
            ctx.fillStyle = palette.rimColor;
          } else if (downOff) {
            ctx.fillStyle = palette.shadowColor;
          } else if (py >= 17) {
            ctx.fillStyle = palette.midColor;
          } else {
            ctx.fillStyle = palette.mainColor;
          }
          ctx.fillRect(cursorX + px, startY + py, 1, 1);
        }
      }
      cursorX += w + HERO_CHAR_GAP;
    }
  }
}

// 3x5 コンパクト・角張ったピクセルフォント（ホログラム % & 左側 .E カウンタ用）
const FONT_3X5: Record<string, string[]> = {
  '0': ['111', '101', '101', '101', '111'],
  '1': ['010', '110', '010', '010', '111'],
  '2': ['111', '001', '111', '100', '111'],
  '3': ['111', '001', '111', '001', '111'],
  '4': ['101', '101', '111', '001', '001'],
  '5': ['111', '100', '111', '001', '111'],
  '6': ['111', '100', '111', '101', '111'],
  '7': ['111', '001', '001', '010', '010'],
  '8': ['111', '101', '111', '101', '111'],
  '9': ['111', '101', '111', '001', '111'],
  '%': ['101', '001', '010', '100', '101'],
  ',': ['00', '00', '00', '01', '10'],
  '.': ['0', '0', '0', '0', '1'],
  E: ['111', '100', '110', '100', '111'],
};

function measureText3x5(text: string): number {
  let width = 0;
  for (let i = 0; i < text.length; i++) {
    const glyph = FONT_3X5[text[i]];
    width += glyph ? glyph[0].length : 2;
    if (i < text.length - 1) width += 1;
  }
  return width;
}

/**
 * 3x5 ピクセル文字を左揃えで整数座標描画する（左側 .E エネルギーカウンタ用）
 */
export function drawPixelText3x5Left(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string
): void {
  let cursorX = Math.round(x);
  const startY = Math.round(y);
  ctx.fillStyle = color;

  for (let i = 0; i < text.length; i++) {
    const glyph = FONT_3X5[text[i]];
    if (glyph) {
      for (let row = 0; row < glyph.length; row++) {
        const line = glyph[row];
        for (let col = 0; col < line.length; col++) {
          if (line[col] === '1') {
            ctx.fillRect(cursorX + col, startY + row, 1, 1);
          }
        }
      }
      cursorX += glyph[0].length + 1;
    } else {
      cursorX += 3;
    }
  }
}

/**
 * 3x5 ピクセル文字を中央揃えで整数座標描画する（ホログラム円盤用）
 */
export function drawPixelText3x5Centered(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  centerY: number,
  color: string
): void {
  const totalWidth = measureText3x5(text);
  const startX = Math.round(centerX - totalWidth / 2);
  const startY = Math.round(centerY - 2);
  drawPixelText3x5Left(ctx, text, startX, startY, color);
}

/**
 * アウトラインレスの双葉スプライト（SKILL.md §4.1: 根元ダークグリーン -> #31A672 -> #92F260 双葉）
 */
export function drawSproutSprite(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  frame: number
): void {
  const px = Math.round(x);
  const py = Math.round(y);
  const sway = frame % 2 === 1 ? 1 : 0;

  // 根元の濃い緑 -> 中間緑の縦ステップグラデーション
  ctx.fillStyle = FIXED_PALETTE.tankLiquidDark;
  ctx.fillRect(px, py - 1, 1, 1);
  ctx.fillStyle = FIXED_PALETTE.tankLiquidLight;
  ctx.fillRect(px, py - 2, 1, 1);

  // 左右に開く双葉（#92F260）
  ctx.fillStyle = FIXED_PALETTE.sprout;
  ctx.fillRect(px - 2 + sway, py - 4, 2, 1);
  ctx.fillRect(px - 1 + sway, py - 3, 1, 1);
  ctx.fillRect(px + 1 + sway, py - 4, 2, 1);
  ctx.fillRect(px + 1 + sway, py - 3, 1, 1);
}

/**
 * アウトラインレスの樹木スプライト（3階調＋右縁1pxリムライト）
 */
export function drawTreeSprite(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  variant: number,
  frame: number
): void {
  const px = Math.round(x);
  const py = Math.round(y);
  const sway = frame % 2 === 1 ? 1 : 0;

  // 幹（アウトラインなし、§4.2 砂漠影色 #725D3C を使用）
  ctx.fillStyle = '#725D3C';
  ctx.fillRect(px, py - 3, 1, 3);

  if (variant % 3 === 0) {
    // 丸型樹冠（3階調 + 右縁1pxリムライト）
    ctx.fillStyle = FIXED_PALETTE.greenShadow;
    ctx.fillRect(px - 2 + sway, py - 6, 5, 3);
    ctx.fillStyle = FIXED_PALETTE.greenMid;
    ctx.fillRect(px - 2 + sway, py - 7, 4, 2);
    ctx.fillStyle = FIXED_PALETTE.greenBright;
    ctx.fillRect(px - 1 + sway, py - 8, 3, 2);
    ctx.fillStyle = FIXED_PALETTE.sprout;
    ctx.fillRect(px + 2 + sway, py - 7, 1, 2);
  } else if (variant % 3 === 1) {
    // 細長コニファー型（3階調 + 右縁1pxリムライト）
    ctx.fillStyle = FIXED_PALETTE.greenShadow;
    ctx.fillRect(px - 2 + sway, py - 5, 5, 2);
    ctx.fillStyle = FIXED_PALETTE.greenMid;
    ctx.fillRect(px - 1 + sway, py - 7, 3, 2);
    ctx.fillStyle = FIXED_PALETTE.greenBright;
    ctx.fillRect(px + sway, py - 9, 2, 2);
    ctx.fillStyle = FIXED_PALETTE.sprout;
    ctx.fillRect(px + 2 + sway, py - 7, 1, 2);
  } else {
    // 低木こんもり型（3階調 + 右縁1pxリムライト）
    ctx.fillStyle = FIXED_PALETTE.greenShadow;
    ctx.fillRect(px - 3 + sway, py - 4, 6, 2);
    ctx.fillStyle = FIXED_PALETTE.greenMid;
    ctx.fillRect(px - 2 + sway, py - 5, 4, 2);
    ctx.fillStyle = FIXED_PALETTE.greenBright;
    ctx.fillRect(px - 1 + sway, py - 6, 3, 1);
    ctx.fillStyle = FIXED_PALETTE.sprout;
    ctx.fillRect(px + 2 + sway, py - 5, 1, 2);
  }
}

/**
 * 2頭身以下の小型生命体（アウトラインレス＋右縁1pxリムライト、低FPSアニメ、実測トークンのみ使用）
 */
export function drawAlienSprite(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  variant: number,
  frame: number
): void {
  const px = Math.round(x);
  const hop = frame % 2 === 1 ? -1 : 0;
  const py = Math.round(y) + hop;

  const bodyColors = [FIXED_PALETTE.laserCore, FIXED_PALETTE.windowLight, '#F5A8CC'];
  const shadeColors = [FIXED_PALETTE.greenMid, '#725D3C', '#E08AAA'];
  const body = bodyColors[variant % bodyColors.length];
  const shade = shadeColors[variant % shadeColors.length];

  // 体（4x4〜4x5px 2頭身シルエット、黒輪郭なし）
  ctx.fillStyle = shade;
  ctx.fillRect(px - 1, py - 4, 4, 3);
  ctx.fillStyle = body;
  ctx.fillRect(px - 1, py - 5, 3, 3);
  // 1px リムライト（光源と反対側の右縁）
  ctx.fillStyle = FIXED_PALETTE.starCrossCore;
  ctx.fillRect(px + 2, py - 4, 1, 2);

  // 小さな目（1px、ダークティール #19383C）
  ctx.fillStyle = FIXED_PALETTE.greenShadow;
  ctx.fillRect(px, py - 3, 1, 1);
  ctx.fillRect(px + 2, py - 3, 1, 1);

  // 足（交互に1px動く）
  ctx.fillStyle = shade;
  if (frame % 2 === 0) {
    ctx.fillRect(px - 1, py - 1, 1, 1);
    ctx.fillRect(px + 2, py - 1, 1, 1);
  } else {
    ctx.fillRect(px, py - 1, 1, 1);
    ctx.fillRect(px + 1, py - 1, 1, 1);
  }
}
