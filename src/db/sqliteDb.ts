import type {
  AdventureState,
  AggregateStats,
  ConsentPreferences,
  GameMode,
  LeaderboardRow,
  SqlLogEntry,
} from '../types/game';

const STORAGE_KEY = 'griddash_sqlite_v1';
export const ACTIVE_SESSION_KEY = 'griddash_active_session_v1';
const MAX_SQL_LOGS = 200;
const MAX_SQL_LENGTH = 1000;
const MAX_LIKE_PATTERN_LENGTH = 256;
const MAX_WHERE_PREDICATES = 24;
const MAX_TELEMETRY_PAYLOAD_CHARS = 4096;

const FORBIDDEN_IDENTIFIERS = new Set([
  '__proto__',
  'prototype',
  'constructor',
  'toString',
  'valueOf',
  'hasOwnProperty',
]);

interface TelemetryRow {
  id: number;
  event_type: string;
  payload: string;
  created_at: string;
}

interface ConsentRow {
  id: number;
  kvkk_accepted: number;
  explicit_consent_telemetry: number;
  explicit_consent_personalization: number;
  consent_timestamp: string | null;
  policy_version: string;
}

interface AdventureStateRow {
  id: number;
  current_level: number;
  best_level_reached: number;
  total_stars: number;
  cumulative_score: number;
  updated_at: string;
}

type TableRow = LeaderboardRow | TelemetryRow | ConsentRow | AdventureStateRow;
type TableName = 'leaderboard' | 'telemetry' | 'consent_records' | 'adventure_state';
type QueryableTableName = TableName | 'sqlite_master';

const TABLE_COLUMNS: Record<QueryableTableName, ReadonlySet<string>> = {
  leaderboard: new Set([
    'id',
    'mode',
    'score',
    'max_combo',
    'lines_cleared',
    'level_reached',
    'played_at',
  ]),
  telemetry: new Set(['id', 'event_type', 'payload', 'created_at']),
  consent_records: new Set([
    'id',
    'kvkk_accepted',
    'explicit_consent_telemetry',
    'explicit_consent_personalization',
    'consent_timestamp',
    'policy_version',
  ]),
  adventure_state: new Set([
    'id',
    'current_level',
    'best_level_reached',
    'total_stars',
    'cumulative_score',
    'updated_at',
  ]),
  sqlite_master: new Set(['type', 'name', 'tbl_name', 'row_count']),
};

function safeFiniteInt(val: unknown, min: number, max: number, fallback: number): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(num)));
}

function normalizeMode(mode: unknown): GameMode {
  return mode === 'adventure' ? 'adventure' : 'classic';
}

function getOwnCell(row: Record<string, unknown>, col: string): unknown {
  return Object.prototype.hasOwnProperty.call(row, col) ? row[col] : undefined;
}

function isSafeIdentifier(name: string): boolean {
  return /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name) && !FORBIDDEN_IDENTIFIERS.has(name);
}

/**
 * Bounded iterative SQL LIKE matcher (case-insensitive, supports `%` and `_`).
 * Avoids RegExp construction and catastrophic backtracking (ReDoS).
 */
function matchSqlLike(text: string, rawPattern: string): boolean {
  let pattern = '';
  for (let i = 0; i < rawPattern.length; i += 1) {
    const ch = rawPattern[i];
    if (ch === '%' && pattern.endsWith('%')) continue;
    pattern += ch;
  }

  const s = text.toLowerCase();
  const p = pattern.toLowerCase();
  let si = 0;
  let pi = 0;
  let starIdx = -1;
  let matchIdx = 0;

  while (si < s.length) {
    if (pi < p.length && (p[pi] === '_' || p[pi] === s[si])) {
      si += 1;
      pi += 1;
    } else if (pi < p.length && p[pi] === '%') {
      starIdx = pi;
      matchIdx = si;
      pi += 1;
    } else if (starIdx !== -1) {
      pi = starIdx + 1;
      matchIdx += 1;
      si = matchIdx;
    } else {
      return false;
    }
  }

  while (pi < p.length && p[pi] === '%') {
    pi += 1;
  }
  return pi === p.length;
}

/**
 * Checks whether SQL contains unquoted semicolons, SQL comments (`--`, `/*`),
 * forbidden write/schema keywords, or unterminated string literals.
 */
function findUnsafeSqlToken(sql: string): string | null {
  let quote: "'" | '"' | null = null;
  let unquoted = '';

  for (let i = 0; i < sql.length; i += 1) {
    const ch = sql[i];
    const next = sql[i + 1] ?? '';

    if (quote) {
      if (ch === quote) {
        if (quote === "'" && next === "'") {
          i += 1;
          continue;
        }
        if (sql[i - 1] !== '\\') {
          quote = null;
        }
      }
      continue;
    }

    if (ch === "'" || ch === '"') {
      quote = ch;
      unquoted += ' ';
      continue;
    }

    if (ch === ';') {
      return 'Çoklu SQL deyimine (;) izin verilmez.';
    }
    if ((ch === '-' && next === '-') || (ch === '/' && next === '*') || (ch === '*' && next === '/')) {
      return 'SQL yorum sözdizimine (--, /*) izin verilmez.';
    }
    unquoted += ch;
  }

  if (quote !== null) {
    return 'Kapatılmamış SQL metin tırnağı algılandı.';
  }

  if (
    /\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|TRUNCATE|ATTACH|DETACH|PRAGMA|UNION|REPLACE|VACUUM|REINDEX|EXEC|LOAD_EXTENSION)\b/i.test(
      unquoted
    )
  ) {
    return 'Salt-okunur SELECT konsolunda yasaklı SQL anahtar sözcüğüne izin verilmez.';
  }

  return null;
}

interface PersistedSqliteSchema {
  tables: {
    leaderboard: LeaderboardRow[];
    telemetry: TelemetryRow[];
    consent_records: ConsentRow[];
    adventure_state: AdventureStateRow[];
  };
  sequences: Record<TableName, number>;
}

