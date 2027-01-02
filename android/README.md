# وين أرخص؟ — Android

This directory contains the independent native Android application built with Kotlin and Jetpack Compose. It is not a WebView and does not embed the website.

The app reads active marketplace listings and categories from the shared Supabase project used by the website. Android and web have separate interfaces while sharing the same backend data.

## Build

GitHub Actions runs `.github/workflows/build-android-apk.yml` whenever Android files change, and can also be started manually. It produces a debug APK for device testing and a release Android App Bundle (AAB).

For a Play Store-ready signed AAB, configure the repository secrets:
- `ANDROID_KEYSTORE_BASE64`
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`

The unsigned release bundle is not ready for Play Store upload. Complete account, listing creation, image upload, privacy, moderation, and account-deletion flows and test them before production submission.
