import { describe, expect, it } from "vitest";
import { projectDeleteBlockReason, projectDeleteError } from "@/lib/project-deletion";

describe("Удаление проектов", () => {
  it("не разрешает удалить проект, к которому привязаны письма", () => {
    expect(projectDeleteBlockReason(1)).toBe("Сначала удалите или перенесите письма этого проекта");
    expect(projectDeleteBlockReason(0)).toBeNull();
  });

  it("объясняет отказ базы при появившейся связи с письмом", () => {
    expect(projectDeleteError({ code: "23503" })).toBe("Сначала удалите или перенесите письма этого проекта");
    expect(projectDeleteError({ code: "42501" })).toBe("Недостаточно прав для этого действия");
    expect(projectDeleteError({})).toBe("Не удалось удалить проект");
  });
});
