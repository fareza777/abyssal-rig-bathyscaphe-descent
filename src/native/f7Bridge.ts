import { Capacitor, registerPlugin } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { Share } from '@capacitor/share';

/**
 * Centralized F7 Developer AdMob & Google Play Billing Configuration.
 * Uses official Google AdMob Test Unit IDs by default.
 * Flip `USE_PRODUCTION_IDS = true` and populate your AdMob App/Unit IDs for store upload.
 */
export const AD_CONFIG = {
  USE_PRODUCTION_IDS: false,
  REMOVE_ADS_SKU: 'abyssal_rig_remove_ads',
  REMOVE_ADS_PRICE_DISPLAY: 'USD 4.99',
  PLAY_STORE_PACKAGE: 'com.f7developer.abyssalrig',
  INTERSTITIAL_COOLDOWN_MS: 90_000,
  TEST_IDS: {
    appId: 'ca-app-pub-3940256099942544~3347511713',
    banner: 'ca-app-pub-3940256099942544/6300978111',
    interstitial: 'ca-app-pub-3940256099942544/1033173712',
    rewarded: 'ca-app-pub-3940256099942544/5224354917',
  },
  PROD_IDS: {
    appId: 'ca-app-pub-XXXXXXXXXXXXXXXX~YYYYYYYYYY',
    banner: 'ca-app-pub-XXXXXXXXXXXXXXXX/1111111111',
    interstitial: 'ca-app-pub-XXXXXXXXXXXXXXXX/2222222222',
    rewarded: 'ca-app-pub-XXXXXXXXXXXXXXXX/3333333333',
  },
};

export function getActiveAdIds() {
  return AD_CONFIG.USE_PRODUCTION_IDS ? AD_CONFIG.PROD_IDS : AD_CONFIG.TEST_IDS;
}

interface F7MonetizationNative {
  initialize(opts: { bannerId: string; interstitialId: string; rewardedId: string; removeAdsSku: string }): Promise<{ ready: boolean; removeAdsOwned: boolean }>;
  setBannerVisible(opts: { visible: boolean }): Promise<{ visible: boolean; heightPx: number }>;
  showInterstitial(): Promise<{ shown: boolean }>;
  showRewarded(opts: { placement: string }): Promise<{ rewarded: boolean }>;
  purchaseRemoveAds(): Promise<{ purchased: boolean; message?: string }>;
  restorePurchases(): Promise<{ removeAdsOwned: boolean; message?: string }>;
  requestInAppReview(): Promise<{ launched: boolean }>;
  getSafeAreaInsets(): Promise<{ top: number; bottom: number; left: number; right: number }>;
}

const F7Native = registerPlugin<F7MonetizationNative>('F7Monetization');

export type RewardedPlacement =
  | 'offline_salvage_2x'
  | 'daily_reward_2x'
  | 'emergency_oxygen_seal'
  | 'bonus_blueprint_module';

class F7PlatformBridge {
  private lastInterstitialAt = 0;
  private bannerVisible = false;
  private removeAdsOwned = false;
  private hapticsEnabled = true;
  private initialized = false;
  private onBannerStateChange: ((visible: boolean, heightPx: number) => void) | null = null;

  public isNativeAndroid(): boolean {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  }

  public setHapticsEnabled(enabled: boolean): void {
    this.hapticsEnabled = enabled;
  }

  public setRemoveAdsOwned(owned: boolean): void {
    this.removeAdsOwned = owned;
    if (owned && this.bannerVisible) {
      void this.setBannerVisible(false);
    }
  }

  public subscribeBanner(cb: (visible: boolean, heightPx: number) => void): () => void {
    this.onBannerStateChange = cb;
    cb(this.bannerVisible && !this.removeAdsOwned, this.bannerVisible && !this.removeAdsOwned ? 56 : 0);
    return () => {
      this.onBannerStateChange = null;
    };
  }

  public async initialize(onEntitlementFound?: (owned: boolean) => void): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;
    const ids = getActiveAdIds();

