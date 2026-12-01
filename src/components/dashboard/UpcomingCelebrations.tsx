import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Cake, Award, PartyPopper } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { format, parseISO, addDays, isSameDay } from "date-fns";
import { localToday, useUpcomingCelebrations } from "@/hooks/useCompanyCalendar";

/** Birthdays and work anniversaries of everyone in the next 14 days. */
export function UpcomingCelebrations() {
  const todayISO = localToday();
  const today = parseISO(todayISO);
  const { data: celebrations = [], isLoading } = useUpcomingCelebrations(
    todayISO,
    format(addDays(today, 14), "yyyy-MM-dd"),
  );

  const formatCelebrationDate = (iso: string) => {
    const date = parseISO(iso);
    if (isSameDay(date, today)) return "Today";
    if (isSameDay(date, addDays(today, 1))) return "Tomorrow";
    return format(date, "EEE, MMM d");
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <PartyPopper className="h-5 w-5 text-primary" />
          Upcoming Celebrations
          {celebrations.length > 0 && (
            <Badge variant="secondary" className="ml-auto">
              {celebrations.length}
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
        ) : celebrations.length > 0 ? (
          <div className="space-y-3">
            {celebrations.slice(0, 5).map((celebration) => (
              <div
                key={`${celebration.employeeId}-${celebration.kind}`}
                className="flex items-center gap-3 rounded-lg bg-muted/50 p-2"
              >
                <Avatar className="h-8 w-8">
                  <AvatarImage src={celebration.avatarUrl ?? undefined} />
                  <AvatarFallback className="text-xs">
                    {celebration.employeeName
                      .split(" ")
                      .map((n) => n[0])
                      .join("")}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{celebration.employeeName}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatCelebrationDate(celebration.date)}
                  </p>
                </div>
                <Badge 
                  variant="outline" 
                  className={`text-xs shrink-0 gap-1 ${
                    celebration.kind === "birthday" 
                      ? "border-pink-200 bg-pink-50 text-pink-800 dark:border-pink-800 dark:bg-pink-950 dark:text-pink-300" 
                      : "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-300"
                  }`}
                >
                  {celebration.kind === "birthday" ? (
                    <>
                      <Cake className="h-3 w-3" />
                      Birthday
                    </>
                  ) : (
                    <>
                      <Award className="h-3 w-3" />
                      {celebration.years}yr
                    </>
                  )}
                </Badge>
              </div>
            ))}
            {celebrations.length > 5 && (
              <p className="text-xs text-muted-foreground text-center">
                +{celebrations.length - 5} more in the next two weeks
              </p>
            )}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground text-center py-4">
            No upcoming celebrations
          </p>
        )}
      </CardContent>
    </Card>
  );
}
