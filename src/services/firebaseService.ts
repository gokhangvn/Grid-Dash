import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  deleteUser,
  getAuth,
  onAuthStateChanged,
  signInAnonymously,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  setDoc,
  where,
  type Firestore,
} from 'firebase/firestore';
import type { AdventureState, AggregateStats, GameMode } from '../types/game';
import { isAppLanguage } from '../i18n/translations';
import { isSafeRasterAvatarDataUrl, type PlayerAccountProfile } from '../utils/storage';

function safeFiniteInt(val: unknown, min: number, max: number, fallback: number): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(num)));
}

const env: Record<string, string | undefined> =
  (typeof import.meta !== 'undefined' &&
    (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env) ||
  {};

const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY?.trim() || '',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN?.trim() || '',
  projectId: env.VITE_FIREBASE_PROJECT_ID?.trim() || '',
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET?.trim() || '',
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() || '',
  appId: env.VITE_FIREBASE_APP_ID?.trim() || '',
};

const databaseId = env.VITE_FIREBASE_DATABASE_ID?.trim() || '';

export interface FirebaseUserSummary {
  uid: string;
  email: string | null;
  displayName: string | null;
  isAnonymous: boolean;
}

export interface CloudUserProfile {
  displayName: string;
  username: string;
  avatarDataUrl: string | null;
  avatarPreset: string;
  language: string;
  bestClassicScore: number;
  bestAdventureScore: number;
  totalGames: number;
  totalLinesCleared: number;
  highestCombo: number;
  highestLevel: number;
  adventureCurrentLevel: number;
  adventureBestLevel: number;
  adventureTotalStars: number;
  adventureCumulativeScore: number;
  updatedAt: string;
  createdAt: string;
}

export interface GlobalLeaderboardEntry {
  id: string;
  uid: string;
  displayName: string;
  username: string;
  avatarPreset: string;
  mode: GameMode;
  score: number;
  maxCombo: number;
  linesCleared: number;
  levelReached: number;
  updatedAt: string;
}

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedDb: Firestore | null = null;

export function isFirebaseConfigured(): boolean {
  return Boolean(
    firebaseConfig.apiKey &&
      firebaseConfig.authDomain &&
      firebaseConfig.projectId &&
      firebaseConfig.appId
  );
}

function ensureFirebaseClients(): { app: FirebaseApp; auth: Auth; db: Firestore } | null {
  if (!isFirebaseConfigured()) {
    return null;
  }
  if (!cachedApp) {
    cachedApp = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
  }
  if (!cachedAuth) {
    cachedAuth = getAuth(cachedApp);
  }
  if (!cachedDb) {
    cachedDb = databaseId ? getFirestore(cachedApp, databaseId) : getFirestore(cachedApp);
  }
  return { app: cachedApp, auth: cachedAuth, db: cachedDb };
}

function toUserSummary(user: User | null): FirebaseUserSummary | null {
  if (!user) return null;
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    isAnonymous: user.isAnonymous,
  };
}

export function subscribeAuthState(
  callback: (user: FirebaseUserSummary | null) => void
): () => void {
  const clients = ensureFirebaseClients();
  if (!clients) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(clients.auth, (user) => {
    callback(toUserSummary(user));
  });
}

export async function signUpWithEmail(
  email: string,
  password: string,
  displayName: string,
  username: string,
  avatarPreset = '👑',
  language = 'tr'
): Promise<FirebaseUserSummary> {
  const clients = ensureFirebaseClients();
  if (!clients) {
    throw new Error('Firebase is not configured.');
  }
  const cleanName = displayName.trim().slice(0, 24) || 'Blok Ustası';
  const cleanUsername = username.trim().replace(/^@+/, '').slice(0, 24);
  const cred = await createUserWithEmailAndPassword(clients.auth, email.trim(), password);
  await updateProfile(cred.user, { displayName: cleanName });

  const now = new Date().toISOString();
  const initialDoc: CloudUserProfile = {
    displayName: cleanName,
    username: cleanUsername,
    avatarDataUrl: null,
    avatarPreset: avatarPreset.trim().slice(0, 8) || '👑',
    language: isAppLanguage(language) ? language : 'tr',
    bestClassicScore: 0,
    bestAdventureScore: 0,
    totalGames: 0,
    totalLinesCleared: 0,
    highestCombo: 0,
    highestLevel: 1,
    adventureCurrentLevel: 1,
    adventureBestLevel: 1,
    adventureTotalStars: 0,
    adventureCumulativeScore: 0,
    createdAt: now,
    updatedAt: now,
  };

  await setDoc(doc(clients.db, 'users', cred.user.uid), initialDoc, { merge: true });
  return {
    uid: cred.user.uid,
    email: cred.user.email,
    displayName: cleanName,
    isAnonymous: cred.user.isAnonymous,
  };
}

export async function signInWithEmail(
  email: string,
  password: string
): Promise<FirebaseUserSummary> {
  const clients = ensureFirebaseClients();
  if (!clients) {
    throw new Error('Firebase is not configured.');
  }
  const cred = await signInWithEmailAndPassword(clients.auth, email.trim(), password);
  return {
    uid: cred.user.uid,
    email: cred.user.email,
    displayName: cred.user.displayName,
    isAnonymous: cred.user.isAnonymous,
  };
}

