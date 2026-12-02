CREATE OR REPLACE FUNCTION public.letters_assignee_guard() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF auth.role() = 'service_role' THEN RETURN NEW; END IF;
  IF (TG_OP = 'INSERT' AND NEW.assignee_id IS NOT NULL) OR (TG_OP = 'UPDATE' AND NEW.assignee_id IS DISTINCT FROM OLD.assignee_id) THEN
    IF NOT private.has_role(auth.uid(), 'manager') THEN RAISE EXCEPTION 'Only a manager can assign letters'; END IF;
  END IF;
  RETURN NEW;
END $$;