ALTER TABLE public.trips ADD COLUMN room_id uuid REFERENCES public.rooms(id) ON DELETE SET NULL;
CREATE INDEX trips_room_started_idx ON public.trips (room_id, started_at);

CREATE OR REPLACE FUNCTION public.weekly_shared_rides(_room_id uuid, _weeks integer DEFAULT 8)
RETURNS TABLE (week_start date, shared_rides integer, max_live_members integer, avg_live_members double precision)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH weeks AS (
    SELECT generate_series(date_trunc('week', now()) - make_interval(weeks => LEAST(GREATEST(_weeks, 1), 26) - 1),
                           date_trunc('week', now()), interval '1 week')::date AS week_start
  ),
  t AS (
    SELECT id, user_id, started_at, COALESCE(ended_at, now()) AS ended_at
    FROM public.trips
    WHERE room_id = _room_id AND started_at > now() - interval '27 weeks'
  ),
  shared AS (
    SELECT a.id, a.started_at,
           1 + COUNT(DISTINCT b.user_id) AS live
    FROM t a
    JOIN t b ON b.user_id IS DISTINCT FROM a.user_id
             AND b.started_at <= a.started_at AND b.ended_at > a.started_at
    GROUP BY a.id, a.started_at
  )
  SELECT w.week_start,
         COUNT(s.id)::int,
         COALESCE(MAX(s.live), 0)::int,
         COALESCE(AVG(s.live), 0)::double precision
  FROM weeks w
  LEFT JOIN shared s ON date_trunc('week', s.started_at)::date = w.week_start
  WHERE _room_id IN (SELECT public.user_room_ids())
  GROUP BY w.week_start
  ORDER BY w.week_start
$$;
REVOKE EXECUTE ON FUNCTION public.weekly_shared_rides(uuid, integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.weekly_shared_rides(uuid, integer) TO authenticated, service_role;