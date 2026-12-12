import type {
  AdventureLevel,
  BlockColor,
  BlockShape,
  BombApplyResult,
  ClearedCellInfo,
  ColorPaletteEntry,
  GridMatrix,
  PlaceAndEvaluateResult,
  PotentialClears,
  ShapeMatrix,
  TrayPiece,
} from '../types/game';

export const GRID_SIZE = 8;

export const COLOR_PALETTE: Record<BlockColor, ColorPaletteEntry> = {
  emerald: {
    name: 'Zümrüt',
    hex: '#10b981',
    lightHex: '#6ee7b7',
    darkHex: '#047857',
    className: 'block-emerald',
  },
  cyan: {
    name: 'Turkuaz',
    hex: '#06b6d4',
    lightHex: '#67e8f9',
    darkHex: '#0e7490',
    className: 'block-cyan',
  },
  amber: {
    name: 'Kehribar',
    hex: '#f59e0b',
    lightHex: '#fcd34d',
    darkHex: '#b45309',
    className: 'block-amber',
  },
  rose: {
    name: 'Yakut',
    hex: '#f43f5e',
    lightHex: '#fda4af',
    darkHex: '#be123c',
    className: 'block-rose',
  },
  violet: {
    name: 'Ametist',
    hex: '#8b5cf6',
    lightHex: '#c4b5fd',
    darkHex: '#6d28d9',
    className: 'block-violet',
  },
  orange: {
    name: 'Mercan',
    hex: '#f97316',
    lightHex: '#fdba74',
    darkHex: '#c2410c',
    className: 'block-orange',
  },
  blue: {
    name: 'Safir',
    hex: '#3b82f6',
    lightHex: '#93c5fd',
    darkHex: '#1d4ed8',
    className: 'block-blue',
  },
};

const ALL_COLORS = Object.keys(COLOR_PALETTE) as BlockColor[];

function countMatrixCells(matrix: ShapeMatrix): number {
  let count = 0;
  for (let r = 0; r < matrix.length; r += 1) {
    for (let c = 0; c < matrix[r].length; c += 1) {
      if (matrix[r][c] === 1) {
        count += 1;
      }
    }
  }
  return count;
}

function makeShape(
  id: string,
  name: string,
  matrix: ShapeMatrix,
  color: BlockColor
): BlockShape {
  return {
    id,
    name,
    matrix,
    color,
    cellCount: countMatrixCells(matrix),
  };
}

