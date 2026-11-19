import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Dimensions,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  Vibration,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import {
  applyBomb3x3,
  calculateOccupancyPct,
  canPlaceAnywhere,
  canPlaceShape,
  COLOR_PALETTE,
  createAdventureGrid,
  createEmptyGrid,
  findPotentialClears,
  generateTray,
  GRID_SIZE,
  placeAndEvaluate,
  rotateShapeMatrix,
  type BlockColor,
  type GridMatrix,
  type PowerUpCounts,
  type ShapeMatrix,
  type TrayPiece,
} from './src/engine/gameLogic';
import {
  getAdventureState,
  getConsent,
  getHapticsEnabled,
  getHighScore,
  getLeaderboard,
  initDatabase,
  saveAdventureProgress,
  saveConsent,
  saveScore,
  setHapticsEnabled,
  wipeAllUserData,
  type GameMode,
  type MobileAdventureState,
  type MobileConsentPreferences,
  type MobileLeaderboardRow,
} from './src/db/nativeSqlite';
import {
  ACIK_RIZA_OPTIONS,
  GIZLILIK_POLITIKASI_BILINGUAL,
  KVKK_AYDINLATMA_EN,
  KVKK_AYDINLATMA_TR,
  MOBILE_LEGAL_VERSION,
} from './src/legal/consentTexts';
import {
  AdMobBannerSlot,
  getMonetizationStatus,
  initializeAdMobSdk,
  recordRoundFinished,
  registerFallbackTestAdHandler,
  showBetweenRoundsInterstitial,
  showRewardedAd,
  SUBSCRIPTIONS_ENABLED,
  type FallbackTestAdRequest,
} from './src/services/adMobService';

const { width: WINDOW_WIDTH, height: WINDOW_HEIGHT } = Dimensions.get('window');
const BOARD_PADDING = 6;
const CELL_GAP = 3;
const MAX_BOARD_SIZE = Math.min(WINDOW_WIDTH - 24, Math.floor(WINDOW_HEIGHT * 0.44), 392);
const CELL_SIZE = Math.floor((MAX_BOARD_SIZE - BOARD_PADDING * 2 - CELL_GAP * (GRID_SIZE - 1)) / GRID_SIZE);
const ACTUAL_BOARD_SIZE = CELL_SIZE * GRID_SIZE + CELL_GAP * (GRID_SIZE - 1) + BOARD_PADDING * 2;
const CELL_PITCH = CELL_SIZE + CELL_GAP;
const DRAG_FINGER_OFFSET_Y = Math.max(76, CELL_SIZE * 2.1);

interface DragState {
  pieceUid: string;
  x: number;
  y: number;
  hoverRow: number | null;
  hoverCol: number | null;
  canDrop: boolean;
}

interface BoardMetrics {
  x: number;
  y: number;
  width: number;
  height: number;
}

function getPreviewCoordinates(
  matrix: ShapeMatrix,
  row: number,
  col: number
): Set<string> {
  const coords = new Set<string>();
  for (let r = 0; r < matrix.length; r++) {
    for (let c = 0; c < matrix[0].length; c++) {
      if (matrix[r][c] === 1) {
        coords.add(`${row + r}:${col + c}`);
      }
    }
  }
  return coords;
}

interface JewelBlockProps {
  color: BlockColor;
  size: number;
  isClearingHighlight?: boolean;
}

const JewelBlock: React.FC<JewelBlockProps> = ({ color, size, isClearingHighlight }) => {
  const palette = COLOR_PALETTE[color];
  return (
    <View
      style={[
        styles.jewelOuter,
        {
          width: size,
          height: size,
          backgroundColor: palette.darkHex,
          borderColor: isClearingHighlight ? '#fef08a' : palette.lightHex,
          borderWidth: isClearingHighlight ? 1.8 : 1,
        },
      ]}
    >
      <View
        style={[
          styles.jewelFace,
          {
            backgroundColor: palette.hex,
          },
        ]}
      >
        <View style={styles.jewelHighlight} />
      </View>
    </View>
  );
};

interface MiniShapePreviewProps {
  matrix: ShapeMatrix;
  color: BlockColor;
  cellSize: number;
}

