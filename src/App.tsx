import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  BarChart3,
  Bomb,
  Camera,
  Check,
  Compass,
  Crown,
  Database,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Flame,
  Globe,
  Infinity as InfinityIcon,
  KeyRound,
  Lock,
  RefreshCw,
  RotateCcw,
  RotateCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Trophy,
  Tv,
  User,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  ActiveGameSession,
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
import { ACTIVE_SESSION_KEY, gridSqliteDb } from './db/sqliteDb';
import { adMobService, MONETIZATION_CONFIG } from './services/adMobService';
import { mountLiveStatsWidget } from './vue-widget/LiveStatsWidget.js';
import { GridDashLogo } from './components/LogoMarks';
import {
  LANGUAGE_OPTIONS,
  getUiTranslations,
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
  NativeDialog,
  type ModalTab,
} from './components/LegalAndMobileModal';

const INITIAL_POWERUPS: PowerUpCounts = {
  bomb: 2,
  rotate: 3,
  refresh: 2,
};

const PLAYER_ACCOUNT_KEY = 'griddash_player_account_v1';
const AVATAR_PRESETS = ['👑', '🚀', '⚡', '🔥', '💎', '🎮'] as const;

interface PlayerAccountProfile {
  playerName: string;
  username: string;
  password: string;
  avatarDataUrl: string | null;
  avatarPreset: string;
  updatedAt: string;
}

function loadPlayerAccount(): PlayerAccountProfile {
  const fallbackName =
    typeof window !== 'undefined' && window.localStorage
      ? window.localStorage.getItem('griddash_player_name') || 'Blok Ustası'
      : 'Blok Ustası';

  const fallback: PlayerAccountProfile = {
    playerName: fallbackName,
    username: '',
    password: '',
    avatarDataUrl: null,
    avatarPreset: '👑',
    updatedAt: new Date().toISOString(),
  };

  if (typeof window === 'undefined' || !window.localStorage) return fallback;
  try {
    const raw = window.localStorage.getItem(PLAYER_ACCOUNT_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PlayerAccountProfile>;
    return {
      playerName:
        typeof parsed.playerName === 'string' && parsed.playerName.trim()
          ? parsed.playerName.trim().slice(0, 24)
          : fallbackName,
      username:
        typeof parsed.username === 'string'
          ? parsed.username.trim().replace(/^@+/, '').slice(0, 24)
          : '',
      password: typeof parsed.password === 'string' ? parsed.password.slice(0, 32) : '',
      avatarDataUrl:
        typeof parsed.avatarDataUrl === 'string' && parsed.avatarDataUrl.startsWith('data:image/')
          ? parsed.avatarDataUrl
          : null,
      avatarPreset:
        typeof parsed.avatarPreset === 'string' && parsed.avatarPreset.trim()
          ? parsed.avatarPreset.trim().slice(0, 4)
          : '👑',
      updatedAt: parsed.updatedAt || new Date().toISOString(),
    };
  } catch {
    return fallback;
  }
}

function savePlayerAccount(profile: PlayerAccountProfile): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(PLAYER_ACCOUNT_KEY, JSON.stringify(profile));
    window.localStorage.setItem('griddash_player_name', profile.playerName);
  } catch {
    // Ignore storage quota errors
  }
}

function clearPlayerAccount(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(PLAYER_ACCOUNT_KEY);
    window.localStorage.removeItem('griddash_player_name');
  } catch {
    // Ignore storage failures
  }
}

