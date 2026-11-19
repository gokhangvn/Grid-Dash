import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TurboModuleRegistry, View } from 'react-native';
import type * as GoogleMobileAdsModuleType from 'react-native-google-mobile-ads';
import { getConsent, type MobileConsentPreferences } from '../db/nativeSqlite';

/**
 * Aktif abonelik / IAP satışı şu an KAPALIDIR.
 * Gelir modeli yalnızca Google AdMob reklamlarına dayanır.
 * İleride abonelik / reklamsız paket ekleneceğinde SubscriptionEntitlementProvider arayüzü uygulanır.
 */
export const SUBSCRIPTIONS_ENABLED = false;

export interface SubscriptionEntitlementProvider {
  readonly subscriptionsEnabled: boolean;
  readonly providerName: string;
  hasAdFreeEntitlement(): Promise<boolean>;
}

export const defaultNoSubscriptionProvider: SubscriptionEntitlementProvider = {
  subscriptionsEnabled: false,
  providerName: 'none',
  async hasAdFreeEntitlement(): Promise<boolean> {
    return false;
  },
};

export const ADMOB_OFFICIAL_TEST_IDS = {
  APP_ID_ANDROID: 'ca-app-pub-3940256099942544~3347511713',
  BANNER_ANDROID: 'ca-app-pub-3940256099942544/6300978111',
  ADAPTIVE_BANNER_ANDROID: 'ca-app-pub-3940256099942544/9214589741',
  INTERSTITIAL_ANDROID: 'ca-app-pub-3940256099942544/1033173712',
  REWARDED_ANDROID: 'ca-app-pub-3940256099942544/5224354917',
} as const;

// Production'a çıkmadan önce EAS Secrets (EXPO_PUBLIC_ADMOB_*) veya doğrudan gerçek ID'lerle güncelleyin
export const ADMOB_UNIT_IDS = {
  banner:
    process.env.EXPO_PUBLIC_ADMOB_BANNER_ID ||
    ADMOB_OFFICIAL_TEST_IDS.ADAPTIVE_BANNER_ANDROID,
  interstitial:
    process.env.EXPO_PUBLIC_ADMOB_INTERSTITIAL_ID ||
    ADMOB_OFFICIAL_TEST_IDS.INTERSTITIAL_ANDROID,
  rewarded:
    process.env.EXPO_PUBLIC_ADMOB_REWARDED_ID ||
    ADMOB_OFFICIAL_TEST_IDS.REWARDED_ANDROID,
} as const;

export const INTERSTITIAL_COOLDOWN_MS = 90_000;
export const MIN_ROUNDS_BETWEEN_INTERSTITIAL = 2;

export type RewardedPurpose = 'revive' | 'powerup';

export interface FallbackTestAdRequest {
  kind: 'interstitial' | 'rewarded';
  purpose?: RewardedPurpose;
  unitId: string;
  nonPersonalizedOnly: boolean;
  resolve: (result: { shown: boolean; rewarded: boolean; mode: 'native-admob' | 'expo-go-fallback' }) => void;
}

type FallbackAdHandler = (req: FallbackTestAdRequest) => void;
type GoogleAdsNamespace = typeof GoogleMobileAdsModuleType;

let cachedAdsModule: GoogleAdsNamespace | null | undefined;
let sdkInitialized = false;
let lastInterstitialTimestamp = 0;
let completedRoundsSinceInterstitial = 0;
let entitlementProvider: SubscriptionEntitlementProvider = defaultNoSubscriptionProvider;
let fallbackHandler: FallbackAdHandler | null = null;