const MiniShapePreview: React.FC<MiniShapePreviewProps> = ({ matrix, color, cellSize }) => {
  return (
    <View style={{ gap: 2, alignItems: 'center', justifyContent: 'center' }}>
      {matrix.map((row, rIdx) => (
        <View key={rIdx} style={{ flexDirection: 'row', gap: 2 }}>
          {row.map((val, cIdx) => (
            <View
              key={cIdx}
              style={{
                width: cellSize,
                height: cellSize,
              }}
            >
              {val === 1 ? <JewelBlock color={color} size={cellSize} /> : null}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
};

export default function App() {
  const [dbReady, setDbReady] = useState(false);
  const [consent, setConsent] = useState<MobileConsentPreferences | null>(null);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [onboardingPersonalization, setOnboardingPersonalization] = useState(false);
  const [onboardingTelemetry, setOnboardingTelemetry] = useState(false);
  const [onboardingNoticeExpanded, setOnboardingNoticeExpanded] = useState(false);

  const [mode, setMode] = useState<GameMode>('classic');
  const [adventureState, setAdventureState] = useState<MobileAdventureState>({
    currentLevel: 1,
    bestLevelReached: 1,
    totalStars: 0,
    updatedAt: new Date().toISOString(),
  });
  const [adventureMeta, setAdventureMeta] = useState(() => createAdventureGrid(1));

  const [grid, setGrid] = useState<GridMatrix>(() => createEmptyGrid());
  const [tray, setTray] = useState<TrayPiece[]>(() => generateTray(createEmptyGrid()));
  const [selectedPieceUid, setSelectedPieceUid] = useState<string | null>(null);
  const [bombMode, setBombMode] = useState(false);
  const [powerUps, setPowerUps] = useState<PowerUpCounts>({ bomb: 2, rotate: 3, refresh: 2 });

  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [linesCleared, setLinesCleared] = useState(0);
  const [revivedThisRound, setRevivedThisRound] = useState(false);

  const [gameOver, setGameOver] = useState(false);
  const [adventureWon, setAdventureWon] = useState(false);
  const [hapticsOn, setHapticsOn] = useState(true);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<'general' | 'leaderboard' | 'kvkk' | 'privacy'>('general');
  const [leaderboardRows, setLeaderboardRows] = useState<MobileLeaderboardRow[]>([]);

  const [dragState, setDragState] = useState<DragState | null>(null);
  const [toastText, setToastText] = useState<string | null>(null);
  const toastAnim = useRef(new Animated.Value(0)).current;

  // Fallback Test Ad modal state (Expo Go)
  const [fallbackAdReq, setFallbackAdReq] = useState<FallbackTestAdRequest | null>(null);
  const [fallbackCountdown, setFallbackCountdown] = useState(0);

  const boardRef = useRef<View | null>(null);
  const boardMetricsRef = useRef<BoardMetrics | null>(null);

  // Fresh refs to avoid stale closures inside PanResponder
  const gridRef = useRef(grid);
  const trayRef = useRef(tray);
  const comboRef = useRef(combo);
  const hapticsRef = useRef(hapticsOn);
  const bombModeRef = useRef(bombMode);
  const gameOverRef = useRef(gameOver);
  const selectedUidRef = useRef(selectedPieceUid);

  gridRef.current = grid;
  trayRef.current = tray;
  comboRef.current = combo;
  hapticsRef.current = hapticsOn;
  bombModeRef.current = bombMode;
  gameOverRef.current = gameOver;
  selectedUidRef.current = selectedPieceUid;

  const triggerToast = useCallback(
    (msg: string) => {
      setToastText(msg);
      toastAnim.setValue(0);
      Animated.sequence([
        Animated.timing(toastAnim, { toValue: 1, duration: 180, useNativeDriver: true }),
        Animated.delay(950),
        Animated.timing(toastAnim, { toValue: 0, duration: 240, useNativeDriver: true }),
      ]).start(() => setToastText(null));
    },
    [toastAnim]
  );

  const pulseVibrate = useCallback((pattern: number | number[]) => {
    if (!hapticsRef.current) return;
    Vibration.vibrate(pattern);
  }, []);

  const refreshBoardMetrics = useCallback(() => {
    boardRef.current?.measureInWindow((x, y, width, height) => {
      if (width > 0 && height > 0) {
        boardMetricsRef.current = { x, y, width, height };
      }
    });
  }, []);

  // Register Expo Go Test Ad modal handler
  useEffect(() => {
    registerFallbackTestAdHandler((req) => {
      setFallbackAdReq(req);
      setFallbackCountdown(req.kind === 'rewarded' ? 3 : 1);
    });
    return () => registerFallbackTestAdHandler(null);
  }, []);

  useEffect(() => {
    if (!fallbackAdReq || fallbackCountdown <= 0) return;
    const timer = setTimeout(() => {
      setFallbackCountdown((c) => Math.max(0, c - 1));
    }, 1000);
    return () => clearTimeout(timer);
  }, [fallbackAdReq, fallbackCountdown]);

  // Initialize SQLite & load saved consent, high score, adventure progress
  useEffect(() => {
    initDatabase();
    const savedConsent = getConsent();
    const savedHigh = getHighScore('classic');
    const savedAdventure = getAdventureState();
    const savedHaptics = getHapticsEnabled();

    setConsent(savedConsent);
    setHighScore(savedHigh);
    setAdventureState(savedAdventure);
    setAdventureMeta(createAdventureGrid(savedAdventure.currentLevel));
    setHapticsOn(savedHaptics);
    setLeaderboardRows(getLeaderboard(10));

    if (!savedConsent?.kvkkAccepted) {
      setShowOnboarding(true);
    } else {
      initializeAdMobSdk();
    }
    setDbReady(true);
  }, []);

  const startNewGame = useCallback(
    (targetMode: GameMode, levelOverride?: number) => {
      const nextLevel = levelOverride ?? adventureState.currentLevel;
      if (targetMode === 'adventure') {
        const adv = createAdventureGrid(nextLevel);
        setAdventureMeta(adv);
        setGrid(adv.grid);
        setTray(generateTray(adv.grid));
        setHighScore(Math.max(getHighScore('adventure'), 0));
      } else {
        const fresh = createEmptyGrid();
        setGrid(fresh);
        setTray(generateTray(fresh));
        setHighScore(getHighScore('classic'));
      }
      setMode(targetMode);
      setScore(0);
      setCombo(0);
      setMaxCombo(0);
      setLinesCleared(0);
      setRevivedThisRound(false);
      setGameOver(false);
      setAdventureWon(false);
      setBombMode(false);
      setSelectedPieceUid(null);
      setPowerUps({ bomb: 2, rotate: 3, refresh: 2 });
    },
    [adventureState.currentLevel]
  );

  const checkGameOverOrAdvance = useCallback(
    (
      nextGrid: GridMatrix,
      nextTray: TrayPiece[],
      nextScore: number,
      nextMaxCombo: number,
      nextLinesCleared: number
    ) => {
      // Adventure win check
      if (
        mode === 'adventure' &&
        nextScore >= adventureMeta.targetScore &&
        nextLinesCleared >= adventureMeta.targetLines
      ) {
        saveScore('adventure', nextScore, nextMaxCombo, nextLinesCleared, adventureState.currentLevel);
        const updatedAdv = saveAdventureProgress(adventureState.currentLevel + 1, 1);
        setAdventureState(updatedAdv);
        setLeaderboardRows(getLeaderboard(10));
        setAdventureWon(true);
        pulseVibrate([0, 30, 50, 45]);
        return;
      }

      const remaining = nextTray.filter((p) => !p.used);
      const anyFits = remaining.some((p) => canPlaceAnywhere(nextGrid, p.shape.matrix));
      if (!anyFits && remaining.length > 0) {
        saveScore(
          mode,
          nextScore,
          nextMaxCombo,
          nextLinesCleared,
          mode === 'adventure' ? adventureState.currentLevel : 1
        );
        setLeaderboardRows(getLeaderboard(10));
        setGameOver(true);
        pulseVibrate([0, 50, 40, 60]);
      }
    },
    [adventureMeta, adventureState.currentLevel, mode, pulseVibrate]
  );

  const handlePlacePiece = useCallback(
    (pieceUid: string, targetRow: number, targetCol: number): boolean => {
      if (gameOverRef.current || adventureWon) return false;
      const currentTray = trayRef.current;
      const piece = currentTray.find((p) => p.uid === pieceUid && !p.used);
      if (!piece) return false;

      const currentGrid = gridRef.current;
      if (!canPlaceShape(currentGrid, piece.shape.matrix, targetRow, targetCol)) {
        return false;
      }

      const evalResult = placeAndEvaluate(
        currentGrid,
        piece.shape,
        targetRow,
        targetCol,
        comboRef.current
      );

      const nextScore = score + evalResult.pointsEarned;
      const nextMaxCombo = Math.max(maxCombo, evalResult.nextCombo);
      const nextLines = linesCleared + evalResult.linesCleared;

      let updatedTray = currentTray.map((p) =>
        p.uid === pieceUid ? { ...p, used: true } : p
      );
      if (updatedTray.every((p) => p.used)) {
        updatedTray = generateTray(evalResult.nextGrid);
      }

      setGrid(evalResult.nextGrid);
      setTray(updatedTray);
      setScore(nextScore);
      setCombo(evalResult.nextCombo);
      setMaxCombo(nextMaxCombo);
      setLinesCleared(nextLines);
      setSelectedPieceUid(null);
      if (nextScore > highScore) {
        setHighScore(nextScore);
      }

      if (evalResult.linesCleared > 0) {
        pulseVibrate(evalResult.linesCleared >= 2 ? [0, 18, 28, 36] : 24);
        const label = evalResult.allCleared
          ? `TAM TEMİZLİK! +${evalResult.pointsEarned}`
          : evalResult.nextCombo > 1
          ? `${evalResult.linesCleared} HAT • ${evalResult.nextCombo}x KOMBO (+${evalResult.pointsEarned})`
          : `${evalResult.linesCleared} HAT TEMİZLENDİ (+${evalResult.pointsEarned})`;
        triggerToast(label);
      } else {
        pulseVibrate(10);
      }

      checkGameOverOrAdvance(
        evalResult.nextGrid,
        updatedTray,
        nextScore,
        nextMaxCombo,
        nextLines
      );
      return true;
    },
    [adventureWon, checkGameOverOrAdvance, highScore, linesCleared, maxCombo, pulseVibrate, score, triggerToast]
  );

  const handlePlaceRef = useRef(handlePlacePiece);
  handlePlaceRef.current = handlePlacePiece;

  const computeGridTargetFromFinger = useCallback(
    (piece: TrayPiece, pageX: number, pageY: number): { row: number | null; col: number | null; canDrop: boolean } => {
      const rect = boardMetricsRef.current;
      if (!rect) return { row: null, col: null, canDrop: false };

      const liftedY = pageY - DRAG_FINGER_OFFSET_Y;
      const relX = pageX - rect.x - BOARD_PADDING;
      const relY = liftedY - rect.y - BOARD_PADDING;

      const rows = piece.shape.matrix.length;
      const cols = piece.shape.matrix[0]?.length ?? 1;

      const candidateRow = Math.round(relY / CELL_PITCH - rows / 2);
      const candidateCol = Math.round(relX / CELL_PITCH - cols / 2);

      if (
        candidateRow < -1 ||
        candidateRow > GRID_SIZE ||
        candidateCol < -1 ||
        candidateCol > GRID_SIZE
      ) {
        return { row: null, col: null, canDrop: false };
      }

      const valid = canPlaceShape(gridRef.current, piece.shape.matrix, candidateRow, candidateCol);
      return { row: candidateRow, col: candidateCol, canDrop: valid };
    },
    []
  );

  // Build stable PanResponders per tray slot index (0, 1, 2)
  const panResponders = useMemo(
    () =>
      [0, 1, 2].map((slotIdx) =>
        PanResponder.create({
          onStartShouldSetPanResponder: () => {
            const p = trayRef.current[slotIdx];
            return Boolean(p && !p.used && !gameOverRef.current && !bombModeRef.current);
          },
          onMoveShouldSetPanResponder: () => {
            const p = trayRef.current[slotIdx];
            return Boolean(p && !p.used && !gameOverRef.current && !bombModeRef.current);
          },
          onPanResponderGrant: (evt) => {
            refreshBoardMetrics();
            const p = trayRef.current[slotIdx];
            if (!p || p.used) return;
            const { pageX, pageY } = evt.nativeEvent;
            const hover = computeGridTargetFromFinger(p, pageX, pageY);
            setDragState({
              pieceUid: p.uid,
              x: pageX,
              y: pageY,
              hoverRow: hover.row,
              hoverCol: hover.col,
              canDrop: hover.canDrop,
            });
          },
          onPanResponderMove: (evt, gestureState) => {
            const p = trayRef.current[slotIdx];
            if (!p || p.used) return;
            const pageX = gestureState.moveX || evt.nativeEvent.pageX;
            const pageY = gestureState.moveY || evt.nativeEvent.pageY;
            const hover = computeGridTargetFromFinger(p, pageX, pageY);
            setDragState({
              pieceUid: p.uid,
              x: pageX,
              y: pageY,
              hoverRow: hover.row,
              hoverCol: hover.col,
              canDrop: hover.canDrop,
            });
          },
          onPanResponderRelease: (evt, gestureState) => {
            const p = trayRef.current[slotIdx];
            setDragState(null);
            if (!p || p.used) return;

            const movedDist = Math.hypot(gestureState.dx, gestureState.dy);
            if (movedDist < 10) {
              // Tap-to-select fallback
              setSelectedPieceUid((prev) => (prev === p.uid ? null : p.uid));
              pulseVibrate(8);
              return;
            }

            const pageX = gestureState.moveX || evt.nativeEvent.pageX;
            const pageY = gestureState.moveY || evt.nativeEvent.pageY;
            const hover = computeGridTargetFromFinger(p, pageX, pageY);
            if (hover.canDrop && hover.row !== null && hover.col !== null) {
              handlePlaceRef.current(p.uid, hover.row, hover.col);
            }
          },
          onPanResponderTerminate: () => {
            setDragState(null);
          },
        })
      ),
    [computeGridTargetFromFinger, pulseVibrate, refreshBoardMetrics]
  );

  const handleBoardCellPress = (row: number, col: number) => {
    if (gameOver || adventureWon) return;

    if (bombMode) {
      if (powerUps.bomb <= 0) {
        setBombMode(false);
        return;
      }
      const { nextGrid, clearedCells } = applyBomb3x3(grid, row, col);
      setGrid(nextGrid);
      setBombMode(false);
      setPowerUps((prev) => ({ ...prev, bomb: Math.max(0, prev.bomb - 1) }));
      pulseVibrate(42);
      triggerToast(`BOMBA! ${clearedCells} blok temizlendi`);
      return;
    }

    if (!selectedPieceUid) return;
    const piece = tray.find((p) => p.uid === selectedPieceUid && !p.used);
    if (!piece) return;

    // Try direct placement at tapped cell, or centered on tapped cell for intuitive tap play
    const rows = piece.shape.matrix.length;
    const cols = piece.shape.matrix[0]?.length ?? 1;
    const candidates: Array<[number, number]> = [
      [row, col],
      [row - Math.floor(rows / 2), col - Math.floor(cols / 2)],
    ];

    for (const [rCand, cCand] of candidates) {
      if (canPlaceShape(grid, piece.shape.matrix, rCand, cCand)) {
        handlePlacePiece(piece.uid, rCand, cCand);
        return;
      }
    }
    pulseVibrate(15);
    triggerToast('Bu taş buraya sığmıyor');
  };

  const handleUseRotate = () => {
    if (powerUps.rotate <= 0 || gameOver || adventureWon) return;
    const target =
      tray.find((p) => p.uid === selectedPieceUid && !p.used) ||
      tray.find((p) => !p.used);
    if (!target) return;

    const rotated = rotateShapeMatrix(target.shape.matrix);
    const nextTray = tray.map((p) =>
      p.uid === target.uid
        ? { ...p, shape: { ...p.shape, matrix: rotated } }
        : p
    );
    setTray(nextTray);
    setSelectedPieceUid(target.uid);
    setPowerUps((prev) => ({ ...prev, rotate: Math.max(0, prev.rotate - 1) }));
    pulseVibrate(12);
    triggerToast(`${target.shape.name} döndürüldü`);
    checkGameOverOrAdvance(grid, nextTray, score, maxCombo, linesCleared);
  };

  const handleUseRefresh = () => {
    if (powerUps.refresh <= 0 || gameOver || adventureWon) return;
    const freshTray = generateTray(grid);
    setTray(freshTray);
    setSelectedPieceUid(null);
    setPowerUps((prev) => ({ ...prev, refresh: Math.max(0, prev.refresh - 1) }));
    pulseVibrate(15);
    triggerToast('Taş tepsisi yenilendi!');
    checkGameOverOrAdvance(grid, freshTray, score, maxCombo, linesCleared);
  };

  const handleRewardedPowerUpRefill = async () => {
    const res = await showRewardedAd('powerup');
    if (res.rewarded) {
      setPowerUps((prev) => ({
        bomb: prev.bomb + 1,
        rotate: prev.rotate + 1,
        refresh: prev.refresh + 1,
      }));
      pulseVibrate([0, 20, 30, 20]);
      triggerToast('+1 Bomba, +1 Döndür, +1 Yenile kazanıldı!');
    }
  };

  const handleRewardedRevive = async () => {
    if (revivedThisRound) return;
    const res = await showRewardedAd('revive');
    if (res.rewarded) {
      // Clear center 4x4 tactical breathing space + fresh fitting tray
      const cleared = grid.map((r) => [...r]);
      for (let r = 2; r <= 5; r++) {
        for (let c = 2; c <= 5; c++) {
          cleared[r][c] = null;
        }
      }
      const revivedTray = generateTray(cleared);
      setGrid(cleared);
      setTray(revivedTray);
      setGameOver(false);
      setRevivedThisRound(true);
      pulseVibrate([0, 25, 35, 30]);
      triggerToast('1x Devam Et aktif! Merkez alan temizlendi');
    }
  };

  const handlePlayAgainWithInterstitial = async () => {
    recordRoundFinished();
    await showBetweenRoundsInterstitial();
    startNewGame(mode);
  };

  const handleConfirmOnboardingConsent = () => {
    const saved = saveConsent({
      kvkkAccepted: true,
      explicitConsentPersonalization: onboardingPersonalization,
      explicitConsentTelemetry: onboardingTelemetry,
      consentTimestamp: new Date().toISOString(),
      policyVersion: MOBILE_LEGAL_VERSION,
    });
    setConsent(saved);
    setShowOnboarding(false);
    initializeAdMobSdk();
  };

  const handleTogglePersonalization = (val: boolean) => {
    const next = saveConsent({
      kvkkAccepted: true,
      explicitConsentPersonalization: val,
      explicitConsentTelemetry: consent?.explicitConsentTelemetry ?? false,
      consentTimestamp: new Date().toISOString(),
      policyVersion: MOBILE_LEGAL_VERSION,
    });
    setConsent(next);
  };

  const handleToggleTelemetry = (val: boolean) => {
    const next = saveConsent({
      kvkkAccepted: true,
      explicitConsentPersonalization: consent?.explicitConsentPersonalization ?? false,
      explicitConsentTelemetry: val,
      consentTimestamp: new Date().toISOString(),
      policyVersion: MOBILE_LEGAL_VERSION,
    });
    setConsent(next);
  };

  const handleToggleHaptics = (val: boolean) => {
    setHapticsOn(val);
    setHapticsEnabled(val);
  };

  const handleWipeAllData = () => {
    Alert.alert(
      'Tüm Yerel Verileri Sil',
      'KVKK Madde 11/17 kapsamında yerel SQLite (griddash.db) içindeki tüm skorlar, macera ilerlemesi ve rıza kayıtları kalıcı olarak silinecek. Devam edilsin mi?',
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Kalıcı Olarak Sil',
          style: 'destructive',
          onPress: () => {
            wipeAllUserData();
            setConsent(null);
            setHighScore(0);
            setLeaderboardRows([]);
            setAdventureState({
              currentLevel: 1,
              bestLevelReached: 1,
              totalStars: 0,
              updatedAt: new Date().toISOString(),
            });
            setOnboardingPersonalization(false);
            setOnboardingTelemetry(false);
            setSettingsOpen(false);
            startNewGame('classic', 1);
            setShowOnboarding(true);
          },
        },
      ]
    );
  };

  // Compute drag preview overlay cells & potential line clears
  const draggedPiece = dragState
    ? tray.find((p) => p.uid === dragState.pieceUid && !p.used)
    : undefined;

  const previewCells = useMemo(() => {
    if (
      !dragState ||
      !draggedPiece ||
      dragState.hoverRow === null ||
      dragState.hoverCol === null
    ) {
      return new Set<string>();
    }
    return getPreviewCoordinates(
      draggedPiece.shape.matrix,
      dragState.hoverRow,
      dragState.hoverCol
    );
  }, [dragState, draggedPiece]);

  const potentialClears = useMemo(() => {
    if (
      !dragState ||
      !draggedPiece ||
      !dragState.canDrop ||
      dragState.hoverRow === null ||
      dragState.hoverCol === null
    ) {
      return { fullRows: [] as number[], fullCols: [] as number[] };
    }
    return findPotentialClears(
      grid,
      draggedPiece.shape.matrix,
      dragState.hoverRow,
      dragState.hoverCol
    );
  }, [dragState, draggedPiece, grid]);

  const occupancyPct = useMemo(() => calculateOccupancyPct(grid), [grid]);
  const nonPersonalizedAdsOnly = !(consent?.explicitConsentPersonalization ?? false);
  const monetizationStatus = useMemo(
    () => getMonetizationStatus(),
    [consent, settingsOpen]
  );

  if (!dbReady) {
    return (
      <SafeAreaProvider>
        <SafeAreaView style={styles.loadingRoot}>
          <StatusBar style="light" />
          <Text style={styles.loadingTitle}>GRID DASH</Text>
          <Text style={styles.loadingSub}>SQLite hazırlanıyor...</Text>
        </SafeAreaView>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        <StatusBar style="light" />

        {/* HEADER HUD */}
        <View style={styles.header}>
          <View>
            <Text style={styles.brandTitle}>GRID DASH</Text>
            <Text style={styles.brandSub}>
              {mode === 'classic'
                ? `Klasik • Doluluk %${occupancyPct}`
                : `${adventureMeta.title}`}
            </Text>
          </View>

          <View style={styles.modeSwitch}>
            <Pressable
              style={[styles.modePill, mode === 'classic' && styles.modePillActive]}
              onPress={() => startNewGame('classic')}
            >
              <Text style={[styles.modePillText, mode === 'classic' && styles.modePillTextActive]}>
                Klasik
              </Text>
            </Pressable>
            <Pressable
              style={[styles.modePill, mode === 'adventure' && styles.modePillActive]}
              onPress={() => startNewGame('adventure', adventureState.currentLevel)}
            >
              <Text style={[styles.modePillText, mode === 'adventure' && styles.modePillTextActive]}>
                Macera
              </Text>
            </Pressable>
          </View>

          <Pressable
            style={styles.settingsBtn}
            onPress={() => {
              setLeaderboardRows(getLeaderboard(10));
              setSettingsOpen(true);
            }}
            accessibilityLabel="Ayarlar ve Gizlilik"
          >
            <Text style={styles.settingsBtnText}>⚙️</Text>
          </Pressable>
        </View>

        {/* SCOREBOARD BAR */}
        <View style={styles.scoreRow}>
          <View style={styles.scoreCard}>
            <Text style={styles.scoreLabel}>SKOR</Text>
            <Text style={styles.scoreValue}>{score}</Text>
          </View>
          <View style={styles.scoreCard}>
            <Text style={styles.scoreLabel}>REKOR (SQLite)</Text>
            <Text style={[styles.scoreValue, { color: '#34d399' }]}>{highScore}</Text>
          </View>
          <View style={styles.scoreCard}>
            <Text style={styles.scoreLabel}>KOMBO / HAT</Text>
            <Text style={[styles.scoreValue, { color: '#38bdf8' }]}>
              {combo > 0 ? `${combo}x` : '-'} / {linesCleared}
            </Text>
          </View>
        </View>

        {/* ADVENTURE PROGRESS BAR */}
        {mode === 'adventure' && (
          <View style={styles.adventureBanner}>
            <Text style={styles.adventureText}>
              Hedef: {linesCleared}/{adventureMeta.targetLines} Hat • {score}/{adventureMeta.targetScore} Skor
            </Text>
          </View>
        )}

        {/* FLOATING TOAST */}
        {toastText && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.toastBanner,
              {
                opacity: toastAnim,
                transform: [
                  {
                    translateY: toastAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [8, 0],
                    }),
                  },
                ],
              },
            ]}
          >
            <Text style={styles.toastText}>{toastText}</Text>
          </Animated.View>
        )}

        {/* 8x8 GAME BOARD */}
        <View style={styles.boardSection}>
          <View
            ref={boardRef}
            onLayout={refreshBoardMetrics}
            style={[
              styles.boardFrame,
              { width: ACTUAL_BOARD_SIZE, height: ACTUAL_BOARD_SIZE, padding: BOARD_PADDING },
              bombMode && styles.boardBombArmed,
            ]}
          >
            {grid.map((rowArr, rIdx) => (
              <View key={rIdx} style={{ flexDirection: 'row', gap: CELL_GAP }}>
                {rowArr.map((cellColor, cIdx) => {
                  const key = `${rIdx}:${cIdx}`;
                  const isPreview = previewCells.has(key);
                  const willClear =
                    potentialClears.fullRows.includes(rIdx) ||
                    potentialClears.fullCols.includes(cIdx);

                  return (
                    <Pressable
                      key={cIdx}
                      onPress={() => handleBoardCellPress(rIdx, cIdx)}
                      style={[
                        styles.gridCell,
                        { width: CELL_SIZE, height: CELL_SIZE },
                        willClear && styles.gridCellWillClear,
                        isPreview &&
                          (dragState?.canDrop ? styles.gridCellPreviewValid : styles.gridCellPreviewInvalid),
                      ]}
                    >
                      {cellColor ? (
                        <JewelBlock
                          color={cellColor}
                          size={CELL_SIZE}
                          isClearingHighlight={willClear}
                        />
                      ) : isPreview && dragState?.canDrop && draggedPiece ? (
                        <View
                          style={{
                            width: CELL_SIZE - 4,
                            height: CELL_SIZE - 4,
                            borderRadius: 6,
                            backgroundColor: COLOR_PALETTE[draggedPiece.shape.color].glowHex,
                            borderWidth: 1,
                            borderColor: COLOR_PALETTE[draggedPiece.shape.color].lightHex,
                          }}
                        />
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </View>
        </View>

        {/* POWER-UPS BAR */}
        <View style={styles.powerUpBar}>
          <Pressable
            style={[styles.powerBtn, bombMode && styles.powerBtnArmed, powerUps.bomb === 0 && styles.powerBtnEmpty]}
            onPress={() => {
              if (powerUps.bomb === 0) {
                triggerToast('Bomba bitti — Ödüllü reklamla yenileyin');
                return;
              }
              setBombMode((b) => !b);
              setSelectedPieceUid(null);
              pulseVibrate(10);
            }}
          >
            <Text style={styles.powerEmoji}>💣</Text>
            <Text style={styles.powerLabel}>Bomba ({powerUps.bomb})</Text>
          </Pressable>

          <Pressable
            style={[styles.powerBtn, powerUps.rotate === 0 && styles.powerBtnEmpty]}
            onPress={handleUseRotate}
          >
            <Text style={styles.powerEmoji}>🔄</Text>
            <Text style={styles.powerLabel}>Döndür ({powerUps.rotate})</Text>
          </Pressable>

          <Pressable
            style={[styles.powerBtn, powerUps.refresh === 0 && styles.powerBtnEmpty]}
            onPress={handleUseRefresh}
          >
            <Text style={styles.powerEmoji}>♻️</Text>
            <Text style={styles.powerLabel}>Yenile ({powerUps.refresh})</Text>
          </Pressable>

          <Pressable style={styles.rewardPowerBtn} onPress={handleRewardedPowerUpRefill}>
            <Text style={styles.rewardPowerEmoji}>🎬</Text>
            <Text style={styles.rewardPowerLabel}>+1 Güç</Text>
          </Pressable>
        </View>

        {/* 3-PIECE TRAY (PHYSICALLY SEPARATED ABOVE BANNER AD) */}
        <View style={styles.trayContainer}>
          {tray.map((piece, idx) => {
            const isSelected = selectedPieceUid === piece.uid;
            const isDragging = dragState?.pieceUid === piece.uid;
            const maxDim = Math.max(piece.shape.matrix.length, piece.shape.matrix[0]?.length ?? 1);
            const trayCell = maxDim >= 5 ? 11 : maxDim === 4 ? 13 : maxDim === 3 ? 16 : 20;

            return (
              <View
                key={piece.uid}
                {...panResponders[idx].panHandlers}
                style={[
                  styles.traySlot,
                  isSelected && styles.traySlotSelected,
                  (piece.used || isDragging) && styles.traySlotMuted,
                ]}
              >
                {!piece.used && !isDragging ? (
                  <MiniShapePreview
                    matrix={piece.shape.matrix}
                    color={piece.shape.color}
                    cellSize={trayCell}
                  />
                ) : (
                  <Text style={styles.trayEmptyDot}>•</Text>
                )}
              </View>
            );
          })}
        </View>

        {/* FLOATING DRAG PIECE OVERLAY WITH UPWARD FINGER OFFSET */}
        {dragState && draggedPiece && (
          <View
            pointerEvents="none"
            style={[
              styles.floatingDrag,
              {
                left:
                  dragState.x -
                  ((draggedPiece.shape.matrix[0]?.length ?? 1) * CELL_PITCH) / 2,
                top:
                  dragState.y -
                  DRAG_FINGER_OFFSET_Y -
                  (draggedPiece.shape.matrix.length * CELL_PITCH) / 2,
              },
            ]}
          >
            <View style={{ gap: CELL_GAP }}>
              {draggedPiece.shape.matrix.map((rowArr, r) => (
                <View key={r} style={{ flexDirection: 'row', gap: CELL_GAP }}>
                  {rowArr.map((val, c) => (
                    <View key={c} style={{ width: CELL_SIZE, height: CELL_SIZE }}>
                      {val === 1 ? (
                        <JewelBlock color={draggedPiece.shape.color} size={CELL_SIZE} />
                      ) : null}
                    </View>
                  ))}
                </View>
              ))}
            </View>
          </View>
        )}

        {/* ADMOB BANNER (SEPARATED SAFELY BELOW TRAY) */}
        <View style={styles.adBannerSpacer}>
          <AdMobBannerSlot
            nonPersonalizedOnly={nonPersonalizedAdsOnly}
            consentReady={Boolean(consent?.kvkkAccepted)}
          />
        </View>

        {/* GAME OVER MODAL WITH 1x REWARDED REVIVE */}
        <Modal visible={gameOver} transparent animationType="fade">
          <View style={styles.modalBackdrop}>
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>Oyun Bitti!</Text>
              <Text style={styles.modalSub}>Kalan taşlar için tahtada uygun boşluk kalmadı.</Text>

              <View style={styles.summaryStats}>
                <View style={styles.summaryBox}>
                  <Text style={styles.summaryLabel}>Skor</Text>
                  <Text style={styles.summaryNum}>{score}</Text>
                </View>
                <View style={styles.summaryBox}>
                  <Text style={styles.summaryLabel}>Maks Kombo</Text>
                  <Text style={styles.summaryNum}>{maxCombo}x</Text>
                </View>
                <View style={styles.summaryBox}>
                  <Text style={styles.summaryLabel}>Hat</Text>
                  <Text style={styles.summaryNum}>{linesCleared}</Text>
                </View>
              </View>

              {!revivedThisRound && (
                <Pressable style={styles.reviveBtn} onPress={handleRewardedRevive}>
                  <Text style={styles.reviveBtnText}>🎬 Reklam İzle: 1x Devam Et</Text>
                  <Text style={styles.reviveBtnSub}>Merkez 4x4 alanı temizler & yeni taş verir</Text>
                </Pressable>
              )}

              <Pressable style={styles.primaryBtn} onPress={handlePlayAgainWithInterstitial}>
                <Text style={styles.primaryBtnText}>Tekrar Oyna</Text>
              </Pressable>
            </View>
          </View>
        </Modal>

        {/* ADVENTURE VICTORY MODAL */}
        <Modal visible={adventureWon} transparent animationType="fade">
          <View style={styles.modalBackdrop}>
            <View style={styles.modalCard}>
              <Text style={[styles.modalTitle, { color: '#34d399' }]}>Bölüm Tamamlandı!</Text>
              <Text style={styles.modalSub}>
                {adventureMeta.title} başarıyla geçildi. İlerleme SQLite üzerine kaydedildi.
              </Text>
              <Pressable
                style={styles.primaryBtn}
                onPress={() => startNewGame('adventure', adventureState.currentLevel)}
              >
                <Text style={styles.primaryBtnText}>
                  Bölüm {adventureState.currentLevel} ile Devam Et →
                </Text>
              </Pressable>
            </View>
          </View>
        </Modal>

        {/* FIRST-LAUNCH KVKK & AÇIK RIZA ONBOARDING GATE */}
        <Modal visible={showOnboarding} transparent animationType="slide">
          <View style={styles.modalBackdrop}>
            <View style={[styles.modalCard, { maxHeight: '88%' }]}>
              <ScrollView showsVerticalScrollIndicator={true}>
                <Text style={styles.modalTitle}>KVKK & Gizlilik Tercihleri</Text>
                <Text style={styles.modalSub}>
                  Grid Dash hiçbir kişisel kimlik verisi (PII) toplamaz. Skorlar cihazınızdaki çevrimdışı SQLite (griddash.db) veritabanında saklanır.
                </Text>

                <View style={styles.consentBox}>
                  <Text style={styles.consentRequiredBadge}>ZORUNLU BİLGİLENDİRME</Text>
                  <Text style={styles.consentHeading}>{ACIK_RIZA_OPTIONS[0].titleTr}</Text>
                  <Text style={styles.consentDesc}>{ACIK_RIZA_OPTIONS[0].descriptionTr}</Text>
                </View>

                <View style={styles.consentRow}>
                  <View style={{ flex: 1, paddingRight: 10 }}>
                    <Text style={styles.consentHeading}>{ACIK_RIZA_OPTIONS[1].titleTr}</Text>
                    <Text style={styles.consentDesc}>{ACIK_RIZA_OPTIONS[1].descriptionTr}</Text>
                  </View>
                  <Switch
                    value={onboardingPersonalization}
                    onValueChange={setOnboardingPersonalization}
                    trackColor={{ false: '#334155', true: '#10b981' }}
                    thumbColor="#f8fafc"
                  />
                </View>

                <View style={styles.consentRow}>
                  <View style={{ flex: 1, paddingRight: 10 }}>
                    <Text style={styles.consentHeading}>{ACIK_RIZA_OPTIONS[2].titleTr}</Text>
                    <Text style={styles.consentDesc}>{ACIK_RIZA_OPTIONS[2].descriptionTr}</Text>
                  </View>
                  <Switch
                    value={onboardingTelemetry}
                    onValueChange={setOnboardingTelemetry}
                    trackColor={{ false: '#334155', true: '#06b6d4' }}
                    thumbColor="#f8fafc"
                  />
                </View>

                <Pressable
                  style={styles.linkToggleBtn}
                  onPress={() => setOnboardingNoticeExpanded((v) => !v)}
                >
                  <Text style={styles.linkToggleText}>
                    {onboardingNoticeExpanded
                      ? '▲ KVKK Aydınlatma Metnini Gizle'
                      : '▼ KVKK Aydınlatma Metni & Gizlilik Politikasını Oku'}
                  </Text>
                </Pressable>

                {onboardingNoticeExpanded && (
                  <View style={styles.legalScrollInner}>
                    {KVKK_AYDINLATMA_TR.sections.map((sec, idx) => (
                      <View key={idx} style={{ marginBottom: 10 }}>
                        <Text style={styles.legalSectionHead}>{sec.heading}</Text>
                        <Text style={styles.legalSectionBody}>{sec.body}</Text>
                      </View>
                    ))}
                  </View>
                )}

                <Pressable style={styles.primaryBtn} onPress={handleConfirmOnboardingConsent}>
                  <Text style={styles.primaryBtnText}>Onayla ve Oyuna Başla</Text>
                </Pressable>
              </ScrollView>
            </View>
          </View>
        </Modal>

        {/* SETTINGS, LEADERBOARD & KVKK MODAL */}
        <Modal visible={settingsOpen} transparent animationType="slide">
          <View style={styles.modalBackdrop}>
            <View style={[styles.modalCard, { maxHeight: '88%', width: '94%' }]}>
              <View style={styles.modalHeaderRow}>
                <Text style={styles.modalTitle}>Ayarlar & Uyumluluk</Text>
                <Pressable onPress={() => setSettingsOpen(false)} style={styles.closeBtn}>
                  <Text style={styles.closeBtnText}>✕</Text>
                </Pressable>
              </View>

              <View style={styles.tabRow}>
                {(['general', 'leaderboard', 'kvkk', 'privacy'] as const).map((tab) => (
                  <Pressable
                    key={tab}
                    onPress={() => setSettingsTab(tab)}
                    style={[styles.tabPill, settingsTab === tab && styles.tabPillActive]}
                  >
                    <Text style={[styles.tabPillText, settingsTab === tab && styles.tabPillTextActive]}>
                      {tab === 'general'
                        ? 'Tercihler'
                        : tab === 'leaderboard'
                        ? 'Skorlar'
                        : tab === 'kvkk'
                        ? 'KVKK'
                        : 'Gizlilik'}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <ScrollView style={{ marginTop: 10 }} showsVerticalScrollIndicator={true}>
                {settingsTab === 'general' && (
                  <View style={{ gap: 12 }}>
                    <View style={styles.consentRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.consentHeading}>Dokunsal Titreşim (VIBRATE)</Text>
                        <Text style={styles.consentDesc}>Blok yerleştirme ve hat temizleme titreşimi</Text>
                      </View>
                      <Switch
                        value={hapticsOn}
                        onValueChange={handleToggleHaptics}
                        trackColor={{ false: '#334155', true: '#10b981' }}
                        thumbColor="#f8fafc"
                      />
                    </View>

                    <View style={styles.consentRow}>
                      <View style={{ flex: 1, paddingRight: 8 }}>
                        <Text style={styles.consentHeading}>Kişiselleştirilmiş AdMob Reklamları</Text>
                        <Text style={styles.consentDesc}>
                          Kapalıysa requestNonPersonalizedAdsOnly=true aktif olur.
                        </Text>
                      </View>
                      <Switch
                        value={Boolean(consent?.explicitConsentPersonalization)}
                        onValueChange={handleTogglePersonalization}
                        trackColor={{ false: '#334155', true: '#10b981' }}
                        thumbColor="#f8fafc"
                      />
                    </View>

                    <View style={styles.consentRow}>
                      <View style={{ flex: 1, paddingRight: 8 }}>
                        <Text style={styles.consentHeading}>Yerel Performans Telemetrisi</Text>
                        <Text style={styles.consentDesc}>Yalnızca cihaz içinde tutulur.</Text>
                      </View>
                      <Switch
                        value={Boolean(consent?.explicitConsentTelemetry)}
                        onValueChange={handleToggleTelemetry}
                        trackColor={{ false: '#334155', true: '#06b6d4' }}
                        thumbColor="#f8fafc"
                      />
                    </View>

                    <View style={styles.infoPanel}>
                      <Text style={styles.infoPanelTitle}>Gelir & SDK Durumu</Text>
                      <Text style={styles.infoPanelLine}>
                        • Model: Google AdMob (Abonelikler: {SUBSCRIPTIONS_ENABLED ? 'Açık' : 'Kapalı'})
                      </Text>
                      <Text style={styles.infoPanelLine}>
                        • SDK Modu: {monetizationStatus.nativeSdkLoaded ? 'Native AdMob SDK' : 'Expo Go Test Önizleme'}
                      </Text>
                      <Text style={styles.infoPanelLine}>
                        • NPA Durumu: {monetizationStatus.requestNonPersonalizedAdsOnly ? 'Kişiselleştirilmemiş (NPA)' : 'Kişiselleştirilmiş'}
                      </Text>
                    </View>

                    <Pressable style={styles.dangerBtn} onPress={handleWipeAllData}>
                      <Text style={styles.dangerBtnText}>🗑 Tüm Yerel Verileri Sil (KVKK Madde 11/17)</Text>
                    </Pressable>
                  </View>
                )}

                {settingsTab === 'leaderboard' && (
                  <View style={{ gap: 8 }}>
                    {leaderboardRows.length === 0 ? (
                      <Text style={styles.modalSub}>Henüz SQLite üzerinde kaydedilmiş oyun skoru yok.</Text>
                    ) : (
                      leaderboardRows.map((row, idx) => (
                        <View key={row.id} style={styles.lbRow}>
                          <Text style={styles.lbRank}>#{idx + 1}</Text>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.lbScore}>
                              {row.score} puan ({row.mode === 'adventure' ? `Macera Sv.${row.level_reached}` : 'Klasik'})
                            </Text>
                            <Text style={styles.lbMeta}>
                              Maks Kombo: {row.max_combo}x • Hat: {row.lines_cleared}
                            </Text>
                          </View>
                        </View>
                      ))
                    )}
                  </View>
                )}

                {settingsTab === 'kvkk' && (
                  <View style={{ gap: 10 }}>
                    <Text style={styles.legalTitle}>{KVKK_AYDINLATMA_TR.title}</Text>
                    {KVKK_AYDINLATMA_TR.sections.map((s, i) => (
                      <View key={`tr-${i}`}>
                        <Text style={styles.legalSectionHead}>{s.heading}</Text>
                        <Text style={styles.legalSectionBody}>{s.body}</Text>
                      </View>
                    ))}
                    <Text style={[styles.legalTitle, { marginTop: 10 }]}>{KVKK_AYDINLATMA_EN.title}</Text>
                    {KVKK_AYDINLATMA_EN.sections.map((s, i) => (
                      <View key={`en-${i}`}>
                        <Text style={styles.legalSectionHead}>{s.heading}</Text>
                        <Text style={styles.legalSectionBody}>{s.body}</Text>
                      </View>
                    ))}
                  </View>
                )}

                {settingsTab === 'privacy' && (
                  <View style={{ gap: 10 }}>
                    <Text style={styles.legalTitle}>Gizlilik Politikası (TR)</Text>
                    {GIZLILIK_POLITIKASI_BILINGUAL.tr.map((s, i) => (
                      <View key={`ptr-${i}`}>
                        <Text style={styles.legalSectionHead}>{s.heading}</Text>
                        <Text style={styles.legalSectionBody}>{s.body}</Text>
                      </View>
                    ))}
                    <Text style={[styles.legalTitle, { marginTop: 10 }]}>Privacy Policy (EN)</Text>
                    {GIZLILIK_POLITIKASI_BILINGUAL.en.map((s, i) => (
                      <View key={`pen-${i}`}>
                        <Text style={styles.legalSectionHead}>{s.heading}</Text>
                        <Text style={styles.legalSectionBody}>{s.body}</Text>
                      </View>
                    ))}
                  </View>
                )}
              </ScrollView>
            </View>
          </View>
        </Modal>

        {/* IN-APP ADMOB TEST AD FALLBACK MODAL (EXPO GO) */}
        <Modal visible={Boolean(fallbackAdReq)} transparent animationType="fade">
          <View style={styles.modalBackdrop}>
            <View style={styles.modalCard}>
              <Text style={styles.consentRequiredBadge}>GOOGLE ADMOB TEST MODU (EXPO GO)</Text>
              <Text style={styles.modalTitle}>
                {fallbackAdReq?.kind === 'rewarded'
                  ? fallbackAdReq.purpose === 'revive'
                    ? 'Ödüllü Reklam: 1x Devam Et'
                    : 'Ödüllü Reklam: +1 Güç Paketi'
                  : 'Tur Arası Geçiş Reklamı'}
              </Text>
              <Text style={styles.modalSub}>
                Ad Unit: {fallbackAdReq?.unitId}{'\n'}
                Mod: {fallbackAdReq?.nonPersonalizedOnly ? 'Kişiselleştirilmemiş (NPA)' : 'Kişiselleştirilmiş'}
              </Text>

              {fallbackAdReq?.kind === 'rewarded' ? (
                <View style={{ gap: 10, width: '100%' }}>
                  <Pressable
                    disabled={fallbackCountdown > 0}
                    style={[
                      styles.primaryBtn,
                      fallbackCountdown > 0 && { opacity: 0.45 },
                    ]}
                    onPress={() => {
                      const req = fallbackAdReq;
                      setFallbackAdReq(null);
                      req?.resolve({ shown: true, rewarded: true, mode: 'expo-go-fallback' });
                    }}
                  >
                    <Text style={styles.primaryBtnText}>
                      {fallbackCountdown > 0
                        ? `Ödül için bekleyin (${fallbackCountdown}s)...`
                        : 'Ödülü Al ve Devam Et'}
                    </Text>
                  </Pressable>
                  <Pressable
                    style={styles.secondaryBtn}
                    onPress={() => {
                      const req = fallbackAdReq;
                      setFallbackAdReq(null);
                      req?.resolve({ shown: true, rewarded: false, mode: 'expo-go-fallback' });
                    }}
                  >
                    <Text style={styles.secondaryBtnText}>Kapat (Ödül Verilmez)</Text>
                  </Pressable>
                </View>
              ) : (
                <Pressable
                  disabled={fallbackCountdown > 0}
                  style={[styles.primaryBtn, fallbackCountdown > 0 && { opacity: 0.5 }]}
                  onPress={() => {
                    const req = fallbackAdReq;
                    setFallbackAdReq(null);
                    req?.resolve({ shown: true, rewarded: false, mode: 'expo-go-fallback' });
                  }}
                >
                  <Text style={styles.primaryBtnText}>
                    {fallbackCountdown > 0 ? `Kapat (${fallbackCountdown}s)` : 'Reklamı Kapat'}
                  </Text>
                </Pressable>
              )}
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#090d16',
    paddingHorizontal: 12,
    justifyContent: 'space-between',
  },
  loadingRoot: {
    flex: 1,
    backgroundColor: '#090d16',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingTitle: {
    color: '#f8fafc',
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: 2,
  },
  loadingSub: {
    color: '#94a3b8',
    fontSize: 13,
    marginTop: 6,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 4,
    paddingBottom: 4,
  },
  brandTitle: {
    color: '#f8fafc',
    fontSize: 20,
    fontWeight: '900',
    letterSpacing: 1,
  },
  brandSub: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: '600',
  },
  modeSwitch: {
    flexDirection: 'row',
    backgroundColor: '#111827',
    borderRadius: 10,
    padding: 3,
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  modePill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  modePillActive: {
    backgroundColor: '#10b981',
  },
  modePillText: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: '700',
  },
  modePillTextActive: {
    color: '#06281e',
  },
  settingsBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#111827',
    borderWidth: 1,
    borderColor: '#1e293b',
    alignItems: 'center',
    justifyContent: 'center',
  },
  settingsBtnText: {
    fontSize: 18,
  },
  scoreRow: {
    flexDirection: 'row',
    gap: 8,
  },
  scoreCard: {
    flex: 1,
    backgroundColor: '#111827',
    borderRadius: 12,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: '#1e293b',
    alignItems: 'center',
  },
  scoreLabel: {
    color: '#64748b',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  scoreValue: {
    color: '#f8fafc',
    fontSize: 17,
    fontWeight: '800',
    marginTop: 1,
  },
  adventureBanner: {
    backgroundColor: 'rgba(139, 92, 246, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(139, 92, 246, 0.4)',
    borderRadius: 8,
    paddingVertical: 4,
    paddingHorizontal: 10,
    alignItems: 'center',
  },
  adventureText: {
    color: '#ddd6fe',
    fontSize: 11,
    fontWeight: '700',
  },
  toastBanner: {
    position: 'absolute',
    top: 108,
    alignSelf: 'center',
    zIndex: 40,
    backgroundColor: 'rgba(16, 185, 129, 0.95)',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
    elevation: 6,
  },
  toastText: {
    color: '#042f2e',
    fontSize: 12,
    fontWeight: '900',
  },
  boardSection: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 4,
  },
  boardFrame: {
    backgroundColor: '#0f172a',
    borderRadius: 16,
    borderWidth: 2,
    borderColor: '#1e293b',
    gap: CELL_GAP,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 8,
  },
  boardBombArmed: {
    borderColor: '#f43f5e',
    backgroundColor: '#1b1020',
  },
  gridCell: {
    backgroundColor: '#162033',
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridCellWillClear: {
    backgroundColor: 'rgba(250, 204, 21, 0.22)',
  },
  gridCellPreviewValid: {
    backgroundColor: 'rgba(16, 185, 129, 0.18)',
  },
  gridCellPreviewInvalid: {
    backgroundColor: 'rgba(244, 63, 94, 0.28)',
    borderWidth: 1,
    borderColor: '#f43f5e',
  },
  jewelOuter: {
    borderRadius: 6,
    padding: 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  jewelFace: {
    width: '100%',
    height: '100%',
    borderRadius: 4,
    overflow: 'hidden',
    padding: 2,
  },
  jewelHighlight: {
    width: '65%',
    height: '22%',
    borderRadius: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.36)',
  },
  powerUpBar: {
    flexDirection: 'row',
    gap: 6,
  },
  powerBtn: {
    flex: 1,
    backgroundColor: '#111827',
    borderWidth: 1,
    borderColor: '#1e293b',
    borderRadius: 10,
    paddingVertical: 6,
    alignItems: 'center',
  },
  powerBtnArmed: {
    borderColor: '#f43f5e',
    backgroundColor: 'rgba(244, 63, 94, 0.18)',
  },
  powerBtnEmpty: {
    opacity: 0.45,
  },
  powerEmoji: {
    fontSize: 14,
  },
  powerLabel: {
    color: '#cbd5e1',
    fontSize: 10,
    fontWeight: '700',
    marginTop: 1,
  },
  rewardPowerBtn: {
    flex: 0.9,
    backgroundColor: 'rgba(245, 158, 11, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.45)',
    borderRadius: 10,
    paddingVertical: 6,
    alignItems: 'center',
  },
  rewardPowerEmoji: {
    fontSize: 14,
  },
  rewardPowerLabel: {
    color: '#fcd34d',
    fontSize: 10,
    fontWeight: '800',
    marginTop: 1,
  },
  trayContainer: {
    flexDirection: 'row',
    gap: 8,
    height: 92,
    marginTop: 4,
    marginBottom: 8,
  },
  traySlot: {
    flex: 1,
    backgroundColor: '#111827',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#1e293b',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 6,
  },
  traySlotSelected: {
    borderColor: '#38bdf8',
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
  },
  traySlotMuted: {
    opacity: 0.35,
  },
  trayEmptyDot: {
    color: '#334155',
    fontSize: 18,
  },
  floatingDrag: {
    position: 'absolute',
    zIndex: 99,
    opacity: 0.92,
  },
  adBannerSpacer: {
    marginTop: 4,
    marginHorizontal: -12,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.84)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  modalCard: {
    width: '92%',
    backgroundColor: '#0f172a',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#334155',
    padding: 18,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#1e293b',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: {
    color: '#e2e8f0',
    fontSize: 15,
    fontWeight: '700',
  },
  modalTitle: {
    color: '#f8fafc',
    fontSize: 20,
    fontWeight: '800',
  },
  modalSub: {
    color: '#94a3b8',
    fontSize: 13,
    lineHeight: 19,
    marginTop: 6,
    marginBottom: 14,
  },
  summaryStats: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  summaryBox: {
    flex: 1,
    backgroundColor: '#1e293b',
    borderRadius: 12,
    padding: 10,
    alignItems: 'center',
  },
  summaryLabel: {
    color: '#94a3b8',
    fontSize: 10,
    fontWeight: '700',
  },
  summaryNum: {
    color: '#f8fafc',
    fontSize: 18,
    fontWeight: '800',
    marginTop: 2,
  },
  reviveBtn: {
    backgroundColor: 'rgba(245, 158, 11, 0.2)',
    borderWidth: 1,
    borderColor: '#f59e0b',
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 14,
    alignItems: 'center',
    marginBottom: 10,
  },
  reviveBtnText: {
    color: '#fde68a',
    fontSize: 14,
    fontWeight: '800',
  },
  reviveBtnSub: {
    color: '#fcd34d',
    fontSize: 11,
    marginTop: 2,
  },
  primaryBtn: {
    backgroundColor: '#10b981',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
    marginTop: 4,
  },
  primaryBtnText: {
    color: '#042f2e',
    fontSize: 14,
    fontWeight: '800',
  },
  secondaryBtn: {
    backgroundColor: '#1e293b',
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  secondaryBtnText: {
    color: '#cbd5e1',
    fontSize: 13,
    fontWeight: '700',
  },
  consentBox: {
    backgroundColor: '#111827',
    borderWidth: 1,
    borderColor: '#1e293b',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
  },
  consentRequiredBadge: {
    color: '#34d399',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
    marginBottom: 4,
  },
  consentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#111827',
    borderWidth: 1,
    borderColor: '#1e293b',
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
  },
  consentHeading: {
    color: '#f1f5f9',
    fontSize: 13,
    fontWeight: '700',
  },
  consentDesc: {
    color: '#94a3b8',
    fontSize: 11,
    lineHeight: 16,
    marginTop: 2,
  },
  linkToggleBtn: {
    paddingVertical: 8,
    alignItems: 'center',
  },
  linkToggleText: {
    color: '#38bdf8',
    fontSize: 12,
    fontWeight: '700',
  },
  legalScrollInner: {
    backgroundColor: '#0b1120',
    borderRadius: 10,
    padding: 10,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  legalTitle: {
    color: '#f8fafc',
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 4,
  },
  legalSectionHead: {
    color: '#38bdf8',
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 2,
  },
  legalSectionBody: {
    color: '#cbd5e1',
    fontSize: 11,
    lineHeight: 17,
  },
  tabRow: {
    flexDirection: 'row',
    gap: 6,
  },
  tabPill: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: '#1e293b',
    alignItems: 'center',
  },
  tabPillActive: {
    backgroundColor: '#06b6d4',
  },
  tabPillText: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: '700',
  },
  tabPillTextActive: {
    color: '#082f49',
  },
  infoPanel: {
    backgroundColor: '#111827',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#1e293b',
    gap: 4,
  },
  infoPanelTitle: {
    color: '#f8fafc',
    fontSize: 12,
    fontWeight: '800',
    marginBottom: 2,
  },
  infoPanelLine: {
    color: '#94a3b8',
    fontSize: 11,
  },
  dangerBtn: {
    backgroundColor: 'rgba(244, 63, 94, 0.16)',
    borderWidth: 1,
    borderColor: '#f43f5e',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  dangerBtnText: {
    color: '#fda4af',
    fontSize: 13,
    fontWeight: '800',
  },
  lbRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#111827',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#1e293b',
    gap: 10,
  },
  lbRank: {
    color: '#34d399',
    fontSize: 14,
    fontWeight: '800',
    width: 28,
  },
  lbScore: {
    color: '#f8fafc',
    fontSize: 13,
    fontWeight: '700',
  },
  lbMeta: {
    color: '#94a3b8',
    fontSize: 11,
  },
});