function resizeImageFileToDataUrl(file: File, maxSize = 160): Promise<string> {
  return new Promise((resolve, reject) => {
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
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

function loadActiveSession(): ActiveGameSession | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(ACTIVE_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveGameSession>;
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
    return {
      mode: parsed.mode,
      level: Math.max(1, Number(parsed.level) || 1),
      grid: parsed.grid,
      tray: parsed.tray,
      score: Math.max(0, Number(parsed.score) || 0),
      adventureTotalScore: Math.max(0, Number(parsed.adventureTotalScore) || 0),
      combo: Math.max(0, Number(parsed.combo) || 0),
      maxCombo: Math.max(0, Number(parsed.maxCombo) || 0),
      linesCleared: Math.max(0, Number(parsed.linesCleared) || 0),
      totalLinesRun: Math.max(0, Number(parsed.totalLinesRun) || 0),
      movesCount: parsed.movesCount,
      powerUps: parsed.powerUps ?? { ...INITIAL_POWERUPS },
      reviveUsedThisRun: Boolean(parsed.reviveUsedThisRun),
      updatedAt: parsed.updatedAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

function saveActiveSession(session: ActiveGameSession): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage quota errors
  }
}

function clearActiveSession(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(ACTIVE_SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function App(): React.ReactElement {
  const { savedSession, savedAdventure, initialAccount } = useMemo(() => {
    gridSqliteDb.init();
    return {
      savedSession: loadActiveSession(),
      savedAdventure: gridSqliteDb.getAdventureState(),
      initialAccount: loadPlayerAccount(),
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
  const [playerName, setPlayerName] = useState<string>(initialAccount.playerName);
  const [playerUsername, setPlayerUsername] = useState<string>(initialAccount.username);
  const [playerPassword, setPlayerPassword] = useState<string>(initialAccount.password);
  const [playerAvatar, setPlayerAvatar] = useState<string | null>(initialAccount.avatarDataUrl);
  const [playerAvatarPreset, setPlayerAvatarPreset] = useState<string>(initialAccount.avatarPreset);
  const [editingName, setEditingName] = useState<boolean>(false);
  const [nameDraft, setNameDraft] = useState<string>(initialAccount.playerName);
  const [accountEditorOpen, setAccountEditorOpen] = useState<boolean>(false);
  const [usernameDraft, setUsernameDraft] = useState<string>(initialAccount.username);
  const [passwordDraft, setPasswordDraft] = useState<string>(initialAccount.password);
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [accountSavedNotice, setAccountSavedNotice] = useState<string | null>(null);
  const [confirmProfileReset, setConfirmProfileReset] = useState<boolean>(false);
  const [language, setLanguage] = useState<AppLanguage>(() => loadSavedLanguage());
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const t = useMemo(() => getUiTranslations(language), [language]);
  const [careerStats, setCareerStats] = useState<AggregateStats>(() =>
    gridSqliteDb.getAggregateStats()
  );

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
  const [bombModeActive, setBombModeActive] = useState<boolean>(false);
  const [rotateModeActive, setRotateModeActive] = useState<boolean>(false);
  const [selectedPieceUid, setSelectedPieceUid] = useState<string | null>(null);
  const [muted, setMuted] = useState<boolean>(false);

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

  // Visual effects state
  const [boardShakeKey, setBoardShakeKey] = useState<number>(0);
  const [lastPlacedKeys, setLastPlacedKeys] = useState<Set<string>>(new Set());
  const [clearingOverlays, setClearingOverlays] = useState<ClearingCellOverlay[]>([]);
  const [burstParticles, setBurstParticles] = useState<BoardBurstParticle[]>([]);
  const [floatingPopups, setFloatingPopups] = useState<FloatingComboPopup[]>([]);

  // AdMob overlay dialog state (Rewarded & Interstitial)
  const [adModalState, setAdModalState] = useState<{
    open: boolean;
    mode: 'rewarded' | 'interstitial';
    rewardType?: AdMobRewardType;
    onAfterAd?: () => void;
  }>({
    open: false,
    mode: 'rewarded',
  });

  const effectTimersRef = useRef<number[]>([]);

  const scheduleCleanup = useCallback((fn: () => void, delayMs: number) => {
    const id = window.setTimeout(fn, delayMs);
    effectTimersRef.current.push(id);
  }, []);

  useEffect(() => {
    return () => {
      effectTimersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  // Show first-launch KVKK & Açık Rıza onboarding modal if not yet accepted
  useEffect(() => {
    const currentConsent = gridSqliteDb.getConsent();
    if (!currentConsent?.kvkkAccepted) {
      setModalTab('consent');
      setIsOnboardingModal(true);
      setModalOpen(true);
    }
  }, []);

  // Mount Vue 3 LiveStatsWidget on #vue-stats-mount
  useEffect(() => {
    const mounted = mountLiveStatsWidget('#vue-stats-mount');
    return () => {
      mounted?.unmount();
    };
  }, []);

  const occupancyPct = useMemo(() => calculateOccupancyPct(grid), [grid]);
  const bannerStatus = adMobService.getBannerStatus(consent);
  const effectiveRunScore = mode === 'adventure' ? adventureTotalScore + score : score;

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

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = language;
    }
  }, [language]);

  const handleChangeLanguage = useCallback((nextLang: AppLanguage) => {
    setLanguage(nextLang);
    persistLanguage(nextLang);
    setAccountSavedNotice(null);
  }, []);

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

  const refreshLeaderboardAndBest = useCallback((targetMode: GameMode) => {
    setHighScore(gridSqliteDb.getHighScore(targetMode));
    setLeaderboardTop(gridSqliteDb.getLeaderboard(5));
    setCareerStats(gridSqliteDb.getAggregateStats());
  }, []);

  const openProfileSheet = useCallback(() => {
    refreshLeaderboardAndBest(mode);
    setNameDraft(playerName);
    setUsernameDraft(playerUsername);
    setPasswordDraft(playerPassword);
    setEditingName(false);
    setShowPassword(false);
    setAccountSavedNotice(null);
    setConfirmProfileReset(false);
    setProfileSheetOpen(true);
  }, [mode, playerName, playerPassword, playerUsername, refreshLeaderboardAndBest]);

  const persistAccount = useCallback(
    (overrides: Partial<PlayerAccountProfile>) => {
      const nextProfile: PlayerAccountProfile = {
        playerName,
        username: playerUsername,
        password: playerPassword,
        avatarDataUrl: playerAvatar,
        avatarPreset: playerAvatarPreset,
        updatedAt: new Date().toISOString(),
        ...overrides,
      };
      savePlayerAccount(nextProfile);
    },
    [playerAvatar, playerAvatarPreset, playerName, playerPassword, playerUsername]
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
        const dataUrl = await resizeImageFileToDataUrl(file, 160);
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
    const nextPassword = passwordDraft.slice(0, 32);

    setPlayerName(nextName);
    setNameDraft(nextName);
    setPlayerUsername(nextUsername);
    setUsernameDraft(nextUsername);
    setPlayerPassword(nextPassword);
    setPasswordDraft(nextPassword);
    setEditingName(false);
    setAccountEditorOpen(false);
    persistAccount({
      playerName: nextName,
      username: nextUsername,
      password: nextPassword,
    });
    setAccountSavedNotice(t.accountSavedMsg);
  }, [nameDraft, passwordDraft, persistAccount, t.accountSavedMsg, usernameDraft]);

  const openLegalModal = useCallback((tab: ModalTab) => {
    setIsOnboardingModal(false);
    setModalTab(tab);
    setModalOpen(true);
  }, []);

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
    clearActiveSession();
    clearPlayerAccount();
    setConsent(null);
    setPlayerName('Blok Ustası');
    setNameDraft('Blok Ustası');
    setPlayerUsername('');
    setUsernameDraft('');
    setPlayerPassword('');
    setPasswordDraft('');
    setPlayerAvatar(null);
    setPlayerAvatarPreset('👑');
    setAccountEditorOpen(false);
    setConfirmProfileReset(false);
    setAdventureTotalScore(0);
    setLevel(1);
    setAdventureMeta(createAdventureGrid(1));
    startFreshGame('classic', 1, false, 0);
  }, [startFreshGame]);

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
    [level, mode, muted, refreshLeaderboardAndBest]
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
      scheduleCleanup,
      score,
      spawnClearEffects,
      totalLinesRun,
      tray,
    ]
  );

  const handleApplyBomb = useCallback(
    (centerRow: number, centerCol: number) => {
      if (powerUps.bomb <= 0 || gameOver) return;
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
      score,
      spawnClearEffects,
    ]
  );

  const handleRotatePiece = useCallback(
    (pieceUid: string) => {
      if (powerUps.rotate <= 0 || gameOver) return;
      const target = tray.find((p) => p.uid === pieceUid && !p.used);
      if (!target) return;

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
    score,
    totalLinesRun,
  ]);

  const handleBombButtonClick = () => {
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
  };

  const handleRotateButtonClick = () => {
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
  };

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

    gridSqliteDb.saveAdventureProgress(nextLvl, 1, accumulatedScore);
    gridSqliteDb.recordScore('adventure', accumulatedScore, maxCombo, totalLinesRun, level);
    startFreshGame('adventure', nextLvl, true);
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
            {/* Left: Isometric 3D Brand Logo + Compact Mode Switcher */}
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

            {/* Right: Circular Mobile Actions (Sound, Restart & Profile) */}
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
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
                    className="absolute right-0.5 top-0.5 h-2 w-2 rounded-full bg-amber-400 ring-2 ring-[#0b122b]"
                    aria-hidden="true"
                  />
                )}
              </button>
            </div>
          </div>
        </header>

        {/* Unified Equal-Spacing Stage (Scoreboard · Board · Tray · Power-Ups · Banner) */}
        <div className="flex min-h-0 flex-1 flex-col items-center justify-evenly px-3.5 py-0">
          <main className="contents">
            {/* Flush Floating Scoreboard */}
            <div className="grid w-full grid-cols-[1fr_auto_1fr] items-center gap-2">
              {/* Left: High Score */}
              <div className="glass-arcade flex items-center gap-1.5 rounded-2xl px-2.5 py-1.5">
                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-amber-400/15 text-amber-300">
                  <Crown className="h-3 w-3" />
                </div>
                <div className="min-w-0">
                  <div className="text-[8px] font-semibold uppercase tracking-wider text-slate-300/80">
                    {t.record}
                  </div>
                  <div className="font-display tabular-nums truncate text-xs font-extrabold text-amber-300 sm:text-sm">
                    {highScore}
                  </div>
                </div>
              </div>

              {/* Center: Focal Score */}
              <div className="flex flex-col items-center px-1 text-center">
                <span className="text-[8px] font-bold uppercase tracking-widest text-cyan-300/90">
                  {mode === 'adventure' ? `${t.levelPrefix} ${level}` : t.score}
                </span>
                <span className="font-display tabular-nums bg-gradient-to-b from-white via-slate-100 to-cyan-200 bg-clip-text text-2xl font-black leading-none tracking-tight text-transparent drop-shadow-[0_4px_14px_rgba(34,211,238,0.28)] sm:text-3xl">
                  {score}
                </span>
              </div>

              {/* Right: Combo & Lines */}
              <div className="glass-arcade flex items-center justify-end gap-1.5 rounded-2xl px-2.5 py-1.5 text-right">
                <div className="min-w-0">
                  <div className="text-[8px] font-semibold uppercase tracking-wider text-slate-300/80">
                    {t.combo}
                  </div>
                  <div className="font-display tabular-nums flex items-baseline justify-end gap-1 text-xs font-extrabold text-cyan-300 sm:text-sm">
                    <span>x{Math.max(1, combo)}</span>
                    <span className="text-[9px] font-semibold text-slate-300/75">· {linesCleared}</span>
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

            {/* Adventure Level Objective Strip */}
            {mode === 'adventure' && (
              <div className="glass-arcade w-full rounded-2xl border-violet-400/25 px-3 py-1">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="font-display font-bold text-violet-200">
                    {t.levelPrefix} {level}
                  </span>
                  <span className="tabular-nums text-[9px] font-semibold text-slate-200">
                    {t.totalLabel}: {adventureTotalScore + score}
                  </span>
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

            {/* Inline Recovery Banners when user dismisses Game Over / Level Won modal */}
            {gameOver && !gameOverModalOpen && (
              <div className="glass-arcade flex w-full flex-wrap items-center justify-between gap-2 rounded-2xl border-rose-400/35 bg-rose-500/15 px-3 py-1 text-[11px] text-rose-100">
                <span className="font-semibold">
                  {t.noMovesLeft} · <strong className="tabular-nums text-white">{effectiveRunScore}</strong>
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
                <span className="font-semibold">{t.levelPrefix} {level} {t.levelCompleteShort}</span>
                <button
                  type="button"
                  onClick={handleAdvanceAdventureLevel}
                  className="rounded-full bg-violet-500 px-3 py-0.5 text-[10px] font-bold text-white transition hover:bg-violet-400"
                >
                  {t.nextBtn}
                </button>
              </div>
            )}

            {/* Commanding 8x8 Board & Unified 3-Piece Tray (direct flex siblings via contents) */}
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

            {/* Equal-Aligned Thumb-Zone Power-Up Buttons */}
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

          {/* Clean Adaptive Bottom Google AdMob Banner Slot (shares exact uniform vertical spacing) */}
          {bannerStatus.enabled && (
            <footer className="w-full shrink-0">
              <div className="glass-pill flex min-h-[52px] w-full items-center justify-between gap-2.5 rounded-2xl border-cyan-300/20 bg-slate-950/60 px-3.5 py-2 sm:min-h-[54px]">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="shrink-0 rounded-md bg-amber-400/20 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-amber-300">
                    {t.adBadge}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-[11px] font-semibold text-slate-200">
                      {t.adBannerTitle}
                    </div>
                    <div className="truncate text-[10px] text-slate-400">
                      {t.adBannerSub}
                    </div>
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

      {/* Unified Player Profile Modal Page (Photo Frame, Username/Password, 12 Languages, Stats, Leaderboard & Settings) */}
      <NativeDialog
        open={profileSheetOpen}
        onClose={() => setProfileSheetOpen(false)}
        ariaLabel={t.profileModalTitle}
        className="max-w-md rounded-[32px]"
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-cyan-400/15 text-cyan-300 ring-1 ring-cyan-400/30">
              <User className="h-3.5 w-3.5" />
            </span>
            <h2 className="font-display text-sm font-bold text-white">{t.profileModalTitle}</h2>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] px-2.5 py-1 text-[10px] font-bold text-cyan-300 ring-1 ring-white/10">
              <Globe className="h-3 w-3" />
              {LANGUAGE_OPTIONS.find((opt) => opt.code === language)?.flag}{' '}
              {LANGUAGE_OPTIONS.find((opt) => opt.code === language)?.short}
            </span>
            <button
              type="button"
              onClick={() => setProfileSheetOpen(false)}
              aria-label={t.closeAria}
              className="rounded-full bg-white/[0.05] p-1.5 text-slate-300 transition hover:bg-white/15 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <aside className="telemetry-panel modal-scroll-body space-y-3.5 overflow-y-auto p-4">
          {/* 1. Player Photo Frame, Username/Password & Rank Card */}
          <div className="glass-arcade rounded-[28px] p-4">
            <div className="flex items-center gap-3.5">
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                aria-label={t.uploadPhotoAria}
                title={t.uploadPhotoAria}
                className="group relative flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-cyan-500/25 via-indigo-500/25 to-emerald-500/25 ring-2 ring-cyan-400/45 transition hover:scale-[1.03] hover:ring-cyan-300"
              >
                {playerAvatar ? (
                  <img
                    src={playerAvatar}
                    alt={playerName}
                    className="h-full w-full rounded-full object-cover"
                  />
                ) : (
                  <span className="text-3xl leading-none select-none" aria-hidden="true">
                    {playerAvatarPreset}
                  </span>
                )}
                <span className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-cyan-400 text-slate-950 shadow-md ring-2 ring-slate-950 transition group-hover:bg-emerald-400">
                  <Camera className="h-3 w-3" />
                </span>
              </button>

              <input
                ref={avatarInputRef}
                type="file"
                accept="image/*"
                aria-label={t.selectPhotoAria}
                onChange={handleAvatarFileChange}
                className="hidden"
              />

              <div className="min-w-0 flex-1">
                {editingName ? (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={nameDraft}
                      maxLength={24}
                      onChange={(e) => setNameDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSavePlayerName();
                      }}
                      aria-label={t.displayNameLabel}
                      className="w-full rounded-full border border-cyan-400/50 bg-slate-950/90 px-3 py-1 text-xs font-bold text-white outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleSavePlayerName}
                      aria-label={t.saveNameAria}
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-400 text-slate-950 transition hover:bg-emerald-300"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <span className="font-display truncate text-base font-extrabold text-white">
                      {playerName}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setNameDraft(playerName);
                        setEditingName(true);
                      }}
                      aria-label={t.editNameAria}
                      className="rounded-full p-1 text-slate-400 transition hover:bg-white/10 hover:text-cyan-300"
                    >
                      <Edit3 className="h-3 w-3" />
                    </button>
                  </div>
                )}

                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <span className="rounded-full bg-white/[0.06] px-2.5 py-0.5 text-[10px] font-semibold text-slate-200 ring-1 ring-white/10">
                    {playerUsername ? `@${playerUsername}` : t.usernameBadgeFallback}
                  </span>
                  <span className="rounded-full bg-cyan-400/15 px-2.5 py-0.5 text-[10px] font-bold text-cyan-300 ring-1 ring-cyan-400/30">
                    {profileRank.label}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      playerPassword
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-slate-800/80 text-slate-400'
                    }`}
                  >
                    <KeyRound className="h-2.5 w-2.5" />
                    {playerPassword ? t.passProtected : t.noPassword}
                  </span>
                </div>
              </div>
            </div>

            {/* Rounded Pill Personalization Action Buttons */}
            <div className="mt-3 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-full bg-cyan-500/15 px-3 py-1.5 text-[11px] font-bold text-cyan-200 ring-1 ring-cyan-400/30 transition hover:bg-cyan-500/25"
              >
                <Camera className="h-3.5 w-3.5" />
                {playerAvatar ? t.changePhoto : t.addPhoto}
              </button>

              {playerAvatar && (
                <button
                  type="button"
                  onClick={handleRemoveAvatar}
                  className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-3 py-1.5 text-[11px] font-semibold text-rose-200 ring-1 ring-rose-400/30 transition hover:bg-rose-500/25"
                >
                  {t.removePhoto}
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setNameDraft(playerName);
                  setUsernameDraft(playerUsername);
                  setPasswordDraft(playerPassword);
                  setAccountEditorOpen((v) => !v);
                }}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold ring-1 transition ${
                  accountEditorOpen
                    ? 'bg-violet-500/25 text-violet-100 ring-violet-400/45'
                    : 'bg-white/[0.06] text-slate-200 ring-white/10 hover:bg-white/10'
                }`}
              >
                <KeyRound className="h-3.5 w-3.5" />
                {t.usernameAndPassBtn}
              </button>
            </div>

            {accountSavedNotice && (
              <div className="mt-2.5 rounded-full bg-emerald-500/15 px-3 py-1.5 text-center text-[11px] font-semibold text-emerald-200 ring-1 ring-emerald-400/30">
                {accountSavedNotice}
              </div>
            )}

            {/* Expandable Personalization Drawer: Avatar Presets, Display Name, Username & Password */}
            {accountEditorOpen && (
              <div className="mt-3 space-y-2.5 rounded-[24px] bg-slate-950/65 p-3.5 ring-1 ring-white/[0.08]">
                <div>
                  <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {t.presetIconsLabel}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {AVATAR_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => handleSelectAvatarPreset(preset)}
                        className={`flex h-9 w-9 items-center justify-center rounded-full text-lg transition ${
                          !playerAvatar && playerAvatarPreset === preset
                            ? 'bg-cyan-500/25 ring-2 ring-cyan-400'
                            : 'bg-white/[0.06] ring-1 ring-white/10 hover:bg-white/15'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {t.displayNameLabel}
                  </label>
                  <input
                    type="text"
                    value={nameDraft}
                    maxLength={24}
                    onChange={(e) => setNameDraft(e.target.value)}
                    placeholder={t.displayNamePlaceholder}
                    className="w-full rounded-full border border-white/15 bg-slate-900/90 px-3.5 py-2 text-xs font-semibold text-white outline-none transition focus:border-cyan-400"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {t.usernameLabel}
                  </label>
                  <div className="flex items-center rounded-full border border-white/15 bg-slate-900/90 px-3.5 py-2 focus-within:border-cyan-400">
                    <span className="mr-1 text-xs font-bold text-cyan-300">@</span>
                    <input
                      type="text"
                      value={usernameDraft}
                      maxLength={24}
                      onChange={(e) => setUsernameDraft(e.target.value)}
                      placeholder={t.usernamePlaceholder}
                      className="w-full bg-transparent text-xs font-semibold text-white outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {t.passwordLabel}
                  </label>
                  <div className="flex items-center rounded-full border border-white/15 bg-slate-900/90 px-3.5 py-2 focus-within:border-cyan-400">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={passwordDraft}
                      maxLength={32}
                      onChange={(e) => setPasswordDraft(e.target.value)}
                      placeholder={t.passwordPlaceholder}
                      className="w-full bg-transparent text-xs font-semibold text-white outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? t.hidePasswordAria : t.showPasswordAria}
                      className="ml-2 text-slate-400 transition hover:text-white"
                    >
                      {showPassword ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleSaveAccountDetails}
                  className="w-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400 px-4 py-2 text-xs font-extrabold text-slate-950 shadow-md transition hover:brightness-110"
                >
                  {t.saveDetailsBtn}
                </button>
              </div>
            )}

            <div className="mt-3">
              <div className="flex items-center justify-between text-[10px] text-slate-300">
                <span>{t.xpLabel}</span>
                <span className="tabular-nums font-bold text-cyan-300">
                  {profileXp} / {profileRank.nextAt}
                </span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-cyan-400 to-violet-400 transition-all duration-300"
                  style={{ width: `${profileProgressPct}%` }}
                />
              </div>
            </div>

            {/* 4-Metric Career Summary */}
            <div className="mt-3 grid grid-cols-4 gap-1.5 text-center">
              <div className="rounded-[20px] bg-slate-950/50 p-2 ring-1 ring-white/[0.06]">
                <div className="text-[9px] text-slate-400">{t.gamesStat}</div>
                <div className="font-display tabular-nums text-sm font-extrabold text-white">
                  {careerStats.totalGames}
                </div>
              </div>
              <div className="rounded-[20px] bg-slate-950/50 p-2 ring-1 ring-white/[0.06]">
                <div className="text-[9px] text-slate-400">{t.recordStat}</div>
                <div className="font-display tabular-nums text-sm font-extrabold text-amber-300">
                  {careerStats.bestScore}
                </div>
              </div>
              <div className="rounded-[20px] bg-slate-950/50 p-2 ring-1 ring-white/[0.06]">
                <div className="text-[9px] text-slate-400">{t.linesStat}</div>
                <div className="font-display tabular-nums text-sm font-extrabold text-emerald-300">
                  {careerStats.totalLinesCleared}
                </div>
              </div>
              <div className="rounded-[20px] bg-slate-950/50 p-2 ring-1 ring-white/[0.06]">
                <div className="text-[9px] text-slate-400">{t.comboStat}</div>
                <div className="font-display tabular-nums text-sm font-extrabold text-cyan-300">
                  x{Math.max(1, careerStats.highestCombo)}
                </div>
              </div>
            </div>
          </div>

          {/* 1.5 Multi-Language Selector inside Profile (TR, EN, DE, ES, FR, IT, RU, KO, AR) */}
          <div className="glass-arcade rounded-[28px] p-4">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Globe className="h-4 w-4 text-cyan-300" />
                <h3 className="font-display text-xs font-bold uppercase tracking-wider text-slate-200">
                  {t.languageTitle}
                </h3>
              </div>
              <span className="rounded-full bg-cyan-400/15 px-2.5 py-0.5 text-[10px] font-bold text-cyan-300">
                {LANGUAGE_OPTIONS.length} 🌐
              </span>
            </div>
            <p className="mb-2.5 text-[11px] text-slate-400">{t.languageDesc}</p>
            <div className="grid grid-cols-3 gap-1.5">
              {LANGUAGE_OPTIONS.map((opt) => {
                const active = language === opt.code;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => handleChangeLanguage(opt.code)}
                    aria-pressed={active}
                    className={`flex items-center justify-center gap-1.5 rounded-full px-2 py-2 text-[11px] font-bold transition ${
                      active
                        ? 'bg-gradient-to-r from-cyan-400 to-emerald-400 text-slate-950 shadow-md'
                        : 'bg-slate-950/55 text-slate-200 ring-1 ring-white/[0.08] hover:bg-white/[0.1]'
                    }`}
                  >
                    <span aria-hidden="true">{opt.flag}</span>
                    <span className="truncate">{opt.nativeName}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Real Vue 3 Live Game Analytics Widget (stays mounted in DOM for live telemetry) */}
          <div id="vue-stats-mount" />

          {/* 3. Clean Arcade Leaderboard Top 5 */}
          <div className="glass-arcade rounded-[28px] p-4">
            <div className="mb-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Trophy className="h-4 w-4 text-amber-300" />
                <h3 className="font-display text-xs font-bold uppercase tracking-wider text-slate-200">
                  {t.topScoresTitle}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setProfileSheetOpen(false);
                  openLegalModal('sqlite');
                }}
                className="rounded-full bg-white/[0.06] px-2.5 py-1 text-[11px] font-semibold text-cyan-300 transition hover:bg-white/10 hover:text-cyan-200"
              >
                {t.viewAll}
              </button>
            </div>

            {leaderboardTop.length === 0 ? (
              <p className="rounded-[22px] bg-slate-950/45 p-3 text-xs leading-relaxed text-slate-400 ring-1 ring-white/[0.05]">
                {t.noScoresYet}
              </p>
            ) : (
              <div className="space-y-1.5">
                {leaderboardTop.map((row, idx) => (
                  <div
                    key={row.id}
                    className="flex items-center justify-between rounded-[22px] bg-slate-950/45 px-3.5 py-2 text-xs ring-1 ring-white/[0.05]"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`font-display flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-extrabold ${
                          idx === 0
                            ? 'bg-amber-400/20 text-amber-300'
                            : idx === 1
                              ? 'bg-slate-300/20 text-slate-200'
                              : idx === 2
                                ? 'bg-orange-400/20 text-orange-300'
                                : 'text-slate-400'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          row.mode === 'adventure'
                            ? 'bg-violet-500/20 text-violet-300'
                            : 'bg-emerald-500/20 text-emerald-300'
                        }`}
                      >
                        {row.mode === 'adventure'
                          ? `${t.levelPrefix} ${row.level_reached}`
                          : t.classic}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {row.lines_cleared} {t.linesSuffix}
                      </span>
                    </div>
                    <span className="font-display tabular-nums font-bold text-amber-300">
                      {row.score}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 4. Yasal Metinler, KVKK & Gizlilik (Profile Legal Hub) */}
          <div className="glass-arcade rounded-[28px] p-4">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {consent?.kvkkAccepted ? (
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                ) : (
                  <ShieldAlert className="h-4 w-4 text-amber-400" />
                )}
                <h3 className="font-display text-xs font-bold uppercase tracking-wider text-slate-200">
                  {t.legalSectionTitle}
                </h3>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                  !consent?.kvkkAccepted
                    ? 'bg-amber-400/20 text-amber-300'
                    : bannerStatus.personalized
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-cyan-500/20 text-cyan-300'
                }`}
              >
                {!consent?.kvkkAccepted
                  ? t.statusPending
                  : bannerStatus.personalized
                    ? t.statusPersonalized
                    : t.statusStandard}
              </span>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  setProfileSheetOpen(false);
                  openLegalModal('consent');
                }}
                className="flex w-full items-center justify-between gap-2 rounded-[22px] bg-slate-950/55 px-3.5 py-2.5 text-left text-xs font-semibold text-slate-200 ring-1 ring-white/[0.06] transition hover:bg-white/[0.08]"
              >
                <span className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
                  <span>{t.consentAdsBtn}</span>
                </span>
                <span className="rounded-full bg-cyan-500/15 px-2.5 py-0.5 text-[10px] font-bold text-cyan-300">
                  {t.editBtn}
                </span>
              </button>

              <div className="flex items-center justify-between gap-2 rounded-[22px] bg-slate-950/55 px-3.5 py-2 text-xs ring-1 ring-white/[0.06]">
                <button
                  type="button"
                  onClick={() => {
                    setProfileSheetOpen(false);
                    openLegalModal('kvkk');
                  }}
                  className="flex flex-1 items-center gap-2 text-left font-semibold text-slate-200 transition hover:text-emerald-300"
                >
                  <FileText className="h-4 w-4 shrink-0 text-emerald-400" />
                  <span>{t.kvkkBtn}</span>
                </button>
                <a
                  href="/kvkk.html"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={t.kvkkBtn}
                  className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] px-2.5 py-1 text-[10px] font-semibold text-cyan-300 transition hover:bg-white/15"
                >
                  {t.pageBtn} <ExternalLink className="h-3 w-3" />
                </a>
              </div>

              <div className="flex items-center justify-between gap-2 rounded-[22px] bg-slate-950/55 px-3.5 py-2 text-xs ring-1 ring-white/[0.06]">
                <button
                  type="button"
                  onClick={() => {
                    setProfileSheetOpen(false);
                    openLegalModal('privacy');
                  }}
                  className="flex flex-1 items-center gap-2 text-left font-semibold text-slate-200 transition hover:text-cyan-300"
                >
                  <Lock className="h-4 w-4 shrink-0 text-cyan-400" />
                  <span>{t.privacyBtn}</span>
                </button>
                <a
                  href="/privacy-policy.html"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={t.privacyBtn}
                  className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] px-2.5 py-1 text-[10px] font-semibold text-cyan-300 transition hover:bg-white/15"
                >
                  {t.pageBtn} <ExternalLink className="h-3 w-3" />
                </a>
              </div>

              <a
                href="/account-data-deletion.html"
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center justify-between gap-2 rounded-[22px] bg-slate-950/55 px-3.5 py-2 text-xs font-semibold text-rose-300 ring-1 ring-rose-500/20 transition hover:bg-rose-500/10"
              >
                <span className="flex items-center gap-2">
                  <Trash2 className="h-4 w-4 shrink-0 text-rose-400" />
                  <span>{t.dataDeletionLink}</span>
                </span>
                <ExternalLink className="h-3.5 w-3.5 shrink-0" />
              </a>
            </div>
          </div>

          {/* 5. Player-Friendly Game Settings & Save Management (No Play Console / Developer Jargon) */}
          <div className="glass-arcade rounded-[28px] p-4">
            <div className="mb-3 flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-violet-300" />
              <h3 className="font-display text-xs font-bold uppercase tracking-wider text-slate-200">
                {t.settingsSectionTitle}
              </h3>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                className="flex w-full items-center justify-between gap-3 rounded-[22px] bg-slate-950/55 px-3.5 py-2.5 text-left ring-1 ring-white/[0.06] transition hover:bg-white/[0.08]"
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                      muted ? 'bg-rose-500/20 text-rose-300' : 'bg-emerald-500/20 text-emerald-300'
                    }`}
                  >
                    {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xs font-bold text-slate-100">
                      {t.soundEffectsTitle}
                    </span>
                    <span className="block text-[10px] text-slate-400">
                      {t.soundEffectsDesc}
                    </span>
                  </span>
                </span>
                <span
                  className={`shrink-0 rounded-full px-3 py-1 text-[10px] font-extrabold ${
                    muted
                      ? 'bg-rose-500/20 text-rose-200'
                      : 'bg-emerald-400/20 text-emerald-300'
                  }`}
                >
                  {muted ? t.offLabel : t.onLabel}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setProfileSheetOpen(false);
                  openLegalModal('sqlite');
                }}
                className="flex w-full items-center justify-between gap-3 rounded-[22px] bg-slate-950/55 px-3.5 py-2.5 text-left ring-1 ring-white/[0.06] transition hover:bg-white/[0.08]"
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-400/15 text-amber-300">
                    <Database className="h-4 w-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xs font-bold text-slate-100">
                      {t.matchHistoryTitle}
                    </span>
                    <span className="block text-[10px] text-slate-400">
                      {t.matchHistoryDesc}
                    </span>
                  </span>
                </span>
                <span className="shrink-0 rounded-full bg-cyan-500/15 px-3 py-1 text-[10px] font-bold text-cyan-300">
                  {t.historyBtn}
                </span>
              </button>

              <button
                type="button"
                onClick={handleInlineProfileReset}
                className={`flex w-full items-center justify-between gap-3 rounded-[22px] px-3.5 py-2.5 text-left ring-1 transition ${
                  confirmProfileReset
                    ? 'bg-rose-600/30 ring-rose-400 hover:bg-rose-600/40'
                    : 'bg-slate-950/55 ring-rose-500/25 hover:bg-rose-500/10'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-rose-500/20 text-rose-300">
                    <Trash2 className="h-4 w-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xs font-bold text-rose-200">
                      {confirmProfileReset ? t.resetDataConfirmTitle : t.resetDataTitle}
                    </span>
                    <span className="block text-[10px] text-slate-400">
                      {t.resetDataDesc}
                    </span>
                  </span>
                </span>
                <span className="shrink-0 rounded-full bg-rose-500/25 px-3 py-1 text-[10px] font-bold text-rose-200">
                  {confirmProfileReset ? t.confirmResetBtn : t.resetBtn}
                </span>
              </button>
            </div>
          </div>
        </aside>
      </NativeDialog>

      {/* Legal, KVKK & Match History Native Modal */}
      <LegalAndMobileModal
        open={modalOpen}
        initialTab={modalTab}
        consent={consent}
        isFirstLaunchOnboarding={isOnboardingModal}
        lang={language}
        onClose={() => setModalOpen(false)}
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

      {/* Game Over Native <dialog> with 1x Rewarded Ad Revive */}
      <NativeDialog
        open={gameOver && gameOverModalOpen && !adModalState.open}
        onClose={() => setGameOverModalOpen(false)}
        ariaLabel={t.gameOverTitle}
        className="max-w-md rounded-[32px]"
      >
        <div className="p-6 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-rose-500/20 to-amber-500/20 ring-1 ring-rose-500/40">
            <Trophy className="h-7 w-7 text-amber-300" />
          </div>

          <h2 className="font-display mt-3 text-2xl font-extrabold text-white">
            {t.gameOverTitle}
          </h2>
          {isNewRecord && (
            <div className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-3 py-0.5 text-xs font-bold text-amber-300">
              <Crown className="h-3.5 w-3.5" />
              {t.newRecordBadge}
            </div>
          )}

          <div className="mt-4 grid grid-cols-3 gap-2 rounded-[24px] border border-slate-800 bg-slate-950/80 p-3">
            <div>
              <div className="text-[10px] text-slate-400">{t.finalScoreLabel}</div>
              <div className="font-display tabular-nums text-lg font-extrabold text-white">
                {effectiveRunScore}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">{t.record}</div>
              <div className="font-display tabular-nums text-lg font-extrabold text-amber-300">
                {highScore}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">{t.maxComboLabel}</div>
              <div className="font-display tabular-nums text-lg font-extrabold text-cyan-300">
                x{Math.max(1, maxCombo)}
              </div>
            </div>
          </div>

          <div className="mt-5 space-y-2.5">
            {!reviveUsedThisRun && MONETIZATION_CONFIG.rewardedEnabled && (
              <button
                type="button"
                onClick={handleRewardedRevive}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 px-4 py-3 text-xs font-extrabold text-slate-950 shadow-lg transition hover:brightness-110"
              >
                <Tv className="h-4 w-4" />
                {t.watchAdRevive}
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
              className="flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400 px-4 py-3 text-xs font-extrabold text-slate-950 shadow-lg transition hover:brightness-110"
            >
              <RotateCcw className="h-4 w-4" />
              {t.playAgainBtn}
            </button>
          </div>
        </div>
      </NativeDialog>

      {/* Adventure Level Complete Native <dialog> */}
      <NativeDialog
        open={levelCompleteOpen}
        onClose={() => setLevelCompleteOpen(false)}
        ariaLabel={`${t.levelPrefix} ${level} ${t.adventureCompleteTitleSuffix}`}
        className="max-w-md rounded-[32px]"
      >
        <div className="p-6 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500/25 to-violet-500/25 ring-1 ring-emerald-400/50">
            <Trophy className="h-7 w-7 text-emerald-300" />
          </div>

          <h2 className="font-display mt-3 text-2xl font-extrabold text-white">
            {t.levelPrefix} {level} {t.adventureCompleteTitleSuffix}
          </h2>
          <p className="mt-1 text-xs text-slate-300">
            {t.adventureCompleteSub}
          </p>

          <div className="mt-4 grid grid-cols-2 gap-2.5 rounded-[24px] border border-slate-800 bg-slate-950/80 p-3">
            <div>
              <div className="text-[10px] text-slate-400">{t.levelScoreLabel}</div>
              <div className="font-display tabular-nums text-lg font-extrabold text-emerald-300">
                {score}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">{t.cumulativeScoreLabel}</div>
              <div className="font-display tabular-nums text-lg font-extrabold text-amber-300">
                {adventureTotalScore + score}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleAdvanceAdventureLevel}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500 px-4 py-3 text-xs font-extrabold text-white shadow-lg transition hover:brightness-110"
          >
            <Compass className="h-4 w-4" />
            {t.nextLevelBtn} ({t.levelPrefix} {level + 1})
          </button>
        </div>
      </NativeDialog>
    </div>
  );
}

export default App;
