import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toEmployeeLeaveBalance, type EmployeeLeaveBalance } from "@/lib/leaveBalances";

export type { EmployeeLeaveBalance } from "@/lib/leaveBalances";

/**
 * One employee's balance per leave type for a year: allowance plus days carried
 * forward, days used (approved) and pending. Worked out by the database, which
 * also enforces it when leave is requested.
 */
export function useLeaveBalances(employeeId: string | undefined | null, year = new Date().getFullYear()) {
  return useQuery({
    queryKey: ["leave-balances", employeeId, year],
    queryFn: async (): Promise<EmployeeLeaveBalance[]> => {
      if (!employeeId) return [];
      const { data, error } = await supabase.rpc("leave_balance", { _employee_id: employeeId, _year: year });
      if (error) throw error;
      return (data ?? []).map(toEmployeeLeaveBalance);
    },
    enabled: !!employeeId,
  });
}
