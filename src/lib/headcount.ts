// Headcount rules shared by the Reports charts and their Excel exports.
import { endOfDay, parseISO } from "date-fns";

export type HeadcountEmployee = { hire_date: string; status: string; updated_at: string; exit_date: string | null };

/** The day someone left: their last working day (older records fall back to when they were offboarded). */
export function leftOn(emp: HeadcountEmployee): Date {
  return emp.exit_date ? endOfDay(parseISO(emp.exit_date)) : new Date(emp.updated_at);
}

/**
 * Headcount everywhere on the Reports page means "active employees":
 * someone counts at a given date if they had joined by then and are still active,
 * or left after that date. Onboarding (not yet joined) employees are not counted, so the summary, growth chart and department split agree.
 */
export function wasEmployedAt(emp: HeadcountEmployee, date: Date) {
  if (parseISO(emp.hire_date) > date) return false;
  if (emp.status === "active") return true;
  if (emp.status === "offboarded") return leftOn(emp) > date;
  return false;
}

/** Joined (hire date reached) within [start, end], capped at today so future joiners aren't counted yet. */
export function joinedBetween(emp: HeadcountEmployee, start: Date, end: Date) {
  const hire = parseISO(emp.hire_date);
  const cap = end < new Date() ? end : new Date();
  return hire >= start && hire <= cap;
}

export function leftBetween(emp: HeadcountEmployee, start: Date, end: Date) {
  if (emp.status !== "offboarded") return false;
  const left = leftOn(emp);
  return left >= start && left <= end;
}
