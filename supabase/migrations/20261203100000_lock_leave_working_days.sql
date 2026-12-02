-- leave_working_days() was callable without signing in (EXECUTE was granted to
-- authenticated but never revoked from PUBLIC, so anon kept it). It only reveals
-- holiday dates, but nothing outside the app needs it: signed-in users only.
REVOKE EXECUTE ON FUNCTION public.leave_working_days(date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.leave_working_days(date, date) TO authenticated;
