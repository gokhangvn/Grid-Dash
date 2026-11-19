import { createApp, reactive, computed, onMounted, onUnmounted } from 'vue';
import { getUiTranslations, loadSavedLanguage } from '../i18n/translations';

/**
 * Mounts the Vue 3 live game analytics companion widget onto `#vue-stats-mount`.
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
        lang: loadSavedLanguage()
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

        if (typeof detail.score === 'number') state.score = detail.score;
        if (typeof detail.highScore === 'number') state.highScore = detail.highScore;
        if (typeof detail.combo === 'number') state.combo = detail.combo;
        if (typeof detail.maxCombo === 'number') state.maxCombo = detail.maxCombo;
        if (typeof detail.linesCleared === 'number') state.linesCleared = detail.linesCleared;
        if (typeof detail.occupancyPct === 'number') state.occupancyPct = detail.occupancyPct;
        if (typeof detail.movesCount === 'number') state.movesCount = detail.movesCount;
        if (detail.mode === 'classic' || detail.mode === 'adventure') state.mode = detail.mode;
        if (typeof detail.level === 'number') state.level = detail.level;
        if (typeof detail.levelTarget === 'number') state.levelTarget = detail.levelTarget;
        if (typeof detail.clearEfficiency === 'number') state.clearEfficiency = detail.clearEfficiency;
        if (typeof detail.lang === 'string') state.lang = detail.lang;
      };

      onMounted(() => {
        window.addEventListener('griddash:state', handleTelemetryEvent);
      });

      onUnmounted(() => {
        window.removeEventListener('griddash:state', handleTelemetryEvent);
      });

      return {
        state,
        t,
        occupancyBarClass,
        occupancyStatusLabel,
        progressPct
      };
    },
    template: `
      <div class="glass-arcade rounded-[28px] p-4 sm:p-5">
        <div class="mb-3.5 flex items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <span class="relative flex h-2 w-2">
              <span class="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75"></span>
              <span class="relative inline-flex h-2 w-2 rounded-full bg-emerald-400"></span>
            </span>
            <h3 class="font-display text-xs font-bold uppercase tracking-wider text-slate-200">
              {{ t.liveAnalytics }}
            </h3>
          </div>
          <span class="rounded-full bg-white/[0.06] px-2.5 py-0.5 text-[10px] font-semibold text-cyan-300">
            {{ state.mode === 'adventure' ? t.levelPrefix + ' ' + state.level : t.classic }}
          </span>
        </div>

        <div class="grid grid-cols-2 gap-2.5">
          <div class="rounded-[22px] bg-slate-950/45 p-3 ring-1 ring-white/[0.06]">
            <div class="flex items-center justify-between text-[11px] text-slate-400">
              <span>{{ t.boardOccupancy }}</span>
              <span class="tabular-nums font-bold text-white">{{ state.occupancyPct }}%</span>
            </div>
            <div class="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                class="h-full rounded-full transition-all duration-300"
                :class="occupancyBarClass"
                :style="{ width: Math.min(100, Math.max(0, state.occupancyPct)) + '%' }"
              ></div>
            </div>
            <p class="mt-1.5 text-[10px] text-slate-400">{{ occupancyStatusLabel }}</p>
          </div>

          <div class="rounded-[22px] bg-slate-950/45 p-3 ring-1 ring-white/[0.06]">
            <div class="text-[11px] text-slate-400">{{ t.moveEfficiency }}</div>
            <div class="mt-1 flex items-baseline gap-1">
              <span class="font-display tabular-nums text-xl font-bold text-cyan-300">
                {{ Number(state.clearEfficiency || 0).toFixed(1) }}
              </span>
              <span class="text-[10px] text-slate-400">{{ t.ptsUnit }}</span>
            </div>
            <p class="mt-1 text-[10px] text-slate-400">
              {{ state.movesCount }} {{ t.avgMovesSuffix }}
            </p>
          </div>

          <div class="rounded-[22px] bg-slate-950/45 p-3 ring-1 ring-white/[0.06]">
            <div class="text-[11px] text-slate-400">{{ t.bestCombo }}</div>
            <div class="mt-1 flex items-center gap-2">
              <span class="font-display tabular-nums text-xl font-bold text-amber-300">
                x{{ Math.max(1, state.maxCombo) }}
              </span>
              <span
                v-if="state.combo > 1"
                class="rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-bold text-amber-300"
              >
                {{ t.activeLabel }} x{{ state.combo }}
              </span>
            </div>
            <p class="mt-1 text-[10px] text-slate-400">{{ t.comboRecordSub }}</p>
          </div>

          <div class="rounded-[22px] bg-slate-950/45 p-3 ring-1 ring-white/[0.06]">
            <div class="flex items-center justify-between text-[11px] text-slate-400">
              <span>{{ state.mode === 'adventure' ? t.goalProgress : t.recordPath }}</span>
              <span class="tabular-nums font-bold text-violet-300">{{ progressPct }}%</span>
            </div>
            <div class="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                class="h-full rounded-full bg-gradient-to-r from-violet-400 to-fuchsia-400 transition-all duration-300"
                :style="{ width: progressPct + '%' }"
              ></div>
            </div>
            <p class="mt-1.5 tabular-nums text-[10px] text-slate-400">
              {{ state.mode === 'adventure' ? state.score + ' / ' + state.levelTarget : state.score + ' / ' + Math.max(500, state.highScore) }}
            </p>
          </div>
        </div>

        <div class="mt-3 flex items-center justify-between rounded-full bg-white/[0.04] px-4 py-2 text-[11px] text-slate-300">
          <span>{{ t.totalLabel }} · {{ t.linesLabel }}</span>
          <span class="font-display tabular-nums font-bold text-emerald-300">{{ state.linesCleared }}</span>
        </div>
      </div>
    `
  });

  app.mount(host);
  return {
    unmount: () => app.unmount()
  };
}
