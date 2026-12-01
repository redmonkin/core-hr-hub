import { describe, expect, it } from "vitest";
import {
  buildLeaveBalanceRecords,
  countLeaveDays,
  formatBalanceCell,
  paidLeaveLeft,
  toEmployeeLeaveBalance,
  usedShare,
} from "./leaveBalances";

const leaveTypes = [
  { id: "annual", days_per_year: 12 },
  { id: "unpaid", days_per_year: 0 },
];
const employees = [
  { id: "e1", employee_code: "A1", first_name: "Asha", last_name: "Rao", department: "Ops" },
  { id: "e2", employee_code: "A2", first_name: "Ravi", last_name: "K", department: "Ops" },
];
const requests = [
  { employee_id: "e1", leave_type_id: "annual", days_count: 3, status: "approved" },
  { employee_id: "e1", leave_type_id: "annual", days_count: 1.5, status: "approved" },
  { employee_id: "e1", leave_type_id: "annual", days_count: 2, status: "pending" },
  { employee_id: "e1", leave_type_id: "unpaid", days_count: 2, status: "approved" },
];

describe("leave balance report", () => {
  it("adds up used and pending days per type", () => {
    const [asha] = buildLeaveBalanceRecords({ leaveTypes, employees, requests, eligibility: [] });
    expect(asha.balances[0]).toMatchObject({ eligible: true, total: 12, used: 4.5, pending: 2, remaining: 7.5 });
    expect(formatBalanceCell(asha.balances[0])).toBe("4.5 / 12");
    expect(usedShare(asha.balances[0])).toBeCloseTo(0.375);
  });

  it("shows uncapped types as days taken", () => {
    const [asha] = buildLeaveBalanceRecords({ leaveTypes, employees, requests, eligibility: [] });
    expect(formatBalanceCell(asha.balances[1])).toBe("2 taken");
    expect(usedShare(asha.balances[1])).toBe(0);
  });

  it("treats everyone as eligible until eligibility is set up", () => {
    const records = buildLeaveBalanceRecords({ leaveTypes, employees, requests, eligibility: [] });
    expect(records.every((r) => r.balances.every((b) => b.eligible))).toBe(true);
  });

  it("follows eligibility once it's set up", () => {
    const [, ravi] = buildLeaveBalanceRecords({
      leaveTypes,
      employees,
      requests,
      eligibility: [{ employee_id: "e2", leave_type_id: "annual" }],
    });
    expect(ravi.balances[0].eligible).toBe(true);
    expect(ravi.balances[1].eligible).toBe(false);
    expect(formatBalanceCell(ravi.balances[1])).toBe("—");
  });
});

describe("carried forward days", () => {
  it("adds them to the allowance", () => {
    const [asha] = buildLeaveBalanceRecords({
      leaveTypes,
      employees,
      requests,
      eligibility: [],
      carryForwards: [{ employee_id: "e1", leave_type_id: "annual", days: 5 }],
    });
    expect(asha.balances[0]).toMatchObject({ allowance: 12, carried: 5, total: 17, remaining: 12.5 });
    expect(formatBalanceCell(asha.balances[0])).toBe("4.5 / 17");
  });
});

describe("one employee's balance", () => {
  const row = { leave_type_id: "annual", leave_type_name: "Annual", is_paid: true, allowance: 12, carried: 5, used: 4, pending: 2 };

  it("counts pending requests as taken", () => {
    expect(toEmployeeLeaveBalance(row)).toMatchObject({ total: 17, available: 11, unlimited: false });
  });

  it("never goes below zero", () => {
    expect(toEmployeeLeaveBalance({ ...row, used: 20 }).available).toBe(0);
  });

  it("treats unpaid leave with no allowance as unlimited", () => {
    const unpaid = toEmployeeLeaveBalance({ ...row, leave_type_id: "u", is_paid: false, allowance: 0, carried: 0 });
    expect(unpaid.unlimited).toBe(true);
  });

  it("lists paid leave still available, most first", () => {
    const list = paidLeaveLeft([
      toEmployeeLeaveBalance({ ...row, leave_type_id: "sick", leave_type_name: "Sick", allowance: 10, carried: 0, used: 0, pending: 0 }),
      toEmployeeLeaveBalance(row),
      toEmployeeLeaveBalance({ ...row, leave_type_id: "casual", leave_type_name: "Casual", allowance: 5, carried: 0, used: 5, pending: 0 }),
      toEmployeeLeaveBalance({ ...row, leave_type_id: "u", leave_type_name: "Unpaid", is_paid: false, allowance: 0, carried: 0 }),
    ]);
    expect(list.map((b) => b.name)).toEqual(["Annual", "Sick"]);
  });
});

describe("counting leave days", () => {
  const d = (s: string) => new Date(`${s}T00:00:00`);

  it("skips weekends and holidays, including multi-day ones", () => {
    // Mon 21 Dec 2026 to Sun 3 Jan 2027: 10 weekdays, minus Christmas and a 2-day closure
    expect(
      countLeaveDays(d("2026-12-21"), d("2027-01-03"), [
        { event_date: "2026-12-25" },
        { event_date: "2026-12-31", end_date: "2027-01-01" },
      ]),
    ).toBe(7);
  });

  it("is 0 when the range is backwards", () => {
    expect(countLeaveDays(d("2026-12-22"), d("2026-12-21"), [])).toBe(0);
  });
});
