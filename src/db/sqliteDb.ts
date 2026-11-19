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
  if (typeof val === 'number') return String(val);
  if (typeof val === 'boolean') return val ? '1' : '0';
  return `'${String(val).replace(/'/g, "''")}'`;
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
      if (parsed && parsed.tables && parsed.sequences) {
        this.schema = {
          tables: {
            leaderboard: Array.isArray(parsed.tables.leaderboard)
              ? parsed.tables.leaderboard
              : [],
            telemetry: Array.isArray(parsed.tables.telemetry)
              ? parsed.tables.telemetry
              : [],
            consent_records: Array.isArray(parsed.tables.consent_records)
              ? parsed.tables.consent_records
              : [],
            adventure_state: Array.isArray(parsed.tables.adventure_state)
              ? parsed.tables.adventure_state
              : [],
          },
          sequences: {
            leaderboard: Number(parsed.sequences.leaderboard) || 0,
            telemetry: Number(parsed.sequences.telemetry) || 0,
            consent_records: Number(parsed.sequences.consent_records) || 0,
            adventure_state: Number(parsed.sequences.adventure_state) || 0,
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
      mode,
      score: Math.max(0, Math.floor(score)),
      max_combo: Math.max(0, Math.floor(maxCombo)),
      lines_cleared: Math.max(0, Math.floor(linesCleared)),
      level_reached: Math.max(1, Math.floor(levelReached)),
      played_at: nowIso(),
    };

    this.schema.tables.leaderboard.push(row);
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
    const safeLimit = Math.max(1, Math.min(100, Math.floor(limit)));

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

    const rows = mode
      ? this.schema.tables.leaderboard.filter((r) => r.mode === mode)
      : this.schema.tables.leaderboard;

    const best = rows.reduce((max, r) => (r.score > max ? r.score : max), 0);
    const sql = mode
      ? `SELECT COALESCE(MAX(score), 0) AS high_score FROM leaderboard WHERE mode = ${escapeSqlLiteral(
          mode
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

    const serializedPayload = JSON.stringify(payload ?? {});
    const row: TelemetryRow = {
      id: this.schema.sequences.telemetry,
      event_type: eventType,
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

    const nextLevel = Math.max(1, Math.floor(currentLevel));
    const bestLevel = Math.max(prev.bestLevelReached, nextLevel);
    const totalStars = prev.totalStars + Math.max(0, Math.floor(starsIncrement));
    const nextCumulative =
      cumulativeScore !== undefined
        ? Math.max(0, Math.floor(cumulativeScore))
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
    whereClause: string
  ): { error?: string; predicate?: (row: Record<string, unknown>) => boolean } {
    const orBranches = whereClause.split(/\s+OR\s+/i);
    const compiledOr: Array<Array<(row: Record<string, unknown>) => boolean>> = [];

    for (const branch of orBranches) {
      const andPredicates = branch.split(/\s+AND\s+/i);
      const compiledAnd: Array<(row: Record<string, unknown>) => boolean> = [];

      for (const rawPred of andPredicates) {
        const pred = rawPred.trim();

        const isNullMatch = pred.match(
          /^([a-zA-Z_][a-zA-Z0-9_]*)\s+IS\s+(NOT\s+)?NULL$/i
        );
        if (isNullMatch) {
          const [, field, notKw] = isNullMatch;
          const negate = Boolean(notKw);
          compiledAnd.push((row) => {
            const isNull = row[field] === null || row[field] === undefined;
            return negate ? !isNull : isNull;
          });
          continue;
        }

        const inMatch = pred.match(
          /^([a-zA-Z_][a-zA-Z0-9_]*)\s+(NOT\s+)?IN\s*\((.+)\)$/i
        );
        if (inMatch) {
          const [, field, notKw, rawList] = inMatch;
          const negate = Boolean(notKw);
          const vals = this.splitTopLevelCommas(rawList).map((v) =>
            v.trim().replace(/^['"]|['"]$/g, '')
          );
          compiledAnd.push((row) => {
            const cell = row[field];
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
          const cleanPattern = rawPattern.trim().replace(/^['"]|['"]$/g, '');
          const escaped = cleanPattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const regexStr = `^${escaped.replace(/%/g, '.*').replace(/_/g, '.')}$`;
          const re = new RegExp(regexStr, 'i');
          compiledAnd.push((row) => {
            const cell = row[field];
            return cell !== undefined && cell !== null && re.test(String(cell));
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
        const cleanVal = rawValue.trim().replace(/^['"]|['"]$/g, '');
        const numVal = Number(cleanVal);

        compiledAnd.push((row) => {
          const cell = row[field];
          if (cell === undefined || cell === null) return false;
          const left = typeof cell === 'number' ? cell : String(cell);
          const right =
            typeof cell === 'number' && !Number.isNaN(numVal) ? numVal : cleanVal;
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
          : rows.filter((r) => r[targetCol] !== null && r[targetCol] !== undefined)
              .length;
    } else {
      const nums = rows
        .map((r) => Number(r[targetCol]))
        .filter((n) => !Number.isNaN(n));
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

    if (
      /\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|TRUNCATE|ATTACH|PRAGMA)\b/i.test(
        trimmed
      )
    ) {
      return {
        columns: [],
        rows: [],
        rowCount: 0,
        durationMs: 0,
        error: 'Salt-okunur SELECT konsolunda veri değiştirme ifadelerine izin verilmez.',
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
    if (tableName === 'sqlite_master') {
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

    let filtered = sourceRows;
    if (whereClause) {
      const compiled = this.compileWhereClause(whereClause);
      if (compiled.error || !compiled.predicate) {
        return {
          columns: [],
          rows: [],
          rowCount: 0,
          durationMs: 0,
          error: compiled.error || 'Geçersiz WHERE koşulu.',
        };
      }
      filtered = filtered.filter(compiled.predicate);
    }

    const selectItems =
      selectClause.trim() === '*' ? [] : this.splitTopLevelCommas(selectClause);
    const parsedSelect = selectItems.map((expr) => ({
      raw: expr,
      agg: this.parseAggregateExpression(expr),
    }));
    const hasAggregates = parsedSelect.some((item) => item.agg !== null);
    const allAggregates =
      parsedSelect.length > 0 && parsedSelect.every((item) => item.agg !== null);

    let workingRows = filtered;
    let columns: string[];
    let preProjected = false;

    if (groupClause) {
      const groupCol = groupClause.trim();
      const buckets = new Map<string, Record<string, unknown>[]>();
      for (const row of filtered) {
        const key = String(row[groupCol] ?? '__NULL__');
        const bucket = buckets.get(key);
        if (bucket) {
          bucket.push(row);
        } else {
          buckets.set(key, [row]);
        }
      }

      const items =
        selectClause.trim() === '*'
          ? [{ raw: groupCol, agg: null }]
          : parsedSelect;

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
            outRow[outName] = bucket[0]?.[colName] ?? null;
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
      columns =
        selectClause.trim() === '*'
          ? workingRows.length > 0
            ? Object.keys(workingRows[0])
            : []
          : selectItems.map((c) => {
              const aliasMatch = c.match(
                /^([a-zA-Z_][a-zA-Z0-9_]*)\s+AS\s+([a-zA-Z_][a-zA-Z0-9_]*)$/i
              );
              return aliasMatch ? aliasMatch[2] : c;
            });
    }

    if (orderClause) {
      const firstOrder = orderClause.split(',')[0].trim();
      const orderParts = firstOrder.split(/\s+/);
      const sortField = orderParts[0];
      const desc = /^DESC$/i.test(orderParts[1] || 'ASC');
      workingRows = [...workingRows].sort((a, b) => {
        const av = a[sortField];
        const bv = b[sortField];
        if (av === bv) return 0;
        if (av === null || av === undefined) return 1;
        if (bv === null || bv === undefined) return -1;
        const cmp =
          typeof av === 'number' && typeof bv === 'number'
            ? av - bv
            : String(av).localeCompare(String(bv));
        return desc ? -cmp : cmp;
      });
    }

    if (limitStr) {
      const limit = Math.max(0, Number.parseInt(limitStr, 10));
      workingRows = workingRows.slice(0, limit);
    }

    let projectedRows: Record<string, unknown>[];
    if (preProjected || selectClause.trim() === '*') {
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
          projected[dstCol] = row[srcCol] ?? null;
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
