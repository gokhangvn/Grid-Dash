import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

function parseArgs(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith('--')) continue;
    const eq = arg.indexOf('=');
    if (eq !== -1) {
      opts[arg.slice(2, eq)] = arg.slice(eq + 1);
    } else if (argv[i + 1] && !argv[i + 1].startsWith('--')) {
      opts[arg.slice(2)] = argv[++i];
    } else {
      opts[arg.slice(2)] = 'true';
    }
  }
  return opts;
}

function normalizePublisherId(raw) {
  const value = raw.trim();
  if (/^pub-[A-Za-z0-9]+$/.test(value)) {
    return value;
  }
  const caMatch = value.match(/^ca-app-(pub-[A-Za-z0-9]+)(?:[~\/].*)?$/);
  if (caMatch) {
    return caMatch[1];
  }
  if (/^\d{10,22}$/.test(value)) {
    return `pub-${value}`;
  }
  throw new Error(
    `Invalid --admob-pub "${raw}". Expected "pub-XXXXXXXXXXXXXXXX", "ca-app-pub-XXXXXXXXXXXXXXXX", or raw digits.`
  );
}

function derivePublisherFromAppId(appId) {
  const m = String(appId || '').trim().match(/^ca-app-(pub-[A-Za-z0-9]+)~[A-Za-z0-9]+$/);
  return m ? m[1] : null;
}

function replaceRegexInFile(relPath, replacers, dryRun) {
  const fullPath = path.join(ROOT_DIR, relPath);
  if (!fs.existsSync(fullPath)) return false;
  let content = fs.readFileSync(fullPath, 'utf8');
  let changed = false;

  for (const [pattern, replacement] of replacers) {
    const next = content.replace(pattern, replacement);
    if (next !== content) {
      content = next;
      changed = true;
    }
  }

  if (changed && !dryRun) {
    fs.writeFileSync(fullPath, content, 'utf8');
  }
  return changed;
}

function readAdmobConfig() {
  const configPath = path.join(ROOT_DIR, 'admob.config.json');
  if (fs.existsSync(configPath)) {
    return JSON.parse(fs.readFileSync(configPath, 'utf8'));
  }
  return {
    publisherId: 'pub-3940256099942544',
    androidAppId: 'ca-app-pub-3940256099942544~3347511713',
    iosAppId: 'ca-app-pub-3940256099942544~1458002511',
    webAdUnits: {
      banner: 'ca-app-pub-3940256099942544/6300978111',
      interstitial: 'ca-app-pub-3940256099942544/1033173712',
      rewarded: 'ca-app-pub-3940256099942544/5224354917',
    },
    androidAdUnits: {
      banner: 'ca-app-pub-3940256099942544/9214589741',
      interstitial: 'ca-app-pub-3940256099942544/1033173712',
      rewarded: 'ca-app-pub-3940256099942544/5224354917',
    },
    publisherName: 'Grid Dash Interactive Studio',
    contactEmail: 'privacy@griddash.app',
  };
}

