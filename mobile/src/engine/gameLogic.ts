export type BlockColor =
  | 'emerald'
  | 'cyan'
  | 'amber'
  | 'rose'
  | 'violet'
  | 'orange'
  | 'blue';

export type CellValue = BlockColor | null;
export type GridMatrix = CellValue[][];
export type ShapeMatrix = number[][];

export interface BlockShape {
  id: string;
  name: string;
  matrix: ShapeMatrix;
  color: BlockColor;
  cellCount: number;
}

export interface TrayPiece {
  uid: string;
  shape: BlockShape;
  used: boolean;
}

export interface PowerUpCounts {
  bomb: number;
  rotate: number;
  refresh: number;
}

export const GRID_SIZE = 8;

export const COLOR_PALETTE: Record<
  BlockColor,
  { name: string; hex: string; lightHex: string; darkHex: string; glowHex: string }
> = {
  emerald: {
    name: 'Zümrüt',
    hex: '#10b981',
    lightHex: '#6ee7b7',
    darkHex: '#059669',
    glowHex: 'rgba(16, 185, 129, 0.45)',
  },
  cyan: {
    name: 'Turkuaz',
    hex: '#06b6d4',
    lightHex: '#67e8f9',
    darkHex: '#0891b2',
    glowHex: 'rgba(6, 182, 212, 0.45)',
  },
  amber: {
    name: 'Kehribar',
    hex: '#f59e0b',
    lightHex: '#fde047',
    darkHex: '#d97706',
    glowHex: 'rgba(245, 158, 11, 0.45)',
  },
  rose: {
    name: 'Yakut',
    hex: '#f43f5e',
    lightHex: '#fda4af',
    darkHex: '#e11d48',
    glowHex: 'rgba(244, 63, 94, 0.45)',
  },
  violet: {
    name: 'Ametist',
    hex: '#8b5cf6',
    lightHex: '#c4b5fd',
    darkHex: '#6d28d9',
    glowHex: 'rgba(139, 92, 246, 0.45)',
  },
  orange: {
    name: 'Mercan',
    hex: '#f97316',
    lightHex: '#fdba74',
    darkHex: '#ea580c',
    glowHex: 'rgba(249, 115, 22, 0.45)',
  },
  blue: {
    name: 'Safir',
    hex: '#3b82f6',
    lightHex: '#93c5fd',
    darkHex: '#2563eb',
    glowHex: 'rgba(59, 130, 246, 0.45)',
  },
};

function countCells(matrix: ShapeMatrix): number {
  let count = 0;
  for (const row of matrix) {
    for (const v of row) {
      if (v === 1) count++;
    }
  }
  return count;
}

function makeShape(id: string, name: string, matrix: ShapeMatrix, color: BlockColor): BlockShape {
  return { id, name, matrix, color, cellCount: countCells(matrix) };
}