export interface CustomQueryResult {
  columns: string[];
  rows: Record<string, unknown>[];
  rowCount: number;
  durationMs: number;
  error?: string;
}

function nowIso(): string {
  return new Date().toISOString();
}

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function escapeSqlLiteral(val: unknown): string {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'number') return Number.isFinite(val) ? String(val) : 'NULL';
  if (typeof val === 'boolean') return val ? '1' : '0';
  return `'${String(val).replace(/\0/g, '').replace(/'/g, "''")}'`;
}

function createEmptySchema(): PersistedSqliteSchema {
  return {
    tables: {
      leaderboard: [],
      telemetry: [],
      consent_records: [],
      adventure_state: [],
    },
    sequences: {
      leaderboard: 0,
      telemetry: 0,
      consent_records: 0,
      adventure_state: 0,
    },
  };
}

class GridSqliteDatabase {
  private schema: PersistedSqliteSchema = createEmptySchema();
  private sqlLogs: SqlLogEntry[] = [];
  private logIdCounter = 0;
  private initialized = false;
  private tableExists: Record<TableName, boolean> = {
    leaderboard: false,
    telemetry: false,
    consent_records: false,
    adventure_state: false,
  };

  private recordLog(sql: string, startedAtMs: number, rowsAffected: number): void {
    this.logIdCounter += 1;
    const durationMs = Math.max(
      0.01,
      Number((nowMs() - startedAtMs).toFixed(2))
    );
    this.sqlLogs.push({
      id: this.logIdCounter,
      timestamp: nowIso(),
      sql: sql.replace(/\s+/g, ' ').trim(),
      durationMs,
      rowsAffected,
    });
    if (this.sqlLogs.length > MAX_SQL_LOGS) {
      this.sqlLogs = this.sqlLogs.slice(this.sqlLogs.length - MAX_SQL_LOGS);
    }
  }

