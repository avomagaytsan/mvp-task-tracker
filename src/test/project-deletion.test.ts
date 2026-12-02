import { describe, expect, it } from "vitest";
import { projectDeleteConsequence, projectDeleteError } from "@/lib/project-deletion";

describe("Удаление проектов", () => {
  it("предупреждает, что все письма проекта будут удалены вместе с ним", () => {
    expect(projectDeleteConsequence(1)).toBe("Вместе с проектом будет удалено 1 письмо. Восстановить их будет нельзя.");
    expect(projectDeleteConsequence(2)).toContain("2 письма");
    expect(projectDeleteConsequence(5)).toContain("5 писем");
    expect(projectDeleteConsequence(11)).toContain("11 писем");
    expect(projectDeleteConsequence(0)).toBe("Проект будет удалён без возможности восстановления.");
  });

  it("показывает понятную ошибку при неудачном удалении", () => {
    expect(projectDeleteError({ code: "42501" })).toBe("Недостаточно прав для этого действия");
    expect(projectDeleteError({})).toBe("Не удалось удалить проект");
  });
});
