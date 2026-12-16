import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClientProvider, onlineManager } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ComponentType } from "react";
import { getRouter } from "@/router";
import { Route } from "@/routes/index";
import { Route as ProjectsRoute } from "@/routes/projects";
import { ConnectionStatus } from "@/components/connection-status";
import { assertOnline, isNetworkError, mutationErrorMessage } from "@/lib/mutation-errors";
import { checkConnection, getOnlineStatus, reportDisconnected } from "@/lib/connection";

const mocks = vi.hoisted(() => ({ write: vi.fn(), error: vi.fn(), success: vi.fn(), letters: [] as unknown[], readFailure: false }));
vi.mock("sonner", () => ({ toast: { error: mocks.error, success: mocks.success } }));
vi.mock("@/hooks/use-is-manager", () => ({ useMyRole: () => ({ data: "manager", isLoading: false }), useIsManager: () => true, useIsTester: () => false }));
vi.mock("@/lib/events", () => ({ logEvent: vi.fn() }));
vi.mock("@/components/status-history", () => ({ StatusHistory: () => null }));
vi.mock("@/components/deleted-letters", () => ({ DeletedLetters: () => null }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  from: () => ({
    select: () => {
      const result = {
        order: () => result,
        then: (resolve: (value: unknown) => unknown, reject: (error: unknown) => unknown) => (mocks.readFailure ? Promise.reject(new TypeError("Failed to fetch")) : Promise.resolve({ data: mocks.letters, error: null })).then(resolve, reject),
      };
      return result;
    },
    update: () => ({ eq: () => ({ select: mocks.write }) }),
    insert: () => ({ select: mocks.write }),
    delete: () => ({ eq: () => ({ select: mocks.write }) }),
  }),
} }));

function setOnline(online: boolean) {
  Object.defineProperty(navigator, "onLine", { configurable: true, value: online });
  act(() => {
    onlineManager.setOnline(online);
    window.dispatchEvent(new Event(online ? "online" : "offline"));
  });
}

function setup() {
  const qc = makeClient();
  qc.setDefaultOptions({ ...qc.getDefaultOptions(), queries: { staleTime: Infinity, retry: false } });
  qc.setQueryData(["letters"], [{ id: "letter", subject: "Проверка сети", status: "Проект", assignee_id: "employee", employees: { name: "Специалист" }, launch_date: "2027-03-01", comment: "Старый комментарий", vlast_rf: false, is_demo: false, project_id: "project", projects: { name: "Проект", short_name: "ПР" } }]);
  mocks.letters = qc.getQueryData<unknown[]>(["letters"]) ?? [];
  qc.setQueryData(["projects-options"], [{ id: "project", name: "Проект", short_name: "ПР" }]);
  qc.setQueryData(["staff-for-assign"], { employees: [{ id: "employee", name: "Специалист", role: "Специалист", is_demo: false }], vacations: [] });
  qc.setQueryData(["status-weights"], [{ status: "Проект", weight: 5 }, { status: "Согласование", weight: 1 }]);
  qc.setQueryData(["my-employee-id"], "employee");
  const Page = Route.options.component as ComponentType;
  render(<QueryClientProvider client={qc}><ConnectionStatus /><Page /></QueryClientProvider>);
  return qc;
}

function makeClient() {
  const qc = getRouter().options.context?.queryClient;
  if (!qc) throw new Error("Query client missing");
  return qc;
}

beforeEach(async () => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true }));
  mocks.readFailure = false;
  setOnline(true);
  await checkConnection();
  mocks.write.mockRejectedValue(new TypeError("Failed to fetch"));
});
afterEach(() => { cleanup(); setOnline(true); vi.unstubAllGlobals(); });

