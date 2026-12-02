import { useState, useMemo } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { CalendarIcon, Send, Loader2, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";
import { format, subDays, startOfDay } from "date-fns";
import { useLeaveTypes, useSubmitLeaveRequest } from "@/hooks/useLeaveRequests";
import { useLeaveEligibility } from "@/hooks/useLeaveEligibility";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useCompanyHolidays } from "@/hooks/useCompanyHolidays";
import { Badge } from "@/components/ui/badge";
import { DialogFooter } from "@/components/ui/dialog";
import { pluralizeDays } from "@/lib/statusStyles";
import { useLeaveBalances } from "@/hooks/useLeaveBalances";
import { countLeaveDays, leaveLimitProblem, paidLeaveLeft, yearlyCapLeft, type EmployeeLeaveBalance } from "@/lib/leaveBalances";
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

const UNPAID_LEAVE_NAME = "Unpaid Leave";

interface LeaveRequestFormProps {
  employeeId: string;
  /** "card" renders a standalone card (Profile); "dialog" renders bare fields + a DialogFooter. */
  variant?: "card" | "dialog";
  onCancel?: () => void;
  onSubmitted?: () => void;
}

export function LeaveRequestForm({ employeeId, variant = "card", onCancel, onSubmitted }: LeaveRequestFormProps) {
  const [leaveTypeId, setLeaveTypeId] = useState<string>("");
  const [startDate, setStartDate] = useState<Date>();
  const [endDate, setEndDate] = useState<Date>();
  const [reason, setReason] = useState("");
  const [unpaidWarningOpen, setUnpaidWarningOpen] = useState(false);

  const { data: allLeaveTypes, isLoading: isLoadingTypes } = useLeaveTypes();
  const { data: eligibility } = useLeaveEligibility(employeeId);
  const submitMutation = useSubmitLeaveRequest();
  const { data: holidays = [] } = useCompanyHolidays();

  const currentYear = new Date().getFullYear();

  // Resolve (or lazily create) the special "Unpaid Leave" leave type.
  // Unpaid leave is always available to everyone, with no day limit.
  const { data: unpaidLeaveType } = useQuery({
    queryKey: ["unpaid-leave-type"],
    queryFn: async () => {
      const { data: existing } = await supabase
        .from("leave_types")
        .select("id, name, is_paid, days_per_year")
        .ilike("name", UNPAID_LEAVE_NAME)
        .maybeSingle();
      if (existing) return existing;

      const { data: created, error: insErr } = await supabase
        .from("leave_types")
        .insert({
          name: UNPAID_LEAVE_NAME,
          is_paid: false,
          days_per_year: 0,
          description: "Unpaid leave — unlimited, available to all employees.",
        })
        .select("id, name, is_paid, days_per_year")
        .single();
      if (insErr) throw insErr;
      return created;
    },
  });

  // Filter allocated paid leave types, then append the always-available Unpaid Leave option.
  const leaveTypes = useMemo(() => {
    const eligibleIds = new Set((eligibility ?? []).map((e) => e.leave_type_id));
    const allocated = (allLeaveTypes ?? []).filter(
      (t) => eligibleIds.has(t.id) && t.id !== unpaidLeaveType?.id
    );
    if (unpaidLeaveType) {
      allocated.push({
        id: unpaidLeaveType.id,
        name: unpaidLeaveType.name,
        is_paid: false,
        days_per_year: 0,
        description: "Unpaid",
        max_days_per_request: null,
        max_days_per_year: null,
      });
    }
    return allocated;
  }, [allLeaveTypes, eligibility, unpaidLeaveType]);

  const isUnpaid = !!unpaidLeaveType && leaveTypeId === unpaidLeaveType.id;
  // Limits set on the leave type (Settings → Leave types)
  const limitsOf = (id: string) => allLeaveTypes?.find((t) => t.id === id);

  // Balances for the year the leave starts in (allowance + carried forward,
  // minus approved and pending days). The database enforces the same numbers.
  const balanceYear = startDate?.getFullYear() ?? currentYear;
  const { data: balanceRows = [] } = useLeaveBalances(employeeId, balanceYear);
  const leaveBalances = useMemo(() => {
    const map: Record<string, EmployeeLeaveBalance> = {};
    for (const b of balanceRows) map[b.leaveTypeId] = b;
    return map;
  }, [balanceRows]);
  const paidLeft = useMemo(() => paidLeaveLeft(balanceRows), [balanceRows]);

  const daysCount = useMemo(() => {
    if (!startDate || !endDate) return 0;
    return countLeaveDays(startDate, endDate, holidays);
  }, [startDate, endDate, holidays]);

  const isRetroactiveRequest = useMemo(() => {
    if (!startDate) return false;
    const today = startOfDay(new Date());
    return startDate < today;
  }, [startDate]);

  const submit = async () => {
    if (!leaveTypeId || !startDate || !endDate) return;

    const selectedLeaveType = leaveTypes?.find(t => t.id === leaveTypeId);

    try {
      await submitMutation.mutateAsync({
        employeeId,
        leaveTypeId,
        leaveTypeName: selectedLeaveType?.name || "Leave",
        startDate,
        endDate,
        reason,
      });
    } catch {
      return; // the mutation shows the error
    }

    // Reset form
    setLeaveTypeId("");
    setStartDate(undefined);
    setEndDate(undefined);
    setReason("");
    onSubmitted?.();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // Warn before unpaid leave while paid leave is still available
    if (isUnpaid && paidLeft.length > 0) {
      setUnpaidWarningOpen(true);
      return;
    }
    void submit();
  };

  const switchTo = (id: string) => {
    setLeaveTypeId(id);
    setUnpaidWarningOpen(false);
  };

  const selectedBalance = leaveTypeId && !isUnpaid && leaveBalances[leaveTypeId] && !leaveBalances[leaveTypeId].unlimited
    ? leaveBalances[leaveTypeId]
    : null;
  const exceedsBalance = !!selectedBalance && daysCount > 0 && (selectedBalance.available - daysCount) < 0;
  const selectedLimits = leaveTypeId ? limitsOf(leaveTypeId) : undefined;
  const limitProblem = selectedLimits ? leaveLimitProblem(selectedLimits, daysCount, leaveBalances[leaveTypeId]) : null;
  const unpaidCapLeft = unpaidLeaveType && limitsOf(unpaidLeaveType.id)
    ? yearlyCapLeft(limitsOf(unpaidLeaveType.id)!, leaveBalances[unpaidLeaveType.id])
    : null;
  const unpaidCapLabel = unpaidCapLeft == null ? "Unlimited" : `${unpaidCapLeft} left`;
  const isValid = leaveTypeId && startDate && endDate && daysCount > 0 && reason.trim().length >= 10 && !exceedsBalance && !limitProblem;

  const isDialog = variant === "dialog";
  const fieldId = `leave-${variant}`;

  const form = (
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Leave balance summary */}
          {leaveTypes && leaveTypes.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {leaveTypes.map((type) => {
                const isSelected = type.id === leaveTypeId;
                const isUnpaidType = type.id === unpaidLeaveType?.id;
                if (isUnpaidType) {
                  return (
                    <Badge
                      key={type.id}
                      variant={isSelected ? "default" : "outline"}
                      className="cursor-pointer text-xs py-1 px-2.5"
                      onClick={() => setLeaveTypeId(type.id)}
                    >
                      {type.name}: {unpaidCapLabel}
                    </Badge>
                  );
                }
                const bal = leaveBalances[type.id];
                if (!bal) return null;
                return (
                  <Badge
                    key={type.id}
                    variant={isSelected ? "default" : "secondary"}
                    className={cn(
                      "cursor-pointer text-xs py-1 px-2.5",
                      bal.available <= 0 && "opacity-60"
                    )}
                    onClick={() => setLeaveTypeId(type.id)}
                  >
                    {type.name}: {bal.available}/{bal.total}
                  </Badge>
                );
              })}
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor={`${fieldId}-type`}>Leave type</Label>
            <Select value={leaveTypeId} onValueChange={setLeaveTypeId}>
              <SelectTrigger id={`${fieldId}-type`}>
                <SelectValue placeholder="Select leave type" />
              </SelectTrigger>
              <SelectContent>
                {isLoadingTypes ? (
                  <SelectItem value="loading" disabled>Loading...</SelectItem>
                ) : leaveTypes.length === 0 ? (
                  <SelectItem value="none" disabled>
                    No leave types allocated. Contact HR.
                  </SelectItem>
                ) : (
                  leaveTypes.map((type) => {
                    const isUnpaidType = type.id === unpaidLeaveType?.id;
                    if (isUnpaidType) {
                      return (
                        <SelectItem key={type.id} value={type.id}>
                          {type.name} (Unpaid · {unpaidCapLabel})
                        </SelectItem>
                      );
                    }
                    const bal = leaveBalances[type.id];
                    const exhausted = bal && !bal.unlimited && bal.available <= 0;
                    return (
                      <SelectItem key={type.id} value={type.id} disabled={!!exhausted}>
                        {type.name} {type.is_paid ? "(Paid)" : "(Unpaid)"}
                        {exhausted ? " — No leaves left" : ""}
                      </SelectItem>
                    );
                  })
                )}
              </SelectContent>
            </Select>
          </div>

          {selectedBalance && (
            <div className="rounded-lg border bg-muted/50 p-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Available in {balanceYear}</span>
                <span className={cn("font-semibold", selectedBalance.available <= 0 ? "text-destructive" : "text-primary")}>
                  {selectedBalance.available} of {selectedBalance.total} days
                </span>
              </div>
              {(selectedBalance.carried > 0 || selectedBalance.pending > 0 || selectedLimits?.max_days_per_request != null) && (
                <p className="mt-1 text-xs text-muted-foreground">
                  {[
                    selectedBalance.carried > 0 ? `includes ${selectedBalance.carried} carried from ${balanceYear - 1}` : "",
                    selectedBalance.pending > 0 ? `${selectedBalance.pending} waiting for approval` : "",
                    selectedLimits?.max_days_per_request != null ? `up to ${selectedLimits.max_days_per_request} days per request` : "",
                  ].filter(Boolean).join(" · ")}
                </p>
              )}
              {daysCount > 0 && (
                <div className="flex items-center justify-between mt-1 pt-1 border-t">
                  <span className="text-muted-foreground">After this request</span>
                  <span className={cn("font-semibold", (selectedBalance.available - daysCount) < 0 ? "text-destructive" : "text-primary")}>
                    {pluralizeDays(selectedBalance.available - daysCount)}
                  </span>
                </div>
              )}
            </div>
          )}

          {isUnpaid && (
            <Alert variant="default" className="border-amber-500/50 bg-amber-500/10">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              <AlertDescription className="text-amber-700 dark:text-amber-400">
                Unpaid leave is deducted from your pay.
                {unpaidCapLeft != null && ` You can take ${pluralizeDays(unpaidCapLeft)} more in ${balanceYear}.`}
                {paidLeft.length > 0 && ` You still have paid leave: ${paidLeft.map((b) => `${b.name} ${b.available}`).join(", ")}.`}
              </AlertDescription>
            </Alert>
          )}

          {limitProblem && !exceedsBalance && (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>{limitProblem}</AlertDescription>
            </Alert>
          )}

          {exceedsBalance && (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>
                Not enough leave balance. You can apply for at most {selectedBalance?.available} day{selectedBalance?.available !== 1 ? "s" : ""}
                {selectedBalance && selectedBalance.pending > 0 ? " (requests waiting for approval count)" : ""}.
              </AlertDescription>
            </Alert>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor={`${fieldId}-start`}>Start date</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    id={`${fieldId}-start`}
                    type="button"
                    variant="outline"
                    className={cn(
                      "w-full justify-start text-left font-normal",
                      !startDate && "text-muted-foreground"
                    )}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {startDate ? format(startDate, "MMM d, yyyy") : "Pick a date"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={startDate}
                    onSelect={(date) => {
                      setStartDate(date);
                      if (date && endDate && date > endDate) {
                        setEndDate(undefined);
                      }
                    }}
                    disabled={(date) => date < subDays(new Date(), 30)}
                    initialFocus
                    className="p-3 pointer-events-auto"
                  />
                </PopoverContent>
              </Popover>
            </div>

            <div className="space-y-2">
              <Label htmlFor={`${fieldId}-end`}>End date</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    id={`${fieldId}-end`}
                    type="button"
                    variant="outline"
                    className={cn(
                      "w-full justify-start text-left font-normal",
                      !endDate && "text-muted-foreground"
                    )}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {endDate ? format(endDate, "MMM d, yyyy") : "Pick a date"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={endDate}
                    onSelect={setEndDate}
                    disabled={(date) => date < (startDate || subDays(new Date(), 30))}
                    initialFocus
                    className="p-3 pointer-events-auto"
                  />
                </PopoverContent>
              </Popover>
            </div>
          </div>

          {daysCount > 0 && (
            <p className="text-sm text-muted-foreground">
              Duration: <span className="font-medium text-foreground">{pluralizeDays(daysCount)}</span>
            </p>
          )}

          {isRetroactiveRequest && (
            <Alert variant="default" className="border-amber-500/50 bg-amber-500/10">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              <AlertDescription className="text-amber-700 dark:text-amber-400">
                This is a retroactive leave request for past dates. Additional approval may be required.
              </AlertDescription>
            </Alert>
          )}

          <div className="space-y-2">
            <Label htmlFor={`${fieldId}-reason`}>Reason <span className="text-destructive">*</span></Label>
            <Textarea
              id={`${fieldId}-reason`}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Provide a reason for your leave request (min. 10 characters)..."
              rows={3}
              minLength={10}
            />
            {reason.trim().length > 0 && reason.trim().length < 10 && (
              <p className="text-xs text-destructive">Reason must be at least 10 characters ({reason.trim().length}/10)</p>
            )}
          </div>

          {isDialog ? (
            <DialogFooter className="sm:pt-2">
              <Button type="button" variant="outline" onClick={onCancel}>
                Cancel
              </Button>
              <Button type="submit" disabled={!isValid || submitMutation.isPending}>
                {submitMutation.isPending ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Send className="mr-2 h-4 w-4" />
                )}
                Submit request
              </Button>
            </DialogFooter>
          ) : (
            <Button type="submit" disabled={!isValid || submitMutation.isPending} className="w-full">
              {submitMutation.isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Send className="mr-2 h-4 w-4" />
              )}
              Submit request
            </Button>
          )}
          <AlertDialog open={unpaidWarningOpen} onOpenChange={setUnpaidWarningOpen}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Apply for unpaid leave?</AlertDialogTitle>
                <AlertDialogDescription>
                  Unpaid leave is deducted from your pay, and you still have paid leave you could use instead:
                </AlertDialogDescription>
              </AlertDialogHeader>
              <ul className="space-y-1 text-sm">
                {paidLeft.map((b) => (
                  <li key={b.leaveTypeId} className="flex items-center justify-between gap-3 rounded-md border px-3 py-2">
                    <span>{b.name}</span>
                    <span className="font-medium tabular-nums">{pluralizeDays(b.available)} available</span>
                  </li>
                ))}
              </ul>
              <AlertDialogFooter>
                {paidLeft[0] && (
                  <AlertDialogCancel onClick={() => switchTo(paidLeft[0].leaveTypeId)}>
                    Use {paidLeft[0].name} instead
                  </AlertDialogCancel>
                )}
                <AlertDialogAction
                  onClick={() => {
                    setUnpaidWarningOpen(false);
                    void submit();
                  }}
                >
                  Apply unpaid anyway
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </form>
  );

  if (isDialog) return form;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Send className="h-5 w-5" />
          Request Time Off
        </CardTitle>
        <CardDescription>Submit a new leave request for approval</CardDescription>
      </CardHeader>
      <CardContent>{form}</CardContent>
    </Card>
  );
}
