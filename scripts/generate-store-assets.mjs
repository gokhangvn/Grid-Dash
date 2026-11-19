import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT_DIR, 'mobile', 'assets', 'store-listing');

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodeRgbaPng(width, height, rgba) {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0;
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }

  const compressed = zlib.deflateSync(raw, { level: 6 });
  return Buffer.concat([
    signature,
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', compressed),
    makePngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

class Canvas {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.buf = Buffer.alloc(width * height * 4);
  }

  blendPixel(x, y, r, g, b, alpha) {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height || alpha <= 0) return;
    const a = alpha > 1 ? 1 : alpha;
    const idx = (y * this.width + x) * 4;
    if (a >= 0.999) {
      this.buf[idx] = r;
      this.buf[idx + 1] = g;
      this.buf[idx + 2] = b;
      this.buf[idx + 3] = 255;
      return;
    }
    const inv = 1 - a;
    this.buf[idx] = Math.round(r * a + this.buf[idx] * inv);
    this.buf[idx + 1] = Math.round(g * a + this.buf[idx + 1] * inv);
    this.buf[idx + 2] = Math.round(b * a + this.buf[idx + 2] * inv);
    this.buf[idx + 3] = 255;
  }

  fillBackgroundGradient(topCol, botCol, glowCenter1, glowCol1, glowCenter2, glowCol2) {
    const w = this.width;
    const h = this.height;
    for (let y = 0; y < h; y++) {
      const ty = y / Math.max(1, h - 1);
      const baseR = topCol[0] + (botCol[0] - topCol[0]) * ty;
      const baseG = topCol[1] + (botCol[1] - topCol[1]) * ty;
      const baseB = topCol[2] + (botCol[2] - topCol[2]) * ty;
      for (let x = 0; x < w; x++) {
        let r = baseR;
        let g = baseG;
        let b = baseB;

        if (glowCenter1) {
          const dx = (x - glowCenter1[0]) / glowCenter1[2];
          const dy = (y - glowCenter1[1]) / glowCenter1[2];
          const d2 = dx * dx + dy * dy;
          if (d2 < 1) {
            const w1 = (1 - d2) * (1 - d2) * glowCol1[3];
            r = r * (1 - w1) + glowCol1[0] * w1;
            g = g * (1 - w1) + glowCol1[1] * w1;
            b = b * (1 - w1) + glowCol1[2] * w1;
          }
        }
        if (glowCenter2) {
          const dx = (x - glowCenter2[0]) / glowCenter2[2];
          const dy = (y - glowCenter2[1]) / glowCenter2[2];
          const d2 = dx * dx + dy * dy;
          if (d2 < 1) {
            const w2 = (1 - d2) * (1 - d2) * glowCol2[3];
            r = r * (1 - w2) + glowCol2[0] * w2;
            g = g * (1 - w2) + glowCol2[1] * w2;
            b = b * (1 - w2) + glowCol2[2] * w2;
          }
        }
        const idx = (y * w + x) * 4;
        this.buf[idx] = Math.round(r);
        this.buf[idx + 1] = Math.round(g);
        this.buf[idx + 2] = Math.round(b);
        this.buf[idx + 3] = 255;
      }
    }
  }

  fillRoundedRect(x, y, w, h, r, color, alpha = 1) {
    const minX = Math.max(0, Math.floor(x - 1));
    const maxX = Math.min(this.width - 1, Math.ceil(x + w + 1));
    const minY = Math.max(0, Math.floor(y - 1));
    const maxY = Math.min(this.height - 1, Math.ceil(y + h + 1));
    const cx = x + w * 0.5;
    const cy = y + h * 0.5;
    const hw = w * 0.5 - r;
    const hh = h * 0.5 - r;

    for (let py = minY; py <= maxY; py++) {
      const dy = Math.abs(py + 0.5 - cy) - hh;
      for (let px = minX; px <= maxX; px++) {
        const dx = Math.abs(px + 0.5 - cx) - hw;
        const dist = Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r;
        const cov = clamp01(0.5 - dist);
        if (cov > 0) {
          this.blendPixel(px, py, color[0], color[1], color[2], cov * alpha);
        }
      }
    }
  }

  strokeRoundedRect(x, y, w, h, r, thickness, color, alpha = 1) {
    const minX = Math.max(0, Math.floor(x - thickness - 1));
    const maxX = Math.min(this.width - 1, Math.ceil(x + w + thickness + 1));
    const minY = Math.max(0, Math.floor(y - thickness - 1));
    const maxY = Math.min(this.height - 1, Math.ceil(y + h + thickness + 1));
    const cx = x + w * 0.5;
    const cy = y + h * 0.5;
    const hw = w * 0.5 - r;
    const hh = h * 0.5 - r;
    const halfT = thickness * 0.5;

    for (let py = minY; py <= maxY; py++) {
      const dy = Math.abs(py + 0.5 - cy) - hh;
      for (let px = minX; px <= maxX; px++) {
        const dx = Math.abs(px + 0.5 - cx) - hw;
        const dist = Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r;
        const band = Math.abs(dist) - halfT;
        const cov = clamp01(0.5 - band);
        if (cov > 0) {
          this.blendPixel(px, py, color[0], color[1], color[2], cov * alpha);
        }
      }
    }
  }

  fillPolygon(pts, color, alpha = 1) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [px, py] of pts) {
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }
    const x0 = Math.max(0, Math.floor(minX - 1));
    const x1 = Math.min(this.width - 1, Math.ceil(maxX + 1));
    const y0 = Math.max(0, Math.floor(minY - 1));
    const y1 = Math.min(this.height - 1, Math.ceil(maxY + 1));
    const n = pts.length;

    for (let py = y0; py <= y1; py++) {
      const sy = py + 0.5;
      for (let px = x0; px <= x1; px++) {
        const sx = px + 0.5;
        let d = Infinity;
        let s = 1;
        for (let i = 0, j = n - 1; i < n; j = i++) {
          const ax = pts[j][0];
          const ay = pts[j][1];
          const bx = pts[i][0];
          const by = pts[i][1];
          const ex = bx - ax;
          const ey = by - ay;
          const wx = sx - ax;
          const wy = sy - ay;
          const lenSq = ex * ex + ey * ey || 1;
          const t = clamp01((wx * ex + wy * ey) / lenSq);
          const cx = wx - ex * t;
          const cy = wy - ey * t;
          const sq = cx * cx + cy * cy;
          if (sq < d) d = sq;
          const c1 = sy >= ay;
          const c2 = sy < by;
          const c3 = ex * wy > ey * wx;
          if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
        }
        const dist = s * Math.sqrt(d);
        const cov = clamp01(0.5 - dist);
        if (cov > 0) {
          this.blendPixel(px, py, color[0], color[1], color[2], cov * alpha);
        }
      }
    }
  }
}

