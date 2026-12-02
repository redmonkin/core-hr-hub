// Leave balance report: days used out of each allowance, per employee and type.

export interface LeaveBalanceCell {
  leaveTypeId: string;
  /** False when the employee isn't eligible for this leave type */
  eligible: boolean;
  /** Days allowed per year; 0 means uncapped (e.g. unpaid leave) */
  allowance: number;
  /** Days carried in from last year */
  carried: number;
  /** allowance + carried */
  total: number;
  used: number;
  pending: number;
  remaining: number;
}

export interface LeaveBalanceRecord {
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  department: string;
  balances: LeaveBalanceCell[];
}

export interface LeaveBalanceType {
  id: string;
  name: string;
  daysPerYear: number;
  /** Most days that roll over into next year (0: none) */
  carryForwardMax: number;
}

/** Share of the allowance used, 0..1 (0 for uncapped types). */
export function usedShare(cell: LeaveBalanceCell): number {
  if (!cell.eligible || cell.total <= 0) return 0;
  return Math.min(1, cell.used / cell.total);
}

/** "3 / 12" for capped types, "3 taken" for uncapped ones, "—" when not eligible. */
export function formatBalanceCell(cell: LeaveBalanceCell): string {
  if (!cell.eligible) return "—";
  if (cell.total <= 0) return `${cell.used} taken`;
  return `${cell.used} / ${cell.total}`;
}

export function buildLeaveBalanceRecords(input: {
  leaveTypes: { id: string; days_per_year: number }[];
  employees: { id: string; employee_code: string; first_name: string; last_name: string; department: string }[];
  requests: { employee_id: string; leave_type_id: string; days_count: number; status: string }[];
  eligibility: { employee_id: string; leave_type_id: string }[];
  carryForwards?: { employee_id: string; leave_type_id: string; days: number }[];
}): LeaveBalanceRecord[] {
  const carried = new Map((input.carryForwards ?? []).map((c) => [`${c.employee_id}:${c.leave_type_id}`, c.days]));
  // Eligibility only applies once it has been set up for someone; until then
  // everyone counts as eligible for every type.
  const useEligibility = input.eligibility.length > 0;
  const eligible = new Set(input.eligibility.map((e) => `${e.employee_id}:${e.leave_type_id}`));
  const days = new Map<string, { used: number; pending: number }>();
  for (const r of input.requests) {
    const key = `${r.employee_id}:${r.leave_type_id}`;
    const entry = days.get(key) ?? { used: 0, pending: 0 };
    if (r.status === "approved") entry.used += Number(r.days_count) || 0;
    else if (r.status === "pending") entry.pending += Number(r.days_count) || 0;
    days.set(key, entry);
  }

  return input.employees.map((emp) => ({
    employeeId: emp.id,
    employeeCode: emp.employee_code,
    employeeName: `${emp.first_name} ${emp.last_name}`,
    department: emp.department,
    balances: input.leaveTypes.map((lt) => {
      const key = `${emp.id}:${lt.id}`;
      const { used, pending } = days.get(key) ?? { used: 0, pending: 0 };
      const allowance = lt.days_per_year;
      const carriedIn = carried.get(key) ?? 0;
      const total = allowance + carriedIn;
      return {
        leaveTypeId: lt.id,
        eligible: !useEligibility || eligible.has(key) || carriedIn > 0,
        allowance,
        carried: carriedIn,
        total,
        used,
        pending,
        remaining: total > 0 ? total - used : 0,
      };
    }),
  }));
}

// ---------------------------------------------------------------------------
// One employee's balances (from the leave_balance database function)
// ---------------------------------------------------------------------------

export interface EmployeeLeaveBalance {
  leaveTypeId: string;
  name: string;
  isPaid: boolean;
  allowance: number;
  carried: number;
  used: number;
  pending: number;
  /** allowance + carried */
  total: number;
  /** Still free to request: total - used - pending (0 or more) */
  available: number;
  /** No yearly limit (unpaid leave with no allowance) */
  unlimited: boolean;
}

export function toEmployeeLeaveBalance(row: {
  leave_type_id: string;
  leave_type_name: string;
  is_paid: boolean;
  allowance: number;
  carried: number;
  used: number;
  pending: number;
}): EmployeeLeaveBalance {
  const total = row.allowance + row.carried;
  const unlimited = !row.is_paid && total <= 0;
  return {
    leaveTypeId: row.leave_type_id,
    name: row.leave_type_name,
    isPaid: row.is_paid,
    allowance: row.allowance,
    carried: row.carried,
    used: row.used,
    pending: row.pending,
    total,
    available: unlimited ? 0 : Math.max(total - row.used - row.pending, 0),
    unlimited,
  };
}

/** Paid leave types the person still has days of, most days first. */
export function paidLeaveLeft(balances: EmployeeLeaveBalance[]): EmployeeLeaveBalance[] {
  return balances.filter((b) => b.isPaid && b.available > 0).sort((a, b) => b.available - a.available);
}

/**
 * Working days in a leave: Monday to Friday, not on a company holiday (holidays
 * can span several days). The database counts the same way and has the final say.
 */
export function countLeaveDays(
  start: Date,
  end: Date,
  holidays: { event_date: string; end_date?: string | null }[],
): number {
  if (end < start) return 0;
  const key = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  let n = 0;
  for (let d = new Date(start.getFullYear(), start.getMonth(), start.getDate()); d <= end; d.setDate(d.getDate() + 1)) {
    const day = d.getDay();
    if (day === 0 || day === 6) continue;
    const k = key(d);
    if (holidays.some((h) => k >= h.event_date && k <= (h.end_date || h.event_date))) continue;
    n++;
  }
  return n;
}

export interface LeaveTypeLimits {
  name: string;
  /** Most working days in one request (null = no limit) */
  max_days_per_request: number | null;
  /** Most approved + pending days in a year (null = no limit) */
  max_days_per_year: number | null;
}

/** Days still free under a leave type's yearly cap, or null when it has none. */
export function yearlyCapLeft(type: LeaveTypeLimits, balance?: EmployeeLeaveBalance): number | null {
  if (type.max_days_per_year == null) return null;
  const taken = balance ? balance.used + balance.pending : 0;
  return Math.max(type.max_days_per_year - taken, 0);
}

/**
 * Why a request of `days` breaks the leave type's limits, or null when it
 * doesn't. Mirrors check_leave_limits() in the database.
 */
export function leaveLimitProblem(
  type: LeaveTypeLimits,
  days: number,
  balance?: EmployeeLeaveBalance,
): string | null {
  if (days <= 0) return null;
  if (type.max_days_per_request != null && days > type.max_days_per_request) {
    return `${type.name} can be at most ${type.max_days_per_request} days in one request (this is ${days}). Split it into separate requests or ask HR.`;
  }
  const left = yearlyCapLeft(type, balance);
  if (left != null && days > left) {
    return `${type.name} is limited to ${type.max_days_per_year} days a year. You have ${left} left${balance && balance.pending > 0 ? " (requests waiting for approval count)" : ""}.`;
  }
  return null;
}
