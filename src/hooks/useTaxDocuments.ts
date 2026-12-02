import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { EmployeeDocument } from "@/hooks/useEmployeeDocuments";

export interface TaxDocumentEmployee {
  id: string;
  employee_code: string;
  name: string;
  department: string;
  /** Left the company (they still get their Form 16) */
  left: boolean;
  /** Current file of the chosen type and year */
  current: EmployeeDocument | null;
  /** Earlier files of that type and year, newest first */
  history: EmployeeDocument[];
}

/**
 * Everyone who could need a tax document (current employees and people who
 * have left) with their file of one type for one financial year.
 */
export function useTaxDocuments(financialYear: string, documentType: string) {
  return useQuery({
    queryKey: ["tax-documents", financialYear, documentType],
    queryFn: async (): Promise<TaxDocumentEmployee[]> => {
      const [employeesRes, docsRes] = await Promise.all([
        supabase
          .from("employees")
          .select("id, employee_code, first_name, last_name, status, department:departments!employees_department_id_fkey(name)")
          .in("status", ["active", "offboarded"])
          .order("first_name"),
        supabase
          .from("employee_documents")
          .select("*")
          .eq("financial_year", financialYear)
          .eq("document_type", documentType)
          .order("uploaded_at", { ascending: false }),
      ]);
      if (employeesRes.error) throw employeesRes.error;
      if (docsRes.error) throw docsRes.error;

      const docs = (docsRes.data ?? []) as EmployeeDocument[];
      return (employeesRes.data ?? []).map((e) => {
        const mine = docs.filter((d) => d.employee_id === e.id);
        return {
          id: e.id,
          employee_code: e.employee_code,
          name: `${e.first_name} ${e.last_name}`,
          department: e.department?.name ?? "Unassigned",
          left: e.status === "offboarded",
          current: mine.find((d) => !d.superseded_at) ?? null,
          history: mine.filter((d) => d.superseded_at),
        };
      });
    },
  });
}
