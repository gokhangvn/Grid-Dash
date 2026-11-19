import * as SQLite from 'expo-sqlite';
import { MOBILE_LEGAL_VERSION } from '../legal/consentTexts';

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
      updated_at TEXT NOT NULL
    );
  `);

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

/**
 * KVKK Madde 11 & 17 ve Google Play Data Deletion uyumu:
 * Cihazdaki tüm kullanıcı skorlarını, macera ilerlemesini, tercihleri ve rıza kayıtlarını kalıcı olarak siler.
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
    `);
  });
}
