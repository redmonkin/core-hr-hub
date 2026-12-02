import { describe, expect, it } from "vitest";
import { financialYearOf, lastCompletedFinancialYear, matchEmployeeByCode, recentFinancialYears } from "./financialYear";

describe("financial years", () => {
  it("run April to March", () => {
    expect(financialYearOf(new Date(2026, 2, 31))).toBe("2025-26");
    expect(financialYearOf(new Date(2026, 3, 1))).toBe("2026-27");
    expect(financialYearOf(new Date(2099, 5, 1))).toBe("2099-00");
  });

  it("offers recent years, newest first, defaulting to the last completed one", () => {
    const today = new Date(2026, 11, 2);
    expect(recentFinancialYears(today, 2)).toEqual(["2026-27", "2025-26", "2024-25"]);
    expect(lastCompletedFinancialYear(today)).toBe("2025-26");
  });
});

describe("matching files to employees", () => {
  const employees = [
    { id: "a", employee_code: "RM-1" },
    { id: "b", employee_code: "RM-12" },
    { id: "c", employee_code: "EMP007" },
  ];

  it("finds the employee ID in the file name", () => {
    expect(matchEmployeeByCode("Form16_RM-12_2025-26.pdf", employees)?.id).toBe("b");
    expect(matchEmployeeByCode("rm-1 form 16.pdf", employees)?.id).toBe("a");
    expect(matchEmployeeByCode("EMP007.pdf", employees)?.id).toBe("c");
  });

  it("needs the ID to stand on its own", () => {
    expect(matchEmployeeByCode("Form16_RM-123.pdf", employees)).toBeNull();
    expect(matchEmployeeByCode("XEMP007.pdf", employees)).toBeNull();
  });

  it("returns nothing when no ID is in the name", () => {
    expect(matchEmployeeByCode("form16.pdf", employees)).toBeNull();
  });
});
