import * as SQLite from 'expo-sqlite';
import { MOBILE_LEGAL_VERSION } from '../legal/consentTexts';
import type { GridMatrix, PowerUpCounts, TrayPiece } from '../engine/gameLogic';
import { normalizeMobileLanguage, type MobileLanguage } from '../i18n/translations';

export type GameMode = 'classic' | 'adventure';

export interface MobileLeaderboardRow {
  id: number;
  mode: GameMode;
  score: number;
  max_combo: number;
  lines_cleared: number;
  level_reached: number;
  played_at: string;
}

export interface MobileConsentPreferences {
  kvkkAccepted: boolean;
  explicitConsentTelemetry: boolean;
  explicitConsentPersonalization: boolean;
  consentTimestamp: string | null;
  policyVersion: string;
}

export interface MobileAdventureState {
  currentLevel: number;
  bestLevelReached: number;
  totalStars: number;
  updatedAt: string;
}

export interface MobileAggregateStats {
  totalGames: number;
  bestScore: number;
  bestClassicScore: number;
  bestAdventureScore: number;
  totalLinesCleared: number;
  highestCombo: number;
  highestLevel: number;
}

export interface MobileActiveSession {
  mode: GameMode;
  level: number;
  grid: GridMatrix;
  tray: TrayPiece[];
  score: number;
  combo: number;
  maxCombo: number;
  linesCleared: number;
  movesCount: number;
  powerUps: PowerUpCounts;
  revivedThisRound: boolean;
  updatedAt: string;
}

export interface MobilePlayerAccount {
  playerName: string;
  username: string;
  avatarUri: string | null;
  avatarPreset: string;
  language: MobileLanguage;
}

const DEFAULT_PLAYER_NAME = 'Blok Ustası';
const DB_NAME = 'griddash.db';
const MAX_TELEMETRY_PAYLOAD_CHARS = 4096;
const MAX_AVATAR_DATA_URL_LENGTH = 60000;
const VALID_BLOCK_COLORS = new Set<string>([
  'emerald',
  'cyan',
  'amber',
  'rose',
  'violet',
  'orange',
  'blue',
]);

let dbInstance: SQLite.SQLiteDatabase | null = null;
let initialized = false;

function safeFiniteInt(val: unknown, min: number, max: number, fallback: number): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(num)));
}

function normalizeGameMode(mode: unknown): GameMode {
  return mode === 'adventure' ? 'adventure' : 'classic';
}

export function sanitizeMobileAvatarUri(uri: unknown): string | null {
  if (typeof uri !== 'string') return null;
  const trimmed = uri.trim();
  if (!trimmed || /[\u0000-\u001F\u007F]/.test(trimmed)) {
    return null;
  }
  if (/^data:image\/(?:png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return trimmed.length <= MAX_AVATAR_DATA_URL_LENGTH ? trimmed : null;
  }
  if (trimmed.startsWith('file://')) {
    if (trimmed.length > 1024 || /(?:^|\/)\.\.(?:\/|$)/.test(trimmed)) {
      return null;
    }
    return trimmed;
  }
  if (trimmed.startsWith('https://') && trimmed.length <= 2048) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' && parsed.hostname.length > 0) {
        return trimmed;
      }
    } catch {
      return null;
    }
  }
  return null;
}

function isValidPersistedGrid(grid: unknown): grid is GridMatrix {
  if (!Array.isArray(grid) || grid.length !== 8) return false;
  for (const row of grid) {
    if (!Array.isArray(row) || row.length !== 8) return false;
    for (const cell of row) {
      if (cell !== null && (typeof cell !== 'string' || !VALID_BLOCK_COLORS.has(cell))) {
        return false;
      }
    }
  }
  return true;
}

