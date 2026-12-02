CREATE SCHEMA IF NOT EXISTS private;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;
CREATE OR REPLACE FUNCTION private.has_role(_user_id uuid, _role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $$;
REVOKE EXECUTE ON FUNCTION private.has_role(uuid, public.app_role) FROM public, anon;
GRANT EXECUTE ON FUNCTION private.has_role(uuid, public.app_role) TO authenticated, service_role;
DROP POLICY "Managers can edit weights" ON public.status_weights;
CREATE POLICY "Managers can edit weights" ON public.status_weights FOR UPDATE TO authenticated USING ((SELECT private.has_role((SELECT auth.uid()), 'manager'))) WITH CHECK ((SELECT private.has_role((SELECT auth.uid()), 'manager')));
CREATE OR REPLACE FUNCTION public.letters_assignee_guard() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
BEGIN
  IF (TG_OP = 'INSERT' AND NEW.assignee_id IS NOT NULL) OR (TG_OP = 'UPDATE' AND NEW.assignee_id IS DISTINCT FROM OLD.assignee_id) THEN
    IF NOT private.has_role(auth.uid(), 'manager') THEN RAISE EXCEPTION 'Only a manager can assign letters'; END IF;
  END IF;
  RETURN NEW;
END $$;
DROP FUNCTION public.has_role(uuid, public.app_role);
CREATE INDEX letters_status_idx ON public.letters(status);