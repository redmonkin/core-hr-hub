import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/** Everything that shows leave or balances, refreshed after a change. */
function invalidateLeave(queryClient: ReturnType<typeof useQueryClient>) {
  for (const key of [
    "leave-requests",
    "leave-stats",
    "leave-balances",
    "leave-balance-report",
    "leave-request-changes",
    "leave-calendar",
    "my-leave-requests",
    "dashboard-stats",
    "whos-out-today",
  ]) {
    queryClient.invalidateQueries({ queryKey: [key] });
  }
}

/** Emails the employee about a cancellation or new dates (the in-app notice comes from the database). */
function emailEmployee(requestId: string) {
  supabase.functions
    .invoke("leave-status-notification", { body: { request_id: requestId } })
    .catch((err) => console.error("Failed to send leave change email:", err));
}

export function useWithdrawLeaveRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (requestId: string) => {
      const { error } = await supabase.rpc("withdraw_leave_request", { _request_id: requestId });
      if (error) throw error;
    },
    onSuccess: () => invalidateLeave(queryClient),
  });
}

export function useCancelLeaveRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ requestId, reason }: { requestId: string; reason: string }) => {
      const { error } = await supabase.rpc("cancel_leave_request", { _request_id: requestId, _reason: reason });
      if (error) throw error;
      emailEmployee(requestId);
    },
    onSuccess: () => invalidateLeave(queryClient),
  });
}

export function useChangeLeaveDates() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { requestId: string; start: string; end: string; reason: string }) => {
      const { data, error } = await supabase.rpc("change_leave_dates", {
        _request_id: input.requestId,
        _start: input.start,
        _end: input.end,
        _reason: input.reason,
      });
      if (error) throw error;
      emailEmployee(input.requestId);
      return data as number;
    },
    onSuccess: () => invalidateLeave(queryClient),
  });
}

export function useSetLeaveCarryForward() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { employeeId: string; leaveTypeId: string; year: number; days: number; reason: string }) => {
      const { error } = await supabase.rpc("set_leave_carry_forward", {
        _employee_id: input.employeeId,
        _leave_type_id: input.leaveTypeId,
        _year: input.year,
        _days: input.days,
        _reason: input.reason,
      });
      if (error) throw error;
    },
    onSuccess: () => invalidateLeave(queryClient),
  });
}

export interface LeaveRequestChange {
  id: string;
  leaveRequestId: string;
  action: "withdrawn" | "cancelled" | "dates_changed";
  oldStart: string;
  oldEnd: string;
  oldDays: number;
  newStart: string | null;
  newEnd: string | null;
  newDays: number | null;
  reason: string | null;
  createdAt: string;
}

/** The latest change to each of these requests (for "Cancelled by…" / "Dates changed" notes). */
export function useLatestLeaveChanges(requestIds: string[]) {
  const ids = [...requestIds].sort();
  return useQuery({
    queryKey: ["leave-request-changes", ids],
    queryFn: async () => {
      const map = new Map<string, LeaveRequestChange>();
      if (ids.length === 0) return map;
      const { data, error } = await supabase
        .from("leave_request_changes")
        .select("id, leave_request_id, action, old_start_date, old_end_date, old_days, new_start_date, new_end_date, new_days, reason, created_at")
        .in("leave_request_id", ids)
        .order("created_at", { ascending: false });
      if (error) throw error;
      for (const c of data ?? []) {
        if (map.has(c.leave_request_id)) continue;
        map.set(c.leave_request_id, {
          id: c.id,
          leaveRequestId: c.leave_request_id,
          action: c.action as LeaveRequestChange["action"],
          oldStart: c.old_start_date,
          oldEnd: c.old_end_date,
          oldDays: c.old_days,
          newStart: c.new_start_date,
          newEnd: c.new_end_date,
          newDays: c.new_days,
          reason: c.reason,
          createdAt: c.created_at,
        });
      }
      return map;
    },
    enabled: ids.length > 0,
  });
}