export const BLOCK_SHAPES: BlockShape[] = [
  // Single & straight lines
  makeShape('1x1', 'Tekli', [[1]], 'emerald'),
  makeShape('1x2', 'Yatay 2', [[1, 1]], 'cyan'),
  makeShape('2x1', 'Dikey 2', [[1], [1]], 'cyan'),
  makeShape('1x3', 'Yatay 3', [[1, 1, 1]], 'blue'),
  makeShape('3x1', 'Dikey 3', [[1], [1], [1]], 'blue'),
  makeShape('1x4', 'Yatay 4', [[1, 1, 1, 1]], 'violet'),
  makeShape('4x1', 'Dikey 4', [[1], [1], [1], [1]], 'violet'),
  makeShape('1x5', 'Yatay 5', [[1, 1, 1, 1, 1]], 'amber'),
  makeShape('5x1', 'Dikey 5', [[1], [1], [1], [1], [1]], 'amber'),

  // Squares & rectangles
  makeShape(
    '2x2',
    'Kare 2x2',
    [
      [1, 1],
      [1, 1],
    ],
    'amber'
  ),
  makeShape(
    '3x3',
    'Kare 3x3',
    [
      [1, 1, 1],
      [1, 1, 1],
      [1, 1, 1],
    ],
    'rose'
  ),
  makeShape(
    '2x3',
    'Blok 2x3',
    [
      [1, 1, 1],
      [1, 1, 1],
    ],
    'emerald'
  ),
  makeShape(
    '3x2',
    'Blok 3x2',
    [
      [1, 1],
      [1, 1],
      [1, 1],
    ],
    'emerald'
  ),

  // Small L x4
  makeShape(
    'small-l-bl',
    'Küçük L (Sol Alt)',
    [
      [1, 0],
      [1, 1],
    ],
    'orange'
  ),
  makeShape(
    'small-l-br',
    'Küçük L (Sağ Alt)',
    [
      [0, 1],
      [1, 1],
    ],
    'orange'
  ),
  makeShape(
    'small-l-tl',
    'Küçük L (Sol Üst)',
    [
      [1, 1],
      [1, 0],
    ],
    'orange'
  ),
  makeShape(
    'small-l-tr',
    'Küçük L (Sağ Üst)',
    [
      [1, 1],
      [0, 1],
    ],
    'orange'
  ),

  // Big L x4
  makeShape(
    'big-l-bl',
    'Büyük L (Sol Alt)',
    [
      [1, 0, 0],
      [1, 0, 0],
      [1, 1, 1],
    ],
    'rose'
  ),
  makeShape(
    'big-l-br',
    'Büyük L (Sağ Alt)',
    [
      [0, 0, 1],
      [0, 0, 1],
      [1, 1, 1],
    ],
    'rose'
  ),
  makeShape(
    'big-l-tl',
    'Büyük L (Sol Üst)',
    [
      [1, 1, 1],
      [1, 0, 0],
      [1, 0, 0],
    ],
    'rose'
  ),
  makeShape(
    'big-l-tr',
    'Büyük L (Sağ Üst)',
    [
      [1, 1, 1],
      [0, 0, 1],
      [0, 0, 1],
    ],
    'rose'
  ),

  // T x4
  makeShape(
    't-down',
    'T (Aşağı)',
    [
      [1, 1, 1],
      [0, 1, 0],
    ],
    'violet'
  ),
  makeShape(
    't-up',
    'T (Yukarı)',
    [
      [0, 1, 0],
      [1, 1, 1],
    ],
    'violet'
  ),
  makeShape(
    't-right',
    'T (Sağ)',
    [
      [1, 0],
      [1, 1],
      [1, 0],
    ],
    'violet'
  ),
  makeShape(
    't-left',
    'T (Sol)',
    [
      [0, 1],
      [1, 1],
      [0, 1],
    ],
    'violet'
  ),

  // Z / S x4
  makeShape(
    'z-horiz',
    'Z Yatay',
    [
      [1, 1, 0],
      [0, 1, 1],
    ],
    'emerald'
  ),
  makeShape(
    's-horiz',
    'S Yatay',
    [
      [0, 1, 1],
      [1, 1, 0],
    ],
    'cyan'
  ),
  makeShape(
    'z-vert',
    'Z Dikey',
    [
      [0, 1],
      [1, 1],
      [1, 0],
    ],
    'emerald'
  ),
  makeShape(
    's-vert',
    'S Dikey',
    [
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    'cyan'
  ),

  // Diagonals (2 & 3)
  makeShape(
    'diag-2-main',
    'Çapraz 2 (Sol)',
    [
      [1, 0],
      [0, 1],
    ],
    'blue'
  ),
  makeShape(
    'diag-2-anti',
    'Çapraz 2 (Sağ)',
    [
      [0, 1],
      [1, 0],
    ],
    'blue'
  ),
  makeShape(
    'diag-3-main',
    'Çapraz 3 (Sol)',
    [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ],
    'amber'
  ),
  makeShape(
    'diag-3-anti',
    'Çapraz 3 (Sağ)',
    [
      [0, 0, 1],
      [0, 1, 0],
      [1, 0, 0],
    ],
    'amber'
  ),
];

export function cloneGrid(grid: GridMatrix): GridMatrix {
  return grid.map((row) => [...row]);
}

export function createEmptyGrid(): GridMatrix {
  return Array.from({ length: GRID_SIZE }, () =>
    Array.from({ length: GRID_SIZE }, () => null)
  );
}

const ASCII_COLOR_MAP: Record<string, BlockColor> = {
  E: 'emerald',
  C: 'cyan',
  A: 'amber',
  R: 'rose',
  V: 'violet',
  O: 'orange',
  B: 'blue',
};

interface AdventureTemplate {
  title: string;
  pattern: string[];
}

const ADVENTURE_TEMPLATES: AdventureTemplate[] = [
  {
    title: 'Başlangıç Adası',
    pattern: [
      '........',
      '.E....C.',
      '..E..C..',
      '...AA...',
      '...AA...',
      '..B..R..',
      '.B....R.',
      '........',
    ],
  },
  {
    title: 'Turkuaz Köprü',
    pattern: [
      'C......C',
      '.C....C.',
      '..B..B..',
      '........',
      '........',
      '..E..E..',
      '.O....O.',
      'O......O',
    ],
  },
  {
    title: 'Elmas Çerçeve',
    pattern: [
      '...VV...',
      '..V..V..',
      '.C....C.',
      'R......R',
      'R......R',
      '.C....C.',
      '..A..A..',
      '...AA...',
    ],
  },
  {
    title: 'Zümrüt Labirent',
    pattern: [
      'EE....CC',
      'E......C',
      '..O..O..',
      '........',
      '........',
      '..B..B..',
      'R......V',
      'RR....VV',
    ],
  },
  {
    title: 'İkiz Kuleler',
    pattern: [
      '.AA..BB.',
      '.A....B.',
      '.A....B.',
      '........',
      '........',
      '.E....R.',
      '.E....R.',
      '.EE..RR.',
    ],
  },
  {
    title: 'Dama Tahtası',
    pattern: [
      '........',
      '.C.E.C..',
      '..A.V.A.',
      '.R.O.R..',
      '..B.C.B.',
      '.V.A.V..',
      '..E.R.E.',
      '........',
    ],
  },
  {
    title: 'Kale Surları',
    pattern: [
      'RR....RR',
      'R......R',
      '..VVVV..',
      '........',
      '........',
      '..CCCC..',
      'O......O',
      'OO....OO',
    ],
  },
  {
    title: 'Kozmik Çark',
    pattern: [
      '..BB....',
      '...B..AA',
      '....A...',
      'OO....EE',
      'EE....OO',
      '...V....',
      'CC..V...',
      '....CC..',
    ],
  },
  {
    title: 'Çifte Kemer',
    pattern: [
      '.EEEEEE.',
      'E......E',
      '..B..B..',
      '........',
      '........',
      '..O..O..',
      'R......R',
      '.RRRRRR.',
    ],
  },
  {
    title: 'Kristal Zirve',
    pattern: [
      'V..AA..V',
      '.V....V.',
      '..C..C..',
      '...RR...',
      '...BB...',
      '..E..E..',
      '.O....O.',
      'O..AA..O',
    ],
  },
  {
    title: 'Kuzey Yıldızı',
    pattern: [
      '...CC...',
      '..C..C..',
      '.B....B.',
      'AA....AA',
      'AA....AA',
      '.R....R.',
      '..E..E..',
      '...OO...',
    ],
  },
  {
    title: 'Göktaşı Kuşağı',
    pattern: [
      'VV....CC',
      '.V....C.',
      '..O..E..',
      '........',
      '........',
      '..E..O..',
      '.R....B.',
      'RR....BB',
    ],
  },
  {
    title: 'Altın Piramit',
    pattern: [
      '...AA...',
      '..A..A..',
      '.B....B.',
      'E......E',
      '........',
      '.C....C.',
      '..O..O..',
      'RR....RR',
    ],
  },
  {
    title: 'Nebula Geçidi',
    pattern: [
      'B..VV..B',
      '.B....B.',
      '..E..E..',
      '.C....C.',
      '.O....O.',
      '..R..R..',
      '.A....A.',
      'A..VV..A',
    ],
  },
  {
    title: 'Sonsuzluk Tacı',
    pattern: [
      '.CC..CC.',
      'C..AA..C',
      '.V....V.',
      '..B..B..',
      '..E..E..',
      '.O....O.',
      'R..AA..R',
      '.RR..RR.',
    ],
  },
];

export const ADVENTURE_TEMPLATE_COUNT = ADVENTURE_TEMPLATES.length;

function rotateColor(color: BlockColor, offset: number): BlockColor {
  const idx = ALL_COLORS.indexOf(color);
  return ALL_COLORS[(idx + offset) % ALL_COLORS.length];
}

export function createAdventureGrid(level: number): AdventureLevel {
  const safeLevel = Number.isFinite(level) ? Math.max(1, Math.floor(level)) : 1;
  const templateIndex = (safeLevel - 1) % ADVENTURE_TEMPLATES.length;
  const cycleOffset = Math.floor((safeLevel - 1) / ADVENTURE_TEMPLATES.length);
  const template = ADVENTURE_TEMPLATES[templateIndex];

  const grid = createEmptyGrid();
  for (let r = 0; r < GRID_SIZE; r += 1) {
    const rowStr = template.pattern[r];
    for (let c = 0; c < GRID_SIZE; c += 1) {
      const ch = rowStr[c];
      const mapped = ASCII_COLOR_MAP[ch];
      if (mapped) {
        const targetR = cycleOffset % 2 === 1 ? GRID_SIZE - 1 - r : r;
        grid[targetR][c] = cycleOffset > 0 ? rotateColor(mapped, cycleOffset) : mapped;
      }
    }
  }

  return {
    grid,
    targetScore: 300 + (safeLevel - 1) * 200,
    targetLines: 3 + Math.floor((safeLevel - 1) * 1.4),
    title: `${safeLevel}. ${template.title}`,
  };
}

export function rotateShapeMatrix(matrix: ShapeMatrix): ShapeMatrix {
  if (matrix.length === 0 || matrix[0].length === 0) {
    return [];
  }
  const rows = matrix.length;
  const cols = matrix[0].length;
  const rotated: ShapeMatrix = Array.from({ length: cols }, () =>
    Array.from({ length: rows }, () => 0)
  );

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      rotated[c][rows - 1 - r] = matrix[r][c];
    }
  }
  return rotated;
}

