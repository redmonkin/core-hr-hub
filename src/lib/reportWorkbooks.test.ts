import { describe, expect, it, vi } from "vitest";

const people = [
  { id: "e1", employee_code: "RM-1", first_name: "Asha", last_name: "Rao", designation: "Engineer", hire_date: "2024-02-01", exit_date: null, status: "active", updated_at: "2026-01-01T00:00:00Z", department: { name: "Product & Tech" } },
  { id: "e2", employee_code: "RM-2", first_name: "Ravi", last_name: "Kumar", designation: "Sales lead", hire_date: "2026-03-10", exit_date: null, status: "active", updated_at: "2026-03-10T00:00:00Z", department: { name: "Sales" } },
  { id: "e3", employee_code: "RM-3", first_name: "Meena", last_name: "S", designation: "Ops", hire_date: "2023-05-01", exit_date: "2026-06-30", status: "offboarded", updated_at: "2026-07-01T00:00:00Z", department: null },
];
const tables: Record<string, unknown[]> = {
  employees: people,
  leave_requests: [
    { start_date: "2026-03-02", end_date: "2026-03-05", days_count: 4, employee: { employee_code: "RM-1", first_name: "Asha", last_name: "Rao", department: { name: "Product & Tech" } }, leave_type: { name: "Annual Leave", is_paid: true } },
  ],
  payroll_records: [
    { month: 1, employee_id: "e1", basic_salary: 50000, total_allowances: 20000, total_deductions: 5000, net_salary: 65000 },
    { month: 1, employee_id: "e3", basic_salary: 40000, total_allowances: 10000, total_deductions: 4000, net_salary: 46000 },
    { month: 2, employee_id: "e1", basic_salary: 50000, total_allowances: 20000, total_deductions: 5000, net_salary: 65000 },
  ],
};

vi.mock("@/integrations/supabase/client", () => {
  const builder = (table: string) => {
    const api: Record<string, unknown> = {};
    const self = () => api;
    Object.assign(api, {
      select: self, eq: self, gte: self, lte: self, order: self, in: self,
      then: (resolve: (v: unknown) => void) => resolve({ data: tables[table] ?? [], error: null }),
    });
    return api;
  };
  return { supabase: { from: builder } };
});

const { chartExportSheets } = await import("./reportWorkbooks");
const { buildWorkbook } = await import("./xlsx");

const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const data = {
  headcount: { monthlyBreakdown: months.map((m, i) => ({ month: m, hires: i === 2 ? 1 : 0, terminations: i === 5 ? 1 : 0, net: i === 2 ? 1 : i === 5 ? -1 : 0 })) },
  growth: months.map((m, i) => ({ month: m, employees: 2 + (i >= 2 ? 1 : 0) - (i >= 6 ? 1 : 0) })),
  departments: [{ name: "Product & Tech", value: 1 }, { name: "Sales", value: 1 }],
  leave: { monthlyData: months.map((m, i) => ({ month: m, "Annual Leave": i === 2 ? 4 : 0 })), leaveTypeKeys: ["Annual Leave"] },
  payroll: [{ month: "Jan", amount: 111000 }, { month: "Feb", amount: 65000 }],
};

describe("report chart exports", () => {
  it("builds a chart sheet and a data sheet for each chart", async () => {
    for (const key of ["headcount", "growth", "departments", "leave", "payroll"] as const) {
      const sheets = await chartExportSheets(key, 2026, data);
      expect(sheets).toHaveLength(2);
      expect(sheets[0].chart).toBeDefined();
      expect(sheets[1].chart).toBeUndefined();
    }
  });

  it("lists who joined and who left in the year", async () => {
    const [, people] = await chartExportSheets("headcount", 2026, data);
    expect(people.rows.map((r) => [r[0], r[7]])).toEqual([
      ["Ravi Kumar", "Joined"],
      ["Meena S", "Left"],
    ]);
  });

  it("exports payroll as department totals only, never per person", async () => {
    const [, totals] = await chartExportSheets("payroll", 2026, data);
    const text = JSON.stringify(totals);
    expect(text).not.toMatch(/Asha|Ravi|Meena|RM-\d/);
    expect(totals.rows).toEqual([
      ["Jan", "Product & Tech", 1, 50000, 20000, 5000, 65000],
      ["Jan", "Unassigned", 1, 40000, 10000, 4000, 46000],
      ["Feb", "Product & Tech", 1, 50000, 20000, 5000, 65000],
    ]);
    expect(totals.totals?.[6]).toBe(176000);
  });

  it("makes a valid workbook from every chart at once", async () => {
    const sheets = (
      await Promise.all((["headcount", "growth", "departments", "leave", "payroll"] as const).map((k) => chartExportSheets(k, 2026, data)))
    ).flat();
    const bytes = buildWorkbook(sheets);
    expect(bytes.byteLength).toBeGreaterThan(1000);
    if (process.env.XLSX_SAMPLE) (await import("node:fs")).writeFileSync(process.env.XLSX_SAMPLE, bytes);
  });
});
