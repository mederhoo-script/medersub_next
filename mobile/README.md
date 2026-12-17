# MederSub Native Mobile

React Native + Expo + TypeScript app for Android and iOS. The website remains in the repository root; all native code and dependencies live here.

## Rules
- Build and maintain this app on the existing `main` branch.
- Keep all mobile code, dependencies, assets, and build configuration inside `mobile/`.
- Do not edit the Next.js website or backend routes, Supabase schema/RLS/migrations, payment integrations, provider configuration, or server environment.
- Use MederSub's existing internal APIs and existing Supabase customer access patterns only. Never use the public developer `/api/v1` endpoints.
- Inspect the current main-branch website/API implementation before implementing each feature. If an existing route cannot support a feature, document the limitation instead of inventing backend behavior.
- Do not mark pending/unknown provider outcomes as successful.

## Environment
Copy `.env.example` to `.env` and set:
- `EXPO_PUBLIC_API_URL`: `https://medersub.vercel.app` (or the verified production domain).
- `EXPO_PUBLIC_SUPABASE_URL`: same Supabase project URL used by the website.
- `EXPO_PUBLIC_SUPABASE_ANON_KEY`: same public anon key used by the website. Never use the service-role key.

For EAS/CI, configure the same three variables as build environment secrets. Do not commit `.env`.

## Install and run
```sh
npm install
npx expo install --fix
npx expo start
```

## Android APK
```sh
npx expo prebuild --platform android
cd android
./gradlew assembleRelease
```
The APK is generated at `android/app/build/outputs/apk/release/app-release.apk`.

## Authentication integration
Supabase sessions are persisted in native AsyncStorage. Internal Next.js API routes currently authenticate using Supabase SSR cookies. The mobile API client converts the current native Supabase session to the matching project-scoped SSR cookie for requests; it does not change server routes. This must be verified against deployed routes during integration testing.

## Feature coverage
- Native Supabase email/password registration and login, password recovery deep link.
- Dashboard, wallet balance, recent activity and BillStack dedicated accounts.
- Airtime, data, cable TV, electricity and education purchases through `/api/purchase`.
- Cable and electricity validation through their existing internal routes.
- Transaction history, transaction PIN setup/change, sign out.
- Android and iOS share the same codebase.
