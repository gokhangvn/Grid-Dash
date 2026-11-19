# Grid Dash — DevOps, CI/CD & Final Release Audit Report

**Project:** Grid Dash — Blok Bulmaca (`com.griddash.blockpuzzle` / `grid-dash@1.0.0`)  
**Audit Date:** 2026-11-19  
**Release Status:** **CI/CD & RELEASE GATE CONFIGURED — POST-FINAL-UI/LOGO RE-RUN PENDING COMMAND PERMISSION**  
*(Baseline pre-`#33`/`#34` whole-system checks passed 100% across TS, Vite build, unit/legal/AdMob, release-gate, and live JS/DOM execution; after `@webui` `#33` and `@brand` `#34` applied the `100dvh` zero-scroll fit and 4 studio 3D logos, `run_command` timed out waiting 60s for user permission approval, so static inspection was completed and final command execution awaits approval or CI run.)*

---

## 1. Executive Verification Summary

| Check Suite / Command | Scope | Latest Observed Result | Notes & Currency |
| --- | --- | --- | --- |
| `npm run build` (`tsc && vite build`) | Root TypeScript + Vite 8 production bundle | **PASS (Baseline pre-`#33`/`#34`)** | 0 TS errors; 2,138 modules in `1.42s`; JS `553.26 kB` (`178.93 kB` gzip), CSS `71.54 kB` (`11.99 kB` gzip). **Pending re-run after `#33`/`#34`.** |
| `node tests/verifyGame.mjs` | 8x8 engine, SQLite, AdMob NPA, legal HTML/TS, TS + Vite | **PASS (15/15, Baseline pre-`#33`/`#34`)** | 7 engine, 2 SQLite, 2 AdMob, 2 legal/compliance, `tsc`, `vite build`. **Pending re-run after `#33`/`#34`.** |
| `node scripts/release-check.mjs` | Web + Vue 3 + JS audio + SQLite + AdMob + brand + mobile + `dist/` + root/mobile `tsc` | **PASS (82/82, Baseline pre-`#33`/`#34`)** | `Root tsc`: 0 errors; `Mobile tsc`: 0 errors; `dist/` `657.78 KiB`. **Pending re-run after `#33`/`#34`.** |
| `node scripts/apply-logo.mjs 1 --dry-run` | Brand logo SVG -> favicon + PNG pipeline | **PASS (Baseline `#26`)** | Verified `public/favicon.svg` + `mobile/assets/*.png` dry-run. **Pending re-run for `#34` 3D logos.** |
| Live Preview + JS/DOM Verification | `vite preview --port 4173` HTTP routes + React SSR + Vue 3 live mount/event + Audio/Particles + SQLite/AdMob | **PASS (18/18, Baseline pre-`#33`/`#34`)** | 11 HTTP 200 checks + 7 live JS/DOM checks; preview server cleanly stopped. **Pending re-run after `#33`/`#34`.** |
| Static Code & SVG Audit (`#33` & `#34`) | `public/logos/logo-1..4.svg`, `LogoMarks.tsx`, `App.tsx`, `GameBoard.tsx`, `game.css` | **INSPECTED ON DISK** | Verified valid `viewBox="0 0 128 128"` 3D SVG geometry and `44dvh`/`46dvh` height-aware zero-scroll classes. |
| EAS `.aab` Cloud Build & Play Submit (`android-playstore-cd`) | Remote Expo EAS build & Play Console Internal Track | **CI-GATED (Not run locally)** | Configured in `.github/workflows/ci-cd-playstore.yml`, guarded by `EXPO_TOKEN` and `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` secrets. |

---

## 2. Post-`#33`/`#34` Static Audit (Single-Screen `100dvh` Fit & 4 Studio 3D Logos)

