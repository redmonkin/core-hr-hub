import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useSetLeaveCarryForward } from "@/hooks/useLeaveChanges";

export interface CarryForwardTarget {
  employeeId: string;
  employeeName: string;
  leaveTypeId: string;
  leaveTypeName: string;
  year: number;
  days: number;
  max: number;
}

interface CarryForwardDialogProps {
  target: CarryForwardTarget | null;
  onClose: () => void;
}

/** HR sets the days of a leave type carried into a year for one person. */
export function CarryForwardDialog({ target, onClose }: CarryForwardDialogProps) {
  const setCarry = useSetLeaveCarryForward();
  const [days, setDays] = useState("");
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (target) {
      setDays(String(target.days));
      setReason("");
    }
  }, [target]);

  const value = Number(days);
  const valid = days.trim() !== "" && Number.isInteger(value) && value >= 0 && value <= 366 && reason.trim().length > 0;

  const save = () => {
    if (!target || !valid) return;
    setCarry.mutate(
      { employeeId: target.employeeId, leaveTypeId: target.leaveTypeId, year: target.year, days: value, reason: reason.trim() },
      {
        onSuccess: () => {
          toast.success("Carry forward updated", {
            description: `${target.employeeName}: ${value} day${value === 1 ? "" : "s"} of ${target.leaveTypeName} carried into ${target.year}.`,
          });
          onClose();
        },
        onError: (error: Error) => toast.error("Couldn't update the carry forward", { description: error.message }),
      },
    );
  };

  return (
    <Dialog open={!!target} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Adjust carry forward</DialogTitle>
          <DialogDescription>
            {target?.employeeName}: {target?.leaveTypeName} days carried from {target ? target.year - 1 : ""} into{" "}
            {target?.year}. The policy carries up to {target?.max} day{target?.max === 1 ? "" : "s"}; you can set a
            different number for this person.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="carry-days">Days carried forward</Label>
            <Input
              id="carry-days"
              type="number"
              inputMode="numeric"
              min={0}
              max={366}
              step={1}
              value={days}
              onChange={(e) => setDays(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="carry-reason">Reason</Label>
            <Textarea
              id="carry-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Leave approved in December was recorded late"
              maxLength={500}
              rows={3}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={!valid || setCarry.isPending}>
            {setCarry.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