export function canPlaceShape(
  grid: GridMatrix,
  matrix: ShapeMatrix,
  row: number,
  col: number
): boolean {
  if (matrix.length === 0 || matrix[0].length === 0) {
    return false;
  }
  for (let r = 0; r < matrix.length; r += 1) {
    for (let c = 0; c < matrix[r].length; c += 1) {
      if (matrix[r][c] === 1) {
        const targetRow = row + r;
        const targetCol = col + c;
        if (
          targetRow < 0 ||
          targetRow >= GRID_SIZE ||
          targetCol < 0 ||
          targetCol >= GRID_SIZE
        ) {
          return false;
        }
        if (grid[targetRow][targetCol] !== null) {
          return false;
        }
      }
    }
  }
  return true;
}

export function canPlaceAnywhere(grid: GridMatrix, matrix: ShapeMatrix): boolean {
  if (matrix.length === 0 || matrix[0].length === 0) {
    return false;
  }
  const maxRow = GRID_SIZE - matrix.length;
  const maxCol = GRID_SIZE - matrix[0].length;

  for (let r = 0; r <= maxRow; r += 1) {
    for (let c = 0; c <= maxCol; c += 1) {
      if (canPlaceShape(grid, matrix, r, c)) {
        return true;
      }
    }
  }
  return false;
}

