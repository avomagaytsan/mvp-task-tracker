-- Все представления: security_invoker (действуют RLS таблиц) + строки только для руководителя.
-- Колонка include_demo: false — без учебных записей, true — вместе с ними.

CREATE VIEW public.metrics_acceptance WITH (security_invoker = on) AS
WITH m AS (SELECT v AS include_demo FROM (VALUES (false), (true)) t(v)
           WHERE (SELECT private.has_role((SELECT auth.uid()), 'manager'::app_role)))
SELECT m.include_demo,
  count(l.id) FILTER (WHERE l.initial_assignee_id = l.suggested_assignee_id)::int AS accepted,
  count(l.id)::int AS total
FROM m LEFT JOIN public.letters l
  ON l.suggested_assignee_id IS NOT NULL AND (m.include_demo OR NOT l.is_demo)
GROUP BY m.include_demo;

CREATE VIEW public.metrics_assign_time WITH (security_invoker = on) AS
WITH m AS (SELECT v AS include_demo FROM (VALUES (false), (true)) t(v)
           WHERE (SELECT private.has_role((SELECT auth.uid()), 'manager'::app_role)))
SELECT m.include_demo,
  count(e.id)::int AS events,
  round((percentile_cont(0.5) WITHIN GROUP (ORDER BY (e.payload->>'seconds_to_assign')::numeric) / 60)::numeric, 1) AS median_minutes,
  round(sum((e.payload->>'seconds_to_assign')::numeric) / 60, 1) AS total_minutes
FROM m LEFT JOIN public.events e
  ON e.event_type = 'letter_created' AND e.created_at >= now() - interval '7 days'
 AND jsonb_typeof(e.payload->'seconds_to_assign') = 'number'
 AND (m.include_demo OR NOT e.is_demo)
GROUP BY m.include_demo;

CREATE VIEW public.metrics_employee_load WITH (security_invoker = on) AS
WITH m AS (SELECT v AS include_demo FROM (VALUES (false), (true)) t(v)
           WHERE (SELECT private.has_role((SELECT auth.uid()), 'manager'::app_role)))
SELECT m.include_demo, emp.id AS employee_id, emp.name, emp.position,
  coalesce(sum(w.weight), 0)::int AS load,
  count(l.id)::int AS letters
FROM m JOIN public.employees emp ON (m.include_demo OR NOT emp.is_demo) AND emp.role !~* 'руководител'
LEFT JOIN public.letters l ON l.assignee_id = emp.id AND (m.include_demo OR NOT l.is_demo)
LEFT JOIN public.status_weights w ON w.status = l.status
GROUP BY m.include_demo, emp.id, emp.name, emp.position;

CREATE VIEW public.metrics_load_spread WITH (security_invoker = on) AS
SELECT include_demo, max(load) AS max_load, min(load) AS min_load, (max(load) - min(load)) AS spread, count(*)::int AS employees
FROM public.metrics_employee_load GROUP BY include_demo;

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
  round((avg(extract(epoch FROM s.dur)) / 86400)::numeric, 2) AS avg_days
FROM m JOIN seg s ON s.dur IS NOT NULL AND (m.include_demo OR NOT s.is_demo)
LEFT JOIN public.status_weights w ON w.status = s.status
GROUP BY m.include_demo, s.status, w.position;

CREATE VIEW public.metrics_flow WITH (security_invoker = on) AS
WITH m AS (SELECT v AS include_demo FROM (VALUES (false), (true)) t(v)
           WHERE (SELECT private.has_role((SELECT auth.uid()), 'manager'::app_role)))
SELECT m.include_demo,
  count(l.id) FILTER (WHERE l.created_at >= now() - interval '7 days')::int AS new_7d,
  count(l.id) FILTER (WHERE w.weight > 0)::int AS in_work,
  count(l.id)::int AS total
FROM m LEFT JOIN public.letters l ON (m.include_demo OR NOT l.is_demo)
LEFT JOIN public.status_weights w ON w.status = l.status
GROUP BY m.include_demo;

GRANT SELECT ON public.metrics_acceptance, public.metrics_assign_time, public.metrics_employee_load,
  public.metrics_load_spread, public.metrics_prep_duration, public.metrics_status_time, public.metrics_flow
  TO authenticated, service_role;