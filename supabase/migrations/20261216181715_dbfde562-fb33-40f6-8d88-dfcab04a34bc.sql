DROP POLICY "Only managers can delete letters" ON public.letters;
CREATE POLICY "Managers can delete letters" ON public.letters
  FOR DELETE TO authenticated
  USING ((SELECT private.has_role((SELECT auth.uid()), 'manager'::app_role)) OR (is_demo AND (SELECT private.is_tester((SELECT auth.uid())))));