DROP VIEW IF EXISTS public.metrics_prep_duration;
DROP VIEW IF EXISTS public.metrics_status_time;

CREATE VIEW public.metrics_prep_duration WITH (security_invoker = on) AS
WITH m AS (SELECT v AS include_demo FROM (VALUES (false), (true)) t(v)
           WHERE (SELECT private.has_role((SELECT auth.uid()), 'manager'::app_role))),
per_letter AS (
  SELECT h.letter_id, l.is_demo,
    min(h.changed_at) AS first_at,
    min(h.changed_at) FILTER (WHERE h.to_status = 'Запущено') AS launched_at
  FROM public.letter_status_history h JOIN public.letters l ON l.id = h.letter_id
  WHERE NOT h.is_initial GROUP BY h.letter_id, l.is_demo)
SELECT m.include_demo, count(p.letter_id)::int AS letters,
  round((avg(extract(epoch FROM p.launched_at - p.first_at)) / 86400)::numeric, 1) AS avg_days
FROM m LEFT JOIN per_letter p ON p.launched_at IS NOT NULL AND p.launched_at > p.first_at AND (m.include_demo OR NOT p.is_demo)
GROUP BY m.include_demo;

CREATE VIEW public.metrics_status_time WITH (security_invoker = on) AS
WITH m AS (SELECT v AS include_demo FROM (VALUES (false), (true)) t(v)
           WHERE (SELECT private.has_role((SELECT auth.uid()), 'manager'::app_role))),
seg AS (
  SELECT h.to_status AS status, l.is_demo,
    lead(h.changed_at) OVER (PARTITION BY h.letter_id ORDER BY h.changed_at) - h.changed_at AS dur
  FROM public.letter_status_history h JOIN public.letters l ON l.id = h.letter_id
  WHERE NOT h.is_initial)
SELECT m.include_demo, s.status, w.position, count(*)::int AS segments,
  round((avg(extract(epoch FROM s.dur)) / 86400)::numeric, 1) AS avg_days
FROM m JOIN seg s ON s.dur IS NOT NULL AND (m.include_demo OR NOT s.is_demo)
LEFT JOIN public.status_weights w ON w.status = s.status
GROUP BY m.include_demo, s.status, w.position;

GRANT SELECT ON public.metrics_prep_duration, public.metrics_status_time TO authenticated, service_role;
NOTIFY pgrst, 'reload schema';