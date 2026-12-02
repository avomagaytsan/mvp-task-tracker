CREATE TYPE public.app_role AS ENUM ('manager');
CREATE TABLE public.user_roles (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL, role public.app_role NOT NULL, UNIQUE (user_id, role));
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can see their own roles" ON public.user_roles FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $$;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;

INSERT INTO public.user_roles (user_id, role) SELECT id, 'manager' FROM auth.users WHERE email = 'gamovanastya@gmail.com';

CREATE TABLE public.status_weights (status text PRIMARY KEY, weight integer NOT NULL CHECK (weight BETWEEN 0 AND 5), position integer NOT NULL DEFAULT 0, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT, UPDATE ON public.status_weights TO authenticated;
GRANT ALL ON public.status_weights TO service_role;
ALTER TABLE public.status_weights ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in users can view weights" ON public.status_weights FOR SELECT TO authenticated USING ((SELECT auth.uid()) IS NOT NULL);
CREATE POLICY "Managers can edit weights" ON public.status_weights FOR UPDATE TO authenticated USING ((SELECT public.has_role((SELECT auth.uid()), 'manager'))) WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'manager')));
CREATE TRIGGER update_status_weights_updated_at BEFORE UPDATE ON public.status_weights FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
INSERT INTO public.status_weights (status, weight, position) VALUES
('Проект',5,1),('Согласование',1,2),('Правки в макет',2,3),('Корр или перевод',2,4),('Верстка',2,5),('Правки в верстку',3,6),('Ждем списки',1,7),('Согласование АЛМ',1,8),('Согласование АП',1,9),('Согл МИК',1,10),('Вычитка',4,11),('Запущено',0,12),('СТОП',0,13),('Загружено в логику',0,14);

ALTER TABLE public.letters ADD COLUMN status text NOT NULL DEFAULT 'Проект' REFERENCES public.status_weights(status) ON UPDATE CASCADE, ADD COLUMN assignee_id uuid REFERENCES public.employees(id);
CREATE INDEX letters_assignee_id_idx ON public.letters(assignee_id);

CREATE OR REPLACE FUNCTION public.letters_assignee_guard() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
BEGIN
  IF (TG_OP = 'INSERT' AND NEW.assignee_id IS NOT NULL) OR (TG_OP = 'UPDATE' AND NEW.assignee_id IS DISTINCT FROM OLD.assignee_id) THEN
    IF NOT public.has_role(auth.uid(), 'manager') THEN RAISE EXCEPTION 'Only a manager can assign letters'; END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER letters_assignee_guard BEFORE INSERT OR UPDATE ON public.letters FOR EACH ROW EXECUTE FUNCTION public.letters_assignee_guard();