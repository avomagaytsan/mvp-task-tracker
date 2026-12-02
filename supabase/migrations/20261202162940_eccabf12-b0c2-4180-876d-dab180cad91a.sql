GRANT DELETE ON public.projects TO authenticated;
GRANT ALL ON public.projects TO service_role;

CREATE POLICY "Signed-in users can delete projects"
ON public.projects
FOR DELETE
TO authenticated
USING ((SELECT private.has_access((SELECT auth.uid()))));