function writeEnvFile(relPath, headerLines, entries, dryRun) {
  const fullPath = path.join(ROOT_DIR, relPath);
  const body = Object.entries(entries)
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');
  const nextContent = `${headerLines.join('\n')}\n\n${body}\n`;
  const prevContent = fs.existsSync(fullPath) ? fs.readFileSync(fullPath, 'utf8') : null;
  if (prevContent === nextContent) return false;
  if (!dryRun) {
    fs.writeFileSync(fullPath, nextContent, 'utf8');
  }
  return true;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const dryRun = opts['dry-run'] === 'true';

  if (opts.help === 'true' || Object.keys(opts).length === 0) {
    console.log(`Grid Dash — Play Console & AdMob Release Configurator

Usage:
  npm run configure:release -- \\
    [--admob-pub "pub-1234567890123456 | ca-app-pub-1234567890123456 | 1234567890123456"] \\
    [--android-app-id "ca-app-pub-1234567890123456~1111111111"] \\
    [--ios-app-id "ca-app-pub-1234567890123456~5555555555"] \\
    [--banner-id "ca-app-pub-1234567890123456/2222222222"] \\
    [--interstitial-id "ca-app-pub-1234567890123456/3333333333"] \\
    [--rewarded-id "ca-app-pub-1234567890123456/4444444444"] \\
    [--web-banner-id "..."] [--web-interstitial-id "..."] [--web-rewarded-id "..."] \\
    [--publisher "Şirket / Geliştirici Adı"] \\
    [--email "destek@alanadiniz.com"] \\
    [--dry-run]`);
    return;
  }

  const updatedFiles = [];
  const config = readAdmobConfig();
  let configChanged = false;

  if (opts.publisher) {
    const pub = opts.publisher.trim();
    const prevPub = config.publisherName || 'Grid Dash Interactive Studio';
    for (const rel of [
      'src/legal/legalContent.ts',
      'mobile/src/legal/consentTexts.ts',
      'public/kvkk.html',
      'public/privacy-policy.html',
    ]) {
      const pattern = new RegExp(prevPub.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g');
      if (replaceRegexInFile(rel, [[pattern, pub]], dryRun)) {
        updatedFiles.push(rel);
      }
    }
    if (config.publisherName !== pub) {
      config.publisherName = pub;
      configChanged = true;
    }
  }

  if (opts.email) {
    const email = opts.email.trim();
    const prevEmail = config.contactEmail || 'privacy@griddash.app';
    for (const rel of [
      'src/legal/legalContent.ts',
      'mobile/src/legal/consentTexts.ts',
      'public/kvkk.html',
      'public/privacy-policy.html',
      'public/account-data-deletion.html',
    ]) {
      const pattern = new RegExp(prevEmail.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g');
      if (replaceRegexInFile(rel, [[pattern, email]], dryRun)) {
        updatedFiles.push(rel);
      }
    }
    if (config.contactEmail !== email) {
      config.contactEmail = email;
      configChanged = true;
    }
  }

  const resolvedPubId = opts['admob-pub']
    ? normalizePublisherId(opts['admob-pub'])
    : derivePublisherFromAppId(opts['android-app-id']) ||
      derivePublisherFromAppId(opts['ios-app-id']);

  if (resolvedPubId) {
    if (
      replaceRegexInFile(
        'public/app-ads.txt',
        [[/google\.com,\s*pub-[A-Za-z0-9]+,\s*DIRECT,\s*f08c47fec0942fa0/i, `google.com, ${resolvedPubId}, DIRECT, f08c47fec0942fa0`]],
        dryRun
      )
    ) {
      updatedFiles.push('public/app-ads.txt');
    }
    if (config.publisherId !== resolvedPubId) {
      config.publisherId = resolvedPubId;
      configChanged = true;
    }
  }

  if (opts['android-app-id']) {
    const appId = opts['android-app-id'].trim();
    if (config.androidAppId !== appId) {
      config.androidAppId = appId;
      configChanged = true;
    }
  }

  if (opts['ios-app-id']) {
    const iosId = opts['ios-app-id'].trim();
    if (config.iosAppId !== iosId) {
      config.iosAppId = iosId;
      configChanged = true;
    }
  }

  if (opts['banner-id']) {
    const v = opts['banner-id'].trim();
    config.androidAdUnits.banner = v;
    config.webAdUnits.banner = opts['web-banner-id'] ? opts['web-banner-id'].trim() : v;
    configChanged = true;
  } else if (opts['web-banner-id']) {
    config.webAdUnits.banner = opts['web-banner-id'].trim();
    configChanged = true;
  }

  if (opts['interstitial-id']) {
    const v = opts['interstitial-id'].trim();
    config.androidAdUnits.interstitial = v;
    config.webAdUnits.interstitial = opts['web-interstitial-id']
      ? opts['web-interstitial-id'].trim()
      : v;
    configChanged = true;
  } else if (opts['web-interstitial-id']) {
    config.webAdUnits.interstitial = opts['web-interstitial-id'].trim();
    configChanged = true;
  }

  if (opts['rewarded-id']) {
    const v = opts['rewarded-id'].trim();
    config.androidAdUnits.rewarded = v;
    config.webAdUnits.rewarded = opts['web-rewarded-id'] ? opts['web-rewarded-id'].trim() : v;
    configChanged = true;
  } else if (opts['web-rewarded-id']) {
    config.webAdUnits.rewarded = opts['web-rewarded-id'].trim();
    configChanged = true;
  }

  if (opts['android-app-id'] || opts['ios-app-id']) {
    const appJsonPath = path.join(ROOT_DIR, 'mobile/app.json');
    const appCfg = JSON.parse(fs.readFileSync(appJsonPath, 'utf8'));
    if (Array.isArray(appCfg.expo?.plugins)) {
      appCfg.expo.plugins = appCfg.expo.plugins.map((entry) => {
        if (Array.isArray(entry) && entry[0] === 'react-native-google-mobile-ads' && entry[1]) {
          return [
            entry[0],
            {
              ...entry[1],
              androidAppId: config.androidAppId,
              iosAppId: config.iosAppId,
            },
          ];
        }
        return entry;
      });
    }
    if (appCfg['react-native-google-mobile-ads']) {
      appCfg['react-native-google-mobile-ads'].android_app_id = config.androidAppId;
      appCfg['react-native-google-mobile-ads'].ios_app_id = config.iosAppId;
    }
    if (!dryRun) {
      fs.writeFileSync(appJsonPath, `${JSON.stringify(appCfg, null, 2)}\n`, 'utf8');
    }
    updatedFiles.push('mobile/app.json');
  }

  if (configChanged) {
    if (!dryRun) {
      fs.writeFileSync(
        path.join(ROOT_DIR, 'admob.config.json'),
        `${JSON.stringify(config, null, 2)}\n`,
        'utf8'
      );
    }
    updatedFiles.push('admob.config.json');
  }

  const shouldSyncEnv =
    configChanged ||
    Boolean(
      resolvedPubId ||
        opts['android-app-id'] ||
        opts['ios-app-id'] ||
        opts['banner-id'] ||
        opts['interstitial-id'] ||
        opts['rewarded-id'] ||
        opts['web-banner-id'] ||
        opts['web-interstitial-id'] ||
        opts['web-rewarded-id']
    );

  if (shouldSyncEnv) {
    if (
      writeEnvFile(
        '.env.local',
        [
          '# Grid Dash Web — Google AdMob Environment Configuration',
          '# Updated automatically via `npm run configure:release`',
        ],
        {
          VITE_ADMOB_PUBLISHER_ID: config.publisherId,
          VITE_ADMOB_APP_ID: config.androidAppId,
          VITE_ADMOB_BANNER_ID: config.webAdUnits.banner,
          VITE_ADMOB_INTERSTITIAL_ID: config.webAdUnits.interstitial,
          VITE_ADMOB_REWARDED_ID: config.webAdUnits.rewarded,
        },
        dryRun
      )
    ) {
      updatedFiles.push('.env.local');
    }

    if (
      writeEnvFile(
        'mobile/.env.local',
        [
          '# Grid Dash Mobile (Expo / Android Play Console) — Google AdMob Environment Configuration',
          '# Updated automatically via `npm run configure:release`',
        ],
        {
          EXPO_PUBLIC_ADMOB_PUBLISHER_ID: config.publisherId,
          ADMOB_ANDROID_APP_ID: config.androidAppId,
          ADMOB_IOS_APP_ID: config.iosAppId,
          EXPO_PUBLIC_ADMOB_BANNER_ID: config.androidAdUnits.banner,
          EXPO_PUBLIC_ADMOB_INTERSTITIAL_ID: config.androidAdUnits.interstitial,
          EXPO_PUBLIC_ADMOB_REWARDED_ID: config.androidAdUnits.rewarded,
        },
        dryRun
      )
    ) {
      updatedFiles.push('mobile/.env.local');
    }
  }

  const unique = [...new Set(updatedFiles)];
  console.log(`${dryRun ? '[DRY RUN] ' : ''}Updated ${unique.length} file(s):`);
  unique.forEach((f) => console.log(`  - ${f}`));
}

main();
