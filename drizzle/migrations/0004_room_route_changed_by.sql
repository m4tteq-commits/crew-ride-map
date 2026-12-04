ALTER TABLE public.rooms ADD COLUMN route_changed_by uuid;
ALTER TABLE public.rooms ADD COLUMN route_changed_by_name text;
ALTER TABLE public.rooms ADD COLUMN route_change_kind text;