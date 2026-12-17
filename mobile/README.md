# MederSub Native Mobile App

This directory contains the independent React Native + Expo application.

## Non-negotiable integration rules

- Use the existing internal MederSub platform API routes on the deployed application. Do not use the public `/api/v1` developer API for the first-party mobile app.
- Production origin: `https://medersub.vercel.app` (confirm against the main project's current deployment configuration before release).
- Before implementing any screen or action, inspect the corresponding implementation and API route on the repository's `main` branch. Match its request body, authentication/session behavior, response shape, validation, and status handling.
- This mobile app is a client only. Never modify backend routes, server actions, database schema, Supabase migrations, RLS policies, payment/provider integrations, or backend configuration as part of mobile work.
- If an internal endpoint does not support a required mobile flow, document the limitation and ask for direction. Do not silently add or change backend behavior.
- Keep the native app isolated under this directory. Do not change existing website files.
- Build Android and iOS from the same Expo + TypeScript codebase. No WebView or Capacitor.

## Development

The app scaffold and implementation will be added here. Keep mobile dependencies and scripts scoped to this directory so the existing Next.js project remains unaffected.