export const BLOCK_SHAPES: BlockShape[] = [
  makeShape('dot-1', '1x1', [[1]], 'cyan'),
  makeShape('line-2h', '1x2', [[1, 1]], 'emerald'),
  makeShape('line-2v', '2x1', [[1], [1]], 'emerald'),
  makeShape('line-3h', '1x3', [[1, 1, 1]], 'amber'),
  makeShape('line-3v', '3x1', [[1], [1], [1]], 'amber'),
  makeShape('line-4h', '1x4', [[1, 1, 1, 1]], 'blue'),
  makeShape('line-4v', '4x1', [[1], [1], [1], [1]], 'blue'),
  makeShape('line-5h', '1x5', [[1, 1, 1, 1, 1]], 'rose'),
  makeShape('line-5v', '5x1', [[1], [1], [1], [1], [1]], 'rose'),
  makeShape('sq-2x2', '2x2', [[1, 1], [1, 1]], 'violet'),
  makeShape('sq-3x3', '3x3', [[1, 1, 1], [1, 1, 1], [1, 1, 1]], 'orange'),
  makeShape('rect-2x3', '2x3', [[1, 1, 1], [1, 1, 1]], 'cyan'),
  makeShape('rect-3x2', '3x2', [[1, 1], [1, 1], [1, 1]], 'cyan'),

  // Small L (4 orientations)
  makeShape('sl-1', 'Küçük L', [[1, 0], [1, 1]], 'emerald'),
  makeShape('sl-2', 'Küçük L', [[1, 1], [1, 0]], 'emerald'),
  makeShape('sl-3', 'Küçük L', [[1, 1], [0, 1]], 'emerald'),
  makeShape('sl-4', 'Küçük L', [[0, 1], [1, 1]], 'emerald'),

  // Big L (4 orientations)
  makeShape('bl-1', 'Büyük L', [[1, 0, 0], [1, 0, 0], [1, 1, 1]], 'orange'),
  makeShape('bl-2', 'Büyük L', [[1, 1, 1], [1, 0, 0], [1, 0, 0]], 'orange'),
  makeShape('bl-3', 'Büyük L', [[1, 1, 1], [0, 0, 1], [0, 0, 1]], 'orange'),
  makeShape('bl-4', 'Büyük L', [[0, 0, 1], [0, 0, 1], [1, 1, 1]], 'orange'),

  // T shapes (4 orientations)
  makeShape('t-1', 'T Blok', [[1, 1, 1], [0, 1, 0]], 'violet'),
  makeShape('t-2', 'T Blok', [[0, 1], [1, 1], [0, 1]], 'violet'),
  makeShape('t-3', 'T Blok', [[0, 1, 0], [1, 1, 1]], 'violet'),
  makeShape('t-4', 'T Blok', [[1, 0], [1, 1], [1, 0]], 'violet'),

  // Z / S shapes (4 orientations)
  makeShape('z-1', 'Z Blok', [[1, 1, 0], [0, 1, 1]], 'rose'),
  makeShape('z-2', 'Z Blok', [[0, 1], [1, 1], [1, 0]], 'rose'),
  makeShape('s-1', 'S Blok', [[0, 1, 1], [1, 1, 0]], 'amber'),
  makeShape('s-2', 'S Blok', [[1, 0], [1, 1], [0, 1]], 'amber'),

  // Diagonals
  makeShape('diag-2a', 'Çapraz 2 (Sol)', [[1, 0], [0, 1]], 'blue'),
  makeShape('diag-2b', 'Çapraz 2 (Sağ)', [[0, 1], [1, 0]], 'blue'),
  makeShape('diag-3', 'Çapraz 3 (Sol)', [[1, 0, 0], [0, 1, 0], [0, 0, 1]], 'amber'),
  makeShape('diag-3b', 'Çapraz 3 (Sağ)', [[0, 0, 1], [0, 1, 0], [1, 0, 0]], 'amber'),
];

const ALL_COLORS = Object.keys(COLOR_PALETTE) as BlockColor[];

const ASCII_COLOR_MAP: Record<string, BlockColor> = {
  E: 'emerald',
  C: 'cyan',
  A: 'amber',
  R: 'rose',
  V: 'violet',
  O: 'orange',
  B: 'blue',
};

