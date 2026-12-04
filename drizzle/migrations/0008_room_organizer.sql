ALTER TABLE public.rooms ADD COLUMN route_locked boolean NOT NULL DEFAULT false;

CREATE TABLE public.room_bans (
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (room_id, user_id)
);
CREATE INDEX room_bans_user_id_idx ON public.room_bans (user_id);
GRANT SELECT ON public.room_bans TO authenticated;
GRANT ALL ON public.room_bans TO service_role;
ALTER TABLE public.room_bans ENABLE ROW LEVEL SECURITY;
CREATE POLICY room_bans_select_organizer ON public.room_bans FOR SELECT TO authenticated
  USING (room_id IN (SELECT id FROM public.rooms WHERE created_by = (SELECT auth.uid())));

CREATE OR REPLACE FUNCTION public.is_banned(_room_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.room_bans WHERE room_id = _room_id AND user_id = auth.uid())
$$;
REVOKE EXECUTE ON FUNCTION public.is_banned(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_banned(uuid) TO authenticated, service_role;

DROP POLICY members_insert_own ON public.members;
CREATE POLICY members_insert_own ON public.members FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()) AND NOT public.is_banned(room_id));

CREATE OR REPLACE FUNCTION public.guard_room_update()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR auth.uid() = OLD.created_by THEN RETURN NEW; END IF;
  IF NEW.route_locked IS DISTINCT FROM OLD.route_locked OR NEW.created_by IS DISTINCT FROM OLD.created_by OR NEW.code IS DISTINCT FROM OLD.code THEN
    RAISE EXCEPTION 'Doar organizatorul poate face asta' USING ERRCODE = '42501';
  END IF;
  IF OLD.route_locked AND (NEW.dest_lat IS DISTINCT FROM OLD.dest_lat OR NEW.dest_lng IS DISTINCT FROM OLD.dest_lng
      OR NEW.dest_label IS DISTINCT FROM OLD.dest_label OR NEW.waypoints IS DISTINCT FROM OLD.waypoints) THEN
    RAISE EXCEPTION 'Traseul este blocat de organizator' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER rooms_guard_update BEFORE UPDATE ON public.rooms FOR EACH ROW EXECUTE FUNCTION public.guard_room_update();

CREATE OR REPLACE FUNCTION public.remove_room_member(_member_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE m record;
BEGIN
  SELECT mb.room_id, mb.user_id INTO m FROM public.members mb JOIN public.rooms r ON r.id = mb.room_id
   WHERE mb.id = _member_id AND r.created_by = auth.uid();
  IF NOT FOUND THEN RAISE EXCEPTION 'Doar organizatorul poate scoate membri' USING ERRCODE = '42501'; END IF;
  IF m.user_id = auth.uid() THEN RAISE EXCEPTION 'Nu te poți scoate singur'; END IF;
  IF m.user_id IS NOT NULL THEN
    INSERT INTO public.room_bans (room_id, user_id) VALUES (m.room_id, m.user_id) ON CONFLICT DO NOTHING;
    DELETE FROM public.members WHERE room_id = m.room_id AND user_id = m.user_id;
  ELSE
    DELETE FROM public.members WHERE id = _member_id;
  END IF;
END $$;
REVOKE EXECUTE ON FUNCTION public.remove_room_member(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.remove_room_member(uuid) TO authenticated, service_role;