function sanitizePersistedTray(tray: unknown): TrayPiece[] | null {
  if (!Array.isArray(tray) || tray.length !== 3) return null;
  const result: TrayPiece[] = [];
  for (const rawPiece of tray) {
    if (!rawPiece || typeof rawPiece !== 'object') return null;
    const p = rawPiece as Record<string, unknown>;
    if (typeof p.uid !== 'string' || p.uid.length === 0 || p.uid.length > 80) return null;
    if (typeof p.used !== 'boolean') return null;
    if (!p.shape || typeof p.shape !== 'object') return null;
    const s = p.shape as Record<string, unknown>;
    if (typeof s.id !== 'string' || s.id.length === 0 || s.id.length > 40) return null;
    if (typeof s.name !== 'string' || s.name.length === 0 || s.name.length > 64) return null;
    if (typeof s.color !== 'string' || !VALID_BLOCK_COLORS.has(s.color)) return null;
    if (!Array.isArray(s.matrix) || s.matrix.length < 1 || s.matrix.length > 5) return null;
    const expectedCols = Array.isArray(s.matrix[0]) ? s.matrix[0].length : 0;
    if (expectedCols < 1 || expectedCols > 5) return null;
    let ones = 0;
    const matrix: number[][] = [];
    for (const row of s.matrix) {
      if (!Array.isArray(row) || row.length !== expectedCols) return null;
      const cleanRow: number[] = [];
      for (const val of row) {
        if (val !== 0 && val !== 1) return null;
        if (val === 1) ones += 1;
        cleanRow.push(val);
      }
      matrix.push(cleanRow);
    }
    if (ones === 0) return null;
    result.push({
      uid: p.uid,
      used: p.used,
      shape: {
        id: s.id,
        name: s.name,
        color: s.color as TrayPiece['shape']['color'],
        matrix,
        cellCount: ones,
      },
    });
  }
  return result;
}

function getDb(): SQLite.SQLiteDatabase {
  if (!dbInstance) {
    dbInstance = SQLite.openDatabaseSync(DB_NAME);
  }
  return dbInstance;
}

