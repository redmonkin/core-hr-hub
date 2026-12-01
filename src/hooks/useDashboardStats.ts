import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useEffect } from "react";
import { usePermissions } from "@/hooks/usePermissions";
import { format, parseISO, subDays } from "date-fns";
import { toEmployeeLeaveBalance } from "@/lib/leaveBalances";

export type TodayWorkStatus = "leave" | "holiday" | "event" | "day_off" | "working";

/**
 * My status today: on approved leave, a company holiday, a company event (e.g.
 * an offsite), my weekly day off, or working. `label` is the leave type, holiday
 * or event name. `today` is the local date (yyyy-MM-dd), not UTC.
 */
async function getTodayWorkStatus(
  employeeId: string,
  workingDays: number[] | null,
  today: string,
): Promise<{ status: TodayWorkStatus; label?: string }> {
  const { data: myLeaves } = await supabase
    .from("leave_requests")
    .select("id, leave_type:leave_types(name)")
    .eq("employee_id", employeeId)
    .eq("status", "approved")
    .lte("start_date", today)
    .gte("end_date", today)
    .limit(1);

  if (myLeaves && myLeaves.length > 0) return { status: "leave", label: myLeaves[0].leave_type?.name };

  // Holidays and events that started on or before today and haven't ended
  const { data: events } = await supabase
    .from("company_events")
    .select("title, event_date, end_date, is_holiday")
    .lte("event_date", today)
    .gte("event_date", format(subDays(parseISO(today), 60), "yyyy-MM-dd"));

  const happening = (events || []).filter((e) => today <= (e.end_date || e.event_date));
  const holiday = happening.find((e) => e.is_holiday);
  if (holiday) return { status: "holiday", label: holiday.title };
  const event = happening.find((e) => !e.is_holiday);
  if (event) return { status: "event", label: event.title };

  const todayWeekday = parseISO(today).getDay();
  const days = workingDays && workingDays.length > 0 ? workingDays : [1, 2, 3, 4, 5];
  if (!days.includes(todayWeekday)) return { status: "day_off" };

  return { status: "working" };
}

/** Capped leave this year: allowance plus carried forward, used, and still available. */
async function getEligibleLeaveTotals(employeeId: string, currentYear: number) {
  const { data } = await supabase.rpc("leave_balance", { _employee_id: employeeId, _year: currentYear });
  const balances = (data ?? []).map(toEmployeeLeaveBalance).filter((b) => !b.unlimited);
  const totalLeaves = balances.reduce((sum, b) => sum + b.total, 0);
  const usedLeaves = balances.reduce((sum, b) => sum + b.used, 0);
  const availableLeaves = balances.reduce((sum, b) => sum + b.available, 0);
  return { totalLeaves, usedLeaves, availableLeaves };
}