describe("Offline mutations", () => {
  it("executes once and errors instead of pausing or replaying on reconnect", async () => {
    const qc = makeClient();
    const mutationFn = vi.fn(async () => { await assertOnline(); });
    const onError = vi.fn();
    setOnline(false);
    const mutation = qc.getMutationCache().build(qc, { mutationFn, onError });
    await expect(mutation.execute(undefined)).rejects.toThrow("Failed to fetch");
    expect(qc.getDefaultOptions().mutations?.networkMode).toBe("always");
    expect(mutation.state.status).toBe("error");
    expect(mutation.state.isPaused).toBe(false);
    expect(onError).toHaveBeenCalledOnce();
    setOnline(true);
    await qc.resumePausedMutations();
    expect(mutationFn).toHaveBeenCalledOnce();
  });

  it.each([
    ["Статус письма «Проверка сети»", "Согласование", "Проект"],
    ["Исполнитель письма «Проверка сети»", "", "employee"],
    ["Власть РФ для письма «Проверка сети»", "yes", "no"],
  ])("restores %s after a failed request", async (label, next, previous) => {
    const qc = setup();
    fireEvent.change(screen.getByLabelText(label), { target: { value: next } });
    await waitFor(() => expect(qc.getMutationCache().getAll().at(-1)?.state.status).toBe("error"));
    expect(screen.getByLabelText(label)).toHaveValue(previous);
    expect(mocks.success).not.toHaveBeenCalled();
    qc.clear();
  });

  it("restores a failed inline comment", async () => {
    const qc = setup();
    const input = screen.getByLabelText("Комментарий к письму «Проверка сети»");
    fireEvent.change(input, { target: { value: "Не сохранён" } });
    fireEvent.blur(input);
    await waitFor(() => expect(qc.getMutationCache().getAll().at(-1)?.state.status).toBe("error"));
    expect(screen.getByLabelText("Комментарий к письму «Проверка сети»")).toHaveValue("Старый комментарий");
    qc.clear();
  });

  it("keeps confirmed table values even when the refresh also fails", async () => {
    const qc = setup();
    mocks.readFailure = true;
    fireEvent.change(screen.getByLabelText("Статус письма «Проверка сети»"), { target: { value: "Согласование" } });
    await waitFor(() => expect(qc.getQueryState(["letters"])?.status).toBe("error"));
    expect(screen.getByLabelText("Статус письма «Проверка сети»")).toHaveValue("Проект");
    qc.clear();
  });

  it.each([false, true])("keeps the %s letter form and its values after failure", async (editing) => {
    const qc = setup();
    fireEvent.click(screen.getByRole("button", { name: editing ? "Изменить" : "Новое письмо" }));
    if (!editing) {
      fireEvent.change(screen.getByLabelText("Проект"), { target: { value: "project" } });
      fireEvent.change(screen.getByLabelText("Срок запуска"), { target: { value: "2027-03-01" } });
    }
    fireEvent.change(screen.getByLabelText("Тема"), { target: { value: "Сохранить мои данные" } });
    fireEvent.submit(screen.getByLabelText("Тема").closest("form") as HTMLFormElement);
    await waitFor(() => expect(qc.getMutationCache().getAll().at(-1)?.state.status).toBe("error"));
    expect(screen.getByLabelText("Тема")).toHaveValue("Сохранить мои данные");
    expect(mocks.success).not.toHaveBeenCalled();
    qc.clear();
  });

  it("keeps the letter after failed deletion", async () => {
    const qc = setup();
    fireEvent.click(screen.getByRole("button", { name: "Изменить" }));
    fireEvent.click(screen.getByRole("button", { name: "Удалить" }));
    fireEvent.click(screen.getAllByRole("button", { name: "Удалить" }).at(-1) as HTMLElement);
    await waitFor(() => expect(qc.getMutationCache().getAll().at(-1)?.state.status).toBe("error"));
    expect(qc.getQueryData<unknown[]>(["letters"])).toHaveLength(1);
    expect(mocks.success).not.toHaveBeenCalled();
    qc.clear();
  });

  it("never reports success before the save response", async () => {
    let resolveWrite: ((value: unknown) => void) | undefined;
    mocks.write.mockImplementation(() => new Promise((resolve) => { resolveWrite = resolve; }));
    const qc = setup();
    fireEvent.change(screen.getByLabelText("Статус письма «Проверка сети»"), { target: { value: "Согласование" } });
    await waitFor(() => expect(mocks.write).toHaveBeenCalledOnce());
    expect(qc.getMutationCache().getAll().at(-1)?.state.status).toBe("pending");
    expect(mocks.success).not.toHaveBeenCalled();
    if (!resolveWrite) throw new Error("Missing response resolver");
    resolveWrite({ data: [{ id: "letter" }], error: null });
    await waitFor(() => expect(mocks.success).toHaveBeenCalledOnce());
    qc.clear();
  });

  it.each(["offline", "zero rows"])("does not report project deletion for %s", async (failure) => {
    if (failure === "zero rows") mocks.write.mockResolvedValue({ data: [], error: null });
    const qc = makeClient();
    qc.setDefaultOptions({ ...qc.getDefaultOptions(), queries: { staleTime: Infinity } });
    qc.setQueryData(["projects"], [{ id: "project", name: "Проверка проекта", short_name: "ПР", city: "", date_from: null, date_to: null, is_demo: true, letters: [{ count: 0 }] }]);
    const Page = ProjectsRoute.options.component as ComponentType;
    render(<QueryClientProvider client={qc}><Page /></QueryClientProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Удалить" }));
    const confirm = screen.getAllByRole("button", { name: "Удалить" }).at(-1);
    if (!confirm) throw new Error("Delete confirmation missing");
    fireEvent.click(confirm);
    await waitFor(() => expect(qc.getMutationCache().getAll().at(-1)?.state.status).toBe("error"));
    expect(qc.getQueryData<unknown[]>(["projects"])).toHaveLength(1);
    expect(mocks.success).not.toHaveBeenCalled();
    qc.clear();
  });

  it("blocks offline writes and only refreshes letters when connection returns", async () => {
    const qc = setup();
    const invalidate = vi.spyOn(qc, "invalidateQueries");
    setOnline(false);
    expect(screen.getByRole("button", { name: "Новое письмо" })).toBeDisabled();
    expect(screen.getByLabelText("Статус письма «Проверка сети»")).toBeDisabled();
    expect(screen.getByLabelText("Исполнитель письма «Проверка сети»")).toBeDisabled();
    expect(screen.getByLabelText("Власть РФ для письма «Проверка сети»")).toBeDisabled();
    setOnline(true);
    await act(async () => { await checkConnection(); });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["letters"] });
    expect(mocks.write).not.toHaveBeenCalled();
    qc.clear();
  });

  it("disables save and deletion in an open form without clearing input", () => {
    const qc = setup();
    fireEvent.click(screen.getByRole("button", { name: "Изменить" }));
    fireEvent.change(screen.getByLabelText("Тема"), { target: { value: "Не потерять" } });
    setOnline(false);
    expect(screen.getByRole("button", { name: "Назначить" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Удалить" })).toBeDisabled();
    expect(screen.getByLabelText("Тема")).toHaveValue("Не потерять");
    expect(mocks.write).not.toHaveBeenCalled();
    qc.clear();
  });

  it("blocks a write when fetch fails even though navigator stays online", async () => {
    const qc = setup();
    vi.mocked(fetch).mockRejectedValue(new TypeError("Failed to fetch"));
    fireEvent.change(screen.getByLabelText("Статус письма «Проверка сети»"), { target: { value: "Согласование" } });
    await waitFor(() => expect(qc.getMutationCache().getAll().at(-1)?.state.status).toBe("error"));
    expect(navigator.onLine).toBe(true);
    expect(getOnlineStatus()).toBe(false);
    expect(mocks.write).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Статус письма «Проверка сети»")).toHaveValue("Проект");
    expect(screen.getByRole("button", { name: "Новое письмо" })).toBeDisabled();
    vi.mocked(fetch).mockResolvedValue({ ok: true } as Response);
    await act(async () => { await checkConnection(); });
    expect(screen.getByRole("button", { name: "Новое письмо" })).not.toBeDisabled();
    expect(mocks.write).not.toHaveBeenCalled();
    qc.clear();
  });

  it("detects failed connectivity without an offline event or attempted write", async () => {
    const qc = setup();
    vi.mocked(fetch).mockRejectedValue(new TypeError("Failed to fetch"));
    await act(async () => { await checkConnection(); });
    expect(navigator.onLine).toBe(true);
    expect(screen.getByRole("button", { name: "Новое письмо" })).toBeDisabled();
    expect(mocks.write).not.toHaveBeenCalled();
    qc.clear();
  });

  it("does not queue mutations on a QueryClient retained before the update", async () => {
    const qc = makeClient();
    qc.setDefaultOptions({ mutations: { networkMode: "online", retry: 3 } });
    render(<QueryClientProvider client={qc}><ConnectionStatus /></QueryClientProvider>);
    setOnline(false);
    const mutationFn = vi.fn(async () => { await assertOnline(); });
    const mutation = qc.getMutationCache().build(qc, { networkMode: "online", mutationFn });
    await expect(mutation.execute(undefined)).rejects.toThrow("Failed to fetch");
    expect(mutation.state.isPaused).toBe(false);
    expect(mutation.state.status).toBe("error");
    setOnline(true);
    await act(async () => { await checkConnection(); await qc.resumePausedMutations(); });
    expect(mutationFn).toHaveBeenCalledOnce();
    qc.clear();
  });
});

describe("Mutation error classification", () => {
  it("does not let an older successful probe erase a newer disconnection", async () => {
    let finish: ((response: Response) => void) | undefined;
    vi.mocked(fetch).mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    const pending = checkConnection();
    reportDisconnected();
    if (!finish) throw new Error("Probe not started");
    finish({ ok: true } as Response);
    expect(await pending).toBe(false);
    expect(getOnlineStatus()).toBe(false);
  });

  it("aborts a stalled connectivity read after three seconds", async () => {
    vi.useFakeTimers();
    try {
      vi.mocked(fetch).mockImplementation((_url, options) => new Promise((_resolve, reject) => {
        options?.signal?.addEventListener("abort", () => reject(new TypeError("Failed to fetch")));
      }));
      const pending = checkConnection();
      await vi.advanceTimersByTimeAsync(3000);
      expect(await pending).toBe(false);
      expect(getOnlineStatus()).toBe(false);
    } finally {
      vi.useRealTimers();
      vi.mocked(fetch).mockResolvedValue({ ok: true } as Response);
    }
  });

  it("recognizes a failed fetch wrapped by Supabase", () => {
    expect(isNetworkError({ message: "TypeError: Failed to fetch" })).toBe(true);
  });
  it("keeps a permissions error distinct even while offline", () => {
    setOnline(false);
    expect(isNetworkError({ code: "42501" })).toBe(false);
    expect(mutationErrorMessage({ code: "42501" })).toBe("Недостаточно прав для этого действия");
  });
  it("does not classify unrelated errors as network failures", () => {
    expect(isNetworkError({ code: "23503", message: "foreign key violation" })).toBe(false);
  });
});