import { useState, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { CalendarIcon, Download, FileText, Loader2, Table, TrendingUp, Users, Target, Star } from "lucide-react";
import { format, subMonths, isWithinInterval, startOfDay, endOfDay } from "date-fns";
import { DatePresets } from "./DatePresets";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { useCompanyBranding } from "@/hooks/useCompanyBranding";
import { drawPdfHeader, drawPdfFooter, fetchImageAsDataUrl, PDF_TABLE_HEAD_STYLE } from "@/lib/pdfTheme";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";

interface TeamAnalyticsProps {
  isManager?: boolean;
  managerId?: string;
}

export function TeamAnalytics({ isManager, managerId }: TeamAnalyticsProps) {
  const [startDate, setStartDate] = useState<Date | undefined>(subMonths(new Date(), 6));
  const [endDate, setEndDate] = useState<Date | undefined>(new Date());
  const [selectedDepartment, setSelectedDepartment] = useState<string>("all");
  const { data: branding } = useCompanyBranding();

  // Fetch all employees (filtered by manager if manager view)
  const { data: employees, isLoading: employeesLoading } = useQuery({
    queryKey: ["team-employees", isManager, managerId],
    queryFn: async () => {
      let query = supabase
        .from("employees")
        .select("id, first_name, last_name, designation, department_id, departments!employees_department_id_fkey(name)")
        .eq("status", "active");

      if (isManager && managerId) {
        query = query.eq("manager_id", managerId);
      }

      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
  });

  // Fetch all departments
  const { data: departments } = useQuery({
    queryKey: ["departments", "names"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("departments")
        .select("id, name")
        .order("name");
      if (error) throw error;
      return data;
    },
  });

  const employeeIds = employees?.map((e) => e.id) || [];

  // Fetch all goals for team
  const { data: goals, isLoading: goalsLoading } = useQuery({
    queryKey: ["team-goals", employeeIds],
    queryFn: async () => {
      if (employeeIds.length === 0) return [];
      const { data, error } = await supabase
        .from("goals")
        .select("*")
        .in("employee_id", employeeIds)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data;
    },
    enabled: employeeIds.length > 0,
  });

  // Fetch all performance reviews for team
  const { data: reviews, isLoading: reviewsLoading } = useQuery({
    queryKey: ["team-reviews", employeeIds],
    queryFn: async () => {
      if (employeeIds.length === 0) return [];
      const { data, error } = await supabase
        .from("performance_reviews")
        .select("*")
        .in("employee_id", employeeIds)
        .order("review_date", { ascending: true });
      if (error) throw error;
      return data;
    },
    enabled: employeeIds.length > 0,
  });

  const isLoading = employeesLoading || goalsLoading || reviewsLoading;

  // Filter by date range and department
  const filterByDateRange = (date: string | null) => {
    if (!date || !startDate || !endDate) return true;
    const itemDate = new Date(date);
    return isWithinInterval(itemDate, {
      start: startOfDay(startDate),
      end: endOfDay(endDate),
    });
  };

  const filteredEmployees = useMemo(() => {
    if (!employees) return [];
    if (selectedDepartment === "all") return employees;
    return employees.filter((e) => e.department_id === selectedDepartment);
  }, [employees, selectedDepartment]);

  const filteredEmployeeIds = filteredEmployees.map((e) => e.id);

  const filteredGoals = useMemo(() => {
    return goals?.filter(
      (goal) =>
        filteredEmployeeIds.includes(goal.employee_id) &&
        filterByDateRange(goal.created_at)
    ) || [];
  }, [goals, filteredEmployeeIds, startDate, endDate]);

  const filteredReviews = useMemo(() => {
    return reviews?.filter(
      (review) =>
        filteredEmployeeIds.includes(review.employee_id) &&
        filterByDateRange(review.review_date)
    ) || [];
  }, [reviews, filteredEmployeeIds, startDate, endDate]);

  // Calculate team statistics
  const teamStats = useMemo(() => {
    const totalGoals = filteredGoals.length;
    const completedGoals = filteredGoals.filter((g) => g.status === "completed").length;
    const avgProgress = totalGoals
      ? Math.round(filteredGoals.reduce((sum, g) => sum + (g.progress || 0), 0) / totalGoals)
      : 0;

    const reviewsWithRating = filteredReviews.filter((r) => r.overall_rating);
    const avgRating = reviewsWithRating.length
      ? (reviewsWithRating.reduce((sum, r) => sum + (r.overall_rating || 0), 0) / reviewsWithRating.length).toFixed(1)
      : null;

    return {
      totalEmployees: filteredEmployees.length,
      totalGoals,
      completedGoals,
      completionRate: totalGoals ? Math.round((completedGoals / totalGoals) * 100) : 0,
      avgProgress,
      totalReviews: filteredReviews.length,
      avgRating,
    };
  }, [filteredEmployees, filteredGoals, filteredReviews]);

  // Goal status distribution
  const goalStatusData = useMemo(() => {
    const statusMap = filteredGoals.reduce((acc, goal) => {
      const status = goal.status || "not_started";
      acc[status] = (acc[status] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    return Object.entries(statusMap).map(([status, count]) => ({ status, count }));
  }, [filteredGoals]);

  // Employee performance ranking
  const employeePerformance = useMemo(() => {
    return filteredEmployees.map((emp) => {
      const empGoals = filteredGoals.filter((g) => g.employee_id === emp.id);
      const empReviews = filteredReviews.filter((r) => r.employee_id === emp.id);
      const completedGoals = empGoals.filter((g) => g.status === "completed").length;
      const avgProgress = empGoals.length
        ? Math.round(empGoals.reduce((sum, g) => sum + (g.progress || 0), 0) / empGoals.length)
        : 0;
      const ratingsWithValue = empReviews.filter((r) => r.overall_rating);
      const avgRating: number | null = ratingsWithValue.length
        ? ratingsWithValue.reduce((sum, r) => sum + (r.overall_rating || 0), 0) / ratingsWithValue.length
        : null;

      return {
        ...emp,
        totalGoals: empGoals.length,
        completedGoals,
        avgProgress,
        avgRating,
        reviewCount: empReviews.length,
      };
    }).sort((a, b) => b.avgProgress - a.avgProgress);
  }, [filteredEmployees, filteredGoals, filteredReviews]);

  // Rating distribution
  const ratingDistribution = useMemo(() => {
    const dist = [0, 0, 0, 0, 0];
    filteredReviews.forEach((r) => {
      if (r.overall_rating && r.overall_rating >= 1 && r.overall_rating <= 5) {
        dist[r.overall_rating - 1]++;
      }
    });
    return dist.map((count, idx) => ({ rating: idx + 1, count }));
  }, [filteredReviews]);

  const statusLabels: Record<string, string> = {
    not_started: "Not started",
    in_progress: "In progress",
    completed: "Completed",
    on_hold: "On hold",
  };

  const statusColors: Record<string, string> = {
    not_started: "hsl(var(--muted-foreground))",
    in_progress: "hsl(var(--primary))",
    completed: "hsl(142 76% 36%)",
    on_hold: "hsl(38 92% 50%)",
  };

  // Export functions
  const exportToCSV = () => {
    const dateRange = `${startDate ? format(startDate, "yyyy-MM-dd") : "all"}_to_${endDate ? format(endDate, "yyyy-MM-dd") : "all"}`;
    
    let csvContent = "Team Performance Analytics Report\n";
    csvContent += `Date Range: ${startDate ? format(startDate, "PPP") : "All"} to ${endDate ? format(endDate, "PPP") : "All"}\n\n`;
    
    csvContent += "TEAM SUMMARY\n";
    csvContent += `Total Employees,${teamStats.totalEmployees}\n`;
    csvContent += `Total Goals,${teamStats.totalGoals}\n`;
    csvContent += `Completed Goals,${teamStats.completedGoals}\n`;
    csvContent += `Completion Rate,${teamStats.completionRate}%\n`;
    csvContent += `Average Progress,${teamStats.avgProgress}%\n`;
    csvContent += `Total Reviews,${teamStats.totalReviews}\n`;
    csvContent += `Average Rating,${teamStats.avgRating ?? "No ratings"}\n\n`;
    
    csvContent += "EMPLOYEE PERFORMANCE\n";
    csvContent += "Employee,Designation,Goals,Completed,Progress,Avg Rating,Reviews\n";
    employeePerformance.forEach((emp) => {
      csvContent += `"${emp.first_name} ${emp.last_name}",${emp.designation},${emp.totalGoals},${emp.completedGoals},${emp.avgProgress}%,${emp.avgRating !== null ? emp.avgRating.toFixed(1) : "No ratings"},${emp.reviewCount}\n`;
    });

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `team_analytics_${dateRange}.csv`;
    link.click();
    toast.success("CSV exported successfully");
  };

  const exportToPDF = async () => {
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 20;
    const dateRange = `${startDate ? format(startDate, "MMM d, yyyy") : "All"} to ${endDate ? format(endDate, "MMM d, yyyy") : "All"}`;
    const logoDataUrl = await fetchImageAsDataUrl(branding?.logoUrl);

    const currentY = drawPdfHeader(doc, {
      title: "Team Performance Analytics",
      subtitle: `Date Range: ${dateRange}`,
      companyName: branding?.companyName,
      companyAddress: branding?.companyAddress,
      logoDataUrl,
      pageWidth,
      margin,
    });

    // Summary
    doc.setFontSize(12);
    doc.setFont("helvetica", "bold");
    doc.text("Summary", margin, currentY);

    autoTable(doc, {
      startY: currentY + 5,
      head: [["Metric", "Value"]],
      body: [
        ["Total Employees", teamStats.totalEmployees.toString()],
        ["Total Goals", teamStats.totalGoals.toString()],
        ["Completed Goals", teamStats.completedGoals.toString()],
        ["Completion Rate", `${teamStats.completionRate}%`],
        ["Average Progress", `${teamStats.avgProgress}%`],
        ["Total Reviews", teamStats.totalReviews.toString()],
        ["Average Rating", teamStats.avgRating ?? "No ratings"],
      ],
      theme: "striped",
      headStyles: PDF_TABLE_HEAD_STYLE,
    });

    // Employee rankings
    const startY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 15;
    doc.setFontSize(12);
    doc.setFont("helvetica", "bold");
    doc.text("Employee Performance", margin, startY);

    autoTable(doc, {
      startY: startY + 5,
      head: [["Employee", "Designation", "Goals", "Completed", "Progress", "Avg Rating"]],
      body: employeePerformance.slice(0, 15).map((emp) => [
        `${emp.first_name} ${emp.last_name}`,
        emp.designation,
        emp.totalGoals.toString(),
        emp.completedGoals.toString(),
        `${emp.avgProgress}%`,
        emp.avgRating !== null ? emp.avgRating.toFixed(1) : "No ratings",
      ]),
      theme: "striped",
      headStyles: PDF_TABLE_HEAD_STYLE,
    });

    const pageCount = doc.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      drawPdfFooter(doc, { pageWidth, pageHeight, margin, pageNumber: i, totalPages: pageCount });
    }

    doc.save(`team_analytics_${startDate ? format(startDate, "yyyy-MM-dd") : "all"}_to_${endDate ? format(endDate, "yyyy-MM-dd") : "all"}.pdf`);
    toast.success("PDF exported successfully");
  };

  if (isLoading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Filters */}
      <Card>
        <CardContent className="space-y-4 pt-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
              <span className="text-sm font-medium">Date range</span>
              <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:flex">
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      aria-label={startDate ? `Start date, ${format(startDate, "MMM d, yyyy")}` : "Start date"}
                      className={cn(
                        "w-full justify-start px-3 text-left font-normal sm:w-[160px]",
                        !startDate && "text-muted-foreground"
                      )}
                    >
                      <CalendarIcon className="mr-2 hidden h-4 w-4 shrink-0 sm:block" aria-hidden="true" />
                      <span className="truncate">{startDate ? format(startDate, "MMM d, yyyy") : "Start"}</span>
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="single"
                      selected={startDate}
                      onSelect={setStartDate}
                      initialFocus
                      className="pointer-events-auto"
                    />
                  </PopoverContent>
                </Popover>
                <span className="text-sm text-muted-foreground">to</span>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      aria-label={endDate ? `End date, ${format(endDate, "MMM d, yyyy")}` : "End date"}
                      className={cn(
                        "w-full justify-start px-3 text-left font-normal sm:w-[160px]",
                        !endDate && "text-muted-foreground"
                      )}
                    >
                      <CalendarIcon className="mr-2 hidden h-4 w-4 shrink-0 sm:block" aria-hidden="true" />
                      <span className="truncate">{endDate ? format(endDate, "MMM d, yyyy") : "End"}</span>
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="end">
                    <Calendar
                      mode="single"
                      selected={endDate}
                      onSelect={setEndDate}
                      initialFocus
                      className="pointer-events-auto"
                    />
                  </PopoverContent>
                </Popover>
              </div>
              {!isManager && departments && departments.length > 0 && (
                <Select value={selectedDepartment} onValueChange={setSelectedDepartment}>
                  <SelectTrigger className="w-full sm:w-[180px]" aria-label="Department">
                    <SelectValue placeholder="All departments" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All departments</SelectItem>
                    {departments.map((dept) => (
                      <SelectItem key={dept.id} value={dept.id}>
                        {dept.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="self-start sm:self-auto">
                  <Download className="mr-2 h-4 w-4" />
                  Export
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={exportToCSV}>
                  <Table className="mr-2 h-4 w-4" />
                  Export as CSV
                </DropdownMenuItem>
                <DropdownMenuItem onClick={exportToPDF}>
                  <FileText className="mr-2 h-4 w-4" />
                  Export as PDF
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          <DatePresets
            startDate={startDate}
            endDate={endDate}
            onSelect={(start, end) => {
              setStartDate(start);
              setEndDate(end);
            }}
          />
        </CardContent>
      </Card>

      {/* Summary Stats */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-7">
        <Card>
          <CardContent className="p-4 sm:p-6">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-muted-foreground" />
              <span className="text-2xl font-bold">{teamStats.totalEmployees}</span>
            </div>
            <p className="text-sm text-muted-foreground">Employees</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 sm:p-6">
            <div className="flex items-center gap-2">
              <Target className="h-4 w-4 text-muted-foreground" />
              <span className="text-2xl font-bold">{teamStats.totalGoals}</span>
            </div>
            <p className="text-sm text-muted-foreground">Total goals</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 sm:p-6">
            <div className="text-2xl font-bold text-emerald-600">{teamStats.completedGoals}</div>
            <p className="text-sm text-muted-foreground">Completed</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 sm:p-6">
            <div className="text-2xl font-bold">{teamStats.completionRate}%</div>
            <p className="text-sm text-muted-foreground">Completion rate</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 sm:p-6">
            <div className="text-2xl font-bold">{teamStats.avgProgress}%</div>
            <p className="text-sm text-muted-foreground">Avg. progress</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 sm:p-6">
            <div className="text-2xl font-bold">{teamStats.totalReviews}</div>
            <p className="text-sm text-muted-foreground">Reviews</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 sm:p-6">
            <div className="flex items-center gap-2">
              <Star className="h-4 w-4 text-amber-500" />
              <span className="text-2xl font-bold">{teamStats.avgRating ?? "—"}</span>
            </div>
            <p className="text-sm text-muted-foreground">
              {teamStats.avgRating ? "Avg. rating" : "No ratings yet"}
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Goal Status Distribution */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Goal Status Distribution</CardTitle>
          </CardHeader>
          <CardContent>
            {goalStatusData.length > 0 ? (
              <div
                role="img"
                aria-label={`Goal status: ${goalStatusData
                  .map((d) => `${statusLabels[d.status] || d.status} ${d.count}`)
                  .join(", ")}`}
              >
              <ResponsiveContainer width="100%" height={250}>
                <PieChart>
                  <Pie
                    data={goalStatusData}
                    cx="50%"
                    cy="45%"
                    innerRadius={60}
                    outerRadius={80}
                    paddingAngle={goalStatusData.length > 1 ? 3 : 0}
                    stroke={goalStatusData.length > 1 ? undefined : "none"}
                    dataKey="count"
                    nameKey="status"
                    isAnimationActive={false}
                  >
                    {goalStatusData.map((entry, index) => (
                      <Cell
                        key={`cell-${index}`}
                        fill={statusColors[entry.status] || "hsl(var(--muted))"}
                        aria-label={`${statusLabels[entry.status] || entry.status}: ${entry.count}`}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value, name) => [
                      value,
                      statusLabels[name as string] || name,
                    ]}
                  />
                  <Legend
                    verticalAlign="bottom"
                    iconType="circle"
                    formatter={(value: string, entry) => {
                      const count = (entry?.payload as { count?: number } | undefined)?.count;
                      return (
                        <span className="text-sm text-foreground">
                          {statusLabels[value] || value}
                          {count !== undefined ? ` (${count})` : ""}
                        </span>
                      );
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              </div>
            ) : (
              <div className="flex h-[250px] items-center justify-center text-muted-foreground">
                No goals data
              </div>
            )}
          </CardContent>
        </Card>

        {/* Rating Distribution */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Rating Distribution</CardTitle>
          </CardHeader>
          <CardContent>
            {filteredReviews.length > 0 ? (
              <div
                role="img"
                aria-label={`Rating distribution: ${ratingDistribution
                  .map((d) => `${d.rating} star ${d.count}`)
                  .join(", ")}`}
              >
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={ratingDistribution}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                  <XAxis
                    dataKey="rating"
                    tick={{ fontSize: 12 }}
                    tickFormatter={(v) => `${v} ★`}
                  />
                  <YAxis tick={{ fontSize: 12 }} allowDecimals={false} />
                  <Tooltip formatter={(value) => [value, "Reviews"]} />
                  <Bar dataKey="count" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
              </div>
            ) : (
              <div className="flex h-[250px] items-center justify-center text-muted-foreground">
                No review data
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Employee Performance Ranking */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <TrendingUp className="h-4 w-4" />
            Employee Performance Ranking
          </CardTitle>
        </CardHeader>
        <CardContent>
          {employeePerformance.length > 0 ? (
            <div className="space-y-4">
              {employeePerformance.slice(0, 10).map((emp, idx) => (
                <div
                  key={emp.id}
                  className="flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-center sm:gap-4 sm:p-4"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-4">
                    <div
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-medium"
                    >
                      <span className="sr-only">Rank </span>
                      {idx + 1}
                    </div>
                    <Avatar className="h-10 w-10 shrink-0">
                      <AvatarFallback>
                        {emp.first_name?.[0]}{emp.last_name?.[0]}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">
                        {emp.first_name} {emp.last_name}
                      </p>
                      <p className="truncate text-sm text-muted-foreground">{emp.designation}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm sm:shrink-0">
                    <div className="text-center">
                      <p className="font-medium">{emp.completedGoals}/{emp.totalGoals}</p>
                      <p className="text-xs text-muted-foreground">Goals</p>
                    </div>
                    <div className="min-w-[96px] flex-1 sm:w-24 sm:flex-none">
                      <div className="mb-1 flex items-center justify-between">
                        <span className="text-xs text-muted-foreground">Progress</span>
                        <span className="text-xs font-medium">{emp.avgProgress}%</span>
                      </div>
                      <Progress
                        value={emp.avgProgress}
                        className="h-2"
                        aria-label={`${emp.first_name} ${emp.last_name} goal progress`}
                      />
                    </div>
                    {emp.avgRating !== null ? (
                      <div className="flex items-center gap-1">
                        <Star className="h-4 w-4 text-amber-500" aria-hidden="true" />
                        <span className="sr-only">Average rating </span>
                        <span className="font-medium">{emp.avgRating.toFixed(1)}</span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1 text-muted-foreground" title="No ratings yet">
                        <Star className="h-4 w-4" aria-hidden="true" />
                        <span className="font-medium" aria-hidden="true">—</span>
                        <span className="sr-only">No ratings yet</span>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-8 text-center text-muted-foreground">
              No employee data available
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
