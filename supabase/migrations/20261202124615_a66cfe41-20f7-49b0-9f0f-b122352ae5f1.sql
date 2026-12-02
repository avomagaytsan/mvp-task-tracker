INSERT INTO public.status_weights (status, weight, position) SELECT 'Проект', weight, position FROM public.status_weights WHERE status = 'Макет';
UPDATE public.letters SET status = 'Проект' WHERE status = 'Макет';
ALTER TABLE public.letters ALTER COLUMN status SET DEFAULT 'Проект';
DELETE FROM public.status_weights WHERE status = 'Макет';