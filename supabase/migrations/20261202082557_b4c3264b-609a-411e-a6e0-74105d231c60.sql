GRANT DELETE ON public.letters TO authenticated;
CREATE POLICY "Signed-in users can delete letters" ON public.letters FOR DELETE TO authenticated USING ((SELECT auth.uid()) IS NOT NULL);