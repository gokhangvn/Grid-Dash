export type BlockColor = 'emerald' | 'cyan' | 'amber' | 'rose' | 'violet' | 'orange' | 'blue';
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

export type GameMode = 'classic' | 'adventure';

export interface PowerUpCounts {
  bomb: number;
  rotate: number;
  refresh: number;
}

export interface SqlLogEntry {
  id: number;
  timestamp: string;
  sql: string;
  durationMs: number;
  rowsAffected: number;
}

export interface LeaderboardRow {
  id: number;
  mode: GameMode;
  score: number;
  max_combo: number;
  lines_cleared: number;
  level_reached: number;
  played_at: string;
}

export interface ConsentPreferences {
  kvkkAccepted: boolean;
  explicitConsentTelemetry: boolean;
  explicitConsentPersonalization: boolean;
  consentTimestamp: string | null;
  policyVersion: string;
}

export interface GameTelemetryEvent {
  score: number;
  highScore: number;
  combo: number;
  maxCombo: number;
  linesCleared: number;
  occupancyPct: number;
  movesCount: number;
  mode: GameMode;
  level: number;
  levelTarget: number;
  clearEfficiency: number;
  lang?: string;
}

export interface ColorPaletteEntry {
  name: string;
  hex: string;
  lightHex: string;
  darkHex: string;
  className: string;
}

export interface AdventureLevel {
  grid: GridMatrix;
  targetScore: number;
  targetLines: number;
  title: string;
}

export interface PotentialClears {
  rows: number[];
  cols: number[];
}

export interface ClearedCellInfo {
  row: number;
  col: number;
  color: BlockColor;
}

export interface PlaceAndEvaluateResult {
  nextGrid: GridMatrix;
  clearedRows: number[];
  clearedCols: number[];
  totalLinesCleared: number;
  newCombo: number;
  pointsEarned: number;
  isAllClear: boolean;
  clearedCells: ClearedCellInfo[];
}

export interface BombApplyResult {
  nextGrid: GridMatrix;
  clearedCount: number;
  clearedCells: ClearedCellInfo[];
}

export interface AggregateStats {
  totalGames: number;
  bestScore: number;
  bestClassicScore: number;
  bestAdventureScore: number;
  totalLinesCleared: number;
  highestCombo: number;
  highestLevel: number;
}

export type AdPlacementType = 'banner' | 'interstitial' | 'rewarded';
export type AdMobRewardType = 'bomb' | 'rotate' | 'refresh' | 'continue';

export interface AdMobAdUnits {
  appId: string;
  banner: string;
  interstitial: string;
  rewarded: string;
}

export interface MonetizationConfig {
  provider: 'google-admob';
  subscriptionsEnabled: false;
  futureSubscriptionHooksReady: true;
  bannerEnabled: boolean;
  interstitialEveryNGames: number;
  rewardedEnabled: boolean;
  testAdUnits: AdMobAdUnits;
}

export interface AdRequestResult {
  shown: boolean;
  placement: AdPlacementType;
  adUnitId: string;
  personalized: boolean;
  rewardGranted: boolean;
  rewardType?: AdMobRewardType;
  reason?: string;
}

export interface SubscriptionFutureHook {
  isSubscribed: () => boolean;
  getTier: () => 'free';
  supportsAdRemoval: () => boolean;
}

export interface AdventureState {
  currentLevel: number;
  bestLevelReached: number;
  totalStars: number;
  cumulativeScore: number;
  updatedAt: string;
}

export interface ActiveGameSession {
  mode: GameMode;
  level: number;
  grid: GridMatrix;
  tray: TrayPiece[];
  score: number;
  adventureTotalScore: number;
  combo: number;
  maxCombo: number;
  linesCleared: number;
  totalLinesRun: number;
  movesCount: number;
  powerUps: PowerUpCounts;
  reviveUsedThisRun: boolean;
  updatedAt: string;
}
