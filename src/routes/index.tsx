import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Задачи — Трекер рассылок" },
      { name: "description", content: "Таск-трекер отдела email-рассылок" },
      { property: "og:title", content: "Задачи — Трекер рассылок" },
      { property: "og:description", content: "Таск-трекер отдела email-рассылок" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-2xl font-semibold text-foreground">Задачи</h1>
      <div className="mt-6 rounded-lg border border-dashed border-border p-12 text-center text-muted-foreground">
        Здесь пока пусто
      </div>
    </main>
  );
}
