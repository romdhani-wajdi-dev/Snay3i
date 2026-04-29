# ══════════════════════════════════════════════════════════════
# ProGuard Rules for Sna3i — React Native + Firebase
# ══════════════════════════════════════════════════════════════

# ── React Native Core ────────────────────────────────────────
-keep class com.facebook.react.** { *; }
-keep class com.facebook.hermes.** { *; }
-keep class com.facebook.jni.** { *; }
-dontwarn com.facebook.**

# ── Firebase ─────────────────────────────────────────────────
-keep class com.google.firebase.** { *; }
-keep class com.google.android.gms.** { *; }
-dontwarn com.google.firebase.**
-dontwarn com.google.android.gms.**

# Keep Firebase Messaging service
-keep class com.google.firebase.messaging.FirebaseMessagingService { *; }

# ── OkHttp (used by React Native networking) ─────────────────
-keep class okhttp3.** { *; }
-keep interface okhttp3.** { *; }
-dontwarn okhttp3.**
-dontwarn okio.**

# ── Prevent stripping of native methods ──────────────────────
-keepclassmembers class * {
    @com.facebook.react.bridge.ReactMethod *;
    @com.facebook.react.uimanager.annotations.ReactProp *;
}

# ── Keep annotations ─────────────────────────────────────────
-keepattributes *Annotation*
-keepattributes Signature
-keepattributes SourceFile,LineNumberTable
-keepattributes InnerClasses,EnclosingMethod

# ── Obfuscation hardening ────────────────────────────────────
-repackageclasses 'x'
-allowaccessmodification
-overloadaggressively

# ── Suppress common warnings ────────────────────────────────
-dontwarn javax.annotation.**
-dontwarn sun.misc.**
