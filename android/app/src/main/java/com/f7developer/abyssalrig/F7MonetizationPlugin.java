package com.f7developer.abyssalrig;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;

import androidx.annotation.NonNull;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

import com.android.billingclient.api.AcknowledgePurchaseParams;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.ads.AdError;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.AdSize;
import com.google.android.gms.ads.AdView;
import com.google.android.gms.ads.FullScreenContentCallback;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.interstitial.InterstitialAd;
import com.google.android.gms.ads.interstitial.InterstitialAdLoadCallback;
import com.google.android.gms.ads.rewarded.RewardedAd;
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback;
import com.google.android.play.core.review.ReviewInfo;
import com.google.android.play.core.review.ReviewManager;
import com.google.android.play.core.review.ReviewManagerFactory;

import java.util.Collections;
import java.util.List;

@CapacitorPlugin(name = "F7Monetization")
public class F7MonetizationPlugin extends Plugin implements PurchasesUpdatedListener {
    private static final String PREFS_NAME = "f7_abyssal_entitlements";
    private static final String KEY_REMOVE_ADS = "remove_ads_owned";

    private String bannerUnitId = "ca-app-pub-3940256099942544/6300978111";
    private String interstitialUnitId = "ca-app-pub-3940256099942544/1033173712";
    private String rewardedUnitId = "ca-app-pub-3940256099942544/5224354917";
    private String removeAdsSku = "abyssal_rig_remove_ads";

    private AdView bannerView;
    private InterstitialAd interstitialAd;
    private RewardedAd rewardedAd;
    private BillingClient billingClient;
    private PluginCall pendingPurchaseCall;
    private boolean removeAdsOwned = false;

    @PluginMethod
    public void initialize(PluginCall call) {
        bannerUnitId = call.getString("bannerId", bannerUnitId);
        interstitialUnitId = call.getString("interstitialId", interstitialUnitId);
        rewardedUnitId = call.getString("rewardedId", rewardedUnitId);
        removeAdsSku = call.getString("removeAdsSku", removeAdsSku);

        SharedPreferences prefs = getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        removeAdsOwned = prefs.getBoolean(KEY_REMOVE_ADS, false);

        Activity activity = getActivity();
        if (activity != null) {
            activity.runOnUiThread(() -> {
                MobileAds.initialize(activity, status -> {
                    preloadInterstitial();
                    preloadRewarded();
                });
                setupBilling(null);
            });
        }

        JSObject ret = new JSObject();
        ret.put("ready", true);
        ret.put("removeAdsOwned", removeAdsOwned);
        call.resolve(ret);
    }

