# Drive Together

Drive Together is a live ride-coordination app for groups. The React client uses Supabase for sign-in, room membership, realtime positions and chat, trip history, and private voice messages. Mapbox GL provides maps and route data; Capacitor packages the app for Android and iOS.

## Development

Install dependencies with `npm install`, then start the web app with `npm run dev`. Use `npm test` for the Vitest suite, `npm run lint` for ESLint, and `npm run build` for a production build.

## Database migrations

The database history has two existing tracks, and their applied history must not be renamed or copied:

1. `supabase/migrations` contains the initial schema/bootstrap.
2. `drizzle/migrations` contains the later auth, room, messaging, and trip migrations.

Apply both tracks in order with `npm run db:migrate`. This requires the Supabase CLI to be installed and linked/authenticated to the configured project, and `LOVABLE_DB_MIGRATION_URL` to point to that same project's database for Drizzle. Keep new schema changes in `drizzle/migrations`; do not add a second copy to the Supabase history. The migration command stops on the first failure and reports it.

## Source layout

- `src/pages` contains route-level screens; `src/components` contains map, drive, dialog, and shared UI.
- `src/hooks` coordinates auth, geolocation, rooms, realtime members/messages, and device capabilities.
- `src/lib` holds testable GPS, navigation, chat, settings, and trip helpers.
- `supabase/functions` contains authenticated Deno edge functions; `drizzle/migrations` contains the later PostgreSQL changes.

## Screen-locked tracking (native apps)

Trips keep tracking with the screen locked through `@capacitor-community/background-geolocation`, only in the installed Android/iOS app. After `npx cap sync`, the native projects need: on Android, the `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_LOCATION` and `POST_NOTIFICATIONS` permissions in `AndroidManifest.xml`; on iOS, `location` under `UIBackgroundModes` plus the `NSLocationWhenInUseUsageDescription` and `NSLocationAlwaysAndWhenInUseUsageDescription` texts in `Info.plist`. Without the plugin the app falls back to foreground tracking. This path has not been verified on a device yet.
