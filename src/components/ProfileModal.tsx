import React, { useState } from 'react';
import {
  BarChart3,
  Camera,
  Check,
  Cloud,
  Database,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Globe,
  HelpCircle,
  Lock,
  LogOut,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Trophy,
  User,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  LANGUAGE_OPTIONS,
  type AppLanguage,
  type FullUiTranslations,
} from '../i18n/translations';
import type {
  FirebaseUserSummary,
  GlobalLeaderboardEntry,
} from '../services/firebaseService';
import type { AggregateStats, ConsentPreferences, LeaderboardRow } from '../types/game';
import { AVATAR_PRESETS } from '../utils/storage';
import { NativeDialog, type ModalTab } from './LegalAndMobileModal';

interface ProfileModalProps {
  open: boolean;
  onClose: () => void;
  t: FullUiTranslations;
  language: AppLanguage;
  onChangeLanguage: (lang: AppLanguage) => void;
  playerName: string;
  playerUsername: string;
  playerAvatar: string | null;
  playerAvatarPreset: string;
  editingName: boolean;
  setEditingName: (val: boolean) => void;
  nameDraft: string;
  setNameDraft: (val: string) => void;
  usernameDraft: string;
  setUsernameDraft: (val: string) => void;
  accountEditorOpen: boolean;
  setAccountEditorOpen: React.Dispatch<React.SetStateAction<boolean>>;
  accountSavedNotice: string | null;
  avatarInputRef: React.RefObject<HTMLInputElement | null>;
  onAvatarFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onRemoveAvatar: () => void;
  onSelectAvatarPreset: (preset: string) => void;
  onSavePlayerName: () => void;
  onSaveAccountDetails: () => void;
  careerStats: AggregateStats;
  profileXp: number;
  profileRank: { label: string; nextAt: number; prevAt: number };
  profileProgressPct: number;
  leaderboardTop: LeaderboardRow[];
  globalLeaderboard: GlobalLeaderboardEntry[];
  globalLeaderboardLoading: boolean;
  onRefreshGlobalLeaderboard: () => void;
  consent: ConsentPreferences | null;
  personalizedAds: boolean;
  muted: boolean;
  onToggleMuted: () => void;
  confirmProfileReset: boolean;
  onInlineProfileReset: () => void;
  onOpenLegalModal: (tab: ModalTab) => void;
  onOpenTutorial: () => void;
  firebaseConfigured: boolean;
  firebaseUser: FirebaseUserSummary | null;
  cloudBusy: boolean;
  cloudNotice: string | null;
  onCloudSignIn: (email: string, password: string) => Promise<void>;
  onCloudSignUp: (email: string, password: string) => Promise<void>;
  onCloudGuestSignIn: () => Promise<void>;
  onCloudSignOut: () => Promise<void>;
  onCloudSyncNow: () => Promise<void>;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  open,
  onClose,
  t,
  language,
  onChangeLanguage,
  playerName,
  playerUsername,
  playerAvatar,
  playerAvatarPreset,
  editingName,
  setEditingName,
  nameDraft,
  setNameDraft,
  usernameDraft,
  setUsernameDraft,
  accountEditorOpen,
  setAccountEditorOpen,
  accountSavedNotice,
  avatarInputRef,
  onAvatarFileChange,
  onRemoveAvatar,
  onSelectAvatarPreset,
  onSavePlayerName,
  onSaveAccountDetails,
  careerStats,
  profileXp,
  profileRank,
  profileProgressPct,
  leaderboardTop,
  globalLeaderboard,
  globalLeaderboardLoading,
  onRefreshGlobalLeaderboard,
  consent,
  personalizedAds,
  muted,
  onToggleMuted,
  confirmProfileReset,
  onInlineProfileReset,
  onOpenLegalModal,
  onOpenTutorial,
  firebaseConfigured,
  firebaseUser,
  cloudBusy,
  cloudNotice,
  onCloudSignIn,
  onCloudSignUp,
  onCloudGuestSignIn,
  onCloudSignOut,
  onCloudSyncNow,
}) => {
  const [cloudMode, setCloudMode] = useState<'signin' | 'signup'>('signin');
  const [cloudEmail, setCloudEmail] = useState('');
  const [cloudPassword, setCloudPassword] = useState('');
  const [showCloudPassword, setShowCloudPassword] = useState(false);
  const [scoreView, setScoreView] = useState<'local' | 'global'>('local');

  const handleCloudSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const pwd = cloudPassword;
    setCloudPassword('');
    if (!cloudEmail.trim() || pwd.length < 6) return;
    if (cloudMode === 'signup') {
      await onCloudSignUp(cloudEmail.trim(), pwd);
    } else {
      await onCloudSignIn(cloudEmail.trim(), pwd);
    }
  };

  return (
    <NativeDialog
      open={open}
      onClose={onClose}
      ariaLabel={t.profileModalTitle}
      className="max-w-md rounded-[32px]"
    >
      <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-cyan-400/15 text-cyan-300 ring-1 ring-cyan-400/30">
            <User className="h-3.5 w-3.5" />
          </span>
          <h1 className="font-display text-sm font-bold text-white">{t.profileModalTitle}</h1>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] px-2.5 py-1 text-[10px] font-bold text-cyan-300 ring-1 ring-white/10">
            <Globe className="h-3 w-3" />
            {LANGUAGE_OPTIONS.find((opt) => opt.code === language)?.flag}{' '}
            {LANGUAGE_OPTIONS.find((opt) => opt.code === language)?.short}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.closeAria}
            className="rounded-full bg-white/[0.05] p-1.5 text-slate-300 transition hover:bg-white/15 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <aside className="telemetry-panel modal-scroll-body space-y-3.5 overflow-y-auto p-4 text-start">
        {/* 1. Player Photo Frame, Username & Rank Card */}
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
              <span className="absolute -bottom-0.5 end-[-2px] flex h-6 w-6 items-center justify-center rounded-full bg-cyan-400 text-slate-950 shadow-md ring-2 ring-slate-950 transition group-hover:bg-emerald-400">
                <Camera className="h-3 w-3" />
              </span>
            </button>

            <input
              ref={avatarInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              aria-label={t.selectPhotoAria}
              onChange={onAvatarFileChange}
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
                      if (e.key === 'Enter') onSavePlayerName();
                    }}
                    aria-label={t.displayNameLabel}
                    className="w-full rounded-full border border-cyan-400/50 bg-slate-950/90 px-3 py-1 text-xs font-bold text-white outline-none"
                  />
                  <button
                    type="button"
                    onClick={onSavePlayerName}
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
                    firebaseUser
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-slate-800/80 text-slate-300'
                  }`}
                >
                  <Cloud className="h-2.5 w-2.5" />
                  {firebaseUser
                    ? firebaseUser.isAnonymous
                      ? t.cloudStatusGuest
                      : t.cloudStatusConnected
                    : t.cloudStatusOffline}
                </span>
              </div>
            </div>
          </div>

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
                onClick={onRemoveAvatar}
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
                setAccountEditorOpen((v) => !v);
              }}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold ring-1 transition ${
                accountEditorOpen
                  ? 'bg-violet-500/25 text-violet-100 ring-violet-400/45'
                  : 'bg-white/[0.06] text-slate-200 ring-white/10 hover:bg-white/10'
              }`}
            >
              <Edit3 className="h-3.5 w-3.5" />
              {t.profileInfoBtn}
            </button>
          </div>

          {accountSavedNotice && (
            <div className="mt-2.5 rounded-full bg-emerald-500/15 px-3 py-1.5 text-center text-[11px] font-semibold text-emerald-200 ring-1 ring-emerald-400/30">
              {accountSavedNotice}
            </div>
          )}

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
                      onClick={() => onSelectAvatarPreset(preset)}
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
                  <span className="me-1 text-xs font-bold text-cyan-300">@</span>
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

              <p className="text-[10px] leading-relaxed text-slate-400">{t.localProfileNotice}</p>

              <button
                type="button"
                onClick={onSaveAccountDetails}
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

        {/* 1.2 Firebase Cloud Auth & Firestore Sync Card */}
        <div className="glass-arcade rounded-[28px] p-4">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Cloud className="h-4 w-4 text-emerald-300" />
              <h2 className="font-display text-xs font-bold uppercase tracking-wider text-slate-200">
                {t.cloudAccountTitle}
              </h2>
            </div>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                !firebaseConfigured
                  ? 'bg-slate-800 text-slate-300'
                  : firebaseUser
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-cyan-500/15 text-cyan-200'
              }`}
            >
              {!firebaseConfigured
                ? t.cloudStatusUnconfigured
                : firebaseUser
                  ? firebaseUser.isAnonymous
                    ? t.cloudStatusGuest
                    : t.cloudStatusConnected
                  : t.cloudStatusOffline}
            </span>
          </div>

          {cloudNotice && (
            <div className="mb-2.5 rounded-2xl bg-cyan-500/15 px-3 py-1.5 text-[11px] font-semibold text-cyan-100 ring-1 ring-cyan-400/30">
              {cloudNotice}
            </div>
          )}

          {firebaseUser ? (
            <div className="space-y-2">
              <div className="rounded-2xl bg-slate-950/55 px-3 py-2 text-xs text-slate-200 ring-1 ring-white/[0.06]">
                {firebaseUser.email || `UID: ${firebaseUser.uid.slice(0, 10)}…`}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={cloudBusy}
                  onClick={() => void onCloudSyncNow()}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-2 text-[11px] font-bold text-emerald-200 ring-1 ring-emerald-400/35 transition hover:bg-emerald-500/30 disabled:opacity-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {t.cloudSyncNowBtn}
                </button>
                <button
                  type="button"
                  disabled={cloudBusy}
                  onClick={() => void onCloudSignOut()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full bg-rose-500/15 px-3 py-2 text-[11px] font-bold text-rose-200 ring-1 ring-rose-400/30 transition hover:bg-rose-500/25 disabled:opacity-50"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  {t.cloudSignOutBtn}
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={(e) => void handleCloudSubmit(e)} className="space-y-2.5">
              <div className="grid grid-cols-2 gap-1.5 rounded-full bg-slate-950/60 p-1 ring-1 ring-white/[0.06]">
                <button
                  type="button"
                  onClick={() => setCloudMode('signin')}
                  className={`rounded-full py-1.5 text-[11px] font-bold transition ${
                    cloudMode === 'signin'
                      ? 'bg-cyan-400 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {t.cloudSignInTab}
                </button>
                <button
                  type="button"
                  onClick={() => setCloudMode('signup')}
                  className={`rounded-full py-1.5 text-[11px] font-bold transition ${
                    cloudMode === 'signup'
                      ? 'bg-emerald-400 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {t.cloudSignUpTab}
                </button>
              </div>

              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {t.emailLabel}
                </label>
                <input
                  type="email"
                  autoComplete="email"
                  value={cloudEmail}
                  onChange={(e) => setCloudEmail(e.target.value)}
                  placeholder={t.emailPlaceholder}
                  className="w-full rounded-full border border-white/15 bg-slate-900/90 px-3.5 py-2 text-xs font-semibold text-white outline-none focus:border-cyan-400"
                />
              </div>

              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {t.passwordLabel}
                </label>
                <div className="flex items-center rounded-full border border-white/15 bg-slate-900/90 px-3.5 py-2 focus-within:border-cyan-400">
                  <input
                    type={showCloudPassword ? 'text' : 'password'}
                    autoComplete={cloudMode === 'signup' ? 'new-password' : 'current-password'}
                    minLength={6}
                    value={cloudPassword}
                    onChange={(e) => setCloudPassword(e.target.value)}
                    placeholder="••••••"
                    className="w-full bg-transparent text-xs font-semibold text-white outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCloudPassword((v) => !v)}
                    aria-label={showCloudPassword ? t.hidePasswordAria : t.showPasswordAria}
                    className="ms-2 text-slate-400 transition hover:text-white"
                  >
                    {showCloudPassword ? (
                      <EyeOff className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <button
                  type="submit"
                  disabled={!firebaseConfigured || cloudBusy || !cloudEmail.trim() || cloudPassword.length < 6}
                  className="w-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400 px-4 py-2 text-xs font-extrabold text-slate-950 shadow-md transition hover:brightness-110 disabled:opacity-45"
                >
                  {cloudMode === 'signup' ? t.cloudSignUpBtn : t.cloudSignInBtn}
                </button>
                <button
                  type="button"
                  disabled={!firebaseConfigured || cloudBusy}
                  onClick={() => void onCloudGuestSignIn()}
                  className="w-full rounded-full bg-white/[0.06] px-4 py-2 text-[11px] font-bold text-slate-200 ring-1 ring-white/10 transition hover:bg-white/10 disabled:opacity-45"
                >
                  {t.cloudGuestBtn}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* 1.5 Multi-Language Selector inside Profile (12 languages) */}
        <div className="glass-arcade rounded-[28px] p-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Globe className="h-4 w-4 text-cyan-300" />
              <h2 className="font-display text-xs font-bold uppercase tracking-wider text-slate-200">
                {t.languageTitle}
              </h2>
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
                  onClick={() => onChangeLanguage(opt.code)}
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

        {/* 2. Real Vue 3 Live Game Analytics Widget (always stays mounted in DOM for live telemetry) */}
        <div id="vue-stats-mount" />

        {/* 3. Arcade Leaderboard (Local SQLite + Global Cloud Firestore) */}
        <div className="glass-arcade rounded-[28px] p-4">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Trophy className="h-4 w-4 text-amber-300" />
              <h2 className="font-display text-xs font-bold uppercase tracking-wider text-slate-200">
                {t.topScoresTitle}
              </h2>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setScoreView('local')}
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold transition ${
                  scoreView === 'local'
                    ? 'bg-cyan-400 text-slate-950'
                    : 'bg-white/[0.06] text-slate-300 hover:bg-white/10'
                }`}
              >
                {t.localScoresTab}
              </button>
              <button
                type="button"
                onClick={() => {
                  setScoreView('global');
                  onRefreshGlobalLeaderboard();
                }}
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold transition ${
                  scoreView === 'global'
                    ? 'bg-emerald-400 text-slate-950'
                    : 'bg-white/[0.06] text-slate-300 hover:bg-white/10'
                }`}
              >
                {t.globalScoresTab}
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenLegalModal('sqlite');
                }}
                className="rounded-full bg-white/[0.06] px-2.5 py-0.5 text-[10px] font-semibold text-cyan-300 transition hover:bg-white/10 hover:text-cyan-200"
              >
                {t.viewAll}
              </button>
            </div>
          </div>

          {scoreView === 'local' ? (
            leaderboardTop.length === 0 ? (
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
            )
          ) : globalLeaderboardLoading ? (
            <p className="rounded-[22px] bg-slate-950/45 p-3 text-xs text-slate-300 ring-1 ring-white/[0.05]">
              {t.waitingLabel}...
            </p>
          ) : globalLeaderboard.length === 0 ? (
            <p className="rounded-[22px] bg-slate-950/45 p-3 text-xs leading-relaxed text-slate-400 ring-1 ring-white/[0.05]">
              {t.globalScoresEmpty}
            </p>
          ) : (
            <div className="space-y-1.5">
              {globalLeaderboard.map((row, idx) => (
                <div
                  key={row.id}
                  className="flex items-center justify-between rounded-[22px] bg-slate-950/45 px-3.5 py-2 text-xs ring-1 ring-white/[0.05]"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="font-display flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-400/15 text-[11px] font-extrabold text-amber-300">
                      {idx + 1}
                    </span>
                    <span aria-hidden="true">{row.avatarPreset}</span>
                    <span className="truncate font-semibold text-white">{row.displayName}</span>
                    <span className="shrink-0 rounded-full bg-white/[0.06] px-2 py-0.5 text-[9px] font-bold text-cyan-200">
                      {row.mode === 'adventure' ? `${t.levelPrefix} ${row.levelReached}` : t.classic}
                    </span>
                  </div>
                  <span className="font-display tabular-nums shrink-0 font-bold text-amber-300">
                    {row.score}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 4. Yasal Metinler, KVKK & Gizlilik */}
        <div className="glass-arcade rounded-[28px] p-4">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {consent?.kvkkAccepted ? (
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
              ) : (
                <ShieldAlert className="h-4 w-4 text-amber-400" />
              )}
              <h2 className="font-display text-xs font-bold uppercase tracking-wider text-slate-200">
                {t.legalSectionTitle}
              </h2>
            </div>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                !consent?.kvkkAccepted
                  ? 'bg-amber-400/20 text-amber-300'
                  : personalizedAds
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-cyan-500/20 text-cyan-300'
              }`}
            >
              {!consent?.kvkkAccepted
                ? t.statusPending
                : personalizedAds
                  ? t.statusPersonalized
                  : t.statusStandard}
            </span>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenLegalModal('consent');
              }}
              className="flex w-full items-center justify-between gap-2 rounded-[22px] bg-slate-950/55 px-3.5 py-2.5 text-start text-xs font-semibold text-slate-200 ring-1 ring-white/[0.06] transition hover:bg-white/[0.08]"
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
                  onClose();
                  onOpenLegalModal('kvkk');
                }}
                className="flex flex-1 items-center gap-2 text-start font-semibold text-slate-200 transition hover:text-emerald-300"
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
                  onClose();
                  onOpenLegalModal('privacy');
                }}
                className="flex flex-1 items-center gap-2 text-start font-semibold text-slate-200 transition hover:text-cyan-300"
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

        {/* 5. Settings, Tutorial, History & Data Wipe */}
        <div className="glass-arcade rounded-[28px] p-4">
          <div className="mb-3 flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-violet-300" />
            <h2 className="font-display text-xs font-bold uppercase tracking-wider text-slate-200">
              {t.settingsSectionTitle}
            </h2>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={onToggleMuted}
              className="flex w-full items-center justify-between gap-3 rounded-[22px] bg-slate-950/55 px-3.5 py-2.5 text-start ring-1 ring-white/[0.06] transition hover:bg-white/[0.08]"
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
                  <span className="block text-[10px] text-slate-400">{t.soundEffectsDesc}</span>
                </span>
              </span>
              <span
                className={`shrink-0 rounded-full px-3 py-1 text-[10px] font-extrabold ${
                  muted ? 'bg-rose-500/20 text-rose-200' : 'bg-emerald-400/20 text-emerald-300'
                }`}
              >
                {muted ? t.offLabel : t.onLabel}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenTutorial();
              }}
              className="flex w-full items-center justify-between gap-3 rounded-[22px] bg-slate-950/55 px-3.5 py-2.5 text-start ring-1 ring-white/[0.06] transition hover:bg-white/[0.08]"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-cyan-400/15 text-cyan-300">
                  <HelpCircle className="h-4 w-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-xs font-bold text-slate-100">{t.howToPlayTitle}</span>
                  <span className="block text-[10px] text-slate-400">{t.howToPlayDesc}</span>
                </span>
              </span>
              <span className="shrink-0 rounded-full bg-cyan-500/15 px-3 py-1 text-[10px] font-bold text-cyan-300">
                {t.openGuideBtn}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenLegalModal('sqlite');
              }}
              className="flex w-full items-center justify-between gap-3 rounded-[22px] bg-slate-950/55 px-3.5 py-2.5 text-start ring-1 ring-white/[0.06] transition hover:bg-white/[0.08]"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-400/15 text-amber-300">
                  <Database className="h-4 w-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-xs font-bold text-slate-100">
                    {t.matchHistoryTitle}
                  </span>
                  <span className="block text-[10px] text-slate-400">{t.matchHistoryDesc}</span>
                </span>
              </span>
              <span className="shrink-0 rounded-full bg-cyan-500/15 px-3 py-1 text-[10px] font-bold text-cyan-300">
                {t.historyBtn}
              </span>
            </button>

            <button
              type="button"
              onClick={onInlineProfileReset}
              className={`flex w-full items-center justify-between gap-3 rounded-[22px] px-3.5 py-2.5 text-start ring-1 transition ${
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
                  <span className="block text-[10px] text-slate-400">{t.resetDataDesc}</span>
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
  );
};