### A. Single-Screen Zero-Scroll UI Fit (`src/App.tsx`, `src/components/GameBoard.tsx`, `src/styles/game.css`)
- **Responsive Height-Aware Board Sizing:** Inspected `GameBoard.tsx` (`w-[min(92dvw,44dvh,420px)] sm:w-[min(86dvw,46dvh,450px)]`, `aspect-square`) and `game.css` (`clamp(4px, 1dvh, 8px)` block radius, `.app-shell` `min-height: 100dvh; max-width: 100dvw; overflow-x: clip`).
- **Compact Vertical Stack:** Inspected `App.tsx` compact header (`py-1.5 sm:py-2`), scoreboard (`mb-2`), 3 power-up pills (`mb-2`), compact tray dock (`h-[76px] sm:h-[84px]`), and slim `h-[40px]` bottom AdMob strip (`mt-2.5`).
- **Expected Viewport Budget (Computed from CSS constraints, pending live DOM measurement after permission unblock):**
  - `1280x800` desktop (`46dvh = 368px` board): Header (~52px) + Main padding (24px) + Scoreboard (~56px) + Power-ups (~46px) + Board (368px) + Gap (10px) + Tray (~124px) + AdMob banner (~50px) ≈ `730px <= 800px`.
  - `862x693` compact viewport (`46dvh = 319px` board): Total ≈ `681px <= 693px`.
  - `390x844` mobile (`min(92dvw=359px, 44dvh=371px) = 359px` board): Total ≈ `737px <= 844px`.

### B. 4 Handcrafted Studio 3D Logos (`public/logos/logo-1..4.svg`, `src/components/LogoMarks.tsx`)
Inspected all 4 SVGs on disk (`width="512" height="512" viewBox="0 0 128 128"`):
1. `public/logos/logo-1.svg` (**Küp Kilit 3D**, `66` lines): Warm slate studio base with 3-face isometric Cobalt Blue + Matte Amber Gold stepped L-blocks and Ivory keystone cube + grounded cast contact shadows.
2. `public/logos/logo-2.svg` (**Mücevher Karo 3D**, `70` lines): Recessed board tray with 4 raised beveled tiles (Ruby Coral, Sunburst Gold, Sapphire Blue, Emerald Mint), each clipped (`<clipPath>`) with 4 physical trapezoidal bevel facets + layered drop shadows.
3. `public/logos/logo-3.svg` (**İzometrik Kule 3D**, `51` lines): 30° isometric stepped architectural assembly (Cream Stone `#FAF7F0`/`#EAE2D3`/`#C7BDA9`, Deep Teal `#22A3B4`/`#147D8B`/`#0B545E`, Terracotta `#F27866`/`#E05A47`/`#9E3122`) with orthographic cast shadows.
4. `public/logos/logo-4.svg` (**Ahşap & Altın 3D**, `68` lines): Smoked walnut tabletop tray with extruded Maple & Roasted Walnut 3D blocks + elevated Brushed Gold corner block.
5. `src/components/LogoMarks.tsx`: Confirmed `LOGO_CONCEPTS` contains all 4 updated 3D names and `GridDashLogo` scopes gradient/clip IDs via `useId()`.

---

## 3. Baseline Live Verification & Bundle Metrics (Observed Pre-`#33`/`#34`)

*(Note: Re-execution of these runtime commands after `#33`/`#34` was blocked by a 60s `run_command` user permission timeout; numbers below are exact observed baseline measurements prior to `#33`/`#34`.)*

