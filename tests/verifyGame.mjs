import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const UNIT_ONLY = process.argv.includes('--unit-only');

// Provide a deterministic in-memory localStorage mock before loading DB/AdMob modules
const memoryStorage = new Map();
globalThis.window = {
  localStorage: {
    getItem: (key) => (memoryStorage.has(key) ? memoryStorage.get(key) : null),
    setItem: (key, value) => {
      memoryStorage.set(String(key), String(value));
    },
    removeItem: (key) => {
      memoryStorage.delete(String(key));
    },
    clear: () => {
      memoryStorage.clear();
    },
  },
};

let passed = 0;
let failed = 0;

async function runTest(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`  [PASS] ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`  [FAIL] ${name}`);
    console.error(`         ${err?.stack || err}`);
  }
}

function readText(relPath) {
  return fs.readFileSync(path.join(ROOT_DIR, relPath), 'utf8');
}

async function main() {
  console.log('=== Grid Dash Verification Suite ===');

  const viteServer = await createServer({
    root: ROOT_DIR,
    configFile: false,
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'silent',
    optimizeDeps: { noDiscovery: true },
  });

  try {
    const shapesMod = await viteServer.ssrLoadModule('/src/engine/shapes.ts');
    const dbMod = await viteServer.ssrLoadModule('/src/db/sqliteDb.ts');
    const adMobMod = await viteServer.ssrLoadModule('/src/services/adMobService.ts');
    const legalMod = await viteServer.ssrLoadModule('/src/legal/legalContent.ts');
    const i18nMod = await viteServer.ssrLoadModule('/src/i18n/translations.ts');
    const storageMod = await viteServer.ssrLoadModule('/src/utils/storage.ts');
    const firebaseMod = await viteServer.ssrLoadModule('/src/services/firebaseService.ts');

    const {
      GRID_SIZE,
      BLOCK_SHAPES,
      ADVENTURE_TEMPLATE_COUNT,
      createEmptyGrid,
      createAdventureGrid,
      generateTray,
      rotateShapeMatrix,
      canPlaceShape,
      canPlaceAnywhere,
      findPotentialClears,
      placeAndEvaluate,
      applyBomb3x3,
      calculateOccupancyPct,
    } = shapesMod;

    const { gridSqliteDb, ACTIVE_SESSION_KEY } = dbMod;
    const { adMobService, defaultSubscriptionHook } = adMobMod;
    const { LEGAL_VERSION, KVKK_AYDINLATMA_METNI, ACIK_RIZA_METNI, GIZLILIK_POLITIKASI } = legalMod;
    const { LANGUAGE_OPTIONS, getUiTranslations, getAdventureLevelTitle, isRtlLanguage } = i18nMod;
    const { PLAYER_ACCOUNT_KEY, loadPlayerAccount, savePlayerAccount, loadActiveSession } = storageMod;
    const { isFirebaseConfigured } = firebaseMod;

    console.log('\n[1/5] Core 8x8 Grid & Shapes Engine');

    await runTest('GRID_SIZE is 8 and createEmptyGrid produces empty 8x8 matrix', () => {
      assert.equal(GRID_SIZE, 8);
      const grid = createEmptyGrid();
      assert.equal(grid.length, 8);
      for (const row of grid) {
        assert.equal(row.length, 8);
        assert.ok(row.every((cell) => cell === null));
      }
      assert.equal(calculateOccupancyPct(grid), 0);
    });

    await runTest('BLOCK_SHAPES catalog integrity & cellCount validation', () => {
      assert.ok(BLOCK_SHAPES.length >= 25, `Expected >=25 shapes, got ${BLOCK_SHAPES.length}`);
      for (const shape of BLOCK_SHAPES) {
        let count = 0;
        for (const r of shape.matrix) {
          for (const c of r) {
            if (c === 1) count += 1;
          }
        }
        assert.equal(shape.cellCount, count, `Mismatch cellCount on shape ${shape.id}`);
        assert.ok(count > 0);
      }
    });

    await runTest('rotateShapeMatrix rotates 1x3 -> 3x1 and restores after 4 rotations', () => {
      const shapeL = BLOCK_SHAPES.find((s) => s.id === 'small-l-bl');
      assert.ok(shapeL);
      const line1x3 = [[1, 1, 1]];
      const rotated = rotateShapeMatrix(line1x3);
      assert.deepEqual(rotated, [[1], [1], [1]]);

      let current = shapeL.matrix;
      for (let i = 0; i < 4; i += 1) {
        current = rotateShapeMatrix(current);
      }
      assert.deepEqual(current, shapeL.matrix);
    });

    await runTest('Simultaneous row + column clear + all-clear bonus + combo calculation', () => {
      const grid = createEmptyGrid();
      for (let c = 0; c < 8; c += 1) {
        if (c !== 5) grid[3][c] = 'cyan';
      }
      for (let r = 0; r < 8; r += 1) {
        if (r !== 3) grid[r][5] = 'violet';
      }

      const shape1x1 = BLOCK_SHAPES.find((s) => s.id === '1x1');
      assert.ok(shape1x1);
      assert.equal(canPlaceShape(grid, shape1x1.matrix, 3, 5), true);
      assert.equal(canPlaceShape(grid, shape1x1.matrix, 3, 0), false);
      assert.equal(canPlaceShape(grid, shape1x1.matrix, -1, 0), false);
      assert.equal(canPlaceShape(grid, shape1x1.matrix, 8, 0), false);

      const preview = findPotentialClears(grid, shape1x1.matrix, 3, 5);
      assert.deepEqual(preview.rows, [3]);
      assert.deepEqual(preview.cols, [5]);

      const res = placeAndEvaluate(grid, shape1x1, 3, 5, 0);
      assert.deepEqual(res.clearedRows, [3]);
      assert.deepEqual(res.clearedCols, [5]);
      assert.equal(res.totalLinesCleared, 2);
      assert.equal(res.newCombo, 1);
      assert.equal(res.isAllClear, true);
      // 1*10 + (2*100 + 1*50)*1 + 300 = 560
      assert.equal(res.pointsEarned, 560);
      assert.equal(calculateOccupancyPct(res.nextGrid), 0);
    });

    await runTest('Combo multiplier scales on consecutive clears and resets on non-clearing placement', () => {
      const grid = createEmptyGrid();
      grid[0][0] = 'amber'; // Prevents all-clear
      for (let c = 0; c < 7; c += 1) {
        grid[7][c] = 'blue';
      }
      const shape1x1 = BLOCK_SHAPES.find((s) => s.id === '1x1');
      assert.ok(shape1x1);

      const clearRes = placeAndEvaluate(grid, shape1x1, 7, 7, 2);
      assert.equal(clearRes.totalLinesCleared, 1);
      assert.equal(clearRes.newCombo, 3);
      assert.equal(clearRes.isAllClear, false);
      // 1*10 + 100*3 = 310
      assert.equal(clearRes.pointsEarned, 310);

      const noClearRes = placeAndEvaluate(clearRes.nextGrid, shape1x1, 4, 4, clearRes.newCombo);
      assert.equal(noClearRes.totalLinesCleared, 0);
      assert.equal(noClearRes.newCombo, 0);
      assert.equal(noClearRes.pointsEarned, 10);
    });

    await runTest('applyBomb3x3 clears 3x3 region without affecting distant cells', () => {
      const grid = createEmptyGrid();
      for (let r = 3; r <= 5; r += 1) {
        for (let c = 3; c <= 5; c += 1) {
          grid[r][c] = 'rose';
        }
      }
      grid[0][0] = 'emerald';

      const bombRes = applyBomb3x3(grid, 4, 4);
      assert.equal(bombRes.clearedCount, 9);
      assert.equal(bombRes.nextGrid[0][0], 'emerald');
      assert.equal(bombRes.nextGrid[4][4], null);
    });

    await runTest('Game-over detection via canPlaceAnywhere & generateTray placeability guarantee', () => {
      const fullGrid = Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => 'blue'));
      fullGrid[0][0] = null;
      fullGrid[7][7] = null;

      const shape1x1 = BLOCK_SHAPES.find((s) => s.id === '1x1');
      const shape1x2 = BLOCK_SHAPES.find((s) => s.id === '1x2');
      const shape2x2 = BLOCK_SHAPES.find((s) => s.id === '2x2');
      assert.ok(shape1x1 && shape1x2 && shape2x2);

      assert.equal(canPlaceAnywhere(fullGrid, shape1x2.matrix), false);
      assert.equal(canPlaceAnywhere(fullGrid, shape2x2.matrix), false);
      assert.equal(canPlaceAnywhere(fullGrid, shape1x1.matrix), true);

      const tray = generateTray(fullGrid);
      assert.equal(tray.length, 3);
      assert.equal(canPlaceAnywhere(fullGrid, tray[0].shape.matrix), true);

      fullGrid[0][0] = 'blue';
      fullGrid[7][7] = 'blue';
      assert.equal(canPlaceAnywhere(fullGrid, shape1x1.matrix), false);

      const adv1 = createAdventureGrid(1);
      assert.ok(adv1.targetScore > 0 && adv1.targetLines > 0 && adv1.title.length > 0);
      assert.equal(ADVENTURE_TEMPLATE_COUNT, 15);
      const uniqueBoards = new Set();
      for (let lvl = 1; lvl <= 15; lvl += 1) {
        const adv = createAdventureGrid(lvl);
        assert.equal(adv.grid.length, 8);
        uniqueBoards.add(JSON.stringify(adv.grid));
      }
      assert.equal(uniqueBoards.size, 15, 'All 15 Adventure levels should have unique templates');
    });

    await runTest('12-language i18n integrity, Arabic RTL direction & legacy plaintext password purge', () => {
      assert.equal(LANGUAGE_OPTIONS.length, 12);
      assert.equal(isRtlLanguage('ar'), true);
      assert.equal(isRtlLanguage('tr'), false);

      for (const opt of LANGUAGE_OPTIONS) {
        const bundle = getUiTranslations(opt.code);
        assert.ok(bundle.classic && bundle.adventure && bundle.undoBtn && bundle.tutorialTitle);
        assert.ok(bundle.cloudAccountTitle && bundle.selectLevelBtn);
      }

      const arTitle = getAdventureLevelTitle(11, 'ar');
      assert.match(arTitle, /^11\./);

      // Verify legacy plaintext password in localStorage is automatically stripped on load
      globalThis.window.localStorage.setItem(
        PLAYER_ACCOUNT_KEY,
        JSON.stringify({
          playerName: 'Test Oyuncu',
          username: 'tester',
          password: 'legacy-plaintext-password',
          avatarPreset: '🚀',
        })
      );
      const loaded = loadPlayerAccount();
      assert.equal('password' in loaded, false);
      const persistedRaw = globalThis.window.localStorage.getItem(PLAYER_ACCOUNT_KEY);
      assert.ok(persistedRaw && !persistedRaw.includes('legacy-plaintext-password'));

      // Verify isFirebaseConfigured returns boolean safely
      assert.equal(typeof isFirebaseConfigured(), 'boolean');
    });

    console.log('\n[2/5] SQLite Persistence, Querying, Telemetry Gating & Wipe');

    await runTest('SQLite init, leaderboard insert/sort, aggregate stats & SELECT-only sandbox', () => {
      gridSqliteDb.wipeAllUserData();
      gridSqliteDb.init();

      const master = gridSqliteDb.runCustomReadQuery('SELECT * FROM sqlite_master');
      assert.equal(master.error, undefined);
      assert.equal(master.rowCount, 4);

      gridSqliteDb.recordScore('classic', 1200, 3, 10, 1);
      gridSqliteDb.recordScore('adventure', 1800, 4, 15, 2);

      assert.equal(gridSqliteDb.getHighScore(), 1800);
      assert.equal(gridSqliteDb.getHighScore('classic'), 1200);
      assert.equal(gridSqliteDb.getHighScore('adventure'), 1800);

      const board = gridSqliteDb.getLeaderboard(10);
      assert.equal(board.length, 2);
      assert.equal(board[0].score, 1800);
      assert.equal(board[1].score, 1200);

      const stats = gridSqliteDb.getAggregateStats();
      assert.equal(stats.totalGames, 2);
      assert.equal(stats.bestScore, 1800);
      assert.equal(stats.totalLinesCleared, 25);
      assert.equal(stats.highestCombo, 4);

      const selectClassic = gridSqliteDb.runCustomReadQuery(
        "SELECT mode, score FROM leaderboard WHERE mode = 'classic' ORDER BY score DESC LIMIT 5"
      );
      assert.equal(selectClassic.error, undefined);
      assert.equal(selectClassic.rowCount, 1);
      assert.equal(selectClassic.rows[0].score, 1200);

      const selectOr = gridSqliteDb.runCustomReadQuery(
        "SELECT mode, score FROM leaderboard WHERE mode = 'classic' OR score >= 1800 ORDER BY score DESC"
      );
      assert.equal(selectOr.error, undefined);
      assert.equal(selectOr.rowCount, 2);

      const grouped = gridSqliteDb.runCustomReadQuery(
        'SELECT mode, COUNT(*) AS games, MAX(score) AS top_score FROM leaderboard GROUP BY mode ORDER BY top_score DESC'
      );
      assert.equal(grouped.error, undefined);
      assert.equal(grouped.rowCount, 2);
      assert.equal(grouped.rows[0].mode, 'adventure');
      assert.equal(grouped.rows[0].top_score, 1800);

      const advInitial = gridSqliteDb.getAdventureState();
      assert.equal(advInitial.currentLevel, 1);
      const advSaved = gridSqliteDb.saveAdventureProgress(3, 2, 1450);
      assert.equal(advSaved.currentLevel, 3);
      assert.equal(advSaved.bestLevelReached, 3);
      assert.equal(advSaved.totalStars, 2);
      assert.equal(advSaved.cumulativeScore, 1450);
      assert.equal(gridSqliteDb.getAdventureState().currentLevel, 3);

      const blockedWrite = gridSqliteDb.runCustomReadQuery('DELETE FROM leaderboard');
      assert.ok(blockedWrite.error);
    });

    await runTest('Telemetry requires explicit telemetry consent & wipeAllUserData removes all local data', () => {
      gridSqliteDb.wipeAllUserData();
      assert.equal(gridSqliteDb.logTelemetry('test_event', { ok: true }), false);

      gridSqliteDb.saveConsent({
        kvkkAccepted: true,
        explicitConsentTelemetry: true,
        explicitConsentPersonalization: false,
        consentTimestamp: new Date().toISOString(),
        policyVersion: LEGAL_VERSION,
      });

      assert.equal(gridSqliteDb.logTelemetry('test_event', { ok: true }), true);
      const countRes = gridSqliteDb.runCustomReadQuery('SELECT COUNT(*) FROM telemetry');
      assert.equal(countRes.error, undefined);
      assert.equal(countRes.rows.length, 1);
      assert.equal(Object.values(countRes.rows[0])[0], 1);

      const wiped = gridSqliteDb.wipeAllUserData();
      assert.ok(wiped.deletedRows >= 2);
      assert.equal(gridSqliteDb.getLeaderboard().length, 0);
      assert.equal(gridSqliteDb.getConsent(), null);
      assert.equal(globalThis.window.localStorage.getItem('griddash_sqlite_v1'), null);
    });

    await runTest('SQLite security: rejects SQL injection, comments, UNION, PRAGMA & preserves rows', () => {
      gridSqliteDb.wipeAllUserData();
      gridSqliteDb.init();
      gridSqliteDb.recordScore('classic', 950, 2, 7, 1);

      const injectionPayloads = [
        'SELECT * FROM leaderboard; DROP TABLE leaderboard',
        'SELECT * FROM leaderboard -- bypass',
        'SELECT * FROM leaderboard /* comment */',
        'SELECT * FROM leaderboard UNION SELECT * FROM sqlite_master',
        'PRAGMA table_info(leaderboard)',
      ];
      for (const payload of injectionPayloads) {
        const res = gridSqliteDb.runCustomReadQuery(payload);
        assert.ok(res.error, `Expected injection payload to fail: ${payload}`);
      }
      assert.equal(gridSqliteDb.getLeaderboard(10).length, 1);
      assert.equal(gridSqliteDb.getHighScore('classic'), 950);
    });

    await runTest('SQLite security: bounded LIKE matcher prevents ReDoS & blocks prototype leakage', () => {
      gridSqliteDb.wipeAllUserData();
      gridSqliteDb.saveConsent({
        kvkkAccepted: true,
        explicitConsentTelemetry: true,
        explicitConsentPersonalization: false,
        consentTimestamp: new Date().toISOString(),
        policyVersion: LEGAL_VERSION,
      });
      gridSqliteDb.logTelemetry('redos_probe', { sample: `${'a'.repeat(120)}c` });

      const tStart = performance.now();
      const likeRes = gridSqliteDb.runCustomReadQuery(
        "SELECT id FROM telemetry WHERE payload LIKE '%a%a%a%a%a%a%a%a%a%a%a%a%a%a%a%a%a%a%a%a%b'"
      );
      const elapsedMs = performance.now() - tStart;
      assert.equal(likeRes.error, undefined);
      assert.equal(likeRes.rowCount, 0);
      assert.ok(elapsedMs < 100, `LIKE query took too long (${elapsedMs.toFixed(1)} ms)`);

      const protoPayloads = [
        'SELECT constructor FROM leaderboard',
        'SELECT id AS __proto__ FROM leaderboard',
        'SELECT * FROM leaderboard WHERE __proto__ IS NOT NULL',
        'SELECT * FROM leaderboard ORDER BY toString DESC',
        'SELECT id FROM leaderboard GROUP BY constructor',
        'SELECT COUNT(constructor) FROM leaderboard',
      ];
      for (const payload of protoPayloads) {
        const res = gridSqliteDb.runCustomReadQuery(payload);
        assert.ok(res.error, `Expected prototype payload to fail: ${payload}`);
      }
    });

    await runTest('Input & deserialization hardening: NaN/bounds guards, SVG avatar block, session schema', () => {
      gridSqliteDb.wipeAllUserData();
      const row = gridSqliteDb.recordScore(
        'classic',
        Number.NaN,
        -5,
        Number.POSITIVE_INFINITY,
        0
      );
      assert.equal(row.score, 0);
      assert.equal(row.max_combo, 0);
      assert.equal(row.lines_cleared, 0);
      assert.equal(row.level_reached, 1);

      const nanAdventure = createAdventureGrid(Number.NaN);
      assert.equal(nanAdventure.grid.length, 8);
      assert.match(nanAdventure.title, /^1\./);

      savePlayerAccount({
        playerName: 'SecurityTester',
        username: 'tester',
        avatarDataUrl: 'data:image/svg+xml;base64,PHN2Zy8+',
        avatarPreset: '👑',
        updatedAt: new Date().toISOString(),
      });
      const loadedSvgBlocked = loadPlayerAccount();
      assert.equal(loadedSvgBlocked.avatarDataUrl, null);

      const validPng = 'data:image/png;base64,iVBORw0KGgo=';
      savePlayerAccount({
        playerName: 'SecurityTester',
        username: 'tester',
        avatarDataUrl: validPng,
        avatarPreset: '👑',
        updatedAt: new Date().toISOString(),
      });
      assert.equal(loadPlayerAccount().avatarDataUrl, validPng);

      const badGrid = Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => null));
      badGrid[0][0] = '__proto__';
      globalThis.window.localStorage.setItem(
        ACTIVE_SESSION_KEY,
        JSON.stringify({
          mode: 'classic',
          level: 1,
          grid: badGrid,
          tray: generateTray(createEmptyGrid()),
          movesCount: 2,
          score: 20,
        })
      );
      assert.equal(loadActiveSession(), null);

      const vueSrc = readText('src/vue-widget/LiveStatsWidget.js');
      assert.doesNotMatch(vueSrc, /\btemplate\s*:/);
      assert.match(vueSrc, /\bh\(/);
    });

    console.log('\n[3/5] Google AdMob Monetization & Non-Personalized Consent Enforcement');

    await runTest('AdMob-only model: subscriptionsEnabled is strictly false & hook defaults to free', () => {
      const cfg = adMobService.getConfig();
      assert.equal(cfg.provider, 'google-admob');
      assert.equal(cfg.subscriptionsEnabled, false);
      assert.equal(cfg.futureSubscriptionHooksReady, true);
      assert.equal(defaultSubscriptionHook.isSubscribed(), false);
      assert.equal(defaultSubscriptionHook.getTier(), 'free');
    });

    await runTest('AdMob strictly enforces Non-Personalized Ads when explicitConsentPersonalization is false', async () => {
      gridSqliteDb.wipeAllUserData();
      assert.equal(adMobService.shouldShowPersonalizedAds(null), false);
      assert.equal(adMobService.getBannerStatus(null).personalized, false);

      const npaConsent = gridSqliteDb.saveConsent({
        kvkkAccepted: true,
        explicitConsentTelemetry: false,
        explicitConsentPersonalization: false,
        consentTimestamp: new Date().toISOString(),
        policyVersion: LEGAL_VERSION,
      });

      assert.equal(adMobService.shouldShowPersonalizedAds(npaConsent), false);
      const bannerNpa = adMobService.getBannerStatus(npaConsent);
      assert.equal(bannerNpa.enabled, true);
      assert.equal(bannerNpa.personalized, false);

      const rewardedNpa = await adMobService.requestRewardedAd('bomb');
      assert.equal(rewardedNpa.shown, true);
      assert.equal(rewardedNpa.rewardGranted, true);
      assert.equal(rewardedNpa.personalized, false);

      // Interstitial frequency cap check
      adMobService.recordGameFinished();
      assert.equal(adMobService.canShowInterstitial(), false);
      const capped = await adMobService.requestInterstitialAd();
      assert.equal(capped.shown, false);
      assert.equal(capped.personalized, false);

      adMobService.recordGameFinished();
      assert.equal(adMobService.canShowInterstitial(), true);
      const interstitialNpa = await adMobService.requestInterstitialAd();
      assert.equal(interstitialNpa.shown, true);
      assert.equal(interstitialNpa.personalized, false);

      // Opt-in personalized ads
      const personalizedConsent = gridSqliteDb.saveConsent({
        kvkkAccepted: true,
        explicitConsentTelemetry: true,
        explicitConsentPersonalization: true,
        consentTimestamp: new Date().toISOString(),
        policyVersion: LEGAL_VERSION,
      });
      assert.equal(adMobService.shouldShowPersonalizedAds(personalizedConsent), true);
      const rewardedPers = await adMobService.requestRewardedAd('continue');
      assert.equal(rewardedPers.personalized, true);

      // Withdraw personalization consent
      const withdrawnConsent = gridSqliteDb.saveConsent({
        kvkkAccepted: true,
        explicitConsentTelemetry: true,
        explicitConsentPersonalization: false,
        consentTimestamp: new Date().toISOString(),
        policyVersion: LEGAL_VERSION,
      });
      assert.equal(adMobService.shouldShowPersonalizedAds(withdrawnConsent), false);
    });

    console.log('\n[4/5] Legal, KVKK, Google AdMob Disclosure & Play Store Compliance Artifacts');

    await runTest('src/legal/legalContent.ts contains KVKK, AdMob AD_ID, NPA & zero-subscription disclosures', () => {
      assert.equal(LEGAL_VERSION, '1.0.0');
      assert.ok(KVKK_AYDINLATMA_METNI.sections.length >= 5);
      const kvkkFull = KVKK_AYDINLATMA_METNI.sections.map((s) => `${s.heading} ${s.body}`).join('\n');
      assert.match(kvkkFull, /6698/);
      assert.match(kvkkFull, /AdMob/i);
      assert.match(kvkkFull, /AD_ID/);
      assert.match(kvkkFull, /abonelik/i);

      const ids = ACIK_RIZA_METNI.checkboxes.map((c) => c.id);
      assert.deepEqual(ids, ['kvkk', 'telemetry', 'personalization']);
      assert.equal(ACIK_RIZA_METNI.checkboxes[0].required, true);
      assert.equal(ACIK_RIZA_METNI.checkboxes[1].required, false);
      assert.equal(ACIK_RIZA_METNI.checkboxes[2].required, false);
      assert.match(ACIK_RIZA_METNI.checkboxes[2].description, /requestNonPersonalizedAdsOnly/i);

      const trText = GIZLILIK_POLITIKASI.trSections.map((s) => s.body).join('\n');
      const enText = GIZLILIK_POLITIKASI.enSections.map((s) => s.body).join('\n');
      assert.match(trText, /AdMob/);
      assert.match(enText, /Google AdMob/);
      assert.match(enText, /no paid subscriptions/i);
      assert.match(enText, /AD_ID/);
    });

    await runTest('Static legal HTML pages, PWA manifest/SW, app-ads.txt & PLAY_STORE_COMPLIANCE.md exist with required content', () => {
      const privacyHtml = readText('public/privacy-policy.html');
      const kvkkHtml = readText('public/kvkk.html');
      const deletionHtml = readText('public/account-data-deletion.html');
      const appAdsTxt = readText('public/app-ads.txt');
      const complianceMd = readText('PLAY_STORE_COMPLIANCE.md');
      const manifestRaw = readText('public/manifest.webmanifest');
      const swJs = readText('public/sw.js');

      assert.match(privacyHtml, /Google AdMob/i);
      assert.match(privacyHtml, /AD_ID/);
      assert.match(privacyHtml, /no active paid subscriptions/i);
      assert.match(kvkkHtml, /6698/);
      assert.match(kvkkHtml, /requestNonPersonalizedAdsOnly/i);
      assert.match(deletionHtml, /Tüm Verilerimi Sil/);
      assert.match(deletionHtml, /Advertising ID/i);
      assert.match(appAdsTxt, /google\.com,\s*pub-[A-Za-z0-9]+,\s*DIRECT,\s*f08c47fec0942fa0/i);
      assert.match(complianceMd, /Data Safety/i);
      assert.match(complianceMd, /com\.griddash\.blockpuzzle/);

      const manifest = JSON.parse(manifestRaw);
      assert.equal(manifest.display, 'standalone');
      assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 1);
      assert.match(swJs, /caches\.open/);
      assert.match(swJs, /griddash-pwa-v1/);
    });

    console.log('\n[5/5] TypeScript Check, Vite Production Build & dist/ Verification');

    if (UNIT_ONLY) {
      console.log('  [SKIP] Build verification skipped due to --unit-only flag.');
    } else {
      await runTest('npx tsc --noEmit succeeds with zero errors', () => {
        const tscBin = path.join(ROOT_DIR, 'node_modules', 'typescript', 'bin', 'tsc');
        execFileSync(process.execPath, [tscBin, '--noEmit'], {
          cwd: ROOT_DIR,
          stdio: 'pipe',
        });
      });

      await runTest('npx vite build succeeds and generates dist/ legal + PWA + bundle assets', () => {
        const viteBin = path.join(ROOT_DIR, 'node_modules', 'vite', 'bin', 'vite.js');
        execFileSync(process.execPath, [viteBin, 'build'], {
          cwd: ROOT_DIR,
          env: { ...process.env, NODE_ENV: 'production' },
          stdio: 'pipe',
        });

        const requiredDistFiles = [
          'dist/index.html',
          'dist/privacy-policy.html',
          'dist/kvkk.html',
          'dist/account-data-deletion.html',
          'dist/app-ads.txt',
          'dist/manifest.webmanifest',
          'dist/sw.js',
        ];
        for (const rel of requiredDistFiles) {
          const full = path.join(ROOT_DIR, rel);
          assert.ok(fs.existsSync(full), `Missing build artifact: ${rel}`);
          assert.ok(fs.statSync(full).size > 20, `Empty build artifact: ${rel}`);
        }

        const assetsDir = path.join(ROOT_DIR, 'dist', 'assets');
        assert.ok(fs.existsSync(assetsDir), 'Missing dist/assets directory');
        const assetFiles = fs.readdirSync(assetsDir);
        assert.ok(assetFiles.some((f) => f.endsWith('.js')), 'Missing built JS bundle in dist/assets');
        assert.ok(assetFiles.some((f) => f.endsWith('.css')), 'Missing built CSS bundle in dist/assets');
      });
    }
  } finally {
    await viteServer.close();
  }

  console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
  if (failed > 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('Fatal error running verifyGame.mjs:', err);
  process.exit(1);
});
