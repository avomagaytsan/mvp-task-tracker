CREATE TABLE public.events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type text NOT NULL,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  letter_id uuid REFERENCES public.letters(id) ON DELETE SET NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_demo boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX events_user_id_idx ON public.events (user_id);
CREATE INDEX events_letter_id_idx ON public.events (letter_id);
CREATE INDEX events_type_created_idx ON public.events (event_type, created_at);
GRANT SELECT, INSERT ON public.events TO authenticated;
GRANT ALL ON public.events TO service_role;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users insert own events" ON public.events FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY "Managers read events" ON public.events FOR SELECT TO authenticated
  USING ((SELECT private.has_role((SELECT auth.uid()), 'manager'::app_role)));

ALTER TABLE public.letters ADD COLUMN initial_assignee_id uuid REFERENCES public.employees(id) ON DELETE SET NULL;
CREATE INDEX letters_initial_assignee_idx ON public.letters (initial_assignee_id);
ALTER TABLE public.letters DISABLE TRIGGER USER;
UPDATE public.letters SET initial_assignee_id = assignee_id WHERE initial_assignee_id IS NULL;
ALTER TABLE public.letters ENABLE TRIGGER USER;

CREATE OR REPLACE FUNCTION public.letters_initial_assignee_guard()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.initial_assignee_id := NEW.assignee_id;
  ELSE
    NEW.initial_assignee_id := OLD.initial_assignee_id;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER letters_initial_assignee_trg BEFORE INSERT OR UPDATE ON public.letters
  FOR EACH ROW EXECUTE FUNCTION public.letters_initial_assignee_guard();