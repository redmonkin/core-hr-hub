// Excel exports of the Reports overview charts: per chart, a "chart data" sheet
// with exactly what the chart plots (and a native Excel chart), and a "full
// data" sheet with the records behind it. Payroll is exported as department
// totals only, never per person.

import { endOfMonth, endOfYear, format, startOfMonth, startOfYear } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { joinedBetween, leftBetween, wasEmployedAt } from "@/lib/headcount";
import { CHART_HEX, type SheetSpec } from "@/lib/xlsx";

export type ChartExportKey = "headcount" | "growth" | "departments" | "leave" | "payroll";

export interface ChartExportData {
  headcount?: { monthlyBreakdown: { month: string; hires: number; terminations: number; net: number }[] };
  growth?: { month: string; employees: number | null }[];
  departments?: { name: string; value: number }[];
  leave?: { monthlyData: Record<string, number | string>[]; leaveTypeKeys: string[] };
  payroll?: { month: string; amount: number }[];
}

export const CHART_EXPORT_LABELS: Record<ChartExportKey, string> = {
  headcount: "Headcount",
  growth: "Employee growth",
  departments: "Departments",
  leave: "Leave",
  payroll: "Payroll",
};

const exportedNote = () => `Exported from Peoplo on ${format(new Date(), "MMM d, yyyy 'at' h:mm a")}`;
const sum = (values: (number | null | undefined)[]) => values.reduce<number>((s, v) => s + (Number(v) || 0), 0);

interface PersonRow {
  id: string;
  employee_code: string;
  first_name: string;
  last_name: string;
  designation: string | null;
  hire_date: string;
  exit_date: string | null;
  status: string;
  updated_at: string;
  department: { name: string } | null;
}

async function fetchPeople(): Promise<PersonRow[]> {
  const { data, error } = await supabase
    .from("employees")
    .select(
      "id, employee_code, first_name, last_name, designation, hire_date, exit_date, status, updated_at, department:departments!employees_department_id_fkey(name)",
    )
    .order("first_name");
  if (error) throw error;
  return (data ?? []) as PersonRow[];
}

const STATUS_LABEL: Record<string, string> = { active: "Active", offboarded: "Left", onboarding: "Joining" };
const personColumns = [
  { header: "Employee" },
  { header: "Employee ID" },
  { header: "Department" },
  { header: "Designation" },
  { header: "Joined", format: "date" as const },
  { header: "Left", format: "date" as const },
  { header: "Status" },
];
const personCells = (p: PersonRow) => [
  `${p.first_name} ${p.last_name}`,
  p.employee_code,
  p.department?.name ?? "Unassigned",
  p.designation ?? "",
  p.hire_date,
  p.status === "offboarded" ? p.exit_date ?? p.updated_at.slice(0, 10) : null,
  STATUS_LABEL[p.status] ?? p.status,
];

async function headcountSheets(year: number, chart: NonNullable<ChartExportData["headcount"]>): Promise<SheetSpec[]> {
  const people = await fetchPeople();
  const yearStart = startOfYear(new Date(year, 0, 1));
  const yearEnd = endOfYear(yearStart);
  const changed = people
    .map((p) => ({ p, joined: joinedBetween(p, yearStart, yearEnd), left: leftBetween(p, yearStart, yearEnd) }))
    .filter((x) => x.joined || x.left);
  return [
    {
      name: "Headcount - chart",
      title: `New hires and leavers, ${year}`,
      note: exportedNote(),
      columns: [
        { header: "Month" },
        { header: "New hires", format: "int" },
        { header: "Leavers", format: "int" },
        { header: "Net change", format: "int" },
      ],
      rows: chart.monthlyBreakdown.map((m) => [m.month, m.hires, m.terminations, m.net]),
      totals: [
        "Total",
        sum(chart.monthlyBreakdown.map((m) => m.hires)),
        sum(chart.monthlyBreakdown.map((m) => m.terminations)),
        sum(chart.monthlyBreakdown.map((m) => m.net)),
      ],
      chart: {
        type: "column",
        title: `New hires and leavers by month, ${year}`,
        categoryColumn: 0,
        seriesColumns: [1, 2],
        colors: ["16A34A", "DC2626"],
      },
    },
    {
      name: "Headcount - data",
      title: `People who joined or left in ${year}`,
      note: "Joined: by hire date. Left: by last working day.",
      columns: [...personColumns, { header: `Change in ${year}` }],
      rows: changed.map(({ p, joined, left }) => [
        ...personCells(p),
        joined && left ? "Joined and left" : joined ? "Joined" : "Left",
      ]),
    },
  ];
}

