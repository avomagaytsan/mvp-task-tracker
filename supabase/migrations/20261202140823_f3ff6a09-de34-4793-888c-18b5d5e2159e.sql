INSERT INTO public.vacations (employee_id, date_from, date_to)
SELECT e.id, e.vacation_from, COALESCE(e.vacation_to, e.vacation_from)
FROM public.employees e
WHERE e.vacation_from IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM public.vacations v WHERE v.employee_id = e.id AND v.date_from = e.vacation_from);
ALTER TABLE public.employees DROP COLUMN vacation_from, DROP COLUMN vacation_to;