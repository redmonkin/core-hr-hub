import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { isTaxDocumentType } from "@/components/documents/documentTypes";

export interface EmployeeDocument {
  id: string;
  employee_id: string;
  document_name: string;
  document_type: string;
  file_url: string;
  uploaded_at: string;
  /** "2025-26" for tax documents */
  financial_year: string | null;
  /** Set when a newer file of the same type and year replaced it (kept as history) */
  superseded_at: string | null;
}

export function useEmployeeDocuments(employeeId: string | undefined) {
  return useQuery({
    queryKey: ["employee-documents", employeeId],
    queryFn: async () => {
      if (!employeeId) return [];
      
      const { data, error } = await supabase
        .from("employee_documents")
        .select("*")
        .eq("employee_id", employeeId)
        .order("uploaded_at", { ascending: false });

      if (error) throw error;
      return data as EmployeeDocument[];
    },
    enabled: !!employeeId,
  });
}

const MAX_DOCUMENT_SIZE_BYTES = 10 * 1024 * 1024; // 10MB
const ALLOWED_DOCUMENT_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "image/jpeg",
  "image/png",
];

/**
 * Uploads a file to the employee's folder and records it. Tax documents need a
 * financial year and go in the tax/ folder, which payroll can reach.
 */
export async function uploadEmployeeDocument({
  employeeId,
  file,
  documentType,
  financialYear,
}: {
  employeeId: string;
  file: File;
  documentType: string;
  financialYear?: string;
}) {
  if (file.size > MAX_DOCUMENT_SIZE_BYTES) {
    throw new Error("File is too large. Maximum size is 10MB.");
  }
  if (!ALLOWED_DOCUMENT_TYPES.includes(file.type)) {
    throw new Error("Unsupported file type. Allowed: PDF, DOC, DOCX, JPG, PNG.");
  }

  const isTax = isTaxDocumentType(documentType);
  if (isTax && !financialYear) {
    throw new Error("Choose the financial year this tax document is for.");
  }
  // Sanitize filename: replace spaces and special characters with underscores
  const sanitizedName = file.name
    .replace(/[^a-zA-Z0-9.-]/g, "_")
    .replace(/_+/g, "_");
  // Tax documents live in the employee's tax/ folder, which payroll can reach
  const fileName = `${employeeId}/${isTax ? "tax/" : ""}${Date.now()}-${sanitizedName}`;

  // Upload file to storage
  const { error: uploadError } = await supabase.storage
    .from("employee-documents")
    .upload(fileName, file);

  if (uploadError) throw uploadError;

  // Create document record - store the file path, not a public URL
  const { data, error } = await supabase
    .from("employee_documents")
    .insert({
      employee_id: employeeId,
      document_name: file.name,
      document_type: documentType,
      file_url: fileName,
      financial_year: isTax ? financialYear : null,
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}

export function useUploadDocument() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: uploadEmployeeDocument,
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["employee-documents", variables.employeeId] });
      queryClient.invalidateQueries({ queryKey: ["my-tax-documents", variables.employeeId] });
      queryClient.invalidateQueries({ queryKey: ["tax-documents"] });
      toast.success("Document uploaded successfully");
    },
    onError: (error) => {
      toast.error("Failed to upload document: " + error.message);
    },
  });
}

export function useDeleteDocument() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ documentId, fileUrl, employeeId }: { documentId: string; fileUrl: string; employeeId: string }) => {
      // Delete from storage
      const { error: storageError } = await supabase.storage
        .from("employee-documents")
        .remove([fileUrl]);

      if (storageError) throw storageError;

      // Delete record
      const { error } = await supabase
        .from("employee_documents")
        .delete()
        .eq("id", documentId);

      if (error) throw error;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["employee-documents", variables.employeeId] });
      queryClient.invalidateQueries({ queryKey: ["my-tax-documents", variables.employeeId] });
      queryClient.invalidateQueries({ queryKey: ["tax-documents"] });
      toast.success("Document deleted successfully");
    },
    onError: (error) => {
      toast.error("Failed to delete document: " + error.message);
    },
  });
}
