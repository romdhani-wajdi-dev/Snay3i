# Sna3i App Updates: Android UI & Build Fixes
**Date**: April 15, 2026

This document summarizes the exact issues addressed and the technical solutions applied to the application today.

## 1. AuthScreen Alert Customization 
**Issue**: Authentication failures were displaying raw Firebase errors (e.g., `Firebase: Error (auth/invalid-email)`) which looked unprofessional.
**Fix**: 
- Implemented a custom Firebase error parser `getFirebaseErrorMessage` inside `AuthScreen.js`.
- Intercepted error codes and replaced them with user-friendly, clean messages in all 3 supported languages (English, French, Arabic/Tunisian).
- Handled common scenarios like: `auth/invalid-email`, `auth/wrong-password`, `auth/user-not-found`, and `auth/email-already-in-use`.

## 2. Horizontal Scroll Crash/Freeze on Android Navigation
**Issue**: When navigating backward/forward between screens (or opening the keyboard), horizontal sliders inside vertical `ScrollView`s caused the native Android UI layout to completely freeze. This is a known issue combining `react-native-screens` full-screen renders with standard React Native scroll views.
**Fix**:
- **App Wrapper**: Modified `App.tsx` to wrap the `NavigationContainer`'s `Stack.Navigator` inside a `<GestureHandlerRootView style={{ flex: 1 }}>`.
- **Gesture Handler Architecture**: Reassigned the imports for `ScrollView` and `FlatList` in screens containing horizontal lists (`HomeScreen.js`, `ManageServiceScreen.js`, `ProfileScreen.js`, and `BookingScreen.js`). By importing them from `react-native-gesture-handler` instead of `react-native`, the native gesture system properly understands stack transitions.
- **FlatList Refactor**: Swapped nested horizontal `ScrollView` components to `FlatList` with `nestedScrollEnabled={true}` to improve memory management.

## 3. Build & Cache Management
**Issue**: Early on, the app updates weren't reflecting correctly on the smartphone despite a successful build. 
**Fix**: 
- Bumped internal version codes (`versionCode` 11 ➔ 12 ➔ 13) inside `android/app/build.gradle` to force the Android System to accept the APKs as **New Updates** preventing silent caching. 
- Extracted and verified the compiled `index.android.bundle` directly extracted from within the `.apk` using PowerShell scripts to guarantee the JS logic carried through the bundler correctly.
- Finally managed rapid building using `.gradlew assembleRelease` directly **without `clean`**, radically speeding up generating `v1.13`.

## Deliverables Generated
- `sna3i-v1.11.apk`
- `sna3i-v1.12.apk`
- `sna3i-v1.13.apk` (Final version with Gesture Handler scroll fixes and fast-compile)
