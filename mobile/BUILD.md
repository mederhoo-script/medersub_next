# Android build

The GitHub Actions workflow at `.github/workflows/medersub-android.yml` builds an Android APK when mobile files change on `main`, or when manually started from Actions.

## Required repository secrets / variables
Set these in GitHub → Settings → Secrets and variables → Actions:
- `EXPO_PUBLIC_SUPABASE_URL` (or existing `NEXT_PUBLIC_SUPABASE_URL`)
- `EXPO_PUBLIC_SUPABASE_ANON_KEY` (or existing `NEXT_PUBLIC_SUPABASE_ANON_KEY`)

Optional variable:
- `EXPO_PUBLIC_API_URL` (defaults to `https://medersub.vercel.app`)

Only the Supabase public anon key belongs here. Never use a Supabase service-role key.

## Download
Open the workflow run in GitHub Actions and download the `medersub-android-apk` artifact. The current CI signing fallback uses the generated Android debug signing key for installable testing; before Play Store publication, configure a persistent upload/release keystore so future app updates retain the same signing identity.
