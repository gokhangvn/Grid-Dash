import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const CONCEPTS = {
  '1': { name: 'Küp Kilit 3D', file: 'public/logos/logo-1.svg' },
  '2': { name: 'Mücevher Karo 3D', file: 'public/logos/logo-2.svg' },
  '3': { name: 'İzometrik Kule 3D', file: 'public/logos/logo-3.svg' },
  '4': { name: 'Ahşap & Altın 3D', file: 'public/logos/logo-4.svg' },
};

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

function encodeRgbaPng(width, height, rgbaBuffer) {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0;
    rgbaBuffer.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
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

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function blendColorStops(stops, t) {
  const clamped = clamp01(t);
  for (let i = 0; i < stops.length - 1; i++) {
    const [t0, c0] = stops[i];
    const [t1, c1] = stops[i + 1];
    if (clamped <= t1) {
      const localT = t1 === t0 ? 0 : (clamped - t0) / (t1 - t0);
      return [
        lerp(c0[0], c1[0], localT),
        lerp(c0[1], c1[1], localT),
        lerp(c0[2], c1[2], localT),
        lerp(c0[3] ?? 1, c1[3] ?? 1, localT),
      ];
    }
  }
  const last = stops[stops.length - 1][1];
  return [last[0], last[1], last[2], last[3] ?? 1];
}

function linearGradient(px, py, x1, y1, x2, y2, stops) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy || 1;
  const t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  return blendColorStops(stops, t);
}

function over(dstR, dstG, dstB, dstA, srcR, srcG, srcB, srcA) {
  const a = clamp01(srcA);
  if (a <= 0) return [dstR, dstG, dstB, dstA];
  const outA = a + dstA * (1 - a);
  if (outA <= 0) return [0, 0, 0, 0];
  return [
    (srcR * a + dstR * dstA * (1 - a)) / outA,
    (srcG * a + dstG * dstA * (1 - a)) / outA,
    (srcB * a + dstB * dstA * (1 - a)) / outA,
    outA,
  ];
}

function sdRoundedRect(px, py, x, y, w, h, r) {
  const cx = x + w * 0.5;
  const cy = y + h * 0.5;
  const dx = Math.abs(px - cx) - (w * 0.5 - r);
  const dy = Math.abs(py - cy) - (h * 0.5 - r);
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r;
}

function sdPolygon(px, py, pts) {
  let d = Infinity;
  let s = 1;
  const n = pts.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const ax = pts[j][0];
    const ay = pts[j][1];
    const bx = pts[i][0];
    const by = pts[i][1];
    const ex = bx - ax;
    const ey = by - ay;
    const wx = px - ax;
    const wy = py - ay;
    const lenSq = ex * ex + ey * ey || 1;
    const t = clamp01((wx * ex + wy * ey) / lenSq);
    const cx = wx - ex * t;
    const cy = wy - ey * t;
    d = Math.min(d, cx * cx + cy * cy);
    const c1 = py >= ay;
    const c2 = py < by;
    const c3 = ex * wy > ey * wx;
    if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
  }
  return s * Math.sqrt(d);
}

function coverage(dist, aa) {
  return clamp01(0.5 - dist / aa);
}

function paintPolygon(rgba, ux, uy, aa, pts, col) {
  const cov = coverage(sdPolygon(ux, uy, pts), aa);
  if (cov <= 0) return rgba;
  return over(rgba[0], rgba[1], rgba[2], rgba[3], col[0], col[1], col[2], (col[3] ?? 1) * cov);
}

