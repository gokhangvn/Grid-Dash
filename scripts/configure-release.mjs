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

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const dryRun = opts['dry-run'] === 'true';

  if (opts.help === 'true' || Object.keys(opts).length === 0) {
    console.log(`Grid Dash — Play Console & AdMob Release Configurator

Usage:
  npm run configure:release -- \\
    --publisher "Şirket / Geliştirici Adı" \\
    --email "destek@alanadiniz.com" \\
    --admob-pub "pub-1234567890123456" \\
    --android-app-id "ca-app-pub-1234567890123456~1111111111" \\
    --banner-id "ca-app-pub-1234567890123456/2222222222" \\
    --interstitial-id "ca-app-pub-1234567890123456/3333333333" \\
    --rewarded-id "ca-app-pub-1234567890123456/4444444444" \\
    [--dry-run]`);
    return;
  }

  const updatedFiles = [];

  if (opts.publisher) {
    const pub = opts.publisher.trim();
    for (const rel of [
      'src/legal/legalContent.ts',
      'mobile/src/legal/consentTexts.ts',
      'public/kvkk.html',
      'public/privacy-policy.html',
    ]) {
      if (replaceRegexInFile(rel, [[/Grid Dash Interactive Studio/g, pub]], dryRun)) {
        updatedFiles.push(rel);
      }
    }
  }

  if (opts.email) {
    const email = opts.email.trim();
    for (const rel of [
      'src/legal/legalContent.ts',
      'mobile/src/legal/consentTexts.ts',
      'public/kvkk.html',
      'public/privacy-policy.html',
      'public/account-data-deletion.html',
    ]) {
      if (replaceRegexInFile(rel, [[/privacy@griddash\.app/g, email]], dryRun)) {
        updatedFiles.push(rel);
      }
    }
  }

  if (opts['admob-pub']) {
    const pubId = opts['admob-pub'].trim();
    if (!/^pub-[A-Za-z0-9]+$/.test(pubId)) {
      throw new Error(`Invalid --admob-pub "${pubId}". Expected format: pub-XXXXXXXXXXXXXXXX`);
    }
    if (
      replaceRegexInFile(
        'public/app-ads.txt',
        [[/google\.com,\s*pub-[A-Za-z0-9]+,\s*DIRECT,\s*f08c47fec0942fa0/i, `google.com, ${pubId}, DIRECT, f08c47fec0942fa0`]],
        dryRun
      )
    ) {
      updatedFiles.push('public/app-ads.txt');
    }
  }

  if (opts['android-app-id']) {
    const appId = opts['android-app-id'].trim();
    const appJsonPath = path.join(ROOT_DIR, 'mobile/app.json');
    const appCfg = JSON.parse(fs.readFileSync(appJsonPath, 'utf8'));
    if (Array.isArray(appCfg.expo?.plugins)) {
      appCfg.expo.plugins = appCfg.expo.plugins.map((entry) => {
        if (Array.isArray(entry) && entry[0] === 'react-native-google-mobile-ads' && entry[1]) {
          return [entry[0], { ...entry[1], androidAppId: appId }];
        }
        return entry;
      });
    }
    if (appCfg['react-native-google-mobile-ads']) {
      appCfg['react-native-google-mobile-ads'].android_app_id = appId;
    }
    if (!dryRun) {
      fs.writeFileSync(appJsonPath, `${JSON.stringify(appCfg, null, 2)}\n`, 'utf8');
    }
    updatedFiles.push('mobile/app.json');
  }

  const webEnv = [];
  const mobileEnv = [];
  if (opts['android-app-id']) {
    webEnv.push(`VITE_ADMOB_APP_ID=${opts['android-app-id'].trim()}`);
    mobileEnv.push(`ADMOB_ANDROID_APP_ID=${opts['android-app-id'].trim()}`);
  }
  if (opts['banner-id']) {
    const v = opts['banner-id'].trim();
    webEnv.push(`VITE_ADMOB_BANNER_ID=${v}`);
    mobileEnv.push(`EXPO_PUBLIC_ADMOB_BANNER_ID=${v}`);
  }
  if (opts['interstitial-id']) {
    const v = opts['interstitial-id'].trim();
    webEnv.push(`VITE_ADMOB_INTERSTITIAL_ID=${v}`);
    mobileEnv.push(`EXPO_PUBLIC_ADMOB_INTERSTITIAL_ID=${v}`);
  }
  if (opts['rewarded-id']) {
    const v = opts['rewarded-id'].trim();
    webEnv.push(`VITE_ADMOB_REWARDED_ID=${v}`);
    mobileEnv.push(`EXPO_PUBLIC_ADMOB_REWARDED_ID=${v}`);
  }

  if (webEnv.length > 0 && !dryRun) {
    fs.writeFileSync(path.join(ROOT_DIR, '.env.local'), `${webEnv.join('\n')}\n`, 'utf8');
    updatedFiles.push('.env.local');
  }
  if (mobileEnv.length > 0 && !dryRun) {
    fs.writeFileSync(path.join(ROOT_DIR, 'mobile/.env.local'), `${mobileEnv.join('\n')}\n`, 'utf8');
    updatedFiles.push('mobile/.env.local');
  }

  const unique = [...new Set(updatedFiles)];
  console.log(`${dryRun ? '[DRY RUN] ' : ''}Updated ${unique.length} file(s):`);
  unique.forEach((f) => console.log(`  - ${f}`));
}

main();
