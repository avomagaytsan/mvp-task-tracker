import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ComponentType } from "react";
import { Route } from "@/routes/index";

const mocks = vi.hoisted(() => ({ update: vi.fn(), remove: vi.fn(), error: vi.fn(), success: vi.fn(), role: "manager" }));
vi.mock("sonner", () => ({ toast: { error: mocks.error, success: mocks.success } }));
vi.mock("@/hooks/use-is-manager", () => ({ useMyRole: () => ({ data: mocks.role, isLoading: false }) }));
vi.mock("@/hooks/use-online-status", () => ({ useOnlineStatus: () => true }));
vi.mock("@/lib/mutation-errors", async (orig) => ({ ...(await orig<typeof import("@/lib/mutation-errors")>()), assertOnline: async () => {} }));
vi.mock("@/lib/events", () => ({ logEvent: vi.fn() }));
vi.mock("@/components/status-history", () => ({ StatusHistory: () => null }));
vi.mock("@/components/deleted-letters", () => ({ DeletedLetters: () => null }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  from: () => ({
    update: (patch: unknown) => ({ eq: (_c: string, id: string) => ({ select: async () => { mocks.update(id, patch); return { data: [{ id }], error: null }; } }) }),
    delete: () => ({ eq: (_c: string, id: string) => ({ select: async () => { mocks.remove(id); return { data: [{ id }], error: null }; } }) }),
  }),
} }));

const SUBJECT = "Приглашение";
function setup() {
  const qc = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false, enabled: false }, mutations: { retry: false, networkMode: "always" } } });
  qc.setQueryData(["letters"], [{ id: "l1", subject: SUBJECT, status: "Проект", assignee_id: "dasha", employees: { name: "Даша" }, launch_date: "2099-03-01", comment: "", vlast_rf: null, is_demo: false, project_id: "p", projects: { name: "Проект", short_name: "ПР" } }]);
  qc.setQueryData(["projects-options"], [{ id: "p", name: "Проект", short_name: "ПР" }]);
  qc.setQueryData(["staff-for-assign"], { employees: [{ id: "dasha", name: "Даша", role: "Специалист", is_demo: false }, { id: "ira", name: "Ира", role: "Специалист", is_demo: false }], vacations: [{ employee_id: "dasha", date_from: "2099-04-01", date_to: "2099-04-10" }] });
  qc.setQueryData(["status-weights"], [{ status: "Проект", weight: 5 }]);
  qc.setQueryData(["my-employee-id"], null);
  const Page = Route.options.component as ComponentType;
  render(<QueryClientProvider client={qc}><Page /></QueryClientProvider>);
}
const openSubject = () => { fireEvent.click(screen.getByRole("button", { name: `Изменить тему письма «${SUBJECT}»` })); return screen.getByLabelText(`Тема письма «${SUBJECT}»`); };
const openDate = () => { fireEvent.click(screen.getByRole("button", { name: `Изменить срок запуска письма «${SUBJECT}»` })); return screen.getByLabelText(`Срок запуска письма «${SUBJECT}»`); };

beforeEach(() => { vi.clearAllMocks(); mocks.role = "manager"; });
afterEach(cleanup);

describe("Editing a letter in the list", () => {
  it("saves the subject on Enter", async () => {
    setup();
    const input = openSubject();
    fireEvent.change(input, { target: { value: "Новая тема" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => expect(mocks.update).toHaveBeenCalledWith("l1", { subject: "Новая тема" }));
    expect(mocks.update).toHaveBeenCalledTimes(1);
  });

  it("saves the subject on a click outside the field", async () => {
    setup();
    const input = openSubject();
    fireEvent.change(input, { target: { value: "Другая тема" } });
    fireEvent.blur(input);
    await waitFor(() => expect(mocks.update).toHaveBeenCalledWith("l1", { subject: "Другая тема" }));
  });

  it("cancels on Esc", () => {
    setup();
    const input = openSubject();
    fireEvent.change(input, { target: { value: "Не сохранять" } });
    fireEvent.keyDown(input, { key: "Escape" });
    expect(screen.queryByLabelText(`Тема письма «${SUBJECT}»`)).toBeNull();
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("does not save an empty subject and explains why", () => {
    setup();
    const input = openSubject();
    fireEvent.change(input, { target: { value: "   " } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.getByRole("alert")).toHaveTextContent("Тема не может быть пустой");
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("does not save a launch date in the past and explains why", () => {
    setup();
    const input = openDate();
    fireEvent.change(input, { target: { value: "2020-01-01" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.getByRole("alert")).toHaveTextContent("Срок не может быть в прошлом");
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("saves a new launch date when the assignee is free", async () => {
    setup();
    const input = openDate();
    fireEvent.change(input, { target: { value: "2099-03-05" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => expect(mocks.update).toHaveBeenCalledWith("l1", { launch_date: "2099-03-05" }));
  });

  it("warns about a vacation and offers the picker's suggestion", async () => {
    setup();
    const input = openDate();
    fireEvent.change(input, { target: { value: "2099-04-05" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(await screen.findByText("Исполнитель в отпуске")).toBeInTheDocument();
    expect(mocks.update).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Назначить: Ира" }));
    await waitFor(() => expect(mocks.update).toHaveBeenCalledWith("l1", { launch_date: "2099-04-05", assignee_id: "ira" }));
  });

  it("keeps the assignee when the manager chooses so", async () => {
    setup();
    const input = openDate();
    fireEvent.change(input, { target: { value: "2099-04-05" } });
    fireEvent.keyDown(input, { key: "Enter" });
    fireEvent.click(await screen.findByRole("button", { name: "Оставить исполнителя" }));
    await waitFor(() => expect(mocks.update).toHaveBeenCalledWith("l1", { launch_date: "2099-04-05" }));
  });
});

describe("Deleting a letter from its row", () => {
  it("asks for confirmation with the letter's subject, then deletes", async () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: `Удалить письмо «${SUBJECT}»` }));
    expect(screen.getByText(`Удалить письмо „${SUBJECT}“?`)).toBeInTheDocument();
    expect(screen.getByText("Его нельзя будет вернуть.")).toBeInTheDocument();
    expect(mocks.remove).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Удалить" }));
    await waitFor(() => expect(mocks.remove).toHaveBeenCalledWith("l1"));
  });

  it("hides delete and inline editing from an employee", () => {
    mocks.role = "employee";
    setup();
    expect(screen.queryByRole("button", { name: `Удалить письмо «${SUBJECT}»` })).toBeNull();
    expect(screen.queryByRole("button", { name: `Изменить тему письма «${SUBJECT}»` })).toBeNull();
  });
});
