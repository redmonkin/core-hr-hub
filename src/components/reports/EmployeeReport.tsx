import { useState, useMemo, type ReactNode } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { statusBadgeClass, formatStatus } from "@/lib/statusStyles";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  User,
  Calendar,
  Clock,
  CreditCard,
  Package,
  Download,
  Mail,
  Briefcase,
  Building2,
  Check,
  ChevronsUpDown,
  Loader2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { format } from "date-fns";
import { formatCurrency } from "@/lib/currency";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { toast } from "sonner";
import { useCompanyBranding } from "@/hooks/useCompanyBranding";
import { ExcelExportButton } from "./ExcelExportButton";
import type { SheetSpec } from "@/lib/xlsx";
import { drawPdfHeader, drawPdfFooter, fetchImageAsDataUrl, formatCurrencyForPdf, PDF_TABLE_HEAD_STYLE } from "@/lib/pdfTheme";

const currentYear = new Date().getFullYear();
const YEARS = Array.from({ length: 5 }, (_, i) => String(currentYear - i));

interface EmployeeOption {
  id: string;
  name: string;
  employee_code: string;
  email: string;
  designation: string;
  avatar_url: string | null;
  department_name: string | null;
  hire_date: string;
  status: string;
}

export function EmployeeReport() {
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>("");
  const [selectedYear, setSelectedYear] = useState(String(currentYear));
  const [comboOpen, setComboOpen] = useState(false);

  const year = parseInt(selectedYear);
  const { data: branding } = useCompanyBranding();

  // Fetch all employees for dropdown
  const { data: employees, isLoading: loadingEmployees } = useQuery({
    queryKey: ["employees-for-report"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("employees")
        .select(`
          id, first_name, last_name, employee_code, email, designation, avatar_url, hire_date, status,
          department:departments!employees_department_id_fkey(name)
        `)
        .order("first_name");
      if (error) throw error;
      return (data || []).map((e): EmployeeOption => ({
        id: e.id,
        name: `${e.first_name} ${e.last_name}`,
        employee_code: e.employee_code,
        email: e.email,
        designation: e.designation,
        avatar_url: e.avatar_url,
        department_name: e.department?.name ?? null,
        hire_date: e.hire_date,
        status: e.status,
      }));
    },
  });

  const selectedEmployee = useMemo(
    () => employees?.find((e) => e.id === selectedEmployeeId) || null,
    [employees, selectedEmployeeId]
  );

  // Leave balances + requests for the selected employee/year
  const { data: leaveData, isLoading: loadingLeave } = useQuery({
    queryKey: ["employee-report-leaves", selectedEmployeeId, year],
    queryFn: async () => {
      const [balancesRes, requestsRes, typesRes, eligibilityRes] = await Promise.all([
        supabase.rpc("leave_balance", { _employee_id: selectedEmployeeId, _year: year }),
        supabase
          .from("leave_requests")
          .select("id, start_date, end_date, days_count, status, reason, leave_type_id")
          .eq("employee_id", selectedEmployeeId)
          .gte("start_date", `${year}-01-01`)
          .lte("start_date", `${year}-12-31`)
          .order("start_date", { ascending: false }),
        supabase.from("leave_types").select("id, name, days_per_year"),
        supabase
          .from("employee_leave_eligibility")
          .select("leave_type_id")
          .eq("employee_id", selectedEmployeeId),
      ]);

      if (balancesRes.error) throw balancesRes.error;
      if (requestsRes.error) throw requestsRes.error;
      if (typesRes.error) throw typesRes.error;
      if (eligibilityRes.error) throw eligibilityRes.error;

      const eligibleTypeIds = new Set((eligibilityRes.data || []).map((row) => row.leave_type_id));
      const types = (typesRes.data || []).filter((type) => eligibleTypeIds.has(type.id));
      const allRequests = (requestsRes.data || []).filter((request) => eligibleTypeIds.has(request.leave_type_id));

      // Dynamically calculate used days from approved requests for the year
      const usedByType = new Map<string, number>();
      allRequests
        .filter((r) => r.status === "approved")
        .forEach((r) => {
          usedByType.set(
            r.leave_type_id,
            (usedByType.get(r.leave_type_id) ?? 0) + Number(r.days_count ?? 0)
          );
        });

      const balances = (types).map((t) => {
        // allowance plus days carried forward into the year
        const b = balancesRes.data?.find((b) => b.leave_type_id === t.id);
        const total = b ? b.allowance + b.carried : t.days_per_year;
        const used = usedByType.get(t.id) ?? 0;
        return {
          type_id: t.id,
          type_name: t.name,
          total,
          used,
          remaining: total - used,
        };
      });

      const requests = (requestsRes.data || []).map((r) => ({
        ...r,
        type_name: types.find((t) => t.id === r.leave_type_id)?.name || "Leave",
      }));

      return { balances, requests };
    },
    enabled: !!selectedEmployeeId,
  });

  // Attendance summary for the year
  const { data: attendanceData, isLoading: loadingAttendance } = useQuery({
    queryKey: ["employee-report-attendance", selectedEmployeeId, year],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("attendance_records")
        .select("date, clock_in, clock_out, total_hours, status, work_mode")
        .eq("employee_id", selectedEmployeeId)
        .gte("date", `${year}-01-01`)
        .lte("date", `${year}-12-31`)
        .order("date", { ascending: false });
      if (error) throw error;

      const records = data || [];
      const totalDays = records.length;
      const totalHours = records.reduce((sum, r) => sum + (r.total_hours || 0), 0);
      const presentDays = records.filter((r) => r.status === "present").length;
      const lateDays = records.filter((r) => r.status === "late").length;
      const wfoDays = records.filter((r) => r.work_mode === "wfo").length;
      const wfhDays = records.filter((r) => r.work_mode === "wfh").length;

      return { records, totalDays, totalHours, presentDays, lateDays, wfoDays, wfhDays };
    },
    enabled: !!selectedEmployeeId,
  });

  // Payroll for the year
  const { data: payrollData, isLoading: loadingPayroll } = useQuery({
    queryKey: ["employee-report-payroll", selectedEmployeeId, year],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("payroll_records")
        .select("month, year, basic_salary, total_allowances, total_deductions, net_salary, status, paid_at")
        .eq("employee_id", selectedEmployeeId)
        .eq("year", year)
        .order("month", { ascending: true });
      if (error) throw error;
      const records = data || [];
      const totalNet = records.reduce((sum, r) => sum + Number(r.net_salary || 0), 0);
      const totalPaid = records
        .filter((r) => r.status === "paid")
        .reduce((sum, r) => sum + Number(r.net_salary || 0), 0);
      return { records, totalNet, totalPaid };
    },
    enabled: !!selectedEmployeeId,
  });

  // Currently assigned assets
  const { data: assetData, isLoading: loadingAssets } = useQuery({
    queryKey: ["employee-report-assets", selectedEmployeeId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("asset_assignments")
        .select(`
          id, assigned_date, returned_date, notes,
          asset:assets(name, asset_code, category, status, serial_number)
        `)
        .eq("employee_id", selectedEmployeeId)
        .order("assigned_date", { ascending: false });
      if (error) throw error;
      const all = data || [];
      const active = all.filter((a) => !a.returned_date);
      const returned = all.filter((a) => !!a.returned_date);
      return { all, active, returned };
    },
    enabled: !!selectedEmployeeId,
  });

  const monthLabel = (m: number) =>
    format(new Date(year, m - 1, 1), "MMMM");

  const excelSheets = (): SheetSpec[] => {
    if (!selectedEmployee) return [];
    const who = `${selectedEmployee.name} (${selectedEmployee.employee_code})`;
    const time = (ts: string | null) => (ts ? format(new Date(ts), "h:mm a") : "");
    const sheets: SheetSpec[] = [];
    if (leaveData?.balances?.length) {
      sheets.push({
        name: "Leave balance",
        title: `${who}: leave balance, ${year}`,
        columns: [
          { header: "Leave type" },
          { header: "Days allowed", format: "decimal" },
          { header: "Used", format: "decimal" },
          { header: "Left", format: "decimal" },
        ],
        rows: leaveData.balances.map((b) => [b.type_name, b.total, b.used, b.remaining]),
        chart: { type: "stacked-column", title: `Leave used and left, ${year}`, categoryColumn: 0, seriesColumns: [2, 3], colors: ["0369A1", "CBD5E1"] },
      });
    }
    if (leaveData?.requests?.length) {
      sheets.push({
        name: "Leave requests",
        title: `${who}: leave requests, ${year}`,
        columns: [
          { header: "Leave type" },
          { header: "From", format: "date" },
          { header: "To", format: "date" },
          { header: "Days", format: "decimal" },
          { header: "Status" },
          { header: "Reason" },
        ],
        rows: leaveData.requests.map((r) => [r.type_name, r.start_date, r.end_date, Number(r.days_count), r.status, r.reason ?? ""]),
      });
    }
    if (attendanceData?.records?.length) {
      sheets.push({
        name: "Attendance",
        title: `${who}: attendance, ${year}`,
        note: `${attendanceData.totalDays} days logged · ${attendanceData.presentDays} present · ${attendanceData.lateDays} late · ${attendanceData.wfoDays} office · ${attendanceData.wfhDays} home`,
        columns: [
          { header: "Date", format: "date" },
          { header: "Clock in" },
          { header: "Clock out" },
          { header: "Hours", format: "decimal" },
          { header: "Status" },
          { header: "Work mode" },
        ],
        rows: attendanceData.records.map((r) => [
          r.date,
          time(r.clock_in),
          time(r.clock_out),
          r.total_hours != null ? Math.round(Number(r.total_hours) * 100) / 100 : null,
          r.status ?? "",
          r.work_mode ?? "",
        ]),
        totals: ["Total", null, null, Math.round(attendanceData.totalHours * 100) / 100, null, null],
      });
    }
    if (payrollData?.records?.length) {
      sheets.push({
        name: "Payroll",
        title: `${who}: payroll, ${year}`,
        columns: [
          { header: "Month" },
          { header: "Basic", format: "inr" },
          { header: "Allowances", format: "inr" },
          { header: "Deductions", format: "inr" },
          { header: "Net", format: "inr" },
          { header: "Status" },
        ],
        rows: payrollData.records.map((r) => [
          monthLabel(r.month),
          Number(r.basic_salary),
          Number(r.total_allowances || 0),
          Number(r.total_deductions || 0),
          Number(r.net_salary),
          r.status,
        ]),
        totals: ["Total", null, null, null, payrollData.totalNet, null],
      });
    }
    if (assetData?.all?.length) {
      sheets.push({
        name: "Assets",
        title: `${who}: assets`,
        columns: [
          { header: "Asset" },
          { header: "Code" },
          { header: "Category" },
          { header: "Assigned", format: "date" },
          { header: "Returned", format: "date" },
        ],
        rows: assetData.all.map((a) => [
          a.asset?.name ?? "",
          a.asset?.asset_code ?? "",
          a.asset?.category ?? "",
          a.assigned_date ?? null,
          a.returned_date ?? "Still with them",
        ]),
      });
    }
    return sheets;
  };

  const exportPdf = async () => {
    if (!selectedEmployee) return;
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 20;
    const logoDataUrl = await fetchImageAsDataUrl(branding?.logoUrl);

    let y = drawPdfHeader(doc, {
      title: `Employee Report — ${selectedEmployee.name}`,
      subtitle: `${selectedEmployee.employee_code} • ${selectedEmployee.designation} • Year: ${year}`,
      companyName: branding?.companyName,
      companyAddress: branding?.companyAddress,
      logoDataUrl,
      pageWidth,
      margin,
    });

    if (leaveData?.balances?.length) {
      doc.setFontSize(12);
      doc.setFont("helvetica", "bold");
      doc.text("Leave Balance", margin, y);
      autoTable(doc, {
        startY: y + 2,
        head: [["Type", "Total", "Used", "Remaining"]],
        body: leaveData.balances.map((b) => [
          b.type_name,
          b.total,
          b.used,
          b.remaining,
        ]),
        theme: "striped",
        headStyles: PDF_TABLE_HEAD_STYLE,
      });
      y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
    }

    if (attendanceData) {
      doc.setFontSize(12);
      doc.setFont("helvetica", "bold");
      doc.text("Attendance Summary", margin, y);
      autoTable(doc, {
        startY: y + 2,
        head: [["Days Logged", "Total Hours", "Present", "Late", "WFO", "WFH"]],
        body: [
          [
            attendanceData.totalDays,
            attendanceData.totalHours.toFixed(1),
            attendanceData.presentDays,
            attendanceData.lateDays,
            attendanceData.wfoDays,
            attendanceData.wfhDays,
          ],
        ],
        theme: "striped",
        headStyles: PDF_TABLE_HEAD_STYLE,
      });
      y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
    }

    if (payrollData?.records?.length) {
      doc.setFontSize(12);
      doc.setFont("helvetica", "bold");
      doc.text("Payroll", margin, y);
      autoTable(doc, {
        startY: y + 2,
        head: [["Month", "Basic", "Allowances", "Deductions", "Net", "Status"]],
        body: payrollData.records.map((r) => [
          monthLabel(r.month),
          formatCurrencyForPdf(Number(r.basic_salary)),
          formatCurrencyForPdf(Number(r.total_allowances || 0)),
          formatCurrencyForPdf(Number(r.total_deductions || 0)),
          formatCurrencyForPdf(Number(r.net_salary)),
          r.status,
        ]),
        theme: "striped",
        headStyles: PDF_TABLE_HEAD_STYLE,
      });
      y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
    }

    if (assetData?.all?.length) {
      doc.setFontSize(12);
      doc.setFont("helvetica", "bold");
      doc.text("Assets", margin, y);
      autoTable(doc, {
        startY: y + 2,
        head: [["Asset", "Code", "Category", "Assigned", "Returned"]],
        body: assetData.all.map((a) => [
          a.asset?.name ?? "-",
          a.asset?.asset_code ?? "-",
          a.asset?.category ?? "-",
          a.assigned_date ? format(new Date(a.assigned_date), "MMM d, yyyy") : "-",
          a.returned_date ? format(new Date(a.returned_date), "MMM d, yyyy") : "Active",
        ]),
        theme: "striped",
        headStyles: PDF_TABLE_HEAD_STYLE,
      });
    }

    const pageCount = doc.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      drawPdfFooter(doc, { pageWidth, pageHeight, margin, pageNumber: i, totalPages: pageCount });
    }

    doc.save(`${selectedEmployee.employee_code}-report-${year}.pdf`);
    toast.success("Report exported");
  };

  return (
    <div className="space-y-6">
      {/* Selector Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <User className="h-5 w-5" />
            Employee report
          </CardTitle>
          <CardDescription>
            Select an employee to view their consolidated leave, attendance, payroll, and asset history.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1 space-y-1.5">
              <label id="employee-report-employee-label" className="text-sm font-medium text-foreground">Employee</label>
              <Popover open={comboOpen} onOpenChange={setComboOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    role="combobox"
                    aria-expanded={comboOpen}
                    aria-labelledby="employee-report-employee-label"
                    className="w-full justify-between"
                    disabled={loadingEmployees}
                  >
                    <span className="truncate">
                    {selectedEmployee
                      ? `${selectedEmployee.name} (${selectedEmployee.employee_code})`
                      : loadingEmployees
                      ? "Loading employees..."
                      : "Select an employee..."}
                    </span>
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                  <Command>
                    <CommandInput placeholder="Search employee..." />
                    <CommandList>
                      <CommandEmpty>No employee found.</CommandEmpty>
                      <CommandGroup>
                        {employees?.map((emp) => (
                          <CommandItem
                            key={emp.id}
                            value={`${emp.name} ${emp.employee_code} ${emp.email}`}
                            onSelect={() => {
                              setSelectedEmployeeId(emp.id);
                              setComboOpen(false);
                            }}
                          >
                            <Check
                              className={cn(
                                "mr-2 h-4 w-4",
                                selectedEmployeeId === emp.id ? "opacity-100" : "opacity-0"
                              )}
                            />
                            <div className="flex flex-col">
                              <span>
                                {emp.name}{" "}
                                <span className="text-xs text-muted-foreground">({emp.employee_code})</span>
                              </span>
                              <span className="text-xs text-muted-foreground">{emp.designation}</span>
                            </div>
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="employee-report-year" className="text-sm font-medium text-foreground">Year</label>
              <Select value={selectedYear} onValueChange={setSelectedYear}>
                <SelectTrigger id="employee-report-year" className="w-full sm:w-[140px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {YEARS.map((y) => (
                    <SelectItem key={y} value={y}>
                      {y}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button
              onClick={exportPdf}
              disabled={!selectedEmployee}
              variant="outline"
            >
              <Download className="mr-2 h-4 w-4" />
              Export PDF
            </Button>
            <ExcelExportButton
              fileName={`peoplo-employee-${selectedEmployee?.employee_code ?? "report"}-${year}`}
              build={excelSheets}
              disabled={!selectedEmployee}
            />
          </div>
        </CardContent>
      </Card>

      {!selectedEmployeeId ? (
        <Card>
          <CardContent className="flex min-h-[200px] flex-col items-center justify-center text-center">
            <User className="mb-3 h-10 w-10 text-muted-foreground" />
            <p className="text-muted-foreground">
              Select an employee above to view their consolidated report.
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Profile header */}
          {selectedEmployee && (
            <Card>
              <CardContent className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center">
                <Avatar className="h-16 w-16">
                  <AvatarImage src={selectedEmployee.avatar_url || undefined} />
                  <AvatarFallback>
                    {selectedEmployee.name
                      .split(" ")
                      .map((n) => n[0])
                      .join("")}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-semibold text-foreground">
                      {selectedEmployee.name}
                    </h3>
                    <Badge variant="outline" className="font-mono text-xs">
                      {selectedEmployee.employee_code}
                    </Badge>
                    <Badge variant="outline" className={statusBadgeClass(selectedEmployee.status)}>{formatStatus(selectedEmployee.status)}</Badge>
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                    <span className="flex items-center gap-1.5">
                      <Briefcase className="h-3.5 w-3.5" />
                      {selectedEmployee.designation}
                    </span>
                    {selectedEmployee.department_name && (
                      <span className="flex items-center gap-1.5">
                        <Building2 className="h-3.5 w-3.5" />
                        {selectedEmployee.department_name}
                      </span>
                    )}
                    <span className="flex min-w-0 items-center gap-1.5 break-all">
                      <Mail className="h-3.5 w-3.5 shrink-0" />
                      {selectedEmployee.email}
                    </span>
                    <span className="flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5" />
                      Joined {format(new Date(selectedEmployee.hire_date), "MMM yyyy")}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Leave */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Calendar className="h-5 w-5" />
                Leave — {year}
              </CardTitle>
              <CardDescription>Balance and request history</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {loadingLeave ? (
                <Skeleton className="h-32 w-full" />
              ) : (
                <>
                  {leaveData?.balances && leaveData.balances.length > 0 && (
                    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                      {leaveData.balances.map((b) => (
                        <div key={b.type_id} className="rounded-lg border bg-muted/40 p-3">
                          <p className="text-xs text-muted-foreground">{b.type_name}</p>
                          <p className="mt-1 text-2xl font-bold text-foreground">
                            {b.remaining}
                            <span className="text-sm font-normal text-muted-foreground">
                              {" "}
                              / {b.total}
                            </span>
                          </p>
                          <p className="text-xs text-muted-foreground">{b.used} used</p>
                        </div>
                      ))}
                    </div>
                  )}

                  <ScrollRegion label="Leave requests">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Type</TableHead>
                          <TableHead>From</TableHead>
                          <TableHead>To</TableHead>
                          <TableHead>Days</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Reason</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {leaveData?.requests && leaveData.requests.length > 0 ? (
                          leaveData.requests.map((r) => (
                            <TableRow key={r.id}>
                              <TableCell>{r.type_name}</TableCell>
                              <TableCell>
                                {format(new Date(r.start_date), "MMM d, yyyy")}
                              </TableCell>
                              <TableCell>
                                {format(new Date(r.end_date), "MMM d, yyyy")}
                              </TableCell>
                              <TableCell>{r.days_count}</TableCell>
                              <TableCell>
                                <Badge variant="outline" className={statusBadgeClass(r.status)}>
                                  {formatStatus(r.status)}
                                </Badge>
                              </TableCell>
                              <TableCell className="max-w-[260px] truncate text-muted-foreground">
                                {r.reason || "-"}
                              </TableCell>
                            </TableRow>
                          ))
                        ) : (
                          <TableRow>
                            <TableCell colSpan={6} className="text-center text-muted-foreground">
                              No leave requests for {year}
                            </TableCell>
                          </TableRow>
                        )}
                      </TableBody>
                    </Table>
                  </ScrollRegion>
                </>
              )}
            </CardContent>
          </Card>

          {/* Attendance */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Clock className="h-5 w-5" />
                Attendance — {year}
              </CardTitle>
              <CardDescription>Summary and recent records</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {loadingAttendance ? (
                <Skeleton className="h-32 w-full" />
              ) : attendanceData ? (
                <>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                    <SummaryStat label="Days logged" value={attendanceData.totalDays} />
                    <SummaryStat
                      label="Total hours"
                      value={attendanceData.totalHours.toFixed(1)}
                    />
                    <SummaryStat label="Present" value={attendanceData.presentDays} />
                    <SummaryStat label="Late" value={attendanceData.lateDays} />
                    <SummaryStat label="WFO" value={attendanceData.wfoDays} />
                    <SummaryStat label="WFH" value={attendanceData.wfhDays} />
                  </div>

                  <ScrollRegion label="Attendance records">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Date</TableHead>
                        <TableHead>Clock in</TableHead>
                        <TableHead>Clock out</TableHead>
                        <TableHead>Hours</TableHead>
                        <TableHead>Mode</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {attendanceData.records.length > 0 ? (
                        attendanceData.records.slice(0, 15).map((r) => (
                          <TableRow key={r.date}>
                            <TableCell>
                              {format(new Date(r.date), "MMM d, yyyy")}
                            </TableCell>
                            <TableCell>
                              {r.clock_in ? format(new Date(r.clock_in), "HH:mm") : "-"}
                            </TableCell>
                            <TableCell>
                              {r.clock_out ? format(new Date(r.clock_out), "HH:mm") : "-"}
                            </TableCell>
                            <TableCell>
                              {r.total_hours ? `${Number(r.total_hours).toFixed(2)}h` : "-"}
                            </TableCell>
                            <TableCell className="uppercase">
                              {r.work_mode || "-"}
                            </TableCell>
                            <TableCell>
                              <Badge variant="outline" className={statusBadgeClass(r.status)}>{formatStatus(r.status)}</Badge>
                            </TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableRow>
                          <TableCell colSpan={6} className="text-center text-muted-foreground">
                            No attendance records for {year}
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                  </ScrollRegion>
                  {attendanceData.records.length > 15 && (
                    <p className="text-xs text-muted-foreground">
                      Showing latest 15 of {attendanceData.records.length} records. Export PDF for full details.
                    </p>
                  )}
                </>
              ) : null}
            </CardContent>
          </Card>

          {/* Payroll */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CreditCard className="h-5 w-5" />
                Payroll — {year}
              </CardTitle>
              <CardDescription>Monthly breakdown</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {loadingPayroll ? (
                <Skeleton className="h-32 w-full" />
              ) : payrollData ? (
                <>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <SummaryStat
                      label="Total net salary"
                      value={formatCurrency(payrollData.totalNet)}
                    />
                    <SummaryStat
                      label="Total paid"
                      value={formatCurrency(payrollData.totalPaid)}
                    />
                    <SummaryStat label="Months" value={payrollData.records.length} />
                  </div>

                  <ScrollRegion label="Payroll records">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Month</TableHead>
                        <TableHead className="text-right">Basic</TableHead>
                        <TableHead className="text-right">Allowances</TableHead>
                        <TableHead className="text-right">Deductions</TableHead>
                        <TableHead className="text-right">Net</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {payrollData.records.length > 0 ? (
                        payrollData.records.map((r) => (
                          <TableRow key={`${r.year}-${r.month}`}>
                            <TableCell>{monthLabel(r.month)}</TableCell>
                            <TableCell className="text-right">
                              {formatCurrency(Number(r.basic_salary))}
                            </TableCell>
                            <TableCell className="text-right">
                              {formatCurrency(Number(r.total_allowances || 0))}
                            </TableCell>
                            <TableCell className="text-right">
                              {formatCurrency(Number(r.total_deductions || 0))}
                            </TableCell>
                            <TableCell className="text-right font-semibold">
                              {formatCurrency(Number(r.net_salary))}
                            </TableCell>
                            <TableCell>
                              <Badge variant="outline" className={statusBadgeClass(r.status)}>
                                {formatStatus(r.status)}
                              </Badge>
                            </TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableRow>
                          <TableCell colSpan={6} className="text-center text-muted-foreground">
                            No payroll records for {year}
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                  </ScrollRegion>
                </>
              ) : null}
            </CardContent>
          </Card>

          {/* Assets */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Package className="h-5 w-5" />
                Assets
              </CardTitle>
              <CardDescription>Currently assigned and historical assignments</CardDescription>
            </CardHeader>
            <CardContent>
              {loadingAssets ? (
                <Skeleton className="h-32 w-full" />
              ) : (
                <ScrollRegion label="Asset assignments">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Asset</TableHead>
                      <TableHead>Code</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead>Serial</TableHead>
                      <TableHead>Assigned</TableHead>
                      <TableHead>Returned</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {assetData?.all && assetData.all.length > 0 ? (
                      assetData.all.map((a) => (
                        <TableRow key={a.id}>
                          <TableCell className="font-medium">{a.asset?.name ?? "-"}</TableCell>
                          <TableCell className="font-mono text-xs">
                            {a.asset?.asset_code ?? "-"}
                          </TableCell>
                          <TableCell>{a.asset?.category ?? "-"}</TableCell>
                          <TableCell className="font-mono text-xs">
                            {a.asset?.serial_number ?? "-"}
                          </TableCell>
                          <TableCell>
                            {a.assigned_date
                              ? format(new Date(a.assigned_date), "MMM d, yyyy")
                              : "-"}
                          </TableCell>
                          <TableCell>
                            {a.returned_date ? (
                              format(new Date(a.returned_date), "MMM d, yyyy")
                            ) : (
                              <Badge variant="outline" className={statusBadgeClass("active")}>Active</Badge>
                            )}
                          </TableCell>
                        </TableRow>
                      ))
                    ) : (
                      <TableRow>
                        <TableCell colSpan={6} className="text-center text-muted-foreground">
                          No asset assignments
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
                </ScrollRegion>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

function SummaryStat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg border bg-muted/40 p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-xl font-bold text-foreground">{value}</p>
    </div>
  );
}

/** Horizontally scrollable, keyboard-focusable container so wide tables never widen the page. */
function ScrollRegion({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className="-mx-2 overflow-x-auto px-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:mx-0 sm:px-0"
    >
      <div className="min-w-[600px]">{children}</div>
    </div>
  );
}
