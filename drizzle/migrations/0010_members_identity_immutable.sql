CREATE OR REPLACE FUNCTION public.prevent_member_identity_change()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.room_id IS DISTINCT FROM OLD.room_id OR NEW.user_id IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION 'Member room and owner cannot be changed' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER members_prevent_identity_change
BEFORE UPDATE OF room_id, user_id ON public.members
FOR EACH ROW EXECUTE FUNCTION public.prevent_member_identity_change();
