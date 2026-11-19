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
  makeShape('diag-2a', 'Çapraz 2', [[1, 0], [0, 1]], 'blue'),
  makeShape('diag-2b', 'Çapraz 2', [[0, 1], [1, 0]], 'blue'),
  makeShape('diag-3', 'Çapraz 3', [[1, 0, 0], [0, 1, 0], [0, 0, 1]], 'cyan'),
];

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
  const safeLevel = Math.max(1, Math.floor(level));
  const grid = createEmptyGrid();
  const colors: BlockColor[] = ['violet', 'cyan', 'emerald', 'amber', 'rose', 'orange', 'blue'];

  const patternType = (safeLevel - 1) % 4;
  if (patternType === 0) {
    // Corner diamond clusters leaving clear row/col opportunities
    const coords = [
      [1, 1], [1, 6], [6, 1], [6, 6],
      [2, 2], [2, 5], [5, 2], [5, 5],
      [3, 3], [4, 4],
    ];
    coords.forEach(([r, c], idx) => {
      grid[r][c] = colors[(safeLevel + idx) % colors.length];
    });
  } else if (patternType === 1) {
    // Almost-full rows/cols waiting for smart clears
    for (let c = 0; c < GRID_SIZE; c++) {
      if (c !== 3 && c !== 4) grid[2][c] = colors[(c + safeLevel) % colors.length];
      if (c !== 1 && c !== 6) grid[5][c] = colors[(c + safeLevel + 2) % colors.length];
    }
  } else if (patternType === 2) {
    // Cross checkerboard islands
    for (let r = 1; r <= 6; r++) {
      for (let c = 1; c <= 6; c++) {
        if ((r + c) % 3 === 0 && r !== 3 && c !== 4) {
          grid[r][c] = colors[(r + c + safeLevel) % colors.length];
        }
      }
    }
  } else {
    // Twin vertical pillars
    for (let r = 1; r <= 6; r++) {
      if (r !== 4) {
        grid[r][1] = colors[(r + safeLevel) % colors.length];
        grid[r][6] = colors[(r + safeLevel + 3) % colors.length];
      }
    }
  }

  const targetLines = Math.min(20, 4 + safeLevel * 2);
  const targetScore = 450 + (safeLevel - 1) * 350;
  const titles = [
    'Zümrüt Başlangıç',
    'Çifte Hat Kapısı',
    'Kristal Kavşağı',
    'Safir Kuleleri',
  ];

  return {
    grid,
    targetScore,
    targetLines,
    title: `Bölüm ${safeLevel}: ${titles[patternType]}`,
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
} {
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

  for (const r of clearedRows) {
    for (let c = 0; c < GRID_SIZE; c++) {
      nextGrid[r][c] = null;
    }
  }
  for (const c of clearedCols) {
    for (let r = 0; r < GRID_SIZE; r++) {
      nextGrid[r][c] = null;
    }
  }

  const linesCleared = clearedRows.length + clearedCols.length;
  const nextCombo = linesCleared > 0 ? currentCombo + 1 : 0;

  let allCleared = false;
  if (linesCleared > 0) {
    allCleared = nextGrid.every((row) => row.every((cell) => cell === null));
  }

  const basePlacementPoints = shape.cellCount * 10;
  const lineClearBase =
    linesCleared === 0
      ? 0
      : linesCleared === 1
      ? 100
      : linesCleared === 2
      ? 260
      : linesCleared === 3
      ? 480
      : linesCleared * 220;
  const comboMultiplier = Math.max(1, nextCombo);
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
  };
}

export function applyBomb3x3(
  grid: GridMatrix,
  centerRow: number,
  centerCol: number
): { nextGrid: GridMatrix; clearedCells: number } {
  const nextGrid = cloneGrid(grid);
  let clearedCells = 0;
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      const r = centerRow + dr;
      const c = centerCol + dc;
      if (r >= 0 && r < GRID_SIZE && c >= 0 && c < GRID_SIZE && nextGrid[r][c] !== null) {
        nextGrid[r][c] = null;
        clearedCells++;
      }
    }
  }
  return { nextGrid, clearedCells };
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

export function generateTray(grid: GridMatrix): TrayPiece[] {
  const placeable = BLOCK_SHAPES.filter((s) => canPlaceAnywhere(grid, s.matrix));
  const pool = placeable.length > 0 ? placeable : BLOCK_SHAPES;

  const picked: BlockShape[] = [];
  // Ensure first piece is guaranteed placeable if any shape fits on current board
  const first = pool[Math.floor(Math.random() * pool.length)];
  picked.push(first);

  for (let i = 1; i < 3; i++) {
    const source = Math.random() < 0.72 && placeable.length > 0 ? placeable : BLOCK_SHAPES;
    const candidate = source[Math.floor(Math.random() * source.length)];
    picked.push(candidate);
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
