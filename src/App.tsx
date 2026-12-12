import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  Bomb,
  Compass,
  Crown,
  Flame,
  Infinity as InfinityIcon,
  Layers,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Undo2,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  AdMobRewardType,
  AggregateStats,
  ConsentPreferences,
  GameMode,
  GameTelemetryEvent,
  GridMatrix,
  LeaderboardRow,
  PowerUpCounts,
  TrayPiece,
} from './types/game';
import {
  COLOR_PALETTE,
  applyBomb3x3,
  calculateOccupancyPct,
  canPlaceAnywhere,
  cloneGrid,
  createAdventureGrid,
  createEmptyGrid,
  generateTray,
  placeAndEvaluate,
  rotateShapeMatrix,
} from './engine/shapes';
import {
  createBurstParticles,
  playBombSound,
  playClearSound,
  playGameOverSound,
  playPickupSound,
  playPlaceSound,
  triggerHaptic,
} from './engine/audioAndParticles.js';
import { gridSqliteDb } from './db/sqliteDb';
import { adMobService, MONETIZATION_CONFIG } from './services/adMobService';
import {
  deleteCloudUserData,
  fetchGlobalLeaderboard,
  fetchUserProfileFromCloud,
  isFirebaseConfigured,
  publishScoreToGlobalLeaderboard,
  signInAsGuest,
  signInWithEmail,
  signOutFirebase,
  signUpWithEmail,
  subscribeAuthState,
  syncUserProfileToCloud,
  type FirebaseUserSummary,
  type GlobalLeaderboardEntry,
} from './services/firebaseService';
import { mountLiveStatsWidget } from './vue-widget/LiveStatsWidget.js';
import { GridDashLogo } from './components/LogoMarks';
import {
  getAdventureLevelTitle,
  getUiTranslations,
  isRtlLanguage,
  loadSavedLanguage,
  persistLanguage,
  type AppLanguage,
} from './i18n/translations';
import {
  GameBoard,
  type BoardBurstParticle,
  type ClearingCellOverlay,
  type FloatingComboPopup,
} from './components/GameBoard';
import {
  AdMobSimulationDialog,
  LegalAndMobileModal,
  type ModalTab,
} from './components/LegalAndMobileModal';
import { TutorialDialog } from './components/TutorialDialog';
import { AdventureLevelModal } from './components/AdventureLevelModal';
import { GameResultModals } from './components/GameResultModals';
import { ProfileModal } from './components/ProfileModal';
import {
  clearActiveSession,
  clearPlayerAccount,
  hasSeenTutorial,
  loadActiveSession,
  loadPlayerAccount,
  loadSoundMuted,
  markTutorialSeen,
  resizeImageFileToDataUrl,
  saveActiveSession,
  savePlayerAccount,
  saveSoundMuted,
  type PlayerAccountProfile,
} from './utils/storage';

const INITIAL_POWERUPS: PowerUpCounts = {
  bomb: 2,
  rotate: 3,
  refresh: 2,
};

const MAX_UNDO_STEPS = 3;

interface UndoSnapshot {
  grid: GridMatrix;
  tray: TrayPiece[];
  score: number;
  combo: number;
  maxCombo: number;
  linesCleared: number;
  totalLinesRun: number;
  movesCount: number;
  powerUps: PowerUpCounts;
}

function cloneTrayPieces(items: TrayPiece[]): TrayPiece[] {
  return items.map((p) => ({
    ...p,
    shape: {
      ...p.shape,
      matrix: p.shape.matrix.map((row) => [...row]),
    },
  }));
}

