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
  password: string;
  avatarUri: string | null;
  avatarPreset: string;
  language: MobileLanguage;
}

const DEFAULT_PLAYER_NAME = 'Blok Ustası';
const DB_NAME = 'griddash.db';
let dbInstance: SQLite.SQLiteDatabase | null = null;
let initialized = false;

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
  const safeScore = Math.max(0, Math.floor(score));
  const safeCombo = Math.max(0, Math.floor(maxCombo));
  const safeLines = Math.max(0, Math.floor(linesCleared));
  const safeLevel = Math.max(1, Math.floor(levelReached));

  const res = db.runSync(
    `INSERT INTO leaderboard (mode, score, max_combo, lines_cleared, level_reached, played_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [mode, safeScore, safeCombo, safeLines, safeLevel, playedAt]
  );

  return res.lastInsertRowId;
}

export function getHighScore(mode?: GameMode): number {
  initDatabase();
  const db = getDb();
  if (mode) {
    const row = db.getFirstSync<{ max_score: number | null }>(
      `SELECT MAX(score) AS max_score FROM leaderboard WHERE mode = ?`,
      [mode]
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
  const safeLimit = Math.max(1, Math.min(100, Math.floor(limit)));
  if (mode) {
    return db.getAllSync<MobileLeaderboardRow>(
      `SELECT id, mode, score, max_combo, lines_cleared, level_reached, played_at
       FROM leaderboard
       WHERE mode = ?
       ORDER BY score DESC, played_at DESC
       LIMIT ?`,
      [mode, safeLimit]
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
  const nextLevel = Math.max(1, Math.floor(currentLevel));
  const bestLevel = Math.max(prev.bestLevelReached, nextLevel);
  const totalStars = prev.totalStars + Math.max(0, Math.floor(starsIncrement));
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
    player_password: string | null;
    player_avatar: string | null;
    player_avatar_preset: string | null;
    language: string | null;
  }>(
    `SELECT player_name, player_username, player_password, player_avatar, player_avatar_preset, language
     FROM app_preferences WHERE id = 1`
  );
  return {
    playerName: row?.player_name?.trim() || DEFAULT_PLAYER_NAME,
    username: (row?.player_username || '').trim().replace(/^@+/, '').slice(0, 24),
    password: (row?.player_password || '').slice(0, 32),
    avatarUri: row?.player_avatar?.trim() || null,
    avatarPreset: row?.player_avatar_preset?.trim() || '👑',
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
    password: updates.password !== undefined ? updates.password.slice(0, 32) : current.password,
    avatarUri:
      updates.avatarUri !== undefined
        ? updates.avatarUri?.trim() || null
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
     VALUES (1, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       player_name = excluded.player_name,
       player_username = excluded.player_username,
       player_password = excluded.player_password,
       player_avatar = excluded.player_avatar,
       player_avatar_preset = excluded.player_avatar_preset,
       language = excluded.language,
       updated_at = excluded.updated_at`,
    [
      next.playerName,
      next.username,
      next.password,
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
  const serialized = JSON.stringify(payload ?? {});
  const createdAt = new Date().toISOString();

  db.runSync(
    `INSERT INTO telemetry (event_type, payload, created_at) VALUES (?, ?, ?)`,
    [eventType, serialized, createdAt]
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
    const parsed = JSON.parse(row.session_json) as Partial<MobileActiveSession>;
    if (
      !parsed ||
      (parsed.mode !== 'classic' && parsed.mode !== 'adventure') ||
      !Array.isArray(parsed.grid) ||
      parsed.grid.length !== 8 ||
      !Array.isArray(parsed.tray) ||
      parsed.tray.length !== 3 ||
      typeof parsed.movesCount !== 'number' ||
      parsed.movesCount <= 0
    ) {
      return null;
    }
    return parsed as MobileActiveSession;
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