const ADVENTURE_TEMPLATES: Array<{ title: string; pattern: string[] }> = [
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

function rotateColor(color: BlockColor, offset: number): BlockColor {
  const idx = ALL_COLORS.indexOf(color);
  return ALL_COLORS[(idx + offset) % ALL_COLORS.length];
}

export function createEmptyGrid(): GridMatrix {
  return Array.from({ length: GRID_SIZE }, () =>
    Array.from({ length: GRID_SIZE }, () => null)
  );
}

export function cloneGrid(grid: GridMatrix): GridMatrix {
  return grid.map((row) => [...row]);
}

export function createAdventureGrid(level: number): {
  grid: GridMatrix;
  targetScore: number;
  targetLines: number;
  title: string;
} {
  const safeLevel = Number.isFinite(level) ? Math.max(1, Math.floor(level)) : 1;
  const templateIndex = (safeLevel - 1) % ADVENTURE_TEMPLATES.length;
  const cycleOffset = Math.floor((safeLevel - 1) / ADVENTURE_TEMPLATES.length);
  const template = ADVENTURE_TEMPLATES[templateIndex];

  const grid = createEmptyGrid();
  for (let r = 0; r < GRID_SIZE; r += 1) {
    const rowStr = template.pattern[r];
    for (let c = 0; c < GRID_SIZE; c += 1) {
      const mapped = ASCII_COLOR_MAP[rowStr[c]];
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
  const rows = matrix.length;
  const cols = matrix[0]?.length ?? 0;
  const rotated: ShapeMatrix = Array.from({ length: cols }, () =>
    Array.from({ length: rows }, () => 0)
  );
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      rotated[c][rows - 1 - r] = matrix[r][c];
    }
  }
  return rotated;
}

export function canPlaceShape(
  grid: GridMatrix,
  matrix: ShapeMatrix,
  startRow: number,
  startCol: number
): boolean {
  const rows = matrix.length;
  const cols = matrix[0]?.length ?? 0;
  if (rows === 0 || cols === 0) return false;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (matrix[r][c] !== 1) continue;
      const targetRow = startRow + r;
      const targetCol = startCol + c;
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
  return true;
}

export function canPlaceAnywhere(grid: GridMatrix, matrix: ShapeMatrix): boolean {
  const rows = matrix.length;
  const cols = matrix[0]?.length ?? 0;
  if (rows === 0 || cols === 0) return false;
  for (let r = 0; r <= GRID_SIZE - rows; r++) {
    for (let c = 0; c <= GRID_SIZE - cols; c++) {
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
  startRow: number,
  startCol: number
): { fullRows: number[]; fullCols: number[] } {
  if (!canPlaceShape(grid, matrix, startRow, startCol)) {
    return { fullRows: [], fullCols: [] };
  }

  const simulated = cloneGrid(grid);
  for (let r = 0; r < matrix.length; r++) {
    for (let c = 0; c < matrix[0].length; c++) {
      if (matrix[r][c] === 1) {
        simulated[startRow + r][startCol + c] = 'cyan';
      }
    }
  }

  const fullRows: number[] = [];
  const fullCols: number[] = [];

  for (let r = 0; r < GRID_SIZE; r++) {
    if (simulated[r].every((cell) => cell !== null)) {
      fullRows.push(r);
    }
  }

  for (let c = 0; c < GRID_SIZE; c++) {
    let colFull = true;
    for (let r = 0; r < GRID_SIZE; r++) {
      if (simulated[r][c] === null) {
        colFull = false;
        break;
      }
    }
    if (colFull) fullCols.push(c);
  }

  return { fullRows, fullCols };
}

export function placeAndEvaluate(
  grid: GridMatrix,
  shape: BlockShape,
  startRow: number,
  startCol: number,
  currentCombo: number
): {
  nextGrid: GridMatrix;
  clearedRows: number[];
  clearedCols: number[];
  linesCleared: number;
  nextCombo: number;
  pointsEarned: number;
  allCleared: boolean;
  clearedCellDetails: Array<{ row: number; col: number; color: BlockColor }>;
} {
  if (!canPlaceShape(grid, shape.matrix, startRow, startCol)) {
    return {
      nextGrid: cloneGrid(grid),
      clearedRows: [],
      clearedCols: [],
      linesCleared: 0,
      nextCombo: currentCombo,
      pointsEarned: 0,
      allCleared: false,
      clearedCellDetails: [],
    };
  }
  const nextGrid = cloneGrid(grid);
  for (let r = 0; r < shape.matrix.length; r++) {
    for (let c = 0; c < shape.matrix[0].length; c++) {
      if (shape.matrix[r][c] === 1) {
        nextGrid[startRow + r][startCol + c] = shape.color;
      }
    }
  }

  // Evaluate both rows AND columns BEFORE clearing any cell
  const clearedRows: number[] = [];
  const clearedCols: number[] = [];

  for (let r = 0; r < GRID_SIZE; r++) {
    if (nextGrid[r].every((cell) => cell !== null)) {
      clearedRows.push(r);
    }
  }

  for (let c = 0; c < GRID_SIZE; c++) {
    let allFilled = true;
    for (let r = 0; r < GRID_SIZE; r++) {
      if (nextGrid[r][c] === null) {
        allFilled = false;
        break;
      }
    }
    if (allFilled) clearedCols.push(c);
  }

  const clearedRowSet = new Set(clearedRows);
  const clearedColSet = new Set(clearedCols);
  const clearedCellDetails: Array<{ row: number; col: number; color: BlockColor }> = [];

  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (clearedRowSet.has(r) || clearedColSet.has(c)) {
        const existing = nextGrid[r][c];
        if (existing !== null) {
          clearedCellDetails.push({ row: r, col: c, color: existing });
        }
        nextGrid[r][c] = null;
      }
    }
  }

  const linesCleared = clearedRows.length + clearedCols.length;
  const nextCombo = linesCleared > 0 ? currentCombo + 1 : 0;

  const allCleared = nextGrid.every((row) => row.every((cell) => cell === null));

  const basePlacementPoints = shape.cellCount * 10;
  const lineClearBase =
    linesCleared > 0 ? linesCleared * 100 + (linesCleared - 1) * 50 : 0;
  const comboMultiplier = linesCleared > 0 ? Math.max(1, nextCombo) : 1;
  const allClearBonus = allCleared ? 300 : 0;
  const pointsEarned =
    basePlacementPoints + lineClearBase * comboMultiplier + allClearBonus;

  return {
    nextGrid,
    clearedRows,
    clearedCols,
    linesCleared,
    nextCombo,
    pointsEarned,
    allCleared,
    clearedCellDetails,
  };
}

export function applyBomb3x3(
  grid: GridMatrix,
  centerRow: number,
  centerCol: number
): {
  nextGrid: GridMatrix;
  clearedCells: number;
  clearedCoords: Array<{ row: number; col: number; color: BlockColor }>;
} {
  const nextGrid = cloneGrid(grid);
  let clearedCells = 0;
  const clearedCoords: Array<{ row: number; col: number; color: BlockColor }> = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      const r = centerRow + dr;
      const c = centerCol + dc;
      if (r >= 0 && r < GRID_SIZE && c >= 0 && c < GRID_SIZE && nextGrid[r][c] !== null) {
        const color = nextGrid[r][c];
        if (color !== null) {
          clearedCoords.push({ row: r, col: c, color });
        }
        nextGrid[r][c] = null;
        clearedCells++;
      }
    }
  }
  return { nextGrid, clearedCells, clearedCoords };
}