const V1_POLYS = [
  { pts: [[29, 92], [43, 100], [64, 90], [88, 104], [112, 92], [106, 80], [64, 76], [28, 84]], col: [30, 41, 59, 0.2] },
  { pts: [[25, 87], [38, 94], [64, 84], [93, 97], [109, 88], [92, 76], [64, 74], [36, 78]], col: [15, 23, 42, 0.14] },
  { pts: [[50, 35], [64, 43], [50, 51], [36, 43]], col: [96, 152, 255, 1] },
  { pts: [[36, 60], [50, 68], [36, 76], [22, 68]], col: [91, 149, 255, 1] },
  { pts: [[36, 43], [50, 51], [50, 68], [36, 60]], col: [50, 108, 229, 1] },
  { pts: [[22, 68], [36, 76], [36, 93], [22, 85]], col: [46, 103, 223, 1] },
  { pts: [[64, 43], [64, 77], [36, 93], [36, 76], [50, 68], [50, 51]], col: [29, 67, 158, 1] },
  { pts: [[78, 35], [92, 43], [78, 51], [64, 43]], col: [255, 209, 92, 1] },
  { pts: [[92, 60], [106, 68], [92, 76], [78, 68]], col: [255, 201, 71, 1] },
  { pts: [[64, 43], [78, 51], [78, 68], [92, 76], [92, 93], [64, 77]], col: [227, 157, 30, 1] },
  { pts: [[92, 43], [92, 60], [78, 68], [78, 51]], col: [166, 105, 11, 1] },
  { pts: [[106, 68], [106, 85], [92, 93], [92, 76]], col: [158, 99, 9, 1] },
  { pts: [[64, 60], [78, 68], [64, 76], [50, 68]], col: [255, 253, 248, 1] },
  { pts: [[50, 68], [64, 76], [64, 93], [50, 85]], col: [230, 223, 210, 1] },
  { pts: [[78, 68], [78, 85], [64, 93], [64, 76]], col: [189, 179, 162, 1] },
];

const V2_TILES = [
  {
    x: 20,
    y: 20,
    top: [253, 164, 175, 1],
    left: [251, 113, 133, 1],
    right: [190, 18, 60, 1],
    bottom: [136, 19, 55, 1],
    face: [244, 63, 94, 1],
  },
  {
    x: 66,
    y: 20,
    top: [254, 240, 138, 1],
    left: [253, 224, 71, 1],
    right: [217, 119, 6, 1],
    bottom: [146, 64, 14, 1],
    face: [251, 191, 36, 1],
  },
  {
    x: 20,
    y: 66,
    top: [147, 197, 253, 1],
    left: [96, 165, 250, 1],
    right: [29, 78, 216, 1],
    bottom: [30, 58, 138, 1],
    face: [59, 130, 246, 1],
  },
  {
    x: 66,
    y: 66,
    top: [167, 243, 208, 1],
    left: [52, 211, 153, 1],
    right: [4, 120, 87, 1],
    bottom: [6, 78, 59, 1],
    face: [16, 185, 129, 1],
  },
];

const V3_POLYS = [
  { pts: [[30, 87.6], [64, 107.2], [74, 111], [108, 92.6], [98, 87.6], [64, 68]], col: [6, 10, 15, 0.48] },
  { pts: [[64, 21.0], [81, 30.8], [64, 40.6], [47, 30.8]], col: [250, 247, 240, 1] },
  { pts: [[47, 30.8], [64, 40.6], [64, 87.6], [47, 77.8]], col: [234, 226, 211, 1] },
  { pts: [[81, 30.8], [81, 77.8], [64, 87.6], [64, 40.6]], col: [199, 189, 169, 1] },
  { pts: [[81, 45.5], [98, 55.3], [81, 65.1], [64, 55.3]], col: [34, 163, 180, 1] },
  { pts: [[81, 45.5], [90, 50.7], [73, 60.5], [64, 55.3]], col: [11, 79, 88, 0.52] },
  { pts: [[64, 55.3], [81, 65.1], [81, 97.4], [64, 87.6]], col: [20, 125, 139, 1] },
  { pts: [[98, 55.3], [98, 87.6], [81, 97.4], [81, 65.1]], col: [11, 84, 94, 1] },
  { pts: [[47, 51.3], [64, 61.1], [47, 70.9], [30, 61.1]], col: [242, 120, 102, 1] },
  { pts: [[30, 61.1], [47, 70.9], [47, 97.4], [30, 87.6]], col: [224, 90, 71, 1] },
  { pts: [[64, 61.1], [64, 72.9], [47, 82.7], [47, 70.9]], col: [158, 49, 34, 1] },
  { pts: [[64, 72.9], [81, 82.7], [64, 92.5], [47, 82.7]], col: [234, 106, 87, 1] },
  { pts: [[64, 72.9], [72, 77.5], [55, 87.3], [47, 82.7]], col: [140, 40, 26, 0.45] },
  { pts: [[47, 82.7], [64, 92.5], [64, 107.2], [47, 97.4]], col: [212, 80, 61, 1] },
  { pts: [[81, 82.7], [81, 97.4], [64, 107.2], [64, 92.5]], col: [158, 49, 34, 1] },
];

