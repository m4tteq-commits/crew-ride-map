ALTER TABLE public.trips ADD COLUMN user_id uuid DEFAULT auth.uid();
ALTER TABLE public.members ADD COLUMN user_id uuid DEFAULT auth.uid();
CREATE INDEX trips_user_id_idx ON public.trips (user_id, started_at DESC);
CREATE INDEX members_user_id_idx ON public.members (user_id, room_id);

CREATE OR REPLACE FUNCTION public.user_room_ids()
RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT room_id FROM public.members WHERE user_id = auth.uid()
$$;
REVOKE EXECUTE ON FUNCTION public.user_room_ids() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.user_room_ids() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.cleanup_stale_members(_room_id uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  DELETE FROM public.members
  WHERE room_id = _room_id AND is_driving = false
    AND last_update < now() - interval '1 hour'
    AND user_id IS DISTINCT FROM auth.uid()
    AND auth.uid() IS NOT NULL
$$;
REVOKE EXECUTE ON FUNCTION public.cleanup_stale_members(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.cleanup_stale_members(uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS trips_read_all ON public.trips;
DROP POLICY IF EXISTS trips_insert_all ON public.trips;
DROP POLICY IF EXISTS trips_update_all ON public.trips;
DROP POLICY IF EXISTS trips_delete_all ON public.trips;
CREATE POLICY trips_select_own ON public.trips FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY trips_insert_own ON public.trips FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY trips_update_own ON public.trips FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY trips_delete_own ON public.trips FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

DROP POLICY IF EXISTS members_read_all ON public.members;
DROP POLICY IF EXISTS members_insert_all ON public.members;
DROP POLICY IF EXISTS members_update_all ON public.members;
DROP POLICY IF EXISTS members_delete_all ON public.members;
CREATE POLICY members_select_room ON public.members FOR SELECT TO authenticated USING (user_id = (select auth.uid()) OR room_id IN (select public.user_room_ids()));
CREATE POLICY members_insert_own ON public.members FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY members_update_own ON public.members FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY members_delete_own ON public.members FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.trips, public.members TO authenticated;
GRANT ALL ON public.trips, public.members TO service_role;