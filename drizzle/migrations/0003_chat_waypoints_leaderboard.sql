CREATE TABLE public.room_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  nickname text NOT NULL,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 120),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX room_messages_room_idx ON public.room_messages (room_id, created_at DESC);
GRANT SELECT, INSERT ON public.room_messages TO authenticated;
GRANT ALL ON public.room_messages TO service_role;
ALTER TABLE public.room_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY room_messages_select ON public.room_messages FOR SELECT TO authenticated USING (room_id IN (select public.user_room_ids()));
CREATE POLICY room_messages_insert ON public.room_messages FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()) AND room_id IN (select public.user_room_ids()));
ALTER PUBLICATION supabase_realtime ADD TABLE public.room_messages;

ALTER TABLE public.rooms ADD COLUMN waypoints jsonb NOT NULL DEFAULT '[]'::jsonb;

CREATE OR REPLACE FUNCTION public.weekly_leaderboard(_room_id uuid)
RETURNS TABLE (nickname text, distance_m double precision, max_speed_kmh double precision, trips integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT m.nickname,
         COALESCE(SUM(t.distance_m), 0)::double precision,
         COALESCE(MAX(t.max_speed_kmh), 0)::double precision,
         COUNT(t.id)::int
  FROM (SELECT DISTINCT ON (user_id) user_id, nickname FROM public.members
        WHERE room_id = _room_id AND user_id IS NOT NULL ORDER BY user_id, last_update DESC) m
  LEFT JOIN public.trips t ON t.user_id = m.user_id AND t.ended_at IS NOT NULL AND t.started_at > now() - interval '7 days'
  WHERE _room_id IN (SELECT public.user_room_ids())
  GROUP BY m.user_id, m.nickname
  ORDER BY 2 DESC
$$;
REVOKE EXECUTE ON FUNCTION public.weekly_leaderboard(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.weekly_leaderboard(uuid) TO authenticated, service_role;