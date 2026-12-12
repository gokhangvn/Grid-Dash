import React from 'react';
import { Check, Compass, Lock, X } from 'lucide-react';
import { ADVENTURE_TEMPLATE_COUNT, createAdventureGrid } from '../engine/shapes';
import {
  getAdventureLevelTitle,
  type AppLanguage,
  type FullUiTranslations,
} from '../i18n/translations';
import { NativeDialog } from './LegalAndMobileModal';

interface AdventureLevelModalProps {
  open: boolean;
  onClose: () => void;
  currentLevel: number;
  bestLevelReached: number;
  language: AppLanguage;
  t: FullUiTranslations;
  onSelectLevel: (level: number) => void;
}

export const AdventureLevelModal: React.FC<AdventureLevelModalProps> = ({
  open,
  onClose,
  currentLevel,
  bestLevelReached,
  language,
  t,
  onSelectLevel,
}) => {
  const unlockedMax = Math.max(currentLevel, bestLevelReached, 1);
  const levels = Array.from({ length: ADVENTURE_TEMPLATE_COUNT }, (_, idx) => idx + 1);

  return (
    <NativeDialog
      open={open}
      onClose={onClose}
      ariaLabel={t.adventureMapTitle}
      className="max-w-md rounded-[32px]"
    >
      <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-violet-500/20 text-violet-300 ring-1 ring-violet-400/35">
            <Compass className="h-3.5 w-3.5" />
          </span>
          <h1 className="font-display text-sm font-bold text-white">{t.adventureMapTitle}</h1>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t.closeAria}
          className="rounded-full bg-white/[0.05] p-1.5 text-slate-300 transition hover:bg-white/15 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="modal-scroll-body space-y-3 overflow-y-auto p-4 text-start">
        <p className="text-xs leading-relaxed text-slate-300">{t.adventureMapSub}</p>

        <div className="grid grid-cols-3 gap-2">
          {levels.map((lvl) => {
            const unlocked = lvl <= unlockedMax;
            const isCurrent = lvl === currentLevel;
            const isDone = lvl < unlockedMax;
            const meta = createAdventureGrid(lvl);
            const localizedTitle = getAdventureLevelTitle(lvl, language);

            return (
              <button
                key={lvl}
                type="button"
                disabled={!unlocked}
                onClick={() => {
                  onSelectLevel(lvl);
                  onClose();
                }}
                className={`flex flex-col items-start justify-between rounded-2xl p-2.5 text-start transition ${
                  !unlocked
                    ? 'cursor-not-allowed bg-slate-950/40 text-slate-500 ring-1 ring-white/[0.05] opacity-60'
                    : isCurrent
                      ? 'bg-gradient-to-br from-violet-500/30 to-fuchsia-500/25 text-white ring-2 ring-violet-400 shadow-md'
                      : 'bg-slate-950/65 text-slate-100 ring-1 ring-white/10 hover:bg-white/[0.09]'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-1">
                  <span className="font-display text-xs font-extrabold">{lvl}</span>
                  {!unlocked ? (
                    <Lock className="h-3 w-3 text-slate-500" />
                  ) : isDone ? (
                    <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500/25 text-emerald-300">
                      <Check className="h-2.5 w-2.5" />
                    </span>
                  ) : (
                    <span className="rounded-full bg-violet-400/25 px-1.5 py-0.5 text-[8px] font-bold text-violet-200">
                      {t.levelCurrent}
                    </span>
                  )}
                </div>
                <div className="mt-1.5 line-clamp-1 w-full text-[10px] font-semibold">
                  {localizedTitle.replace(/^\d+\.\s*/, '')}
                </div>
                <div className="mt-0.5 tabular-nums text-[9px] text-slate-400">
                  {meta.targetScore} · {meta.targetLines} {t.linesLabel}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </NativeDialog>
  );
};
