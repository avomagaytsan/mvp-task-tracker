import { useRef, useState, type ReactNode } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

/** Small «ⓘ» next to a field: the text shows on hover and stays open after a click or tap. */
export function Hint({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const pinned = useRef(false);
  return (
    <Popover open={open} onOpenChange={(o) => { if (!o) { pinned.current = false; setOpen(false); } }}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Пояснение: ${label}`}
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); pinned.current = !pinned.current; setOpen(pinned.current); }}
          onMouseEnter={() => setOpen(true)}
          onMouseLeave={() => { if (!pinned.current) setOpen(false); }}
          className="inline-flex size-5 shrink-0 cursor-help items-center justify-center rounded-full align-middle text-sm leading-none text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >ⓘ</button>
      </PopoverTrigger>
      <PopoverContent side="top" onOpenAutoFocus={(e) => e.preventDefault()} className="w-64 p-3 text-sm font-normal leading-snug text-foreground shadow-none">{children}</PopoverContent>
    </Popover>
  );
}

export const HINTS = {
  vlast: "Отметьте «Да», если рассылка включает представителей органов власти РФ (адреса на gov.ru).",
  demo: "Тестовое письмо для обучения и проверки. Не попадает в рабочие списки и отчёты.",
  weight: "Насколько письмо в этом статусе загружает исполнителя. Чем больше вес, тем больше работы на этом этапе.",
  role: "Должность сотрудника в отделе: от неё зависит, что он может делать в трекере.",
  load: "Сумма весов статусов всех писем сотрудника. Система предлагает того, у кого загрузка меньше и кто не в отпуске на дату запуска.",
} as const;