const BLOCK_THEMES = {
  E: { face: [16, 185, 129], top: [110, 231, 183], bot: [4, 120, 87], rim: [209, 250, 229] },
  C: { face: [6, 182, 212], top: [165, 243, 252], bot: [14, 116, 144], rim: [236, 254, 255] },
  A: { face: [245, 158, 11], top: [254, 240, 138], bot: [180, 83, 9], rim: [254, 252, 232] },
  R: { face: [244, 63, 94], top: [254, 205, 211], bot: [190, 18, 60], rim: [255, 241, 242] },
  V: { face: [139, 92, 246], top: [221, 214, 254], bot: [91, 33, 182], rim: [245, 243, 255] },
  O: { face: [249, 115, 22], top: [254, 215, 170], bot: [194, 65, 12], rim: [255, 247, 237] },
  B: { face: [59, 130, 246], top: [191, 219, 254], bot: [29, 78, 216], rim: [239, 246, 255] },
};

function drawJewelBlock(canvas, x, y, size, themeKey, highlightClear = false) {
  const th = BLOCK_THEMES[themeKey];
  const r = Math.max(4, Math.round(size * 0.16));
  const bev = Math.max(3, Math.round(size * 0.13));

  canvas.fillRoundedRect(x + 2, y + 4, size, size, r, [2, 6, 23], 0.52);
  canvas.fillRoundedRect(x, y, size, size, r, th.bot, 1);
  canvas.fillRoundedRect(x + 1, y + 1, size - 2, size - bev, Math.max(3, r - 1), th.face, 1);
  canvas.fillRoundedRect(x + bev * 0.65, y + 2, size - bev * 1.3, Math.max(4, bev * 1.15), Math.max(2, r - 2), th.top, 0.72);
  canvas.fillRoundedRect(x + bev * 1.3, y + bev * 1.3, size - bev * 2.6, size - bev * 2.6, Math.max(2, r - 3), th.rim, 0.18);
  if (highlightClear) {
    canvas.strokeRoundedRect(x + 1, y + 1, size - 2, size - 2, r, 2.5, [254, 240, 138], 0.92);
  }
}

