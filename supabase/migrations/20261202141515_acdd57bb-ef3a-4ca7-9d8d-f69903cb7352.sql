CREATE TABLE public.letter_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  letter_id uuid NOT NULL REFERENCES public.letters(id) ON DELETE CASCADE,
  from_status text,
  to_status text NOT NULL,
  changed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  changed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX letter_status_history_letter_changed_idx ON public.letter_status_history (letter_id, changed_at);
CREATE INDEX letter_status_history_changed_by_idx ON public.letter_status_history (changed_by);

GRANT SELECT ON public.letter_status_history TO authenticated;
GRANT ALL ON public.letter_status_history TO service_role;
ALTER TABLE public.letter_status_history ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in users can view status history" ON public.letter_status_history
  FOR SELECT TO authenticated USING ((SELECT private.has_access((SELECT auth.uid()))));
-- No INSERT/UPDATE/DELETE policies: rows are written only by the trigger below.

CREATE OR REPLACE FUNCTION public.log_letter_status_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.letter_status_history (letter_id, from_status, to_status, changed_by)
    VALUES (NEW.id, NULL, NEW.status, auth.uid());
  ELSIF OLD.status IS DISTINCT FROM NEW.status THEN
    INSERT INTO public.letter_status_history (letter_id, from_status, to_status, changed_by)
    VALUES (NEW.id, OLD.status, NEW.status, auth.uid());
  END IF;
  RETURN NULL;
END $$;
REVOKE EXECUTE ON FUNCTION public.log_letter_status_change() FROM public, anon, authenticated;

CREATE TRIGGER letters_status_history_ins AFTER INSERT ON public.letters
  FOR EACH ROW EXECUTE FUNCTION public.log_letter_status_change();
CREATE TRIGGER letters_status_history_upd AFTER UPDATE ON public.letters
  FOR EACH ROW EXECUTE FUNCTION public.log_letter_status_change();

-- Starting rows for existing letters: this is the INITIAL STATE at migration time, not real history.
INSERT INTO public.letter_status_history (letter_id, from_status, to_status, changed_by, changed_at)
SELECT id, NULL, status, NULL, created_at FROM public.letters;