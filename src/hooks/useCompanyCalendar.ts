import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";

/** Approved leave of anyone in the company overlapping the range (yyyy-MM-dd). */
export interface CompanyLeave {
  id: string;
  employeeId: string;
  employeeName: string;
  avatarUrl: string | null;
  department: string | null;
  leaveType: string;
  startDate: string;
  endDate: string;
  days: number;
}

export interface Celebration {
  employeeId: string;
  employeeName: string;
  avatarUrl: string | null;
  kind: "birthday" | "anniversary";
  /** yyyy-MM-dd */
  date: string;
  /** Years at the company, for anniversaries */
  years: number | null;
}

/** Today in the browser's time zone, as yyyy-MM-dd (not UTC). */
export const localToday = () => format(new Date(), "yyyy-MM-dd");

export function useCompanyLeaveCalendar(from: string, to: string) {
  return useQuery({
    queryKey: ["leave-calendar", from, to],
    queryFn: async (): Promise<CompanyLeave[]> => {
      const { data, error } = await supabase.rpc("company_leave_calendar", { _from: from, _to: to });
      if (error) throw error;
      return (data ?? []).map((r) => ({
        id: r.leave_request_id,
        employeeId: r.employee_id,
        employeeName: r.employee_name,
        avatarUrl: r.avatar_url,
        department: r.department,
        leaveType: r.leave_type,
        startDate: r.start_date,
        endDate: r.end_date,
        days: r.days_count,
      }));
    },
  });
}

export function useUpcomingCelebrations(from: string, to: string) {
  return useQuery({
    queryKey: ["upcoming-celebrations", from, to],
    queryFn: async (): Promise<Celebration[]> => {
      const { data, error } = await supabase.rpc("upcoming_celebrations", { _from: from, _to: to });
      if (error) throw error;
      return (data ?? []).map((r) => ({
        employeeId: r.employee_id,
        employeeName: r.employee_name,
        avatarUrl: r.avatar_url,
        kind: r.kind as Celebration["kind"],
        date: r.celebration_date,
        years: r.years,
      }));
    },
  });
}
