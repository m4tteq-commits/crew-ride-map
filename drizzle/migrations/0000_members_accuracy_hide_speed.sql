ALTER TABLE public.members ADD COLUMN IF NOT EXISTS accuracy_m double precision;
ALTER TABLE public.members ADD COLUMN IF NOT EXISTS hide_speed boolean NOT NULL DEFAULT false;