import { ACTIVE_SESSION_KEY } from '../db/sqliteDb';
import type { ActiveGameSession } from '../types/game';

export const PLAYER_ACCOUNT_KEY = 'griddash_player_account_v1';
export const SOUND_MUTED_KEY = 'griddash_sound_muted_v1';
export const TUTORIAL_SEEN_KEY = 'griddash_tutorial_seen_v1';
export const AVATAR_PRESETS = ['👑', '🚀', '⚡', '🔥', '💎', '🎮'] as const;
export const MAX_AVATAR_DATA_URL_LENGTH = 60000;
const MAX_UPLOAD_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_UPLOAD_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);
const VALID_BLOCK_COLORS = new Set<string>([
  'emerald',
  'cyan',
  'amber',
  'rose',
  'violet',
  'orange',
  'blue',
]);

export function isSafeRasterAvatarDataUrl(val: unknown): val is string {
  return (
    typeof val === 'string' &&
    val.length <= MAX_AVATAR_DATA_URL_LENGTH &&
    /^data:image\/(?:png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(val)
  );
}

function safeFiniteInt(val: unknown, min: number, max: number, fallback: number): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(num)));
}

function isValidPersistedGrid(grid: unknown): grid is ActiveGameSession['grid'] {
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

function sanitizePersistedTray(tray: unknown): ActiveGameSession['tray'] | null {
  if (!Array.isArray(tray) || tray.length !== 3) return null;
  const result: ActiveGameSession['tray'] = [];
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
        color: s.color as ActiveGameSession['tray'][number]['shape']['color'],
        matrix,
        cellCount: ones,
      },
    });
  }
  return result;
}

export interface PlayerAccountProfile {
  playerName: string;
  username: string;
  avatarDataUrl: string | null;
  avatarPreset: string;
  updatedAt: string;
}

const INITIAL_POWERUPS = {
  bomb: 2,
  rotate: 3,
  refresh: 2,
};

export function loadPlayerAccount(): PlayerAccountProfile {
  const fallbackName =
    typeof window !== 'undefined' && window.localStorage
      ? window.localStorage.getItem('griddash_player_name') || 'Blok Ustası'
      : 'Blok Ustası';

  const fallback: PlayerAccountProfile = {
    playerName: fallbackName,
    username: '',
    avatarDataUrl: null,
    avatarPreset: '👑',
    updatedAt: new Date().toISOString(),
  };

  if (typeof window === 'undefined' || !window.localStorage) return fallback;
  try {
    const raw = window.localStorage.getItem(PLAYER_ACCOUNT_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const sanitized: PlayerAccountProfile = {
      playerName:
        typeof parsed.playerName === 'string' && parsed.playerName.trim()
          ? parsed.playerName.trim().slice(0, 24)
          : fallbackName,
      username:
        typeof parsed.username === 'string'
          ? parsed.username.trim().replace(/^@+/, '').slice(0, 24)
          : '',
      avatarDataUrl: isSafeRasterAvatarDataUrl(parsed.avatarDataUrl)
        ? parsed.avatarDataUrl
        : null,
      avatarPreset:
        typeof parsed.avatarPreset === 'string' && parsed.avatarPreset.trim()
          ? parsed.avatarPreset.trim().slice(0, 4)
          : '👑',
      updatedAt:
        typeof parsed.updatedAt === 'string' && parsed.updatedAt
          ? parsed.updatedAt
          : new Date().toISOString(),
    };

    // Immediately strip any legacy plaintext password key from localStorage
    if (Object.prototype.hasOwnProperty.call(parsed, 'password')) {
      window.localStorage.setItem(PLAYER_ACCOUNT_KEY, JSON.stringify(sanitized));
    }
    return sanitized;
  } catch {
    return fallback;
  }
}

export function savePlayerAccount(profile: PlayerAccountProfile): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const sanitized: PlayerAccountProfile = {
      playerName: profile.playerName.trim().slice(0, 24) || 'Blok Ustası',
      username: profile.username.trim().replace(/^@+/, '').slice(0, 24),
      avatarDataUrl: isSafeRasterAvatarDataUrl(profile.avatarDataUrl)
        ? profile.avatarDataUrl
        : null,
      avatarPreset: profile.avatarPreset.trim().slice(0, 4) || '👑',
      updatedAt: profile.updatedAt || new Date().toISOString(),
    };
    window.localStorage.setItem(PLAYER_ACCOUNT_KEY, JSON.stringify(sanitized));
    window.localStorage.setItem('griddash_player_name', sanitized.playerName);
  } catch {
    // Ignore storage quota errors
  }
}