async function growthSheets(year: number, chart: NonNullable<ChartExportData["growth"]>): Promise<SheetSpec[]> {
  const people = await fetchPeople();
  const yearStart = startOfYear(new Date(year, 0, 1));
  const yearEnd = endOfYear(yearStart);
  const now = new Date();
  // Everyone counted in at least one month of the year
  const counted = people.filter((p) =>
    Array.from({ length: 12 }, (_, m) => {
      const monthStart = startOfMonth(new Date(year, m, 1));
      if (monthStart > now) return false;
      const asOf = endOfMonth(monthStart) < now ? endOfMonth(monthStart) : now;
      return wasEmployedAt(p, asOf);
    }).some(Boolean) || joinedBetween(p, yearStart, yearEnd),
  );
  return [
    {
      name: "Growth - chart",
      title: `Active employees at the end of each month, ${year}`,
      note: exportedNote(),
      columns: [{ header: "Month" }, { header: "Active employees", format: "int" }],
      rows: chart.map((m) => [m.month, m.employees]),
      chart: { type: "line", title: `Active employees, ${year}`, categoryColumn: 0, seriesColumns: [1] },
    },
    {
      name: "Growth - data",
      title: `Everyone employed during ${year}`,
      columns: personColumns,
      rows: counted.map(personCells),
    },
  ];
}

async function departmentSheets(chart: NonNullable<ChartExportData["departments"]>): Promise<SheetSpec[]> {
  const people = (await fetchPeople()).filter((p) => p.status === "active");
  people.sort((a, b) => (a.department?.name ?? "~").localeCompare(b.department?.name ?? "~"));
  return [
    {
      name: "Departments - chart",
      title: "Active employees by department",
      note: exportedNote(),
      columns: [{ header: "Department" }, { header: "Employees", format: "int" }],
      rows: chart.map((d) => [d.name, d.value]),
      totals: ["Total", sum(chart.map((d) => d.value))],
      chart: { type: "doughnut", title: "Active employees by department", categoryColumn: 0, seriesColumns: [1], colors: CHART_HEX },
    },
    {
      name: "Departments - data",
      title: "Active employees",
      columns: personColumns.slice(0, 5),
      rows: people.map((p) => personCells(p).slice(0, 5)),
    },
  ];
}

async function leaveSheets(year: number, chart: NonNullable<ChartExportData["leave"]>): Promise<SheetSpec[]> {
  const { data, error } = await supabase
    .from("leave_requests")
    .select(
      "start_date, end_date, days_count, employee:employees!leave_requests_employee_id_fkey(employee_code, first_name, last_name, department:departments!employees_department_id_fkey(name)), leave_type:leave_types!leave_requests_leave_type_id_fkey(name, is_paid)",
    )
    .eq("status", "approved")
    .gte("start_date", `${year}-01-01`)
    .lte("start_date", `${year}-12-31`)
    .order("start_date");
  if (error) throw error;
  const keys = chart.leaveTypeKeys;
  return [
    {
      name: "Leave - chart",
      title: `Approved leave days by month and type, ${year}`,
      note: exportedNote(),
      columns: [{ header: "Month" }, ...keys.map((k) => ({ header: k, format: "decimal" as const })), { header: "Total", format: "decimal" }],
      rows: chart.monthlyData.map((m) => [
        String(m.month),
        ...keys.map((k) => Number(m[k]) || 0),
        sum(keys.map((k) => Number(m[k]))),
      ]),
      totals: [
        "Total",
        ...keys.map((k) => sum(chart.monthlyData.map((m) => Number(m[k])))),
        sum(chart.monthlyData.flatMap((m) => keys.map((k) => Number(m[k])))),
      ],
      chart: {
        type: "stacked-column",
        title: `Leave days by month, ${year}`,
        categoryColumn: 0,
        seriesColumns: keys.map((_, i) => i + 1),
      },
    },
    {
      name: "Leave - data",
      title: `Approved leave starting in ${year}`,
      columns: [
        { header: "Employee" },
        { header: "Employee ID" },
        { header: "Department" },
        { header: "Leave type" },
        { header: "Paid" },
        { header: "From", format: "date" },
        { header: "To", format: "date" },
        { header: "Days", format: "decimal" },
      ],
      rows: (data ?? []).map((r) => [
        r.employee ? `${r.employee.first_name} ${r.employee.last_name}` : "",
        r.employee?.employee_code ?? "",
        r.employee?.department?.name ?? "Unassigned",
        r.leave_type?.name ?? "",
        r.leave_type?.is_paid === false ? "No" : "Yes",
        r.start_date,
        r.end_date,
        Number(r.days_count),
      ]),
      totals: ["Total", null, null, null, null, null, null, sum((data ?? []).map((r) => Number(r.days_count)))],
    },
  ];
}