function drawIsometricTowerLogo3(canvas, x, y, size) {
  const s = size / 128;
  canvas.fillRoundedRect(x + 4 * s, y + 8 * s, 120 * s, 120 * s, 28 * s, [2, 6, 23], 0.55);
  canvas.fillRoundedRect(x + 4 * s, y + 4 * s, 120 * s, 120 * s, 28 * s, [24, 32, 44], 1);
  canvas.strokeRoundedRect(x + 4 * s, y + 4 * s, 120 * s, 120 * s, 28 * s, Math.max(1.5, 1.8 * s), [148, 163, 184], 0.28);

  const polys = [
    { pts: [[30, 87.6], [64, 107.2], [74, 111], [108, 92.6], [98, 87.6], [64, 68]], col: [6, 10, 15], a: 0.48 },
    { pts: [[64, 21.0], [81, 30.8], [64, 40.6], [47, 30.8]], col: [250, 247, 240], a: 1 },
    { pts: [[47, 30.8], [64, 40.6], [64, 87.6], [47, 77.8]], col: [234, 226, 211], a: 1 },
    { pts: [[81, 30.8], [81, 77.8], [64, 87.6], [64, 40.6]], col: [199, 189, 169], a: 1 },
    { pts: [[81, 45.5], [98, 55.3], [81, 65.1], [64, 55.3]], col: [34, 163, 180], a: 1 },
    { pts: [[81, 45.5], [90, 50.7], [73, 60.5], [64, 55.3]], col: [11, 79, 88], a: 0.52 },
    { pts: [[64, 55.3], [81, 65.1], [81, 97.4], [64, 87.6]], col: [20, 125, 139], a: 1 },
    { pts: [[98, 55.3], [98, 87.6], [81, 97.4], [81, 65.1]], col: [11, 84, 94], a: 1 },
    { pts: [[47, 51.3], [64, 61.1], [47, 70.9], [30, 61.1]], col: [242, 120, 102], a: 1 },
    { pts: [[30, 61.1], [47, 70.9], [47, 97.4], [30, 87.6]], col: [224, 90, 71], a: 1 },
    { pts: [[64, 61.1], [64, 72.9], [47, 82.7], [47, 70.9]], col: [158, 49, 34], a: 1 },
    { pts: [[64, 72.9], [81, 82.7], [64, 92.5], [47, 82.7]], col: [234, 106, 87], a: 1 },
    { pts: [[64, 72.9], [72, 77.5], [55, 87.3], [47, 82.7]], col: [140, 40, 26], a: 0.45 },
    { pts: [[47, 82.7], [64, 92.5], [64, 107.2], [47, 97.4]], col: [212, 80, 61], a: 1 },
    { pts: [[81, 82.7], [81, 97.4], [64, 107.2], [64, 92.5]], col: [158, 49, 34], a: 1 },
  ];

  for (const p of polys) {
    canvas.fillPolygon(
      p.pts.map(([px, py]) => [x + px * s, y + py * s]),
      p.col,
      p.a
    );
  }
}

const FONT_5X7 = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01111', '10000', '10000', '10111', '10001', '10001', '01110'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  J: ['00111', '00010', '00010', '00010', '10010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  '0': ['01110', '10011', '10101', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '10000', '11110', '00001', '00001', '11110'],
  '6': ['01110', '10000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00001', '01110'],
  '+': ['00000', '00100', '00100', '11111', '00100', '00100', '00000'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  '!': ['00100', '00100', '00100', '00100', '00100', '00000', '00100'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};

function measureTextWidth(text, unit) {
  return Math.max(0, text.length * 6 - 1) * unit;
}

function drawVectorText(canvas, text, x, y, unit, color, align = 'left') {
  const upper = text
    .replace(/İ/g, 'I')
    .replace(/ı/g, 'I')
    .replace(/[şŞ]/g, 'S')
    .replace(/[ğĞ]/g, 'G')
    .replace(/[üÜ]/g, 'U')
    .replace(/[öÖ]/g, 'O')
    .replace(/[çÇ]/g, 'C')
    .toUpperCase();
  const totalW = measureTextWidth(upper, unit);
  const startX = align === 'center' ? Math.round(x - totalW * 0.5) : Math.round(x);
  const block = Math.max(2, Math.round(unit * 0.92));
  const rad = Math.max(1, Math.round(block * 0.28));

  for (let idx = 0; idx < upper.length; idx++) {
    const ch = upper[idx];
    const glyph = FONT_5X7[ch] || FONT_5X7[' '];
    const gx = startX + idx * 6 * unit;
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 5; c++) {
        if (glyph[r][c] === '1') {
          canvas.fillRoundedRect(gx + c * unit, y + r * unit, block, block, rad, color, 1);
        }
      }
    }
  }
}

