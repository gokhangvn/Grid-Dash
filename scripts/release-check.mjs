import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const SHOULD_BUILD = process.argv.includes('--build');

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const results = [];
const failures = [];

function recordPass(category, label, detail = '') {
  results.push({ ok: true, category, label, detail });
  console.log(`  [PASS] ${label}${detail ? ` (${detail})` : ''}`);
}

function recordFail(category, label, reason) {
  const message = `${label}: ${reason}`;
  results.push({ ok: false, category, label, reason });
  failures.push(`[${category}] ${message}`);
  console.error(`  [FAIL] ${message}`);
}

function abs(relPath) {
  return path.join(ROOT_DIR, relPath);
}

function formatKb(bytes) {
  return `${(bytes / 1024).toFixed(2)} KiB`;
}

function checkFileExists(category, relPath, minBytes = 1) {
  const fullPath = abs(relPath);
  if (!fs.existsSync(fullPath)) {
    recordFail(category, relPath, 'File does not exist');
    return null;
  }
  const stat = fs.statSync(fullPath);
  if (!stat.isFile()) {
    recordFail(category, relPath, 'Expected a file, found directory or special entry');
    return null;
  }
  if (stat.size < minBytes) {
    recordFail(category, relPath, `File is too small (${stat.size} bytes < ${minBytes} bytes)`);
    return null;
  }
  recordPass(category, relPath, `${stat.size} B`);
  return fullPath;
}

function checkAnyFileExists(category, label, relCandidates, minBytes = 1) {
  for (const relPath of relCandidates) {
    const fullPath = abs(relPath);
    if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
      const size = fs.statSync(fullPath).size;
      if (size >= minBytes) {
        recordPass(category, `${label} -> ${relPath}`, `${size} B`);
        return { relPath, fullPath, text: fs.readFileSync(fullPath, 'utf8') };
      }
      recordFail(category, relPath, `File is empty/too small (${size} bytes)`);
      return null;
    }
  }
  recordFail(category, label, `None of expected paths found: ${relCandidates.join(', ')}`);
  return null;
}

function readUtf8IfPresent(relPath) {
  const fullPath = abs(relPath);
  if (!fs.existsSync(fullPath) || !fs.statSync(fullPath).isFile()) {
    return null;
  }
  return fs.readFileSync(fullPath, 'utf8');
}

function checkRegex(category, label, content, pattern, reason) {
  if (content === null) {
    recordFail(category, label, 'Cannot validate content because file is missing');
    return false;
  }
  if (!pattern.test(content)) {
    recordFail(category, label, reason);
    return false;
  }
  recordPass(category, label);
  return true;
}

function checkValidPng(category, relPath) {
  const fullPath = checkFileExists(category, relPath, 64);
  if (!fullPath) return;
  const buf = fs.readFileSync(fullPath);
  if (buf.length < 24 || !buf.subarray(0, 8).equals(PNG_SIGNATURE)) {
    recordFail(category, `${relPath} PNG header`, 'Invalid PNG magic bytes');
    return;
  }
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  if (width <= 0 || height <= 0) {
    recordFail(category, `${relPath} dimensions`, `Invalid PNG dimensions ${width}x${height}`);
    return;
  }
  recordPass(category, `${relPath} valid PNG`, `${width}x${height}`);
}

function runTscCheck(category, label, tscRelativeBin, tsconfigRelative) {
  const tscBin = abs(tscRelativeBin);
  const tsconfigPath = abs(tsconfigRelative);
  if (!fs.existsSync(tscBin)) {
    recordFail(category, label, `TypeScript compiler binary not found at ${tscRelativeBin}`);
    return;
  }
  if (!fs.existsSync(tsconfigPath)) {
    recordFail(category, label, `tsconfig not found at ${tsconfigRelative}`);
    return;
  }
  try {
    execFileSync(process.execPath, [tscBin, '--noEmit', '-p', tsconfigPath], {
      cwd: ROOT_DIR,
      encoding: 'utf8',
      stdio: 'pipe',
    });
    recordPass(category, label, '0 errors');
  } catch (err) {
    const stdout = err.stdout ? String(err.stdout).trim() : '';
    const stderr = err.stderr ? String(err.stderr).trim() : '';
    const detail = [stdout, stderr].filter(Boolean).join('\n').slice(0, 1000) || err.message;
    recordFail(category, label, detail);
  }
}

