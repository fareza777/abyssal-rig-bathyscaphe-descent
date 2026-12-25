# F7 Developer Release R8 / ProGuard Rules for Abyssal Rig: Bathyscaphe Descent
# Preserves Capacitor WebView Bridge, F7MonetizationPlugin, AdMob, Billing 7.x & Play Review

-keep class com.f7developer.abyssalrig.** { *; }
-keep class com.getcapacitor.** { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod <methods>;
}

# Google Mobile Ads SDK
-keep public class com.google.android.gms.ads.** { public *; }
-keep public class com.google.ads.** { public *; }

# Google Play Billing Library 7.x
-keep class com.android.billingclient.api.** { *; }

# Google Play In-App Review
-keep class com.google.android.play.core.** { *; }

-dontwarn com.google.android.gms.**
-dontwarn com.android.billingclient.**
-dontwarn org.apache.cordova.**
