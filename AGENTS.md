
## Tracking & map
- GPS filtering/smoothing and route-refetch thresholds live in `src/lib/geo.ts` with tests in `geo.test.ts`; why: keep precision rules testable.
- Trip points are buffered and inserted in batches (flush every 10s and on stop); why: fewer writes, less battery.
- Member position writes use `writeIntervalMs` (adaptive by speed); why: save data when stopped.
- Per-device preferences (map style, tilt, hide speed, speed alert) are in localStorage via `getPref/setPref`; why: no accounts in this app.
- Stale members (idle >1h) are deleted when someone joins a room, not by cron; why: avoid polling cost.
