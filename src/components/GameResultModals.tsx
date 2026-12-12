import React from 'react';
import { Compass, Crown, RotateCcw, Trophy, Tv } from 'lucide-react';
import { MONETIZATION_CONFIG } from '../services/adMobService';
import type { FullUiTranslations } from '../i18n/translations';
import { NativeDialog } from './LegalAndMobileModal';

interface GameResultModalsProps {
  gameOverModalOpen: boolean;
  onCloseGameOver: () => void;
  isNewRecord: boolean;
  effectiveRunScore: number;
  highScore: number;
  maxCombo: number;
  reviveUsedThisRun: boolean;
  onRewardedRevive: () => void;
  onRetry: () => void;
  levelCompleteOpen: boolean;
  onCloseLevelComplete: () => void;
  level: number;
  score: number;
  adventureTotalScore: number;
  onAdvanceAdventureLevel: () => void;
  t: FullUiTranslations;
}

export const GameResultModals: React.FC<GameResultModalsProps> = ({
  gameOverModalOpen,
  onCloseGameOver,
  isNewRecord,
  effectiveRunScore,
  highScore,
  maxCombo,
  reviveUsedThisRun,
  onRewardedRevive,
  onRetry,
  levelCompleteOpen,
  onCloseLevelComplete,
  level,
  score,
  adventureTotalScore,
  onAdvanceAdventureLevel,
  t,
}) => {
  return (
    <>
      <NativeDialog
        open={gameOverModalOpen}
        onClose={onCloseGameOver}
        ariaLabel={t.gameOverTitle}
        className="max-w-md rounded-[32px]"
      >
        <div className="p-6 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-rose-500/20 to-amber-500/20 ring-1 ring-rose-500/40">
            <Trophy className="h-7 w-7 text-amber-300" />
          </div>

          <h1 className="font-display mt-3 text-2xl font-extrabold text-white">
            {t.gameOverTitle}
          </h1>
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
                onClick={onRewardedRevive}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 px-4 py-3 text-xs font-extrabold text-slate-950 shadow-lg transition hover:brightness-110"
              >
                <Tv className="h-4 w-4" />
                {t.watchAdRevive}
              </button>
            )}

            <button
              type="button"
              autoFocus
              onClick={onRetry}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400 px-4 py-3 text-xs font-extrabold text-slate-950 shadow-lg transition hover:brightness-110"
            >
              <RotateCcw className="h-4 w-4" />
              {t.playAgainBtn}
            </button>
          </div>
        </div>
      </NativeDialog>

      <NativeDialog
        open={levelCompleteOpen}
        onClose={onCloseLevelComplete}
        ariaLabel={`${t.levelPrefix} ${level} ${t.adventureCompleteTitleSuffix}`}
        className="max-w-md rounded-[32px]"
      >
        <div className="p-6 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500/25 to-violet-500/25 ring-1 ring-emerald-400/50">
            <Trophy className="h-7 w-7 text-emerald-300" />
          </div>

          <h1 className="font-display mt-3 text-2xl font-extrabold text-white">
            {t.levelPrefix} {level} {t.adventureCompleteTitleSuffix}
          </h1>
          <p className="mt-1 text-xs text-slate-300">{t.adventureCompleteSub}</p>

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
            autoFocus
            onClick={onAdvanceAdventureLevel}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500 px-4 py-3 text-xs font-extrabold text-white shadow-lg transition hover:brightness-110"
          >
            <Compass className="h-4 w-4" />
            {t.nextLevelBtn} ({t.levelPrefix} {level + 1})
          </button>
        </div>
      </NativeDialog>
    </>
  );
};
