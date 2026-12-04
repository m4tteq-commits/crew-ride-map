ALTER TABLE public.rooms ADD COLUMN created_by uuid DEFAULT auth.uid();

DROP POLICY IF EXISTS rooms_read_all ON public.rooms;
DROP POLICY IF EXISTS rooms_insert_all ON public.rooms;
DROP POLICY IF EXISTS rooms_update_all ON public.rooms;
CREATE POLICY rooms_select_signed_in ON public.rooms FOR SELECT TO authenticated USING ((select auth.uid()) IS NOT NULL);
CREATE POLICY rooms_insert_own ON public.rooms FOR INSERT TO authenticated WITH CHECK (created_by = (select auth.uid()));
CREATE POLICY rooms_update_members ON public.rooms FOR UPDATE TO authenticated USING (id IN (select public.user_room_ids())) WITH CHECK (id IN (select public.user_room_ids()));
GRANT SELECT, INSERT, UPDATE ON public.rooms TO authenticated;
GRANT ALL ON public.rooms TO service_role;

DROP POLICY IF EXISTS trip_points_read_all ON public.trip_points;
DROP POLICY IF EXISTS trip_points_insert_all ON public.trip_points;
CREATE POLICY trip_points_select_own ON public.trip_points FOR SELECT TO authenticated USING (trip_id IN (select id from public.trips where user_id = (select auth.uid())));
CREATE POLICY trip_points_insert_own ON public.trip_points FOR INSERT TO authenticated WITH CHECK (trip_id IN (select id from public.trips where user_id = (select auth.uid())));
CREATE INDEX IF NOT EXISTS trip_points_trip_id_idx ON public.trip_points (trip_id);
GRANT SELECT, INSERT ON public.trip_points TO authenticated;
GRANT USAGE ON SEQUENCE public.trip_points_id_seq TO authenticated;
GRANT ALL ON public.trip_points TO service_role;