function sampleLogoPixel(variant, ux, uy, aa, options) {
  let rgba = options.bgFill ? [...options.bgFill] : [0, 0, 0, 0];

  if (options.drawTile) {
    const dTile = sdRoundedRect(ux, uy, 4, 4, 120, 120, 28);
    const tileCov = coverage(dTile, aa);
    if (tileCov > 0) {
      const tileStops =
        variant === '1'
          ? [
              [0, [236, 239, 244, 1]],
              [0.55, [220, 226, 236, 1]],
              [1, [198, 207, 222, 1]],
            ]
          : variant === '2'
            ? [
                [0, [30, 41, 66, 1]],
                [1, [15, 23, 42, 1]],
              ]
            : variant === '3'
              ? [
                  [0, [30, 39, 51, 1]],
                  [1, [17, 23, 32, 1]],
                ]
              : [
                  [0, [51, 34, 23, 1]],
                  [1, [25, 16, 10, 1]],
                ];
      const col = linearGradient(ux, uy, 10, 8, 118, 120, tileStops);
      rgba = over(rgba[0], rgba[1], rgba[2], rgba[3], col[0], col[1], col[2], tileCov);
    }

    if (variant === '2' || variant === '4') {
      const dWell = sdRoundedRect(ux, uy, 14, 14, 100, 100, 18);
      const wellCov = coverage(dWell, aa);
      if (wellCov > 0) {
        const wellStops =
          variant === '2'
            ? [
                [0, [9, 15, 29, 1]],
                [1, [17, 26, 46, 1]],
              ]
            : [
                [0, [26, 17, 11, 1]],
                [1, [36, 24, 16, 1]],
              ];
        const col = linearGradient(ux, uy, 16, 16, 112, 112, wellStops);
        rgba = over(rgba[0], rgba[1], rgba[2], rgba[3], col[0], col[1], col[2], wellCov);
      }
    }
  }

  if (variant === '1') {
    for (const poly of V1_POLYS) {
      rgba = paintPolygon(rgba, ux, uy, aa, poly.pts, poly.col);
    }
  } else if (variant === '2') {
    for (const tile of V2_TILES) {
      const shCov = coverage(sdRoundedRect(ux, uy, tile.x + 1, tile.y + 3, 42, 42, 7), aa);
      if (shCov > 0) {
        rgba = over(rgba[0], rgba[1], rgba[2], rgba[3], 2, 6, 23, 0.72 * shCov);
      }
      const clipCov = coverage(sdRoundedRect(ux, uy, tile.x, tile.y, 42, 42, 7), aa);
      if (clipCov > 0) {
        let tc = [...tile.right];
        const { x, y } = tile;
        const topCov = coverage(sdPolygon(ux, uy, [[x, y], [x + 42, y], [x + 36, y + 6], [x + 6, y + 6]]), aa);
        const leftCov = coverage(sdPolygon(ux, uy, [[x, y], [x + 6, y + 6], [x + 6, y + 36], [x, y + 42]]), aa);
        const botCov = coverage(sdPolygon(ux, uy, [[x, y + 42], [x + 6, y + 36], [x + 36, y + 36], [x + 42, y + 42]]), aa);
        const faceCov = coverage(sdRoundedRect(ux, uy, x + 6, y + 6, 30, 30, 3), aa);
        if (topCov > 0) tc = over(tc[0], tc[1], tc[2], tc[3], tile.top[0], tile.top[1], tile.top[2], topCov);
        if (leftCov > 0) tc = over(tc[0], tc[1], tc[2], tc[3], tile.left[0], tile.left[1], tile.left[2], leftCov);
        if (botCov > 0) tc = over(tc[0], tc[1], tc[2], tc[3], tile.bottom[0], tile.bottom[1], tile.bottom[2], botCov);
        if (faceCov > 0) tc = over(tc[0], tc[1], tc[2], tc[3], tile.face[0], tile.face[1], tile.face[2], faceCov);
        rgba = over(rgba[0], rgba[1], rgba[2], rgba[3], tc[0], tc[1], tc[2], clipCov);
      }
    }
  } else if (variant === '3') {
    for (const poly of V3_POLYS) {
      rgba = paintPolygon(rgba, ux, uy, aa, poly.pts, poly.col);
    }
  } else {
    for (const [sx, sy, sw, sh, sa] of [
      [23, 25, 38, 42, 0.72],
      [23, 67, 38, 42, 0.75],
      [67, 67, 38, 42, 0.75],
      [67, 24, 38, 43, 0.82],
    ]) {
      const shCov = coverage(sdRoundedRect(ux, uy, sx, sy, sw, sh, 8), aa);
      if (shCov > 0) rgba = over(rgba[0], rgba[1], rgba[2], rgba[3], 11, 6, 3, sa * shCov);
    }
    const woodBlocks = [
      {
        x: 22,
        y: 20,
        wall: [125, 73, 32, 1],
        stops: [
          [0, [236, 194, 140, 1]],
          [1, [200, 139, 75, 1]],
        ],
      },
      {
        x: 22,
        y: 62,
        wall: [73, 39, 16, 1],
        stops: [
          [0, [176, 115, 70, 1]],
          [1, [127, 74, 38, 1]],
        ],
      },
      {
        x: 66,
        y: 62,
        wall: [125, 73, 32, 1],
        stops: [
          [0, [236, 194, 140, 1]],
          [1, [200, 139, 75, 1]],
        ],
      },
    ];
    for (const blk of woodBlocks) {
      const wCov = coverage(sdRoundedRect(ux, uy, blk.x, blk.y + 6, 38, 36, 7), aa);
      if (wCov > 0) rgba = over(rgba[0], rgba[1], rgba[2], rgba[3], blk.wall[0], blk.wall[1], blk.wall[2], wCov);
      const tCov = coverage(sdRoundedRect(ux, uy, blk.x, blk.y, 38, 36, 7), aa);
      if (tCov > 0) {
        const col = linearGradient(ux, uy, blk.x, blk.y, blk.x + 38, blk.y + 36, blk.stops);
        rgba = over(rgba[0], rgba[1], rgba[2], rgba[3], col[0], col[1], col[2], tCov);
      }
    }
    const gwCov = coverage(sdRoundedRect(ux, uy, 66, 25, 38, 37, 7), aa);
    if (gwCov > 0) {
      const col = linearGradient(ux, uy, 65, 52, 103, 52, [
        [0, [180, 83, 9, 1]],
        [0.5, [217, 119, 6, 1]],
        [1, [120, 53, 15, 1]],
      ]);
      rgba = over(rgba[0], rgba[1], rgba[2], rgba[3], col[0], col[1], col[2], gwCov);
    }
    const gCov = coverage(sdRoundedRect(ux, uy, 66, 18, 38, 36, 7), aa);
    if (gCov > 0) {
      const col = linearGradient(ux, uy, 65, 18, 103, 56, [
        [0, [254, 243, 199, 1]],
        [0.35, [252, 211, 77, 1]],
        [0.75, [217, 119, 6, 1]],
        [1, [245, 158, 11, 1]],
      ]);
      rgba = over(rgba[0], rgba[1], rgba[2], rgba[3], col[0], col[1], col[2], gCov);
    }
  }

  return [
    Math.round(clamp01(rgba[0] / 255) * 255),
    Math.round(clamp01(rgba[1] / 255) * 255),
    Math.round(clamp01(rgba[2] / 255) * 255),
    Math.round(clamp01(rgba[3]) * 255),
  ];
}