### A. Live Preview (`vite preview --port 4173`) & JS/DOM Execution (18 / 18 Passed)
- **HTTP Serving (11/11):** `GET /` (`200`), `/assets/index-C9myucNy.js` (`539.20 KiB` transferred), `/assets/index-eejiOULY.css` (`69.87 KiB` transferred), `/privacy-policy.html` (`15354 B`), `/kvkk.html` (`11185 B`), `/account-data-deletion.html` (`9241 B`), `/app-ads.txt` (`537 B`), `/logos/logo-1..4.svg` (`200`).
- **Live JS & DOM Execution (7/7):**
  - `src/App.tsx`: Rendered `62.27 KiB` SSR HTML cleanly; verified zero raw `ca-app-pub-3940256099942544` or `subscriptionsEnabled` strings inside `<main>`.
  - `src/components/GameBoard.tsx`: Rendered 64 grid cells (`aria-label="Satır ... Sütun ..."`) with `.board-cell-q-a`/`b` and `.board-bezel`.
  - `src/components/LogoMarks.tsx`: Rendered all 4 logo variants simultaneously with 20 unique `useId()` SVG IDs.
  - `src/components/LegalAndMobileModal.tsx`: Rendered all 5 modal tabs (`consent`, `kvkk`, `privacy`, `sqlite`, `playconsole`) inside native `<dialog closedby="any">`.
  - `src/vue-widget/LiveStatsWidget.js`: Mounted via Vue 3 `createApp`, received `CustomEvent('griddash:state')`, and reactively updated DOM (`Seviye 2`, `42%`, `x4`, `88.0`, `1240 / 900`) before clean `unmount()`.
  - `src/engine/audioAndParticles.js`: Executed 13 Web Audio oscillators + haptic call + 8 burst particles (`muted=true` verified silent).
  - `src/db/sqliteDb.ts` & `src/services/adMobService.ts`: Enforced `subscriptionsEnabled: false`, NPA mode on declined personalization, SQL `SELECT` query, and full `wipeAllUserData()`.

### B. Baseline `dist/` Size Breakdown (Total `673,567 B` / `657.78 KiB`)
- `assets/index-C9myucNy.js`: `553,261 B` (`540.29 KiB`, `178.93 kB` gzip)
- `assets/index-eejiOULY.css`: `71,543 B` (`69.87 KiB`, `11.99 kB` gzip)
- `privacy-policy.html`: `15,613 B` (`15.25 KiB`)
- `kvkk.html`: `11,579 B` (`11.31 KiB`)
- `account-data-deletion.html`: `9,372 B` (`9.15 KiB`)
- `logos/logo-1..4.svg`: `2,031 B`, `2,567 B`, `2,559 B`, `2,490 B` (pre-3D sizes; re-measured upon next `vite build`)
- `index.html`: `2,013 B` (`1.97 KiB`)
- `app-ads.txt`: `539 B` (`0.53 KiB`)

> **DevOps Note on Build Order:** `tests/verifyGame.mjs` runs `vite.createServer` (setting `NODE_ENV=development` in-process) before calling `vite build`, leaving an unminified `~818 KiB` JS chunk if not followed by `npm run build`. In `.github/workflows/ci-cd-playstore.yml`, `release-gate` runs a clean `npx vite build` before `node scripts/release-check.mjs` so only production minified assets are verified before deployment.

---

## 4. Google AdMob, KVKK & Play Console Readiness Audit

- **Monetization Model (AdMob-Only, Zero Active Subscriptions):**
  - Web (`src/services/adMobService.ts`): `MONETIZATION_CONFIG.provider === 'google-admob'`, `subscriptionsEnabled: false`, `futureSubscriptionHooksReady: true`, `interstitialEveryNGames: 2`.
  - Android (`mobile/src/services/adMobService.ts`): `SUBSCRIPTIONS_ENABLED = false`, `defaultNoSubscriptionProvider`, `INTERSTITIAL_COOLDOWN_MS = 90_000`, `MIN_ROUNDS_BETWEEN_INTERSTITIAL = 2`, safe `TurboModuleRegistry.get('RNGoogleMobileAdsModule')` fallback for Expo Go.
- **KVKK (Law No. 6698) & Non-Personalized Ads (NPA):**
  - First-launch consent gate on Web (`src/App.tsx`) and Android (`mobile/App.tsx`) separates mandatory `kvkk` notice from optional `telemetry` and optional `personalization`.
  - When `explicitConsentPersonalization` is `false` (or `kvkkAccepted` is `false`), both web and mobile strictly enforce `requestNonPersonalizedAdsOnly: true`.
  - Instant local wipe (`wipeAllUserData()`) deletes all SQLite records (`griddash_sqlite_v1` on Web; `griddash.db` on Android).