function getNativeAdsModule(): GoogleAdsNamespace | null {
  if (cachedAdsModule !== undefined) {
    return cachedAdsModule;
  }
  try {
    // TurboModuleRegistry.get (getEnforcing DEĞİL!) Expo Go'da native modül yoksa çökmeden null döner
    const nativeTurbo = TurboModuleRegistry.get('RNGoogleMobileAdsModule');
    if (!nativeTurbo) {
      cachedAdsModule = null;
      return null;
    }
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('react-native-google-mobile-ads') as GoogleAdsNamespace;
    cachedAdsModule = mod;
    return mod;
  } catch {
    cachedAdsModule = null;
    return null;
  }
}

export function isNativeAdMobAvailable(): boolean {
  return getNativeAdsModule() !== null;
}

export function getAdRequestOptions(consentOverride?: MobileConsentPreferences | null): {
  requestNonPersonalizedAdsOnly: boolean;
} {
  const consent = consentOverride !== undefined ? consentOverride : getConsent();
  const personalizedAllowed = Boolean(
    consent?.kvkkAccepted && consent?.explicitConsentPersonalization
  );
  return {
    requestNonPersonalizedAdsOnly: !personalizedAllowed,
  };
}

export function registerFallbackTestAdHandler(handler: FallbackAdHandler | null): void {
  fallbackHandler = handler;
}

export function setSubscriptionEntitlementProvider(
  provider: SubscriptionEntitlementProvider
): void {
  entitlementProvider = provider;
}

export function getMonetizationStatus() {
  const { requestNonPersonalizedAdsOnly } = getAdRequestOptions();
  return {
    provider: 'google-admob' as const,
    subscriptionsEnabled: SUBSCRIPTIONS_ENABLED,
    entitlementProvider: entitlementProvider.providerName,
    nativeSdkLoaded: isNativeAdMobAvailable(),
    requestNonPersonalizedAdsOnly,
    unitIds: ADMOB_UNIT_IDS,
  };
}

export async function shouldSuppressAds(): Promise<boolean> {
  if (!SUBSCRIPTIONS_ENABLED) return false;
  return entitlementProvider.hasAdFreeEntitlement();
}

export async function initializeAdMobSdk(): Promise<{
  mode: 'native-admob' | 'expo-go-fallback';
  nonPersonalizedOnly: boolean;
}> {
  const { requestNonPersonalizedAdsOnly } = getAdRequestOptions();
  const ads = getNativeAdsModule();
  if (!ads) {
    return { mode: 'expo-go-fallback', nonPersonalizedOnly: requestNonPersonalizedAdsOnly };
  }

  if (!sdkInitialized) {
    try {
      await ads.default().setRequestConfiguration({
        maxAdContentRating: ads.MaxAdContentRating.T,
        tagForChildDirectedTreatment: false,
        tagForUnderAgeOfConsent: false,
      });
      await ads.default().initialize();
      sdkInitialized = true;
    } catch {
      return { mode: 'expo-go-fallback', nonPersonalizedOnly: requestNonPersonalizedAdsOnly };
    }
  }

  return { mode: 'native-admob', nonPersonalizedOnly: requestNonPersonalizedAdsOnly };
}

export function recordRoundFinished(): void {
  completedRoundsSinceInterstitial += 1;
}

export function canShowInterstitialNow(): boolean {
  const now = Date.now();
  if (completedRoundsSinceInterstitial < MIN_ROUNDS_BETWEEN_INTERSTITIAL) {
    return false;
  }
  if (lastInterstitialTimestamp > 0 && now - lastInterstitialTimestamp < INTERSTITIAL_COOLDOWN_MS) {
    return false;
  }
  return true;
}

/**
 * Tur bitiminde (asla oyun hamlesi sırasında değil!) sıklık sınırına tabi Geçiş Reklamı gösterir.
 */