    @PluginMethod
    public void setBannerVisible(PluginCall call) {
        boolean visible = Boolean.TRUE.equals(call.getBoolean("visible", false)) && !removeAdsOwned;
        Activity activity = getActivity();
        if (activity == null) {
            JSObject r = new JSObject();
            r.put("visible", false);
            r.put("heightPx", 0);
            call.resolve(r);
            return;
        }

        activity.runOnUiThread(() -> {
            ViewGroup root = activity.findViewById(android.R.id.content);
            if (!visible) {
                if (bannerView != null) {
                    bannerView.setVisibility(View.GONE);
                }
                JSObject r = new JSObject();
                r.put("visible", false);
                r.put("heightPx", 0);
                call.resolve(r);
                return;
            }

            if (bannerView == null) {
                bannerView = new AdView(activity);
                bannerView.setAdUnitId(bannerUnitId);
                bannerView.setAdSize(AdSize.BANNER);
                FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.WRAP_CONTENT,
                    FrameLayout.LayoutParams.WRAP_CONTENT,
                    Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL
                );
                // Safe-area margin above Android gesture/navigation bar!
                int bottomInsetPx = 0;
                WindowInsetsCompat wi = ViewCompat.getRootWindowInsets(activity.getWindow().getDecorView());
                if (wi != null) {
                    Insets sys = wi.getInsets(WindowInsetsCompat.Type.systemBars());
                    bottomInsetPx = sys.bottom;
                }
                lp.bottomMargin = bottomInsetPx;
                root.addView(bannerView, lp);
                bannerView.loadAd(new AdRequest.Builder().build());
            } else {
                bannerView.setVisibility(View.VISIBLE);
            }

            JSObject r = new JSObject();
            r.put("visible", true);
            r.put("heightPx", 54);
            call.resolve(r);
        });
    }

    private void preloadInterstitial() {
        Activity activity = getActivity();
        if (activity == null || removeAdsOwned) return;
        InterstitialAd.load(
            activity,
            interstitialUnitId,
            new AdRequest.Builder().build(),
            new InterstitialAdLoadCallback() {
                @Override
                public void onAdLoaded(@NonNull InterstitialAd ad) {
                    interstitialAd = ad;
                }
                @Override
                public void onAdFailedToLoad(@NonNull LoadAdError err) {
                    interstitialAd = null;
                }
            }
        );
    }

    @PluginMethod
    public void showInterstitial(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null || removeAdsOwned || interstitialAd == null) {
            JSObject ret = new JSObject();
            ret.put("shown", false);
            call.resolve(ret);
            preloadInterstitial();
            return;
        }
        activity.runOnUiThread(() -> {
            InterstitialAd ad = interstitialAd;
            interstitialAd = null;
            ad.setFullScreenContentCallback(new FullScreenContentCallback() {
                @Override
                public void onAdDismissedFullScreenContent() {
                    preloadInterstitial();
                }
                @Override
                public void onAdFailedToShowFullScreenContent(@NonNull AdError adError) {
                    preloadInterstitial();
                }
            });
            ad.show(activity);
            JSObject ret = new JSObject();
            ret.put("shown", true);
            call.resolve(ret);
        });
    }

    private void preloadRewarded() {
        Activity activity = getActivity();
        if (activity == null) return;
        RewardedAd.load(
            activity,
            rewardedUnitId,
            new AdRequest.Builder().build(),
            new RewardedAdLoadCallback() {
                @Override
                public void onAdLoaded(@NonNull RewardedAd ad) {
                    rewardedAd = ad;
                }
                @Override
                public void onAdFailedToLoad(@NonNull LoadAdError err) {
                    rewardedAd = null;
                }
            }
        );
    }

    @PluginMethod
    public void showRewarded(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null || rewardedAd == null) {
            preloadRewarded();
            JSObject ret = new JSObject();
            ret.put("rewarded", false);
            call.resolve(ret);
            return;
        }
        activity.runOnUiThread(() -> {
            RewardedAd ad = rewardedAd;
            rewardedAd = null;
            final boolean[] earned = {false};
            ad.setFullScreenContentCallback(new FullScreenContentCallback() {
                @Override
                public void onAdDismissedFullScreenContent() {
                    preloadRewarded();
                    JSObject ret = new JSObject();
                    ret.put("rewarded", earned[0]);
                    call.resolve(ret);
                }
                @Override
                public void onAdFailedToShowFullScreenContent(@NonNull AdError adError) {
                    preloadRewarded();
                    JSObject ret = new JSObject();
                    ret.put("rewarded", false);
                    call.resolve(ret);
                }
            });
            ad.show(activity, rewardItem -> earned[0] = true);
        });
    }

    private void setupBilling(Runnable onReady) {
        if (billingClient == null) {
            billingClient = BillingClient.newBuilder(getContext())
                .setListener(this)
                .enablePendingPurchases()
                .build();
        }
        if (billingClient.isReady()) {
            queryExistingPurchases(null);
            if (onReady != null) onReady.run();
            return;
        }
        billingClient.startConnection(new BillingClientStateListener() {
            @Override
            public void onBillingSetupFinished(@NonNull BillingResult result) {
                if (result.getResponseCode() == BillingClient.BillingResponseCode.OK) {
                    queryExistingPurchases(null);
                    if (onReady != null) onReady.run();
                }
            }
            @Override
            public void onBillingServiceDisconnected() {
                // Reconnects on next purchase/restore call
            }
        });
    }

    private void persistRemoveAds(boolean owned) {
        removeAdsOwned = owned;
        getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(KEY_REMOVE_ADS, owned)
            .apply();
        if (owned && bannerView != null && getActivity() != null) {
            getActivity().runOnUiThread(() -> bannerView.setVisibility(View.GONE));
        }
    }

    private void queryExistingPurchases(PluginCall restoreCall) {
        if (billingClient == null || !billingClient.isReady()) {
            if (restoreCall != null) {
                JSObject r = new JSObject();
                r.put("removeAdsOwned", removeAdsOwned);
                r.put("message", removeAdsOwned ? "Remove Ads entitlement verified." : "Google Play Billing not ready.");
                restoreCall.resolve(r);
            }
            return;
        }
        QueryPurchasesParams params = QueryPurchasesParams.newBuilder()
            .setProductType(BillingClient.ProductType.INAPP)
            .build();
        billingClient.queryPurchasesAsync(params, (result, purchases) -> {
            boolean found = false;
            if (result.getResponseCode() == BillingClient.BillingResponseCode.OK) {
                for (Purchase p : purchases) {
                    if (p.getPurchaseState() == Purchase.PurchaseState.PURCHASED && p.getProducts().contains(removeAdsSku)) {
                        found = true;
                        acknowledgeIfNeeded(p);
                    }
                }
            }
            if (found) persistRemoveAds(true);
            if (restoreCall != null) {
                JSObject r = new JSObject();
                r.put("removeAdsOwned", removeAdsOwned);
                r.put("message", removeAdsOwned ? "Remove Ads purchase restored from Google Play." : "No prior Remove Ads purchase found.");
                restoreCall.resolve(r);
            }
        });
    }

    private void acknowledgeIfNeeded(Purchase p) {
        if (!p.isAcknowledged() && billingClient != null) {
            AcknowledgePurchaseParams ack = AcknowledgePurchaseParams.newBuilder()
                .setPurchaseToken(p.getPurchaseToken())
                .build();
            billingClient.acknowledgePurchase(ack, billingResult -> {});
        }
    }

    @PluginMethod
    public void purchaseRemoveAds(PluginCall call) {
        if (removeAdsOwned) {
            JSObject r = new JSObject();
            r.put("purchased", true);
            r.put("message", "Remove Ads is already active on this account.");
            call.resolve(r);
            return;
        }
        Activity activity = getActivity();
        if (activity == null) {
            JSObject r = new JSObject();
            r.put("purchased", false);
            r.put("message", "Activity unavailable.");
            call.resolve(r);
            return;
        }

        setupBilling(() -> {
            QueryProductDetailsParams.Product product = QueryProductDetailsParams.Product.newBuilder()
                .setProductId(removeAdsSku)
                .setProductType(BillingClient.ProductType.INAPP)
                .build();
            QueryProductDetailsParams qParams = QueryProductDetailsParams.newBuilder()
                .setProductList(Collections.singletonList(product))
                .build();
            billingClient.queryProductDetailsAsync(qParams, (res, list) -> {
                if (res.getResponseCode() == BillingClient.BillingResponseCode.OK && list != null && !list.isEmpty()) {
                    ProductDetails details = list.get(0);
                    BillingFlowParams.ProductDetailsParams pdp = BillingFlowParams.ProductDetailsParams.newBuilder()
                        .setProductDetails(details)
                        .build();
                    BillingFlowParams flow = BillingFlowParams.newBuilder()
                        .setProductDetailsParamsList(Collections.singletonList(pdp))
                        .build();
                    pendingPurchaseCall = call;
                    activity.runOnUiThread(() -> billingClient.launchBillingFlow(activity, flow));
                } else {
                    JSObject r = new JSObject();
                    r.put("purchased", false);
                    r.put("message", "Configure SKU '" + removeAdsSku + "' (USD 4.99) in Google Play Console to test live purchase.");
                    call.resolve(r);
                }
            });
        });
    }

    @Override
    public void onPurchasesUpdated(@NonNull BillingResult billingResult, List<Purchase> purchases) {
        if (billingResult.getResponseCode() == BillingClient.BillingResponseCode.OK && purchases != null) {
            for (Purchase p : purchases) {
                if (p.getPurchaseState() == Purchase.PurchaseState.PURCHASED && p.getProducts().contains(removeAdsSku)) {
                    acknowledgeIfNeeded(p);
                    persistRemoveAds(true);
                }
            }
            if (pendingPurchaseCall != null) {
                JSObject r = new JSObject();
                r.put("purchased", removeAdsOwned);
                r.put("message", removeAdsOwned ? "Remove Ads (USD 4.99) activated!" : "Purchase pending.");
                pendingPurchaseCall.resolve(r);
                pendingPurchaseCall = null;
            }
        } else if (pendingPurchaseCall != null) {
            JSObject r = new JSObject();
            r.put("purchased", false);
            r.put("message", "Purchase cancelled or unavailable.");
            pendingPurchaseCall.resolve(r);
            pendingPurchaseCall = null;
        }
    }

    @PluginMethod
    public void restorePurchases(PluginCall call) {
        setupBilling(() -> queryExistingPurchases(call));
    }

    @PluginMethod
    public void requestInAppReview(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            JSObject r = new JSObject();
            r.put("launched", false);
            call.resolve(r);
            return;
        }
        ReviewManager manager = ReviewManagerFactory.create(activity);
        manager.requestReviewFlow().addOnCompleteListener(task -> {
            if (task.isSuccessful()) {
                ReviewInfo info = task.getResult();
                manager.launchReviewFlow(activity, info).addOnCompleteListener(t2 -> {
                    JSObject r = new JSObject();
                    r.put("launched", true);
                    call.resolve(r);
                });
            } else {
                JSObject r = new JSObject();
                r.put("launched", false);
                call.resolve(r);
            }
        });
    }

    @PluginMethod
    public void getSafeAreaInsets(PluginCall call) {
        Activity activity = getActivity();
        JSObject r = new JSObject();
        int topDp = 0, bottomDp = 0, leftDp = 0, rightDp = 0;
        if (activity != null) {
            float density = activity.getResources().getDisplayMetrics().density;
            WindowInsetsCompat wi = ViewCompat.getRootWindowInsets(activity.getWindow().getDecorView());
            if (wi != null) {
                Insets ins = wi.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
                topDp = Math.round(ins.top / Math.max(1f, density));
                bottomDp = Math.round(ins.bottom / Math.max(1f, density));
                leftDp = Math.round(ins.left / Math.max(1f, density));
                rightDp = Math.round(ins.right / Math.max(1f, density));
            }
        }
        r.put("top", topDp);
        r.put("bottom", bottomDp);
        r.put("left", leftDp);
        r.put("right", rightDp);
        call.resolve(r);
    }
}
