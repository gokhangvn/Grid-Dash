import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bomb, RotateCw, X } from 'lucide-react';
import type { BlockColor, GridMatrix, TrayPiece } from '../types/game';
import {
  GRID_SIZE,
  COLOR_PALETTE,
  canPlaceAnywhere,
  canPlaceShape,
  findPotentialClears,
} from '../engine/shapes';
import { playPickupSound } from '../engine/audioAndParticles.js';
import { getUiTranslations, type AppLanguage } from '../i18n/translations';

export interface BoardBurstParticle {
  id: string;
  row: number;
  col: number;
  colorHex: string;
  dx: number;
  dy: number;
  size: number;
  angle: number;
  durationMs: number;
  delayMs: number;
}

export interface ClearingCellOverlay {
  id: string;
  row: number;
  col: number;
  color: BlockColor;
}

export interface FloatingComboPopup {
  id: string;
  text: string;
  subtext?: string;
  row: number;
  col: number;
  tone: 'combo' | 'allclear' | 'bomb';
}

interface GameBoardProps {
  grid: GridMatrix;
  tray: TrayPiece[];
  combo?: number;
  bombModeActive: boolean;
  rotateModeActive: boolean;
  gameOver: boolean;
  muted: boolean;
  boardShakeKey: number;
  lastPlacedKeys: Set<string>;
  clearingOverlays: ClearingCellOverlay[];
  burstParticles: BoardBurstParticle[];
  floatingPopups: FloatingComboPopup[];
  onPlacePiece: (pieceUid: string, row: number, col: number) => void;
  onApplyBomb: (row: number, col: number) => void;
  onCancelBomb: () => void;
  onRotatePiece: (pieceUid: string) => void;
  onCancelRotate: () => void;
  selectedPieceUid: string | null;
  onSelectPiece: (pieceUid: string | null) => void;
  lang?: AppLanguage;
}

interface DragState {
  piece: TrayPiece;
  startX: number;
  startY: number;
  clientX: number;
  clientY: number;
  pointerType: string;
  isDragging: boolean;
}

interface AnchorCoord {
  row: number;
  col: number;
}