export function findPotentialClears(
  grid: GridMatrix,
  matrix: ShapeMatrix,
  row: number,
  col: number
): PotentialClears {
  if (!canPlaceShape(grid, matrix, row, col)) {
    return { rows: [], cols: [] };
  }

  const simulated = cloneGrid(grid);
  for (let r = 0; r < matrix.length; r += 1) {
    for (let c = 0; c < matrix[r].length; c += 1) {
      if (matrix[r][c] === 1) {
        simulated[row + r][col + c] = 'emerald';
      }
    }
  }

  const rows: number[] = [];
  const cols: number[] = [];

  for (let r = 0; r < GRID_SIZE; r += 1) {
    if (simulated[r].every((cell) => cell !== null)) {
      rows.push(r);
    }
  }

  for (let c = 0; c < GRID_SIZE; c += 1) {
    let fullCol = true;
    for (let r = 0; r < GRID_SIZE; r += 1) {
      if (simulated[r][c] === null) {
        fullCol = false;
        break;
      }
    }
    if (fullCol) {
      cols.push(c);
    }
  }

  return { rows, cols };
}

export function placeAndEvaluate(
  grid: GridMatrix,
  shape: BlockShape,
  row: number,
  col: number,
  currentCombo: number
): PlaceAndEvaluateResult {
  if (!canPlaceShape(grid, shape.matrix, row, col)) {
    return {
      nextGrid: cloneGrid(grid),
      clearedRows: [],
      clearedCols: [],
      totalLinesCleared: 0,
      newCombo: currentCombo,
      pointsEarned: 0,
      isAllClear: false,
      clearedCells: [],
    };
  }

  const nextGrid = cloneGrid(grid);
  for (let r = 0; r < shape.matrix.length; r += 1) {
    for (let c = 0; c < shape.matrix[r].length; c += 1) {
      if (shape.matrix[r][c] === 1) {
        nextGrid[row + r][col + c] = shape.color;
      }
    }
  }

  // Evaluate BOTH full rows and full columns simultaneously before mutating cells
  const clearedRows: number[] = [];
  const clearedCols: number[] = [];

  for (let r = 0; r < GRID_SIZE; r += 1) {
    if (nextGrid[r].every((cell) => cell !== null)) {
      clearedRows.push(r);
    }
  }

  for (let c = 0; c < GRID_SIZE; c += 1) {
    let isFullCol = true;
    for (let r = 0; r < GRID_SIZE; r += 1) {
      if (nextGrid[r][c] === null) {
        isFullCol = false;
        break;
      }
    }
    if (isFullCol) {
      clearedCols.push(c);
    }
  }

  const clearedRowSet = new Set(clearedRows);
  const clearedColSet = new Set(clearedCols);
  const clearedCells: ClearedCellInfo[] = [];

  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      if (clearedRowSet.has(r) || clearedColSet.has(c)) {
        const cellColor = nextGrid[r][c];
        if (cellColor !== null) {
          clearedCells.push({ row: r, col: c, color: cellColor });
        }
        nextGrid[r][c] = null;
      }
    }
  }

  const totalLinesCleared = clearedRows.length + clearedCols.length;
  const newCombo = totalLinesCleared > 0 ? currentCombo + 1 : 0;

  let isAllClear = true;
  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      if (nextGrid[r][c] !== null) {
        isAllClear = false;
        break;
      }
    }
    if (!isAllClear) break;
  }

  const linesClearedBonus =
    totalLinesCleared > 0
      ? totalLinesCleared * 100 + (totalLinesCleared - 1) * 50
      : 0;
  const comboMultiplier = totalLinesCleared > 0 ? Math.max(1, newCombo) : 1;
  const allClearBonus = isAllClear ? 300 : 0;
  const pointsEarned =
    shape.cellCount * 10 + linesClearedBonus * comboMultiplier + allClearBonus;

  return {
    nextGrid,
    clearedRows,
    clearedCols,
    totalLinesCleared,
    newCombo,
    pointsEarned,
    isAllClear,
    clearedCells,
  };
}

