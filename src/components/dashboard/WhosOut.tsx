import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { UserX } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { format, parseISO } from "date-fns";
import { localToday, useCompanyLeaveCalendar } from "@/hooks/useCompanyCalendar";

/** Everyone in the company on approved leave today. */
export function WhosOut() {
  const today = localToday();
  const { data: whosOut = [], isLoading } = useCompanyLeaveCalendar(today, today);

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <UserX className="h-5 w-5 text-amber-600" aria-hidden="true" />
          Who's out today
          {whosOut.length > 0 && (
            <Badge variant="secondary" className="ml-auto">
              {whosOut.length}
            </Badge>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="space-y-3">
            {[1, 2].map((i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : whosOut.length > 0 ? (
          <div className="space-y-3">
            {whosOut.map((leave) => (
              <div
                key={leave.id}
                className="flex items-center gap-3 rounded-lg bg-muted/50 p-2"
              >
                <Avatar className="h-8 w-8">
                  <AvatarImage src={leave.avatarUrl ?? undefined} />
                  <AvatarFallback className="text-xs">
                    {leave.employeeName
                      .split(" ")
                      .map((n) => n[0])
                      .join("")}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{leave.employeeName}</p>
                  <p className="text-xs text-muted-foreground">
                    {leave.endDate === today
                      ? "Today only"
                      : `Until ${format(parseISO(leave.endDate), "MMM d")}`}
                  </p>
                </div>
                <Badge variant="outline" className="text-xs shrink-0">
                  {leave.leaveType}
                </Badge>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground text-center py-4">
            Everyone is in today! 🎉
          </p>
        )}
      </CardContent>
    </Card>
  );
}
