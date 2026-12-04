CREATE OR REPLACE FUNCTION public.cleanup_stale_members(_room_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RETURN; END IF;
  DELETE FROM public.members
  WHERE room_id = _room_id AND is_driving = false
    AND last_update < now() - interval '1 hour'
    AND user_id IS DISTINCT FROM auth.uid();
  IF _room_id IN (SELECT public.user_room_ids()) THEN
    DELETE FROM public.room_messages
    WHERE room_id = _room_id AND message_type = 'text'
      AND created_at < now() - interval '7 days';
  END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.cleanup_stale_members(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.cleanup_stale_members(uuid) TO authenticated, service_role;