export function calculateOccupancyPct(grid: GridMatrix): number {
  let filled = 0;
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (grid[r][c] !== null) filled++;
    }
  }
  return Math.round((filled / (GRID_SIZE * GRID_SIZE)) * 100);
}

let uidCounter = 0;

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
    if (shape.cellCount === 1 || shape.cellCount === 9) return 1.5;
    return 3;
  });

  const totalWeight = weights.reduce((acc, w) => acc + w, 0);
  let roll = Math.random() * totalWeight;
  for (let i = 0; i < candidates.length; i++) {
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
  const placeable = BLOCK_SHAPES.filter((s) => canPlaceAnywhere(grid, s.matrix));

  const chosenIds = new Set<string>();
  const usedColors = new Set<BlockColor>();
  const picked: BlockShape[] = [];

  for (let slot = 0; slot < 3; slot++) {
    const pool = slot === 0 && placeable.length > 0 ? placeable : BLOCK_SHAPES;
    const baseShape = pickWeightedShape(pool, occupancyPct, chosenIds);
    chosenIds.add(baseShape.id);

    const color = pickDistinctColor(usedColors, baseShape.color);
    usedColors.add(color);

    picked.push({
      ...baseShape,
      matrix: baseShape.matrix.map((row) => [...row]),
      color,
    });
  }

  return picked.map((shape) => {
    uidCounter += 1;
    return {
      uid: `piece_${Date.now()}_${uidCounter}`,
      shape,
      used: false,
    };
  });
}
