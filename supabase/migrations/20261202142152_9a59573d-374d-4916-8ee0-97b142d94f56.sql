ALTER TABLE public.letter_status_history DROP CONSTRAINT IF EXISTS letter_status_history_changed_by_fkey;
ALTER TABLE public.letter_status_history ADD CONSTRAINT letter_status_history_changed_by_fkey
  FOREIGN KEY (changed_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.letter_status_history ADD COLUMN is_initial boolean NOT NULL DEFAULT false;
UPDATE public.letter_status_history SET is_initial = true WHERE changed_by IS NULL AND from_status IS NULL;

CREATE OR REPLACE FUNCTION public.log_letter_status_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.letter_status_history (letter_id, from_status, to_status, changed_by, is_initial)
    VALUES (NEW.id, NULL, NEW.status, auth.uid(), false);
  ELSIF OLD.status IS DISTINCT FROM NEW.status THEN
    INSERT INTO public.letter_status_history (letter_id, from_status, to_status, changed_by, is_initial)
    VALUES (NEW.id, OLD.status, NEW.status, auth.uid(), false);
  END IF;
  RETURN NULL;
END $$;
REVOKE EXECUTE ON FUNCTION public.log_letter_status_change() FROM public, anon, authenticated;

DROP TRIGGER IF EXISTS letters_status_history_upd ON public.letters;
CREATE TRIGGER letters_status_history_upd AFTER UPDATE OF status ON public.letters
  FOR EACH ROW EXECUTE FUNCTION public.log_letter_status_change();

-- Safety net: create missing profiles (check found none at migration time)
INSERT INTO public.profiles (id, email)
SELECT u.id, coalesce(u.email, '') FROM auth.users u
WHERE NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = u.id);