export async function signInAsGuest(): Promise<FirebaseUserSummary> {
  const clients = ensureFirebaseClients();
  if (!clients) {
    throw new Error('Firebase is not configured.');
  }
  const cred = await signInAnonymously(clients.auth);
  return {
    uid: cred.user.uid,
    email: cred.user.email,
    displayName: cred.user.displayName,
    isAnonymous: cred.user.isAnonymous,
  };
}

export async function signOutFirebase(): Promise<void> {
  const clients = ensureFirebaseClients();
  if (!clients) return;
  await signOut(clients.auth);
}

export async function fetchUserProfileFromCloud(uid: string): Promise<CloudUserProfile | null> {
  const clients = ensureFirebaseClients();
  if (!clients || !uid) return null;
  const snap = await getDoc(doc(clients.db, 'users', uid));
  if (!snap.exists()) return null;
  const data = snap.data() as Partial<CloudUserProfile>;
  return {
    displayName: typeof data.displayName === 'string' && data.displayName ? data.displayName : 'Blok Ustası',
    username: typeof data.username === 'string' ? data.username : '',
    avatarDataUrl: isSafeRasterAvatarDataUrl(data.avatarDataUrl) ? data.avatarDataUrl : null,
    avatarPreset: typeof data.avatarPreset === 'string' && data.avatarPreset ? data.avatarPreset : '👑',
    language: isAppLanguage(data.language) ? data.language : 'tr',
    bestClassicScore: safeFiniteInt(data.bestClassicScore, 0, 100000000, 0),
    bestAdventureScore: safeFiniteInt(data.bestAdventureScore, 0, 100000000, 0),
    totalGames: safeFiniteInt(data.totalGames, 0, 10000000, 0),
    totalLinesCleared: safeFiniteInt(data.totalLinesCleared, 0, 10000000, 0),
    highestCombo: safeFiniteInt(data.highestCombo, 0, 10000, 0),
    highestLevel: safeFiniteInt(data.highestLevel, 1, 999, 1),
    adventureCurrentLevel: safeFiniteInt(data.adventureCurrentLevel, 1, 999, 1),
    adventureBestLevel: safeFiniteInt(data.adventureBestLevel, 1, 999, 1),
    adventureTotalStars: safeFiniteInt(data.adventureTotalStars, 0, 100000, 0),
    adventureCumulativeScore: safeFiniteInt(data.adventureCumulativeScore, 0, 100000000, 0),
    createdAt: typeof data.createdAt === 'string' && data.createdAt ? data.createdAt : new Date().toISOString(),
    updatedAt: typeof data.updatedAt === 'string' && data.updatedAt ? data.updatedAt : new Date().toISOString(),
  };
}

export async function syncUserProfileToCloud(
  uid: string,
  profile: PlayerAccountProfile,
  stats: AggregateStats,
  adventureState: AdventureState,
  language: string
): Promise<void> {
  const clients = ensureFirebaseClients();
  if (!clients || !uid) return;

  const userRef = doc(clients.db, 'users', uid);
  const existing = await getDoc(userRef);
  const existingData = existing.exists() ? (existing.data() as Partial<CloudUserProfile>) : null;
  const now = new Date().toISOString();

  const safeAvatar = isSafeRasterAvatarDataUrl(profile.avatarDataUrl)
    ? profile.avatarDataUrl
    : null;

  const payload: CloudUserProfile = {
    displayName: profile.playerName.trim().slice(0, 24) || 'Blok Ustası',
    username: profile.username.trim().replace(/^@+/, '').slice(0, 24),
    avatarDataUrl: safeAvatar,
    avatarPreset: profile.avatarPreset.trim().slice(0, 8) || '👑',
    language: isAppLanguage(language) ? language : 'tr',
    bestClassicScore: Math.max(
      safeFiniteInt(stats.bestClassicScore, 0, 100000000, 0),
      safeFiniteInt(existingData?.bestClassicScore, 0, 100000000, 0)
    ),
    bestAdventureScore: Math.max(
      safeFiniteInt(stats.bestAdventureScore, 0, 100000000, 0),
      safeFiniteInt(existingData?.bestAdventureScore, 0, 100000000, 0)
    ),
    totalGames: Math.max(
      safeFiniteInt(stats.totalGames, 0, 10000000, 0),
      safeFiniteInt(existingData?.totalGames, 0, 10000000, 0)
    ),
    totalLinesCleared: Math.max(
      safeFiniteInt(stats.totalLinesCleared, 0, 10000000, 0),
      safeFiniteInt(existingData?.totalLinesCleared, 0, 10000000, 0)
    ),
    highestCombo: Math.max(
      safeFiniteInt(stats.highestCombo, 0, 10000, 0),
      safeFiniteInt(existingData?.highestCombo, 0, 10000, 0)
    ),
    highestLevel: Math.max(
      safeFiniteInt(stats.highestLevel, 1, 999, 1),
      safeFiniteInt(existingData?.highestLevel, 1, 999, 1)
    ),
    adventureCurrentLevel: Math.max(
      safeFiniteInt(adventureState.currentLevel, 1, 999, 1),
      safeFiniteInt(existingData?.adventureCurrentLevel, 1, 999, 1)
    ),
    adventureBestLevel: Math.max(
      safeFiniteInt(adventureState.bestLevelReached, 1, 999, 1),
      safeFiniteInt(existingData?.adventureBestLevel, 1, 999, 1)
    ),
    adventureTotalStars: Math.max(
      safeFiniteInt(adventureState.totalStars, 0, 100000, 0),
      safeFiniteInt(existingData?.adventureTotalStars, 0, 100000, 0)
    ),
    adventureCumulativeScore: Math.max(
      safeFiniteInt(adventureState.cumulativeScore, 0, 100000000, 0),
      safeFiniteInt(existingData?.adventureCumulativeScore, 0, 100000000, 0)
    ),
    createdAt:
      typeof existingData?.createdAt === 'string' && existingData.createdAt
        ? existingData.createdAt
        : now,
    updatedAt: now,
  };

  await setDoc(userRef, payload, { merge: true });
}