function renderLogoCanvas(variant, width, height, { scale = 1, drawTile = true, bgFill = null }) {
  const rgba = Buffer.alloc(width * height * 4);
  const logoSpan = Math.min(width, height) * scale;
  const offsetX = (width - logoSpan) * 0.5;
  const offsetY = (height - logoSpan) * 0.5;
  const aa = Math.max(0.75, (128 / logoSpan) * 1.15);

  if (bgFill) {
    const [br, bg, bb, ba] = bgFill;
    const alphaByte = Math.round(clamp01(ba) * 255);
    for (let i = 0; i < rgba.length; i += 4) {
      rgba[i] = br;
      rgba[i + 1] = bg;
      rgba[i + 2] = bb;
      rgba[i + 3] = alphaByte;
    }
  }

  const minX = Math.max(0, Math.floor(offsetX - 2));
  const maxX = Math.min(width, Math.ceil(offsetX + logoSpan + 2));
  const minY = Math.max(0, Math.floor(offsetY - 2));
  const maxY = Math.min(height, Math.ceil(offsetY + logoSpan + 2));

  for (let y = minY; y < maxY; y++) {
    const uy = ((y + 0.5 - offsetY) / logoSpan) * 128;
    const rowOffset = y * width * 4;
    for (let x = minX; x < maxX; x++) {
      const ux = ((x + 0.5 - offsetX) / logoSpan) * 128;
      const [pr, pg, pb, pa] = sampleLogoPixel(variant, ux, uy, aa, { drawTile, bgFill });
      const idx = rowOffset + x * 4;
      rgba[idx] = pr;
      rgba[idx + 1] = pg;
      rgba[idx + 2] = pb;
      rgba[idx + 3] = pa;
    }
  }

  return encodeRgbaPng(width, height, rgba);
}

