import type {
  AdMobRewardType,
  AdRequestResult,
  ConsentPreferences,
  MonetizationConfig,
  SubscriptionFutureHook,
} from '../types/game';
import { gridSqliteDb } from '../db/sqliteDb';

const env: Record<string, string | undefined> =
  (typeof import.meta !== 'undefined' &&
    (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env) ||
  {};

export const ADMOB_PUBLISHER_ID =
  env.VITE_ADMOB_PUBLISHER_ID || 'pub-1164437179631750';

export const ADMOB_TEST_IDS = {
  appId: env.VITE_ADMOB_APP_ID || 'ca-app-pub-3940256099942544~3347511713',
  banner: env.VITE_ADMOB_BANNER_ID || 'ca-app-pub-3940256099942544/6300978111',
  interstitial: env.VITE_ADMOB_INTERSTITIAL_ID || 'ca-app-pub-3940256099942544/1033173712',
  rewarded: env.VITE_ADMOB_REWARDED_ID || 'ca-app-pub-3940256099942544/5224354917',
} as const;

export const MONETIZATION_CONFIG: MonetizationConfig = {
  provider: 'google-admob',
  subscriptionsEnabled: false,
  futureSubscriptionHooksReady: true,
  bannerEnabled: true,
  interstitialEveryNGames: 2,
  rewardedEnabled: true,
  testAdUnits: { ...ADMOB_TEST_IDS },
};

/**
 * Extensible future subscription hook interface.
 * Kept intentionally disabled (`subscriptionsEnabled: false`) for v1.0 AdMob-only launch;
 * future releases can plug an IAP/Billing entitlement provider into `setSubscriptionHook`.
 */
export const defaultSubscriptionHook: SubscriptionFutureHook = {
  isSubscribed: () => false,
  getTier: () => 'free',
  supportsAdRemoval: () => true,
};

class AdMobMonetizationService {
  private gamesCompletedSinceInterstitial = 0;
  private subscriptionHook: SubscriptionFutureHook = defaultSubscriptionHook;

  public getConfig(): MonetizationConfig {
    return {
      ...MONETIZATION_CONFIG,
      testAdUnits: { ...MONETIZATION_CONFIG.testAdUnits },
    };
  }

  public getSubscriptionHook(): SubscriptionFutureHook {
    return this.subscriptionHook;
  }

  public setSubscriptionHook(hook: SubscriptionFutureHook): void {
    this.subscriptionHook = hook;
  }

  /**
   * Determines whether personalized AdMob ads (vs. Non-Personalized Ads / NPA)
   * are permitted under KVKK explicit consent rules.
   */
  public shouldShowPersonalizedAds(consent: ConsentPreferences | null): boolean {
    return Boolean(
      consent?.kvkkAccepted && consent?.explicitConsentPersonalization
    );
  }

  public getBannerStatus(consent: ConsentPreferences | null): {
    enabled: boolean;
    adUnitId: string;
    personalized: boolean;
  } {
    const adFree =
      MONETIZATION_CONFIG.subscriptionsEnabled &&
      this.subscriptionHook.isSubscribed();
    return {
      enabled: MONETIZATION_CONFIG.bannerEnabled && !adFree,
      adUnitId: MONETIZATION_CONFIG.testAdUnits.banner,
      personalized: this.shouldShowPersonalizedAds(consent),
    };
  }

  public recordGameFinished(): number {
    this.gamesCompletedSinceInterstitial += 1;
    const consent = gridSqliteDb.getConsent();
    if (consent?.explicitConsentTelemetry) {
      gridSqliteDb.logTelemetry('game_finished_ad_counter', {
        gamesCompletedSinceInterstitial: this.gamesCompletedSinceInterstitial,
        interstitialEveryNGames: MONETIZATION_CONFIG.interstitialEveryNGames,
      });
    }
    return this.gamesCompletedSinceInterstitial;
  }

  public canShowInterstitial(): boolean {
    if (
      MONETIZATION_CONFIG.subscriptionsEnabled &&
      this.subscriptionHook.isSubscribed()
    ) {
      return false;
    }
    return (
      this.gamesCompletedSinceInterstitial >=
      MONETIZATION_CONFIG.interstitialEveryNGames
    );
  }

  public async requestInterstitialAd(): Promise<AdRequestResult> {
    const consent = gridSqliteDb.getConsent();
    const personalized = this.shouldShowPersonalizedAds(consent);
    const adUnitId = MONETIZATION_CONFIG.testAdUnits.interstitial;

    if (!this.canShowInterstitial()) {
      return {
        shown: false,
        placement: 'interstitial',
        adUnitId,
        personalized,
        rewardGranted: false,
        reason: 'frequency_cap_not_reached',
      };
    }

    this.gamesCompletedSinceInterstitial = 0;

    if (consent?.explicitConsentTelemetry) {
      gridSqliteDb.logTelemetry('admob_interstitial_impression', {
        provider: MONETIZATION_CONFIG.provider,
        adUnitId,
        personalized,
      });
    }

    return {
      shown: true,
      placement: 'interstitial',
      adUnitId,
      personalized,
      rewardGranted: false,
    };
  }

  public async requestRewardedAd(
    rewardType: AdMobRewardType
  ): Promise<AdRequestResult> {
    const consent = gridSqliteDb.getConsent();
    const personalized = this.shouldShowPersonalizedAds(consent);
    const adUnitId = MONETIZATION_CONFIG.testAdUnits.rewarded;

    if (!MONETIZATION_CONFIG.rewardedEnabled) {
      return {
        shown: false,
        placement: 'rewarded',
        adUnitId,
        personalized,
        rewardGranted: false,
        rewardType,
        reason: 'rewarded_ads_disabled',
      };
    }

    if (consent?.explicitConsentTelemetry) {
      gridSqliteDb.logTelemetry('admob_rewarded_completed', {
        provider: MONETIZATION_CONFIG.provider,
        adUnitId,
        rewardType,
        personalized,
      });
    }

    return {
      shown: true,
      placement: 'rewarded',
      adUnitId,
      personalized,
      rewardGranted: true,
      rewardType,
    };
  }
}

export const adMobService = new AdMobMonetizationService();