export async function showBetweenRoundsInterstitial(): Promise<{
  shown: boolean;
  mode: 'native-admob' | 'expo-go-fallback' | 'skipped';
}> {
  if (await shouldSuppressAds()) {
    return { shown: false, mode: 'skipped' };
  }
  if (!canShowInterstitialNow()) {
    return { shown: false, mode: 'skipped' };
  }

  const { requestNonPersonalizedAdsOnly } = getAdRequestOptions();
  const ads = getNativeAdsModule();

  if (!ads) {
    if (!fallbackHandler) {
      return { shown: false, mode: 'skipped' };
    }
    const res = await new Promise<{ shown: boolean; rewarded: boolean }>((resolve) => {
      fallbackHandler?.({
        kind: 'interstitial',
        unitId: ADMOB_UNIT_IDS.interstitial,
        nonPersonalizedOnly: requestNonPersonalizedAdsOnly,
        resolve,
      });
    });
    if (res.shown) {
      lastInterstitialTimestamp = Date.now();
      completedRoundsSinceInterstitial = 0;
    }
    return { shown: res.shown, mode: 'expo-go-fallback' };
  }

  await initializeAdMobSdk();

  return new Promise((resolve) => {
    const unitId = __DEV__ ? ads.TestIds.INTERSTITIAL : ADMOB_UNIT_IDS.interstitial;
    const interstitial = ads.InterstitialAd.createForAdRequest(unitId, {
      requestNonPersonalizedAdsOnly,
    });

    let settled = false;
    const finish = (shown: boolean) => {
      if (settled) return;
      settled = true;
      unsubLoaded();
      unsubClosed();
      unsubError();
      clearTimeout(timeoutId);
      resolve({ shown, mode: 'native-admob' });
    };

    const timeoutId = setTimeout(() => finish(false), 6000);

    const unsubLoaded = interstitial.addAdEventListener(ads.AdEventType.LOADED, () => {
      try {
        interstitial.show();
      } catch {
        finish(false);
      }
    });

    const unsubClosed = interstitial.addAdEventListener(ads.AdEventType.CLOSED, () => {
      lastInterstitialTimestamp = Date.now();
      completedRoundsSinceInterstitial = 0;
      finish(true);
    });

    const unsubError = interstitial.addAdEventListener(ads.AdEventType.ERROR, () => {
      finish(false);
    });

    interstitial.load();
  });
}

/**
 * Yalnızca kullanıcının açık dokunuşuyla (1x Game Over Revive veya Güç Paketi) Ödüllü Reklam açar.
 */
export async function showRewardedAd(purpose: RewardedPurpose): Promise<{
  rewarded: boolean;
  mode: 'native-admob' | 'expo-go-fallback';
}> {
  if (await shouldSuppressAds()) {
    return { rewarded: true, mode: 'expo-go-fallback' };
  }

  const { requestNonPersonalizedAdsOnly } = getAdRequestOptions();
  const ads = getNativeAdsModule();

  if (!ads) {
    if (!fallbackHandler) {
      return { rewarded: false, mode: 'expo-go-fallback' };
    }
    const res = await new Promise<{ shown: boolean; rewarded: boolean }>((resolve) => {
      fallbackHandler?.({
        kind: 'rewarded',
        purpose,
        unitId: ADMOB_UNIT_IDS.rewarded,
        nonPersonalizedOnly: requestNonPersonalizedAdsOnly,
        resolve,
      });
    });
    return { rewarded: res.rewarded, mode: 'expo-go-fallback' };
  }

  await initializeAdMobSdk();

  return new Promise((resolve) => {
    const unitId = __DEV__ ? ads.TestIds.REWARDED : ADMOB_UNIT_IDS.rewarded;
    const rewardedAd = ads.RewardedAd.createForAdRequest(unitId, {
      requestNonPersonalizedAdsOnly,
    });

    let earned = false;
    let settled = false;

    const finish = () => {
      if (settled) return;
      settled = true;
      unsubLoaded();
      unsubEarned();
      unsubClosed();
      unsubError();
      clearTimeout(timeoutId);
      resolve({ rewarded: earned, mode: 'native-admob' });
    };

    const timeoutId = setTimeout(() => finish(), 9000);

    const unsubLoaded = rewardedAd.addAdEventListener(
      ads.RewardedAdEventType.LOADED,
      () => {
        try {
          rewardedAd.show();
        } catch {
          finish();
        }
      }
    );

    const unsubEarned = rewardedAd.addAdEventListener(
      ads.RewardedAdEventType.EARNED_REWARD,
      () => {
        earned = true;
      }
    );

    const unsubClosed = rewardedAd.addAdEventListener(ads.AdEventType.CLOSED, () => {
      finish();
    });

    const unsubError = rewardedAd.addAdEventListener(ads.AdEventType.ERROR, () => {
      finish();
    });

    rewardedAd.load();
  });
}