function ensureIndexHtmlFavicon(indexPath, dryRun) {
  if (!fs.existsSync(indexPath)) return { updated: false, reason: 'index.html not found' };
  const html = fs.readFileSync(indexPath, 'utf8');
  if (/href=["']\/favicon\.svg["']/.test(html)) {
    return { updated: false, reason: 'already references /favicon.svg' };
  }
  const updatedHtml = html.replace(
    /(\s*)<\/head>/i,
    '$1  <link rel="icon" type="image/svg+xml" href="/favicon.svg" />\n$1</head>'
  );
  if (updatedHtml === html) {
    return { updated: false, reason: 'no </head> tag found' };
  }
  if (!dryRun) {
    fs.writeFileSync(indexPath, updatedHtml, 'utf8');
  }
  return { updated: true, reason: 'added <link rel="icon" href="/favicon.svg" />' };
}

function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const noHtml = args.includes('--no-html');
  const variant = args.find((arg) => !arg.startsWith('-'));

  if (!variant || !CONCEPTS[variant]) {
    console.error('Usage: node scripts/apply-logo.mjs <1|2|3|4> [--dry-run] [--no-html]');
    console.error('Available concepts:');
    for (const [id, info] of Object.entries(CONCEPTS)) {
      console.error(`  ${id}: ${info.name} (${info.file})`);
    }
    process.exit(1);
  }

  const chosen = CONCEPTS[variant];
  const srcSvgPath = path.join(ROOT_DIR, chosen.file);
  if (!fs.existsSync(srcSvgPath)) {
    console.error(`Error: Logo SVG not found at ${srcSvgPath}`);
    process.exit(1);
  }

  const svgContent = fs.readFileSync(srcSvgPath, 'utf8');
  const faviconSvgPath = path.join(ROOT_DIR, 'public/favicon.svg');
  const mobileAssetsDir = path.join(ROOT_DIR, 'mobile/assets');
  const indexHtmlPath = path.join(ROOT_DIR, 'index.html');

  console.log(`Applying Grid Dash Logo #${variant} ("${chosen.name}")${dryRun ? ' [DRY RUN]' : ''}...`);

  if (!dryRun) {
    fs.writeFileSync(faviconSvgPath, svgContent, 'utf8');
  }
  console.log(`  [SVG] ${chosen.file} -> public/favicon.svg (${svgContent.length} B)`);

  if (!noHtml) {
    const htmlResult = ensureIndexHtmlFavicon(indexHtmlPath, dryRun);
    console.log(`  [HTML] index.html: ${htmlResult.reason}`);
  }

  if (fs.existsSync(mobileAssetsDir)) {
    const targets = [
      {
        name: 'icon.png',
        width: 1024,
        height: 1024,
        opts: { scale: 0.94, drawTile: true, bgFill: [7, 11, 22, 1] },
      },
      {
        name: 'adaptive-icon.png',
        width: 432,
        height: 432,
        opts: { scale: 0.64, drawTile: false, bgFill: null },
      },
      {
        name: 'splash-icon.png',
        width: 1284,
        height: 2778,
        opts: { scale: 0.36, drawTile: true, bgFill: [9, 13, 22, 1] },
      },
      {
        name: 'favicon.png',
        width: 48,
        height: 48,
        opts: { scale: 1.0, drawTile: true, bgFill: null },
      },
    ];

    for (const target of targets) {
      const outPath = path.join(mobileAssetsDir, target.name);
      const pngBytes = renderLogoCanvas(variant, target.width, target.height, target.opts);
      if (!dryRun) {
        fs.writeFileSync(outPath, pngBytes);
      }
      console.log(
        `  [PNG] mobile/assets/${target.name} (${target.width}x${target.height}, ${(pngBytes.length / 1024).toFixed(1)} KiB)`
      );
    }
  } else {
    console.log('  [SKIP] mobile/assets/ directory not found; skipped PNG generation.');
  }

  console.log(`Done! Logo #${variant} ("${chosen.name}") is ready.`);
}

main();