function draw8x8Board(canvas, bx, by, boardSize, patternRows, highlightRow = -1, highlightCol = -1) {
  const pad = Math.round(boardSize * 0.045);
  const gap = Math.max(4, Math.round(boardSize * 0.014));
  const cell = Math.floor((boardSize - pad * 2 - gap * 7) / 8);
  const actualBoard = cell * 8 + gap * 7 + pad * 2;

  canvas.fillRoundedRect(bx + 6, by + 12, actualBoard, actualBoard, Math.round(actualBoard * 0.06), [2, 6, 23], 0.65);
  canvas.fillRoundedRect(bx, by, actualBoard, actualBoard, Math.round(actualBoard * 0.06), [17, 24, 39], 1);
  canvas.strokeRoundedRect(bx, by, actualBoard, actualBoard, Math.round(actualBoard * 0.06), 2.5, [56, 189, 248], 0.28);

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const cx = bx + pad + c * (cell + gap);
      const cy = by + pad + r * (cell + gap);
      const quad = (Math.floor(r / 4) + Math.floor(c / 4)) % 2 === 0;
      canvas.fillRoundedRect(cx, cy, cell, cell, Math.max(4, Math.round(cell * 0.14)), quad ? [26, 36, 58] : [19, 27, 45], 1);
      const val = patternRows[r]?.[c] || '.';
      if (val !== '.' && BLOCK_THEMES[val]) {
        drawJewelBlock(canvas, cx, cy, cell, val, r === highlightRow || c === highlightCol);
      }
    }
  }
  return actualBoard;
}

function drawTrayPiece(canvas, centerX, centerY, matrix, themeKey, cellSize) {
  const rows = matrix.length;
  const cols = matrix[0].length;
  const gap = Math.max(3, Math.round(cellSize * 0.14));
  const totalW = cols * cellSize + (cols - 1) * gap;
  const totalH = rows * cellSize + (rows - 1) * gap;
  const ox = Math.round(centerX - totalW * 0.5);
  const oy = Math.round(centerY - totalH * 0.5);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (matrix[r][c] === 1) {
        drawJewelBlock(canvas, ox + c * (cellSize + gap), oy + r * (cellSize + gap), cellSize, themeKey);
      }
    }
  }
}

function buildFeatureGraphic({
  badgeText,
  titleText,
  line1,
  line2,
  cardFooter,
  boardRows,
  highlightRow = -1,
  highlightCol = -1,
  accent,
}) {
  const c = new Canvas(1024, 500);
  c.fillBackgroundGradient(
    [10, 15, 34],
    [15, 23, 52],
    [220, 230, 420],
    [accent[0], accent[1], accent[2], 0.25],
    [820, 270, 380],
    [56, 189, 248, 0.24]
  );

  drawIsometricTowerLogo3(c, 54, 52, 126);
  drawVectorText(c, 'GRID', 204, 62, 7, [248, 250, 252]);
  drawVectorText(c, 'DASH', 204, 122, 7, [56, 189, 248]);

  c.fillRoundedRect(54, 202, 344, 40, 13, accent, 0.2);
  c.strokeRoundedRect(54, 202, 344, 40, 13, 2, accent, 0.65);
  drawVectorText(c, badgeText, 226, 214, 2.5, [248, 250, 252], 'center');

  drawVectorText(c, titleText, 54, 270, 3.2, [248, 250, 252]);
  drawVectorText(c, line1, 54, 318, 2.5, [251, 191, 36]);
  drawVectorText(c, line2, 54, 356, 2.5, [167, 243, 208]);

  c.fillRoundedRect(54, 412, 380, 40, 12, [15, 23, 42], 0.92);
  c.strokeRoundedRect(54, 412, 380, 40, 12, 1.5, [148, 163, 184], 0.3);
  drawVectorText(c, cardFooter, 244, 424, 2, [226, 232, 240], 'center');

  draw8x8Board(c, 560, 48, 404, boardRows, highlightRow, highlightCol);

  return encodeRgbaPng(1024, 500, c.buf);
}