export function App(): React.ReactElement {
  const { savedSession, savedAdventure, initialAccount, initialMuted } = useMemo(() => {
    gridSqliteDb.init();
    return {
      savedSession: loadActiveSession(),
      savedAdventure: gridSqliteDb.getAdventureState(),
      initialAccount: loadPlayerAccount(),
      initialMuted: loadSoundMuted(),
    };
  }, []);

  const initialMode: GameMode = savedSession ? savedSession.mode : 'classic';
  const initialLevel = savedSession ? savedSession.level : savedAdventure.currentLevel;

  const [consent, setConsent] = useState<ConsentPreferences | null>(() =>
    gridSqliteDb.getConsent()
  );
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [modalTab, setModalTab] = useState<ModalTab>('consent');
  const [isOnboardingModal, setIsOnboardingModal] = useState<boolean>(false);
  const [profileSheetOpen, setProfileSheetOpen] = useState<boolean>(false);
  const [tutorialOpen, setTutorialOpen] = useState<boolean>(false);
  const [levelSelectOpen, setLevelSelectOpen] = useState<boolean>(false);

  const [playerName, setPlayerName] = useState<string>(initialAccount.playerName);
  const [playerUsername, setPlayerUsername] = useState<string>(initialAccount.username);
  const [playerAvatar, setPlayerAvatar] = useState<string | null>(initialAccount.avatarDataUrl);
  const [playerAvatarPreset, setPlayerAvatarPreset] = useState<string>(initialAccount.avatarPreset);
  const [editingName, setEditingName] = useState<boolean>(false);
  const [nameDraft, setNameDraft] = useState<string>(initialAccount.playerName);
  const [accountEditorOpen, setAccountEditorOpen] = useState<boolean>(false);
  const [usernameDraft, setUsernameDraft] = useState<string>(initialAccount.username);
  const [accountSavedNotice, setAccountSavedNotice] = useState<string | null>(null);
  const [confirmProfileReset, setConfirmProfileReset] = useState<boolean>(false);
  const [language, setLanguage] = useState<AppLanguage>(() => loadSavedLanguage());
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const t = useMemo(() => getUiTranslations(language), [language]);
  const [careerStats, setCareerStats] = useState<AggregateStats>(() =>
    gridSqliteDb.getAggregateStats()
  );
  const [bestAdventureLevel, setBestAdventureLevel] = useState<number>(
    savedAdventure.bestLevelReached
  );

  // Firebase Cloud Auth & Firestore state
  const firebaseConfigured = isFirebaseConfigured();
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUserSummary | null>(null);
  const [cloudBusy, setCloudBusy] = useState<boolean>(false);
  const [cloudNotice, setCloudNotice] = useState<string | null>(null);
  const [globalLeaderboard, setGlobalLeaderboard] = useState<GlobalLeaderboardEntry[]>([]);
  const [globalLeaderboardLoading, setGlobalLeaderboardLoading] = useState<boolean>(false);

  const [mode, setMode] = useState<GameMode>(initialMode);
  const [level, setLevel] = useState<number>(initialLevel);
  const [adventureMeta, setAdventureMeta] = useState(() => createAdventureGrid(initialLevel));

  const [grid, setGrid] = useState<GridMatrix>(() =>
    savedSession ? savedSession.grid : createEmptyGrid()
  );
  const [tray, setTray] = useState<TrayPiece[]>(() =>
    savedSession ? savedSession.tray : generateTray(createEmptyGrid())
  );

  const [score, setScore] = useState<number>(savedSession ? savedSession.score : 0);
  const [adventureTotalScore, setAdventureTotalScore] = useState<number>(
    savedSession ? savedSession.adventureTotalScore : savedAdventure.cumulativeScore
  );
  const [highScore, setHighScore] = useState<number>(() =>
    gridSqliteDb.getHighScore(initialMode)
  );
  const [combo, setCombo] = useState<number>(savedSession ? savedSession.combo : 0);
  const [maxCombo, setMaxCombo] = useState<number>(savedSession ? savedSession.maxCombo : 0);
  const [linesCleared, setLinesCleared] = useState<number>(
    savedSession ? savedSession.linesCleared : 0
  );
  const [totalLinesRun, setTotalLinesRun] = useState<number>(
    savedSession ? savedSession.totalLinesRun : 0
  );
  const [movesCount, setMovesCount] = useState<number>(
    savedSession ? savedSession.movesCount : 0
  );

  const [powerUps, setPowerUps] = useState<PowerUpCounts>(
    savedSession ? savedSession.powerUps : { ...INITIAL_POWERUPS }
  );
  const [undoStack, setUndoStack] = useState<UndoSnapshot[]>([]);
  const [bombModeActive, setBombModeActive] = useState<boolean>(false);
  const [rotateModeActive, setRotateModeActive] = useState<boolean>(false);
  const [selectedPieceUid, setSelectedPieceUid] = useState<string | null>(null);
  const [muted, setMuted] = useState<boolean>(initialMuted);

  const [gameOver, setGameOver] = useState<boolean>(false);
  const [gameOverModalOpen, setGameOverModalOpen] = useState<boolean>(false);
  const [isNewRecord, setIsNewRecord] = useState<boolean>(false);
  const [reviveUsedThisRun, setReviveUsedThisRun] = useState<boolean>(
    savedSession ? savedSession.reviveUsedThisRun : false
  );
  const [levelWon, setLevelWon] = useState<boolean>(false);
  const [levelCompleteOpen, setLevelCompleteOpen] = useState<boolean>(false);

  const [leaderboardTop, setLeaderboardTop] = useState<LeaderboardRow[]>(() =>
    gridSqliteDb.getLeaderboard(5)
  );

  const [boardShakeKey, setBoardShakeKey] = useState<number>(0);
  const [lastPlacedKeys, setLastPlacedKeys] = useState<Set<string>>(new Set());
  const [clearingOverlays, setClearingOverlays] = useState<ClearingCellOverlay[]>([]);
  const [burstParticles, setBurstParticles] = useState<BoardBurstParticle[]>([]);
  const [floatingPopups, setFloatingPopups] = useState<FloatingComboPopup[]>([]);

  const [adModalState, setAdModalState] = useState<{
    open: boolean;
    mode: 'rewarded' | 'interstitial';
    rewardType?: AdMobRewardType;
    onAfterAd?: () => void;
  }>({
    open: false,
    mode: 'rewarded',
  });

  const effectTimersRef = useRef<Set<number>>(new Set());

  const scheduleCleanup = useCallback((fn: () => void, delayMs: number) => {
    const id = window.setTimeout(() => {
      effectTimersRef.current.delete(id);
      fn();
    }, delayMs);
    effectTimersRef.current.add(id);
  }, []);

  useEffect(() => {
    const timers = effectTimersRef.current;
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      timers.clear();
    };
  }, []);

  // First-launch KVKK onboarding gate
  useEffect(() => {
    const currentConsent = gridSqliteDb.getConsent();
    if (!currentConsent?.kvkkAccepted) {
      setModalTab('consent');
      setIsOnboardingModal(true);
      setModalOpen(true);
    } else if (!hasSeenTutorial()) {
      setTutorialOpen(true);
    }
  }, []);

  // Mount Vue 3 LiveStatsWidget on #vue-stats-mount (keeps mounted inside NativeDialog)
  useEffect(() => {
    const mounted = mountLiveStatsWidget('#vue-stats-mount');
    return () => {
      mounted?.unmount();
    };
  }, []);

  // Apply document language & RTL direction for Arabic
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = language;
      document.documentElement.dir = isRtlLanguage(language) ? 'rtl' : 'ltr';
    }
  }, [language]);

  const occupancyPct = useMemo(() => calculateOccupancyPct(grid), [grid]);
  const bannerStatus = adMobService.getBannerStatus(consent);
  const effectiveRunScore = mode === 'adventure' ? adventureTotalScore + score : score;

  const refreshGlobalLeaderboard = useCallback(async () => {
    if (!firebaseConfigured) return;
    setGlobalLeaderboardLoading(true);
    try {
      const rows = await fetchGlobalLeaderboard(undefined, 10);
      setGlobalLeaderboard(rows);
    } catch {
      // Keep previous list on transient offline error
    } finally {
      setGlobalLeaderboardLoading(false);
    }
  }, [firebaseConfigured]);

  const syncAccountToCloud = useCallback(
    async (
      uid: string,
      profileOverrides?: Partial<PlayerAccountProfile>,
      langOverride?: AppLanguage
    ) => {
      if (!firebaseConfigured || !uid) return;
      const profile: PlayerAccountProfile = {
        playerName,
        username: playerUsername,
        avatarDataUrl: playerAvatar,
        avatarPreset: playerAvatarPreset,
        updatedAt: new Date().toISOString(),
        ...profileOverrides,
      };
      const stats = gridSqliteDb.getAggregateStats();
      const adv = gridSqliteDb.getAdventureState();
      await syncUserProfileToCloud(uid, profile, stats, adv, langOverride || language);
    },
    [firebaseConfigured, language, playerAvatar, playerAvatarPreset, playerName, playerUsername]
  );

  const authSyncRef = useRef({
    playerName,
    playerUsername,
    playerAvatar,
    syncAccountToCloud,
    refreshGlobalLeaderboard,
  });
  authSyncRef.current = {
    playerName,
    playerUsername,
    playerAvatar,
    syncAccountToCloud,
    refreshGlobalLeaderboard,
  };

  // Subscribe to Firebase Auth changes once & hydrate cloud progress safely
  useEffect(() => {
    let active = true;
    const unsubscribe = subscribeAuthState((user) => {
      if (!active) return;
      setFirebaseUser(user);
      if (!user) return;

      void (async () => {
        try {
          const {
            playerName: currentName,
            playerUsername: currentUsername,
            playerAvatar: currentAvatar,
            syncAccountToCloud: syncNow,
            refreshGlobalLeaderboard: refreshBoard,
          } = authSyncRef.current;

          const cloudProfile = await fetchUserProfileFromCloud(user.uid);
          if (!active) return;

          const overrides: Partial<PlayerAccountProfile> = {};
          if (cloudProfile) {
            if (cloudProfile.displayName && currentName === 'Blok Ustası') {
              setPlayerName(cloudProfile.displayName);
              setNameDraft(cloudProfile.displayName);
              overrides.playerName = cloudProfile.displayName;
            }
            if (cloudProfile.username && !currentUsername) {
              setPlayerUsername(cloudProfile.username);
              setUsernameDraft(cloudProfile.username);
              overrides.username = cloudProfile.username;
            }
            if (cloudProfile.avatarDataUrl && !currentAvatar) {
              setPlayerAvatar(cloudProfile.avatarDataUrl);
              overrides.avatarDataUrl = cloudProfile.avatarDataUrl;
            }
            const localAdv = gridSqliteDb.getAdventureState();
            if (cloudProfile.adventureBestLevel > localAdv.bestLevelReached) {
              const updatedAdv = gridSqliteDb.saveAdventureProgress(
                Math.max(localAdv.currentLevel, cloudProfile.adventureCurrentLevel),
                0,
                Math.max(localAdv.cumulativeScore, cloudProfile.adventureCumulativeScore)
              );
              setBestAdventureLevel(
                Math.max(updatedAdv.bestLevelReached, cloudProfile.adventureBestLevel)
              );
            }
          }
          await syncNow(user.uid, overrides);
          if (active) {
            await refreshBoard();
          }
        } catch {
          // Non-fatal offline sync ignore
        }
      })();
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // Broadcast live telemetry CustomEvent to Vue 3 widget
  useEffect(() => {
    const levelTarget = mode === 'adventure' ? adventureMeta.targetScore : Math.max(500, highScore);
    const clearEfficiency =
      movesCount > 0
        ? Number(((mode === 'adventure' ? score : effectiveRunScore) / movesCount).toFixed(1))
        : 0;

    const payload: GameTelemetryEvent = {
      score,
      highScore: Math.max(highScore, effectiveRunScore),
      combo,
      maxCombo,
      linesCleared,
      occupancyPct,
      movesCount,
      mode,
      level: mode === 'adventure' ? level : Math.max(1, Math.floor(score / 1000) + 1),
      levelTarget,
      clearEfficiency,
      lang: language,
    };

    window.dispatchEvent(new CustomEvent<GameTelemetryEvent>('griddash:state', { detail: payload }));
  }, [
    score,
    effectiveRunScore,
    highScore,
    combo,
    maxCombo,
    linesCleared,
    occupancyPct,
    movesCount,
    mode,
    level,
    adventureMeta.targetScore,
    language,
  ]);

  // Persist mid-game session so page refreshes resume cleanly
  useEffect(() => {
    if (!gameOver && !levelWon && movesCount > 0) {
      saveActiveSession({
        mode,
        level,
        grid,
        tray,
        score,
        adventureTotalScore,
        combo,
        maxCombo,
        linesCleared,
        totalLinesRun,
        movesCount,
        powerUps,
        reviveUsedThisRun,
        updatedAt: new Date().toISOString(),
      });
    } else if (gameOver) {
      clearActiveSession();
    }
  }, [
    adventureTotalScore,
    combo,
    gameOver,
    grid,
    level,
    levelWon,
    linesCleared,
    maxCombo,
    mode,
    movesCount,
    powerUps,
    reviveUsedThisRun,
    score,
    totalLinesRun,
    tray,
  ]);

  const handleToggleMuted = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      saveSoundMuted(next);
      return next;
    });
  }, []);

  const handleChangeLanguage = useCallback((nextLang: AppLanguage) => {
    setLanguage(nextLang);
    persistLanguage(nextLang);
    setAccountSavedNotice(null);
  }, []);

  const refreshLeaderboardAndBest = useCallback((targetMode: GameMode) => {
    setHighScore(gridSqliteDb.getHighScore(targetMode));
    setLeaderboardTop(gridSqliteDb.getLeaderboard(5));
    setCareerStats(gridSqliteDb.getAggregateStats());
    setBestAdventureLevel(gridSqliteDb.getAdventureState().bestLevelReached);
  }, []);

  const openProfileSheet = useCallback(() => {
    refreshLeaderboardAndBest(mode);
    setNameDraft(playerName);
    setUsernameDraft(playerUsername);
    setEditingName(false);
    setAccountSavedNotice(null);
    setCloudNotice(null);
    setConfirmProfileReset(false);
    setProfileSheetOpen(true);
    void refreshGlobalLeaderboard();
  }, [mode, playerName, playerUsername, refreshGlobalLeaderboard, refreshLeaderboardAndBest]);

  const persistAccount = useCallback(
    (overrides: Partial<PlayerAccountProfile>) => {
      const nextProfile: PlayerAccountProfile = {
        playerName,
        username: playerUsername,
        avatarDataUrl: playerAvatar,
        avatarPreset: playerAvatarPreset,
        updatedAt: new Date().toISOString(),
        ...overrides,
      };
      savePlayerAccount(nextProfile);
      if (firebaseUser) {
        void syncAccountToCloud(firebaseUser.uid, overrides).catch(() => {});
      }
    },
    [firebaseUser, playerAvatar, playerAvatarPreset, playerName, playerUsername, syncAccountToCloud]
  );

  const handleSavePlayerName = useCallback(() => {
    const trimmed = nameDraft.trim().slice(0, 24) || 'Blok Ustası';
    setPlayerName(trimmed);
    setNameDraft(trimmed);
    setEditingName(false);
    persistAccount({ playerName: trimmed });
  }, [nameDraft, persistAccount]);

  const handleAvatarFileChange = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      try {
        const dataUrl = await resizeImageFileToDataUrl(file, 140);
        setPlayerAvatar(dataUrl);
        persistAccount({ avatarDataUrl: dataUrl });
        setAccountSavedNotice(t.photoUpdatedMsg);
      } catch {
        setAccountSavedNotice(t.photoErrorMsg);
      }
    },
    [persistAccount, t.photoErrorMsg, t.photoUpdatedMsg]
  );

  const handleRemoveAvatar = useCallback(() => {
    setPlayerAvatar(null);
    persistAccount({ avatarDataUrl: null });
    setAccountSavedNotice(t.photoRemovedMsg);
  }, [persistAccount, t.photoRemovedMsg]);

  const handleSelectAvatarPreset = useCallback(
    (preset: string) => {
      setPlayerAvatar(null);
      setPlayerAvatarPreset(preset);
      persistAccount({ avatarDataUrl: null, avatarPreset: preset });
      setAccountSavedNotice(t.presetUpdatedMsg);
    },
    [persistAccount, t.presetUpdatedMsg]
  );

  const handleSaveAccountDetails = useCallback(() => {
    const nextName = nameDraft.trim().slice(0, 24) || 'Blok Ustası';
    const nextUsername = usernameDraft.trim().replace(/^@+/, '').slice(0, 24);

    setPlayerName(nextName);
    setNameDraft(nextName);
    setPlayerUsername(nextUsername);
    setUsernameDraft(nextUsername);
    setEditingName(false);
    setAccountEditorOpen(false);
    persistAccount({
      playerName: nextName,
      username: nextUsername,
    });
    setAccountSavedNotice(t.accountSavedMsg);
  }, [nameDraft, persistAccount, t.accountSavedMsg, usernameDraft]);

  const handleCloudSignIn = useCallback(
    async (email: string, password: string) => {
      setCloudBusy(true);
      setCloudNotice(null);
      try {
        const user = await signInWithEmail(email, password);
        await syncAccountToCloud(user.uid);
        await refreshGlobalLeaderboard();
        setCloudNotice(t.cloudSyncedMsg);
      } catch {
        setCloudNotice(t.cloudAuthError);
      } finally {
        setCloudBusy(false);
      }
    },
    [refreshGlobalLeaderboard, syncAccountToCloud, t.cloudAuthError, t.cloudSyncedMsg]
  );

  const handleCloudSignUp = useCallback(
    async (email: string, password: string) => {
      setCloudBusy(true);
      setCloudNotice(null);
      try {
        const user = await signUpWithEmail(
          email,
          password,
          playerName,
          playerUsername,
          playerAvatarPreset,
          language
        );
        await syncAccountToCloud(user.uid);
        await refreshGlobalLeaderboard();
        setCloudNotice(t.cloudSyncedMsg);
      } catch {
        setCloudNotice(t.cloudAuthError);
      } finally {
        setCloudBusy(false);
      }
    },
    [
      language,
      playerAvatarPreset,
      playerName,
      playerUsername,
      refreshGlobalLeaderboard,
      syncAccountToCloud,
      t.cloudAuthError,
      t.cloudSyncedMsg,
    ]
  );

  const handleCloudGuestSignIn = useCallback(async () => {
    setCloudBusy(true);
    setCloudNotice(null);
    try {
      const user = await signInAsGuest();
      await syncAccountToCloud(user.uid);
      await refreshGlobalLeaderboard();
      setCloudNotice(t.cloudSyncedMsg);
    } catch {
      setCloudNotice(t.cloudAuthError);
    } finally {
      setCloudBusy(false);
    }
  }, [refreshGlobalLeaderboard, syncAccountToCloud, t.cloudAuthError, t.cloudSyncedMsg]);

  const handleCloudSignOut = useCallback(async () => {
    setCloudBusy(true);
    setCloudNotice(null);
    try {
      await signOutFirebase();
      setCloudNotice(t.cloudSignedOutMsg);
    } catch {
      setCloudNotice(t.cloudAuthError);
    } finally {
      setCloudBusy(false);
    }
  }, [t.cloudAuthError, t.cloudSignedOutMsg]);

  const handleCloudSyncNow = useCallback(async () => {
    if (!firebaseUser) return;
    setCloudBusy(true);
    setCloudNotice(null);
    try {
      await syncAccountToCloud(firebaseUser.uid);
      await refreshGlobalLeaderboard();
      setCloudNotice(t.cloudSyncedMsg);
    } catch {
      setCloudNotice(t.cloudAuthError);
    } finally {
      setCloudBusy(false);
    }
  }, [firebaseUser, refreshGlobalLeaderboard, syncAccountToCloud, t.cloudAuthError, t.cloudSyncedMsg]);

  const openLegalModal = useCallback((tab: ModalTab) => {
    setIsOnboardingModal(false);
    setModalTab(tab);
    setModalOpen(true);
  }, []);

  const pushUndoSnapshot = useCallback(() => {
    const snap: UndoSnapshot = {
      grid: cloneGrid(grid),
      tray: cloneTrayPieces(tray),
      score,
      combo,
      maxCombo,
      linesCleared,
      totalLinesRun,
      movesCount,
      powerUps: { ...powerUps },
    };
    setUndoStack((prev) => [...prev.slice(-(MAX_UNDO_STEPS - 1)), snap]);
  }, [combo, grid, linesCleared, maxCombo, movesCount, powerUps, score, totalLinesRun, tray]);

  const handleUndo = useCallback(() => {
    if (gameOver || levelWon || undoStack.length === 0) return;
    const last = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setGrid(last.grid);
    setTray(last.tray);
    setScore(last.score);
    setCombo(last.combo);
    setMaxCombo(last.maxCombo);
    setLinesCleared(last.linesCleared);
    setTotalLinesRun(last.totalLinesRun);
    setMovesCount(last.movesCount);
    setPowerUps(last.powerUps);
    setBombModeActive(false);
    setRotateModeActive(false);
    setSelectedPieceUid(null);
    playPickupSound(muted);
    triggerHaptic(10);
  }, [gameOver, levelWon, muted, undoStack]);

  const startFreshGame = useCallback(
    (
      targetMode: GameMode,
      targetLevel = 1,
      keepAdventureTotal = false,
      initialAdventureTotal = 0
    ) => {
      let nextGrid: GridMatrix;
      if (targetMode === 'adventure') {
        const adv = createAdventureGrid(targetLevel);
        setAdventureMeta(adv);
        nextGrid = adv.grid;
      } else {
        nextGrid = createEmptyGrid();
      }

      clearActiveSession();
      setUndoStack([]);
      setMode(targetMode);
      setLevel(targetLevel);
      setGrid(nextGrid);
      setTray(generateTray(nextGrid));
      setScore(0);
      if (!keepAdventureTotal) {
        setAdventureTotalScore(initialAdventureTotal);
        setTotalLinesRun(0);
        setPowerUps({ ...INITIAL_POWERUPS });
        setReviveUsedThisRun(false);
        setMaxCombo(0);
      }
      setCombo(0);
      setLinesCleared(0);
      setMovesCount(0);
      setBombModeActive(false);
      setRotateModeActive(false);
      setSelectedPieceUid(null);
      setGameOver(false);
      setGameOverModalOpen(false);
      setIsNewRecord(false);
      setLevelWon(false);
      setLevelCompleteOpen(false);
      setClearingOverlays([]);
      setBurstParticles([]);
      setFloatingPopups([]);
      refreshLeaderboardAndBest(targetMode);
    },
    [refreshLeaderboardAndBest]
  );

  const resetLocalAppState = useCallback(() => {
    const activeUid = firebaseUser?.uid;
    if (activeUid) {
      void deleteCloudUserData(activeUid).catch(() => {});
    }
    clearActiveSession();
    clearPlayerAccount();
    setConsent(null);
    setPlayerName('Blok Ustası');
    setNameDraft('Blok Ustası');
    setPlayerUsername('');
    setUsernameDraft('');
    setPlayerAvatar(null);
    setPlayerAvatarPreset('👑');
    setAccountEditorOpen(false);
    setConfirmProfileReset(false);
    setAdventureTotalScore(0);
    setLevel(1);
    setBestAdventureLevel(1);
    setAdventureMeta(createAdventureGrid(1));
    startFreshGame('classic', 1, false, 0);
  }, [firebaseUser?.uid, startFreshGame]);

  const handleInlineProfileReset = useCallback(() => {
    if (!confirmProfileReset) {
      setConfirmProfileReset(true);
      return;
    }
    gridSqliteDb.wipeAllUserData();
    resetLocalAppState();
    setAccountSavedNotice(t.resetDoneMsg);
  }, [confirmProfileReset, resetLocalAppState, t.resetDoneMsg]);

  const handleRestartWithInterstitialCheck = useCallback(
    (targetMode: GameMode = mode, targetLevel = 1, initialAdventureTotal = 0) => {
      if (adMobService.canShowInterstitial()) {
        setAdModalState({
          open: true,
          mode: 'interstitial',
          onAfterAd: () => {
            startFreshGame(targetMode, targetLevel, false, initialAdventureTotal);
          },
        });
      } else {
        startFreshGame(targetMode, targetLevel, false, initialAdventureTotal);
      }
    },
    [mode, startFreshGame]
  );

  const finalizeGameOver = useCallback(
    (
      finalGrid: GridMatrix,
      currentScore: number,
      currentAdvTotal: number,
      currentMaxCombo: number,
      currentTotalLines: number
    ) => {
      const totalFinal = mode === 'adventure' ? currentAdvTotal + currentScore : currentScore;
      const prevBest = gridSqliteDb.getHighScore(mode);

      clearActiveSession();
      setGameOver(true);
      setGameOverModalOpen(true);
      setBombModeActive(false);
      setRotateModeActive(false);
      setSelectedPieceUid(null);
      playGameOverSound(muted);

      if (totalFinal > 0) {
        gridSqliteDb.recordScore(mode, totalFinal, currentMaxCombo, currentTotalLines, level);
        gridSqliteDb.logTelemetry('game_over', {
          mode,
          score: totalFinal,
          maxCombo: currentMaxCombo,
          linesCleared: currentTotalLines,
          occupancyPct: calculateOccupancyPct(finalGrid),
        });

        if (firebaseUser) {
          void publishScoreToGlobalLeaderboard(firebaseUser.uid, {
            displayName: playerName,
            username: playerUsername,
            avatarPreset: playerAvatarPreset,
            mode,
            score: totalFinal,
            maxCombo: currentMaxCombo,
            linesCleared: currentTotalLines,
            levelReached: level,
          })
            .then(() => syncAccountToCloud(firebaseUser.uid))
            .catch(() => {});
        }
      }

      adMobService.recordGameFinished();

      if (totalFinal > prevBest && totalFinal > 0) {
        setIsNewRecord(true);
        void confetti({
          particleCount: 85,
          spread: 70,
          origin: { y: 0.6 },
        });
      }

      refreshLeaderboardAndBest(mode);
    },
    [
      firebaseUser,
      level,
      mode,
      muted,
      playerAvatarPreset,
      playerName,
      playerUsername,
      refreshLeaderboardAndBest,
      syncAccountToCloud,
    ]
  );

  const spawnClearEffects = useCallback(
    (
      clearedCells: Array<{ row: number; col: number; color: keyof typeof COLOR_PALETTE }>,
      popup?: Omit<FloatingComboPopup, 'id'>
    ) => {
      if (clearedCells.length > 0) {
        const overlays: ClearingCellOverlay[] = clearedCells.map((cell, idx) => ({
          id: `clr-${Date.now()}-${idx}-${cell.row}-${cell.col}`,
          row: cell.row,
          col: cell.col,
          color: cell.color,
        }));
        setClearingOverlays(overlays);
        scheduleCleanup(() => setClearingOverlays([]), 360);

        const particles: BoardBurstParticle[] = [];
        for (const cell of clearedCells) {
          const hex = COLOR_PALETTE[cell.color].hex;
          particles.push(...createBurstParticles(cell.row, cell.col, hex));
        }
        setBurstParticles(particles);
        scheduleCleanup(() => setBurstParticles([]), 650);
      }

      if (popup) {
        const id = `pop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        setFloatingPopups((prev) => [...prev, { ...popup, id }]);
        scheduleCleanup(() => {
          setFloatingPopups((prev) => prev.filter((item) => item.id !== id));
        }, 1050);
      }
    },
    [scheduleCleanup]
  );

  const handlePlacePiece = useCallback(
    (pieceUid: string, row: number, col: number) => {
      if (gameOver || levelCompleteOpen) return;
      const targetPiece = tray.find((p) => p.uid === pieceUid && !p.used);
      if (!targetPiece) return;

      const evalResult = placeAndEvaluate(grid, targetPiece.shape, row, col, combo);
      if (evalResult.pointsEarned === 0) return;

      pushUndoSnapshot();

      const placedKeys = new Set<string>();
      for (let r = 0; r < targetPiece.shape.matrix.length; r += 1) {
        for (let c = 0; c < targetPiece.shape.matrix[r].length; c += 1) {
          if (targetPiece.shape.matrix[r][c] === 1) {
            placedKeys.add(`${row + r}-${col + c}`);
          }
        }
      }
      setLastPlacedKeys(placedKeys);
      scheduleCleanup(() => setLastPlacedKeys(new Set()), 230);

      playPlaceSound(muted);
      triggerHaptic(14);

      const nextScore = score + evalResult.pointsEarned;
      const nextLines = linesCleared + evalResult.totalLinesCleared;
      const nextTotalLinesRun = totalLinesRun + evalResult.totalLinesCleared;
      const nextCombo = evalResult.newCombo;
      const nextMaxCombo = Math.max(maxCombo, nextCombo);
      const nextMoves = movesCount + 1;

      setGrid(evalResult.nextGrid);
      setScore(nextScore);
      setLinesCleared(nextLines);
      setTotalLinesRun(nextTotalLinesRun);
      setCombo(nextCombo);
      setMaxCombo(nextMaxCombo);
      setMovesCount(nextMoves);
      setSelectedPieceUid(null);
      setRotateModeActive(false);

      const nextCumulative = mode === 'adventure' ? adventureTotalScore + nextScore : nextScore;
      if (nextCumulative > highScore) {
        setHighScore(nextCumulative);
      }

      if (evalResult.totalLinesCleared > 0) {
        playClearSound(evalResult.totalLinesCleared, nextCombo, muted);
        triggerHaptic([18, 24, 20]);

        if (evalResult.totalLinesCleared >= 2 || evalResult.isAllClear) {
          setBoardShakeKey((k) => k + 1);
        }

        const centerRow = Math.min(7, row + Math.floor(targetPiece.shape.matrix.length / 2));
        const centerCol = Math.min(
          7,
          col + Math.floor((targetPiece.shape.matrix[0]?.length ?? 1) / 2)
        );

        const popupText = evalResult.isAllClear
          ? `${t.allClearPopup} +300`
          : nextCombo >= 2
            ? `${t.comboWord} x${nextCombo}!`
            : `${evalResult.totalLinesCleared} ${t.linesSuffix.toUpperCase()}!`;

        spawnClearEffects(evalResult.clearedCells, {
          text: popupText,
          subtext: `+${evalResult.pointsEarned} ${t.ptsUnit}`,
          row: centerRow,
          col: centerCol,
          tone: evalResult.isAllClear ? 'allclear' : 'combo',
        });
      }

      gridSqliteDb.logTelemetry('piece_placed', {
        mode,
        shapeId: targetPiece.shape.id,
        pointsEarned: evalResult.pointsEarned,
        linesCleared: evalResult.totalLinesCleared,
        combo: nextCombo,
      });

      let nextTray = tray.map((p) => (p.uid === pieceUid ? { ...p, used: true } : p));
      if (nextTray.every((p) => p.used)) {
        nextTray = generateTray(evalResult.nextGrid);
      }
      setTray(nextTray);

      if (
        mode === 'adventure' &&
        nextScore >= adventureMeta.targetScore &&
        nextLines >= adventureMeta.targetLines
      ) {
        setLevelWon(true);
        setLevelCompleteOpen(true);
        void confetti({
          particleCount: 70,
          spread: 65,
          origin: { y: 0.6 },
        });
        return;
      }

      const anyCanPlace = nextTray.some(
        (p) => !p.used && canPlaceAnywhere(evalResult.nextGrid, p.shape.matrix)
      );
      if (!anyCanPlace) {
        finalizeGameOver(
          evalResult.nextGrid,
          nextScore,
          adventureTotalScore,
          nextMaxCombo,
          nextTotalLinesRun
        );
      }
    },
    [
      adventureMeta.targetLines,
      adventureMeta.targetScore,
      adventureTotalScore,
      combo,
      finalizeGameOver,
      gameOver,
      grid,
      highScore,
      levelCompleteOpen,
      linesCleared,
      maxCombo,
      mode,
      movesCount,
      muted,
      pushUndoSnapshot,
      scheduleCleanup,
      score,
      spawnClearEffects,
      t.allClearPopup,
      t.comboWord,
      t.linesSuffix,
      t.ptsUnit,
      totalLinesRun,
      tray,
    ]
  );

  const handleApplyBomb = useCallback(
    (centerRow: number, centerCol: number) => {
      if (powerUps.bomb <= 0 || gameOver) return;
      pushUndoSnapshot();
      const result = applyBomb3x3(grid, centerRow, centerCol);
      const bonus = result.clearedCount * 15;
      const nextScore = score + bonus;

      setGrid(result.nextGrid);
      setScore(nextScore);
      setPowerUps((prev) => ({ ...prev, bomb: Math.max(0, prev.bomb - 1) }));
      setBombModeActive(false);
      setBoardShakeKey((k) => k + 1);
      playBombSound(muted);
      triggerHaptic([24, 30, 24]);

      const nextCumulative = mode === 'adventure' ? adventureTotalScore + nextScore : nextScore;
      if (nextCumulative > highScore) {
        setHighScore(nextCumulative);
      }

      spawnClearEffects(result.clearedCells, {
        text: t.bombToast,
        subtext: `${result.clearedCount} ${t.cellsSuffix} (+${bonus})`,
        row: centerRow,
        col: centerCol,
        tone: 'bomb',
      });

      gridSqliteDb.logTelemetry('powerup_bomb', {
        centerRow,
        centerCol,
        clearedCount: result.clearedCount,
      });

      if (
        mode === 'adventure' &&
        nextScore >= adventureMeta.targetScore &&
        linesCleared >= adventureMeta.targetLines
      ) {
        setLevelWon(true);
        setLevelCompleteOpen(true);
        void confetti({
          particleCount: 70,
          spread: 65,
          origin: { y: 0.6 },
        });
      }
    },
    [
      adventureMeta.targetLines,
      adventureMeta.targetScore,
      adventureTotalScore,
      gameOver,
      grid,
      highScore,
      linesCleared,
      mode,
      muted,
      powerUps.bomb,
      pushUndoSnapshot,
      score,
      spawnClearEffects,
      t.bombToast,
      t.cellsSuffix,
    ]
  );

  const handleRotatePiece = useCallback(
    (pieceUid: string) => {
      if (powerUps.rotate <= 0 || gameOver) return;
      const target = tray.find((p) => p.uid === pieceUid && !p.used);
      if (!target) return;

      pushUndoSnapshot();
      const rotatedMatrix = rotateShapeMatrix(target.shape.matrix);
      const nextTray = tray.map((p) =>
        p.uid === pieceUid
          ? {
              ...p,
              shape: {
                ...p.shape,
                matrix: rotatedMatrix,
              },
            }
          : p
      );

      setTray(nextTray);
      setPowerUps((prev) => ({ ...prev, rotate: Math.max(0, prev.rotate - 1) }));
      setRotateModeActive(false);
      playPickupSound(muted);
      triggerHaptic(12);

      const anyCanPlace = nextTray.some((p) => !p.used && canPlaceAnywhere(grid, p.shape.matrix));
      if (!anyCanPlace) {
        finalizeGameOver(grid, score, adventureTotalScore, maxCombo, totalLinesRun);
      }
    },
    [
      adventureTotalScore,
      finalizeGameOver,
      gameOver,
      grid,
      maxCombo,
      muted,
      powerUps.rotate,
      pushUndoSnapshot,
      score,
      totalLinesRun,
      tray,
    ]
  );

  const handleRefreshTray = useCallback(() => {
    if (gameOver) return;
    if (powerUps.refresh <= 0) {
      setAdModalState({
        open: true,
        mode: 'rewarded',
        rewardType: 'refresh',
        onAfterAd: () => {
          setPowerUps((prev) => ({ ...prev, refresh: prev.refresh + 1 }));
        },
      });
      return;
    }

    pushUndoSnapshot();
    const nextTray = generateTray(grid);
    setTray(nextTray);
    setPowerUps((prev) => ({ ...prev, refresh: Math.max(0, prev.refresh - 1) }));
    setSelectedPieceUid(null);
    setRotateModeActive(false);
    setBombModeActive(false);
    playPickupSound(muted);
    triggerHaptic(12);

    const anyCanPlace = nextTray.some((p) => !p.used && canPlaceAnywhere(grid, p.shape.matrix));
    if (!anyCanPlace) {
      finalizeGameOver(grid, score, adventureTotalScore, maxCombo, totalLinesRun);
    }
  }, [
    adventureTotalScore,
    finalizeGameOver,
    gameOver,
    grid,
    maxCombo,
    muted,
    powerUps.refresh,
    pushUndoSnapshot,
    score,
    totalLinesRun,
  ]);

  const handleBombButtonClick = useCallback(() => {
    if (gameOver) return;
    if (powerUps.bomb <= 0) {
      setAdModalState({
        open: true,
        mode: 'rewarded',
        rewardType: 'bomb',
        onAfterAd: () => {
          setPowerUps((prev) => ({ ...prev, bomb: prev.bomb + 1 }));
        },
      });
      return;
    }
    setRotateModeActive(false);
    setSelectedPieceUid(null);
    setBombModeActive((prev) => !prev);
  }, [gameOver, powerUps.bomb]);

  const handleRotateButtonClick = useCallback(() => {
    if (gameOver) return;
    if (powerUps.rotate <= 0) {
      setAdModalState({
        open: true,
        mode: 'rewarded',
        rewardType: 'rotate',
        onAfterAd: () => {
          setPowerUps((prev) => ({ ...prev, rotate: prev.rotate + 1 }));
        },
      });
      return;
    }
    setBombModeActive(false);
    if (selectedPieceUid) {
      handleRotatePiece(selectedPieceUid);
    } else {
      setRotateModeActive((prev) => !prev);
    }
  }, [gameOver, handleRotatePiece, powerUps.rotate, selectedPieceUid]);

  // Desktop keyboard shortcuts (1-3, R, B, Z, M, Esc)
  useEffect(() => {
    const anyModalOpen =
      profileSheetOpen ||
      modalOpen ||
      adModalState.open ||
      gameOverModalOpen ||
      levelCompleteOpen ||
      tutorialOpen ||
      levelSelectOpen;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (anyModalOpen) return;

      if (e.key === '1' || e.key === '2' || e.key === '3') {
        const piece = tray[Number(e.key) - 1];
        if (piece && !piece.used && !gameOver) {
          setBombModeActive(false);
          setSelectedPieceUid((prev) => (prev === piece.uid ? null : piece.uid));
          playPickupSound(muted);
        }
        return;
      }

      const lower = e.key.toLowerCase();
      if (lower === 'r') {
        e.preventDefault();
        handleRotateButtonClick();
      } else if (lower === 'b') {
        e.preventDefault();
        handleBombButtonClick();
      } else if (lower === 'z') {
        e.preventDefault();
        handleUndo();
      } else if (lower === 'm') {
        e.preventDefault();
        handleToggleMuted();
      } else if (e.key === 'Escape') {
        setBombModeActive(false);
        setRotateModeActive(false);
        setSelectedPieceUid(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    adModalState.open,
    gameOver,
    gameOverModalOpen,
    handleBombButtonClick,
    handleRotateButtonClick,
    handleToggleMuted,
    handleUndo,
    levelCompleteOpen,
    levelSelectOpen,
    modalOpen,
    muted,
    profileSheetOpen,
    tray,
    tutorialOpen,
  ]);

  const handleRewardedRevive = () => {
    if (reviveUsedThisRun) return;
    setAdModalState({
      open: true,
      mode: 'rewarded',
      rewardType: 'continue',
      onAfterAd: () => {
        const bombCenter1 = applyBomb3x3(grid, 3, 3);
        const bombCenter2 = applyBomb3x3(bombCenter1.nextGrid, 4, 4);
        const revivedGrid = bombCenter2.nextGrid;
        const revivedTray = generateTray(revivedGrid);

        setUndoStack([]);
        setGrid(revivedGrid);
        setTray(revivedTray);
        setReviveUsedThisRun(true);
        setGameOver(false);
        setGameOverModalOpen(false);
        setBoardShakeKey((k) => k + 1);
        playBombSound(muted);

        const combinedCleared = [...bombCenter1.clearedCells, ...bombCenter2.clearedCells];
        spawnClearEffects(combinedCleared, {
          text: t.revivePopup,
          subtext: t.reviveSub,
          row: 3,
          col: 3,
          tone: 'bomb',
        });
      },
    });
  };

  const handleAdvanceAdventureLevel = () => {
    const nextLvl = level + 1;
    const accumulatedScore = adventureTotalScore + score;
    setAdventureTotalScore(accumulatedScore);

    if (nextLvl % 2 === 1) {
      setPowerUps((prev) => ({ ...prev, bomb: prev.bomb + 1 }));
    }

    const updatedAdv = gridSqliteDb.saveAdventureProgress(nextLvl, 1, accumulatedScore);
    setBestAdventureLevel(updatedAdv.bestLevelReached);
    gridSqliteDb.recordScore('adventure', accumulatedScore, maxCombo, totalLinesRun, level);

    if (firebaseUser) {
      void publishScoreToGlobalLeaderboard(firebaseUser.uid, {
        displayName: playerName,
        username: playerUsername,
        avatarPreset: playerAvatarPreset,
        mode: 'adventure',
        score: accumulatedScore,
        maxCombo,
        linesCleared: totalLinesRun,
        levelReached: level,
      })
        .then(() => syncAccountToCloud(firebaseUser.uid))
        .catch(() => {});
    }

    startFreshGame('adventure', nextLvl, true);
  };

  const handleSelectAdventureLevel = (targetLevel: number) => {
    const safeLevel = Number.isFinite(targetLevel)
      ? Math.max(1, Math.min(999, Math.floor(targetLevel)))
      : 1;
    const advState = gridSqliteDb.saveAdventureProgress(safeLevel, 0, adventureTotalScore);
    setBestAdventureLevel(advState.bestLevelReached);
    startFreshGame('adventure', safeLevel, false, adventureTotalScore);
  };

  const handleModeSwitch = (targetMode: GameMode) => {
    if (targetMode === mode) return;
    if (movesCount > 0 && !gameOver) {
      adMobService.recordGameFinished();
    }
    if (targetMode === 'adventure') {
      const advState = gridSqliteDb.getAdventureState();
      handleRestartWithInterstitialCheck(
        'adventure',
        advState.currentLevel,
        advState.cumulativeScore
      );
      return;
    }
    handleRestartWithInterstitialCheck(targetMode, 1);
  };

  const handleManualRestart = () => {
    if (movesCount > 0 && !gameOver) {
      adMobService.recordGameFinished();
    }
    handleRestartWithInterstitialCheck(
      mode,
      mode === 'adventure' ? level : 1,
      mode === 'adventure' ? adventureTotalScore : 0
    );
  };

  const adventureScorePct = Math.min(
    100,
    Math.round((score / Math.max(1, adventureMeta.targetScore)) * 100)
  );
  const adventureLinesPct = Math.min(
    100,
    Math.round((linesCleared / Math.max(1, adventureMeta.targetLines)) * 100)
  );

  const profileXp = careerStats.bestScore + careerStats.totalLinesCleared * 35;
  const profileRank =
    profileXp >= 5000
      ? { label: t.rankLegend, nextAt: 10000, prevAt: 5000 }
      : profileXp >= 2000
        ? { label: t.rankMaster, nextAt: 5000, prevAt: 2000 }
        : profileXp >= 500
          ? { label: t.rankStrategist, nextAt: 2000, prevAt: 500 }
          : { label: t.rankBeginner, nextAt: 500, prevAt: 0 };
  const profileProgressPct = Math.min(
    100,
    Math.round(
      ((profileXp - profileRank.prevAt) / Math.max(1, profileRank.nextAt - profileRank.prevAt)) *
        100
    )
  );

  return (
    <div className="app-shell">
      <div className="mobile-phone-frame">
        {/* Clean Single-Row Mobile Portrait Top Bar */}
        <header className="shrink-0 border-b border-indigo-200/10 bg-[#0b122b]/75 px-3.5 py-1.5 backdrop-blur-xl">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <GridDashLogo variant="3" className="h-7 w-7 shrink-0" />
              <div className="glass-pill flex items-center rounded-full p-0.5">
                <button
                  type="button"
                  onClick={() => handleModeSwitch('classic')}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                    mode === 'classic'
                      ? 'bg-gradient-to-r from-emerald-400 to-cyan-400 text-slate-950 shadow'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <InfinityIcon className="h-3 w-3" />
                  {t.classic}
                </button>
                <button
                  type="button"
                  onClick={() => handleModeSwitch('adventure')}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                    mode === 'adventure'
                      ? 'bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white shadow'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Compass className="h-3 w-3" />
                  {t.adventure}
                </button>
              </div>
            </div>

            {/* Circular Header Actions: Undo, Sound, Restart, Profile */}
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                disabled={undoStack.length === 0 || gameOver || levelWon}
                onClick={handleUndo}
                aria-label={t.undoAria}
                title={t.undoAria}
                className="glass-pill flex h-8 w-8 items-center justify-center rounded-full text-slate-100 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-35"
              >
                <Undo2 className="h-3.5 w-3.5 text-cyan-300" />
              </button>

              <button
                type="button"
                onClick={handleToggleMuted}
                aria-label={muted ? t.soundOffAria : t.soundOnAria}
                title={muted ? t.soundOffAria : t.soundOnAria}
                className="glass-pill flex h-8 w-8 items-center justify-center rounded-full text-slate-200 transition hover:bg-white/10"
              >
                {muted ? (
                  <VolumeX className="h-3.5 w-3.5 text-rose-400" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5 text-emerald-400" />
                )}
              </button>

              <button
                type="button"
                onClick={handleManualRestart}
                aria-label={t.newGameAria}
                title={t.restartTitle}
                className="glass-pill flex h-8 w-8 items-center justify-center rounded-full text-slate-100 transition hover:bg-white/10"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={openProfileSheet}
                aria-label={t.profileAria}
                title={t.profileTitle}
                className={`glass-pill relative flex h-8 w-8 items-center justify-center rounded-full transition hover:bg-white/10 ${
                  consent?.kvkkAccepted ? 'text-cyan-300' : 'text-amber-200 ring-1 ring-amber-400/50'
                }`}
              >
                <span className="flex h-full w-full items-center justify-center overflow-hidden rounded-full">
                  {playerAvatar ? (
                    <img
                      src={playerAvatar}
                      alt={playerName}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <User className="h-3.5 w-3.5" />
                  )}
                </span>
                <span className="sr-only">{t.profileAria}</span>
                {!consent?.kvkkAccepted && (
                  <span
                    className="absolute end-0.5 top-0.5 h-2 w-2 rounded-full bg-amber-400 ring-2 ring-[#0b122b]"
                    aria-hidden="true"
                  />
                )}
              </button>
            </div>
          </div>
        </header>

        {/* Unified Equal-Spacing Stage */}
        <div className="flex min-h-0 flex-1 flex-col items-center justify-evenly px-3.5 py-0">
          <main className="contents">
            {/* Scoreboard */}
            <div className="grid w-full grid-cols-[1fr_auto_1fr] items-center gap-2">
              <div className="glass-arcade flex items-center gap-1.5 rounded-2xl px-2.5 py-1.5">
                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-amber-400/15 text-amber-300">
                  <Crown className="h-3 w-3" />
                </div>
                <div className="min-w-0 text-start">
                  <div className="text-[8px] font-semibold uppercase tracking-wider text-slate-300/80">
                    {t.record}
                  </div>
                  <div className="font-display tabular-nums truncate text-xs font-extrabold text-amber-300 sm:text-sm">
                    {highScore}
                  </div>
                </div>
              </div>

              <div className="flex flex-col items-center px-1 text-center">
                <span className="text-[8px] font-bold uppercase tracking-widest text-cyan-300/90">
                  {mode === 'adventure' ? `${t.levelPrefix} ${level}` : t.score}
                </span>
                <span className="font-display tabular-nums bg-gradient-to-b from-white via-slate-100 to-cyan-200 bg-clip-text text-2xl font-black leading-none tracking-tight text-transparent drop-shadow-[0_4px_14px_rgba(34,211,238,0.28)] sm:text-3xl">
                  {score}
                </span>
              </div>

              <div className="glass-arcade flex items-center justify-end gap-1.5 rounded-2xl px-2.5 py-1.5 text-end">
                <div className="min-w-0">
                  <div className="text-[8px] font-semibold uppercase tracking-wider text-slate-300/80">
                    {t.combo}
                  </div>
                  <div className="font-display tabular-nums flex items-baseline justify-end gap-1 text-xs font-extrabold text-cyan-300 sm:text-sm">
                    <span>x{Math.max(1, combo)}</span>
                    <span className="text-[9px] font-semibold text-slate-300/75">
                      · {linesCleared}
                    </span>
                  </div>
                </div>
                <div
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg transition ${
                    combo >= 2
                      ? 'bg-amber-400/25 text-amber-300 shadow-[0_0_12px_rgba(251,191,36,0.35)]'
                      : 'bg-cyan-400/15 text-cyan-300'
                  }`}
                >
                  <Flame className="h-3 w-3" />
                </div>
              </div>
            </div>

            {/* Adventure Level Objective Strip + Level Map Trigger */}
            {mode === 'adventure' && (
              <div className="glass-arcade w-full rounded-2xl border-violet-400/25 px-3 py-1">
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <span className="font-display truncate font-bold text-violet-200">
                    {getAdventureLevelTitle(level, language)}
                  </span>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="tabular-nums text-[9px] font-semibold text-slate-200">
                      {t.totalLabel}: {adventureTotalScore + score}
                    </span>
                    <button
                      type="button"
                      onClick={() => setLevelSelectOpen(true)}
                      className="inline-flex items-center gap-1 rounded-full bg-violet-500/25 px-2 py-0.5 text-[9px] font-bold text-violet-100 ring-1 ring-violet-400/35 transition hover:bg-violet-500/40"
                    >
                      <Layers className="h-2.5 w-2.5" />
                      {t.selectLevelBtn}
                    </button>
                  </div>
                </div>
                <div className="mt-1 grid grid-cols-2 gap-2.5 text-[9px]">
                  <div>
                    <div className="flex justify-between text-slate-200">
                      <span>{t.pointsLabel}</span>
                      <span className="tabular-nums font-bold text-white">
                        {score}/{adventureMeta.targetScore}
                      </span>
                    </div>
                    <div className="mt-0.5 h-1 overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-violet-400 to-fuchsia-400 transition-all duration-300"
                        style={{ width: `${adventureScorePct}%` }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-slate-200">
                      <span>{t.linesLabel}</span>
                      <span className="tabular-nums font-bold text-white">
                        {linesCleared}/{adventureMeta.targetLines}
                      </span>
                    </div>
                    <div className="mt-0.5 h-1 overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400 transition-all duration-300"
                        style={{ width: `${adventureLinesPct}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Inline Recovery Banners */}
            {gameOver && !gameOverModalOpen && (
              <div className="glass-arcade flex w-full flex-wrap items-center justify-between gap-2 rounded-2xl border-rose-400/35 bg-rose-500/15 px-3 py-1 text-[11px] text-rose-100">
                <span className="font-semibold">
                  {t.noMovesLeft} ·{' '}
                  <strong className="tabular-nums text-white">{effectiveRunScore}</strong>
                </span>
                <div className="flex items-center gap-1.5">
                  {!reviveUsedThisRun && MONETIZATION_CONFIG.rewardedEnabled && (
                    <button
                      type="button"
                      onClick={handleRewardedRevive}
                      className="rounded-full bg-amber-400 px-2.5 py-0.5 text-[10px] font-extrabold text-slate-950 transition hover:bg-amber-300"
                    >
                      {t.continueBtn}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      handleRestartWithInterstitialCheck(
                        mode,
                        mode === 'adventure' ? level : 1,
                        mode === 'adventure' ? adventureTotalScore : 0
                      )
                    }
                    className="rounded-full bg-emerald-400 px-2.5 py-0.5 text-[10px] font-extrabold text-slate-950 transition hover:bg-emerald-300"
                  >
                    {t.retryBtn}
                  </button>
                </div>
              </div>
            )}

            {levelWon && !levelCompleteOpen && (
              <div className="glass-arcade flex w-full flex-wrap items-center justify-between gap-2 rounded-2xl border-emerald-400/35 bg-emerald-500/15 px-3 py-1 text-[11px] text-emerald-100">
                <span className="font-semibold">
                  {t.levelPrefix} {level} {t.levelCompleteShort}
                </span>
                <button
                  type="button"
                  onClick={handleAdvanceAdventureLevel}
                  className="rounded-full bg-violet-500 px-3 py-0.5 text-[10px] font-bold text-white transition hover:bg-violet-400"
                >
                  {t.nextBtn}
                </button>
              </div>
            )}

            {/* 8x8 Board & 3-Piece Tray */}
            <GameBoard
              grid={grid}
              tray={tray}
              combo={combo}
              bombModeActive={bombModeActive}
              rotateModeActive={rotateModeActive}
              gameOver={gameOver || levelWon}
              muted={muted}
              boardShakeKey={boardShakeKey}
              lastPlacedKeys={lastPlacedKeys}
              clearingOverlays={clearingOverlays}
              burstParticles={burstParticles}
              floatingPopups={floatingPopups}
              onPlacePiece={handlePlacePiece}
              onApplyBomb={handleApplyBomb}
              onCancelBomb={() => setBombModeActive(false)}
              onRotatePiece={handleRotatePiece}
              onCancelRotate={() => setRotateModeActive(false)}
              selectedPieceUid={selectedPieceUid}
              onSelectPiece={setSelectedPieceUid}
              lang={language}
            />

            {/* Power-Up Buttons */}
            <div className="grid w-full grid-cols-3 gap-2">
              <button
                type="button"
                onClick={handleBombButtonClick}
                className={`glass-pill flex h-9 items-center justify-between gap-1 rounded-2xl px-2.5 text-[11px] font-bold transition ${
                  bombModeActive
                    ? 'border-orange-400/70 bg-orange-500/20 text-white ring-2 ring-orange-400/50'
                    : 'hover:bg-white/[0.08]'
                }`}
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-gradient-to-br from-orange-400/30 to-rose-500/25 text-orange-300">
                    <Bomb className="h-3 w-3" />
                  </span>
                  <span className="truncate text-[10px] text-slate-100">{t.bomb}</span>
                </span>
                <span
                  className={`tabular-nums shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-extrabold ${
                    powerUps.bomb > 0
                      ? 'bg-white/10 text-orange-200'
                      : 'bg-amber-400/20 text-amber-300'
                  }`}
                >
                  {powerUps.bomb > 0 ? powerUps.bomb : '🎬+1'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleRotateButtonClick}
                className={`glass-pill flex h-9 items-center justify-between gap-1 rounded-2xl px-2.5 text-[11px] font-bold transition ${
                  rotateModeActive
                    ? 'border-violet-400/70 bg-violet-500/20 text-white ring-2 ring-violet-400/50'
                    : 'hover:bg-white/[0.08]'
                }`}
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-gradient-to-br from-violet-400/30 to-fuchsia-500/25 text-violet-300">
                    <RotateCw className="h-3 w-3" />
                  </span>
                  <span className="truncate text-[10px] text-slate-100">{t.rotate}</span>
                </span>
                <span
                  className={`tabular-nums shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-extrabold ${
                    powerUps.rotate > 0
                      ? 'bg-white/10 text-violet-200'
                      : 'bg-amber-400/20 text-amber-300'
                  }`}
                >
                  {powerUps.rotate > 0 ? powerUps.rotate : '🎬+1'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleRefreshTray}
                className="glass-pill flex h-9 items-center justify-between gap-1 rounded-2xl px-2.5 text-[11px] font-bold transition hover:bg-white/[0.08]"
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-gradient-to-br from-cyan-400/30 to-emerald-500/25 text-cyan-300">
                    <RefreshCw className="h-3 w-3" />
                  </span>
                  <span className="truncate text-[10px] text-slate-100">{t.refresh}</span>
                </span>
                <span
                  className={`tabular-nums shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-extrabold ${
                    powerUps.refresh > 0
                      ? 'bg-white/10 text-cyan-200'
                      : 'bg-amber-400/20 text-amber-300'
                  }`}
                >
                  {powerUps.refresh > 0 ? powerUps.refresh : '🎬+1'}
                </span>
              </button>
            </div>
          </main>

          {/* Bottom Google AdMob Banner Slot */}
          {bannerStatus.enabled && (
            <footer className="w-full shrink-0">
              <div className="glass-pill flex min-h-[52px] w-full items-center justify-between gap-2.5 rounded-2xl border-cyan-300/20 bg-slate-950/60 px-3.5 py-2 sm:min-h-[54px]">
                <div className="flex min-w-0 items-center gap-2.5 text-start">
                  <span className="shrink-0 rounded-md bg-amber-400/20 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-amber-300">
                    {t.adBadge}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-[11px] font-semibold text-slate-200">
                      {t.adBannerTitle}
                    </div>
                    <div className="truncate text-[10px] text-slate-400">{t.adBannerSub}</div>
                  </div>
                </div>
                <span className="shrink-0 rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-slate-400">
                  AdMob
                </span>
              </div>
            </footer>
          )}
        </div>
      </div>

      {/* Modular Profile, Firebase Auth/Leaderboard, 12-Language & Settings Modal */}
      <ProfileModal
        open={profileSheetOpen}
        onClose={() => setProfileSheetOpen(false)}
        t={t}
        language={language}
        onChangeLanguage={handleChangeLanguage}
        playerName={playerName}
        playerUsername={playerUsername}
        playerAvatar={playerAvatar}
        playerAvatarPreset={playerAvatarPreset}
        editingName={editingName}
        setEditingName={setEditingName}
        nameDraft={nameDraft}
        setNameDraft={setNameDraft}
        usernameDraft={usernameDraft}
        setUsernameDraft={setUsernameDraft}
        accountEditorOpen={accountEditorOpen}
        setAccountEditorOpen={setAccountEditorOpen}
        accountSavedNotice={accountSavedNotice}
        avatarInputRef={avatarInputRef}
        onAvatarFileChange={handleAvatarFileChange}
        onRemoveAvatar={handleRemoveAvatar}
        onSelectAvatarPreset={handleSelectAvatarPreset}
        onSavePlayerName={handleSavePlayerName}
        onSaveAccountDetails={handleSaveAccountDetails}
        careerStats={careerStats}
        profileXp={profileXp}
        profileRank={profileRank}
        profileProgressPct={profileProgressPct}
        leaderboardTop={leaderboardTop}
        globalLeaderboard={globalLeaderboard}
        globalLeaderboardLoading={globalLeaderboardLoading}
        onRefreshGlobalLeaderboard={() => void refreshGlobalLeaderboard()}
        consent={consent}
        personalizedAds={bannerStatus.personalized}
        muted={muted}
        onToggleMuted={handleToggleMuted}
        confirmProfileReset={confirmProfileReset}
        onInlineProfileReset={handleInlineProfileReset}
        onOpenLegalModal={openLegalModal}
        onOpenTutorial={() => setTutorialOpen(true)}
        firebaseConfigured={firebaseConfigured}
        firebaseUser={firebaseUser}
        cloudBusy={cloudBusy}
        cloudNotice={cloudNotice}
        onCloudSignIn={handleCloudSignIn}
        onCloudSignUp={handleCloudSignUp}
        onCloudGuestSignIn={handleCloudGuestSignIn}
        onCloudSignOut={handleCloudSignOut}
        onCloudSyncNow={handleCloudSyncNow}
      />

      {/* Interactive First-Time & On-Demand Tutorial Dialog */}
      <TutorialDialog
        open={tutorialOpen}
        onClose={() => {
          markTutorialSeen();
          setTutorialOpen(false);
        }}
        t={t}
      />

      {/* Adventure 15-Level Map Dialog */}
      <AdventureLevelModal
        open={levelSelectOpen}
        onClose={() => setLevelSelectOpen(false)}
        currentLevel={level}
        bestLevelReached={bestAdventureLevel}
        language={language}
        t={t}
        onSelectLevel={handleSelectAdventureLevel}
      />

      {/* Legal, KVKK & Match History Native Modal */}
      <LegalAndMobileModal
        open={modalOpen}
        initialTab={modalTab}
        consent={consent}
        isFirstLaunchOnboarding={isOnboardingModal}
        lang={language}
        onClose={() => {
          setModalOpen(false);
          if (gridSqliteDb.getConsent()?.kvkkAccepted && !hasSeenTutorial()) {
            setTutorialOpen(true);
          }
        }}
        onConsentSaved={(next) => setConsent(next)}
        onDataWiped={resetLocalAppState}
      />

      {/* AdMob Rewarded & Interstitial Simulation Modal */}
      <AdMobSimulationDialog
        open={adModalState.open}
        mode={adModalState.mode}
        rewardType={adModalState.rewardType}
        personalized={bannerStatus.personalized}
        lang={language}
        onCancel={() => {
          const isInterstitial = adModalState.mode === 'interstitial';
          const pendingAfter = isInterstitial ? adModalState.onAfterAd : undefined;
          setAdModalState((prev) => ({ ...prev, open: false, onAfterAd: undefined }));
          if (isInterstitial) {
            void adMobService.requestInterstitialAd();
          }
          pendingAfter?.();
        }}
        onComplete={() => {
          const callback = adModalState.onAfterAd;
          setAdModalState((prev) => ({ ...prev, open: false, onAfterAd: undefined }));
          callback?.();
        }}
      />

      {/* Game Over & Adventure Level Complete Modals */}
      <GameResultModals
        gameOverModalOpen={gameOver && gameOverModalOpen && !adModalState.open}
        onCloseGameOver={() => setGameOverModalOpen(false)}
        isNewRecord={isNewRecord}
        effectiveRunScore={effectiveRunScore}
        highScore={highScore}
        maxCombo={maxCombo}
        reviveUsedThisRun={reviveUsedThisRun}
        onRewardedRevive={handleRewardedRevive}
        onRetry={() =>
          handleRestartWithInterstitialCheck(
            mode,
            mode === 'adventure' ? level : 1,
            mode === 'adventure' ? adventureTotalScore : 0
          )
        }
        levelCompleteOpen={levelCompleteOpen}
        onCloseLevelComplete={() => setLevelCompleteOpen(false)}
        level={level}
        score={score}
        adventureTotalScore={adventureTotalScore}
        onAdvanceAdventureLevel={handleAdvanceAdventureLevel}
        t={t}
      />
    </div>
  );
}

export default App;