const MONTHS = Array.from({ length: 12 }, (_, i) => format(new Date(2000, i, 1), "MMM"));

async function payrollSheets(year: number, chart: NonNullable<ChartExportData["payroll"]>): Promise<SheetSpec[]> {
  const [{ data: records, error }, people] = await Promise.all([
    supabase
      .from("payroll_records")
      .select("month, employee_id, basic_salary, total_allowances, total_deductions, net_salary")
      .eq("year", year),
    fetchPeople(),
  ]);
  if (error) throw error;
  const deptOf = new Map(people.map((p) => [p.id, p.department?.name ?? "Unassigned"]));

  // Department totals per month (no per-person pay)
  const groups = new Map<string, { month: number; department: string; people: Set<string>; basic: number; allowances: number; deductions: number; net: number }>();
  for (const r of records ?? []) {
    const department = deptOf.get(r.employee_id) ?? "Unassigned";
    const key = `${r.month}|${department}`;
    const g = groups.get(key) ?? { month: r.month, department, people: new Set<string>(), basic: 0, allowances: 0, deductions: 0, net: 0 };
    g.people.add(r.employee_id);
    g.basic += Number(r.basic_salary) || 0;
    g.allowances += Number(r.total_allowances) || 0;
    g.deductions += Number(r.total_deductions) || 0;
    g.net += Number(r.net_salary) || 0;
    groups.set(key, g);
  }
  const rows = [...groups.values()].sort((a, b) => a.month - b.month || a.department.localeCompare(b.department));

  return [
    {
      name: "Payroll - chart",
      title: `Net payroll by month, ${year}`,
      note: exportedNote(),
      columns: [{ header: "Month" }, { header: "Net payroll", format: "inr" }],
      rows: chart.map((m) => [m.month, m.amount]),
      totals: ["Total", sum(chart.map((m) => m.amount))],
      chart: { type: "column", title: `Net payroll by month, ${year}`, categoryColumn: 0, seriesColumns: [1] },
    },
    {
      name: "Payroll - data",
      title: `Payroll totals by department and month, ${year}`,
      note: "Totals only; individual salaries are not included.",
      columns: [
        { header: "Month" },
        { header: "Department" },
        { header: "People paid", format: "int" },
        { header: "Basic", format: "inr" },
        { header: "Allowances", format: "inr" },
        { header: "Deductions", format: "inr" },
        { header: "Net pay", format: "inr" },
      ],
      rows: rows.map((g) => [MONTHS[g.month - 1], g.department, g.people.size, g.basic, g.allowances, g.deductions, g.net]),
      totals: [
        "Total",
        null,
        null,
        sum(rows.map((g) => g.basic)),
        sum(rows.map((g) => g.allowances)),
        sum(rows.map((g) => g.deductions)),
        sum(rows.map((g) => g.net)),
      ],
    },
  ];
}

/** The two sheets for one chart, or none when its data hasn't loaded. */
export async function chartExportSheets(key: ChartExportKey, year: number, data: ChartExportData): Promise<SheetSpec[]> {
  switch (key) {
    case "headcount":
      return data.headcount ? headcountSheets(year, data.headcount) : [];
    case "growth":
      return data.growth ? growthSheets(year, data.growth) : [];
    case "departments":
      return data.departments ? departmentSheets(data.departments) : [];
    case "leave":
      return data.leave ? leaveSheets(year, data.leave) : [];
    case "payroll":
      return data.payroll ? payrollSheets(year, data.payroll) : [];
  }
}
