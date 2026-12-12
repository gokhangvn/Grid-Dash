# Grid Dash — Google Play Console & KVKK Compliance Guide

**App Name:** Grid Dash — Blok Bulmaca  
**Android Package:** `com.griddash.blockpuzzle`  
**Policy / Legal Version:** `1.0.0`  
**Monetization Model:** **Google AdMob ONLY** (100% free; **no active paid subscriptions/memberships**, extensible for optional ad-free/premium tier in future updates).

---

## 1. Google Play Console Data Safety ("Veri Güvenliği") Exact Form Mapping

Grid Dash stores gameplay/consent data locally in SQLite (`griddash.db` on Android, `localStorage` SQLite engine on Web), integrates the **Google AdMob SDK**, and supports **optional Firebase Authentication & Cloud Firestore sync** (`grid-dash-7b371`, region `europe-west1`) when a player chooses to sign in or connect as a cloud guest. Passwords are NEVER stored locally (`localStorage` or SQLite) or inside Firestore documents; Firebase Auth handles credential security directly.

### A. Overview Questions
| Question in Play Console | Exact Answer | Reason |
| --- | --- | --- |
| Does your app collect or share any of the required user data types? | **Yes** | Google AdMob SDK collects/shares Advertising ID, diagnostics, approximate location, and ad interactions; optional Firebase Auth / Cloud Firestore stores user UID, email (if email sign-up used), display profile, and cloud leaderboard scores. |
| Is all of the user data collected by your app encrypted in transit? | **Yes** | Both Google AdMob SDK and Firebase Auth / Cloud Firestore communicate exclusively over HTTPS/TLS. |
| Do you provide a way for users to request that their data is deleted? | **Yes** | In-app instant local SQLite + Cloud Firestore/Auth deletion ("Tüm Verilerimi Sil" / "Tüm Yerel Verileri Sil") + `account-data-deletion.html` URL + developer email. |

### B. Data Types Collected / Shared (via Google AdMob SDK)
*(Note: Local SQLite scores, combo stats, and consent timestamps remain 100% on-device and are NOT transmitted off-device, so they do not count as off-device "Collection" under Play Data Safety.)*

| Play Console Category | Data Type | Collected | Shared | Ephemeral? | Required or Optional? | Purposes |
| --- | --- | --- | --- | --- | --- | --- |
| **Device or other IDs** | Device or other IDs (Android Advertising ID / `AD_ID`) | Yes | Yes (Google AdMob) | No | Optional (user can disable personalization in-app or delete `AD_ID` in Android Settings) | Advertising or marketing, Analytics, Fraud prevention, security, and compliance |
| **App activity** | App interactions (Ad views, ad clicks) | Yes | Yes (Google AdMob) | No | Optional / App functionality | Advertising or marketing, Analytics, Fraud prevention |
| **App info and performance** | Crash logs & Diagnostics (SDK performance/latency) | Yes | Yes (Google AdMob) | No | Automatic for SDK stability | Analytics, Fraud prevention, security, and compliance |
| **Location** | Approximate location (IP-derived by AdMob) | Yes | Yes (Google AdMob) | Yes / Standard AdMob | Optional for personalization | Advertising or marketing, Analytics, Fraud prevention |

**All Other Categories (Personal info: Name/Email/Phone, Financial info, Health & fitness, Messages, Photos/Videos, Audio, Files/Docs, Calendar, Contacts, Web browsing):** **NOT COLLECTED / NOT SHARED**.

---

## 2. Advertising ID Declaration (`AD_ID`)

In Google Play Console **App Content -> Advertising ID**:
- **Does your app use an advertising ID?** -> **Yes**
- **Why does your app use an advertising ID?**
  - Check **Advertising or marketing** (Google AdMob)
  - Check **Analytics** (Ad performance / frequency capping)
  - Check **Fraud prevention, security, and compliance**
- Ensure `com.google.android.gms.permission.AD_ID` is present in Android manifest / `app.json` (and NOT blocked in `blockedPermissions`).

---

## 3. Target SDK, Permissions & Monetization Audit

- **Target Android SDK:** API Level **35** (Android 15) — required by Google Play Console for new submissions.
- **Allowed Permissions:**
  - `android.permission.VIBRATE` (tactile feedback on block placement & clears; toggleable in Settings)
  - `android.permission.INTERNET` & `android.permission.ACCESS_NETWORK_STATE` (required for Google AdMob ads)
  - `com.google.android.gms.permission.AD_ID` (required for Google AdMob)
- **Blocked Sensitive Permissions (`blockedPermissions`):**
  - `android.permission.RECORD_AUDIO`
  - `android.permission.CAMERA`
  - `android.permission.READ_EXTERNAL_STORAGE`
  - `android.permission.WRITE_EXTERNAL_STORAGE`
  - `android.permission.ACCESS_FINE_LOCATION`
  - `android.permission.ACCESS_COARSE_LOCATION`
  - `android.permission.READ_CONTACTS`
