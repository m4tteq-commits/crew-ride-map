
## Tracking & map
- GPS filtering/smoothing and route-refetch thresholds live in `src/lib/geo.ts` with tests in `geo.test.ts`; why: keep precision rules testable.
- Trip points are buffered and inserted in batches (flush every 10s and on stop); why: fewer writes, less battery.
- Member position writes use `writeIntervalMs` (adaptive by speed); why: save data when stopped.
- Per-device preferences live in localStorage: map style/tilt/hide speed/speed alert via `getPref/setPref`, all other app settings in `src/lib/settings.ts` (`useSettings`, defaults equal the former constants); why: settings are per phone, no DB change.
- Stale members (idle >1h) and text messages older than 7 days are deleted in `cleanup_stale_members` when someone joins a room, not by cron; why: avoid polling cost (voice clips stay, storage can't be cleaned from SQL).

- Turn-by-turn steps, off-route detection, external nav links, night style and GPX live in `src/lib/navigation.ts`; only the own route requests steps/maxspeed; why: keep Directions payloads small and logic testable.
- An interrupted trip is kept in the `activeTrip` pref and offered for resume in the same room within 2 h; why: no DB polling, survives accidental closes.
- Realtime hooks reload on SUBSCRIBED, `online` and visibility; why: catch updates missed in tunnels.

## Auth & access
- App requires sign-in (email or Google) via a gate in App.tsx; why: database rules scope data to the signed-in account.
- trips/members/rooms rows get the owner from `auth.uid()` column defaults; why: inserts need no client-side user id.
- Stale member cleanup goes through the `cleanup_stale_members` RPC; why: members may only delete their own row directly.
- AI stop recommendations run in the `recommend-stops` edge function (AI Gateway SDK, signed-in users only); why: keep prompts and the API key server-side.
- Room waypoints are a `rooms.waypoints` jsonb array (max 5, in route order); why: same access rules as the destination.
- Weekly leaderboard is the `weekly_leaderboard` RPC (security definer, room members only); why: trips stay owner-only.
- AI stop-order optimisation runs in the `optimize-stops` edge function and only reorders `rooms.waypoints` after the user taps Apply; why: the server validates the AI order is a permutation.
- Route-change notifications compare rooms realtime updates and skip changes where `route_changed_by` is the current user; why: the author should not be notified of their own edit.
- Shared-ride stats come from the `weekly_shared_rides` RPC over `trips.room_id` (a trip started while another member's trip in the room was ongoing); why: visit analytics are not readable from the app.

## Drive presentation
- Keep trip presentation in DriveDock and trip transitions in drive-view without changing saved GPS/map settings; why: driving UI must not override per-device preferences.
- Measure the header and dock to share camera padding with LiveMap and group framing; why: member pins must stay in the unobscured map area.
- Derive GPS freshness from position-write timestamps in geo helpers and refresh display age with a local clock; why: stalled realtime updates must become visibly stale without database polling.
- Track trip totals independently of history saving and present completion in TripSummaryDialog; why: every stopped trip needs a summary even when recording is disabled.
- Centralize confirmed chat sends and realtime merging in useRoomMessages, with expiry helpers in room-chat; why: avoid duplicate sends, history races and stuck map bubbles.
- Driving chat uses large preset and inline voice controls, while free text and full history stay in the stopped view; why: reduce distraction during a trip.
- Store voice clips in private room/user-scoped storage and link them from room_messages; why: room membership protects playback and owner-scoped writes prevent impersonation.
- Record only after a microphone tap, stop tracks on cancel/unmount/background, and require explicit playback; why: avoid background recording and distracting automatic audio.
- Filter driving message alerts by per-device text/voice settings and show one expiring inline notice; why: messages remain available without repeated overlays or unwanted alerts.
- The room creator (`rooms.created_by`) is the organizer: `route_locked` and route edits are enforced by the `guard_room_update` trigger, removals go through `remove_room_member` and add a `room_bans` row that blocks rejoining; why: rules must hold server-side, not only in the UI.
- Joining a room goes only through the `join_room` RPC (no direct members INSERT), rooms are readable by members/creator only, and room codes use a crypto-random suffix; why: membership is the access key to live positions and chat.
- Trip stats are checked by the `validate_trip` trigger and voice clips are played via authenticated download (no signed URLs); why: keep the leaderboard honest and stop removed members reusing links.
- Drive.tsx only composes: trip lifecycle lives in `useTripRecorder`, route/organizer writes in `useRouteEditing`, and secondary dialogs are lazy and mounted on first open; why: keep the driving screen small and its first load light.
- Screen-locked tracking uses the BackgroundGeolocation Capacitor plugin through `src/lib/background-location.ts`, with fallback to the regular watcher when the plugin is missing; why: the web build and older native builds must keep working.
