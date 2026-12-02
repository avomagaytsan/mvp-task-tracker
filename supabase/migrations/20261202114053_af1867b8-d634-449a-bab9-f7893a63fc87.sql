INSERT INTO public.status_weights(status, weight, position)
SELECT v.n, sw.weight, sw.position FROM (VALUES
 ('Проект','Макет'),('Корр или перевод','Корректура/перевод'),('Верстка','Вёрстка'),
 ('Правки в верстку','Правки в вёрстку'),('Ждем списки','Ждём списки/ссылки'),
 ('Согл МИК','Согласование МИК'),('СТОП','На стопе')) v(o,n)
JOIN public.status_weights sw ON sw.status = v.o
ON CONFLICT (status) DO NOTHING;
UPDATE public.letters l SET status = v.n FROM (VALUES
 ('Проект','Макет'),('Корр или перевод','Корректура/перевод'),('Верстка','Вёрстка'),
 ('Правки в верстку','Правки в вёрстку'),('Ждем списки','Ждём списки/ссылки'),
 ('Согл МИК','Согласование МИК'),('СТОП','На стопе'),('Загружено в логику','Запущено')) v(o,n)
WHERE l.status = v.o;
DELETE FROM public.status_weights WHERE status IN ('Проект','Корр или перевод','Верстка','Правки в верстку','Ждем списки','Согл МИК','СТОП','Загружено в логику');
ALTER TABLE public.letters ALTER COLUMN status SET DEFAULT 'Макет';