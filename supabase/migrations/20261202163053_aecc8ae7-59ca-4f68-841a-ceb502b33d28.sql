ALTER TABLE public.letters DROP CONSTRAINT letters_project_id_fkey;

ALTER TABLE public.letters
ADD CONSTRAINT letters_project_id_fkey
FOREIGN KEY (project_id)
REFERENCES public.projects(id)
ON DELETE CASCADE;