function collectFilesRecursive(dirPath, baseDir = dirPath) {
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectFilesRecursive(full, baseDir));
    } else if (entry.isFile()) {
      files.push({
        rel: path.relative(baseDir, full).replace(/\\/g, '/'),
        full,
        size: fs.statSync(full).size,
      });
    }
  }
  return files;
}

function main() {
  console.log('==============================================================');
  console.log('  Grid Dash — Automated Release & Play Store Pre-Flight Check');
  console.log('==============================================================');

  if (SHOULD_BUILD) {
    console.log('\n[0/6] Building production bundle (--build)...');
    const viteBin = abs('node_modules/vite/bin/vite.js');
    if (!fs.existsSync(viteBin)) {
      recordFail('Build', 'vite binary', 'node_modules/vite/bin/vite.js not found (run npm install)');
    } else {
      try {
        execFileSync(process.execPath, [viteBin, 'build'], {
          cwd: ROOT_DIR,
          encoding: 'utf8',
          stdio: 'pipe',
        });
        recordPass('Build', 'npx vite build', 'succeeded');
      } catch (err) {
        recordFail('Build', 'npx vite build', String(err.stderr || err.stdout || err.message));
      }
    }
  }

  console.log('\n[1/6] Web Source, Vue 3 Widget, JS Audio/Particles, SQLite & AdMob Checks');
  const requiredWebFiles = [
    'package.json',
    'vite.config.ts',
    'tsconfig.json',
    'index.html',
    'src/types/game.ts',
    'src/engine/shapes.ts',
    'src/engine/audioAndParticles.js',
    'src/db/sqliteDb.ts',
    'src/services/adMobService.ts',
    'src/legal/legalContent.ts',
    'src/styles/game.css',
    'src/vue-widget/LiveStatsWidget.js',
    'src/components/GameBoard.tsx',
    'src/components/LegalAndMobileModal.tsx',
    'src/components/LogoMarks.tsx',
    'src/App.tsx',
    'src/main.tsx',
    'public/logos/logo-1.svg',
    'public/logos/logo-2.svg',
    'public/logos/logo-3.svg',
    'public/logos/logo-4.svg',
    'public/manifest.webmanifest',
    'public/sw.js',
    'scripts/apply-logo.mjs',
    '.github/workflows/ci-cd-playstore.yml',
  ];
  for (const rel of requiredWebFiles) {
    checkFileExists('WebFiles', rel, 20);
  }

  const pkgText = readUtf8IfPresent('package.json');
  if (pkgText) {
    try {
      const pkg = JSON.parse(pkgText);
      if (pkg.name === 'grid-dash' && pkg.type === 'module') {
        recordPass('WebConfig', 'package.json metadata', `name=${pkg.name}, type=${pkg.type}`);
      } else {
        recordFail('WebConfig', 'package.json metadata', `Unexpected name=${pkg.name}, type=${pkg.type}`);
      }
      for (const dep of ['react', 'react-dom', 'vue', 'lucide-react', 'canvas-confetti']) {
        if (!pkg.dependencies?.[dep]) {
          recordFail('WebConfig', `package.json dependency "${dep}"`, 'Missing from dependencies');
        }
      }
      if (
        pkg.dependencies?.react &&
        pkg.dependencies?.['react-dom'] &&
        pkg.dependencies?.vue &&
        pkg.dependencies?.['lucide-react'] &&
        pkg.dependencies?.['canvas-confetti']
      ) {
        recordPass('WebConfig', 'package.json runtime dependencies');
      }
    } catch (err) {
      recordFail('WebConfig', 'package.json parse', err.message);
    }
  }

  const vueText = readUtf8IfPresent('src/vue-widget/LiveStatsWidget.js');
  checkRegex(
    'VueWidget',
    'LiveStatsWidget.js uses Vue 3 createApp/reactive & griddash:state listener',
    vueText,
    /createApp[\s\S]*griddash:state/,
    'Expected Vue 3 createApp and griddash:state event listener'
  );

  const audioText = readUtf8IfPresent('src/engine/audioAndParticles.js');
  checkRegex(
    'AudioEngine',
    'audioAndParticles.js exports required sound/haptic/particle functions',
    audioText,
    /playPickupSound[\s\S]*playPlaceSound[\s\S]*playClearSound[\s\S]*playBombSound[\s\S]*playGameOverSound[\s\S]*triggerHaptic[\s\S]*createBurstParticles/,
    'Missing one or more required exports in src/engine/audioAndParticles.js'
  );

  const dbText = readUtf8IfPresent('src/db/sqliteDb.ts');
  checkRegex(
    'SQLiteDB',
    'sqliteDb.ts exposes gridSqliteDb & wipeAllUserData backed by griddash_sqlite_v1',
    dbText,
    /griddash_sqlite_v1[\s\S]*wipeAllUserData[\s\S]*gridSqliteDb/,
    'Missing expected SQLite storage key or wipeAllUserData/gridSqliteDb exports'
  );
  checkRegex(
    'SQLiteDB',
    'sqliteDb.ts includes adventure_state table & progress persistence',
    dbText,
    /adventure_state[\s\S]*saveAdventureProgress[\s\S]*getAdventureState/,
    'Missing adventure_state persistence in src/db/sqliteDb.ts'
  );

  const adMobText = readUtf8IfPresent('src/services/adMobService.ts');
  checkRegex(
    'AdMob',
    'src/services/adMobService.ts enforces subscriptionsEnabled: false',
    adMobText,
    /subscriptionsEnabled\s*:\s*false/,
    'subscriptionsEnabled must be explicitly false for AdMob-only v1.0 launch'
  );
  checkRegex(
    'AdMob',
    'src/services/adMobService.ts gates personalized ads on explicit consent',
    adMobText,
    /shouldShowPersonalizedAds[\s\S]*explicitConsentPersonalization/,
    'Missing shouldShowPersonalizedAds / explicitConsentPersonalization check'
  );

  const modalText = readUtf8IfPresent('src/components/LegalAndMobileModal.tsx');
  checkRegex(
    'ModernWeb',
    'LegalAndMobileModal.tsx uses native <dialog closedby="any"> + showModal()',
    modalText,
    /<dialog[^>]*closedby=["']any["'][\s\S]*showModal\(/,
    'Missing native <dialog closedby="any"> or showModal() call'
  );

  const logoMarksText = readUtf8IfPresent('src/components/LogoMarks.tsx');
  checkRegex(
    'BrandLogos',
    'LogoMarks.tsx exports LOGO_CONCEPTS (1..4) and GridDashLogo component',
    logoMarksText,
    /LOGO_CONCEPTS[\s\S]*GridDashLogo/,
    'Missing LOGO_CONCEPTS or GridDashLogo in src/components/LogoMarks.tsx'
  );

  for (const n of [1, 2, 3, 4]) {
    const svgText = readUtf8IfPresent(`public/logos/logo-${n}.svg`);
    checkRegex(
      'BrandLogos',
      `public/logos/logo-${n}.svg is valid minimalist SVG (viewBox="0 0 128 128")`,
      svgText,
      /<svg[^>]*viewBox=["']0 0 128 128["'][\s\S]*<\/svg>/,
      `Expected valid SVG with viewBox="0 0 128 128" in public/logos/logo-${n}.svg`
    );
  }

  console.log('\n[2/6] Legal, KVKK, Privacy Policy & app-ads.txt Checks');
  const requiredLegalFiles = [
    'src/legal/legalContent.ts',
    'public/privacy-policy.html',
    'public/kvkk.html',
    'public/account-data-deletion.html',
    'public/app-ads.txt',
    'PLAY_STORE_COMPLIANCE.md',
    'tests/verifyGame.mjs',
  ];
  for (const rel of requiredLegalFiles) {
    checkFileExists('LegalFiles', rel, 50);
  }

  const legalTsText = readUtf8IfPresent('src/legal/legalContent.ts');
  checkRegex(
    'LegalContent',
    'src/legal/legalContent.ts exports KVKK, Acik Riza & Privacy Policy',
    legalTsText,
    /KVKK_AYDINLATMA_METNI[\s\S]*ACIK_RIZA_METNI[\s\S]*GIZLILIK_POLITIKASI/,
    'Missing required legal exports in src/legal/legalContent.ts'
  );

  const appAdsText = readUtf8IfPresent('public/app-ads.txt');
  checkRegex(
    'AdMob',
    'public/app-ads.txt has valid Google AdMob seller record',
    appAdsText,
    /google\.com\s*,\s*pub-[A-Za-z0-9]+\s*,\s*DIRECT\s*,\s*f08c47fec0942fa0/i,
    'Invalid or missing Google AdMob DIRECT entry in public/app-ads.txt'
  );

  console.log('\n[3/6] Mobile (React Native / Expo) & Google Play Console Checks');
  const requiredMobileFiles = [
    'mobile/package.json',
    'mobile/tsconfig.json',
    'mobile/app.json',
    'mobile/eas.json',
    'mobile/src/db/nativeSqlite.ts',
    'mobile/src/engine/audioAndParticles.ts',
    'mobile/src/legal/consentTexts.ts',
    'mobile/App.tsx',
  ];
  for (const rel of requiredMobileFiles) {
    checkFileExists('MobileFiles', rel, 20);
  }

  const mobileDbText = readUtf8IfPresent('mobile/src/db/nativeSqlite.ts');
  checkRegex(
    'MobileSQLite',
    'mobile/src/db/nativeSqlite.ts includes telemetry & saved_session tables',
    mobileDbText,
    /CREATE TABLE IF NOT EXISTS telemetry[\s\S]*CREATE TABLE IF NOT EXISTS saved_session/,
    'Missing telemetry or saved_session table in mobile/src/db/nativeSqlite.ts'
  );

  checkAnyFileExists(
    'MobileFiles',
    'mobile AdMob service',
    ['mobile/src/services/adMobService.ts', 'mobile/src/ads/admobService.ts', 'mobile/src/services/admobService.ts'],
    50
  );

  checkAnyFileExists(
    'MobileFiles',
    'mobile Play Console checklist',
    ['mobile/PLAY_CONSOLE_CHECKLIST.md', 'mobile/PLAY_STORE_CHECKLIST.md'],
    100
  );

  const mobileAdMob = checkAnyFileExists(
    'MobileAdMob',
    'mobile AdMob NPA & zero-subscription check',
    ['mobile/src/services/adMobService.ts', 'mobile/src/ads/admobService.ts', 'mobile/src/services/admobService.ts'],
    50
  );
  if (mobileAdMob) {
    checkRegex(
      'MobileAdMob',
      'mobile AdMob service enforces subscriptionsEnabled=false & requestNonPersonalizedAdsOnly',
      mobileAdMob.text,
      /(subscriptionsEnabled|SUBSCRIPTIONS_ENABLED)\s*[:=]\s*false[\s\S]*requestNonPersonalizedAdsOnly|requestNonPersonalizedAdsOnly[\s\S]*(subscriptionsEnabled|SUBSCRIPTIONS_ENABLED)\s*[:=]\s*false/,
      'Expected subscriptions disabled (false) and requestNonPersonalizedAdsOnly handling'
    );
    checkRegex(
      'MobileAdMob',
      'mobile AdMob service integrates Google UMP AdsConsent',
      mobileAdMob.text,
      /AdsConsent[\s\S]*(gatherConsent[\s\S]*showPrivacyOptionsForm|showPrivacyOptionsForm[\s\S]*gatherConsent)/,
      'Expected AdsConsent.gatherConsent and showPrivacyOptionsForm in mobile AdMob service'
    );
  }

  for (const png of [
    'mobile/assets/icon.png',
    'mobile/assets/adaptive-icon.png',
    'mobile/assets/splash-icon.png',
    'mobile/assets/favicon.png',
    'mobile/assets/store-listing/playstore-icon-512x512.png',
    'mobile/assets/store-listing/playstore-logo-512x512.png',
    'mobile/assets/store-listing/feature-graphic-1024x500.png',
    'mobile/assets/store-listing/phone-1-classic-combo-1080x1920.png',
    'mobile/assets/store-listing/phone-2-adventure-mode-1080x1920.png',
    'mobile/assets/store-listing/phone-3-powerups-bomb-1080x1920.png',
    'mobile/assets/store-listing/phone-4-offline-sqlite-1080x1920.png',
    ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => `mobile/assets/store-listing/500x1024/screen-${n}-500x1024.png`),
    ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => `mobile/assets/store-listing/1024x500/banner-${n}-1024x500.png`),
  ]) {
    checkValidPng('MobileAssets', png);
  }
  checkFileExists('MobileFiles', 'mobile/assets/store-listing/STORE_LISTING_TR_EN.md', 200);

  const appJsonText = readUtf8IfPresent('mobile/app.json');
  if (appJsonText) {
    try {
      const appCfg = JSON.parse(appJsonText);
      const expo = appCfg.expo || {};
      const android = expo.android || {};

      if (android.package === 'com.griddash.blockpuzzle' && Number(android.versionCode) >= 1) {
        recordPass('MobileAppJson', 'Android package & versionCode', `${android.package} (v${expo.version}, code ${android.versionCode})`);
      } else {
        recordFail(
          'MobileAppJson',
          'Android package & versionCode',
          `Expected package=com.griddash.blockpuzzle and versionCode>=1, got package=${android.package}, versionCode=${android.versionCode}`
        );
      }

      const grantedPermissions = Array.isArray(android.permissions) ? android.permissions : [];
      const blockedPermissions = Array.isArray(android.blockedPermissions) ? android.blockedPermissions : [];
      const forbiddenTokens = [
        'RECORD_AUDIO',
        'CAMERA',
        'READ_EXTERNAL_STORAGE',
        'WRITE_EXTERNAL_STORAGE',
        'ACCESS_FINE_LOCATION',
        'ACCESS_COARSE_LOCATION',
        'READ_CONTACTS',
      ];

      const leaked = grantedPermissions.filter((perm) =>
        forbiddenTokens.some((token) => String(perm).toUpperCase().includes(token))
      );
      if (leaked.length > 0) {
        recordFail(
          'AndroidPermissions',
          'Forbidden permissions absent from expo.android.permissions',
          `Forbidden permissions found: ${leaked.join(', ')}`
        );
      } else {
        recordPass(
          'AndroidPermissions',
          'No forbidden permissions (RECORD_AUDIO, CAMERA, READ_EXTERNAL_STORAGE, etc.)',
          `granted=[${grantedPermissions.join(', ')}]`
        );
      }

      const coreBlocked = ['RECORD_AUDIO', 'CAMERA', 'READ_EXTERNAL_STORAGE'];
      const missingBlocked = coreBlocked.filter(
        (token) => !blockedPermissions.some((b) => String(b).toUpperCase().includes(token))
      );
      if (missingBlocked.length > 0) {
        recordFail(
          'AndroidPermissions',
          'blockedPermissions explicitly blocks sensitive permissions',
          `Missing from expo.android.blockedPermissions: ${missingBlocked.join(', ')}`
        );
      } else {
        recordPass('AndroidPermissions', 'blockedPermissions defense-in-depth verified');
      }
    } catch (err) {
      recordFail('MobileAppJson', 'mobile/app.json parse', err.message);
    }
  }

  const easJsonText = readUtf8IfPresent('mobile/eas.json');
  if (easJsonText) {
    try {
      const easCfg = JSON.parse(easJsonText);
      const buildType = easCfg?.build?.production?.android?.buildType;
      if (buildType === 'app-bundle') {
        recordPass('MobileEasJson', 'eas.json production buildType is app-bundle (.aab)');
      } else {
        recordFail('MobileEasJson', 'eas.json production buildType', `Expected "app-bundle", got "${buildType}"`);
      }
    } catch (err) {
      recordFail('MobileEasJson', 'mobile/eas.json parse', err.message);
    }
  }

  console.log('\n[4/6] TypeScript Verification (Root & Mobile)');
  runTscCheck('TypeScript', 'Root npx tsc --noEmit', 'node_modules/typescript/bin/tsc', 'tsconfig.json');

  if (fs.existsSync(abs('mobile/node_modules/typescript/bin/tsc'))) {
    runTscCheck(
      'TypeScript',
      'Mobile npx tsc --noEmit',
      'mobile/node_modules/typescript/bin/tsc',
      'mobile/tsconfig.json'
    );
  } else {
    console.log('  [INFO] mobile/node_modules/typescript not installed; skipping mobile tsc check.');
  }

  console.log('\n[5/6] dist/ Production Bundle Integrity & Size Metrics');
  const distDir = abs('dist');
  if (!fs.existsSync(distDir) || !fs.statSync(distDir).isDirectory()) {
    recordFail('DistBundle', 'dist/ directory', 'Missing dist/ folder — run `npm run build` or `npx vite build` first');
  } else {
    const requiredDistFiles = [
      'dist/index.html',
      'dist/privacy-policy.html',
      'dist/kvkk.html',
      'dist/account-data-deletion.html',
      'dist/app-ads.txt',
      'dist/manifest.webmanifest',
      'dist/sw.js',
      'dist/logos/logo-1.svg',
      'dist/logos/logo-2.svg',
      'dist/logos/logo-3.svg',
      'dist/logos/logo-4.svg',
    ];
    for (const rel of requiredDistFiles) {
      checkFileExists('DistBundle', rel, 20);
    }

    const distAssetsDir = abs('dist/assets');
    if (!fs.existsSync(distAssetsDir) || !fs.statSync(distAssetsDir).isDirectory()) {
      recordFail('DistBundle', 'dist/assets directory', 'Missing dist/assets folder');
    } else {
      const allDistFiles = collectFilesRecursive(distDir);
      const jsBundles = allDistFiles.filter((f) => f.rel.startsWith('assets/') && f.rel.endsWith('.js'));
      const cssBundles = allDistFiles.filter((f) => f.rel.startsWith('assets/') && f.rel.endsWith('.css'));

      if (jsBundles.length === 0) {
        recordFail('DistBundle', 'dist/assets/*.js', 'No compiled JavaScript bundle found in dist/assets');
      } else {
        const jsTotal = jsBundles.reduce((sum, f) => sum + f.size, 0);
        recordPass('DistBundle', 'Built JS bundles', `${jsBundles.length} file(s), ${formatKb(jsTotal)}`);
      }

      if (cssBundles.length === 0) {
        recordFail('DistBundle', 'dist/assets/*.css', 'No compiled CSS bundle found in dist/assets');
      } else {
        const cssTotal = cssBundles.reduce((sum, f) => sum + f.size, 0);
        recordPass('DistBundle', 'Built CSS bundles', `${cssBundles.length} file(s), ${formatKb(cssTotal)}`);
      }

      const distIndexHtml = readUtf8IfPresent('dist/index.html');
      if (distIndexHtml) {
        const assetRefs = [...distIndexHtml.matchAll(/(?:src|href)=["']\/?(assets\/[^"']+)["']/g)].map((m) => m[1]);
        if (assetRefs.length === 0) {
          recordFail('DistBundle', 'dist/index.html asset references', 'No /assets/ script or stylesheet tags found');
        } else {
          const missingRefs = assetRefs.filter((ref) => !fs.existsSync(path.join(distDir, ref)));
          if (missingRefs.length > 0) {
            recordFail('DistBundle', 'dist/index.html asset references', `Broken refs: ${missingRefs.join(', ')}`);
          } else {
            recordPass('DistBundle', 'dist/index.html asset references verified', `${assetRefs.length} asset(s)`);
          }
        }
      }

      const totalDistBytes = allDistFiles.reduce((sum, f) => sum + f.size, 0);
      console.log('\n  --- dist/ Size Breakdown ---');
      for (const file of allDistFiles.sort((a, b) => a.rel.localeCompare(b.rel))) {
        console.log(`    ${file.rel.padEnd(42)} ${String(file.size).padStart(9)} B  (${formatKb(file.size)})`);
      }
      console.log(`    ${'TOTAL'.padEnd(42)} ${String(totalDistBytes).padStart(9)} B  (${formatKb(totalDistBytes)})`);
    }
  }

  console.log('\n[6/6] Summary');
  const passedCount = results.filter((r) => r.ok).length;
  const failedCount = failures.length;
  console.log(`  Checks passed: ${passedCount}`);
  console.log(`  Checks failed: ${failedCount}`);

  if (failedCount > 0) {
    console.error('\n  Failure List:');
    failures.forEach((msg, idx) => {
      console.error(`    ${idx + 1}. ${msg}`);
    });
    process.exitCode = 1;
    return;
  }

  console.log('\n  ALL RELEASE CHECKS PASSED (EXIT 0).');
}

main();
