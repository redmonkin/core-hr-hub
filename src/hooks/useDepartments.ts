import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface Department {
  id: string;
  name: string;
  description: string | null;
  manager_id: string | null;
  manager_name: string | null;
  created_at: string;
  updated_at: string;
  employee_count: number;
}

export function useDepartments() {
  return useQuery({
    queryKey: ["departments", "with-counts"],
    queryFn: async () => {
      const { data: departments, error } = await supabase
        .from("departments")
        .select(`
          *,
          manager:employees!departments_manager_id_fkey(id, first_name, last_name)
        `)
        .order("name", { ascending: true });

      if (error) throw error;

      // Count the people in each department now: active and joining, not leavers
      const { data: employees } = await supabase
        .from("employees")
        .select("department_id")
        .in("status", ["active", "onboarding"])
        .not("department_id", "is", null);

      const countMap = new Map<string, number>();
      employees?.forEach((emp) => {
        if (emp.department_id) {
          countMap.set(emp.department_id, (countMap.get(emp.department_id) || 0) + 1);
        }
      });

      return (departments || []).map((dept) => ({
        ...dept,
        manager_name: dept.manager ? `${dept.manager.first_name} ${dept.manager.last_name}` : null,
        employee_count: countMap.get(dept.id) || 0,
      })) as Department[];
    },
  });
}

export function useCreateDepartment() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (department: { name: string; description?: string; manager_id?: string | null }) => {
      const { data, error } = await supabase
        .from("departments")
        .insert(department)
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["departments"] });
    },
  });
}

export function useUpdateDepartment() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, ...department }: { id: string; name: string; description?: string; manager_id?: string | null }) => {
      const { data, error } = await supabase
        .from("departments")
        .update(department)
        .eq("id", id)
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["departments"] });
    },
  });
}

export function useDeleteDepartment() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("departments")
        .delete()
        .eq("id", id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["departments"] });
    },
  });
}