export function clearPlayerAccount(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(PLAYER_ACCOUNT_KEY);
    window.localStorage.removeItem('griddash_player_name');
  } catch {
    // Ignore storage failures
  }
}

export function loadSoundMuted(): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    return window.localStorage.getItem(SOUND_MUTED_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveSoundMuted(muted: boolean): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(SOUND_MUTED_KEY, muted ? '1' : '0');
  } catch {
    // Ignore storage errors
  }
}

export function hasSeenTutorial(): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    return window.localStorage.getItem(TUTORIAL_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

export function markTutorialSeen(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(TUTORIAL_SEEN_KEY, '1');
  } catch {
    // Ignore storage errors
  }
}

export function resizeImageFileToDataUrl(file: File, maxSize = 140): Promise<string> {
  return new Promise((resolve, reject) => {
    if (file.size > MAX_UPLOAD_FILE_BYTES) {
      reject(new Error('Görsel dosyası çok büyük (en fazla 5 MB).'));
      return;
    }
    if (file.type && !ALLOWED_UPLOAD_MIME_TYPES.has(file.type.toLowerCase())) {
      reject(new Error('Desteklenmeyen görsel türü. Yalnızca PNG, JPEG veya WEBP yükleyin.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Görsel dosyası okunamadı.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Geçersiz görsel formatı.'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = maxSize;
        canvas.height = maxSize;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Görsel işleme bağlamı oluşturulamadı.'));
          return;
        }
        const side = Math.min(img.width, img.height);
        const sx = Math.max(0, Math.floor((img.width - side) / 2));
        const sy = Math.max(0, Math.floor((img.height - side) / 2));
        ctx.clearRect(0, 0, maxSize, maxSize);
        ctx.drawImage(img, sx, sy, side, side, 0, 0, maxSize, maxSize);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export function loadActiveSession(): ActiveGameSession | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(ACTIVE_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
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
    const powerUps = {
      bomb: safeFiniteInt(rawPw.bomb, 0, 999, INITIAL_POWERUPS.bomb),
      rotate: safeFiniteInt(rawPw.rotate, 0, 999, INITIAL_POWERUPS.rotate),
      refresh: safeFiniteInt(rawPw.refresh, 0, 999, INITIAL_POWERUPS.refresh),
    };

    return {
      mode: parsed.mode,
      level: safeFiniteInt(parsed.level, 1, 9999, 1),
      grid: parsed.grid,
      tray,
      score: safeFiniteInt(parsed.score, 0, 100000000, 0),
      adventureTotalScore: safeFiniteInt(parsed.adventureTotalScore, 0, 100000000, 0),
      combo: safeFiniteInt(parsed.combo, 0, 100000, 0),
      maxCombo: safeFiniteInt(parsed.maxCombo, 0, 100000, 0),
      linesCleared: safeFiniteInt(parsed.linesCleared, 0, 10000000, 0),
      totalLinesRun: safeFiniteInt(parsed.totalLinesRun, 0, 10000000, 0),
      movesCount,
      powerUps,
      reviveUsedThisRun: Boolean(parsed.reviveUsedThisRun),
      updatedAt:
        typeof parsed.updatedAt === 'string' && parsed.updatedAt.trim()
          ? parsed.updatedAt.slice(0, 64)
          : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function saveActiveSession(session: ActiveGameSession): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearActiveSession(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(ACTIVE_SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
}