export interface AdMobBannerSlotProps {
  nonPersonalizedOnly: boolean;
  consentReady: boolean;
}

/**
 * Taş tepsisinin ALTINDA fiziksel boşlukla ayrılmış alt Banner bileşeni.
 * Native SDK yoksa (Expo Go) test önizleme bandı gösterir; native .aab içinde gerçek BannerAd kullanır.
 */
export const AdMobBannerSlot: React.FC<AdMobBannerSlotProps> = ({
  nonPersonalizedOnly,
  consentReady,
}) => {
  const [adFailed, setAdFailed] = useState(false);
  const [suppressed, setSuppressed] = useState(false);

  useEffect(() => {
    let active = true;
    shouldSuppressAds().then((res) => {
      if (active) setSuppressed(res);
    });
    return () => {
      active = false;
    };
  }, []);

  if (!consentReady || suppressed) {
    return null;
  }

  const ads = getNativeAdsModule();
  if (!ads || adFailed) {
    return React.createElement(
      View,
      { style: bannerStyles.fallbackContainer },
      React.createElement(
        View,
        { style: bannerStyles.badge },
        React.createElement(Text, { style: bannerStyles.badgeText }, 'ADMOB TEST')
      ),
      React.createElement(
        View,
        { style: bannerStyles.textWrap },
        React.createElement(
          Text,
          { style: bannerStyles.title, numberOfLines: 1 },
          nonPersonalizedOnly
            ? 'Banner Reklam Alanı (Kişiselleştirilmemiş / NPA)'
            : 'Banner Reklam Alanı (Kişiselleştirilmiş Rızalı)'
        ),
        React.createElement(
          Text,
          { style: bannerStyles.sub, numberOfLines: 1 },
          `Unit: ${ADMOB_UNIT_IDS.banner} • Expo Go Preview`
        )
      )
    );
  }

  const unitId = __DEV__ ? ads.TestIds.ADAPTIVE_BANNER : ADMOB_UNIT_IDS.banner;
  return React.createElement(
    View,
    { style: bannerStyles.nativeWrap },
    React.createElement(ads.BannerAd, {
      unitId,
      size: ads.BannerAdSize.ANCHORED_ADAPTIVE_BANNER,
      requestOptions: { requestNonPersonalizedAdsOnly: nonPersonalizedOnly },
      onAdFailedToLoad: () => setAdFailed(true),
    })
  );
};

const bannerStyles = StyleSheet.create({
  nativeWrap: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 54,
    backgroundColor: '#070b13',
    borderTopWidth: 1,
    borderTopColor: 'rgba(148, 163, 184, 0.14)',
    paddingTop: 4,
  },
  fallbackContainer: {
    width: '100%',
    minHeight: 54,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#0c1322',
    borderTopWidth: 1,
    borderTopColor: 'rgba(56, 189, 248, 0.25)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  badge: {
    backgroundColor: 'rgba(16, 185, 129, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.45)',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  badgeText: {
    color: '#34d399',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  textWrap: {
    flex: 1,
  },
  title: {
    color: '#cbd5e1',
    fontSize: 11,
    fontWeight: '600',
  },
  sub: {
    color: '#64748b',
    fontSize: 10,
    marginTop: 1,
  },
});
