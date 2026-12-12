import React from 'react';
import { Bomb, Keyboard, Layers, Sparkles, X } from 'lucide-react';
import { NativeDialog } from './LegalAndMobileModal';
import type { FullUiTranslations } from '../i18n/translations';

interface TutorialDialogProps {
  open: boolean;
  onClose: () => void;
  t: FullUiTranslations;
}

export const TutorialDialog: React.FC<TutorialDialogProps> = ({ open, onClose, t }) => {
  return (
    <NativeDialog
      open={open}
      onClose={onClose}
      ariaLabel={t.tutorialTitle}
      className="max-w-md rounded-[32px]"
    >
      <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-cyan-400/15 text-cyan-300 ring-1 ring-cyan-400/30">
            <Sparkles className="h-3.5 w-3.5" />
          </span>
          <h1 className="font-display text-sm font-bold text-white">{t.tutorialTitle}</h1>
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

      <div className="modal-scroll-body space-y-3 overflow-y-auto p-5 text-start">
        <div className="rounded-[22px] bg-slate-950/60 p-3.5 ring-1 ring-white/[0.08]">
          <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
            <Layers className="h-4 w-4 shrink-0" />
            <span>{t.tutorialStep1Title}</span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-slate-300">{t.tutorialStep1Desc}</p>
        </div>

        <div className="rounded-[22px] bg-slate-950/60 p-3.5 ring-1 ring-white/[0.08]">
          <div className="flex items-center gap-2 text-xs font-bold text-cyan-300">
            <Sparkles className="h-4 w-4 shrink-0" />
            <span>{t.tutorialStep2Title}</span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-slate-300">{t.tutorialStep2Desc}</p>
        </div>

        <div className="rounded-[22px] bg-slate-950/60 p-3.5 ring-1 ring-white/[0.08]">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
            <Bomb className="h-4 w-4 shrink-0" />
            <span>{t.tutorialStep3Title}</span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-slate-300">{t.tutorialStep3Desc}</p>
        </div>

        <div className="rounded-[22px] border border-violet-400/20 bg-violet-500/10 p-3.5">
          <div className="flex items-center gap-2 text-xs font-bold text-violet-200">
            <Keyboard className="h-4 w-4 shrink-0" />
            <span>{t.tutorialKeysTitle}</span>
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-violet-100/90">
            {t.tutorialKeysDesc}
          </p>
        </div>

        <button
          type="button"
          autoFocus
          onClick={onClose}
          className="w-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400 px-4 py-3 text-xs font-extrabold text-slate-950 shadow-lg transition hover:brightness-110"
        >
          {t.tutorialGotItBtn}
        </button>
      </div>
    </NativeDialog>
  );
};