    if (this.isNativeAndroid()) {
      try {
        const res = await F7Native.initialize({
          bannerId: ids.banner,
          interstitialId: ids.interstitial,
          rewardedId: ids.rewarded,
          removeAdsSku: AD_CONFIG.REMOVE_ADS_SKU,
        });
        if (res.removeAdsOwned) {
          this.removeAdsOwned = true;
          onEntitlementFound?.(true);
        }
        const insets = await F7Native.getSafeAreaInsets();
        this.applyInsetVars(insets);
      } catch {
        // Native bridge fallback
      }
    }
  }

  private applyInsetVars(insets: { top: number; bottom: number; left: number; right: number }): void {
    const root = document.documentElement;
    if (insets.top > 0) root.style.setProperty('--native-safe-top', `${insets.top}px`);
    if (insets.bottom > 0) root.style.setProperty('--native-safe-bottom', `${insets.bottom}px`);
  }

  public async setBannerVisible(visible: boolean): Promise<void> {
    const effective = visible && !this.removeAdsOwned;
    this.bannerVisible = effective;
    if (this.isNativeAndroid()) {
      try {
        const res = await F7Native.setBannerVisible({ visible: effective });
        this.onBannerStateChange?.(res.visible, res.heightPx);
        return;
      } catch {
        // fallback below
      }
    }
    this.onBannerStateChange?.(effective, effective ? 54 : 0);
  }

  public async showInterstitialIfReady(divesCompleted: number): Promise<boolean> {
    if (this.removeAdsOwned) return false;
    if (divesCompleted < 2) return false; // Never show interstitial after the very first dive
    const now = Date.now();
    if (now - this.lastInterstitialAt < AD_CONFIG.INTERSTITIAL_COOLDOWN_MS) return false;
    this.lastInterstitialAt = now;

    if (this.isNativeAndroid()) {
      try {
        const res = await F7Native.showInterstitial();
        return res.shown;
      } catch {
        return false;
      }
    }
    return false;
  }

  public async showRewardedAd(placement: RewardedPlacement): Promise<boolean> {
    if (this.isNativeAndroid()) {
      try {
        const res = await F7Native.showRewarded({ placement });
        return Boolean(res.rewarded);
      } catch {
        return false;
      }
    }
    // Web preview / test mode simulates a clean brief rewarded ad verification
    return new Promise((resolve) => {
      setTimeout(() => resolve(true), 650);
    });
  }

  public async purchaseRemoveAds(): Promise<{ purchased: boolean; message: string }> {
    if (this.isNativeAndroid()) {
      try {
        const res = await F7Native.purchaseRemoveAds();
        if (res.purchased) {
          this.setRemoveAdsOwned(true);
        }
        return { purchased: res.purchased, message: res.message ?? (res.purchased ? 'Remove Ads activated!' : 'Purchase cancelled.') };
      } catch {
        return { purchased: false, message: 'Google Play Billing is unavailable on this device.' };
      }
    }
    // Web preview sandbox purchase
    this.setRemoveAdsOwned(true);
    return { purchased: true, message: 'Remove Ads (USD 4.99) unlocked in preview sandbox.' };
  }

  public async restorePurchases(): Promise<{ removeAdsOwned: boolean; message: string }> {
    if (this.isNativeAndroid()) {
      try {
        const res = await F7Native.restorePurchases();
        if (res.removeAdsOwned) {
          this.setRemoveAdsOwned(true);
        }
        return {
          removeAdsOwned: res.removeAdsOwned,
          message: res.message ?? (res.removeAdsOwned ? 'Previous Remove Ads purchase restored.' : 'No prior purchases found on this Google Play account.'),
        };
      } catch {
        return { removeAdsOwned: this.removeAdsOwned, message: 'Unable to query Google Play Billing.' };
      }
    }
    return {
      removeAdsOwned: this.removeAdsOwned,
      message: this.removeAdsOwned ? 'Remove Ads entitlement verified.' : 'No previous purchases found.',
    };
  }

  public async rateApp(): Promise<void> {
    if (this.isNativeAndroid()) {
      try {
        const res = await F7Native.requestInAppReview();
        if (res.launched) return;
      } catch {
        // fallback to Play Store URL
      }
    }
    const url = `https://play.google.com/store/apps/details?id=${AD_CONFIG.PLAY_STORE_PACKAGE}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  public async shareProgress(maxDepthM: number, hullName: string): Promise<void> {
    const text = `I piloted the ${hullName} down to ${Math.round(maxDepthM)}m in Abyssal Rig: Bathyscaphe Descent by F7 Developer!`;
    const url = `https://play.google.com/store/apps/details?id=${AD_CONFIG.PLAY_STORE_PACKAGE}`;
    try {
      await Share.share({
        title: 'Abyssal Rig: Bathyscaphe Descent',
        text,
        url,
        dialogTitle: 'Share Expedition Log',
      });
    } catch {
      if (navigator.share) {
        try {
          await navigator.share({ title: 'Abyssal Rig: Bathyscaphe Descent', text, url });
          return;
        } catch {
          // cancelled
        }
      }
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(`${text} ${url}`).catch(() => {});
      }
    }
  }

  public impact(style: 'light' | 'medium' | 'heavy' = 'light'): void {
    if (!this.hapticsEnabled) return;
    if (this.isNativeAndroid()) {
      const mapped =
        style === 'heavy' ? ImpactStyle.Heavy : style === 'medium' ? ImpactStyle.Medium : ImpactStyle.Light;
      Haptics.impact({ style: mapped }).catch(() => {});
    } else if ('vibrate' in navigator) {
      navigator.vibrate(style === 'heavy' ? 32 : style === 'medium' ? 16 : 8);
    }
  }
}

export const f7Bridge = new F7PlatformBridge();
