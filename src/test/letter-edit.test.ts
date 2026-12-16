import { describe, expect, it } from "vitest";
import { isOnVacation, launchDateError, subjectError } from "@/lib/letter-edit";

describe("inline letter edit rules", () => {
  it("rejects an empty subject", () => {
    expect(subjectError("")).toBe("Тема не может быть пустой");
    expect(subjectError("   ")).toBe("Тема не может быть пустой");
    expect(subjectError("Приглашение")).toBeNull();
  });

  it("rejects a launch date in the past", () => {
    expect(launchDateError("2026-12-15", "2026-12-20", "2026-12-16")).toBe("Срок не может быть в прошлом");
    expect(launchDateError("2026-12-16", "2026-12-20", "2026-12-16")).toBeNull();
    expect(launchDateError("2026-12-17", "2026-12-20", "2026-12-16")).toBeNull();
  });

  it("rejects an empty launch date and accepts an unchanged old one", () => {
    expect(launchDateError("", "2026-12-20", "2026-12-16")).toBe("Укажите срок запуска");
    expect(launchDateError("2026-12-01", "2026-12-01", "2026-12-16")).toBeNull();
  });

  it("detects a vacation on the new date, borders included", () => {
    const vacations = [{ employee_id: "a", date_from: "2027-01-10", date_to: "2027-01-20" }];
    expect(isOnVacation(vacations, "a", "2027-01-10")).toBe(true);
    expect(isOnVacation(vacations, "a", "2027-01-20")).toBe(true);
    expect(isOnVacation(vacations, "a", "2027-01-21")).toBe(false);
    expect(isOnVacation(vacations, "b", "2027-01-15")).toBe(false);
  });
});