- **Android Manifest, Permissions & `.aab` Packaging (`mobile/`):**
  - Package: `com.griddash.blockpuzzle`, Version: `1.0.0`, `versionCode: 1`, `newArchEnabled: true`, Expo SDK `~53.0.27` (Target API 35).
  - Granted permissions (`mobile/app.json`): `["VIBRATE", "com.google.android.gms.permission.AD_ID"]`.
  - Blocked permissions (`mobile/app.json`): `["android.permission.RECORD_AUDIO", "android.permission.CAMERA", "android.permission.READ_EXTERNAL_STORAGE", "android.permission.WRITE_EXTERNAL_STORAGE"]` — verified zero forbidden permissions leaked.
  - `mobile/eas.json`: `build.production.android.buildType` confirmed `"app-bundle"` (`.aab`).
  - Data Safety consistency verified across `PLAY_STORE_COMPLIANCE.md`, `mobile/PLAY_CONSOLE_CHECKLIST.md`, `public/privacy-policy.html`, and `mobile/src/legal/consentTexts.ts` (`AD_ID`, IP-derived `Approximate location`, `App interactions`, and `Diagnostics` declared for Google AdMob SDK; `Precise location` and PII explicitly not collected).

---

## 5. CI/CD Pipeline Summary (`.github/workflows/ci-cd-playstore.yml`)

Three jobs configured for `push` (`main`, `master`), `pull_request`, and `workflow_dispatch`:
1. **`web-and-legal-ci` (Node 22 & 24 matrix):** Runs `npm ci`, `npx tsc --noEmit`, `npx vite build`, `node tests/verifyGame.mjs`, verifies non-empty `dist/{index,privacy-policy,kvkk,account-data-deletion}.html` and `dist/app-ads.txt`, and uploads `grid-dash-web-dist` artifact (Node 22).
2. **`release-gate` (`needs: [web-and-legal-ci]`):** Installs root and `mobile/` dependencies, runs clean `npx vite build`, and executes `node scripts/release-check.mjs` before deployment.
3. **`android-playstore-cd` (`needs: [web-and-legal-ci, release-gate]`):** Runs on non-PR events; installs `mobile/` deps and verifies `mobile/` `npx tsc --noEmit`; guarded by `EXPO_TOKEN` to build signed `.aab` (`eas build --platform android --profile production --non-interactive`) and by `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` to submit to Play Console Internal Track (`eas submit --platform android --profile production --latest --non-interactive`) with `if: always()` credential cleanup.

---

## 6. Next Actions (Immediate Verification + Pre-Publish Setup)

1. **Re-run Final Local Verification After Command Approval:**
   ```bash
   node tests/verifyGame.mjs
   npm run build
   node scripts/release-check.mjs
   node scripts/apply-logo.mjs 1 --dry-run
   ```
2. **Select Winning 3D Logo (once user chooses 1–4):** Run `node scripts/apply-logo.mjs <1|2|3|4>` to update `public/favicon.svg`, `index.html`, and `mobile/assets/*.png`.
3. **Replace Placeholder Contact & Publisher Strings:** Update `pub-XXXXXXXXXXXXXXXX` in `public/app-ads.txt`, `[privacy@griddash-example.com]` / `destek@griddash.app` and publisher title in legal TS/HTML files.
4. **Swap AdMob Test IDs for Production IDs:** Replace test IDs (`ca-app-pub-3940256099942544...`) in `mobile/app.json` and set `EXPO_PUBLIC_ADMOB_BANNER_ID`, `EXPO_PUBLIC_ADMOB_INTERSTITIAL_ID`, `EXPO_PUBLIC_ADMOB_REWARDED_ID` in EAS Secrets.
5. **Host Static Legal & `app-ads.txt` Pages over HTTPS & Configure GitHub Secrets (`EXPO_TOKEN`, `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON`).**
