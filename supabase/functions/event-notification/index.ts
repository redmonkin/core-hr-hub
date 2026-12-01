import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { escapeHtml } from "../_shared/html.ts";
import { verifyCronSecret } from "../_shared/secrets.ts";
import { authenticateCaller, createServiceClient, userCan } from "../_shared/auth.ts";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const APP_URL = Deno.env.get("APP_URL") ?? "https://peoplo.redmonk.in";
const RESEND_FROM_EMAIL = Deno.env.get("RESEND_FROM_EMAIL")!;

interface CompanyEvent {
  id: string;
  title: string;
  description: string | null;
  event_date: string;
  event_type: string;
  is_holiday: boolean;
  end_date: string | null;
}

interface CompanyLeave {
  employee_name: string;
  department: string | null;
  leave_type: string;
  start_date: string;
  end_date: string;
}

interface Celebration {
  employee_name: string;
  kind: string;
  celebration_date: string;
  years: number | null;
}

interface Employee {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  user_id: string | null;
}

// Called by a cron job (x-cron-secret header) or manually from the company
// calendar by a user with calendar:manage permission.
const handler = async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  let isCron = false;
  try {
    isCron = await verifyCronSecret(req);
  } catch (err) {
    console.error("Error verifying cron secret:", err);
  }

  if (!isCron) {
    if (req.headers.has("x-cron-secret")) {
      console.error("Unauthorized: Invalid cron secret");
      return jsonResponse({ error: "Unauthorized - invalid cron secret" }, 401);
    }
    // User-triggered: requires calendar:manage
    const caller = await authenticateCaller(req);
    if (!caller.ok) return caller.response;
    if (!(await userCan(caller.supabase, caller.userId, "calendar", "manage"))) {
      console.error("User not authorized - calendar:manage required");
      return jsonResponse({ error: "Forbidden - You do not have permission to send event notifications" }, 403);
    }
    console.log("Event notifications triggered by user:", caller.userId);
  }

  try {
    const supabase = createServiceClient();

    // Next week, Monday to Sunday, in India time: sent on Monday, it covers the
    // following week so people can plan. (Run on any other day, it still covers
    // the coming Monday to Sunday.)
    const istNow = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
    const todayUtc = Date.UTC(istNow.getUTCFullYear(), istNow.getUTCMonth(), istNow.getUTCDate());
    const isoDow = ((istNow.getUTCDay() + 6) % 7) + 1; // Monday = 1 ... Sunday = 7
    const DAY = 24 * 60 * 60 * 1000;
    const weekStartMs = todayUtc + (8 - isoDow) * DAY;
    const weekEndMs = weekStartMs + 6 * DAY;
    const isoOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);
    const weekStart = isoOf(weekStartMs);
    const weekEnd = isoOf(weekEndMs);
    const fmt = (iso: string, opts: Intl.DateTimeFormatOptions) =>
      new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", ...opts });
    const weekLabel = `${fmt(weekStart, { day: "numeric", month: "short" })} – ${fmt(weekEnd, { day: "numeric", month: "short", year: "numeric" })}`;
    const dayLabel = (iso: string) => fmt(iso, { weekday: "short", day: "numeric", month: "short" });

    console.log(`Weekly calendar email for ${weekStart} to ${weekEnd}`);

    // Holidays and events overlapping next week (multi-day ones that started earlier included)
    const { data: eventRows, error: eventsError } = await supabase
      .from("company_events")
      .select("*")
      .lte("event_date", weekEnd)
      .gte("event_date", isoOf(weekStartMs - 60 * DAY))
      .order("event_date", { ascending: true });
    if (eventsError) throw eventsError;
    const events = (eventRows || []).filter((e: CompanyEvent) => (e.end_date || e.event_date) >= weekStart);
    const holidays = events.filter((e: CompanyEvent) => e.is_holiday);
    const regularEvents = events.filter((e: CompanyEvent) => !e.is_holiday);

    // Who's on leave and celebrations next week (the same data the dashboard shows)
    const [{ data: leaves, error: leavesError }, { data: celebrations, error: celebrationsError }] = await Promise.all([
      supabase.rpc("company_leave_calendar", { _from: weekStart, _to: weekEnd }),
      supabase.rpc("upcoming_celebrations", { _from: weekStart, _to: weekEnd }),
    ]);
    if (leavesError) throw leavesError;
    if (celebrationsError) throw celebrationsError;
    const leaveList = (leaves || []) as CompanyLeave[];
    const celebrationList = (celebrations || []) as Celebration[];

    if (events.length === 0 && leaveList.length === 0 && celebrationList.length === 0) {
      console.log("Nothing on next week");
      return jsonResponse({ message: `Nothing on the calendar for ${weekLabel}; no emails sent` });
    }

    // Get all active employees with email and user_id
    const { data: employees, error: empError } = await supabase
      .from("employees")
      .select("id, email, first_name, last_name, user_id")
      .eq("status", "active");
    if (empError) throw empError;
    if (!employees || employees.length === 0) {
      return jsonResponse({ message: "No active employees to notify" });
    }

    const userIds = employees.filter((e: Employee) => e.user_id).map((e: Employee) => e.user_id);
    const { data: preferences, error: prefError } = await supabase
      .from("notification_preferences")
      .select("user_id, event_notifications, holiday_notifications")
      .in("user_id", userIds);
    if (prefError) console.error("Error fetching preferences:", prefError);
    const preferencesMap = new Map(
      (preferences || []).map((p: { user_id: string; event_notifications: boolean; holiday_notifications: boolean }) => [p.user_id, p]),
    );

    const section = (title: string, rows: string) =>
      rows
        ? `<h2 style="font-size: 16px; margin: 24px 0 8px; color: #111;">${title}</h2>
           <table style="width: 100%; border-collapse: collapse;">${rows}</table>`
        : "";

    const eventRowsHtml = (list: CompanyEvent[]) =>
      list
        .map((event) => {
          const end = event.end_date && event.end_date !== event.event_date ? ` – ${dayLabel(event.end_date)}` : "";
          const safeDescription = escapeHtml(event.description);
          return `<tr><td style="padding: 10px 0; border-bottom: 1px solid #eee;">
              <strong>${escapeHtml(event.title)}</strong><br>
              <span style="color: #666; font-size: 14px;">${escapeHtml(dayLabel(event.event_date) + end)}</span>
              ${safeDescription ? `<br><span style="color: #888; font-size: 13px;">${safeDescription}</span>` : ""}
            </td></tr>`;
        })
        .join("");

    const leaveRowsHtml = leaveList
      .map((l) => {
        const from = l.start_date < weekStart ? `until ${dayLabel(l.end_date)}` : l.start_date === l.end_date
          ? dayLabel(l.start_date)
          : `${dayLabel(l.start_date)} – ${dayLabel(l.end_date)}`;
        return `<tr><td style="padding: 10px 0; border-bottom: 1px solid #eee;">
            <strong>${escapeHtml(l.employee_name)}</strong>${l.department ? ` <span style="color: #888; font-size: 13px;">· ${escapeHtml(l.department)}</span>` : ""}<br>
            <span style="color: #666; font-size: 14px;">${escapeHtml(from)} · ${escapeHtml(l.leave_type)}</span>
          </td></tr>`;
      })
      .join("");

    const celebrationRowsHtml = celebrationList
      .map((c) => {
        const what = c.kind === "birthday" ? "🎂 Birthday" : `🏆 ${c.years} year${c.years === 1 ? "" : "s"} at the company`;
        return `<tr><td style="padding: 10px 0; border-bottom: 1px solid #eee;">
            <strong>${escapeHtml(c.employee_name)}</strong><br>
            <span style="color: #666; font-size: 14px;">${escapeHtml(dayLabel(c.celebration_date))} · ${escapeHtml(what)}</span>
          </td></tr>`;
      })
      .join("");

    // Send email to each employee based on preferences
    const emailPromises = employees.map(async (employee: Employee) => {
      try {
        const userPrefs = employee.user_id ? preferencesMap.get(employee.user_id) : null;
        const wantsEventNotifications = userPrefs?.event_notifications ?? true;
        const wantsHolidayNotifications = userPrefs?.holiday_notifications ?? true;
        if (!wantsEventNotifications && !wantsHolidayNotifications) {
          return { email: employee.email, success: true, skipped: true };
        }

        const body =
          (wantsHolidayNotifications ? section("🎉 Holidays", eventRowsHtml(holidays)) : "") +
          (wantsEventNotifications ? section("📅 Company events", eventRowsHtml(regularEvents)) : "") +
          section("🌴 On leave", leaveRowsHtml) +
          section("🎈 Celebrations", celebrationRowsHtml);
        if (!body) {
          return { email: employee.email, success: true, skipped: true };
        }

        const emailResponse = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${RESEND_API_KEY}`,
          },
          body: JSON.stringify({
            from: RESEND_FROM_EMAIL,
            to: [employee.email],
            subject: `📅 Next week, ${weekLabel}: holidays, leave and celebrations`,
            html: `
              <!DOCTYPE html>
              <html>
              <head>
                <meta charset="utf-8">
                <meta name="viewport" content="width=device-width, initial-scale=1.0">
              </head>
              <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
                <div style="background: #0369a1; padding: 24px; border-radius: 12px 12px 0 0;">
                  <h1 style="color: white; margin: 0; font-size: 22px;">Next week: ${escapeHtml(weekLabel)}</h1>
                  <p style="color: rgba(255,255,255,0.9); margin: 8px 0 0 0;">Hello ${escapeHtml(employee.first_name)}, here's what's coming up so you can plan ahead.</p>
                </div>
                <div style="background: #fff; border: 1px solid #e5e7eb; border-top: none; border-radius: 0 0 12px 12px; padding: 4px 20px 20px;">
                  ${body}
                  <div style="margin-top: 30px; padding-top: 20px; border-top: 1px solid #eee; text-align: center;">
                    <p style="margin-bottom: 20px;">
                      <a href="${APP_URL}/company-calendar" style="display: inline-block; padding: 12px 24px; background-color: #0369a1; color: white; text-decoration: none; border-radius: 6px; font-weight: bold;">View calendar</a>
                    </p>
                    <p style="color: #999; font-size: 12px; margin: 0;">
                      You can turn off event and holiday emails in your profile's notification preferences.
                    </p>
                  </div>
                </div>
              </body>
              </html>
            `,
          }),
        });

        const result = await emailResponse.json();
        console.log(`Email sent to ${employee.email}:`, result);
        return { email: employee.email, success: emailResponse.ok };
      } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : "Unknown error";
        console.error(`Failed to send email to ${employee.email}:`, error);
        return { email: employee.email, success: false, error: errorMessage };
      }
    });

    const results = await Promise.all(emailPromises);
    const successCount = results.filter((r) => r.success && !r.skipped).length;
    const skippedCount = results.filter((r) => r.skipped).length;
    const failCount = results.filter((r) => !r.success).length;

    console.log(`Notification complete. Success: ${successCount}, Skipped: ${skippedCount}, Failed: ${failCount}`);

    return new Response(
      JSON.stringify({
        message: `Sent ${successCount} emails for ${weekLabel}, ${skippedCount} skipped (preferences), ${failCount} failed`,
        eventsCount: events.length,
        leaveCount: leaveList.length,
        celebrationCount: celebrationList.length,
        // Per-recipient results (with email addresses) only for the cron caller
        ...(isCron ? { results } : {}),
      }),
      {
        status: 200,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      }
    );
  } catch (error) {
    console.error("Error in event-notification function:", error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : String(error) }),
      {
        status: 500,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      }
    );
  }
};

serve(handler);
