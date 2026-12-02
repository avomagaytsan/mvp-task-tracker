CREATE OR REPLACE FUNCTION private.is_tester(_uid uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _uid AND role = 'tester') $$;
CREATE OR REPLACE FUNCTION private.project_has_real_letters(_pid uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM public.letters WHERE project_id = _pid AND NOT is_demo) $$;
CREATE OR REPLACE FUNCTION private.employee_is_demo(_eid uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT coalesce((SELECT is_demo FROM public.employees WHERE id = _eid), false) $$;
GRANT EXECUTE ON FUNCTION private.is_tester(uuid), private.project_has_real_letters(uuid), private.employee_is_demo(uuid) TO authenticated;

-- letters
DROP POLICY "Signed-in users can view letters" ON public.letters;
CREATE POLICY "Signed-in users can view letters" ON public.letters FOR SELECT TO authenticated
USING ((SELECT private.has_access((SELECT auth.uid()))) OR (is_demo AND (SELECT private.is_tester((SELECT auth.uid())))));
DROP POLICY "Managers can add letters" ON public.letters;
CREATE POLICY "Managers can add letters" ON public.letters FOR INSERT TO authenticated
WITH CHECK ((SELECT private.has_role((SELECT auth.uid()), 'manager'::app_role)) OR (is_demo AND (SELECT private.is_tester((SELECT auth.uid())))));
DROP POLICY "Managers can delete letters" ON public.letters;
CREATE POLICY "Managers can delete letters" ON public.letters FOR DELETE TO authenticated
USING ((SELECT private.has_role((SELECT auth.uid()), 'manager'::app_role)) OR (is_demo AND (SELECT private.is_tester((SELECT auth.uid())))));
DROP POLICY "Managers or own assignee can edit letters" ON public.letters;
CREATE POLICY "Managers or own assignee can edit letters" ON public.letters FOR UPDATE TO authenticated
USING ((SELECT private.has_role((SELECT auth.uid()), 'manager'::app_role))
  OR ((SELECT private.has_access((SELECT auth.uid()))) AND assignee_id IS NOT NULL AND assignee_id = (SELECT private.my_employee_id((SELECT auth.uid()))))
  OR (is_demo AND (SELECT private.is_tester((SELECT auth.uid())))))
WITH CHECK ((SELECT private.has_role((SELECT auth.uid()), 'manager'::app_role))
  OR ((SELECT private.has_access((SELECT auth.uid()))) AND assignee_id IS NOT NULL AND assignee_id = (SELECT private.my_employee_id((SELECT auth.uid()))))
  OR (is_demo AND (SELECT private.is_tester((SELECT auth.uid())))));

CREATE OR REPLACE FUNCTION public.letters_assignee_guard() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF auth.role() = 'service_role' OR private.has_role(auth.uid(), 'manager') THEN RETURN NEW; END IF;
  IF private.is_tester(auth.uid()) THEN
    IF NOT NEW.is_demo OR (TG_OP = 'UPDATE' AND NOT OLD.is_demo) THEN
      RAISE EXCEPTION 'Testers can work only with demo letters' USING ERRCODE = '42501';
    END IF;
    IF NEW.project_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.projects WHERE id = NEW.project_id AND NOT is_demo) THEN
      RAISE EXCEPTION 'Testers can use only demo projects' USING ERRCODE = '42501';
    END IF;
    IF (NEW.assignee_id IS NOT NULL AND NOT private.employee_is_demo(NEW.assignee_id))
       OR (NEW.suggested_assignee_id IS NOT NULL AND NOT private.employee_is_demo(NEW.suggested_assignee_id)) THEN
      RAISE EXCEPTION 'Testers can assign only demo employees' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    RAISE EXCEPTION 'Only a manager can create letters' USING ERRCODE = '42501';
  END IF;
  IF NEW.project_id IS DISTINCT FROM OLD.project_id OR NEW.subject IS DISTINCT FROM OLD.subject
     OR NEW.launch_date IS DISTINCT FROM OLD.launch_date OR NEW.assignee_id IS DISTINCT FROM OLD.assignee_id
     OR NEW.suggested_assignee_id IS DISTINCT FROM OLD.suggested_assignee_id OR NEW.vlast_rf IS DISTINCT FROM OLD.vlast_rf
     OR NEW.is_demo IS DISTINCT FROM OLD.is_demo
     OR NEW.created_at IS DISTINCT FROM OLD.created_at OR NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'Employees can change only status and comment' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;