export function applyBomb3x3(
  grid: GridMatrix,
  centerRow: number,
  centerCol: number
): BombApplyResult {
  const nextGrid = cloneGrid(grid);
  const clearedCells: ClearedCellInfo[] = [];

  for (let dr = -1; dr <= 1; dr += 1) {
    for (let dc = -1; dc <= 1; dc += 1) {
      const r = centerRow + dr;
      const c = centerCol + dc;
      if (r >= 0 && r < GRID_SIZE && c >= 0 && c < GRID_SIZE) {
        const existing = nextGrid[r][c];
        if (existing !== null) {
          clearedCells.push({ row: r, col: c, color: existing });
          nextGrid[r][c] = null;
        }
      }
    }
  }

  return {
    nextGrid,
    clearedCount: clearedCells.length,
    clearedCells,
  };
}

export function calculateOccupancyPct(grid: GridMatrix): number {
  let filled = 0;
  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      if (grid[r][c] !== null) {
        filled += 1;
      }
    }
  }
  return Math.round((filled / (GRID_SIZE * GRID_SIZE)) * 100);
}

let pieceUidCounter = 0;

function nextPieceUid(shapeId: string): string {
  pieceUidCounter += 1;
  return `piece-${shapeId}-${Date.now().toString(36)}-${pieceUidCounter}`;
}

