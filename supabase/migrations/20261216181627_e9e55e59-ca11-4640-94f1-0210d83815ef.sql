CREATE TABLE public.letter_change_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  letter_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('subject','launch_date','deleted')),
  subject text NOT NULL,
  old_value text,
  new_value text,
  is_demo boolean NOT NULL DEFAULT false,
  changed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  changed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX letter_change_history_letter_idx ON public.letter_change_history (letter_id, changed_at DESC);
CREATE INDEX letter_change_history_kind_idx ON public.letter_change_history (kind, changed_at DESC);
CREATE INDEX letter_change_history_changed_by_idx ON public.letter_change_history (changed_by);

GRANT SELECT ON public.letter_change_history TO authenticated;
GRANT ALL ON public.letter_change_history TO service_role;
ALTER TABLE public.letter_change_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Team can view letter change history" ON public.letter_change_history
  FOR SELECT TO authenticated
  USING ((SELECT private.has_access((SELECT auth.uid()))) OR (is_demo AND (SELECT private.is_tester((SELECT auth.uid())))));

CREATE OR REPLACE FUNCTION public.log_letter_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    INSERT INTO public.letter_change_history (letter_id, kind, subject, old_value, is_demo, changed_by)
    VALUES (OLD.id, 'deleted', OLD.subject, OLD.launch_date::text, OLD.is_demo, auth.uid());
    RETURN OLD;
  END IF;
  IF NEW.subject IS DISTINCT FROM OLD.subject THEN
    INSERT INTO public.letter_change_history (letter_id, kind, subject, old_value, new_value, is_demo, changed_by)
    VALUES (NEW.id, 'subject', NEW.subject, OLD.subject, NEW.subject, NEW.is_demo, auth.uid());
  END IF;
  IF NEW.launch_date IS DISTINCT FROM OLD.launch_date THEN
    INSERT INTO public.letter_change_history (letter_id, kind, subject, old_value, new_value, is_demo, changed_by)
    VALUES (NEW.id, 'launch_date', NEW.subject, OLD.launch_date::text, NEW.launch_date::text, NEW.is_demo, auth.uid());
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.log_letter_change() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER letters_change_history_upd AFTER UPDATE OF subject, launch_date ON public.letters
  FOR EACH ROW EXECUTE FUNCTION public.log_letter_change();
CREATE TRIGGER letters_change_history_del AFTER DELETE ON public.letters
  FOR EACH ROW EXECUTE FUNCTION public.log_letter_change();

DROP POLICY "Managers can delete letters" ON public.letters;
CREATE POLICY "Only managers can delete letters" ON public.letters
  FOR DELETE TO authenticated
  USING ((SELECT private.has_role((SELECT auth.uid()), 'manager'::app_role)));

ALTER TABLE public.profiles ADD COLUMN guide_seen_at timestamptz;
CREATE OR REPLACE FUNCTION public.mark_guide_seen() RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.profiles SET guide_seen_at = now() WHERE id = auth.uid() AND guide_seen_at IS NULL
$$;
REVOKE ALL ON FUNCTION public.mark_guide_seen() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_guide_seen() TO authenticated;