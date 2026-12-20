GRANT DELETE ON public.rooms TO authenticated;
CREATE POLICY rooms_delete_creator ON public.rooms FOR DELETE TO authenticated
  USING (created_by = (SELECT auth.uid()));