function buildPortrait500x1024({
  badgeText,
  titleText,
  subText,
  scoreText,
  bestText,
  comboText,
  boardRows,
  highlightRow = -1,
  highlightCol = -1,
  accent,
  cardFooter,
  trayPieces,
}) {
  const c = new Canvas(500, 1024);
  c.fillBackgroundGradient(
    [9, 13, 30],
    [13, 20, 46],
    [250, 340, 360],
    [accent[0], accent[1], accent[2], 0.24],
    [250, 820, 320],
    [56, 189, 248, 0.18]
  );

  // Header Branding
  drawIsometricTowerLogo3(c, 30, 32, 58);
  drawVectorText(c, 'GRID DASH', 102, 38, 3, [248, 250, 252]);
  c.fillRoundedRect(102, 68, 188, 22, 8, accent, 0.22);
  c.strokeRoundedRect(102, 68, 188, 22, 8, 1.5, accent, 0.65);
  drawVectorText(c, badgeText, 196, 72, 2, [248, 250, 252], 'center');

  // Promo Headline & Subheadline
  drawVectorText(c, titleText, 250, 118, 3, [248, 250, 252], 'center');
  drawVectorText(c, subText, 250, 152, 2, [148, 163, 184], 'center');

  // Score HUD Card
  c.fillRoundedRect(28, 192, 444, 78, 18, [17, 24, 39], 0.92);
  c.strokeRoundedRect(28, 192, 444, 78, 18, 1.5, [148, 163, 184], 0.22);
  drawVectorText(c, 'SKOR', 52, 206, 2, [148, 163, 184]);
  drawVectorText(c, scoreText, 52, 228, 4, [255, 255, 255]);

  drawVectorText(c, 'REKOR', 194, 206, 2, [251, 191, 36]);
  drawVectorText(c, bestText, 194, 228, 4, [253, 224, 71]);

  c.fillRoundedRect(344, 206, 108, 50, 12, [14, 116, 144], 0.35);
  c.strokeRoundedRect(344, 206, 108, 50, 12, 1.5, [34, 211, 238], 0.6);
  drawVectorText(c, comboText, 398, 220, 3, [103, 232, 249], 'center');

  // 8x8 Playfield
  const actualBoard = draw8x8Board(c, 31, 290, 438, boardRows, highlightRow, highlightCol);

  // 3-Piece Tray
  const trayY = 290 + actualBoard + 16;
  c.fillRoundedRect(28, trayY, 444, 108, 18, [15, 23, 42], 0.92);
  c.strokeRoundedRect(28, trayY, 444, 108, 18, 1.5, [148, 163, 184], 0.22);
  const tPieces = trayPieces || [
    { m: [[1, 1], [1, 0], [1, 0]], t: 'C', s: 19 },
    { m: [[1, 1], [1, 1]], t: 'A', s: 20 },
    { m: [[1, 1, 1]], t: 'E', s: 20 },
  ];
  drawTrayPiece(c, 108, trayY + 54, tPieces[0].m, tPieces[0].t, tPieces[0].s);
  drawTrayPiece(c, 250, trayY + 54, tPieces[1].m, tPieces[1].t, tPieces[1].s);
  drawTrayPiece(c, 392, trayY + 54, tPieces[2].m, tPieces[2].t, tPieces[2].s);

  // Power-Up Pills
  const pillY = trayY + 124;
  const pills = [
    { label: 'BOMBA X2', col: [249, 115, 22] },
    { label: 'DONDUR X3', col: [139, 92, 246] },
    { label: 'YENILE X2', col: [6, 182, 212] },
  ];
  for (let i = 0; i < pills.length; i++) {
    const px = 28 + i * 153;
    c.fillRoundedRect(px, pillY, 138, 44, 12, pills[i].col, 0.22);
    c.strokeRoundedRect(px, pillY, 138, 44, 12, 1.5, pills[i].col, 0.65);
    drawVectorText(c, pills[i].label, px + 69, pillY + 15, 2, [248, 250, 252], 'center');
  }

  // Bottom Store Highlight Card
  c.fillRoundedRect(28, 946, 444, 48, 14, [15, 23, 42], 0.95);
  c.strokeRoundedRect(28, 946, 444, 48, 14, 1.5, accent, 0.5);
  drawVectorText(c, cardFooter, 250, 963, 2, [226, 232, 240], 'center');

  return encodeRgbaPng(500, 1024, c.buf);
}

