# Grid Dash — DevOps, CI/CD & Final Release Audit Report

**Project:** Grid Dash — Blok Bulmaca (`com.griddash.blockpuzzle` / `grid-dash@1.0.0`)  
**Audit Date:** 2026-11-19  
**Release Status:** **ALL CODE, PARITY, PWA, TEST & PRE-FLIGHT CHECKS PASSED (15/15 UNIT+BUILD, 137/137 RELEASE-CHECK)**

---

## 1. Executive Verification Summary

| Check Suite / Command | Scope | Latest Observed Result | Notes & Currency |
| --- | --- | --- | --- |
| `node tests/verifyGame.mjs` (`npm test`) | 8×8 engine, Web SQLite (`adventure_state`, `OR`/`GROUP BY`), AdMob NPA, legal HTML/TS, PWA manifest/SW, root `tsc`, production `vite build` | **PASS (15/15, 0 failed)** | Ran after all edits; forced `NODE_ENV=production` during `vite build` so `dist/` outputs minified production chunks. |
| `node scripts/release-check.mjs` (`npm run release:check`) | Web + Vue 3 + Audio/Particles + SQLite (`adventure_state`, `telemetry`, `saved_session`) + AdMob + UMP + PWA + brand + mobile + `dist/` + root & mobile `tsc` | **PASS (137/137, 0 failed)** | `Root tsc`: 0 errors; `Mobile tsc`: 0 errors; `dist/` `679.57 KiB` (`695,879 B`). |
| Web & Mobile Feature Parity | Engine shapes/scoring/templates, mid-game session persistence, SQLite telemetry/profile/XP, Google UMP `AdsConsent`, PWA offline shell | **VERIFIED ON DISK & TYPECHECKED** | Web (`src/`) & Mobile (`mobile/`) aligned on 33 shapes, 10 Adventure templates, occupancy-weighted tray generation, line-clear scoring, +15/cell bomb points, mid-game resume, and audio/particles. |
| EAS `.aab` Cloud Build & Play Submit (`android-playstore-cd`) | Remote Expo EAS build & Play Console Internal Track | **CI-GATED (Not run locally)** | Configured in `.github/workflows/ci-cd-playstore.yml`, guarded by `EXPO_TOKEN` and `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` secrets. |

---

## 2. Completed Improvements & Parity Summary

1. **Web SQLite (`src/db/sqliteDb.ts`) & Mid-Game Resume (`src/App.tsx`):**
   - Added `adventure_state` table (`getAdventureState()`, `saveAdventureProgress()`) and cleared `griddash_active_session_v1` in `wipeAllUserData()`.
   - Enhanced `runCustomReadQuery()` with `OR`, `LIKE`, `IN (...)`, `IS [NOT] NULL`, `GROUP BY`, and `COALESCE(...)` support while remaining strictly read-only (`SELECT`).
   - Added mid-game session save/restore in `src/App.tsx` (`ActiveGameSession`) and Adventure level/cumulative score persistence across mode switches and reloads.
2. **Offline PWA Support (`public/manifest.webmanifest`, `public/sw.js`, `index.html`, `src/main.tsx`):**
   - Added standalone portrait web app manifest and cache-first/network-fallback Service Worker (`griddash-pwa-v1`), registered in production builds.
3. **Mobile (`mobile/`) Engine, SQLite, Audio & UMP Parity:**
   - `mobile/src/engine/gameLogic.ts`: Added 33rd block (`diag-3b`), 10 handcrafted `ADVENTURE_TEMPLATES`, occupancy-aware `pickWeightedShape` / `pickDistinctColor`, Web-aligned line-clear scoring, and cleared cell coordinate details.
   - `mobile/src/engine/audioAndParticles.ts`: Added procedural sound synthesizer with safe native fallback + burst particle generator rendered on `boardFrame`.
   - `mobile/src/db/nativeSqlite.ts`: Added `telemetry` and `saved_session` tables, `sound_enabled` and `player_name` columns on `app_preferences` (with safe `ALTER TABLE` migration), `getAggregateStats()`, `logTelemetry()`, and full wipe support.
   - `mobile/src/services/adMobService.ts`: Integrated Google UMP (`AdsConsent.gatherConsent`, `AdsConsent.showPrivacyOptionsForm`, `AdsConsent.reset`) alongside KVKK explicit consent gating (`requestNonPersonalizedAdsOnly: true`).
   - `mobile/App.tsx`: Wired mid-game session save/restore, sound toggle, burst particles, +15/cell bomb points, rewarded refill on depleted power-up buttons, and Player Profile / Rank / XP card.
4. **Build & Test Tooling (`tests/verifyGame.mjs`, `package.json`, `scripts/release-check.mjs`):**
   - Fixed `tests/verifyGame.mjs` to invoke `vite build` with `NODE_ENV=production` so `dist/` remains minified.
   - Added `test`, `test:unit`, `release:check`, and `apply:logo` npm scripts to `package.json`.

---

## 3. Verified `dist/` Production Bundle Breakdown (`695,879 B` / `679.57 KiB`)

Observed from `node scripts/release-check.mjs` after `node tests/verifyGame.mjs`:

- `assets/index-wkjjAJJ-.js`: `564,996 B` (`551.75 KiB`)
- `assets/index-CAPmFgXd.css`: `71,023 B` (`69.36 KiB`)
- `privacy-policy.html`: `15,469 B` (`15.11 KiB`)
- `kvkk.html`: `11,518 B` (`11.25 KiB`)
- `account-data-deletion.html`: `9,370 B` (`9.15 KiB`)
- `logos/logo-1..4.svg`: `3,346 B`, `4,059 B`, `3,059 B`, `4,408 B`
- `favicon.svg`: `3,059 B` (`2.99 KiB`)
- `sw.js`: `2,206 B` (`2.15 KiB`)
- `index.html`: `2,136 B` (`2.09 KiB`)
- `manifest.webmanifest`: `958 B` (`0.94 KiB`)
- `app-ads.txt`: `272 B` (`0.27 KiB`)

---

## 4. Remaining External Pre-Publish Configuration (Requires Developer Credentials)

1. **Replace Placeholder Contact & AdMob Test IDs:** Run `npm run configure:release -- --publisher "..." --email "..." --admob-pub "pub-..." --android-app-id "..." --banner-id "..." --interstitial-id "..." --rewarded-id "..."` to replace `Grid Dash Interactive Studio`, `privacy@griddash.app`, `pub-3940256099942544`, and AdMob test IDs.
2. **Initialize EAS Project ID:** Run `cd mobile && eas project:init` so `mobile/app.json` contains `expo.extra.eas.projectId`.
3. **Host Legal Pages & `app-ads.txt` over HTTPS + Configure CI Secrets:** Deploy `dist/` to your HTTPS domain and add `EXPO_TOKEN` and `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` to GitHub repository secrets.