function pickWeightedShape(
  pool: BlockShape[],
  occupancyPct: number,
  excludeIds: Set<string>
): BlockShape {
  const filtered = pool.filter((s) => !excludeIds.has(s.id));
  const candidates = filtered.length > 0 ? filtered : pool;

  const weights = candidates.map((shape) => {
    if (occupancyPct >= 65) {
      if (shape.cellCount <= 2) return 5;
      if (shape.cellCount <= 4) return 3;
      return 1;
    }
    if (occupancyPct >= 40) {
      if (shape.cellCount <= 4) return 4;
      return 2;
    }
    // Low occupancy: balanced distribution, slightly rarer 1x1 & 3x3
    if (shape.id === '1x1') return 1.5;
    if (shape.id === '3x3') return 1.5;
    return 3;
  });

  const totalWeight = weights.reduce((acc, w) => acc + w, 0);
  let roll = Math.random() * totalWeight;
  for (let i = 0; i < candidates.length; i += 1) {
    roll -= weights[i];
    if (roll <= 0) {
      return candidates[i];
    }
  }
  return candidates[candidates.length - 1];
}

function pickDistinctColor(usedColors: Set<BlockColor>, fallback: BlockColor): BlockColor {
  const available = ALL_COLORS.filter((color) => !usedColors.has(color));
  const source = available.length > 0 ? available : ALL_COLORS;
  if (source.length === 0) return fallback;
  return source[Math.floor(Math.random() * source.length)];
}

export function generateTray(grid: GridMatrix): TrayPiece[] {
  const occupancyPct = calculateOccupancyPct(grid);
  const placeableShapes = BLOCK_SHAPES.filter((shape) =>
    canPlaceAnywhere(grid, shape.matrix)
  );

  const chosenIds = new Set<string>();
  const usedColors = new Set<BlockColor>();
  const pieces: TrayPiece[] = [];

  for (let slot = 0; slot < 3; slot += 1) {
    // Guarantee slot 0 is placeable if any shape fits on the current grid
    const pool =
      slot === 0 && placeableShapes.length > 0 ? placeableShapes : BLOCK_SHAPES;
    const baseShape = pickWeightedShape(pool, occupancyPct, chosenIds);
    chosenIds.add(baseShape.id);

    const color = pickDistinctColor(usedColors, baseShape.color);
    usedColors.add(color);

    const clonedMatrix = baseShape.matrix.map((row) => [...row]);
    pieces.push({
      uid: nextPieceUid(baseShape.id),
      shape: {
        ...baseShape,
        matrix: clonedMatrix,
        color,
      },
      used: false,
    });
  }

  return pieces;
}