function buildPhoneScreenshot({ badgeText, titleText, scoreText, bestText, comboText, boardRows, highlightRow = -1, highlightCol = -1, accent, cardFooter }) {
  const c = new Canvas(1080, 1920);
  c.fillBackgroundGradient(
    [9, 13, 30],
    [13, 20, 46],
    [540, 620, 680],
    [accent[0], accent[1], accent[2], 0.22],
    [540, 1550, 560],
    [56, 189, 248, 0.18]
  );

  // Top App Branding + Headline
  drawIsometricTowerLogo3(c, 84, 72, 112);
  drawVectorText(c, 'GRID DASH', 218, 92, 6, [248, 250, 252]);
  c.fillRoundedRect(218, 150, 260, 36, 12, accent, 0.22);
  c.strokeRoundedRect(218, 150, 260, 36, 12, 2, accent, 0.65);
  drawVectorText(c, badgeText, 348, 158, 3, [248, 250, 252], 'center');

  drawVectorText(c, titleText, 540, 244, 6, [248, 250, 252], 'center');

  // Score HUD Card
  c.fillRoundedRect(76, 336, 928, 140, 28, [17, 24, 39], 0.92);
  c.strokeRoundedRect(76, 336, 928, 140, 28, 2, [148, 163, 184], 0.22);
  drawVectorText(c, 'SKOR', 132, 364, 3, [148, 163, 184]);
  drawVectorText(c, scoreText, 132, 404, 7, [255, 255, 255]);

  drawVectorText(c, 'REKOR', 450, 364, 3, [251, 191, 36]);
  drawVectorText(c, bestText, 450, 404, 7, [253, 224, 71]);

  c.fillRoundedRect(760, 360, 212, 92, 20, [14, 116, 144], 0.35);
  c.strokeRoundedRect(760, 360, 212, 92, 20, 2, [34, 211, 238], 0.6);
  drawVectorText(c, comboText, 866, 386, 6, [103, 232, 249], 'center');

  // 8x8 Playfield
  const actualBoard = draw8x8Board(c, 100, 496, 880, boardRows, highlightRow, highlightCol);

  // 3-Piece Tray
  const trayY = 496 + actualBoard + 28;
  c.fillRoundedRect(76, trayY, 928, 200, 28, [15, 23, 42], 0.92);
  c.strokeRoundedRect(76, trayY, 928, 200, 28, 2, [148, 163, 184], 0.22);
  drawTrayPiece(c, 236, trayY + 100, [[1, 1], [1, 0], [1, 0]], 'C', 38);
  drawTrayPiece(c, 540, trayY + 100, [[1, 1], [1, 1]], 'A', 40);
  drawTrayPiece(c, 844, trayY + 100, [[1, 1, 1]], 'E', 38);

  // Power-Up Pills
  const pillY = trayY + 226;
  const pills = [
    { label: 'BOMBA X2', col: [249, 115, 22] },
    { label: 'DONDUR X3', col: [139, 92, 246] },
    { label: 'YENILE X2', col: [6, 182, 212] },
  ];
  for (let i = 0; i < pills.length; i++) {
    const px = 76 + i * 316;
    c.fillRoundedRect(px, pillY, 296, 82, 22, pills[i].col, 0.22);
    c.strokeRoundedRect(px, pillY, 296, 82, 22, 2, pills[i].col, 0.65);
    drawVectorText(c, pills[i].label, px + 148, pillY + 28, 4, [248, 250, 252], 'center');
  }

  // Bottom Store Highlight Card
  c.fillRoundedRect(76, 1776, 928, 86, 20, [15, 23, 42], 0.95);
  c.strokeRoundedRect(76, 1776, 928, 86, 20, 2, accent, 0.45);
  drawVectorText(c, cardFooter, 540, 1805, 4, [226, 232, 240], 'center');

  return encodeRgbaPng(1080, 1920, c.buf);
}