export const GameBoard: React.FC<GameBoardProps> = ({
  grid,
  tray,
  combo = 0,
  bombModeActive,
  rotateModeActive,
  gameOver,
  muted,
  boardShakeKey,
  lastPlacedKeys,
  clearingOverlays,
  burstParticles,
  floatingPopups,
  onPlacePiece,
  onApplyBomb,
  onCancelBomb,
  onRotatePiece,
  onCancelRotate,
  selectedPieceUid,
  onSelectPiece,
  lang = 'tr',
}) => {
  const t = useMemo(() => getUiTranslations(lang), [lang]);
  const gridContainerRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<DragState | null>(null);
  const [boardCellSize, setBoardCellSize] = useState<number>(52);
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [hoverAnchor, setHoverAnchor] = useState<AnchorCoord | null>(null);
  const [bombHoverCell, setBombHoverCell] = useState<AnchorCoord | null>(null);

  // Measure actual cell width dynamically for crisp 1:1 floating piece & touch offset
  useEffect(() => {
    const el = gridContainerRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0) {
        setBoardCellSize(rect.width / GRID_SIZE);
      }
    };

    updateSize();
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(updateSize);
      observer.observe(el);
      return () => observer.disconnect();
    }
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  const selectedPiece = useMemo(
    () => tray.find((p) => p.uid === selectedPieceUid && !p.used) ?? null,
    [tray, selectedPieceUid]
  );

  const activePreviewPiece = dragState?.isDragging ? dragState.piece : selectedPiece;

  const getTouchOffsetY = useCallback(
    (pointerType: string) =>
      pointerType === 'touch' ? -Math.max(74, Math.round(boardCellSize * 1.45)) : 0,
    [boardCellSize]
  );

  const computeDragAnchor = useCallback(
    (piece: TrayPiece, clientX: number, clientY: number, pointerType: string): AnchorCoord | null => {
      const gridEl = gridContainerRef.current;
      if (!gridEl) return null;

      const rect = gridEl.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;

      const offsetY = getTouchOffsetY(pointerType);
      const visualX = clientX;
      const visualY = clientY + offsetY;
      const tolerance = Math.max(18, boardCellSize * 0.45);

      if (
        visualX < rect.left - tolerance ||
        visualX > rect.right + tolerance ||
        visualY < rect.top - tolerance ||
        visualY > rect.bottom + tolerance
      ) {
        return null;
      }

      const cellW = rect.width / GRID_SIZE;
      const cellH = rect.height / GRID_SIZE;
      const shapeRows = piece.shape.matrix.length;
      const shapeCols = piece.shape.matrix[0]?.length ?? 1;

      const topLeftX = visualX - (shapeCols * cellW) / 2;
      const topLeftY = visualY - (shapeRows * cellH) / 2;

      const rawCol = Math.round((topLeftX - rect.left) / cellW);
      const rawRow = Math.round((topLeftY - rect.top) / cellH);

      return {
        row: Math.max(0, Math.min(GRID_SIZE - shapeRows, rawRow)),
        col: Math.max(0, Math.min(GRID_SIZE - shapeCols, rawCol)),
      };
    },
    [boardCellSize, getTouchOffsetY]
  );

  // Global window pointer listeners during active pointer interaction on a tray piece
  useEffect(() => {
    if (!dragState) return;

    const handlePointerMove = (e: PointerEvent) => {
      const prev = dragStateRef.current;
      if (!prev) return;

      const dist = Math.hypot(e.clientX - prev.startX, e.clientY - prev.startY);
      const nowDragging = prev.isDragging || dist > 6;

      if (nowDragging && !prev.isDragging) {
        playPickupSound(muted);
        onSelectPiece(null);
      }
      if (nowDragging) {
        const anchor = computeDragAnchor(prev.piece, e.clientX, e.clientY, prev.pointerType);
        setHoverAnchor(anchor);
      }

      const nextDrag: DragState = {
        ...prev,
        clientX: e.clientX,
        clientY: e.clientY,
        isDragging: nowDragging,
      };
      dragStateRef.current = nextDrag;
      setDragState(nextDrag);
    };

    const handlePointerUp = (e: PointerEvent) => {
      const prev = dragStateRef.current;
      if (!prev) return;

      dragStateRef.current = null;
      setDragState(null);

      if (prev.isDragging) {
        const finalAnchor = computeDragAnchor(
          prev.piece,
          e.clientX,
          e.clientY,
          prev.pointerType
        );
        if (
          finalAnchor &&
          canPlaceShape(grid, prev.piece.shape.matrix, finalAnchor.row, finalAnchor.col)
        ) {
          onPlacePiece(prev.piece.uid, finalAnchor.row, finalAnchor.col);
        }
        setHoverAnchor(null);
      } else {
        // Quick tap / click on tray piece
        if (rotateModeActive) {
          onRotatePiece(prev.piece.uid);
        } else {
          const nextUid = selectedPieceUid === prev.piece.uid ? null : prev.piece.uid;
          if (nextUid) {
            playPickupSound(muted);
          }
          onSelectPiece(nextUid);
          setHoverAnchor(null);
        }
      }
    };

    const handlePointerCancel = () => {
      dragStateRef.current = null;
      setDragState(null);
      setHoverAnchor(null);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerCancel);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerCancel);
    };
  }, [
    dragState !== null,
    computeDragAnchor,
    grid,
    muted,
    onPlacePiece,
    onRotatePiece,
    onSelectPiece,
    rotateModeActive,
    selectedPieceUid,
  ]);

  // Compute ghost cells and potential full-line clear highlights
  const previewEval = useMemo(() => {
    if (!activePreviewPiece || !hoverAnchor || bombModeActive) {
      return {
        valid: false,
        ghostCells: new Set<string>(),
        clearRows: new Set<number>(),
        clearCols: new Set<number>(),
      };
    }

    const { matrix } = activePreviewPiece.shape;
    const valid = canPlaceShape(grid, matrix, hoverAnchor.row, hoverAnchor.col);
    const ghostCells = new Set<string>();

    for (let r = 0; r < matrix.length; r += 1) {
      for (let c = 0; c < matrix[r].length; c += 1) {
        if (matrix[r][c] === 1) {
          const targetR = hoverAnchor.row + r;
          const targetC = hoverAnchor.col + c;
          if (targetR >= 0 && targetR < GRID_SIZE && targetC >= 0 && targetC < GRID_SIZE) {
            ghostCells.add(`${targetR}-${targetC}`);
          }
        }
      }
    }

    if (!valid) {
      return {
        valid: false,
        ghostCells,
        clearRows: new Set<number>(),
        clearCols: new Set<number>(),
      };
    }

    const potential = findPotentialClears(grid, matrix, hoverAnchor.row, hoverAnchor.col);
    return {
      valid: true,
      ghostCells,
      clearRows: new Set(potential.rows),
      clearCols: new Set(potential.cols),
    };
  }, [activePreviewPiece, hoverAnchor, bombModeActive, grid]);

  const resolveClickAnchor = useCallback(
    (piece: TrayPiece, cellRow: number, cellCol: number): AnchorCoord => {
      const matrix = piece.shape.matrix;
      const shapeRows = matrix.length;
      const shapeCols = matrix[0]?.length ?? 1;
      const centeredRow = Math.max(
        0,
        Math.min(GRID_SIZE - shapeRows, cellRow - Math.floor(shapeRows / 2))
      );
      const centeredCol = Math.max(
        0,
        Math.min(GRID_SIZE - shapeCols, cellCol - Math.floor(shapeCols / 2))
      );

      if (canPlaceShape(grid, matrix, centeredRow, centeredCol)) {
        return { row: centeredRow, col: centeredCol };
      }
      if (canPlaceShape(grid, matrix, cellRow, cellCol)) {
        return { row: cellRow, col: cellCol };
      }
      return { row: centeredRow, col: centeredCol };
    },
    [grid]
  );

  const handleCellPointerEnter = (r: number, c: number) => {
    if (bombModeActive) {
      setBombHoverCell({ row: r, col: c });
      return;
    }
    if (selectedPiece && !dragState?.isDragging) {
      setHoverAnchor(resolveClickAnchor(selectedPiece, r, c));
    }
  };

  const handleCellClick = (r: number, c: number) => {
    if (gameOver) return;
    if (bombModeActive) {
      onApplyBomb(r, c);
      setBombHoverCell(null);
      return;
    }
    if (selectedPiece) {
      const anchor = resolveClickAnchor(selectedPiece, r, c);
      if (canPlaceShape(grid, selectedPiece.shape.matrix, anchor.row, anchor.col)) {
        onPlacePiece(selectedPiece.uid, anchor.row, anchor.col);
        setHoverAnchor(null);
      }
    }
  };

  const handleTrayPointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    piece: TrayPiece
  ) => {
    if (gameOver || piece.used || bombModeActive) return;
    e.preventDefault();
    const initialDrag: DragState = {
      piece,
      startX: e.clientX,
      startY: e.clientY,
      clientX: e.clientX,
      clientY: e.clientY,
      pointerType: e.pointerType || 'mouse',
      isDragging: false,
    };
    dragStateRef.current = initialDrag;
    setDragState(initialDrag);
  };

  const isCellInBombRadius = (r: number, c: number): boolean => {
    if (!bombModeActive || !bombHoverCell) return false;
    return Math.abs(r - bombHoverCell.row) <= 1 && Math.abs(c - bombHoverCell.col) <= 1;
  };

  const auraClass =
    combo >= 4 ? 'board-aura-fire' : combo >= 2 ? 'board-aura-hot' : 'board-aura-calm';

  return (
    <div className="contents">
      {/* Sculpted Cosmic-Indigo 8x8 Board Centerpiece */}
      <div
        key={boardShakeKey}
        className={`board-bezel ${auraClass} relative w-full rounded-2xl p-2 ${
          boardShakeKey > 0 ? 'animate-board-shake' : ''
        }`}
      >
        {/* Contextual mode hint pills (Bomb or Rotate Overlay) */}
        {bombModeActive && (
          <div className="glass-pill absolute inset-x-3 top-2.5 z-20 flex items-center justify-between gap-2 rounded-xl border-orange-400/50 bg-slate-950/90 px-3 py-1 text-[11px] text-orange-100 shadow-lg">
            <div className="flex items-center gap-1.5">
              <Bomb className="h-3.5 w-3.5 shrink-0 text-orange-400" />
              <span>
                <strong className="font-semibold text-white">{t.bombReadyTitle}</strong> {t.bombReadyDesc}
              </span>
            </div>
            <button
              type="button"
              onClick={onCancelBomb}
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-white transition hover:bg-white/20"
            >
              <X className="h-3 w-3" />
              {t.cancelBtn}
            </button>
          </div>
        )}

        {rotateModeActive && !bombModeActive && (
          <div className="glass-pill absolute inset-x-3 top-2.5 z-20 flex items-center justify-between gap-2 rounded-xl border-violet-400/50 bg-slate-950/90 px-3 py-1 text-[11px] text-violet-100 shadow-lg">
            <div className="flex items-center gap-1.5">
              <RotateCw className="h-3.5 w-3.5 shrink-0 text-violet-300" />
              <span>
                <strong className="font-semibold text-white">{t.rotateReadyTitle}</strong> {t.rotateReadyDesc}
              </span>
            </div>
            <button
              type="button"
              onClick={onCancelRotate}
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-white transition hover:bg-white/20"
            >
              <X className="h-3 w-3" />
              {t.cancelBtn}
            </button>
          </div>
        )}
        <div
          ref={gridContainerRef}
          dir="ltr"
          onMouseLeave={() => {
            if (!dragState?.isDragging) {
              setHoverAnchor(null);
              setBombHoverCell(null);
            }
          }}
          className="game-board-surface relative grid aspect-square w-full grid-cols-8 grid-rows-8 gap-1 rounded-xl bg-[#0d142c]/95 p-1.5 ring-1 ring-indigo-300/15"
        >
          {grid.map((rowArr, r) =>
            rowArr.map((cellColor, c) => {
              const key = `${r}-${c}`;
              const isGhost = previewEval.ghostCells.has(key);
              const willClear = previewEval.clearRows.has(r) || previewEval.clearCols.has(c);
              const isBombTarget = isCellInBombRadius(r, c);
              const isBombCenter =
                bombModeActive && bombHoverCell?.row === r && bombHoverCell?.col === c;
              const isJustPlaced = lastPlacedKeys.has(key);
              const isAltQuadrant = (Math.floor(r / 4) + Math.floor(c / 4)) % 2 === 0;

              let cellClasses =
                'relative flex items-center justify-center rounded-[0.48rem] transition-colors duration-100 ';

              if (cellColor) {
                cellClasses += `block-cell-glossy ${COLOR_PALETTE[cellColor].className} `;
                if (isJustPlaced) {
                  cellClasses += 'animate-cell-place ';
                }
                if (willClear) {
                  cellClasses += 'block-will-clear ';
                }
              } else if (isGhost && activePreviewPiece) {
                if (previewEval.valid) {
                  cellClasses += `block-cell-glossy ${
                    COLOR_PALETTE[activePreviewPiece.shape.color].className
                  } block-ghost-valid `;
                  if (willClear) {
                    cellClasses += 'block-will-clear ';
                  }
                } else {
                  cellClasses += 'block-ghost-invalid ';
                }
              } else {
                cellClasses += isAltQuadrant ? 'board-cell-q-a ' : 'board-cell-q-b ';
                if (willClear) {
                  cellClasses += '!border-amber-300/60 !bg-amber-400/20 ';
                }
              }

              if (isBombTarget) {
                cellClasses += 'block-bomb-target ';
              }

              const interactiveCursor = bombModeActive
                ? 'cursor-crosshair'
                : selectedPiece
                  ? 'cursor-pointer'
                  : 'cursor-default';

              return (
                <button
                  key={key}
                  type="button"
                  aria-label={`${t.rowLabel} ${r + 1} ${t.colLabel} ${c + 1}${cellColor ? ` (${COLOR_PALETTE[cellColor].name})` : ` (${t.emptyCellLabel})`}`}
                  onPointerEnter={() => handleCellPointerEnter(r, c)}
                  onClick={() => handleCellClick(r, c)}
                  className={`${cellClasses} ${interactiveCursor}`}
                >
                  {isBombCenter && (
                    <span className="pointer-events-none z-10 flex h-5 w-5 items-center justify-center rounded-full bg-red-600/95 text-[10px] font-bold text-white shadow-md ring-2 ring-amber-300">
                      ✕
                    </span>
                  )}
                </button>
              );
            })
          )}

          {/* Clearing Pop Animation Overlay */}
          {clearingOverlays.length > 0 && (
            <div className="pointer-events-none absolute inset-1.5 grid grid-cols-8 grid-rows-8 gap-1">
              {clearingOverlays.map((cell) => (
                <div
                  key={cell.id}
                  style={{
                    gridRowStart: cell.row + 1,
                    gridColumnStart: cell.col + 1,
                  }}
                  className={`block-cell-glossy ${COLOR_PALETTE[cell.color].className} animate-line-clear`}
                />
              ))}
            </div>
          )}

          {/* Particle Burst Overlay */}
          {burstParticles.length > 0 && (
            <div className="pointer-events-none absolute inset-1.5 overflow-visible">
              {burstParticles.map((pt) => (
                <span
                  key={pt.id}
                  className="animate-particle absolute rounded-sm shadow-sm"
                  style={
                    {
                      left: `${((pt.col + 0.5) / GRID_SIZE) * 100}%`,
                      top: `${((pt.row + 0.5) / GRID_SIZE) * 100}%`,
                      width: `${pt.size}px`,
                      height: `${pt.size}px`,
                      backgroundColor: pt.colorHex,
                      boxShadow: `0 0 10px ${pt.colorHex}`,
                      animationDuration: `${pt.durationMs}ms`,
                      animationDelay: `${pt.delayMs}ms`,
                      '--tx': `${pt.dx}px`,
                      '--ty': `${pt.dy}px`,
                    } as React.CSSProperties
                  }
                />
              ))}
            </div>
          )}

          {/* Floating Combo / All-Clear / Bomb Popup */}
          {floatingPopups.map((popup) => {
            const toneStyle =
              popup.tone === 'allclear'
                ? 'from-amber-200 via-yellow-100 to-emerald-300 drop-shadow-[0_6px_18px_rgba(251,191,36,0.75)]'
                : popup.tone === 'bomb'
                  ? 'from-orange-200 to-rose-400 drop-shadow-[0_6px_18px_rgba(249,115,22,0.75)]'
                  : 'from-cyan-200 to-emerald-300 drop-shadow-[0_6px_18px_rgba(6,182,212,0.7)]';

            return (
              <div
                key={popup.id}
                style={{
                  left: `${Math.min(82, Math.max(18, ((popup.col + 0.5) / GRID_SIZE) * 100))}%`,
                  top: `${Math.min(82, Math.max(16, ((popup.row + 0.5) / GRID_SIZE) * 100))}%`,
                }}
                className="animate-combo-float pointer-events-none absolute z-30 flex flex-col items-center whitespace-nowrap"
              >
                <span
                  className={`font-display bg-gradient-to-r bg-clip-text text-xl font-extrabold tracking-tight text-transparent sm:text-2xl ${toneStyle}`}
                >
                  {popup.text}
                </span>
                {popup.subtext && (
                  <span className="mt-0.5 rounded-full border border-white/20 bg-slate-950/90 px-2.5 py-0.5 text-[11px] font-bold text-amber-300 shadow-lg">
                    {popup.subtext}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Unified Glassmorphic 3-Piece Arcade Dock */}
      <div className="glass-arcade relative w-full rounded-2xl p-1.5">
        {selectedPiece && (
          <div className="absolute -top-3 inset-x-2 z-20 flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/90 px-2.5 py-0.5 text-[10px] font-medium text-cyan-100 ring-1 ring-cyan-400/45 shadow">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: COLOR_PALETTE[selectedPiece.shape.color].hex }}
              />
              <span>
                <strong className="text-white">{selectedPiece.shape.name}</strong> {t.pieceSelectedHint}
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                onSelectPiece(null);
                setHoverAnchor(null);
              }}
              className="shrink-0 rounded-full bg-slate-950/90 px-2 py-0.5 text-[10px] font-bold text-cyan-200 ring-1 ring-white/15 transition hover:bg-slate-900"
            >
              {t.cancelBtn}
            </button>
          </div>
        )}

        <div className="grid grid-cols-3 gap-1">
          {tray.map((piece) => {
            const isBeingDragged = dragState?.isDragging && dragState.piece.uid === piece.uid;
            const isSelected = selectedPieceUid === piece.uid;
            const placeable = !piece.used && canPlaceAnywhere(grid, piece.shape.matrix);
            const rows = piece.shape.matrix.length;
            const cols = piece.shape.matrix[0]?.length ?? 1;
            const maxDim = Math.max(rows, cols);
            const miniSize =
              maxDim >= 5 ? 10 : maxDim === 4 ? 12 : maxDim === 3 ? 15 : 18;

            return (
              <button
                key={piece.uid}
                type="button"
                disabled={piece.used || gameOver}
                onPointerDown={(e) => handleTrayPointerDown(e, piece)}
                aria-label={`${piece.shape.name}${piece.used ? ` (${t.usedLabel})` : !placeable ? ` (${t.noFitLabel})` : ''}`}
                className={`tray-piece-draggable relative flex h-[76px] flex-col items-center justify-center rounded-xl p-1 transition-all duration-150 ${
                  piece.used
                    ? 'cursor-default opacity-15'
                    : rotateModeActive
                      ? 'cursor-pointer bg-violet-500/15 ring-2 ring-violet-400/70 hover:bg-violet-500/25'
                      : isSelected
                        ? 'bg-cyan-500/15 ring-2 ring-cyan-400 shadow-[0_0_20px_rgba(6,182,212,0.22)]'
                        : placeable
                          ? 'cursor-grab bg-transparent hover:-translate-y-0.5 hover:bg-white/[0.05] active:cursor-grabbing'
                          : 'cursor-not-allowed bg-rose-500/10 ring-1 ring-rose-400/30 opacity-45'
                } ${isBeingDragged ? 'scale-95 opacity-20' : ''}`}
              >
                {!piece.used && (
                  <>
                    <div
                      dir="ltr"
                      className="grid gap-[2px]"
                      style={{
                        gridTemplateRows: `repeat(${rows}, ${miniSize}px)`,
                        gridTemplateColumns: `repeat(${cols}, ${miniSize}px)`,
                      }}
                    >
                      {piece.shape.matrix.map((rowArr, rIdx) =>
                        rowArr.map((val, cIdx) => (
                          <div
                            key={`${rIdx}-${cIdx}`}
                            className={
                              val === 1
                                ? `block-cell-glossy ${COLOR_PALETTE[piece.shape.color].className}`
                                : 'bg-transparent'
                            }
                          />
                        ))
                      )}
                    </div>
                    {!placeable && (
                      <span className="mt-1 rounded-full bg-rose-500/25 px-1.5 py-0.5 text-[9px] font-bold text-rose-200">
                        {t.noFitLabel}
                      </span>
                    )}
                    {rotateModeActive && (
                      <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-violet-500/30 px-1.5 py-0.5 text-[9px] font-bold text-violet-100">
                        <RotateCw className="h-2.5 w-2.5" />
                        {t.rotate}
                      </span>
                    )}
                  </>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Floating 1:1 Dragged Ghost Under Pointer (with upward touch offset) */}
      {dragState?.isDragging && (
        <div
          dir="ltr"
          className="pointer-events-none fixed z-50"
          style={{
            left: `${dragState.clientX}px`,
            top: `${dragState.clientY + getTouchOffsetY(dragState.pointerType)}px`,
            transform: 'translate(-50%, -50%) scale(1.04)',
          }}
        >
          <div
            className="grid gap-1.5 drop-shadow-[0_18px_32px_rgba(0,0,0,0.78)]"
            style={{
              gridTemplateRows: `repeat(${dragState.piece.shape.matrix.length}, ${Math.max(
                26,
                Math.round(boardCellSize - 5)
              )}px)`,
              gridTemplateColumns: `repeat(${dragState.piece.shape.matrix[0]?.length ?? 1}, ${Math.max(
                26,
                Math.round(boardCellSize - 5)
              )}px)`,
            }}
          >
            {dragState.piece.shape.matrix.map((rowArr, rIdx) =>
              rowArr.map((val, cIdx) => (
                <div
                  key={`${rIdx}-${cIdx}`}
                  className={
                    val === 1
                      ? `block-cell-glossy ${COLOR_PALETTE[dragState.piece.shape.color].className}`
                      : 'bg-transparent'
                  }
                />
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
