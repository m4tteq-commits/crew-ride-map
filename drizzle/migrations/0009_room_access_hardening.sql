CREATE OR REPLACE FUNCTION public.join_room(_code text, _device_id text, _nickname text, _color text)
RETURNS TABLE(room_id uuid, member_id uuid) LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r uuid; m uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not signed in' USING ERRCODE = '42501'; END IF;
  IF _color !~ '^#[0-9a-fA-F]{6}$' OR length(_nickname) NOT BETWEEN 1 AND 40 OR length(_device_id) NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'invalid input' USING ERRCODE = '22023';
  END IF;
  SELECT id INTO r FROM public.rooms WHERE code = upper(trim(_code));
  IF r IS NULL THEN RETURN; END IF;
  IF EXISTS (SELECT 1 FROM public.room_bans b WHERE b.room_id = r AND b.user_id = auth.uid()) THEN
    RAISE EXCEPTION 'banned' USING ERRCODE = '42501';
  END IF;
  SELECT id INTO m FROM public.members WHERE members.room_id = r AND user_id = auth.uid() AND device_id = _device_id LIMIT 1;
  IF m IS NULL THEN
    INSERT INTO public.members (room_id, device_id, nickname, color, user_id)
    VALUES (r, _device_id, _nickname, _color, auth.uid()) RETURNING id INTO m;
  ELSE
    UPDATE public.members SET nickname = _nickname, color = _color WHERE id = m;
  END IF;
  room_id := r; member_id := m; RETURN NEXT;
END $$;
REVOKE EXECUTE ON FUNCTION public.join_room(text, text, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.join_room(text, text, text, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.room_exists(_code text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (SELECT 1 FROM public.rooms WHERE code = upper(trim(_code)))
$$;
REVOKE EXECUTE ON FUNCTION public.room_exists(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.room_exists(text) TO authenticated, service_role;

DROP POLICY members_insert_own ON public.members;

DROP POLICY rooms_select_signed_in ON public.rooms;
CREATE POLICY rooms_select_members ON public.rooms FOR SELECT TO authenticated
  USING (created_by = (SELECT auth.uid()) OR id IN (SELECT public.user_room_ids()));

CREATE OR REPLACE FUNCTION public.cleanup_stale_members(_room_id uuid)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
BEGIN
  IF auth.uid() IS NULL OR _room_id NOT IN (SELECT public.user_room_ids()) THEN RETURN; END IF;
  DELETE FROM public.members
  WHERE room_id = _room_id AND is_driving = false
    AND last_update < now() - interval '1 hour'
    AND user_id IS DISTINCT FROM auth.uid();
  DELETE FROM public.room_messages
  WHERE room_id = _room_id AND message_type = 'text'
    AND created_at < now() - interval '7 days';
END;
$function$;

ALTER TABLE public.members ADD CONSTRAINT members_color_hex CHECK (color ~ '^#[0-9a-fA-F]{6}$');

CREATE OR REPLACE FUNCTION public.validate_trip()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.ended_at IS NOT NULL THEN
    IF NEW.ended_at < NEW.started_at OR NEW.ended_at > now() + interval '5 minutes' THEN
      RAISE EXCEPTION 'invalid trip end' USING ERRCODE = '22023';
    END IF;
    NEW.duration_s := LEAST(NEW.duration_s, GREATEST(0, extract(epoch FROM NEW.ended_at - NEW.started_at)::int));
  END IF;
  IF NEW.max_speed_kmh < 0 OR NEW.max_speed_kmh > 300 OR NEW.avg_speed_kmh < 0 OR NEW.avg_speed_kmh > NEW.max_speed_kmh + 0.01
     OR NEW.distance_m < 0 OR NEW.distance_m > (NEW.duration_s * NEW.max_speed_kmh / 3.6) * 1.1 + 50 THEN
    RAISE EXCEPTION 'implausible trip stats' USING ERRCODE = '22023';
  END IF;
  IF TG_OP = 'UPDATE' AND (NEW.started_at IS DISTINCT FROM OLD.started_at OR (OLD.ended_at IS NOT NULL AND (
       NEW.distance_m IS DISTINCT FROM OLD.distance_m OR NEW.max_speed_kmh IS DISTINCT FROM OLD.max_speed_kmh))) THEN
    RAISE EXCEPTION 'trip is final' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trips_validate BEFORE INSERT OR UPDATE ON public.trips FOR EACH ROW EXECUTE FUNCTION public.validate_trip();