- **Subscriptions & Billing Audit:**
  - **No active subscriptions or in-app billing permissions** (`com.android.vending.BILLING` is not used in v1.0.0).
  - App is 100% free and ad-supported via Google AdMob only.

---

## 4. KVKK (6698 Sayılı Kanun) & Explicit Consent Compliance

- **First-Launch Consent Gate:** Both Web (`src/App.tsx`) and Android (`mobile/App.tsx`) display the KVKK Madde 10 Aydınlatma Metni & Açık Rıza screen on first launch (`!kvkkAccepted`).
- **Granular Checkboxes:**
  1. `kvkk` *(Required)*: Acknowledges KVKK Aydınlatma Metni, local SQLite storage, and AdMob disclosure.
  2. `telemetry` *(Optional)*: Local in-app gameplay efficiency & combo telemetry.
  3. `personalization` *(Optional)*: Controls **personalized vs. non-personalized Google AdMob ads** (`explicitConsentPersonalization`) and gameplay preference persistence.
- **Non-Personalized Enforcement:** When `explicitConsentPersonalization === false`, AdMob ad requests MUST set `requestNonPersonalizedAdsOnly: true`.
- **Instant Withdrawal & Wipe:** Users can toggle preferences anytime or tap **"Tüm Verilerimi Sil"** / **"Tüm Yerel Verileri Sil"** to immediately delete all SQLite tables (`leaderboard`, `telemetry`, `consent_records`, `adventure_state`) as well as signed-in Firebase Cloud Firestore `users/{uid}` and `leaderboard/{uid}_{mode}` documents and Firebase Auth user state.

---

## 5. URL Deployment Checklist (`privacy-policy.html`, `kvkk.html`, `account-data-deletion.html`, `app-ads.txt`)

1. Replace the placeholder contact email `[privacy@griddash-example.com]` and developer title in:
   - `src/legal/legalContent.ts`
   - `mobile/src/legal/consentTexts.ts`
   - `public/privacy-policy.html`
   - `public/kvkk.html`
   - `public/account-data-deletion.html`
2. Replace `pub-XXXXXXXXXXXXXXXX` in `public/app-ads.txt` with your real Google AdMob Publisher ID (`pub-...`), and replace test AdMob IDs with production AdMob App ID / Ad Unit IDs in `mobile/app.json` and `mobile/src/ads/admobService.ts` (if applicable).
3. Deploy the built `dist/` static site over HTTPS (e.g., Cloudflare Pages, Vercel, Netlify, or GitHub Pages) to your developer domain, e.g. `https://griddash.yourdomain.com`:
   - **Play Console Privacy Policy URL:** `https://griddash.yourdomain.com/privacy-policy.html`
   - **Play Console Data Deletion URL:** `https://griddash.yourdomain.com/account-data-deletion.html`
   - **KVKK Reference URL:** `https://griddash.yourdomain.com/kvkk.html`
   - **AdMob Seller Verification URL (Developer Domain Root):** `https://yourdomain.com/app-ads.txt`

---

## 6. Content Rating (IARC) & Play Console Reviewer Notes

### IARC Content Rating Questionnaire
- **Category:** Game — Puzzle / Logic
- **Violence / Fear / Sexual Content / Profanity / Substances / Gambling:** None (All **No**).
- **Digital Purchases:** **No** (100% free, AdMob ads only, no subscriptions).
- **Expected Rating:** Everyone / PEGI 3 / USK 0.
- **Target Audience & Families Policy:** Recommend selecting **13+** or **16+ & Adults** unless you explicitly configure AdMob `tagForChildDirectedTreatment: true` and `maxAdContentRating: 'G'` in the AdMob SDK config. If targeting under-13 children in Play Console Families, ensure AdMob Families-certified SDK settings and non-personalized ads only are strictly enforced.

### Play Console App Access & Reviewer Notes (Copy-Paste Ready)
> **App Access:** No login, account, or credentials are required. All Classic Infinite and Adventure Mode levels are immediately accessible after accepting the KVKK / Privacy onboarding notice on first launch.
>
> **Monetization & Ads:** This app is 100% free and uses Google AdMob only (no subscriptions or in-app purchases). During onboarding and inside Settings, users can choose whether to allow personalized ads; declining personalization enforces `requestNonPersonalizedAdsOnly: true`.
>
> **Local Data & Deletion:** Gameplay scores and consent preferences are stored locally in SQLite (`griddash.db`). Users can erase all local app data anytime from Settings -> "Tüm Yerel Verileri Sil".
