import { createApp, reactive, computed, onMounted, onUnmounted, h } from 'vue';
import { getUiTranslations, isAppLanguage, loadSavedLanguage } from '../i18n/translations';

/**
 * Mounts the Vue 3 live game analytics companion widget onto `#vue-stats-mount`.
 * Uses render functions (`h()`) instead of string templates so strict CSP (`script-src 'self'`)
 * works without runtime template compilation or `unsafe-eval`.
 * Listens to `griddash:state` CustomEvents carrying `GameTelemetryEvent`.
 *
 * @param {string | Element} [target='#vue-stats-mount']
 * @returns {{ unmount: () => void } | null}
 */
export function mountLiveStatsWidget(target = '#vue-stats-mount') {
  const host = typeof target === 'string' ? document.querySelector(target) : target;
  if (!host) {
    return null;
  }

  const app = createApp({
    setup() {
      const state = reactive({
        score: 0,
        highScore: 0,
        combo: 0,
        maxCombo: 0,
        linesCleared: 0,
        occupancyPct: 0,
        movesCount: 0,
        mode: 'classic',
        level: 1,
        levelTarget: 500,
        clearEfficiency: 0,
        lang: loadSavedLanguage(),
      });

      const t = computed(() => getUiTranslations(state.lang));

      const occupancyBarClass = computed(() => {
        if (state.occupancyPct >= 80) return 'bg-gradient-to-r from-rose-500 to-orange-400';
        if (state.occupancyPct >= 55) return 'bg-gradient-to-r from-amber-400 to-orange-400';
        return 'bg-gradient-to-r from-emerald-400 to-cyan-400';
      });

      const occupancyStatusLabel = computed(() => {
        if (state.occupancyPct >= 80) return t.value.statusCritical;
        if (state.occupancyPct >= 55) return t.value.statusBalanced;
        return t.value.statusComfortable;
      });

      const progressPct = computed(() => {
        if (state.mode === 'adventure') {
          const denom = Math.max(1, state.levelTarget);
          return Math.min(100, Math.round((state.score / denom) * 100));
        }
        const target = Math.max(500, state.highScore);
        return Math.min(100, Math.round((state.score / target) * 100));
      });

      /** @param {Event} evt */
      const handleTelemetryEvent = (evt) => {
        const customEvt = /** @type {CustomEvent<Record<string, unknown>>} */ (evt);
        const detail = customEvt?.detail;
        if (!detail || typeof detail !== 'object') return;

        if (typeof detail.score === 'number' && Number.isFinite(detail.score)) {
          state.score = Math.max(0, detail.score);
        }
        if (typeof detail.highScore === 'number' && Number.isFinite(detail.highScore)) {
          state.highScore = Math.max(0, detail.highScore);
        }
        if (typeof detail.combo === 'number' && Number.isFinite(detail.combo)) {
          state.combo = Math.max(0, detail.combo);
        }
        if (typeof detail.maxCombo === 'number' && Number.isFinite(detail.maxCombo)) {
          state.maxCombo = Math.max(0, detail.maxCombo);
        }
        if (typeof detail.linesCleared === 'number' && Number.isFinite(detail.linesCleared)) {
          state.linesCleared = Math.max(0, detail.linesCleared);
        }
        if (typeof detail.occupancyPct === 'number' && Number.isFinite(detail.occupancyPct)) {
          state.occupancyPct = Math.min(100, Math.max(0, detail.occupancyPct));
        }
        if (typeof detail.movesCount === 'number' && Number.isFinite(detail.movesCount)) {
          state.movesCount = Math.max(0, detail.movesCount);
        }
        if (detail.mode === 'classic' || detail.mode === 'adventure') {
          state.mode = detail.mode;
        }
        if (typeof detail.level === 'number' && Number.isFinite(detail.level)) {
          state.level = Math.max(1, detail.level);
        }
        if (typeof detail.levelTarget === 'number' && Number.isFinite(detail.levelTarget)) {
          state.levelTarget = Math.max(1, detail.levelTarget);
        }
        if (typeof detail.clearEfficiency === 'number' && Number.isFinite(detail.clearEfficiency)) {
          state.clearEfficiency = Math.max(0, detail.clearEfficiency);
        }
        if (isAppLanguage(detail.lang)) {
          state.lang = detail.lang;
        }
      };

      onMounted(() => {
        window.addEventListener('griddash:state', handleTelemetryEvent);
      });

      onUnmounted(() => {
        window.removeEventListener('griddash:state', handleTelemetryEvent);
      });

      return () =>
        h('div', { class: 'glass-arcade rounded-[28px] p-4 sm:p-5' }, [
          h('div', { class: 'mb-3.5 flex items-center justify-between gap-2' }, [
            h('div', { class: 'flex items-center gap-2' }, [
              h('span', { class: 'relative flex h-2 w-2' }, [
                h('span', {
                  class:
                    'absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75',
                }),
                h('span', { class: 'relative inline-flex h-2 w-2 rounded-full bg-emerald-400' }),
              ]),
              h(
                'h3',
                {
                  class:
                    'font-display text-xs font-bold uppercase tracking-wider text-slate-200',
                },
                t.value.liveAnalytics
              ),
            ]),
            h(
              'span',
              {
                class:
                  'rounded-full bg-white/[0.06] px-2.5 py-0.5 text-[10px] font-semibold text-cyan-300',
              },
              state.mode === 'adventure'
                ? `${t.value.levelPrefix} ${state.level}`
                : t.value.classic
            ),
          ]),

          h('div', { class: 'grid grid-cols-2 gap-2.5' }, [
            h('div', { class: 'rounded-[22px] bg-slate-950/45 p-3 ring-1 ring-white/[0.06]' }, [
              h('div', { class: 'flex items-center justify-between text-[11px] text-slate-400' }, [
                h('span', t.value.boardOccupancy),
                h('span', { class: 'tabular-nums font-bold text-white' }, `${state.occupancyPct}%`),
              ]),
              h('div', { class: 'mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10' }, [
                h('div', {
                  class: ['h-full rounded-full transition-all duration-300', occupancyBarClass.value],
                  style: { width: `${Math.min(100, Math.max(0, state.occupancyPct))}%` },
                }),
              ]),
              h('p', { class: 'mt-1.5 text-[10px] text-slate-400' }, occupancyStatusLabel.value),
            ]),

            h('div', { class: 'rounded-[22px] bg-slate-950/45 p-3 ring-1 ring-white/[0.06]' }, [
              h('div', { class: 'text-[11px] text-slate-400' }, t.value.moveEfficiency),
              h('div', { class: 'mt-1 flex items-baseline gap-1' }, [
                h(
                  'span',
                  { class: 'font-display tabular-nums text-xl font-bold text-cyan-300' },
                  Number(state.clearEfficiency || 0).toFixed(1)
                ),
                h('span', { class: 'text-[10px] text-slate-400' }, t.value.ptsUnit),
              ]),
              h(
                'p',
                { class: 'mt-1 text-[10px] text-slate-400' },
                `${state.movesCount} ${t.value.avgMovesSuffix}`
              ),
            ]),

            h('div', { class: 'rounded-[22px] bg-slate-950/45 p-3 ring-1 ring-white/[0.06]' }, [
              h('div', { class: 'text-[11px] text-slate-400' }, t.value.bestCombo),
              h('div', { class: 'mt-1 flex items-center gap-2' }, [
                h(
                  'span',
                  { class: 'font-display tabular-nums text-xl font-bold text-amber-300' },
                  `x${Math.max(1, state.maxCombo)}`
                ),
                state.combo > 1
                  ? h(
                      'span',
                      {
                        class:
                          'rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-bold text-amber-300',
                      },
                      `${t.value.activeLabel} x${state.combo}`
                    )
                  : null,
              ]),
              h('p', { class: 'mt-1 text-[10px] text-slate-400' }, t.value.comboRecordSub),
            ]),

            h('div', { class: 'rounded-[22px] bg-slate-950/45 p-3 ring-1 ring-white/[0.06]' }, [
              h('div', { class: 'flex items-center justify-between text-[11px] text-slate-400' }, [
                h(
                  'span',
                  state.mode === 'adventure' ? t.value.goalProgress : t.value.recordPath
                ),
                h('span', { class: 'tabular-nums font-bold text-violet-300' }, `${progressPct.value}%`),
              ]),
              h('div', { class: 'mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10' }, [
                h('div', {
                  class:
                    'h-full rounded-full bg-gradient-to-r from-violet-400 to-fuchsia-400 transition-all duration-300',
                  style: { width: `${progressPct.value}%` },
                }),
              ]),
              h(
                'p',
                { class: 'mt-1.5 tabular-nums text-[10px] text-slate-400' },
                state.mode === 'adventure'
                  ? `${state.score} / ${state.levelTarget}`
                  : `${state.score} / ${Math.max(500, state.highScore)}`
              ),
            ]),
          ]),

          h(
            'div',
            {
              class:
                'mt-3 flex items-center justify-between rounded-full bg-white/[0.04] px-4 py-2 text-[11px] text-slate-300',
            },
            [
              h('span', `${t.value.totalLabel} · ${t.value.linesLabel}`),
              h(
                'span',
                { class: 'font-display tabular-nums font-bold text-emerald-300' },
                String(state.linesCleared)
              ),
            ]
          ),
        ]);
    },
  });

  app.mount(host);
  return {
    unmount: () => app.unmount(),
  };
}
