# Android build

The GitHub Actions workflow at `.github/workflows/medersub-android.yml` builds the React Native + Expo app when files under `mobile/` change on `main`, or when manually started from Actions.

## Configuration
- Supabase project: the existing **Medersend** project.
- API origin: `https://medersub.vercel.app`.
- Android application ID: `com.medersub.app`.
- Android package version: `1.1.0`, version code `2`.
- Signing: reuses the existing MederSub release keystore and GitHub Actions secrets:
  - `ANDROID_KEYSTORE_BASE64`
  - `ANDROID_KEYSTORE_PASSWORD`
  - `ANDROID_KEY_ALIAS`
  - `ANDROID_KEY_PASSWORD`

The workflow uses the existing public Supabase anon client key as a public client configuration value. A service-role key is never used in the app.

## Download
Open the latest **MederSub Android APK** workflow run in GitHub Actions and download the `medersub-android-apk` artifact. The workflow also publishes a tagged GitHub release containing `medersub.apk`.

The APK is signed with the same keystore as the previous MederSub Android app so it can be installed as an update rather than a separate app.