export async function publishScoreToGlobalLeaderboard(
  uid: string,
  entry: {
    displayName: string;
    username: string;
    avatarPreset: string;
    mode: GameMode;
    score: number;
    maxCombo: number;
    linesCleared: number;
    levelReached: number;
  }
): Promise<boolean> {
  const clients = ensureFirebaseClients();
  if (!clients || !uid || !Number.isFinite(entry.score) || entry.score <= 0) return false;

  const safeMode: GameMode = entry.mode === 'adventure' ? 'adventure' : 'classic';
  const safeScore = safeFiniteInt(entry.score, 0, 10000000, 0);
  if (safeScore <= 0) return false;

  const docId = `${uid}_${safeMode}`;
  const entryRef = doc(clients.db, 'leaderboard', docId);
  const existing = await getDoc(entryRef);
  const existingScore = existing.exists()
    ? safeFiniteInt((existing.data() as { score?: unknown }).score, 0, 10000000, -1)
    : -1;

  if (existingScore > safeScore) {
    return false;
  }

  await setDoc(entryRef, {
    uid,
    displayName: entry.displayName.trim().slice(0, 24) || 'Blok Ustası',
    username: entry.username.trim().replace(/^@+/, '').slice(0, 24),
    avatarPreset: entry.avatarPreset.trim().slice(0, 8) || '👑',
    mode: safeMode,
    score: safeScore,
    maxCombo: safeFiniteInt(entry.maxCombo, 0, 1000, 0),
    linesCleared: safeFiniteInt(entry.linesCleared, 0, 100000, 0),
    levelReached: safeFiniteInt(entry.levelReached, 1, 999, 1),
    updatedAt: new Date().toISOString(),
  });
  return true;
}

export async function fetchGlobalLeaderboard(
  mode?: GameMode,
  maxRows = 10
): Promise<GlobalLeaderboardEntry[]> {
  const clients = ensureFirebaseClients();
  if (!clients) return [];

  const safeLimit = safeFiniteInt(maxRows, 1, 50, 10);
  const safeFilterMode = mode !== undefined ? (mode === 'adventure' ? 'adventure' : 'classic') : undefined;
  const leaderboardCol = collection(clients.db, 'leaderboard');
  // Standard Firestore query chosen for Standard edition compatibility and offline caching.
  const q = safeFilterMode
    ? query(leaderboardCol, where('mode', '==', safeFilterMode), orderBy('score', 'desc'), limit(safeLimit))
    : query(leaderboardCol, orderBy('score', 'desc'), limit(safeLimit));

  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const data = d.data() as Partial<GlobalLeaderboardEntry>;
    return {
      id: d.id,
      uid: String(data.uid || ''),
      displayName: String(data.displayName || 'Blok Ustası'),
      username: String(data.username || ''),
      avatarPreset: String(data.avatarPreset || '👑'),
      mode: data.mode === 'adventure' ? 'adventure' : 'classic',
      score: safeFiniteInt(data.score, 0, 10000000, 0),
      maxCombo: safeFiniteInt(data.maxCombo, 0, 1000, 0),
      linesCleared: safeFiniteInt(data.linesCleared, 0, 100000, 0),
      levelReached: safeFiniteInt(data.levelReached, 1, 999, 1),
      updatedAt: String(data.updatedAt || ''),
    };
  });
}

export async function deleteCloudUserData(uid: string): Promise<void> {
  const clients = ensureFirebaseClients();
  if (!clients || !uid) return;

  await Promise.allSettled([
    deleteDoc(doc(clients.db, 'users', uid)),
    deleteDoc(doc(clients.db, 'leaderboard', `${uid}_classic`)),
    deleteDoc(doc(clients.db, 'leaderboard', `${uid}_adventure`)),
  ]);

  if (clients.auth.currentUser && clients.auth.currentUser.uid === uid) {
    try {
      await deleteUser(clients.auth.currentUser);
    } catch {
      await signOut(clients.auth).catch(() => {});
    }
  }
}
