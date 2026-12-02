
ALTER TABLE public.user_roles DROP CONSTRAINT user_roles_user_id_role_key;
ALTER TABLE public.user_roles ADD CONSTRAINT user_roles_user_id_key UNIQUE (user_id);
INSERT INTO public.user_roles (user_id, role) SELECT id, 'none' FROM auth.users u WHERE NOT EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = u.id);

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL DEFAULT '',
  employee_id uuid REFERENCES public.employees(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE INDEX profiles_employee_id_idx ON public.profiles(employee_id);
INSERT INTO public.profiles (id, email) SELECT id, coalesce(email,'') FROM auth.users ON CONFLICT DO NOTHING;
CREATE TRIGGER update_profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE POLICY "Own profile or manager can view" ON public.profiles FOR SELECT TO authenticated
  USING (id = (SELECT auth.uid()) OR (SELECT private.has_role((SELECT auth.uid()), 'manager')));
CREATE POLICY "Managers can edit profiles" ON public.profiles FOR UPDATE TO authenticated
  USING ((SELECT private.has_role((SELECT auth.uid()), 'manager'))) WITH CHECK ((SELECT private.has_role((SELECT auth.uid()), 'manager')));

-- new users: profile + no access
CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, email) VALUES (NEW.id, coalesce(NEW.email,'')) ON CONFLICT DO NOTHING;
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'none') ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM public, anon, authenticated;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- user_roles policies
DROP POLICY "Users can see their own roles" ON public.user_roles;
GRANT SELECT, UPDATE ON public.user_roles TO authenticated;
CREATE POLICY "Own role or manager can view" ON public.user_roles FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR (SELECT private.has_role((SELECT auth.uid()), 'manager')));
CREATE POLICY "Managers can change roles" ON public.user_roles FOR UPDATE TO authenticated
  USING ((SELECT private.has_role((SELECT auth.uid()), 'manager'))) WITH CHECK ((SELECT private.has_role((SELECT auth.uid()), 'manager')));

CREATE OR REPLACE FUNCTION private.user_roles_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.user_id <> OLD.user_id THEN RAISE EXCEPTION 'Нельзя менять пользователя у роли'; END IF;
  IF auth.uid() IS NOT NULL AND OLD.user_id = auth.uid() AND (TG_OP = 'DELETE' OR NEW.role <> OLD.role) THEN
    RAISE EXCEPTION 'Нельзя менять собственную роль';
  END IF;
  IF OLD.role = 'manager' AND (TG_OP = 'DELETE' OR NEW.role <> 'manager')
     AND (SELECT count(*) FROM public.user_roles WHERE role = 'manager') <= 1 THEN
    RAISE EXCEPTION 'Нельзя лишить роли последнего руководителя';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER user_roles_guard BEFORE UPDATE OR DELETE ON public.user_roles FOR EACH ROW EXECUTE FUNCTION private.user_roles_guard();

-- access = manager or employee
CREATE OR REPLACE FUNCTION private.has_access(_uid uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _uid AND role IN ('manager','employee'))
$$;
GRANT USAGE ON SCHEMA private TO authenticated;
GRANT EXECUTE ON FUNCTION private.has_access(uuid) TO authenticated, service_role;

ALTER POLICY "Signed-in users can add employees" ON public.employees WITH CHECK ((SELECT private.has_access((SELECT auth.uid()))));
ALTER POLICY "Signed-in users can edit employees" ON public.employees USING ((SELECT private.has_access((SELECT auth.uid())))) WITH CHECK ((SELECT private.has_access((SELECT auth.uid()))));
ALTER POLICY "Signed-in users can view employees" ON public.employees USING ((SELECT private.has_access((SELECT auth.uid()))));
ALTER POLICY "Signed-in users can add letters" ON public.letters WITH CHECK ((SELECT private.has_access((SELECT auth.uid()))));
ALTER POLICY "Signed-in users can delete letters" ON public.letters USING ((SELECT private.has_access((SELECT auth.uid()))));
ALTER POLICY "Signed-in users can edit letters" ON public.letters USING ((SELECT private.has_access((SELECT auth.uid())))) WITH CHECK ((SELECT private.has_access((SELECT auth.uid()))));
ALTER POLICY "Signed-in users can view letters" ON public.letters USING ((SELECT private.has_access((SELECT auth.uid()))));
ALTER POLICY "Signed-in users can add projects" ON public.projects WITH CHECK ((SELECT private.has_access((SELECT auth.uid()))));
ALTER POLICY "Signed-in users can edit projects" ON public.projects USING ((SELECT private.has_access((SELECT auth.uid())))) WITH CHECK ((SELECT private.has_access((SELECT auth.uid()))));
ALTER POLICY "Signed-in users can view projects" ON public.projects USING ((SELECT private.has_access((SELECT auth.uid()))));
ALTER POLICY "Signed-in users can add vacations" ON public.vacations WITH CHECK ((SELECT private.has_access((SELECT auth.uid()))));
ALTER POLICY "Signed-in users can delete vacations" ON public.vacations USING ((SELECT private.has_access((SELECT auth.uid()))));
ALTER POLICY "Signed-in users can edit vacations" ON public.vacations USING ((SELECT private.has_access((SELECT auth.uid())))) WITH CHECK ((SELECT private.has_access((SELECT auth.uid()))));
ALTER POLICY "Signed-in users can view vacations" ON public.vacations USING ((SELECT private.has_access((SELECT auth.uid()))));
ALTER POLICY "Signed-in users can view weights" ON public.status_weights USING ((SELECT private.has_access((SELECT auth.uid()))));