export function initDatabase(): void {
  const db = getDb();
  if (initialized) return;

  db.execSync(`
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS leaderboard (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      mode TEXT NOT NULL,
      score INTEGER NOT NULL,
      max_combo INTEGER NOT NULL,
      lines_cleared INTEGER NOT NULL,
      level_reached INTEGER NOT NULL,
      played_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS consent_records (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      kvkk_accepted INTEGER NOT NULL,
      explicit_consent_telemetry INTEGER NOT NULL,
      explicit_consent_personalization INTEGER NOT NULL,
      consent_timestamp TEXT,
      policy_version TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS adventure_state (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      current_level INTEGER NOT NULL DEFAULT 1,
      best_level_reached INTEGER NOT NULL DEFAULT 1,
      total_stars INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS app_preferences (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      haptics_enabled INTEGER NOT NULL DEFAULT 1,
      sound_enabled INTEGER NOT NULL DEFAULT 1,
      player_name TEXT NOT NULL DEFAULT 'Blok Ustası',
      player_username TEXT NOT NULL DEFAULT '',
      player_password TEXT NOT NULL DEFAULT '',
      player_avatar TEXT,
      player_avatar_preset TEXT NOT NULL DEFAULT '👑',
      language TEXT NOT NULL DEFAULT 'tr',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS telemetry (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_type TEXT NOT NULL,
      payload TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS saved_session (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      session_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  // Safe schema upgrade for pre-existing local databases
  try {
    db.execSync(`ALTER TABLE app_preferences ADD COLUMN sound_enabled INTEGER NOT NULL DEFAULT 1;`);
  } catch {
    // Column already exists
  }
  try {
    db.execSync(`ALTER TABLE app_preferences ADD COLUMN player_name TEXT NOT NULL DEFAULT 'Blok Ustası';`);
  } catch {
    // Column already exists
  }
  try {
    db.execSync(`ALTER TABLE app_preferences ADD COLUMN player_username TEXT NOT NULL DEFAULT '';`);
  } catch {
    // Column already exists
  }
  try {
    db.execSync(`ALTER TABLE app_preferences ADD COLUMN player_password TEXT NOT NULL DEFAULT '';`);
  } catch {
    // Column already exists
  }
  try {
    db.execSync(`ALTER TABLE app_preferences ADD COLUMN player_avatar TEXT;`);
  } catch {
    // Column already exists
  }
  try {
    db.execSync(`ALTER TABLE app_preferences ADD COLUMN player_avatar_preset TEXT NOT NULL DEFAULT '👑';`);
  } catch {
    // Column already exists
  }
  try {
    db.execSync(`ALTER TABLE app_preferences ADD COLUMN language TEXT NOT NULL DEFAULT 'tr';`);
  } catch {
    // Column already exists
  }
  try {
    // Purge any legacy plaintext passwords stored before account hardening
    db.execSync(`UPDATE app_preferences SET player_password = '' WHERE player_password != '';`);
  } catch {
    // Ignore if table not writable
  }

  initialized = true;
}

export function saveScore(
  mode: GameMode,
  score: number,
  maxCombo: number,
  linesCleared: number,
  levelReached: number = 1
): number {
  initDatabase();
  const db = getDb();
  const playedAt = new Date().toISOString();
  const safeMode = normalizeGameMode(mode);
  const safeScore = safeFiniteInt(score, 0, 100000000, 0);
  const safeCombo = safeFiniteInt(maxCombo, 0, 100000, 0);
  const safeLines = safeFiniteInt(linesCleared, 0, 10000000, 0);
  const safeLevel = safeFiniteInt(levelReached, 1, 9999, 1);

  const res = db.runSync(
    `INSERT INTO leaderboard (mode, score, max_combo, lines_cleared, level_reached, played_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [safeMode, safeScore, safeCombo, safeLines, safeLevel, playedAt]
  );

  return res.lastInsertRowId;
}

export function getHighScore(mode?: GameMode): number {
  initDatabase();
  const db = getDb();
  if (mode !== undefined) {
    const safeMode = normalizeGameMode(mode);
    const row = db.getFirstSync<{ max_score: number | null }>(
      `SELECT MAX(score) AS max_score FROM leaderboard WHERE mode = ?`,
      [safeMode]
    );
    return row?.max_score ?? 0;
  }
  const row = db.getFirstSync<{ max_score: number | null }>(
    `SELECT MAX(score) AS max_score FROM leaderboard`
  );
  return row?.max_score ?? 0;
}

export function getLeaderboard(limit: number = 10, mode?: GameMode): MobileLeaderboardRow[] {
  initDatabase();
  const db = getDb();
  const safeLimit = safeFiniteInt(limit, 1, 100, 10);
  if (mode !== undefined) {
    const safeMode = normalizeGameMode(mode);
    return db.getAllSync<MobileLeaderboardRow>(
      `SELECT id, mode, score, max_combo, lines_cleared, level_reached, played_at
       FROM leaderboard
       WHERE mode = ?
       ORDER BY score DESC, played_at DESC
       LIMIT ?`,
      [safeMode, safeLimit]
    );
  }
  return db.getAllSync<MobileLeaderboardRow>(
    `SELECT id, mode, score, max_combo, lines_cleared, level_reached, played_at
     FROM leaderboard
     ORDER BY score DESC, played_at DESC
     LIMIT ?`,
    [safeLimit]
  );
}

export function saveConsent(prefs: MobileConsentPreferences): MobileConsentPreferences {
  initDatabase();
  const db = getDb();
  const timestamp = prefs.consentTimestamp ?? new Date().toISOString();
  const version = prefs.policyVersion || MOBILE_LEGAL_VERSION;

  db.runSync(
    `INSERT INTO consent_records (
       id, kvkk_accepted, explicit_consent_telemetry, explicit_consent_personalization, consent_timestamp, policy_version
     ) VALUES (1, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       kvkk_accepted = excluded.kvkk_accepted,
       explicit_consent_telemetry = excluded.explicit_consent_telemetry,
       explicit_consent_personalization = excluded.explicit_consent_personalization,
       consent_timestamp = excluded.consent_timestamp,
       policy_version = excluded.policy_version`,
    [
      prefs.kvkkAccepted ? 1 : 0,
      prefs.explicitConsentTelemetry ? 1 : 0,
      prefs.explicitConsentPersonalization ? 1 : 0,
      timestamp,
      version,
    ]
  );

  return {
    ...prefs,
    consentTimestamp: timestamp,
    policyVersion: version,
  };
}

export function getConsent(): MobileConsentPreferences | null {
  initDatabase();
  const db = getDb();
  const row = db.getFirstSync<{
    kvkk_accepted: number;
    explicit_consent_telemetry: number;
    explicit_consent_personalization: number;
    consent_timestamp: string | null;
    policy_version: string;
  }>(
    `SELECT kvkk_accepted, explicit_consent_telemetry, explicit_consent_personalization, consent_timestamp, policy_version
     FROM consent_records
     WHERE id = 1`
  );

  if (!row) return null;
  return {
    kvkkAccepted: row.kvkk_accepted === 1,
    explicitConsentTelemetry: row.explicit_consent_telemetry === 1,
    explicitConsentPersonalization: row.explicit_consent_personalization === 1,
    consentTimestamp: row.consent_timestamp,
    policyVersion: row.policy_version || MOBILE_LEGAL_VERSION,
  };
}

export function getAdventureState(): MobileAdventureState {
  initDatabase();
  const db = getDb();
  const row = db.getFirstSync<{
    current_level: number;
    best_level_reached: number;
    total_stars: number;
    updated_at: string;
  }>(
    `SELECT current_level, best_level_reached, total_stars, updated_at
     FROM adventure_state
     WHERE id = 1`
  );

  if (!row) {
    return {
      currentLevel: 1,
      bestLevelReached: 1,
      totalStars: 0,
      updatedAt: new Date().toISOString(),
    };
  }
  return {
    currentLevel: Math.max(1, row.current_level),
    bestLevelReached: Math.max(1, row.best_level_reached),
    totalStars: Math.max(0, row.total_stars),
    updatedAt: row.updated_at,
  };
}

export function saveAdventureProgress(currentLevel: number, starsIncrement: number = 1): MobileAdventureState {
  initDatabase();
  const db = getDb();
  const prev = getAdventureState();
  const nextLevel = safeFiniteInt(currentLevel, 1, 9999, prev.currentLevel);
  const bestLevel = Math.max(prev.bestLevelReached, nextLevel);
  const totalStars = prev.totalStars + safeFiniteInt(starsIncrement, 0, 1000, 0);
  const updatedAt = new Date().toISOString();

  db.runSync(
    `INSERT INTO adventure_state (id, current_level, best_level_reached, total_stars, updated_at)
     VALUES (1, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       current_level = excluded.current_level,
       best_level_reached = excluded.best_level_reached,
       total_stars = excluded.total_stars,
       updated_at = excluded.updated_at`,
    [nextLevel, bestLevel, totalStars, updatedAt]
  );

  return {
    currentLevel: nextLevel,
    bestLevelReached: bestLevel,
    totalStars,
    updatedAt,
  };
}

export function getHapticsEnabled(): boolean {
  initDatabase();
  const db = getDb();
  const row = db.getFirstSync<{ haptics_enabled: number }>(
    `SELECT haptics_enabled FROM app_preferences WHERE id = 1`
  );
  return row ? row.haptics_enabled === 1 : true;
}

export function setHapticsEnabled(enabled: boolean): void {
  initDatabase();
  const db = getDb();
  db.runSync(
    `INSERT INTO app_preferences (id, haptics_enabled, updated_at)
     VALUES (1, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       haptics_enabled = excluded.haptics_enabled,
       updated_at = excluded.updated_at`,
    [enabled ? 1 : 0, new Date().toISOString()]
  );
}

export function getSoundEnabled(): boolean {
  initDatabase();
  const db = getDb();
  const row = db.getFirstSync<{ sound_enabled: number }>(
    `SELECT sound_enabled FROM app_preferences WHERE id = 1`
  );
  return row ? row.sound_enabled === 1 : true;
}

export function setSoundEnabled(enabled: boolean): void {
  initDatabase();
  const db = getDb();
  db.runSync(
    `INSERT INTO app_preferences (id, sound_enabled, updated_at)
     VALUES (1, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       sound_enabled = excluded.sound_enabled,
       updated_at = excluded.updated_at`,
    [enabled ? 1 : 0, new Date().toISOString()]
  );
}

export function getPlayerName(): string {
  initDatabase();
  const db = getDb();
  const row = db.getFirstSync<{ player_name: string | null }>(
    `SELECT player_name FROM app_preferences WHERE id = 1`
  );
  return row?.player_name?.trim() || DEFAULT_PLAYER_NAME;
}

export function setPlayerName(name: string): string {
  initDatabase();
  const db = getDb();
  const trimmed = name.trim().slice(0, 24) || DEFAULT_PLAYER_NAME;
  db.runSync(
    `INSERT INTO app_preferences (id, player_name, updated_at)
     VALUES (1, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       player_name = excluded.player_name,
       updated_at = excluded.updated_at`,
    [trimmed, new Date().toISOString()]
  );
  return trimmed;
}

export function getPlayerAccount(): MobilePlayerAccount {
  initDatabase();
  const db = getDb();
  const row = db.getFirstSync<{
    player_name: string | null;
    player_username: string | null;
    player_avatar: string | null;
    player_avatar_preset: string | null;
    language: string | null;
  }>(
    `SELECT player_name, player_username, player_avatar, player_avatar_preset, language
     FROM app_preferences WHERE id = 1`
  );
  return {
    playerName: row?.player_name?.trim().slice(0, 24) || DEFAULT_PLAYER_NAME,
    username: (row?.player_username || '').trim().replace(/^@+/, '').slice(0, 24),
    avatarUri: sanitizeMobileAvatarUri(row?.player_avatar),
    avatarPreset: row?.player_avatar_preset?.trim().slice(0, 4) || '👑',
    language: normalizeMobileLanguage(row?.language),
  };
}

export function savePlayerAccount(updates: Partial<MobilePlayerAccount>): MobilePlayerAccount {
  initDatabase();
  const db = getDb();
  const current = getPlayerAccount();
  const next: MobilePlayerAccount = {
    playerName:
      updates.playerName !== undefined
        ? updates.playerName.trim().slice(0, 24) || DEFAULT_PLAYER_NAME
        : current.playerName,
    username:
      updates.username !== undefined
        ? updates.username.trim().replace(/^@+/, '').slice(0, 24)
        : current.username,
    avatarUri:
      updates.avatarUri !== undefined
        ? sanitizeMobileAvatarUri(updates.avatarUri)
        : current.avatarUri,
    avatarPreset:
      updates.avatarPreset !== undefined
        ? updates.avatarPreset.trim().slice(0, 4) || '👑'
        : current.avatarPreset,
    language:
      updates.language !== undefined ? normalizeMobileLanguage(updates.language) : current.language,
  };

  db.runSync(
    `INSERT INTO app_preferences (
       id, player_name, player_username, player_password, player_avatar, player_avatar_preset, language, updated_at
     )
     VALUES (1, ?, ?, '', ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       player_name = excluded.player_name,
       player_username = excluded.player_username,
       player_password = '',
       player_avatar = excluded.player_avatar,
       player_avatar_preset = excluded.player_avatar_preset,
       language = excluded.language,
       updated_at = excluded.updated_at`,
    [
      next.playerName,
      next.username,
      next.avatarUri,
      next.avatarPreset,
      next.language,
      new Date().toISOString(),
    ]
  );
  return next;
}

export function setAppLanguage(lang: MobileLanguage): MobileLanguage {
  return savePlayerAccount({ language: lang }).language;
}

export function getAggregateStats(): MobileAggregateStats {
  initDatabase();
  const db = getDb();
  const summary = db.getFirstSync<{
    total_games: number;
    best_score: number | null;
    total_lines: number | null;
    highest_combo: number | null;
    highest_level: number | null;
  }>(
    `SELECT
       COUNT(*) AS total_games,
       COALESCE(MAX(score), 0) AS best_score,
       COALESCE(SUM(lines_cleared), 0) AS total_lines,
       COALESCE(MAX(max_combo), 0) AS highest_combo,
       COALESCE(MAX(level_reached), 1) AS highest_level
     FROM leaderboard`
  );
  return {
    totalGames: summary?.total_games ?? 0,
    bestScore: summary?.best_score ?? 0,
    bestClassicScore: getHighScore('classic'),
    bestAdventureScore: getHighScore('adventure'),
    totalLinesCleared: summary?.total_lines ?? 0,
    highestCombo: summary?.highest_combo ?? 0,
    highestLevel: summary?.highest_level ?? 1,
  };
}

export function logTelemetry(eventType: string, payload: unknown): boolean {
  initDatabase();
  const consent = getConsent();
  if (!consent?.explicitConsentTelemetry) {
    return false;
  }
  const db = getDb();
  const safeEventType =
    String(eventType || 'unknown')
      .replace(/[\0\r\n]/g, '')
      .trim()
      .slice(0, 64) || 'unknown';
  let serialized = '{}';
  try {
    const rawJson = JSON.stringify(payload ?? {});
    serialized =
      rawJson.length <= MAX_TELEMETRY_PAYLOAD_CHARS
        ? rawJson
        : JSON.stringify({ truncated: true, originalLength: rawJson.length });
  } catch {
    serialized = '{}';
  }
  const createdAt = new Date().toISOString();

  db.runSync(
    `INSERT INTO telemetry (event_type, payload, created_at) VALUES (?, ?, ?)`,
    [safeEventType, serialized, createdAt]
  );
  db.runSync(
    `DELETE FROM telemetry WHERE id NOT IN (SELECT id FROM telemetry ORDER BY id DESC LIMIT 250)`
  );
  return true;
}

export function getTelemetryCount(): number {
  initDatabase();
  const db = getDb();
  const row = db.getFirstSync<{ cnt: number }>(`SELECT COUNT(*) AS cnt FROM telemetry`);
  return row?.cnt ?? 0;
}

export function saveActiveSession(session: MobileActiveSession): void {
  initDatabase();
  const db = getDb();
  const updatedAt = session.updatedAt || new Date().toISOString();
  db.runSync(
    `INSERT INTO saved_session (id, session_json, updated_at)
     VALUES (1, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       session_json = excluded.session_json,
       updated_at = excluded.updated_at`,
    [JSON.stringify({ ...session, updatedAt }), updatedAt]
  );
}

export function getActiveSession(): MobileActiveSession | null {
  initDatabase();
  const db = getDb();
  const row = db.getFirstSync<{ session_json: string }>(
    `SELECT session_json FROM saved_session WHERE id = 1`
  );
  if (!row?.session_json) return null;
  try {
    const parsed = JSON.parse(row.session_json) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;
    if (parsed.mode !== 'classic' && parsed.mode !== 'adventure') return null;
    if (!isValidPersistedGrid(parsed.grid)) return null;
    const tray = sanitizePersistedTray(parsed.tray);
    if (!tray) return null;
    const movesCount = safeFiniteInt(parsed.movesCount, 0, 1000000, 0);
    if (movesCount <= 0) return null;

    const rawPw =
      parsed.powerUps && typeof parsed.powerUps === 'object'
        ? (parsed.powerUps as Record<string, unknown>)
        : {};
    const powerUps: PowerUpCounts = {
      bomb: safeFiniteInt(rawPw.bomb, 0, 999, 0),
      rotate: safeFiniteInt(rawPw.rotate, 0, 999, 0),
      refresh: safeFiniteInt(rawPw.refresh, 0, 999, 0),
    };

    return {
      mode: parsed.mode,
      level: safeFiniteInt(parsed.level, 1, 9999, 1),
      grid: parsed.grid,
      tray,
      score: safeFiniteInt(parsed.score, 0, 100000000, 0),
      combo: safeFiniteInt(parsed.combo, 0, 100000, 0),
      maxCombo: safeFiniteInt(parsed.maxCombo, 0, 100000, 0),
      linesCleared: safeFiniteInt(parsed.linesCleared, 0, 10000000, 0),
      movesCount,
      powerUps,
      revivedThisRound: Boolean(parsed.revivedThisRound),
      updatedAt:
        typeof parsed.updatedAt === 'string' && parsed.updatedAt.trim()
          ? parsed.updatedAt.slice(0, 64)
          : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function clearActiveSession(): void {
  initDatabase();
  const db = getDb();
  db.execSync(`DELETE FROM saved_session;`);
}

/**
 * KVKK Madde 11 & 17 ve Google Play Data Deletion uyumu:
 * Cihazdaki tüm kullanıcı skorlarını, macera ilerlemesini, telemetriyi, oturumu, tercihleri ve rıza kayıtlarını kalıcı olarak siler.
 */
export function wipeAllUserData(): void {
  initDatabase();
  const db = getDb();
  db.withTransactionSync(() => {
    db.execSync(`
      DELETE FROM leaderboard;
      DELETE FROM consent_records;
      DELETE FROM adventure_state;
      DELETE FROM app_preferences;
      DELETE FROM telemetry;
      DELETE FROM saved_session;
    `);
  });
}
