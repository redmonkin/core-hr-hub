import { useEffect, useMemo, useState } from "react";
import { format, parseISO } from "date-fns";
import { CalendarIcon, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import { useCompanyHolidays } from "@/hooks/useCompanyHolidays";
import { useCancelLeaveRequest, useChangeLeaveDates, useWithdrawLeaveRequest } from "@/hooks/useLeaveChanges";
import { countLeaveDays } from "@/lib/leaveBalances";
import { pluralizeDays } from "@/lib/statusStyles";
import { cn } from "@/lib/utils";
import type { LeaveRequest } from "./LeaveRequestCard";

export type LeaveChangeMode = "withdraw" | "cancel" | "change";

interface LeaveChangeDialogProps {
  request: LeaveRequest | null;
  mode: LeaveChangeMode | null;
  onClose: () => void;
}

const iso = (d: Date) => format(d, "yyyy-MM-dd");

function DateField({ id, label, value, onChange, disabled }: {
  id: string;
  label: string;
  value?: Date;
  onChange: (d?: Date) => void;
  disabled?: (d: Date) => boolean;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Popover>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            className={cn("w-full justify-start text-left font-normal", !value && "text-muted-foreground")}
          >
            <CalendarIcon className="mr-2 h-4 w-4" aria-hidden="true" />
            {value ? format(value, "MMM d, yyyy") : "Pick a date"}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar mode="single" selected={value} onSelect={onChange} disabled={disabled} initialFocus className="p-3" />
        </PopoverContent>
      </Popover>
    </div>
  );
}

/**
 * Withdraw a pending request (the employee), or cancel / change the dates of an
 * approved leave (their manager or HR, with a reason). The database checks who
 * may do what and recounts the days.
 */
export function LeaveChangeDialog({ request, mode, onClose }: LeaveChangeDialogProps) {
  const withdraw = useWithdrawLeaveRequest();
  const cancel = useCancelLeaveRequest();
  const change = useChangeLeaveDates();
  const { data: holidays = [] } = useCompanyHolidays();
  const [reason, setReason] = useState("");
  const [start, setStart] = useState<Date>();
  const [end, setEnd] = useState<Date>();

  useEffect(() => {
    if (request && mode) {
      setReason("");
      setStart(request.startDateISO ? parseISO(request.startDateISO) : undefined);
      setEnd(request.endDateISO ? parseISO(request.endDateISO) : undefined);
    }
  }, [request, mode]);

  const newDays = useMemo(() => (start && end ? countLeaveDays(start, end, holidays) : 0), [start, end, holidays]);
  const datesChanged =
    !!start && !!end && (iso(start) !== request?.startDateISO || iso(end) !== request?.endDateISO);

  const pending = withdraw.isPending || cancel.isPending || change.isPending;
  const valid =
    mode === "withdraw" ||
    (mode === "cancel" && reason.trim().length > 0) ||
    (mode === "change" && reason.trim().length > 0 && datesChanged && newDays > 0);

  const done = (title: string, description?: string) => {
    toast.success(title, { description });
    onClose();
  };
  const failed = (error: Error) => toast.error("Couldn't update the leave", { description: error.message });

  const confirm = () => {
    if (!request || !mode || !valid) return;
    if (mode === "withdraw") {
      withdraw.mutate(request.id, { onSuccess: () => done("Request withdrawn"), onError: failed });
    } else if (mode === "cancel") {
      cancel.mutate(
        { requestId: request.id, reason: reason.trim() },
        { onSuccess: () => done("Leave cancelled", `${request.employee.name} has been told.`), onError: failed },
      );
    } else if (start && end) {
      change.mutate(
        { requestId: request.id, start: iso(start), end: iso(end), reason: reason.trim() },
        {
          onSuccess: (days) =>
            done("Leave dates changed", `Now ${pluralizeDays(days)}. ${request.employee.name} has been told.`),
          onError: failed,
        },
      );
    }
  };

  const title =
    mode === "withdraw" ? "Withdraw this request?" : mode === "cancel" ? "Cancel approved leave" : "Change leave dates";

  return (
    <Dialog open={!!request && !!mode} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {request && (
              <>
                {mode === "withdraw" ? "Your" : `${request.employee.name}'s`} {request.type},{" "}
                {request.startDate === request.endDate ? request.startDate : `${request.startDate} – ${request.endDate}`} (
                {pluralizeDays(request.days)}).{" "}
                {mode === "withdraw"
                  ? "Your manager will see it was withdrawn."
                  : mode === "cancel"
                    ? "The days go back to their balance and they're notified."
                    : "It stays approved; the days are counted again and they're notified."}
              </>
            )}
          </DialogDescription>
        </DialogHeader>

        {mode === "change" && (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <DateField
                id="change-start"
                label="Start date"
                value={start}
                onChange={(d) => {
                  setStart(d);
                  if (d && end && d > end) setEnd(d);
                }}
              />
              <DateField
                id="change-end"
                label="End date"
                value={end}
                onChange={setEnd}
                disabled={(d) => !!start && d < start}
              />
            </div>
            {start && end && datesChanged && (
              <p className="text-sm text-muted-foreground">
                {newDays > 0 ? (
                  <>
                    New duration: <span className="font-medium text-foreground">{pluralizeDays(newDays)}</span>
                    {request && newDays !== request.days && ` (was ${request.days})`}
                  </>
                ) : (
                  <span className="text-destructive">These dates have no working days.</span>
                )}
              </p>
            )}
          </div>
        )}

        {mode !== "withdraw" && (
          <div className="space-y-2">
            <Label htmlFor="leave-change-reason">Reason</Label>
            <Textarea
              id="leave-change-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={mode === "cancel" ? "e.g. Worked those days after all" : "e.g. Came back a day early"}
              maxLength={1000}
              rows={3}
            />
            <p className="text-xs text-muted-foreground">Shown to {request?.employee.name ?? "the employee"}.</p>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {mode === "withdraw" ? "Keep request" : "Close"}
          </Button>
          <Button variant={mode === "change" ? "default" : "destructive"} onClick={confirm} disabled={!valid || pending}>
            {pending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {mode === "withdraw" ? "Withdraw" : mode === "cancel" ? "Cancel leave" : "Save new dates"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