export function useDashboardStats() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { can, isLoading: roleLoading } = usePermissions();
  // Organisation-wide numbers are for people with access to employee records
  const showOrgStats = can("employees", "view");

  // Subscribe to real-time changes on leave_requests
  useEffect(() => {
    const channel = supabase
      .channel("dashboard-leave-requests")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "leave_requests",
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
          queryClient.invalidateQueries({ queryKey: ["pending-approvals"] });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [queryClient]);

  return useQuery({
    queryKey: ["dashboard-stats", user?.id, showOrgStats],
    queryFn: async () => {
      // For regular employees, show personal stats only
      if (!showOrgStats) {
        // Get current employee's data
        const { data: myEmployee } = await supabase
          .from("employees")
          .select("id, working_days")
          .eq("user_id", user?.id)
          .maybeSingle();

        if (!myEmployee) {
          return {
            totalEmployees: null, // Don't show this for regular employees
            onLeaveToday: 0,
            todayStatus: "working" as TodayWorkStatus,
            assetsAssigned: 0,
            pendingPayroll: null, // Don't show this for regular employees
            pendingApprovals: 0,
            isEmployee: false,
          };
        }

        // Get my work status for today (leave / holiday / day off / working)
        const today = format(new Date(), "yyyy-MM-dd");
        const { status: todayStatus, label: todayLabel } = await getTodayWorkStatus(myEmployee.id, myEmployee.working_days, today);
        const amOnLeave = todayStatus === "leave";

        // Calculate leave balances dynamically from leave_types and approved requests
        const currentYear = new Date().getFullYear();
        const { totalLeaves, usedLeaves, availableLeaves } = await getEligibleLeaveTotals(myEmployee.id, currentYear);

        // Get my assigned assets
        const { data: myAssets } = await supabase
          .from("asset_assignments")
          .select("id")
          .eq("employee_id", myEmployee.id)
          .is("returned_date", null);

        const myAssetsCount = myAssets?.length || 0;

        // Check if I'm a manager and have pending approvals
        let pendingApprovals = 0;
        const { data: directReports } = await supabase
          .from("employees")
          .select("id")
          .eq("manager_id", myEmployee.id);

        if (directReports && directReports.length > 0) {
          const reportIds = directReports.map((r) => r.id);
          const { count } = await supabase
            .from("leave_requests")
            .select("id", { count: "exact", head: true })
            .eq("status", "pending")
            .in("employee_id", reportIds);

          pendingApprovals = count || 0;
        }

        return {
          totalEmployees: null,
          onLeaveToday: amOnLeave ? 1 : 0,
          todayStatus,
          todayLabel,
          assetsAssigned: myAssetsCount,
          pendingPayroll: null,
          pendingApprovals,
          isEmployee: true,
          totalLeaves,
          usedLeaves,
          availableLeaves,
        };
      }

      // Admin/HR view - fetch personal stats same as employees
      const { data: myEmployee } = await supabase
        .from("employees")
        .select("id, working_days")
        .eq("user_id", user?.id)
        .maybeSingle();

      if (!myEmployee) {
        return {
          totalEmployees: null,
          onLeaveToday: 0,
          todayStatus: "working" as TodayWorkStatus,
          assetsAssigned: 0,
          pendingPayroll: null,
          pendingApprovals: 0,
          isEmployee: false,
        };
      }

      // Get my work status for today (leave / holiday / day off / working)
      const today = format(new Date(), "yyyy-MM-dd");
      const { status: todayStatus, label: todayLabel } = await getTodayWorkStatus(myEmployee.id, myEmployee.working_days, today);
      const amOnLeave = todayStatus === "leave";

      // Calculate leave balances dynamically
      const currentYear = new Date().getFullYear();
      const { totalLeaves, usedLeaves, availableLeaves } = await getEligibleLeaveTotals(myEmployee.id, currentYear);

      // Get my assigned assets
      const { data: myAssets } = await supabase
        .from("asset_assignments")
        .select("id")
        .eq("employee_id", myEmployee.id)
        .is("returned_date", null);

      const myAssetsCount = myAssets?.length || 0;

      // Check pending approvals
      let pendingApprovals = 0;
      const { data: directReports } = await supabase
        .from("employees")
        .select("id")
        .eq("manager_id", myEmployee.id);

      if (directReports && directReports.length > 0) {
        const reportIds = directReports.map((r) => r.id);
        const { count } = await supabase
          .from("leave_requests")
          .select("id", { count: "exact", head: true })
          .eq("status", "pending")
          .in("employee_id", reportIds);

        pendingApprovals = count || 0;
      }

      return {
        totalEmployees: null,
        onLeaveToday: amOnLeave ? 1 : 0,
        todayStatus,
        todayLabel,
        assetsAssigned: myAssetsCount,
        pendingPayroll: null,
        pendingApprovals,
        isEmployee: true,
        totalLeaves,
        usedLeaves,
        availableLeaves,
      };
    },
    enabled: !!user?.id && !roleLoading,
  });
}

export function useRecentActivity() {
  return useQuery({
    queryKey: ["recent-activity"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("activity_logs")
        .select(`
          id,
          action,
          entity_type,
          details,
          created_at
        `)
        .order("created_at", { ascending: false })
        .limit(10);

      if (error) throw error;
      return data || [];
    },
  });
}