function main() {
  const dir500 = path.join(OUT_DIR, '500x1024');
  const dir1024 = path.join(OUT_DIR, '1024x500');
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.mkdirSync(dir500, { recursive: true });
  fs.mkdirSync(dir1024, { recursive: true });

  // 1. 512x512 Play Store Logo (#3 Izometrik Kule 3D)
  const iconCanvas = new Canvas(512, 512);
  iconCanvas.fillBackgroundGradient([17, 23, 32], [17, 23, 32]);
  drawIsometricTowerLogo3(iconCanvas, 0, 0, 512);
  const iconBuf = encodeRgbaPng(512, 512, iconCanvas.buf);
  fs.writeFileSync(path.join(OUT_DIR, 'playstore-icon-512x512.png'), iconBuf);
  fs.writeFileSync(path.join(OUT_DIR, 'playstore-logo-512x512.png'), iconBuf);

  // 2. 8 Play Console Showcases (both 500x1024 portrait AND 1024x500 landscape)
  const eightScenes = [
    {
      index: 1,
      badgeText: 'KLASIK MOD',
      titleText: 'SATIR + SUTUN COMBO',
      subText: '8X8 STRATEJIK BLOK BULMACA',
      line1: 'ESZAMANLI SATIR TEMIZLEME',
      line2: 'CARPANLI COMBO ZINCIRLERI',
      scoreText: '2480',
      bestText: '4920',
      comboText: 'X4',
      highlightRow: 2,
      highlightCol: -1,
      accent: [16, 185, 129],
      cardFooter: 'SURUKLE BIRAK - ANLIK TEMIZLIK',
      boardRows: [
        '..CC..OO',
        '..CC..OO',
        'EEEEEEEE',
        'R..AA.BB',
        'RR.AA.BB',
        'R..VVV.C',
        '..BBV.CC',
        '..BB..C.',
      ],
      trayPieces: [
        { m: [[1, 1], [1, 0], [1, 0]], t: 'C', s: 19 },
        { m: [[1, 1], [1, 1]], t: 'A', s: 20 },
        { m: [[1, 1, 1]], t: 'E', s: 20 },
      ],
    },
    {
      index: 2,
      badgeText: 'MACERA MODU',
      titleText: 'SEVIYE HEDEFLERINI GEC',
      subText: 'ENGELLI TAHTALARDA MEYDAN OKU',
      line1: 'HER BOLUMDE YENI HEDEF',
      line2: 'YUKSELEN ZORLUK SEVIYELERI',
      scoreText: '1650',
      bestText: '3200',
      comboText: 'X3',
      highlightRow: -1,
      highlightCol: 4,
      accent: [139, 92, 246],
      cardFooter: 'SEVIYE 3 - HEDEF 12 SATIR',
      boardRows: [
        'VV..C..R',
        'V...C.RR',
        '.AA.C..R',
        '.AA.C...',
        '....E.BB',
        'OO..E.BB',
        'O...E...',
        '....E...',
      ],
      trayPieces: [
        { m: [[1, 1, 1], [0, 1, 0]], t: 'V', s: 19 },
        { m: [[1, 0], [1, 0], [1, 1]], t: 'R', s: 19 },
        { m: [[1, 1]], t: 'C', s: 21 },
      ],
    },
    {
      index: 3,
      badgeText: '3X3 BOMBA',
      titleText: 'BOMBA ILE ALANI TEMIZLE',
      subText: 'SIKISTIGIN ANDA PATLAT',
      line1: 'TEK DOKUNUSTA 3X3 PATLAMA',
      line2: 'OYUNU KURTARAN GUCLENDIRICI',
      scoreText: '3140',
      bestText: '4920',
      comboText: 'X5',
      highlightRow: 4,
      highlightCol: 4,
      accent: [249, 115, 22],
      cardFooter: 'ZOR ANLARDA BOMBA KULLAN',
      boardRows: [
        'BB..CC..',
        'BB..CC..',
        '..RRRR..',
        '..ROOOR.',
        'AAAOOOBB',
        '..VOOOV.',
        '..VVVV..',
        'EE....CC',
      ],
      trayPieces: [
        { m: [[1, 1, 1], [1, 1, 1], [1, 1, 1]], t: 'O', s: 15 },
        { m: [[1, 1, 0], [0, 1, 1]], t: 'R', s: 19 },
        { m: [[1], [1], [1], [1]], t: 'B', s: 17 },
      ],
    },
    {
      index: 4,
      badgeText: 'DONDUR + YENILE',
      titleText: 'PARCALARI DONDUR VE YENILE',
      subText: 'EN UYGUN HAMLEYI KENDIN KUR',
      line1: '90 DERECE PARCA DONDURME',
      line2: 'ANINDA YENI 3LU SET CEK',
      scoreText: '1980',
      bestText: '4920',
      comboText: 'X2',
      highlightRow: -1,
      highlightCol: -1,
      accent: [6, 182, 212],
      cardFooter: 'STRATEJIK GUCLENDIRICILER',
      boardRows: [
        'CC..AA..',
        'CC..AA..',
        '....VVV.',
        '..BB..V.',
        '..BB....',
        'EE..RR..',
        'EE..RR..',
        '..OO....',
      ],
      trayPieces: [
        { m: [[1, 0], [1, 1], [0, 1]], t: 'E', s: 19 },
        { m: [[1, 1, 1, 1]], t: 'V', s: 17 },
        { m: [[1, 1], [0, 1]], t: 'A', s: 20 },
      ],
    },
    {
      index: 5,
      badgeText: 'TAM TEMIZLIK',
      titleText: 'TAHTAYI BOSALT +300 BONUS',
      subText: 'CIFT YONLU PATLATMA ILE DEV PUAN',
      line1: 'SATIR VE SUTUN AYNI ANDA',
      line2: 'DEV TAM TEMIZLIK ODULU',
      scoreText: '3820',
      bestText: '4920',
      comboText: 'X6',
      highlightRow: 3,
      highlightCol: 3,
      accent: [245, 158, 11],
      cardFooter: 'TAM TEMIZLIK +300 EKSTRA PUAN',
      boardRows: [
        '...C....',
        '...C....',
        '...C....',
        'AAAAAAAA',
        '...C....',
        '...C....',
        '...C....',
        '...C....',
      ],
      trayPieces: [
        { m: [[1]], t: 'A', s: 22 },
        { m: [[1, 1], [1, 0]], t: 'C', s: 20 },
        { m: [[1, 1, 1]], t: 'E', s: 20 },
      ],
    },
    {
      index: 6,
      badgeText: 'OYUNCU PROFILI',
      titleText: 'RUTBE ATLA VE XP KAZAN',
      subText: 'BASLANGICTAN GRID EFSANESINE',
      line1: 'KISISEL OYUNCU PROFILI',
      line2: 'ANLIK VERIMLILIK ANALIZI',
      scoreText: '4290',
      bestText: '5600',
      comboText: 'X7',
      highlightRow: 5,
      highlightCol: -1,
      accent: [59, 130, 246],
      cardFooter: 'KARİYER ISTATISTIKLERI VE XP',
      boardRows: [
        'BB..EE..',
        'BB..EE..',
        'AA..CC..',
        'AA..CC..',
        '..VV....',
        'RRRRRRRR',
        '..OO..BB',
        '..OO..BB',
      ],
      trayPieces: [
        { m: [[1, 1, 1], [1, 0, 0]], t: 'B', s: 18 },
        { m: [[1, 1]], t: 'O', s: 21 },
        { m: [[1, 1, 1], [0, 0, 1]], t: 'E', s: 18 },
      ],
    },
    {
      index: 7,
      badgeText: 'YEREL SQLITE',
      titleText: 'REKORLARINI CIHAZDA SAKLA',
      subText: 'HESAPSIZ VE ANLIK SKOR TABLOSU',
      line1: 'GIRIS GEREKTIRMEYEN KAYIT',
      line2: 'KVKK UYUMLU TAM KONTROL',
      scoreText: '5440',
      bestText: '5440',
      comboText: 'X8',
      highlightRow: -1,
      highlightCol: 2,
      accent: [244, 63, 94],
      cardFooter: 'YEREL SQLITE SKOR KAYDI',
      boardRows: [
        '..R.CC..',
        '..R.CC..',
        'EER.AA..',
        'EER.AA..',
        '..R..VVV',
        '..R...V.',
        'BBR..OO.',
        'BBR..OO.',
      ],
      trayPieces: [
        { m: [[1, 1], [1, 1]], t: 'E', s: 20 },
        { m: [[1, 1, 1]], t: 'R', s: 20 },
        { m: [[1, 0], [1, 1]], t: 'V', s: 20 },
      ],
    },
    {
      index: 8,
      badgeText: 'INTERNETSIZ',
      titleText: 'HER YERDE UCRETSIZ OYNA',
      subText: 'ZAMAN SINIRI YOK - %100 AKICI',
      line1: 'WI-FI OLMADAN KESINTISIZ OYUN',
      line2: 'SAF 3D BLOK BULMACA KEYFI',
      scoreText: '6120',
      bestText: '6120',
      comboText: 'X9',
      highlightRow: 1,
      highlightCol: 6,
      accent: [16, 185, 129],
      cardFooter: 'GRID DASH - HEMEN INDIR',
      boardRows: [
        'CC....BB',
        'EEEEEEBB',
        'AA....BB',
        'AA.VV.BB',
        '..VVV.BB',
        'RR....BB',
        'RR.OO.BB',
        '...OO.BB',
      ],
      trayPieces: [
        { m: [[1, 1, 1, 1, 1]], t: 'C', s: 15 },
        { m: [[1, 1], [1, 1]], t: 'A', s: 20 },
        { m: [[1, 0], [0, 1]], t: 'O', s: 20 },
      ],
    },
  ];

  // Primary 1024x500 feature-graphic-1024x500.png + all 8 banners + all 8 500x1024 visuals
  const generated = [
    ['playstore-icon-512x512.png', iconBuf.length],
    ['playstore-logo-512x512.png', iconBuf.length],
  ];

  for (const scene of eightScenes) {
    const buf500 = buildPortrait500x1024(scene);
    const name500 = `500x1024/screen-${scene.index}-500x1024.png`;
    fs.writeFileSync(path.join(OUT_DIR, name500), buf500);
    generated.push([name500, buf500.length]);

    const buf1024 = buildFeatureGraphic(scene);
    const name1024 = `1024x500/banner-${scene.index}-1024x500.png`;
    fs.writeFileSync(path.join(OUT_DIR, name1024), buf1024);
    generated.push([name1024, buf1024.length]);

    if (scene.index === 1) {
      fs.writeFileSync(path.join(OUT_DIR, 'feature-graphic-1024x500.png'), buf1024);
      generated.push(['feature-graphic-1024x500.png', buf1024.length]);
    }
  }

  // Keep 4x 1080x1920 phone screenshots synced cleanly as well
  for (const scene of eightScenes.slice(0, 4)) {
    const phoneNames = [
      'phone-1-classic-combo-1080x1920.png',
      'phone-2-adventure-mode-1080x1920.png',
      'phone-3-powerups-bomb-1080x1920.png',
      'phone-4-offline-sqlite-1080x1920.png',
    ];
    const file = phoneNames[scene.index - 1];
    const bufPhone = buildPhoneScreenshot(scene);
    fs.writeFileSync(path.join(OUT_DIR, file), bufPhone);
    generated.push([file, bufPhone.length]);
  }

  console.log('Generated Google Play Console Store Assets (#3 Izometrik Kule 3D):');
  for (const [name, bytes] of generated) {
    console.log(`  - mobile/assets/store-listing/${name} (${(bytes / 1024).toFixed(1)} KiB)`);
  }
}

main();
