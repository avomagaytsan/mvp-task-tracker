CREATE OR REPLACE FUNCTION private.my_employee_id(_uid uuid) RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$ SELECT employee_id FROM public.profiles WHERE id = _uid $$;
GRANT EXECUTE ON FUNCTION private.my_employee_id(uuid) TO authenticated;

DROP POLICY IF EXISTS "Signed-in users can add letters" ON public.letters;
DROP POLICY IF EXISTS "Signed-in users can delete letters" ON public.letters;
DROP POLICY IF EXISTS "Signed-in users can edit letters" ON public.letters;

CREATE POLICY "Managers can add letters" ON public.letters FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.has_role((SELECT auth.uid()), 'manager'::app_role)));
CREATE POLICY "Managers can delete letters" ON public.letters FOR DELETE TO authenticated
  USING ((SELECT private.has_role((SELECT auth.uid()), 'manager'::app_role)));
CREATE POLICY "Managers or own assignee can edit letters" ON public.letters FOR UPDATE TO authenticated
  USING ((SELECT private.has_role((SELECT auth.uid()), 'manager'::app_role))
    OR ((SELECT private.has_access((SELECT auth.uid()))) AND assignee_id IS NOT NULL AND assignee_id = (SELECT private.my_employee_id((SELECT auth.uid())))))
  WITH CHECK ((SELECT private.has_role((SELECT auth.uid()), 'manager'::app_role))
    OR ((SELECT private.has_access((SELECT auth.uid()))) AND assignee_id IS NOT NULL AND assignee_id = (SELECT private.my_employee_id((SELECT auth.uid())))));

CREATE OR REPLACE FUNCTION public.letters_assignee_guard()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.role() = 'service_role' OR private.has_role(auth.uid(), 'manager') THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    RAISE EXCEPTION 'Only a manager can create letters' USING ERRCODE = '42501';
  END IF;
  IF NEW.project_id IS DISTINCT FROM OLD.project_id OR NEW.subject IS DISTINCT FROM OLD.subject
     OR NEW.launch_date IS DISTINCT FROM OLD.launch_date OR NEW.assignee_id IS DISTINCT FROM OLD.assignee_id
     OR NEW.suggested_assignee_id IS DISTINCT FROM OLD.suggested_assignee_id OR NEW.vlast_rf IS DISTINCT FROM OLD.vlast_rf
     OR NEW.created_at IS DISTINCT FROM OLD.created_at OR NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'Employees can change only status and comment' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $function$;