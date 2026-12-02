import { useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { CheckCircle2, Eye, FileText, FileUp, History, Loader2, Search, Trash2, Upload, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DocumentViewerDialog } from "@/components/documents/DocumentViewerDialog";
import { TAX_DOCUMENT_TYPES, documentTypeLabel } from "@/components/documents/documentTypes";
import { uploadEmployeeDocument, useDeleteDocument, type EmployeeDocument } from "@/hooks/useEmployeeDocuments";
import { useTaxDocuments, type TaxDocumentEmployee } from "@/hooks/useTaxDocuments";
import {
  financialYearLabel,
  lastCompletedFinancialYear,
  matchEmployeeByCode,
  recentFinancialYears,
} from "@/lib/financialYear";

interface TaxDocumentsManagerProps {
  canManage: boolean;
}

type BulkRow = { file: File; employeeId: string | null; state: "ready" | "uploading" | "done" | "failed"; error?: string };

/**
 * Payroll's tax documents: pick a financial year and a type (Form 16 by
 * default), see who has one, upload one person's or many at once (matched by
 * the employee ID in the file name). Replaced files are kept as history.
 */
export function TaxDocumentsManager({ canManage }: TaxDocumentsManagerProps) {
  const queryClient = useQueryClient();
  const [financialYear, setFinancialYear] = useState(lastCompletedFinancialYear());
  const [documentType, setDocumentType] = useState("form_16");
  const [search, setSearch] = useState("");
  const [viewing, setViewing] = useState<EmployeeDocument | null>(null);
  const [historyFor, setHistoryFor] = useState<TaxDocumentEmployee | null>(null);
  const [deleting, setDeleting] = useState<{ employee: TaxDocumentEmployee; doc: EmployeeDocument } | null>(null);
  const [uploadingFor, setUploadingFor] = useState<string | null>(null);
  const [bulkRows, setBulkRows] = useState<BulkRow[] | null>(null);
  const singleInput = useRef<HTMLInputElement>(null);
  const pendingEmployee = useRef<TaxDocumentEmployee | null>(null);

  const { data: employees = [], isLoading } = useTaxDocuments(financialYear, documentType);
  const deleteDocument = useDeleteDocument();
  const typeLabel = documentTypeLabel(documentType);
  const fyLabel = financialYearLabel(financialYear);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return employees.filter(
      (e) => !q || e.name.toLowerCase().includes(q) || e.employee_code.toLowerCase().includes(q) || e.department.toLowerCase().includes(q),
    );
  }, [employees, search]);
  const withFile = employees.filter((e) => e.current).length;

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["tax-documents"] });
    queryClient.invalidateQueries({ queryKey: ["employee-documents"] });
  };

  const pickFileFor = (employee: TaxDocumentEmployee) => {
    pendingEmployee.current = employee;
    singleInput.current?.click();
  };

  const uploadSingle = async (file: File) => {
    const employee = pendingEmployee.current;
    if (!employee) return;
    setUploadingFor(employee.id);
    try {
      await uploadEmployeeDocument({ employeeId: employee.id, file, documentType, financialYear });
      toast.success(`${typeLabel} uploaded for ${employee.name}`, {
        description: employee.current ? "The earlier file is kept in its history." : `${fyLabel}. They've been notified.`,
      });
      refresh();
    } catch (error) {
      toast.error("Upload failed", { description: error instanceof Error ? error.message : String(error) });
    } finally {
      setUploadingFor(null);
      pendingEmployee.current = null;
    }
  };

  const startBulk = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setBulkRows(
      Array.from(files).map((file) => ({
        file,
        employeeId: matchEmployeeByCode(file.name, employees)?.id ?? null,
        state: "ready",
      })),
    );
  };

  const runBulk = async () => {
    if (!bulkRows) return;
    let done = 0;
    for (let i = 0; i < bulkRows.length; i++) {
      const row = bulkRows[i];
      if (!row.employeeId || row.state === "done") continue;
      setBulkRows((rs) => rs && rs.map((r, j) => (j === i ? { ...r, state: "uploading" } : r)));
      try {
        await uploadEmployeeDocument({ employeeId: row.employeeId, file: row.file, documentType, financialYear });
        done++;
        setBulkRows((rs) => rs && rs.map((r, j) => (j === i ? { ...r, state: "done" } : r)));
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        setBulkRows((rs) => rs && rs.map((r, j) => (j === i ? { ...r, state: "failed", error: message } : r)));
      }
    }
    refresh();
    if (done > 0) toast.success(`${done} ${typeLabel}${done === 1 ? "" : "s"} uploaded for ${fyLabel}`);
  };

  const bulkBusy = bulkRows?.some((r) => r.state === "uploading") ?? false;
  const bulkReady = bulkRows?.filter((r) => r.employeeId && r.state === "ready").length ?? 0;
  const duplicateTargets = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of bulkRows ?? []) if (r.employeeId) counts.set(r.employeeId, (counts.get(r.employeeId) ?? 0) + 1);
    return new Set([...counts].filter(([, n]) => n > 1).map(([id]) => id));
  }, [bulkRows]);

  const fileCell = (e: TaxDocumentEmployee) =>
    e.current ? (
      <div className="min-w-0">
        <p className="truncate text-sm font-medium" title={e.current.document_name}>{e.current.document_name}</p>
        <p className="text-xs text-muted-foreground">
          Uploaded {format(new Date(e.current.uploaded_at), "MMM d, yyyy")}
          {e.history.length > 0 && ` · ${e.history.length} earlier`}
        </p>
      </div>
    ) : (
      <span className="text-sm text-muted-foreground">Not uploaded</span>
    );

  const actions = (e: TaxDocumentEmployee) => (
    <div className="flex flex-wrap justify-end gap-1">
      {e.current && (
        <Button variant="ghost" size="icon" className="h-10 w-10 sm:h-9 sm:w-9" onClick={() => setViewing(e.current)} aria-label={`View ${e.name}'s ${typeLabel}`} title="View">
          <Eye className="h-4 w-4" aria-hidden="true" />
        </Button>
      )}
      {e.history.length > 0 && (
        <Button variant="ghost" size="icon" className="h-10 w-10 sm:h-9 sm:w-9" onClick={() => setHistoryFor(e)} aria-label={`Earlier versions of ${e.name}'s ${typeLabel}`} title="Earlier versions">
          <History className="h-4 w-4" aria-hidden="true" />
        </Button>
      )}
      {canManage && e.current && (
        <Button variant="ghost" size="icon" className="h-10 w-10 sm:h-9 sm:w-9" onClick={() => setDeleting({ employee: e, doc: e.current! })} aria-label={`Remove ${e.name}'s ${typeLabel}`} title="Remove">
          <Trash2 className="h-4 w-4 text-destructive" aria-hidden="true" />
        </Button>
      )}
      {canManage && (
        <Button variant="outline" size="sm" className="h-10 sm:h-9" onClick={() => pickFileFor(e)} disabled={uploadingFor !== null}>
          {uploadingFor === e.id ? <Loader2 className="mr-1 h-4 w-4 animate-spin" aria-hidden="true" /> : <Upload className="mr-1 h-4 w-4" aria-hidden="true" />}
          {e.current ? "Replace" : "Upload"}
        </Button>
      )}
    </div>
  );

  return (
    <Card>
      <CardHeader className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1.5">
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-primary" aria-hidden="true" />
              Tax documents
            </CardTitle>
            <CardDescription>
              Form 16 and other tax documents by financial year. Employees see theirs in their profile and are notified.
            </CardDescription>
          </div>
          {canManage && (
            <Button asChild className="shrink-0">
              <label className="cursor-pointer">
                <FileUp className="mr-2 h-4 w-4" aria-hidden="true" />
                Bulk upload
                <input
                  type="file"
                  multiple
                  accept=".pdf,.jpg,.jpeg,.png"
                  className="sr-only"
                  onChange={(ev) => {
                    startBulk(ev.target.files);
                    ev.target.value = "";
                  }}
                />
              </label>
            </Button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <Select value={financialYear} onValueChange={setFinancialYear}>
            <SelectTrigger className="sm:w-[150px]" aria-label="Financial year">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {recentFinancialYears().map((fy) => (
                <SelectItem key={fy} value={fy}>
                  {financialYearLabel(fy)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={documentType} onValueChange={setDocumentType}>
            <SelectTrigger className="sm:w-[180px]" aria-label="Document type">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TAX_DOCUMENT_TYPES.map((t) => (
                <SelectItem key={t.value} value={t.value}>
                  {t.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="relative col-span-2 sm:min-w-[220px] sm:flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, ID or department"
              className="pl-9"
              aria-label="Search employees"
            />
          </div>
        </div>
        {!isLoading && (
          <p className="text-sm text-muted-foreground">
            <span className="font-medium text-foreground">{withFile}</span> of {employees.length} people have a {typeLabel} for{" "}
            {fyLabel}.
          </p>
        )}
      </CardHeader>
      <CardContent>
        <input
          ref={singleInput}
          type="file"
          accept=".pdf,.jpg,.jpeg,.png"
          className="hidden"
          onChange={(ev) => {
            const file = ev.target.files?.[0];
            if (file) void uploadSingle(file);
            ev.target.value = "";
          }}
        />
        {isLoading ? (
          <Skeleton className="h-48 w-full" />
        ) : rows.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">No employees match.</p>
        ) : (
          <>
            <div className="hidden rounded-md border sm:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Employee</TableHead>
                    <TableHead>{typeLabel}</TableHead>
                    <TableHead className="text-right">
                      <span className="sr-only">Actions</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((e) => (
                    <TableRow key={e.id}>
                      <TableCell>
                        <div className="font-medium">
                          {e.name} {e.left && <Badge variant="outline" className="ml-1 font-normal">Left</Badge>}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {e.employee_code} · {e.department}
                        </p>
                      </TableCell>
                      <TableCell className="max-w-[320px]">{fileCell(e)}</TableCell>
                      <TableCell>{actions(e)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <ul className="space-y-3 sm:hidden" aria-label={`${typeLabel} by employee`}>
              {rows.map((e) => (
                <li key={e.id} className="space-y-2 rounded-lg border p-3">
                  <div>
                    <div className="font-medium">
                      {e.name} {e.left && <Badge variant="outline" className="ml-1 font-normal">Left</Badge>}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {e.employee_code} · {e.department}
                    </p>
                  </div>
                  {fileCell(e)}
                  {actions(e)}
                </li>
              ))}
            </ul>
          </>
        )}
      </CardContent>

      {/* Bulk upload: review the matches, then upload */}
      <Dialog open={!!bulkRows} onOpenChange={(open) => !open && !bulkBusy && setBulkRows(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Upload {typeLabel}s for {fyLabel}</DialogTitle>
            <DialogDescription>
              Each file is matched to an employee by the employee ID in its name (e.g. Form16_RM-012.pdf). Check the
              matches, fix any that are wrong, then upload. Anyone who already has one keeps it in their history.
            </DialogDescription>
          </DialogHeader>
          <ul className="divide-y rounded-lg border">
            {(bulkRows ?? []).map((row, i) => {
              const duplicate = row.employeeId && duplicateTargets.has(row.employeeId);
              return (
                <li key={`${row.file.name}-${i}`} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    {row.state === "done" ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-label="Uploaded" />
                    ) : row.state === "failed" ? (
                      <XCircle className="h-4 w-4 shrink-0 text-destructive" aria-label="Failed" />
                    ) : row.state === "uploading" ? (
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-label="Uploading" />
                    ) : (
                      <FileText className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-sm" title={row.file.name}>{row.file.name}</p>
                      {row.error && <p className="text-xs text-destructive">{row.error}</p>}
                      {duplicate && row.state === "ready" && (
                        <p className="text-xs text-amber-700 dark:text-amber-400">Another file goes to the same person; the last one uploaded becomes current.</p>
                      )}
                    </div>
                  </div>
                  <Select
                    value={row.employeeId ?? "none"}
                    onValueChange={(v) =>
                      setBulkRows((rs) => rs && rs.map((r, j) => (j === i ? { ...r, employeeId: v === "none" ? null : v } : r)))
                    }
                    disabled={row.state !== "ready"}
                  >
                    <SelectTrigger className="sm:w-[260px]" aria-label={`Employee for ${row.file.name}`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Skip: no employee</SelectItem>
                      {employees.map((e) => (
                        <SelectItem key={e.id} value={e.id}>
                          {e.name} ({e.employee_code})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </li>
              );
            })}
          </ul>
          <p className="text-xs text-muted-foreground">
            {(bulkRows ?? []).filter((r) => !r.employeeId).length > 0 &&
              `${(bulkRows ?? []).filter((r) => !r.employeeId).length} file(s) without an employee will be skipped. `}
            PDF, JPG or PNG, up to 10 MB each.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBulkRows(null)} disabled={bulkBusy}>
              {bulkRows?.some((r) => r.state === "done") ? "Close" : "Cancel"}
            </Button>
            <Button onClick={runBulk} disabled={bulkBusy || bulkReady === 0}>
              {bulkBusy && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
              Upload {bulkReady} file{bulkReady === 1 ? "" : "s"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Earlier versions */}
      <Dialog open={!!historyFor} onOpenChange={(open) => !open && setHistoryFor(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Earlier versions</DialogTitle>
            <DialogDescription>
              {historyFor?.name}'s {typeLabel} for {fyLabel}, replaced by newer files.
            </DialogDescription>
          </DialogHeader>
          <ul className="divide-y rounded-lg border">
            {historyFor?.history.map((d) => (
              <li key={d.id} className="flex items-center gap-2 p-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium" title={d.document_name}>{d.document_name}</p>
                  <p className="text-xs text-muted-foreground">
                    Uploaded {format(new Date(d.uploaded_at), "MMM d, yyyy")}
                    {d.superseded_at && ` · replaced ${format(new Date(d.superseded_at), "MMM d, yyyy")}`}
                  </p>
                </div>
                <Button variant="ghost" size="icon" className="h-10 w-10 sm:h-9 sm:w-9" onClick={() => setViewing(d)} aria-label={`View ${d.document_name}`}>
                  <Eye className="h-4 w-4" aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
          <DialogFooter>
            <Button variant="outline" onClick={() => setHistoryFor(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleting} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this {typeLabel}?</AlertDialogTitle>
            <AlertDialogDescription className="break-words">
              "{deleting?.doc.document_name}" for {deleting?.employee.name} ({fyLabel}) will be deleted.
              {deleting && deleting.employee.history.length > 0
                ? " The previous version becomes current again."
                : " They won't have one for this year until you upload another."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() =>
                deleting &&
                deleteDocument.mutate({ documentId: deleting.doc.id, fileUrl: deleting.doc.file_url, employeeId: deleting.employee.id })
              }
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <DocumentViewerDialog open={!!viewing} onOpenChange={(open) => !open && setViewing(null)} documentInfo={viewing} />
    </Card>
  );
}
