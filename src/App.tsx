import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  BarChart3,
  Bomb,
  Check,
  Compass,
  Crown,
  Database,
  Edit3,
  Flame,
  Infinity as InfinityIcon,
  Lock,
  RefreshCw,
  RotateCcw,
  RotateCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trophy,
  Tv,
  User,
  Volume2,
  VolumeX,
  X,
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
import { mountLiveStatsWidget } from './vue-widget/LiveStatsWidget.js';
import { GridDashLogo } from './components/LogoMarks';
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

export function App(): React.ReactElement {
  useMemo(() => {
    gridSqliteDb.init();
  }, []);

  const [consent, setConsent] = useState<ConsentPreferences | null>(() =>
    gridSqliteDb.getConsent()
  );
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [modalTab, setModalTab] = useState<ModalTab>('consent');
  const [isOnboardingModal, setIsOnboardingModal] = useState<boolean>(false);
  const [profileSheetOpen, setProfileSheetOpen] = useState<boolean>(false);
  const [playerName, setPlayerName] = useState<string>(() => {
    try {
      return window.localStorage.getItem('griddash_player_name') || 'Blok Ustası';
    } catch {
      return 'Blok Ustası';
    }
  });
  const [editingName, setEditingName] = useState<boolean>(false);
  const [nameDraft, setNameDraft] = useState<string>(playerName);
  const [careerStats, setCareerStats] = useState<AggregateStats>(() =>
    gridSqliteDb.getAggregateStats()
  );

  const [mode, setMode] = useState<GameMode>('classic');
  const [level, setLevel] = useState<number>(1);
  const [adventureMeta, setAdventureMeta] = useState(() => createAdventureGrid(1));

  const [grid, setGrid] = useState<GridMatrix>(() => createEmptyGrid());
  const [tray, setTray] = useState<TrayPiece[]>(() => generateTray(createEmptyGrid()));

  const [score, setScore] = useState<number>(0);
  const [adventureTotalScore, setAdventureTotalScore] = useState<number>(0);
  const [highScore, setHighScore] = useState<number>(() =>
    gridSqliteDb.getHighScore('classic')
  );
  const [combo, setCombo] = useState<number>(0);
  const [maxCombo, setMaxCombo] = useState<number>(0);
  const [linesCleared, setLinesCleared] = useState<number>(0);
  const [totalLinesRun, setTotalLinesRun] = useState<number>(0);
  const [movesCount, setMovesCount] = useState<number>(0);

  const [powerUps, setPowerUps] = useState<PowerUpCounts>({ ...INITIAL_POWERUPS });
  const [bombModeActive, setBombModeActive] = useState<boolean>(false);
  const [rotateModeActive, setRotateModeActive] = useState<boolean>(false);
  const [selectedPieceUid, setSelectedPieceUid] = useState<string | null>(null);
  const [muted, setMuted] = useState<boolean>(false);

  const [gameOver, setGameOver] = useState<boolean>(false);
  const [gameOverModalOpen, setGameOverModalOpen] = useState<boolean>(false);
  const [isNewRecord, setIsNewRecord] = useState<boolean>(false);
  const [reviveUsedThisRun, setReviveUsedThisRun] = useState<boolean>(false);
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
  ]);

  const refreshLeaderboardAndBest = useCallback((targetMode: GameMode) => {
    setHighScore(gridSqliteDb.getHighScore(targetMode));
    setLeaderboardTop(gridSqliteDb.getLeaderboard(5));
    setCareerStats(gridSqliteDb.getAggregateStats());
  }, []);

  const openProfileSheet = useCallback(() => {
    refreshLeaderboardAndBest(mode);
    setNameDraft(playerName);
    setEditingName(false);
    setProfileSheetOpen(true);
  }, [mode, playerName, refreshLeaderboardAndBest]);

  const handleSavePlayerName = useCallback(() => {
    const trimmed = nameDraft.trim().slice(0, 24) || 'Blok Ustası';
    setPlayerName(trimmed);
    setNameDraft(trimmed);
    setEditingName(false);
    try {
      window.localStorage.setItem('griddash_player_name', trimmed);
    } catch {
      // Ignore storage failures
    }
  }, [nameDraft]);

  const openLegalModal = useCallback((tab: ModalTab) => {
    setIsOnboardingModal(false);
    setModalTab(tab);
    setModalOpen(true);
  }, []);

  const startFreshGame = useCallback(
    (targetMode: GameMode, targetLevel = 1, keepAdventureTotal = false) => {
      let nextGrid: GridMatrix;
      if (targetMode === 'adventure') {
        const adv = createAdventureGrid(targetLevel);
        setAdventureMeta(adv);
        nextGrid = adv.grid;
      } else {
        nextGrid = createEmptyGrid();
      }

      setMode(targetMode);
      setLevel(targetLevel);
      setGrid(nextGrid);
      setTray(generateTray(nextGrid));
      setScore(0);
      if (!keepAdventureTotal) {
        setAdventureTotalScore(0);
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

  const handleRestartWithInterstitialCheck = useCallback(
    (targetMode: GameMode = mode, targetLevel = 1) => {
      if (adMobService.canShowInterstitial()) {
        setAdModalState({
          open: true,
          mode: 'interstitial',
          onAfterAd: () => {
            startFreshGame(targetMode, targetLevel, false);
          },
        });
      } else {
        startFreshGame(targetMode, targetLevel, false);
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
          ? 'TAM TEMİZLİK! +300'
          : nextCombo >= 2
            ? `SÜPER KOMBO x${nextCombo}!`
            : `${evalResult.totalLinesCleared} HAT TEMİZLENDİ!`;

        spawnClearEffects(evalResult.clearedCells, {
          text: popupText,
          subtext: `+${evalResult.pointsEarned} puan`,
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
        text: '3x3 BOMBA!',
        subtext: `${result.clearedCount} blok patladı (+${bonus})`,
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
          text: 'CANLANDIRMA!',
          subtext: 'Merkez temizlendi & yeni bloklar hazır',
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

    gridSqliteDb.recordScore('adventure', accumulatedScore, maxCombo, totalLinesRun, level);
    startFreshGame('adventure', nextLvl, true);
  };

  const handleModeSwitch = (targetMode: GameMode) => {
    if (targetMode === mode) return;
    if (movesCount > 0 && !gameOver) {
      adMobService.recordGameFinished();
    }
    handleRestartWithInterstitialCheck(targetMode, 1);
  };

  const handleManualRestart = () => {
    if (movesCount > 0 && !gameOver) {
      adMobService.recordGameFinished();
    }
    handleRestartWithInterstitialCheck(mode, mode === 'adventure' ? level : 1);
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
      ? { label: 'Grid Efsanesi', nextAt: 10000, prevAt: 5000 }
      : profileXp >= 2000
        ? { label: 'Blok Ustası', nextAt: 5000, prevAt: 2000 }
        : profileXp >= 500
          ? { label: 'Stratejist', nextAt: 2000, prevAt: 500 }
          : { label: 'Başlangıç', nextAt: 500, prevAt: 0 };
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
                  Klasik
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
                  Macera
                </button>
              </div>
            </div>

            {/* Right: Circular Mobile Actions (Sound, Restart & Profile) */}
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-label={muted ? 'Sesi Aç' : 'Sesi Kapat'}
                title={muted ? 'Sesi Aç' : 'Sesi Kapat'}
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
                aria-label="Yeni Oyun"
                title="Yeniden Başlat"
                className="glass-pill flex h-8 w-8 items-center justify-center rounded-full text-slate-100 transition hover:bg-white/10"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={openProfileSheet}
                aria-label="Oyuncu Profili"
                title="Oyuncu Profili, İstatistikler ve Ayarlar"
                className={`glass-pill relative flex h-8 w-8 items-center justify-center rounded-full transition hover:bg-white/10 ${
                  consent?.kvkkAccepted ? 'text-cyan-300' : 'text-amber-200 ring-1 ring-amber-400/50'
                }`}
              >
                <User className="h-3.5 w-3.5" />
                <span className="sr-only">Profil</span>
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

        {/* Main Balanced 4-Zone Mobile Portrait Stage */}
        <main className="flex min-h-0 flex-1 flex-col items-center justify-between gap-1.5 px-3.5 py-1.5">
          {/* Flush Floating Scoreboard */}
          <div className="grid w-full grid-cols-[1fr_auto_1fr] items-center gap-2">
            {/* Left: High Score */}
            <div className="glass-arcade flex items-center gap-1.5 rounded-xl px-2.5 py-1">
              <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-amber-400/15 text-amber-300">
                <Crown className="h-3 w-3" />
              </div>
              <div className="min-w-0">
                <div className="text-[8px] font-semibold uppercase tracking-wider text-slate-300/80">
                  Rekor
                </div>
                <div className="font-display tabular-nums truncate text-xs font-extrabold text-amber-300 sm:text-sm">
                  {highScore}
                </div>
              </div>
            </div>

            {/* Center: Focal Score */}
            <div className="flex flex-col items-center px-1 text-center">
              <span className="text-[8px] font-bold uppercase tracking-widest text-cyan-300/90">
                {mode === 'adventure' ? `Seviye ${level}` : 'Skor'}
              </span>
              <span className="font-display tabular-nums bg-gradient-to-b from-white via-slate-100 to-cyan-200 bg-clip-text text-2xl font-black leading-none tracking-tight text-transparent drop-shadow-[0_4px_14px_rgba(34,211,238,0.28)] sm:text-3xl">
                {score}
              </span>
            </div>

            {/* Right: Combo & Lines */}
            <div className="glass-arcade flex items-center justify-end gap-1.5 rounded-xl px-2.5 py-1 text-right">
              <div className="min-w-0">
                <div className="text-[8px] font-semibold uppercase tracking-wider text-slate-300/80">
                  Kombo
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
            <div className="glass-arcade w-full rounded-xl border-violet-400/25 px-3 py-1">
              <div className="flex items-center justify-between text-[10px]">
                <span className="font-display font-bold text-violet-200">
                  {adventureMeta.title}
                </span>
                <span className="tabular-nums text-[9px] font-semibold text-slate-200">
                  Toplam: {adventureTotalScore + score}
                </span>
              </div>
              <div className="mt-1 grid grid-cols-2 gap-2.5 text-[9px]">
                <div>
                  <div className="flex justify-between text-slate-200">
                    <span>Puan</span>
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
                    <span>Hat</span>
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
            <div className="glass-arcade flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border-rose-400/35 bg-rose-500/15 px-3 py-1 text-[11px] text-rose-100">
              <span className="font-semibold">
                Hamle kalmadı · <strong className="tabular-nums text-white">{effectiveRunScore}</strong>
              </span>
              <div className="flex items-center gap-1.5">
                {!reviveUsedThisRun && MONETIZATION_CONFIG.rewardedEnabled && (
                  <button
                    type="button"
                    onClick={handleRewardedRevive}
                    className="rounded-full bg-amber-400 px-2.5 py-0.5 text-[10px] font-extrabold text-slate-950 transition hover:bg-amber-300"
                  >
                    🎬 Devam Et
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleRestartWithInterstitialCheck(mode, 1)}
                  className="rounded-full bg-emerald-400 px-2.5 py-0.5 text-[10px] font-extrabold text-slate-950 transition hover:bg-emerald-300"
                >
                  Tekrar
                </button>
              </div>
            </div>
          )}

          {levelWon && !levelCompleteOpen && (
            <div className="glass-arcade flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border-emerald-400/35 bg-emerald-500/15 px-3 py-1 text-[11px] text-emerald-100">
              <span className="font-semibold">Seviye {level} bitti!</span>
              <button
                type="button"
                onClick={handleAdvanceAdventureLevel}
                className="rounded-full bg-violet-500 px-3 py-0.5 text-[10px] font-bold text-white transition hover:bg-violet-400"
              >
                Sonraki →
              </button>
            </div>
          )}

          {/* Commanding 8x8 Board & Unified 3-Piece Tray */}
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
          />

          {/* Mobile Thumb-Zone Power-Up Pills */}
          <div className="grid w-full grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={handleBombButtonClick}
              className={`glass-pill flex items-center justify-between gap-1 rounded-xl px-2 py-1.5 text-[11px] font-bold transition ${
                bombModeActive
                  ? 'border-orange-400/70 bg-orange-500/20 text-white ring-2 ring-orange-400/50'
                  : 'hover:bg-white/[0.08]'
              }`}
            >
              <span className="flex items-center gap-1">
                <span className="flex h-5 w-5 items-center justify-center rounded-md bg-gradient-to-br from-orange-400/30 to-rose-500/25 text-orange-300">
                  <Bomb className="h-3 w-3" />
                </span>
                <span className="text-[10px] text-slate-100">Bomba</span>
              </span>
              <span
                className={`tabular-nums rounded-full px-1.5 py-0.5 text-[9px] font-extrabold ${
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
              className={`glass-pill flex items-center justify-between gap-1 rounded-xl px-2 py-1.5 text-[11px] font-bold transition ${
                rotateModeActive
                  ? 'border-violet-400/70 bg-violet-500/20 text-white ring-2 ring-violet-400/50'
                  : 'hover:bg-white/[0.08]'
              }`}
            >
              <span className="flex items-center gap-1">
                <span className="flex h-5 w-5 items-center justify-center rounded-md bg-gradient-to-br from-violet-400/30 to-fuchsia-500/25 text-violet-300">
                  <RotateCw className="h-3 w-3" />
                </span>
                <span className="text-[10px] text-slate-100">Döndür</span>
              </span>
              <span
                className={`tabular-nums rounded-full px-1.5 py-0.5 text-[9px] font-extrabold ${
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
              className="glass-pill flex items-center justify-between gap-1 rounded-xl px-2 py-1.5 text-[11px] font-bold transition hover:bg-white/[0.08]"
            >
              <span className="flex items-center gap-1">
                <span className="flex h-5 w-5 items-center justify-center rounded-md bg-gradient-to-br from-cyan-400/30 to-emerald-500/25 text-cyan-300">
                  <RefreshCw className="h-3 w-3" />
                </span>
                <span className="text-[10px] text-slate-100">Yenile</span>
              </span>
              <span
                className={`tabular-nums rounded-full px-1.5 py-0.5 text-[9px] font-extrabold ${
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

        {/* Minimal Slim Bottom AdMob Strip */}
        {bannerStatus.enabled && (
          <footer className="shrink-0 px-3.5 pb-2 pt-0.5">
            <div className="glass-pill flex h-[30px] w-full items-center justify-between gap-2 rounded-xl px-2.5">
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="shrink-0 rounded bg-amber-400/15 px-1.5 py-0.5 text-[8px] font-extrabold uppercase tracking-wider text-amber-300">
                  Sponsorlu
                </span>
                <span className="truncate text-[10px] font-medium text-slate-300">
                  Google AdMob · {bannerStatus.personalized ? 'Kişiselleştirilmiş' : 'Standart (NPA)'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => openLegalModal('consent')}
                className="shrink-0 rounded-full bg-white/[0.06] px-2 py-0.5 text-[9px] font-semibold text-cyan-300 transition hover:bg-white/10"
              >
                Tercih
              </button>
            </div>
          </footer>
        )}
      </div>

      {/* Unified Player Profile Modal Page (Avatar, Career Stats, Vue 3 Live Analytics, Leaderboard & Settings) */}
      <NativeDialog
        open={profileSheetOpen}
        onClose={() => setProfileSheetOpen(false)}
        ariaLabel="Oyuncu Profili"
        className="max-w-md"
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
          <div className="flex items-center gap-2">
            <User className="h-4 w-4 text-cyan-300" />
            <h2 className="font-display text-sm font-bold text-white">Oyuncu Profili</h2>
          </div>
          <button
            type="button"
            onClick={() => setProfileSheetOpen(false)}
            aria-label="Kapat"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <aside className="telemetry-panel modal-scroll-body space-y-3 overflow-y-auto p-4">
          {/* 1. Player Identity & Rank Card (Offline Local Storage) */}
          <div className="glass-arcade rounded-3xl p-4">
            <div className="flex items-center gap-3">
              <div className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-slate-900/90 ring-1 ring-cyan-400/35">
                <GridDashLogo variant="3" className="h-11 w-11" />
                <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-cyan-400 text-slate-950 ring-2 ring-slate-950">
                  <User className="h-3 w-3" />
                </span>
              </div>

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
                      aria-label="Oyuncu Adı"
                      className="w-full rounded-lg border border-cyan-400/50 bg-slate-950/90 px-2.5 py-1 text-xs font-bold text-white outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleSavePlayerName}
                      aria-label="Adı Kaydet"
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-400 text-slate-950 transition hover:bg-emerald-300"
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
                      aria-label="Oyuncu Adını Düzenle"
                      className="rounded-md p-1 text-slate-400 transition hover:bg-white/10 hover:text-cyan-300"
                    >
                      <Edit3 className="h-3 w-3" />
                    </button>
                  </div>
                )}

                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <span className="rounded-full bg-cyan-400/15 px-2 py-0.5 text-[10px] font-bold text-cyan-300 ring-1 ring-cyan-400/30">
                    {profileRank.label}
                  </span>
                  <span className="text-[10px] text-slate-400">Çevrimdışı Cihaz Profili</span>
                </div>
              </div>
            </div>

            <div className="mt-3">
              <div className="flex items-center justify-between text-[10px] text-slate-300">
                <span>Seviye Puanı (XP)</span>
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
              <div className="rounded-2xl bg-slate-950/50 p-2 ring-1 ring-white/[0.05]">
                <div className="text-[9px] text-slate-400">Oyun</div>
                <div className="font-display tabular-nums text-sm font-extrabold text-white">
                  {careerStats.totalGames}
                </div>
              </div>
              <div className="rounded-2xl bg-slate-950/50 p-2 ring-1 ring-white/[0.05]">
                <div className="text-[9px] text-slate-400">Rekor</div>
                <div className="font-display tabular-nums text-sm font-extrabold text-amber-300">
                  {careerStats.bestScore}
                </div>
              </div>
              <div className="rounded-2xl bg-slate-950/50 p-2 ring-1 ring-white/[0.05]">
                <div className="text-[9px] text-slate-400">Hat</div>
                <div className="font-display tabular-nums text-sm font-extrabold text-emerald-300">
                  {careerStats.totalLinesCleared}
                </div>
              </div>
              <div className="rounded-2xl bg-slate-950/50 p-2 ring-1 ring-white/[0.05]">
                <div className="text-[9px] text-slate-400">Kombo</div>
                <div className="font-display tabular-nums text-sm font-extrabold text-cyan-300">
                  x{Math.max(1, careerStats.highestCombo)}
                </div>
              </div>
            </div>
          </div>

          {/* 2. Real Vue 3 Live Game Analytics Widget (stays mounted in DOM for live telemetry) */}
          <div id="vue-stats-mount" />

          {/* 3. Clean Arcade Leaderboard Top 5 */}
          <div className="glass-arcade rounded-3xl p-4">
            <div className="mb-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Trophy className="h-4 w-4 text-amber-300" />
                <h3 className="font-display text-xs font-bold uppercase tracking-wider text-slate-200">
                  En Yüksek Skorlar
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setProfileSheetOpen(false);
                  openLegalModal('sqlite');
                }}
                className="text-[11px] font-semibold text-cyan-300 transition hover:text-cyan-200"
              >
                Tümü →
              </button>
            </div>

            {leaderboardTop.length === 0 ? (
              <p className="rounded-2xl bg-slate-950/45 p-3 text-xs leading-relaxed text-slate-400 ring-1 ring-white/[0.05]">
                İlk turunu tamamla, en yüksek skorların burada parlasın.
              </p>
            ) : (
              <div className="space-y-1.5">
                {leaderboardTop.map((row, idx) => (
                  <div
                    key={row.id}
                    className="flex items-center justify-between rounded-2xl bg-slate-950/45 px-3 py-1.5 text-xs ring-1 ring-white/[0.05]"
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
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          row.mode === 'adventure'
                            ? 'bg-violet-500/20 text-violet-300'
                            : 'bg-emerald-500/20 text-emerald-300'
                        }`}
                      >
                        {row.mode === 'adventure' ? `Seviye ${row.level_reached}` : 'Klasik'}
                      </span>
                      <span className="text-[11px] text-slate-400">{row.lines_cleared} hat</span>
                    </div>
                    <span className="font-display tabular-nums font-bold text-amber-300">
                      {row.score}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 4. Profile Settings, Privacy & System Shortcuts */}
          <div className="glass-arcade rounded-3xl p-4">
            <div className="mb-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-violet-300" />
                <h3 className="font-display text-xs font-bold uppercase tracking-wider text-slate-200">
                  Ayarlar &amp; Veri Yönetimi
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                className="rounded-full bg-white/[0.06] px-2.5 py-0.5 text-[10px] font-semibold text-slate-200 transition hover:bg-white/10"
              >
                Ses: {muted ? 'Kapalı' : 'Açık'}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setProfileSheetOpen(false);
                  openLegalModal('consent');
                }}
                className="flex items-center gap-2 rounded-2xl bg-slate-950/55 px-3 py-2 text-left text-xs font-semibold text-slate-200 ring-1 ring-white/[0.06] transition hover:bg-white/[0.08]"
              >
                {consent?.kvkkAccepted ? (
                  <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
                ) : (
                  <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400" />
                )}
                <span>KVKK &amp; Rıza</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setProfileSheetOpen(false);
                  openLegalModal('privacy');
                }}
                className="flex items-center gap-2 rounded-2xl bg-slate-950/55 px-3 py-2 text-left text-xs font-semibold text-slate-200 ring-1 ring-white/[0.06] transition hover:bg-white/[0.08]"
              >
                <Lock className="h-4 w-4 shrink-0 text-cyan-400" />
                <span>Gizlilik</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setProfileSheetOpen(false);
                  openLegalModal('sqlite');
                }}
                className="flex items-center gap-2 rounded-2xl bg-slate-950/55 px-3 py-2 text-left text-xs font-semibold text-slate-200 ring-1 ring-white/[0.06] transition hover:bg-white/[0.08]"
              >
                <Database className="h-4 w-4 shrink-0 text-amber-400" />
                <span>SQLite Veriler</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setProfileSheetOpen(false);
                  openLegalModal('playconsole');
                }}
                className="flex items-center gap-2 rounded-2xl bg-slate-950/55 px-3 py-2 text-left text-xs font-semibold text-slate-200 ring-1 ring-white/[0.06] transition hover:bg-white/[0.08]"
              >
                <Smartphone className="h-4 w-4 shrink-0 text-violet-400" />
                <span>Play Console</span>
              </button>
            </div>

            <div className="mt-2.5 flex items-center justify-between border-t border-white/[0.06] pt-2 text-[11px] text-slate-400">
              <button
                type="button"
                onClick={() => {
                  setProfileSheetOpen(false);
                  openLegalModal('kvkk');
                }}
                className="transition hover:text-emerald-300"
              >
                KVKK Aydınlatma Metni
              </button>
              <a
                href="/account-data-deletion.html"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-rose-300 transition hover:text-rose-200"
              >
                Veri Silme Sayfası →
              </a>
            </div>
          </div>
        </aside>
      </NativeDialog>

      {/* Legal, KVKK, SQLite & Play Console Native Modal */}
      <LegalAndMobileModal
        open={modalOpen}
        initialTab={modalTab}
        consent={consent}
        isFirstLaunchOnboarding={isOnboardingModal}
        onClose={() => setModalOpen(false)}
        onConsentSaved={(next) => setConsent(next)}
        onDataWiped={() => {
          setConsent(null);
          setPlayerName('Blok Ustası');
          setNameDraft('Blok Ustası');
          try {
            window.localStorage.removeItem('griddash_player_name');
          } catch {
            // Ignore storage failures
          }
          refreshLeaderboardAndBest(mode);
        }}
      />

      {/* AdMob Rewarded & Interstitial Simulation Modal */}
      <AdMobSimulationDialog
        open={adModalState.open}
        mode={adModalState.mode}
        rewardType={adModalState.rewardType}
        personalized={bannerStatus.personalized}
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
        ariaLabel="Oyun Bitti"
        className="max-w-md"
      >
        <div className="p-6 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-500/20 to-amber-500/20 ring-1 ring-rose-500/40">
            <Trophy className="h-7 w-7 text-amber-300" />
          </div>

          <h2 className="font-display mt-3 text-2xl font-extrabold text-white">
            Hamle Kalmadı!
          </h2>
          {isNewRecord && (
            <div className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-3 py-0.5 text-xs font-bold text-amber-300">
              <Crown className="h-3.5 w-3.5" />
              Yeni Rekor!
            </div>
          )}

          <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl border border-slate-800 bg-slate-950/80 p-3">
            <div>
              <div className="text-[10px] text-slate-400">Skor</div>
              <div className="font-display tabular-nums text-lg font-extrabold text-white">
                {effectiveRunScore}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">Rekor</div>
              <div className="font-display tabular-nums text-lg font-extrabold text-amber-300">
                {highScore}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">Kombo</div>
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
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 px-4 py-3 text-xs font-extrabold text-slate-950 shadow-lg transition hover:brightness-110"
              >
                <Tv className="h-4 w-4" />
                Reklam İzle & Devam Et (Merkez 3x3 Temizle)
              </button>
            )}

            <button
              type="button"
              onClick={() => handleRestartWithInterstitialCheck(mode, 1)}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-400 to-cyan-400 px-4 py-3 text-xs font-extrabold text-slate-950 shadow-lg transition hover:brightness-110"
            >
              <RotateCcw className="h-4 w-4" />
              Tekrar Oyna
            </button>
          </div>
        </div>
      </NativeDialog>

      {/* Adventure Level Complete Native <dialog> */}
      <NativeDialog
        open={levelCompleteOpen}
        onClose={() => setLevelCompleteOpen(false)}
        ariaLabel="Seviye Tamamlandı"
        className="max-w-md"
      >
        <div className="p-6 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500/25 to-violet-500/25 ring-1 ring-emerald-400/50">
            <Trophy className="h-7 w-7 text-emerald-300" />
          </div>

          <h2 className="font-display mt-3 text-2xl font-extrabold text-white">
            Seviye {level} Tamamlandı!
          </h2>
          <p className="mt-1 text-xs text-slate-300">
            {adventureMeta.title} hedefi başarıyla geçildi.
          </p>

          <div className="mt-4 grid grid-cols-2 gap-2.5 rounded-2xl border border-slate-800 bg-slate-950/80 p-3">
            <div>
              <div className="text-[10px] text-slate-400">Seviye Skoru</div>
              <div className="font-display tabular-nums text-lg font-extrabold text-emerald-300">
                {score}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">Toplam Macera Skoru</div>
              <div className="font-display tabular-nums text-lg font-extrabold text-amber-300">
                {adventureTotalScore + score}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleAdvanceAdventureLevel}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-violet-500 to-fuchsia-500 px-4 py-3 text-xs font-extrabold text-white shadow-lg transition hover:brightness-110"
          >
            <Compass className="h-4 w-4" />
            Sonraki Seviye (Seviye {level + 1})
          </button>
        </div>
      </NativeDialog>
    </div>
  );
}

export default App;
