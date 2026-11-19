import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Database,
  ExternalLink,
  FileText,
  Lock,
  Play,
  ShieldCheck,
  Smartphone,
  Terminal,
  Trash2,
  Tv,
  X,
} from 'lucide-react';
import {
  ACIK_RIZA_METNI,
  GIZLILIK_POLITIKASI,
  KVKK_AYDINLATMA_METNI,
  LEGAL_VERSION,
} from '../legal/legalContent';
import { gridSqliteDb, type CustomQueryResult } from '../db/sqliteDb';
import { adMobService, ADMOB_TEST_IDS, MONETIZATION_CONFIG } from '../services/adMobService';
import type {
  AdMobRewardType,
  AggregateStats,
  ConsentPreferences,
  LeaderboardRow,
  SqlLogEntry,
} from '../types/game';

export type ModalTab = 'consent' | 'kvkk' | 'privacy' | 'sqlite' | 'playconsole';

interface NativeDialogProps {
  open: boolean;
  onClose: () => void;
  ariaLabel?: string;
  className?: string;
  children: React.ReactNode;
}

/**
 * Native HTML `<dialog closedby="any">` wrapper opened via `.showModal()`.
 * Includes JS light-dismiss fallback on pointerdown+pointerup outside dialog bounds
 * only when the browser does not natively support `HTMLDialogElement.prototype.closedBy`.
 */
