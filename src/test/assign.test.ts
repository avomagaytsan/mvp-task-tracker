import { describe, it, expect } from "vitest";
import { suggestAssignee } from "@/lib/assign";

const w = { "Проект": 5, "Согласование": 1, "Запущено": 0 };
const emps = [{ id: "a", name: "Борис" }, { id: "b", name: "Анна" }, { id: "c", name: "Вера" }];

describe("suggestAssignee", () => {
  it("picks the lowest load (sum of status weights)", () => {
    const r = suggestAssignee({ employees: emps, vacations: [], weights: w, launchDate: null, letters: [
      { id: "1", subject: "x", status: "Проект", assignee_id: "b" },
      { id: "2", subject: "y", status: "Согласование", assignee_id: "c" },
      { id: "3", subject: "z", status: "Проект", assignee_id: "a" },
    ] });
    expect(r.suggested?.id).toBe("c");
  });
  it("skips employees on vacation on the launch date", () => {
    const r = suggestAssignee({ employees: emps, weights: w, launchDate: "2026-12-10", letters: [],
      vacations: [{ employee_id: "b", date_from: "2026-12-01", date_to: "2026-12-10" }] });
    expect(r.suggested?.id).toBe("a");
    expect(r.skipped.map((s) => s.employee.id)).toEqual(["b"]);
  });
  it("on equal load prefers fewer non-zero-weight letters, then alphabet", () => {
    const r = suggestAssignee({ employees: emps, vacations: [], weights: w, launchDate: null, letters: [
      { id: "1", subject: "x", status: "Согласование", assignee_id: "b" },
      { id: "2", subject: "y", status: "Запущено", assignee_id: "b" },
      { id: "3", subject: "z", status: "Согласование", assignee_id: "a" },
      { id: "4", subject: "q", status: "Согласование", assignee_id: "c" },
    ] });
    expect(r.suggested?.id).toBe("b");
    const r2 = suggestAssignee({ employees: emps, vacations: [], weights: w, launchDate: null, letters: [] });
    expect(r2.suggested?.id).toBe("b");
  });
  it("lists only letters whose status weight is above zero", () => {
    const r = suggestAssignee({ employees: emps, vacations: [], weights: w, launchDate: null, letters: [
      { id: "1", subject: "x", status: "Запущено", assignee_id: "b" },
      { id: "2", subject: "y", status: "Проект", assignee_id: "b" },
      { id: "3", subject: "z", status: "Согласование", assignee_id: "b" },
    ] });
    const b = r.candidates.find((c) => c.employee.id === "b");
    expect(b?.items.map((i) => i.subject)).toEqual(["y", "z"]);
    expect(b?.load).toBe(6);
    expect(b?.weighted).toBe(2);
  });
});

describe("heads are not suggested", () => {
  it("skips employees whose role contains «руководител» even with zero load", () => {
    const r = suggestAssignee({
      employees: [{ id: "h", name: "Ксюша", role: "Руководитель отдела" }, { id: "z", name: "Настя", role: "Заместитель руководителя" }, { id: "s", name: "Юля", role: "Специалист" }],
      vacations: [], weights: { Проект: 5 }, launchDate: null,
      letters: [{ id: "1", subject: "x", status: "Проект", assignee_id: "s" }],
    });
    expect(r.suggested?.id).toBe("s");
    expect(r.heads.map((h) => h.employee.id)).toEqual(["h", "z"]);
  });
});