-- projects
DROP POLICY "Signed-in users can view projects" ON public.projects;
CREATE POLICY "Signed-in users can view projects" ON public.projects FOR SELECT TO authenticated
USING ((SELECT private.has_access((SELECT auth.uid()))) OR (is_demo AND (SELECT private.is_tester((SELECT auth.uid())))));
DROP POLICY "Signed-in users can add projects" ON public.projects;
CREATE POLICY "Signed-in users can add projects" ON public.projects FOR INSERT TO authenticated
WITH CHECK ((SELECT private.has_access((SELECT auth.uid()))) OR (is_demo AND (SELECT private.is_tester((SELECT auth.uid())))));
DROP POLICY "Signed-in users can edit projects" ON public.projects;
CREATE POLICY "Signed-in users can edit projects" ON public.projects FOR UPDATE TO authenticated
USING ((SELECT private.has_access((SELECT auth.uid()))) OR (is_demo AND (SELECT private.is_tester((SELECT auth.uid())))))
WITH CHECK ((SELECT private.has_access((SELECT auth.uid()))) OR (is_demo AND NOT private.project_has_real_letters(id) AND (SELECT private.is_tester((SELECT auth.uid())))));
DROP POLICY "Signed-in users can delete projects" ON public.projects;
CREATE POLICY "Signed-in users can delete projects" ON public.projects FOR DELETE TO authenticated
USING ((SELECT private.has_access((SELECT auth.uid()))) OR (is_demo AND NOT private.project_has_real_letters(id) AND (SELECT private.is_tester((SELECT auth.uid())))));

-- employees
DROP POLICY "Signed-in users can view employees" ON public.employees;
CREATE POLICY "Signed-in users can view employees" ON public.employees FOR SELECT TO authenticated
USING ((SELECT private.has_access((SELECT auth.uid()))) OR (is_demo AND (SELECT private.is_tester((SELECT auth.uid())))));
DROP POLICY "Signed-in users can add employees" ON public.employees;
CREATE POLICY "Signed-in users can add employees" ON public.employees FOR INSERT TO authenticated
WITH CHECK ((SELECT private.has_access((SELECT auth.uid()))) OR (is_demo AND (SELECT private.is_tester((SELECT auth.uid())))));
DROP POLICY "Signed-in users can edit employees" ON public.employees;
CREATE POLICY "Signed-in users can edit employees" ON public.employees FOR UPDATE TO authenticated
USING ((SELECT private.has_access((SELECT auth.uid()))) OR (is_demo AND (SELECT private.is_tester((SELECT auth.uid())))))
WITH CHECK ((SELECT private.has_access((SELECT auth.uid()))) OR (is_demo AND (SELECT private.is_tester((SELECT auth.uid())))));

-- vacations (only of demo employees for testers)
DROP POLICY "Signed-in users can view vacations" ON public.vacations;
CREATE POLICY "Signed-in users can view vacations" ON public.vacations FOR SELECT TO authenticated
USING ((SELECT private.has_access((SELECT auth.uid()))) OR ((SELECT private.is_tester((SELECT auth.uid()))) AND private.employee_is_demo(employee_id)));
DROP POLICY "Signed-in users can add vacations" ON public.vacations;
CREATE POLICY "Signed-in users can add vacations" ON public.vacations FOR INSERT TO authenticated
WITH CHECK ((SELECT private.has_access((SELECT auth.uid()))) OR ((SELECT private.is_tester((SELECT auth.uid()))) AND private.employee_is_demo(employee_id)));
DROP POLICY "Signed-in users can edit vacations" ON public.vacations;
CREATE POLICY "Signed-in users can edit vacations" ON public.vacations FOR UPDATE TO authenticated
USING ((SELECT private.has_access((SELECT auth.uid()))) OR ((SELECT private.is_tester((SELECT auth.uid()))) AND private.employee_is_demo(employee_id)))
WITH CHECK ((SELECT private.has_access((SELECT auth.uid()))) OR ((SELECT private.is_tester((SELECT auth.uid()))) AND private.employee_is_demo(employee_id)));
DROP POLICY "Signed-in users can delete vacations" ON public.vacations;
CREATE POLICY "Signed-in users can delete vacations" ON public.vacations FOR DELETE TO authenticated
USING ((SELECT private.has_access((SELECT auth.uid()))) OR ((SELECT private.is_tester((SELECT auth.uid()))) AND private.employee_is_demo(employee_id)));

-- weights and history
DROP POLICY "Signed-in users can view weights" ON public.status_weights;
CREATE POLICY "Signed-in users can view weights" ON public.status_weights FOR SELECT TO authenticated
USING ((SELECT private.has_access((SELECT auth.uid()))) OR (SELECT private.is_tester((SELECT auth.uid()))));
DROP POLICY "Signed-in users can view status history" ON public.letter_status_history;
CREATE POLICY "Signed-in users can view status history" ON public.letter_status_history FOR SELECT TO authenticated
USING ((SELECT private.has_access((SELECT auth.uid())))
  OR ((SELECT private.is_tester((SELECT auth.uid()))) AND EXISTS (SELECT 1 FROM public.letters l WHERE l.id = letter_id AND l.is_demo)));