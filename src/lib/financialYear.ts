// Indian financial years run April to March and are written "2025-26".

/** The financial year a date falls in. */
export function financialYearOf(date: Date): string {
  const start = date.getMonth() >= 3 ? date.getFullYear() : date.getFullYear() - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
}

/**
 * Financial years to offer, newest first. Tax documents such as Form 16 come
 * after the year ends, so the default (first) is the last completed year.
 */
export function recentFinancialYears(today = new Date(), count = 5): string[] {
  const current = Number(financialYearOf(today).slice(0, 4));
  return Array.from({ length: count + 1 }, (_, i) => current - i).map(
    (start) => `${start}-${String((start + 1) % 100).padStart(2, "0")}`,
  );
}

/** The year Form 16s are usually being issued for: the one that ended last March. */
export function lastCompletedFinancialYear(today = new Date()): string {
  return recentFinancialYears(today)[1];
}

export const financialYearLabel = (fy: string) => `FY ${fy}`;

/**
 * The employee a file belongs to, by their employee ID appearing in the file
 * name ("Form16_RM-012_2025-26.pdf" → RM-012). The ID must stand on its own:
 * "RM-1" doesn't match "RM-12". The longest matching ID wins.
 */
export function matchEmployeeByCode<T extends { employee_code: string }>(fileName: string, employees: T[]): T | null {
  const name = fileName.replace(/\.[^.]+$/, "").toLowerCase();
  let best: T | null = null;
  for (const emp of employees) {
    const code = emp.employee_code.trim().toLowerCase();
    if (!code) continue;
    const escaped = code.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (new RegExp(`(^|[^a-z0-9])${escaped}($|[^a-z0-9])`).test(name)) {
      if (!best || code.length > best.employee_code.trim().length) best = emp;
    }
  }
  return best;
}