  private persist(): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.schema));
    } catch {
      // Ignore quota / private-mode storage errors
    }
  }

  private hydrate(): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<PersistedSqliteSchema>;
      if (
        parsed &&
        typeof parsed === 'object' &&
        parsed.tables &&
        typeof parsed.tables === 'object' &&
        parsed.sequences &&
        typeof parsed.sequences === 'object'
      ) {
        const rawLeaderboard = Array.isArray(parsed.tables.leaderboard)
          ? parsed.tables.leaderboard.slice(-1000)
          : [];
        const leaderboard: LeaderboardRow[] = [];
        for (let i = 0; i < rawLeaderboard.length; i += 1) {
          const item = rawLeaderboard[i] as unknown as Record<string, unknown>;
          if (!item || typeof item !== 'object') continue;
          leaderboard.push({
            id: safeFiniteInt(item.id, 1, 1000000000, i + 1),
            mode: normalizeMode(item.mode),
            score: safeFiniteInt(item.score, 0, 100000000, 0),
            max_combo: safeFiniteInt(item.max_combo, 0, 100000, 0),
            lines_cleared: safeFiniteInt(item.lines_cleared, 0, 10000000, 0),
            level_reached: safeFiniteInt(item.level_reached, 1, 9999, 1),
            played_at:
              typeof item.played_at === 'string' && item.played_at.trim()
                ? item.played_at.slice(0, 64)
                : nowIso(),
          });
        }

        const rawTelemetry = Array.isArray(parsed.tables.telemetry)
          ? parsed.tables.telemetry.slice(-250)
          : [];
        const telemetry: TelemetryRow[] = [];
        for (let i = 0; i < rawTelemetry.length; i += 1) {
          const item = rawTelemetry[i] as unknown as Record<string, unknown>;
          if (!item || typeof item !== 'object') continue;
          telemetry.push({
            id: safeFiniteInt(item.id, 1, 1000000000, i + 1),
            event_type:
              typeof item.event_type === 'string' && item.event_type.trim()
                ? item.event_type.slice(0, 64)
                : 'unknown',
            payload:
              typeof item.payload === 'string'
                ? item.payload.slice(0, MAX_TELEMETRY_PAYLOAD_CHARS)
                : '{}',
            created_at:
              typeof item.created_at === 'string' && item.created_at.trim()
                ? item.created_at.slice(0, 64)
                : nowIso(),
          });
        }

        const rawConsent = Array.isArray(parsed.tables.consent_records)
          ? parsed.tables.consent_records.slice(-100)
          : [];
        const consentRecords: ConsentRow[] = [];
        for (let i = 0; i < rawConsent.length; i += 1) {
          const item = rawConsent[i] as unknown as Record<string, unknown>;
          if (!item || typeof item !== 'object') continue;
          consentRecords.push({
            id: safeFiniteInt(item.id, 1, 1000000000, i + 1),
            kvkk_accepted: item.kvkk_accepted ? 1 : 0,
            explicit_consent_telemetry: item.explicit_consent_telemetry ? 1 : 0,
            explicit_consent_personalization: item.explicit_consent_personalization ? 1 : 0,
            consent_timestamp:
              typeof item.consent_timestamp === 'string' && item.consent_timestamp.trim()
                ? item.consent_timestamp.slice(0, 64)
                : null,
            policy_version:
              typeof item.policy_version === 'string' && item.policy_version.trim()
                ? item.policy_version.slice(0, 32)
                : '1.0.0',
          });
        }

        const rawAdventure = Array.isArray(parsed.tables.adventure_state)
          ? parsed.tables.adventure_state.slice(-1)
          : [];
        const adventureState: AdventureStateRow[] = [];
        for (const entry of rawAdventure) {
          const item = entry as unknown as Record<string, unknown>;
          if (!item || typeof item !== 'object') continue;
          adventureState.push({
            id: 1,
            current_level: safeFiniteInt(item.current_level, 1, 9999, 1),
            best_level_reached: safeFiniteInt(item.best_level_reached, 1, 9999, 1),
            total_stars: safeFiniteInt(item.total_stars, 0, 1000000, 0),
            cumulative_score: safeFiniteInt(item.cumulative_score, 0, 100000000, 0),
            updated_at:
              typeof item.updated_at === 'string' && item.updated_at.trim()
                ? item.updated_at.slice(0, 64)
                : nowIso(),
          });
        }

        const maxId = (rows: Array<{ id: number }>) =>
          rows.reduce((m, r) => (r.id > m ? r.id : m), 0);

        this.schema = {
          tables: {
            leaderboard,
            telemetry,
            consent_records: consentRecords,
            adventure_state: adventureState,
          },
          sequences: {
            leaderboard: Math.max(
              maxId(leaderboard),
              safeFiniteInt(parsed.sequences.leaderboard, 0, 1000000000, 0)
            ),
            telemetry: Math.max(
              maxId(telemetry),
              safeFiniteInt(parsed.sequences.telemetry, 0, 1000000000, 0)
            ),
            consent_records: Math.max(
              maxId(consentRecords),
              safeFiniteInt(parsed.sequences.consent_records, 0, 1000000000, 0)
            ),
            adventure_state: adventureState.length > 0 ? 1 : 0,
          },
        };
      }
    } catch {
      this.schema = createEmptySchema();
    }
  }

  private execCreateTable(table: TableName, ddl: string): void {
    const t0 = nowMs();
    this.tableExists[table] = true;
    this.recordLog(ddl, t0, 0);
  }

  public init(): void {
    if (this.initialized) return;
    this.hydrate();

    this.execCreateTable(
      'leaderboard',
      'CREATE TABLE IF NOT EXISTS leaderboard (id INTEGER PRIMARY KEY AUTOINCREMENT, mode TEXT NOT NULL, score INTEGER NOT NULL, max_combo INTEGER NOT NULL, lines_cleared INTEGER NOT NULL, level_reached INTEGER NOT NULL, played_at TEXT NOT NULL);'
    );
    this.execCreateTable(
      'telemetry',
      'CREATE TABLE IF NOT EXISTS telemetry (id INTEGER PRIMARY KEY AUTOINCREMENT, event_type TEXT NOT NULL, payload TEXT NOT NULL, created_at TEXT NOT NULL);'
    );
    this.execCreateTable(
      'consent_records',
      'CREATE TABLE IF NOT EXISTS consent_records (id INTEGER PRIMARY KEY AUTOINCREMENT, kvkk_accepted INTEGER NOT NULL, explicit_consent_telemetry INTEGER NOT NULL, explicit_consent_personalization INTEGER NOT NULL, consent_timestamp TEXT, policy_version TEXT NOT NULL);'
    );
    this.execCreateTable(
      'adventure_state',
      'CREATE TABLE IF NOT EXISTS adventure_state (id INTEGER PRIMARY KEY CHECK (id = 1), current_level INTEGER NOT NULL DEFAULT 1, best_level_reached INTEGER NOT NULL DEFAULT 1, total_stars INTEGER NOT NULL DEFAULT 0, cumulative_score INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL);'
    );

    this.initialized = true;
    this.persist();
  }

  public recordScore(
    mode: GameMode,
    score: number,
    maxCombo: number,
    linesCleared: number,
    levelReached: number
  ): LeaderboardRow {
    this.init();
    const t0 = nowMs();

    this.schema.sequences.leaderboard += 1;
    const row: LeaderboardRow = {
      id: this.schema.sequences.leaderboard,
      mode: normalizeMode(mode),
      score: safeFiniteInt(score, 0, 100000000, 0),
      max_combo: safeFiniteInt(maxCombo, 0, 100000, 0),
      lines_cleared: safeFiniteInt(linesCleared, 0, 10000000, 0),
      level_reached: safeFiniteInt(levelReached, 1, 9999, 1),
      played_at: nowIso(),
    };

    this.schema.tables.leaderboard.push(row);
    if (this.schema.tables.leaderboard.length > 1000) {
      this.schema.tables.leaderboard = this.schema.tables.leaderboard.slice(-1000);
    }
    this.persist();

    const sql = `INSERT INTO leaderboard (mode, score, max_combo, lines_cleared, level_reached, played_at) VALUES (${escapeSqlLiteral(
      row.mode
    )}, ${row.score}, ${row.max_combo}, ${row.lines_cleared}, ${
      row.level_reached
    }, ${escapeSqlLiteral(row.played_at)});`;
    this.recordLog(sql, t0, 1);

    return { ...row };
  }

  public getLeaderboard(limit = 10): LeaderboardRow[] {
    this.init();
    const t0 = nowMs();
    const safeLimit = safeFiniteInt(limit, 1, 100, 10);

    const sorted = [...this.schema.tables.leaderboard]
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return b.played_at.localeCompare(a.played_at);
      })
      .slice(0, safeLimit)
      .map((row) => ({ ...row }));

    const sql = `SELECT id, mode, score, max_combo, lines_cleared, level_reached, played_at FROM leaderboard ORDER BY score DESC, played_at DESC LIMIT ${safeLimit};`;
    this.recordLog(sql, t0, sorted.length);
    return sorted;
  }

  public getHighScore(mode?: GameMode): number {
    this.init();
    const t0 = nowMs();
    const safeMode = mode !== undefined ? normalizeMode(mode) : undefined;

    const rows = safeMode
      ? this.schema.tables.leaderboard.filter((r) => r.mode === safeMode)
      : this.schema.tables.leaderboard;

    const best = rows.reduce((max, r) => (r.score > max ? r.score : max), 0);
    const sql = safeMode
      ? `SELECT COALESCE(MAX(score), 0) AS high_score FROM leaderboard WHERE mode = ${escapeSqlLiteral(
          safeMode
        )};`
      : 'SELECT COALESCE(MAX(score), 0) AS high_score FROM leaderboard;';

    this.recordLog(sql, t0, rows.length > 0 ? 1 : 0);
    return best;
  }

  public getAggregateStats(): AggregateStats {
    this.init();
    const t0 = nowMs();
    const rows = this.schema.tables.leaderboard;

    let bestScore = 0;
    let bestClassicScore = 0;
    let bestAdventureScore = 0;
    let totalLinesCleared = 0;
    let highestCombo = 0;
    let highestLevel = 1;

    for (const row of rows) {
      if (row.score > bestScore) bestScore = row.score;
      if (row.mode === 'classic' && row.score > bestClassicScore) {
        bestClassicScore = row.score;
      }
      if (row.mode === 'adventure' && row.score > bestAdventureScore) {
        bestAdventureScore = row.score;
      }
      totalLinesCleared += row.lines_cleared;
      if (row.max_combo > highestCombo) highestCombo = row.max_combo;
      if (row.level_reached > highestLevel) highestLevel = row.level_reached;
    }

    const sql =
      'SELECT COUNT(*) AS total_games, COALESCE(MAX(score), 0) AS best_score, COALESCE(SUM(lines_cleared), 0) AS total_lines, COALESCE(MAX(max_combo), 0) AS highest_combo, COALESCE(MAX(level_reached), 1) AS highest_level FROM leaderboard;';
    this.recordLog(sql, t0, 1);

    return {
      totalGames: rows.length,
      bestScore,
      bestClassicScore,
      bestAdventureScore,
      totalLinesCleared,
      highestCombo,
      highestLevel,
    };
  }

  public saveConsent(prefs: ConsentPreferences): ConsentPreferences {
    this.init();
    const t0 = nowMs();

    const timestamp = prefs.consentTimestamp || nowIso();
    this.schema.sequences.consent_records += 1;

    const dbRow: ConsentRow = {
      id: this.schema.sequences.consent_records,
      kvkk_accepted: prefs.kvkkAccepted ? 1 : 0,
      explicit_consent_telemetry: prefs.explicitConsentTelemetry ? 1 : 0,
      explicit_consent_personalization: prefs.explicitConsentPersonalization
        ? 1
        : 0,
      consent_timestamp: timestamp,
      policy_version: prefs.policyVersion,
    };

    this.schema.tables.consent_records.push(dbRow);
    this.persist();

    const sql = `INSERT INTO consent_records (kvkk_accepted, explicit_consent_telemetry, explicit_consent_personalization, consent_timestamp, policy_version) VALUES (${dbRow.kvkk_accepted}, ${dbRow.explicit_consent_telemetry}, ${dbRow.explicit_consent_personalization}, ${escapeSqlLiteral(
      dbRow.consent_timestamp
    )}, ${escapeSqlLiteral(dbRow.policy_version)});`;
    this.recordLog(sql, t0, 1);

    return {
      kvkkAccepted: Boolean(dbRow.kvkk_accepted),
      explicitConsentTelemetry: Boolean(dbRow.explicit_consent_telemetry),
      explicitConsentPersonalization: Boolean(
        dbRow.explicit_consent_personalization
      ),
      consentTimestamp: dbRow.consent_timestamp,
      policyVersion: dbRow.policy_version,
    };
  }

  public getConsent(): ConsentPreferences | null {
    this.init();
    const t0 = nowMs();

    const records = this.schema.tables.consent_records;
    const latest = records.length > 0 ? records[records.length - 1] : null;

    const sql =
      'SELECT kvkk_accepted, explicit_consent_telemetry, explicit_consent_personalization, consent_timestamp, policy_version FROM consent_records ORDER BY id DESC LIMIT 1;';
    this.recordLog(sql, t0, latest ? 1 : 0);

    if (!latest) return null;
    return {
      kvkkAccepted: Boolean(latest.kvkk_accepted),
      explicitConsentTelemetry: Boolean(latest.explicit_consent_telemetry),
      explicitConsentPersonalization: Boolean(
        latest.explicit_consent_personalization
      ),
      consentTimestamp: latest.consent_timestamp,
      policyVersion: latest.policy_version,
    };
  }

  public logTelemetry(eventType: string, payload: unknown): boolean {
    this.init();
    const records = this.schema.tables.consent_records;
    const latestConsent =
      records.length > 0 ? records[records.length - 1] : null;
    if (!latestConsent || !latestConsent.explicit_consent_telemetry) {
      return false;
    }

    const t0 = nowMs();
    this.schema.sequences.telemetry += 1;

    const safeEventType = String(eventType || 'unknown')
      .replace(/[\0\r\n]/g, '')
      .trim()
      .slice(0, 64) || 'unknown';
    let serializedPayload = '{}';
    try {
      const rawJson = JSON.stringify(payload ?? {});
      serializedPayload =
        rawJson.length <= MAX_TELEMETRY_PAYLOAD_CHARS
          ? rawJson
          : JSON.stringify({ truncated: true, originalLength: rawJson.length });
    } catch {
      serializedPayload = '{}';
    }

    const row: TelemetryRow = {
      id: this.schema.sequences.telemetry,
      event_type: safeEventType,
      payload: serializedPayload,
      created_at: nowIso(),
    };

    this.schema.tables.telemetry.push(row);
    if (this.schema.tables.telemetry.length > 250) {
      this.schema.tables.telemetry = this.schema.tables.telemetry.slice(-250);
    }
    this.persist();

    const sql = `INSERT INTO telemetry (event_type, payload, created_at) VALUES (${escapeSqlLiteral(
      row.event_type
    )}, ${escapeSqlLiteral(row.payload)}, ${escapeSqlLiteral(
      row.created_at
    )});`;
    this.recordLog(sql, t0, 1);
    return true;
  }

  public getAdventureState(): AdventureState {
    this.init();
    const t0 = nowMs();
    const rows = this.schema.tables.adventure_state;
    const latest = rows.length > 0 ? rows[rows.length - 1] : null;

    this.recordLog(
      'SELECT current_level, best_level_reached, total_stars, cumulative_score, updated_at FROM adventure_state WHERE id = 1;',
      t0,
      latest ? 1 : 0
    );

    if (!latest) {
      return {
        currentLevel: 1,
        bestLevelReached: 1,
        totalStars: 0,
        cumulativeScore: 0,
        updatedAt: nowIso(),
      };
    }

    return {
      currentLevel: Math.max(1, latest.current_level),
      bestLevelReached: Math.max(1, latest.best_level_reached),
      totalStars: Math.max(0, latest.total_stars),
      cumulativeScore: Math.max(0, latest.cumulative_score),
      updatedAt: latest.updated_at,
    };
  }

  public saveAdventureProgress(
    currentLevel: number,
    starsIncrement = 1,
    cumulativeScore?: number
  ): AdventureState {
    this.init();
    const t0 = nowMs();
    const prev = this.getAdventureState();

    const nextLevel = safeFiniteInt(currentLevel, 1, 9999, prev.currentLevel);
    const bestLevel = Math.max(prev.bestLevelReached, nextLevel);
    const totalStars =
      prev.totalStars + safeFiniteInt(starsIncrement, 0, 1000, 0);
    const nextCumulative =
      cumulativeScore !== undefined
        ? safeFiniteInt(cumulativeScore, 0, 100000000, prev.cumulativeScore)
        : prev.cumulativeScore;
    const updatedAt = nowIso();

    const row: AdventureStateRow = {
      id: 1,
      current_level: nextLevel,
      best_level_reached: bestLevel,
      total_stars: totalStars,
      cumulative_score: nextCumulative,
      updated_at: updatedAt,
    };

    this.schema.tables.adventure_state = [row];
    this.schema.sequences.adventure_state = 1;
    this.persist();

    const sql = `INSERT INTO adventure_state (id, current_level, best_level_reached, total_stars, cumulative_score, updated_at) VALUES (1, ${row.current_level}, ${row.best_level_reached}, ${row.total_stars}, ${row.cumulative_score}, ${escapeSqlLiteral(
      row.updated_at
    )}) ON CONFLICT(id) DO UPDATE SET current_level = excluded.current_level;`;
    this.recordLog(sql, t0, 1);

    return {
      currentLevel: row.current_level,
      bestLevelReached: row.best_level_reached,
      totalStars: row.total_stars,
      cumulativeScore: row.cumulative_score,
      updatedAt: row.updated_at,
    };
  }

  public wipeAllUserData(): { deletedRows: number } {
    this.init();
    let deletedRows = 0;

    const tables: TableName[] = [
      'leaderboard',
      'telemetry',
      'consent_records',
      'adventure_state',
    ];
    for (const table of tables) {
      const t0 = nowMs();
      const count = this.schema.tables[table].length;
      deletedRows += count;
      this.schema.tables[table] = [];
      this.schema.sequences[table] = 0;
      this.recordLog(`DELETE FROM ${table};`, t0, count);
    }

    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.removeItem(STORAGE_KEY);
        window.localStorage.removeItem(ACTIVE_SESSION_KEY);
      } catch {
        // Ignore storage errors
      }
    }

    return { deletedRows };
  }

  public getSqlLogs(): SqlLogEntry[] {
    this.init();
    return this.sqlLogs.map((entry) => ({ ...entry }));
  }

  private splitTopLevelCommas(input: string): string[] {
    const parts: string[] = [];
    let current = '';
    let depth = 0;
    let quote: "'" | '"' | null = null;

    for (let i = 0; i < input.length; i += 1) {
      const ch = input[i];
      if (quote) {
        current += ch;
        if (ch === quote && input[i - 1] !== '\\') {
          quote = null;
        }
        continue;
      }
      if (ch === "'" || ch === '"') {
        quote = ch;
        current += ch;
      } else if (ch === '(') {
        depth += 1;
        current += ch;
      } else if (ch === ')') {
        depth = Math.max(0, depth - 1);
        current += ch;
      } else if (ch === ',' && depth === 0) {
        parts.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    if (current.trim()) {
      parts.push(current.trim());
    }
    return parts;
  }

  private compileWhereClause(
    whereClause: string,
    allowedCols: ReadonlySet<string>
  ): { error?: string; predicate?: (row: Record<string, unknown>) => boolean } {
    const orBranches = whereClause.split(/\s+OR\s+/i);
    const compiledOr: Array<Array<(row: Record<string, unknown>) => boolean>> = [];
    let totalPredicates = 0;

    const assertValidColumn = (field: string): string | null => {
      if (!isSafeIdentifier(field) || !allowedCols.has(field)) {
        return `Bilinmeyen veya izin verilmeyen WHERE sütunu: "${field}"`;
      }
      return null;
    };

    for (const branch of orBranches) {
      const andPredicates = branch.split(/\s+AND\s+/i);
      const compiledAnd: Array<(row: Record<string, unknown>) => boolean> = [];

      for (const rawPred of andPredicates) {
        totalPredicates += 1;
        if (totalPredicates > MAX_WHERE_PREDICATES) {
          return {
            error: `WHERE koşulunda en fazla ${MAX_WHERE_PREDICATES} karşılaştırmaya izin verilir.`,
          };
        }

        const pred = rawPred.trim();

        const isNullMatch = pred.match(
          /^([a-zA-Z_][a-zA-Z0-9_]*)\s+IS\s+(NOT\s+)?NULL$/i
        );
        if (isNullMatch) {
          const [, field, notKw] = isNullMatch;
          const colErr = assertValidColumn(field);
          if (colErr) return { error: colErr };
          const negate = Boolean(notKw);
          compiledAnd.push((row) => {
            const val = getOwnCell(row, field);
            const isNull = val === null || val === undefined;
            return negate ? !isNull : isNull;
          });
          continue;
        }

        const inMatch = pred.match(
          /^([a-zA-Z_][a-zA-Z0-9_]*)\s+(NOT\s+)?IN\s*\((.+)\)$/i
        );
        if (inMatch) {
          const [, field, notKw, rawList] = inMatch;
          const colErr = assertValidColumn(field);
          if (colErr) return { error: colErr };
          const negate = Boolean(notKw);
          const vals = this.splitTopLevelCommas(rawList)
            .slice(0, 50)
            .map((v) => v.trim().replace(/^['"]|['"]$/g, ''));
          compiledAnd.push((row) => {
            const cell = getOwnCell(row, field);
            if (cell === undefined || cell === null) return negate;
            const matched = vals.includes(String(cell));
            return negate ? !matched : matched;
          });
          continue;
        }

        const likeMatch = pred.match(
          /^([a-zA-Z_][a-zA-Z0-9_]*)\s+LIKE\s+(.+)$/i
        );
        if (likeMatch) {
          const [, field, rawPattern] = likeMatch;
          const colErr = assertValidColumn(field);
          if (colErr) return { error: colErr };
          const cleanPattern = rawPattern.trim().replace(/^['"]|['"]$/g, '');
          if (cleanPattern.length > MAX_LIKE_PATTERN_LENGTH) {
            return {
              error: `LIKE deseni en fazla ${MAX_LIKE_PATTERN_LENGTH} karakter olabilir.`,
            };
          }
          compiledAnd.push((row) => {
            const cell = getOwnCell(row, field);
            return (
              cell !== undefined &&
              cell !== null &&
              matchSqlLike(String(cell), cleanPattern)
            );
          });
          continue;
        }

        const cond = pred.match(
          /^([a-zA-Z_][a-zA-Z0-9_]*)\s*(>=|<=|!=|<>|=|>|<)\s*(.+)$/
        );
        if (!cond) {
          return {
            error:
              "WHERE koşulu biçimi: alan = değer, IN (...), LIKE veya IS [NOT] NULL (örn. mode = 'classic')",
          };
        }
        const [, field, op, rawValue] = cond;
        const colErr = assertValidColumn(field);
        if (colErr) return { error: colErr };
        const cleanVal = rawValue.trim().replace(/^['"]|['"]$/g, '');
        const numVal = Number(cleanVal);

        compiledAnd.push((row) => {
          const cell = getOwnCell(row, field);
          if (cell === undefined || cell === null) return false;
          const left = typeof cell === 'number' ? cell : String(cell);
          const right =
            typeof cell === 'number' && Number.isFinite(numVal) ? numVal : cleanVal;
          switch (op) {
            case '=':
              return left === right;
            case '!=':
            case '<>':
              return left !== right;
            case '>':
              return left > right;
            case '<':
              return left < right;
            case '>=':
              return left >= right;
            case '<=':
              return left <= right;
            default:
              return false;
          }
        });
      }
      compiledOr.push(compiledAnd);
    }

    return {
      predicate: (row) =>
        compiledOr.some((andList) => andList.every((fn) => fn(row))),
    };
  }

  private parseAggregateExpression(expr: string): {
    fn: 'COUNT' | 'MAX' | 'MIN' | 'SUM' | 'AVG';
    targetCol: string;
    alias: string;
    coalesceFallback?: number;
  } | null {
    const trimmed = expr.trim();
    const coalesceMatch = trimmed.match(
      /^COALESCE\(\s*((?:COUNT|MAX|MIN|SUM|AVG)\(\s*(?:\*|[a-zA-Z_][a-zA-Z0-9_]*)\s*\))\s*,\s*(-?\d+(?:\.\d+)?)\s*\)(?:\s+AS\s+([a-zA-Z_][a-zA-Z0-9_]*))?$/i
    );
    const innerExpr = coalesceMatch ? coalesceMatch[1] : trimmed;
    const coalesceFallback = coalesceMatch ? Number(coalesceMatch[2]) : undefined;
    const outerAlias = coalesceMatch ? coalesceMatch[3] : undefined;

    const aggMatch = innerExpr
      .trim()
      .match(
        /^(COUNT|MAX|MIN|SUM|AVG)\(\s*(\*|[a-zA-Z_][a-zA-Z0-9_]*)\s*\)(?:\s+AS\s+([a-zA-Z_][a-zA-Z0-9_]*))?$/i
      );
    if (!aggMatch) return null;

    const fn = aggMatch[1].toUpperCase() as 'COUNT' | 'MAX' | 'MIN' | 'SUM' | 'AVG';
    const targetCol = aggMatch[2];
    const alias =
      outerAlias ||
      aggMatch[3] ||
      `${fn.toLowerCase()}_${targetCol === '*' ? 'all' : targetCol}`;

    return { fn, targetCol, alias, coalesceFallback };
  }

  private computeAggregateValue(
    rows: Record<string, unknown>[],
    fn: 'COUNT' | 'MAX' | 'MIN' | 'SUM' | 'AVG',
    targetCol: string,
    coalesceFallback?: number
  ): number | null {
    let aggValue: number | null = 0;

    if (fn === 'COUNT') {
      aggValue =
        targetCol === '*'
          ? rows.length
          : rows.filter((r) => {
              const v = getOwnCell(r, targetCol);
              return v !== null && v !== undefined;
            }).length;
    } else {
      const nums = rows
        .map((r) => {
          const rawVal = getOwnCell(r, targetCol);
          return rawVal === null || rawVal === undefined ? Number.NaN : Number(rawVal);
        })
        .filter((n) => Number.isFinite(n));
      if (nums.length === 0) {
        aggValue = fn === 'SUM' ? 0 : null;
      } else if (fn === 'MAX') {
        aggValue = Math.max(...nums);
      } else if (fn === 'MIN') {
        aggValue = Math.min(...nums);
      } else if (fn === 'SUM') {
        aggValue = nums.reduce((a, b) => a + b, 0);
      } else if (fn === 'AVG') {
        aggValue = Number(
          (nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(2)
        );
      }
    }

    if (aggValue === null && coalesceFallback !== undefined) {
      return coalesceFallback;
    }
    return aggValue;
  }

  public runCustomReadQuery(sql: string): CustomQueryResult {
    this.init();
    const t0 = nowMs();

    if (typeof sql !== 'string' || sql.length > MAX_SQL_LENGTH) {
      return {
        columns: [],
        rows: [],
        rowCount: 0,
        durationMs: 0,
        error: `SQL sorgusu en fazla ${MAX_SQL_LENGTH} karakter olabilir.`,
      };
    }

    if (sql.includes('\0')) {
      return {
        columns: [],
        rows: [],
        rowCount: 0,
        durationMs: 0,
        error: 'Geçersiz karakter içeren SQL sorgusu reddedildi.',
      };
    }

    const trimmed = sql.trim().replace(/;+\s*$/, '');

    if (!trimmed) {
      return {
        columns: [],
        rows: [],
        rowCount: 0,
        durationMs: 0,
        error: 'Boş SQL sorgusu çalıştırılamaz.',
      };
    }

    if (!/^SELECT\b/i.test(trimmed)) {
      return {
        columns: [],
        rows: [],
        rowCount: 0,
        durationMs: 0,
        error:
          'Güvenlik kısıtı: Konsoldan yalnızca salt-okunur SELECT sorguları çalıştırılabilir.',
      };
    }

    const safetyError = findUnsafeSqlToken(trimmed);
    if (safetyError) {
      return {
        columns: [],
        rows: [],
        rowCount: 0,
        durationMs: 0,
        error: safetyError,
      };
    }

    const match = trimmed.match(
      /^SELECT\s+(.+?)\s+FROM\s+([a-zA-Z_][a-zA-Z0-9_]*)(?:\s+WHERE\s+(.+?))?(?:\s+GROUP\s+BY\s+([a-zA-Z_][a-zA-Z0-9_]*))?(?:\s+ORDER\s+BY\s+(.+?))?(?:\s+LIMIT\s+(\d+))?$/i
    );

    if (!match) {
      return {
        columns: [],
        rows: [],
        rowCount: 0,
        durationMs: 0,
        error:
          'Desteklenen söz dizimi: SELECT <alanlar|*> FROM <tablo> [WHERE <koşul>] [GROUP BY <alan>] [ORDER BY <alan> [ASC|DESC]] [LIMIT <sayı>]',
      };
    }

    const [
      ,
      selectClause,
      rawTable,
      whereClause,
      groupClause,
      orderClause,
      limitStr,
    ] = match;
    const tableName = rawTable.toLowerCase();

    let sourceRows: Record<string, unknown>[];
    let allowedCols: ReadonlySet<string>;
    if (tableName === 'sqlite_master') {
      allowedCols = TABLE_COLUMNS.sqlite_master;
      sourceRows = (
        [
          'leaderboard',
          'telemetry',
          'consent_records',
          'adventure_state',
        ] as TableName[]
      )
        .filter((t) => this.tableExists[t])
        .map((t) => ({
          type: 'table',
          name: t,
          tbl_name: t,
          row_count: this.schema.tables[t].length,
        }));
    } else if (
      tableName === 'leaderboard' ||
      tableName === 'telemetry' ||
      tableName === 'consent_records' ||
      tableName === 'adventure_state'
    ) {
      allowedCols = TABLE_COLUMNS[tableName];
      sourceRows = (this.schema.tables[tableName] as TableRow[]).map((row) => ({
        ...row,
      }));
    } else {
      return {
        columns: [],
        rows: [],
        rowCount: 0,
        durationMs: 0,
        error: `Bilinmeyen tablo: "${rawTable}". Mevcut tablolar: leaderboard, telemetry, consent_records, adventure_state, sqlite_master`,
      };
    }

    const failQuery = (errorMsg: string): CustomQueryResult => ({
      columns: [],
      rows: [],
      rowCount: 0,
      durationMs: 0,
      error: errorMsg,
    });

    const isSelectAll = selectClause.trim() === '*';
    const selectItems = isSelectAll ? [] : this.splitTopLevelCommas(selectClause);
    const parsedSelect = selectItems.map((expr) => ({
      raw: expr,
      agg: this.parseAggregateExpression(expr),
    }));

    for (const item of parsedSelect) {
      if (item.agg) {
        if (
          item.agg.targetCol !== '*' &&
          (!isSafeIdentifier(item.agg.targetCol) || !allowedCols.has(item.agg.targetCol))
        ) {
          return failQuery(`Bilinmeyen toplama sütunu: "${item.agg.targetCol}"`);
        }
        if (!isSafeIdentifier(item.agg.alias)) {
          return failQuery(`Geçersiz sütun takma adı: "${item.agg.alias}"`);
        }
      } else {
        const aliasMatch = item.raw.match(
          /^([a-zA-Z_][a-zA-Z0-9_]*)(?:\s+AS\s+([a-zA-Z_][a-zA-Z0-9_]*))?$/i
        );
        if (!aliasMatch) {
          return failQuery(`Geçersiz SELECT ifadesi: "${item.raw}"`);
        }
        const srcCol = aliasMatch[1];
        const dstCol = aliasMatch[2] || srcCol;
        if (!isSafeIdentifier(srcCol) || !allowedCols.has(srcCol)) {
          return failQuery(`Bilinmeyen veya izin verilmeyen sütun: "${srcCol}"`);
        }
        if (!isSafeIdentifier(dstCol)) {
          return failQuery(`Geçersiz sütun takma adı: "${dstCol}"`);
        }
      }
    }

    const hasAggregates = parsedSelect.some((item) => item.agg !== null);
    const allAggregates =
      parsedSelect.length > 0 && parsedSelect.every((item) => item.agg !== null);

    if (hasAggregates && !allAggregates && !groupClause) {
      return failQuery(
        'Toplama (COUNT/MAX/MIN/SUM/AVG) ile normal sütunları birlikte seçerken GROUP BY kullanılmalıdır.'
      );
    }

    if (groupClause) {
      const gCol = groupClause.trim();
      if (!isSafeIdentifier(gCol) || !allowedCols.has(gCol)) {
        return failQuery(`Bilinmeyen veya izin verilmeyen GROUP BY sütunu: "${gCol}"`);
      }
    }

    let filtered = sourceRows;
    if (whereClause) {
      const compiled = this.compileWhereClause(whereClause, allowedCols);
      if (compiled.error || !compiled.predicate) {
        return failQuery(compiled.error || 'Geçersiz WHERE koşulu.');
      }
      filtered = filtered.filter(compiled.predicate);
    }

    let workingRows = filtered;
    let columns: string[];
    let preProjected = false;

    if (groupClause) {
      const groupCol = groupClause.trim();
      const buckets = new Map<string, Record<string, unknown>[]>();
      for (const row of filtered) {
        const cellVal = getOwnCell(row, groupCol);
        const key = String(cellVal ?? '__NULL__');
        const bucket = buckets.get(key);
        if (bucket) {
          bucket.push(row);
        } else {
          buckets.set(key, [row]);
        }
      }

      const items = isSelectAll ? [{ raw: groupCol, agg: null }] : parsedSelect;

      columns = [];
      const groupedRows: Record<string, unknown>[] = [];
      for (const bucket of buckets.values()) {
        const outRow: Record<string, unknown> = {};
        for (const item of items) {
          if (item.agg) {
            if (!columns.includes(item.agg.alias)) columns.push(item.agg.alias);
            outRow[item.agg.alias] = this.computeAggregateValue(
              bucket,
              item.agg.fn,
              item.agg.targetCol,
              item.agg.coalesceFallback
            );
          } else {
            const aliasMatch = item.raw.match(
              /^([a-zA-Z_][a-zA-Z0-9_]*)(?:\s+AS\s+([a-zA-Z_][a-zA-Z0-9_]*))?$/i
            );
            const colName = aliasMatch ? aliasMatch[1] : item.raw;
            const outName = aliasMatch?.[2] || colName;
            if (!columns.includes(outName)) columns.push(outName);
            outRow[outName] = bucket[0] ? (getOwnCell(bucket[0], colName) ?? null) : null;
          }
        }
        groupedRows.push(outRow);
      }

      workingRows = groupedRows;
      preProjected = true;
    } else if (allAggregates && hasAggregates) {
      columns = [];
      const outRow: Record<string, unknown> = {};
      for (const item of parsedSelect) {
        if (!item.agg) continue;
        columns.push(item.agg.alias);
        outRow[item.agg.alias] = this.computeAggregateValue(
          filtered,
          item.agg.fn,
          item.agg.targetCol,
          item.agg.coalesceFallback
        );
      }
      workingRows = [outRow];
      preProjected = true;
    } else {
      columns = isSelectAll
        ? workingRows.length > 0
          ? Object.keys(workingRows[0])
          : Array.from(allowedCols)
        : selectItems.map((c) => {
            const aliasMatch = c.match(
              /^([a-zA-Z_][a-zA-Z0-9_]*)\s+AS\s+([a-zA-Z_][a-zA-Z0-9_]*)$/i
            );
            return aliasMatch ? aliasMatch[2] : c;
          });
    }

    if (orderClause) {
      const orderTerms = this.splitTopLevelCommas(orderClause);
      const parsedOrder: Array<{ field: string; desc: boolean }> = [];
      for (const term of orderTerms) {
        const orderMatch = term.match(/^([a-zA-Z_][a-zA-Z0-9_]*)(?:\s+(ASC|DESC))?$/i);
        if (!orderMatch) {
          return failQuery(`Geçersiz ORDER BY ifadesi: "${term}"`);
        }
        const sortField = orderMatch[1];
        const fieldAllowed = preProjected
          ? columns.includes(sortField)
          : allowedCols.has(sortField);
        if (!isSafeIdentifier(sortField) || !fieldAllowed) {
          return failQuery(`Bilinmeyen veya izin verilmeyen ORDER BY sütunu: "${sortField}"`);
        }
        parsedOrder.push({
          field: sortField,
          desc: /^DESC$/i.test(orderMatch[2] || 'ASC'),
        });
      }

      workingRows = [...workingRows].sort((a, b) => {
        for (const { field, desc } of parsedOrder) {
          const av = getOwnCell(a, field);
          const bv = getOwnCell(b, field);
          if (av === bv) continue;
          if (av === null || av === undefined) return 1;
          if (bv === null || bv === undefined) return -1;
          const cmp =
            typeof av === 'number' && typeof bv === 'number'
              ? av - bv
              : String(av).localeCompare(String(bv));
          if (cmp !== 0) return desc ? -cmp : cmp;
        }
        return 0;
      });
    }

    if (limitStr) {
      const limit = safeFiniteInt(Number.parseInt(limitStr, 10), 0, 500, 100);
      workingRows = workingRows.slice(0, limit);
    }

    let projectedRows: Record<string, unknown>[];
    if (preProjected || isSelectAll) {
      projectedRows = workingRows;
    } else {
      projectedRows = workingRows.map((row) => {
        const projected: Record<string, unknown> = {};
        for (const rawCol of selectItems) {
          const aliasMatch = rawCol.match(
            /^([a-zA-Z_][a-zA-Z0-9_]*)\s+AS\s+([a-zA-Z_][a-zA-Z0-9_]*)$/i
          );
          const srcCol = aliasMatch ? aliasMatch[1] : rawCol;
          const dstCol = aliasMatch ? aliasMatch[2] : rawCol;
          projected[dstCol] = getOwnCell(row, srcCol) ?? null;
        }
        return projected;
      });
    }

    const durationMs = Math.max(0.01, Number((nowMs() - t0).toFixed(2)));
    this.recordLog(trimmed + ';', t0, projectedRows.length);

    return {
      columns,
      rows: projectedRows,
      rowCount: projectedRows.length,
      durationMs,
    };
  }
}

export const gridSqliteDb = new GridSqliteDatabase();
