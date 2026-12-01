import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { CalendarDays, Loader2 } from "lucide-react";
import { useLeaveBalances } from "@/hooks/useLeaveBalances";
import { pluralizeDays } from "@/lib/statusStyles";

interface LeaveBalanceCardProps {
  employeeId: string;
}

export function LeaveBalanceCard({ employeeId }: LeaveBalanceCardProps) {
  const { data: balances, isLoading } = useLeaveBalances(employeeId);
  const currentYear = new Date().getFullYear();

  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-8">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CalendarDays className="h-5 w-5" />
          Leave Balance
        </CardTitle>
        <CardDescription>Your available leave days for {currentYear}</CardDescription>
      </CardHeader>
      <CardContent>
        {balances && balances.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {balances.map((balance) => {
              const usedPercentage = balance.total > 0 ? Math.min((balance.used / balance.total) * 100, 100) : 0;

              return (
                <div key={balance.leaveTypeId} className="space-y-3 rounded-lg border p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{balance.name}</span>
                    {balance.isPaid ? (
                      <Badge variant="secondary" className="text-xs">Paid</Badge>
                    ) : (
                      <Badge variant="outline" className="text-xs">Unpaid</Badge>
                    )}
                  </div>
                  {balance.unlimited ? (
                    <>
                      <div className="h-2 rounded-full border border-dashed border-border" aria-hidden="true" />
                      <div className="flex justify-between text-sm text-muted-foreground">
                        <span>{balance.used} used</span>
                        <span className="font-medium text-foreground">Unlimited</span>
                      </div>
                      <p className="text-xs text-muted-foreground">No yearly limit</p>
                    </>
                  ) : (
                    <>
                      <Progress
                        value={usedPercentage}
                        className="h-2"
                        aria-label={`${balance.name}: ${balance.used} of ${balance.total} days used`}
                      />
                      <div className="flex justify-between text-sm text-muted-foreground">
                        <span>
                          {balance.used} used
                          {balance.pending > 0 && <span className="text-amber-700 dark:text-amber-400"> · {balance.pending} pending</span>}
                        </span>
                        <span className="font-medium text-foreground">{balance.available} available</span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {pluralizeDays(balance.allowance)}/year
                        {balance.carried > 0 && ` + ${balance.carried} carried from ${currentYear - 1}`}
                      </p>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="text-center py-6 text-muted-foreground">
            <CalendarDays className="mx-auto h-8 w-8 mb-2 opacity-50" />
            <p>No leave balances set up yet</p>
            <p className="text-sm">Contact HR to configure your leave entitlements</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