export const NativeDialog: React.FC<NativeDialogProps> = ({
  open,
  onClose,
  ariaLabel,
  className = '',
  children,
}) => {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const pointerDownOutsideRef = useRef(false);
  const openRef = useRef(open);
  const onCloseRef = useRef(onClose);

  openRef.current = open;
  onCloseRef.current = onClose;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    dialog.setAttribute('closedby', 'any');

    if (open && !dialog.open) {
      try {
        dialog.showModal();
      } catch {
        // Ignore if already open or detached during teardown
      }
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleNativeClose = () => {
      if (openRef.current) {
        onCloseRef.current();
      }
    };

    dialog.addEventListener('close', handleNativeClose);
    return () => {
      dialog.removeEventListener('close', handleNativeClose);
    };
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    // Only attach JS light-dismiss fallback if browser lacks native `closedBy` support
    if ('closedBy' in HTMLDialogElement.prototype) {
      return;
    }

    const isOutsideDialogBounds = (e: PointerEvent): boolean => {
      const rect = dialog.getBoundingClientRect();
      return (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      );
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (!dialog.open) return;
      pointerDownOutsideRef.current = e.target === dialog && isOutsideDialogBounds(e);
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (!dialog.open) return;
      const endedOutside = e.target === dialog && isOutsideDialogBounds(e);
      if (pointerDownOutsideRef.current && endedOutside) {
        dialog.close('light-dismiss');
      }
      pointerDownOutsideRef.current = false;
    };

    dialog.addEventListener('pointerdown', handlePointerDown);
    dialog.addEventListener('pointerup', handlePointerUp);

    return () => {
      dialog.removeEventListener('pointerdown', handlePointerDown);
      dialog.removeEventListener('pointerup', handlePointerUp);
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-label={ariaLabel}
      className={className}
      {...({ closedby: 'any' } as unknown as React.DialogHTMLAttributes<HTMLDialogElement>)}
    >
      {children}
    </dialog>
  );
};

interface LegalAndMobileModalProps {
  open: boolean;
  initialTab: ModalTab;
  consent: ConsentPreferences | null;
  isFirstLaunchOnboarding: boolean;
  onClose: () => void;
  onConsentSaved: (nextConsent: ConsentPreferences) => void;
  onDataWiped: () => void;
}

const PRESET_QUERIES = [
  'SELECT * FROM leaderboard ORDER BY score DESC LIMIT 10',
  'SELECT * FROM consent_records ORDER BY id DESC LIMIT 5',
  'SELECT * FROM telemetry ORDER BY id DESC LIMIT 10',
  'SELECT * FROM sqlite_master',
];

export const LegalAndMobileModal: React.FC<LegalAndMobileModalProps> = ({
  open,
  initialTab,
  consent,
  isFirstLaunchOnboarding,
  onClose,
  onConsentSaved,
  onDataWiped,
}) => {
  const [activeTab, setActiveTab] = useState<ModalTab>(initialTab);
  const [privacyLang, setPrivacyLang] = useState<'tr' | 'en'>('tr');

  // Consent checkbox state
  const [kvkkChecked, setKvkkChecked] = useState<boolean>(consent?.kvkkAccepted ?? true);
  const [telemetryChecked, setTelemetryChecked] = useState<boolean>(
    consent?.explicitConsentTelemetry ?? true
  );
  const [personalizationChecked, setPersonalizationChecked] = useState<boolean>(
    consent?.explicitConsentPersonalization ?? false
  );
  const [consentMessage, setConsentMessage] = useState<string | null>(null);
  const [confirmWipeStep, setConfirmWipeStep] = useState<boolean>(false);

  // SQLite console state
  const [sqlInput, setSqlInput] = useState<string>(PRESET_QUERIES[0]);
  const [sqlResult, setSqlResult] = useState<CustomQueryResult | null>(null);
  const [sqlLogs, setSqlLogs] = useState<SqlLogEntry[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardRow[]>([]);
  const [aggregateStats, setAggregateStats] = useState<AggregateStats>({
    totalGames: 0,
    bestScore: 0,
    bestClassicScore: 0,
    bestAdventureScore: 0,
    totalLinesCleared: 0,
    highestCombo: 0,
    highestLevel: 1,
  });

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
      setKvkkChecked(consent?.kvkkAccepted ?? true);
      setTelemetryChecked(consent?.explicitConsentTelemetry ?? true);
      setPersonalizationChecked(consent?.explicitConsentPersonalization ?? false);
      setConsentMessage(null);
      setConfirmWipeStep(false);
    }
  }, [open, initialTab, consent]);

  const refreshSqliteViews = () => {
    setAggregateStats(gridSqliteDb.getAggregateStats());
    setLeaderboard(gridSqliteDb.getLeaderboard(15));
    setSqlLogs(gridSqliteDb.getSqlLogs().slice().reverse());
    setSqlResult(gridSqliteDb.runCustomReadQuery(sqlInput));
  };

  useEffect(() => {
    if (open && activeTab === 'sqlite') {
      refreshSqliteViews();
    }
  }, [open, activeTab]);

  const handleSaveConsent = () => {
    if (!kvkkChecked) {
      setConsentMessage(
        'Devam etmek ve skorlarınızı yerel veritabanına kaydetmek için zorunlu KVKK onayını işaretlemelisiniz.'
      );
      return;
    }

    const saved = gridSqliteDb.saveConsent({
      kvkkAccepted: true,
      explicitConsentTelemetry: telemetryChecked,
      explicitConsentPersonalization: personalizationChecked,
      consentTimestamp: new Date().toISOString(),
      policyVersion: LEGAL_VERSION,
    });
    onConsentSaved(saved);
    setConsentMessage(
      personalizationChecked
        ? 'Tercihler kaydedildi. Google AdMob kişiselleştirilmiş reklam izni etkin.'
        : 'Tercihler kaydedildi. Google AdMob yalnızca kişiselleştirilmemiş reklam (NPA) sunacak.'
    );
    if (isFirstLaunchOnboarding) {
      onClose();
    }
  };

  const handleWithdrawOptionalConsents = () => {
    setTelemetryChecked(false);
    setPersonalizationChecked(false);
    const saved = gridSqliteDb.saveConsent({
      kvkkAccepted: true,
      explicitConsentTelemetry: false,
      explicitConsentPersonalization: false,
      consentTimestamp: new Date().toISOString(),
      policyVersion: LEGAL_VERSION,
    });
    onConsentSaved(saved);
    setConsentMessage(
      'İsteğe bağlı telemetri ve kişiselleştirilmiş reklam rızaları geri çekildi. AdMob NPA moduna geçirildi.'
    );
  };

  const handleWipeAllData = () => {
    if (!confirmWipeStep) {
      setConfirmWipeStep(true);
      return;
    }
    const { deletedRows } = gridSqliteDb.wipeAllUserData();
    setConfirmWipeStep(false);
    setKvkkChecked(false);
    setTelemetryChecked(false);
    setPersonalizationChecked(false);
    onDataWiped();
    setConsentMessage(
      `Tüm yerel SQLite kayıtları silindi (${deletedRows} satır temizlendi).`
    );
    if (activeTab === 'sqlite') {
      refreshSqliteViews();
    }
  };

  const handleExecuteSql = (queryText?: string) => {
    const query = queryText ?? sqlInput;
    if (queryText) {
      setSqlInput(queryText);
    }
    const res = gridSqliteDb.runCustomReadQuery(query);
    setSqlResult(res);
    setSqlLogs(gridSqliteDb.getSqlLogs().slice().reverse());
  };

  const personalizedActive = Boolean(
    consent?.kvkkAccepted && consent?.explicitConsentPersonalization
  );

  const tabs: Array<{ id: ModalTab; label: string; icon: React.ReactNode }> = [
    { id: 'consent', label: 'Açık Rıza & AdMob', icon: <ShieldCheck className="h-3.5 w-3.5" /> },
    { id: 'kvkk', label: 'KVKK Metni', icon: <FileText className="h-3.5 w-3.5" /> },
    { id: 'privacy', label: 'Gizlilik Politikası', icon: <Lock className="h-3.5 w-3.5" /> },
    { id: 'sqlite', label: 'SQLite & Skorlar', icon: <Database className="h-3.5 w-3.5" /> },
    { id: 'playconsole', label: 'Play Console & Mobil', icon: <Smartphone className="h-3.5 w-3.5" /> },
  ];

  return (
    <NativeDialog open={open} onClose={onClose} ariaLabel="Grid Dash Yasal, SQLite ve Mobil Merkezi">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 border-b border-slate-800 px-4 py-3.5 sm:px-6">
        <div>
          <h2 className="font-display text-base font-bold text-white sm:text-lg">
            {isFirstLaunchOnboarding
              ? 'Grid Dash — KVKK Aydınlatma ve Açık Rıza Tercihleri'
              : 'Gizlilik, SQLite & Play Console Merkezi'}
          </h2>
          <p className="text-xs text-slate-400">
            Sürüm {LEGAL_VERSION} · Çevrimdışı Yerel SQLite + Google AdMob Uyumlu
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Kapat"
          className="rounded-lg border border-slate-700/80 bg-slate-800/70 p-1.5 text-slate-300 transition hover:bg-slate-700 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-800/90 bg-slate-950/50 px-4 py-2.5 sm:px-6">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
              activeTab === tab.id
                ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/50'
                : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
            }`}
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>

      {/* Scrollable Body */}
      <div className="modal-scroll-body flex-1 overflow-y-auto px-4 py-4 sm:px-6">
        {/* TAB 1: CONSENT & ADMOB PERSONALIZATION */}
        {activeTab === 'consent' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3.5">
              <h3 className="font-display text-sm font-bold text-emerald-300">
                {ACIK_RIZA_METNI.title}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">
                {ACIK_RIZA_METNI.summary}
              </p>
            </div>

            <div className="space-y-2.5">
              {ACIK_RIZA_METNI.checkboxes.map((item) => {
                const checked =
                  item.id === 'kvkk'
                    ? kvkkChecked
                    : item.id === 'telemetry'
                      ? telemetryChecked
                      : personalizationChecked;

                const onToggle = () => {
                  if (item.id === 'kvkk') setKvkkChecked((v) => !v);
                  if (item.id === 'telemetry') setTelemetryChecked((v) => !v);
                  if (item.id === 'personalization') setPersonalizationChecked((v) => !v);
                };

                const displayLabel =
                  item.id === 'personalization'
                    ? 'Kişiselleştirilmiş Reklamlar (Google AdMob) ve Oyun Tercihleri'
                    : item.label;

                return (
                  <label
                    key={item.id}
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition ${
                      checked
                        ? 'border-emerald-500/45 bg-slate-900/90'
                        : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={onToggle}
                      className="mt-0.5 h-4 w-4 rounded border-slate-600 bg-slate-900 text-emerald-500 focus:ring-emerald-500"
                    />
                    <div className="flex-1 text-xs">
                      <div className="flex flex-wrap items-center gap-2 font-semibold text-white">
                        <span>{displayLabel}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            item.required
                              ? 'bg-rose-500/20 text-rose-300'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {item.required ? 'Zorunlu' : 'İsteğe Bağlı'}
                        </span>
                      </div>
                      <p className="mt-1 leading-relaxed text-slate-400">{item.description}</p>

                      {item.id === 'personalization' && (
                        <div className="mt-2 inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-700/70 bg-slate-950/90 px-2.5 py-1 text-[11px]">
                          <Tv className="h-3.5 w-3.5 text-cyan-400" />
                          <span className="text-slate-300">AdMob İsteği:</span>
                          <code className="font-mono-code font-semibold text-cyan-300">
                            {checked && kvkkChecked
                              ? 'requestNonPersonalizedAdsOnly: false (Kişiselleştirilmiş)'
                              : 'requestNonPersonalizedAdsOnly: true (Kişiselleştirilmemiş / NPA)'}
                          </code>
                        </div>
                      )}
                    </div>
                  </label>
                );
              })}
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs leading-relaxed text-slate-400">
              {ACIK_RIZA_METNI.withdrawalNotice}
            </div>

            {consentMessage && (
              <div className="rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3.5 py-2.5 text-xs font-medium text-cyan-200">
                {consentMessage}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleSaveConsent}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 px-4 py-2 text-xs font-bold text-slate-950 shadow-lg transition hover:brightness-110"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Tercihleri Onayla ve Kaydet
                </button>
                <button
                  type="button"
                  onClick={handleWithdrawOptionalConsents}
                  className="rounded-xl border border-slate-700 bg-slate-800/80 px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-700"
                >
                  İsteğe Bağlı Rızaları Geri Çek
                </button>
              </div>

              <button
                type="button"
                onClick={handleWipeAllData}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                  confirmWipeStep
                    ? 'border-rose-400 bg-rose-600 text-white hover:bg-rose-500'
                    : 'border-rose-500/40 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25'
                }`}
              >
                <Trash2 className="h-3.5 w-3.5" />
                {confirmWipeStep
                  ? 'Emin misiniz? Tüm Verileri Sil!'
                  : 'Tüm Verilerimi Sil'}
              </button>
            </div>
          </div>
        )}

        {/* TAB 2: KVKK AYDINLATMA METNI */}
        {activeTab === 'kvkk' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <div>
                <h3 className="font-display text-sm font-bold text-white">
                  {KVKK_AYDINLATMA_METNI.title}
                </h3>
                <p className="text-[11px] text-slate-400">
                  Güncelleme: {KVKK_AYDINLATMA_METNI.updatedAt} · Sürüm {LEGAL_VERSION}
                </p>
              </div>
              <div className="flex gap-2">
                <a
                  href="/kvkk.html"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-[11px] font-semibold text-cyan-300 hover:bg-slate-700"
                >
                  kvkk.html <ExternalLink className="h-3 w-3" />
                </a>
                <a
                  href="/account-data-deletion.html"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-[11px] font-semibold text-rose-300 hover:bg-slate-700"
                >
                  Veri Silme <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>

            <div className="space-y-3">
              {KVKK_AYDINLATMA_METNI.sections.map((sec) => (
                <section
                  key={sec.heading}
                  className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5"
                >
                  <h4 className="text-xs font-bold text-emerald-300">{sec.heading}</h4>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{sec.body}</p>
                </section>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: PRIVACY POLICY (TR/EN) */}
        {activeTab === 'privacy' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <div>
                <h3 className="font-display text-sm font-bold text-white">
                  {GIZLILIK_POLITIKASI.title}
                </h3>
                <p className="text-[11px] text-slate-400">
                  Güncelleme: {GIZLILIK_POLITIKASI.updatedAt}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex rounded-lg border border-slate-700 bg-slate-950 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setPrivacyLang('tr')}
                    className={`rounded-md px-2.5 py-1 font-semibold ${
                      privacyLang === 'tr' ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400'
                    }`}
                  >
                    Türkçe
                  </button>
                  <button
                    type="button"
                    onClick={() => setPrivacyLang('en')}
                    className={`rounded-md px-2.5 py-1 font-semibold ${
                      privacyLang === 'en' ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400'
                    }`}
                  >
                    English
                  </button>
                </div>
                <a
                  href="/privacy-policy.html"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-[11px] font-semibold text-cyan-300 hover:bg-slate-700"
                >
                  privacy-policy.html <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>

            <div className="space-y-3">
              {(privacyLang === 'tr'
                ? GIZLILIK_POLITIKASI.trSections
                : GIZLILIK_POLITIKASI.enSections
              ).map((sec) => (
                <section
                  key={sec.heading}
                  className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5"
                >
                  <h4 className="text-xs font-bold text-cyan-300">{sec.heading}</h4>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{sec.body}</p>
                </section>
              ))}
            </div>
          </div>
        )}

        {/* TAB 4: SQLITE LIVE CONSOLE & LEADERBOARD */}
        {activeTab === 'sqlite' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5">
                <div className="text-[10px] uppercase text-slate-400">Toplam Oyun</div>
                <div className="font-display text-lg font-bold text-white">
                  {aggregateStats.totalGames}
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5">
                <div className="text-[10px] uppercase text-slate-400">En Yüksek Skor</div>
                <div className="font-display text-lg font-bold text-emerald-300">
                  {aggregateStats.bestScore}
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5">
                <div className="text-[10px] uppercase text-slate-400">Temizlenen Satır</div>
                <div className="font-display text-lg font-bold text-cyan-300">
                  {aggregateStats.totalLinesCleared}
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5">
                <div className="text-[10px] uppercase text-slate-400">Maks Kombo</div>
                <div className="font-display text-lg font-bold text-amber-300">
                  x{Math.max(1, aggregateStats.highestCombo)}
                </div>
              </div>
            </div>

            {/* Leaderboard */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
              <h4 className="mb-2 text-xs font-bold text-white">
                Yerel SQLite Liderlik Tablosu (`leaderboard`)
              </h4>
              {leaderboard.length === 0 ? (
                <p className="text-xs text-slate-400">
                  Henüz kayıtlı oyun yok. Bir oyun tamamladığınızda skor otomatik olarak SQLite tablosuna işlenir.
                </p>
              ) : (
                <div className="leaderboard-scroll max-h-40 overflow-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-800 text-[11px] text-slate-400">
                      <tr>
                        <th className="py-1.5 pr-2">#</th>
                        <th className="py-1.5 pr-2">Mod</th>
                        <th className="py-1.5 pr-2">Skor</th>
                        <th className="py-1.5 pr-2">Kombo</th>
                        <th className="py-1.5 pr-2">Satır</th>
                        <th className="py-1.5">Seviye</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {leaderboard.map((row, idx) => (
                        <tr key={row.id} className="text-slate-200">
                          <td className="py-1.5 pr-2 font-semibold text-slate-400">{idx + 1}</td>
                          <td className="py-1.5 pr-2">
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                row.mode === 'adventure'
                                  ? 'bg-violet-500/20 text-violet-300'
                                  : 'bg-emerald-500/20 text-emerald-300'
                              }`}
                            >
                              {row.mode === 'adventure' ? 'Macera' : 'Klasik'}
                            </span>
                          </td>
                          <td className="py-1.5 pr-2 font-bold text-amber-300">{row.score}</td>
                          <td className="py-1.5 pr-2">x{Math.max(1, row.max_combo)}</td>
                          <td className="py-1.5 pr-2">{row.lines_cleared}</td>
                          <td className="py-1.5">{row.level_reached}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Interactive Read-only SQL Runner */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-cyan-300">
                <Terminal className="h-3.5 w-3.5" />
                Salt-Okunur SQL Sorgu Konsolu (`SELECT`)
              </div>
              <div className="mb-2 flex flex-wrap gap-1.5">
                {PRESET_QUERIES.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => handleExecuteSql(q)}
                    className="font-mono-code rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-[10px] text-slate-300 hover:border-cyan-500/50 hover:text-cyan-300"
                  >
                    {q.replace('SELECT * FROM ', '')}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={sqlInput}
                  onChange={(e) => setSqlInput(e.target.value)}
                  className="font-mono-code flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
                  placeholder="SELECT * FROM leaderboard ORDER BY score DESC LIMIT 10"
                />
                <button
                  type="button"
                  onClick={() => handleExecuteSql()}
                  className="inline-flex items-center gap-1 rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-cyan-400"
                >
                  <Play className="h-3.5 w-3.5" />
                  Çalıştır
                </button>
              </div>

              {sqlResult?.error && (
                <p className="mt-2 text-xs text-rose-400">{sqlResult.error}</p>
              )}

              {sqlResult && !sqlResult.error && (
                <div className="mt-2.5">
                  <div className="mb-1 text-[11px] text-slate-400">
                    {sqlResult.rowCount} satır döndü ({sqlResult.durationMs} ms)
                  </div>
                  <div className="sql-log-scroll max-h-36 overflow-auto rounded-lg border border-slate-800 bg-slate-900/90 p-2">
                    <pre className="font-mono-code text-[11px] text-emerald-300">
                      {JSON.stringify(sqlResult.rows, null, 2)}
                    </pre>
                  </div>
                </div>
              )}
            </div>

            {/* Live SQL Execution Logs */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
              <div className="mb-2 flex items-center justify-between">
                <h4 className="text-xs font-bold text-slate-200">
                  Canlı SQL İşlem Günlüğü ({sqlLogs.length})
                </h4>
                <button
                  type="button"
                  onClick={refreshSqliteViews}
                  className="text-[11px] font-semibold text-cyan-400 hover:text-cyan-300"
                >
                  Yenile
                </button>
              </div>
              <div className="sql-log-scroll max-h-36 space-y-1.5 overflow-y-auto pr-1">
                {sqlLogs.map((log) => (
                  <div
                    key={log.id}
                    className="font-mono-code rounded-lg border border-slate-800/80 bg-slate-900/70 px-2.5 py-1.5 text-[10px]"
                  >
                    <div className="flex items-center justify-between text-slate-400">
                      <span>#{log.id} · {new Date(log.timestamp).toLocaleTimeString('tr-TR')}</span>
                      <span>
                        {log.rowsAffected} satır · {log.durationMs} ms
                      </span>
                    </div>
                    <div className="mt-0.5 break-all text-cyan-300">{log.sql}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: PLAY CONSOLE, ADMOB & REACT NATIVE BRIDGE */}
        {activeTab === 'playconsole' && (
          <div className="space-y-4">
            {/* AdMob Monetization Card (NO active subscriptions) */}
            <div className="rounded-xl border border-cyan-500/35 bg-gradient-to-br from-cyan-500/10 to-slate-900 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-sm font-bold text-cyan-300">
                  AdMob Bağlantı & Gelecek Abonelik Altyapısı Hazır
                </h3>
                <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
                  Yalnızca Google AdMob (Ücretsiz Model)
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                Uygulamada şu an <strong>hiçbir aktif ücretli abonelik veya üyelik satışı bulunmamaktadır</strong> (`subscriptionsEnabled: {String(MONETIZATION_CONFIG.subscriptionsEnabled)}`). Gelir modeli yalnızca Google AdMob banner, oyun arası geçiş (interstitial) ve ödüllü (rewarded) reklamlara dayanır; gelecek sürümler için abonelik/reklamsız kanca arayüzü (`SubscriptionFutureHook`) altyapıda hazırdır (`futureSubscriptionHooksReady: {String(MONETIZATION_CONFIG.futureSubscriptionHooksReady)}`).
              </p>

              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <div className="rounded-lg border border-slate-800 bg-slate-950/75 p-2.5 text-[11px]">
                  <div className="font-semibold text-slate-300">Aktif KVKK AdMob Modu</div>
                  <div className="mt-1 font-mono-code text-amber-300">
                    {personalizedActive
                      ? 'Kişiselleştirilmiş (NPA: false)'
                      : 'Kişiselleştirilmemiş (NPA: true)'}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-950/75 p-2.5 text-[11px]">
                  <div className="font-semibold text-slate-300">Geçiş Reklamı Sıklık Sınırı</div>
                  <div className="mt-1 font-mono-code text-cyan-300">
                    Her {MONETIZATION_CONFIG.interstitialEveryNGames} oyunda 1 (oyun arası)
                  </div>
                </div>
              </div>

              <div className="mt-2.5 rounded-lg border border-slate-800 bg-slate-950/80 p-2.5 text-[10px] font-mono-code text-slate-400">
                <div>Banner Test ID: {ADMOB_TEST_IDS.banner}</div>
                <div>Interstitial Test ID: {ADMOB_TEST_IDS.interstitial}</div>
                <div>Rewarded Test ID: {ADMOB_TEST_IDS.rewarded}</div>
              </div>
            </div>

            {/* Play Console Readiness */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
              <h4 className="text-xs font-bold text-white">
                Google Play Console Uyumluluk Kontrol Listesi
              </h4>
              <ul className="mt-2 space-y-1.5 text-xs text-slate-300">
                <li>• Android Paket Kimliği: <code className="font-mono-code text-emerald-300">com.griddash.blockpuzzle</code> · Target SDK 35</li>
                <li>• İzinler: Yalnızca <code className="font-mono-code text-cyan-300">VIBRATE</code>, <code className="font-mono-code text-cyan-300">INTERNET</code>, <code className="font-mono-code text-cyan-300">ACCESS_NETWORK_STATE</code>, <code className="font-mono-code text-cyan-300">AD_ID</code> (Kamera/Mikrofon/Konum/Depolama engelli)</li>
                <li>• KVKK İlk Açılış Onay Kapısı & Anlık "Tüm Verilerimi Sil" desteği aktif</li>
                <li>• Bağımsız Play Console URL Sayfaları:</li>
              </ul>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <a
                  href="/privacy-policy.html"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-cyan-300 hover:bg-slate-800"
                >
                  /privacy-policy.html <ExternalLink className="h-3 w-3" />
                </a>
                <a
                  href="/kvkk.html"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-slate-800"
                >
                  /kvkk.html <ExternalLink className="h-3 w-3" />
                </a>
                <a
                  href="/account-data-deletion.html"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-rose-300 hover:bg-slate-800"
                >
                  /account-data-deletion.html <ExternalLink className="h-3 w-3" />
                </a>
                <a
                  href="/app-ads.txt"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-amber-300 hover:bg-slate-800"
                >
                  /app-ads.txt <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>

            {/* React Native Bridge Overview */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
              <h4 className="text-xs font-bold text-violet-300">
                React Native & expo-sqlite Android Sürümü (`mobile/App.tsx`)
              </h4>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                Android Play Store paketi `mobile/` klasöründe Expo + React Native + `expo-sqlite` (`griddash.db`) mimarisi ile yer alır. EAS production profili `mobile/eas.json` üzerinden Play Console’un zorunlu kıldığı `.aab` (Android App Bundle) çıktısını üretir ve AdMob + KVKK tercihlerini yerel veritabanıyla senkronize tutar.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between border-t border-slate-800 bg-slate-950/60 px-4 py-3 sm:px-6">
        <span className="text-[11px] text-slate-400">
          {consent?.kvkkAccepted
            ? `KVKK Onaylı (${consent.consentTimestamp ? new Date(consent.consentTimestamp).toLocaleDateString('tr-TR') : 'Aktif'})`
            : 'KVKK Onayı Bekleniyor'}
        </span>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
        >
          Kapat
        </button>
      </div>
    </NativeDialog>
  );
};

interface AdMobSimulationDialogProps {
  open: boolean;
  mode: 'rewarded' | 'interstitial';
  rewardType?: AdMobRewardType;
  personalized: boolean;
  onCancel: () => void;
  onComplete: () => void;
}

const REWARD_LABELS: Record<AdMobRewardType, string> = {
  bomb: '+1 Bomba (3x3 Patlayıcı)',
  rotate: '+1 Döndür (90° Çevirme)',
  refresh: '+1 Yenile (Yeni 3 Parça)',
  continue: 'Devam Et (Merkez 3x3 Temizle & Devam)',
};

export const AdMobSimulationDialog: React.FC<AdMobSimulationDialogProps> = ({
  open,
  mode,
  rewardType = 'bomb',
  personalized,
  onCancel,
  onComplete,
}) => {
  const totalSeconds = mode === 'rewarded' ? 3 : 2;
  const [secondsLeft, setSecondsLeft] = useState<number>(totalSeconds);

  useEffect(() => {
    if (!open) return;
    setSecondsLeft(totalSeconds);
    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [open, totalSeconds]);

  const completed = secondsLeft === 0;
  const progressPct = Math.round(((totalSeconds - secondsLeft) / totalSeconds) * 100);
  const adUnitId =
    mode === 'rewarded' ? ADMOB_TEST_IDS.rewarded : ADMOB_TEST_IDS.interstitial;

  const handleClaimOrClose = async () => {
    if (!completed) return;
    if (mode === 'rewarded') {
      await adMobService.requestRewardedAd(rewardType);
    } else {
      await adMobService.requestInterstitialAd();
    }
    onComplete();
  };

  return (
    <NativeDialog
      open={open}
      onClose={onCancel}
      ariaLabel="Google AdMob Test Reklam Önizlemesi"
      className="max-w-md"
    >
      <div className="border-b border-slate-800 px-5 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
            <Tv className="h-3.5 w-3.5" />
            Google AdMob Test Reklamı
          </span>
          <span className="font-mono-code text-[11px] text-slate-400">
            {personalized ? 'Kişiselleştirilmiş' : 'NPA (Kişiselleştirilmemiş)'}
          </span>
        </div>
        <h3 className="font-display mt-2 text-base font-bold text-white">
          {mode === 'rewarded'
            ? `Ödüllü Video: ${REWARD_LABELS[rewardType]}`
            : 'Oyun Arası Geçiş Reklamı'}
        </h3>
      </div>

      <div className="space-y-4 p-5">
        <div className="relative overflow-hidden rounded-2xl border border-slate-700/80 bg-gradient-to-br from-indigo-950 via-slate-900 to-emerald-950 p-5 text-center shadow-inner">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
            {mode === 'rewarded' ? 'Rewarded Ad Preview' : 'Interstitial Ad Preview'}
          </div>
          <div className="font-display mt-2 text-xl font-extrabold text-white">
            Grid Dash × Google AdMob
          </div>
          <p className="mt-1.5 text-xs text-slate-300">
            {completed
              ? mode === 'rewarded'
                ? 'Ödülünüz hazır! Almak için aşağıdaki butona tıklayın.'
                : 'Reklam tamamlandı. Oyuna dönebilirsiniz.'
              : `Lütfen bekleyin... ${secondsLeft} saniye kaldı`}
          </p>

          <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400 transition-all duration-700"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <div className="font-mono-code mt-3 text-[10px] text-slate-400">
            Ad Unit: {adUnitId}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-700"
          >
            {mode === 'rewarded' ? 'Vazgeç' : 'Atla'}
          </button>
          <button
            type="button"
            disabled={!completed}
            onClick={handleClaimOrClose}
            className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
              completed
                ? 'bg-gradient-to-r from-emerald-400 to-cyan-400 text-slate-950 shadow-lg hover:brightness-110'
                : 'cursor-not-allowed bg-slate-800 text-slate-500'
            }`}
          >
            {completed
              ? mode === 'rewarded'
                ? 'Ödülü Al ve Devam Et'
                : 'Oyuna Dön'
              : `Bekleniyor (${secondsLeft}s)`}
          </button>
        </div>
      </div>
    </NativeDialog>
  );
};
