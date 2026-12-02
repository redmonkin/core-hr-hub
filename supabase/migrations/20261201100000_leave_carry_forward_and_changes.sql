-- Leave: carry forward, balance checks, and changes after approval; company-wide
-- dashboard data.
--
--   leave_types.carry_forward_max   days of a type that roll into next year (Annual Leave: 5)
--   leave_carry_forwards            days carried into a year per employee and type;
--                                   computed on 1 January, HR can adjust with a reason
--   leave_balance()                 allowance + carried, used (approved) and pending, per type
--   guard_leave_request             counts the days itself and, for paid leave, refuses
--                                   requests beyond what's left (pending requests count)
--   withdraw_leave_request()        the employee withdraws their own pending request
--   cancel_leave_request()          a manager or HR cancels an approved leave, with a reason
--   change_leave_dates()            a manager or HR moves or shortens an approved leave
--   leave_request_changes           history of the three actions above
--   company_leave_calendar()        approved leave of everyone, for the dashboard
--   upcoming_celebrations()         birthdays (no year) and work anniversaries
--
-- Balances are by the year a leave starts in, as the app has always counted them.

-- ---------------------------------------------------------------------------
-- Carry forward
-- ---------------------------------------------------------------------------
ALTER TABLE public.leave_types
  ADD COLUMN carry_forward_max integer NOT NULL DEFAULT 0
    CHECK (carry_forward_max BETWEEN 0 AND 366);

UPDATE public.leave_types SET carry_forward_max = 5 WHERE lower(name) = 'annual leave';

-- Limits: most working days in one request, and a yearly cap for leave that has
-- no allowance (unpaid leave). HR (leaves:manage) can record beyond them.
ALTER TABLE public.leave_types
  ADD COLUMN max_days_per_request integer CHECK (max_days_per_request IS NULL OR max_days_per_request BETWEEN 1 AND 366),
  ADD COLUMN max_days_per_year integer CHECK (max_days_per_year IS NULL OR max_days_per_year BETWEEN 1 AND 366);

UPDATE public.leave_types SET max_days_per_request = 10 WHERE lower(name) = 'annual leave';
UPDATE public.leave_types SET max_days_per_year = 15 WHERE lower(name) = 'unpaid leave';

CREATE TABLE public.leave_carry_forwards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  leave_type_id uuid NOT NULL REFERENCES public.leave_types(id) ON DELETE CASCADE,
  year integer NOT NULL CHECK (year BETWEEN 2000 AND 2100),
  days integer NOT NULL CHECK (days BETWEEN 0 AND 366),
  -- what the yearly job worked out; null when HR set it before the job ran
  computed_days integer,
  adjusted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  adjusted_at timestamptz,
  adjust_reason text CHECK (adjust_reason IS NULL OR length(adjust_reason) <= 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (employee_id, leave_type_id, year)
);

ALTER TABLE public.leave_carry_forwards ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Deny blocked users" ON public.leave_carry_forwards AS RESTRICTIVE FOR ALL TO authenticated
  USING (public.is_not_blocked()) WITH CHECK (public.is_not_blocked());
CREATE POLICY "View leave carry forwards" ON public.leave_carry_forwards FOR SELECT TO authenticated
  USING (
    employee_id = public.get_my_employee_id()
    OR public.is_manager_of(employee_id)
    OR public.can('leaves', 'view')
  );
-- Written only by compute_leave_carry_forward() and set_leave_carry_forward().

-- The first year that gets a carry forward: the year after this feature was
-- installed, so a new installation doesn't carry a full unused allowance from a
-- year it wasn't tracking leave in.
INSERT INTO public.organization_settings (setting_key, setting_value)
VALUES ('leave_carry_forward_start_year',
        jsonb_build_object('year', extract(year FROM now() AT TIME ZONE 'Asia/Kolkata')::int + 1))
ON CONFLICT (setting_key) DO NOTHING;

-- ---------------------------------------------------------------------------
-- Balances
-- ---------------------------------------------------------------------------

-- Working days in a range: Monday to Friday, not on a company holiday.
CREATE OR REPLACE FUNCTION public.leave_working_days(_start date, _end date)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT count(*)::int
  FROM generate_series(_start, _end, interval '1 day') AS d(day)
  WHERE extract(isodow FROM d.day) < 6
    AND NOT EXISTS (
      SELECT 1 FROM public.company_events h
      WHERE h.is_holiday
        AND d.day::date BETWEEN h.event_date AND COALESCE(h.end_date, h.event_date)
    )
$$;
GRANT EXECUTE ON FUNCTION public.leave_working_days(date, date) TO authenticated;

-- Per leave type the employee is eligible for (or has carried days in):
-- allowance, days carried in, days used (approved) and pending, by start year.
-- Visible to the employee, their manager and people with leaves:view.
CREATE OR REPLACE FUNCTION public.leave_balance(_employee_id uuid, _year integer)
RETURNS TABLE (
  leave_type_id uuid,
  leave_type_name text,
  is_paid boolean,
  allowance integer,
  carried integer,
  used integer,
  pending integer
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF public.is_end_user_request()
     AND _employee_id IS DISTINCT FROM public.get_my_employee_id()
     AND NOT public.is_manager_of(_employee_id)
     AND NOT public.can('leaves', 'view') THEN
    RAISE EXCEPTION 'You can only see your own leave balance.' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  WITH types AS (
    SELECT e.leave_type_id FROM public.employee_leave_eligibility e WHERE e.employee_id = _employee_id
    UNION
    SELECT c.leave_type_id FROM public.leave_carry_forwards c WHERE c.employee_id = _employee_id AND c.year = _year
    UNION
    -- leave open to everyone (unpaid) once it has been used this year
    SELECT r.leave_type_id FROM public.leave_requests r
    WHERE r.employee_id = _employee_id AND r.status IN ('approved', 'pending')
      AND extract(year FROM r.start_date) = _year
  )
  SELECT
    lt.id,
    lt.name,
    COALESCE(lt.is_paid, true),
    lt.days_per_year,
    COALESCE((SELECT c.days FROM public.leave_carry_forwards c
              WHERE c.employee_id = _employee_id AND c.leave_type_id = lt.id AND c.year = _year), 0),
    COALESCE((SELECT sum(r.days_count) FROM public.leave_requests r
              WHERE r.employee_id = _employee_id AND r.leave_type_id = lt.id AND r.status = 'approved'
                AND extract(year FROM r.start_date) = _year), 0)::int,
    COALESCE((SELECT sum(r.days_count) FROM public.leave_requests r
              WHERE r.employee_id = _employee_id AND r.leave_type_id = lt.id AND r.status = 'pending'
                AND extract(year FROM r.start_date) = _year), 0)::int
  FROM public.leave_types lt
  JOIN types t ON t.leave_type_id = lt.id
  ORDER BY lt.name;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.leave_balance(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.leave_balance(uuid, integer) TO authenticated;

-- Days of a paid leave type still free to request in the leave's start year,
-- leaving out one request (the one being changed).
CREATE OR REPLACE FUNCTION public.leave_days_available(_employee_id uuid, _leave_type_id uuid, _year integer, _except_request uuid DEFAULT NULL)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT lt.days_per_year
    + COALESCE((SELECT c.days FROM public.leave_carry_forwards c
                WHERE c.employee_id = _employee_id AND c.leave_type_id = lt.id AND c.year = _year), 0)
    - COALESCE((SELECT sum(r.days_count) FROM public.leave_requests r
                WHERE r.employee_id = _employee_id AND r.leave_type_id = lt.id
                  AND r.status IN ('approved', 'pending')
                  AND extract(year FROM r.start_date) = _year
                  AND r.id IS DISTINCT FROM _except_request), 0)::int
  FROM public.leave_types lt
  WHERE lt.id = _leave_type_id
$$;
REVOKE EXECUTE ON FUNCTION public.leave_days_available(uuid, uuid, integer, uuid) FROM PUBLIC, anon, authenticated;

-- The leave type's limits: most days in one request, and the yearly cap (approved
-- and pending days in the leave's start year count), leaving out one request
-- (the one being changed).
CREATE OR REPLACE FUNCTION public.check_leave_limits(
  _employee_id uuid, _leave_type_id uuid, _start date, _days integer, _except_request uuid DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _type public.leave_types%ROWTYPE;
  _taken integer;
BEGIN
  SELECT * INTO _type FROM public.leave_types WHERE id = _leave_type_id;
  IF NOT FOUND THEN
    RETURN;
  END IF;
  IF _type.max_days_per_request IS NOT NULL AND _days > _type.max_days_per_request THEN
    RAISE EXCEPTION '% can be at most % days in one request (this is %). Split it into separate requests or ask HR.',
      _type.name, _type.max_days_per_request, _days USING ERRCODE = 'P0001';
  END IF;
  IF _type.max_days_per_year IS NOT NULL THEN
    SELECT COALESCE(sum(r.days_count), 0)::int INTO _taken
    FROM public.leave_requests r
    WHERE r.employee_id = _employee_id AND r.leave_type_id = _leave_type_id
      AND r.status IN ('approved', 'pending')
      AND extract(year FROM r.start_date) = extract(year FROM _start)
      AND r.id IS DISTINCT FROM _except_request;
    IF _taken + _days > _type.max_days_per_year THEN
      RAISE EXCEPTION '% is limited to % days a year: % already taken or requested, % left. Ask HR for more.',
        _type.name, _type.max_days_per_year, _taken, GREATEST(_type.max_days_per_year - _taken, 0) USING ERRCODE = 'P0001';
    END IF;
  END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.check_leave_limits(uuid, uuid, date, integer, uuid) FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Yearly carry forward (pg_cron, daily; only inserts what's missing, so HR's
-- adjustments and earlier runs are kept)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.compute_leave_carry_forward(_year integer)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _start integer;
  _n integer;
BEGIN
  SELECT (setting_value ->> 'year')::int INTO _start
  FROM public.organization_settings WHERE setting_key = 'leave_carry_forward_start_year';
  IF _start IS NOT NULL AND _year < _start THEN
    RETURN 0;
  END IF;

  INSERT INTO public.leave_carry_forwards (employee_id, leave_type_id, year, days, computed_days)
  SELECT x.employee_id, x.leave_type_id, _year, x.days, x.days
  FROM (
    SELECT e.id AS employee_id, lt.id AS leave_type_id,
           LEAST(lt.carry_forward_max, GREATEST(0,
             lt.days_per_year
             + COALESCE((SELECT c.days FROM public.leave_carry_forwards c
                         WHERE c.employee_id = e.id AND c.leave_type_id = lt.id AND c.year = _year - 1), 0)
             - COALESCE((SELECT sum(r.days_count) FROM public.leave_requests r
                         WHERE r.employee_id = e.id AND r.leave_type_id = lt.id AND r.status = 'approved'
                           AND extract(year FROM r.start_date) = _year - 1), 0)::int)) AS days
    FROM public.employees e
    JOIN public.employee_leave_eligibility el ON el.employee_id = e.id
    JOIN public.leave_types lt ON lt.id = el.leave_type_id
    WHERE e.status = 'active'
      AND lt.carry_forward_max > 0
      AND (e.hire_date IS NULL OR e.hire_date < make_date(_year, 1, 1))
  ) x
  ON CONFLICT (employee_id, leave_type_id, year) DO NOTHING;
  GET DIAGNOSTICS _n = ROW_COUNT;
  RETURN _n;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.compute_leave_carry_forward(integer) FROM PUBLIC, anon, authenticated;

-- HR sets the days carried into a year for one person, with a reason.
CREATE OR REPLACE FUNCTION public.set_leave_carry_forward(
  _employee_id uuid, _leave_type_id uuid, _year integer, _days integer, _reason text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF public.is_end_user_request() AND NOT public.can('leaves', 'manage') THEN
    RAISE EXCEPTION 'You don''t have permission to adjust leave balances.' USING ERRCODE = '42501';
  END IF;
  IF _days IS NULL OR _days < 0 OR _days > 366 THEN
    RAISE EXCEPTION 'Enter the number of days carried forward (0 or more).' USING ERRCODE = 'P0001';
  END IF;
  IF _reason IS NULL OR btrim(_reason) = '' THEN
    RAISE EXCEPTION 'Add a reason for the adjustment.' USING ERRCODE = 'P0001';
  END IF;
  IF _employee_id = public.get_my_employee_id() AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'You can''t adjust your own leave balance.' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.leave_carry_forwards (employee_id, leave_type_id, year, days, adjusted_by, adjusted_at, adjust_reason)
  VALUES (_employee_id, _leave_type_id, _year, _days, auth.uid(), now(), left(btrim(_reason), 500))
  ON CONFLICT (employee_id, leave_type_id, year) DO UPDATE
    SET days = EXCLUDED.days, adjusted_by = EXCLUDED.adjusted_by,
        adjusted_at = EXCLUDED.adjusted_at, adjust_reason = EXCLUDED.adjust_reason;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.set_leave_carry_forward(uuid, uuid, integer, integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_leave_carry_forward(uuid, uuid, integer, integer, text) TO authenticated;

-- ---------------------------------------------------------------------------
-- Requests: the database counts the days, checks the balance, and only lets
-- end users move a request from pending to approved or rejected directly.
-- Anything after approval goes through the functions below.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_leave_request()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _manage boolean;
  _paid boolean;
  _available integer;
BEGIN
  IF NOT public.is_end_user_request() THEN
    RETURN NEW;
  END IF;
  _manage := public.can('leaves', 'manage');

  IF TG_OP = 'INSERT' THEN
    IF NEW.end_date < NEW.start_date THEN
      RAISE EXCEPTION 'The leave ends before it starts.' USING ERRCODE = 'P0001';
    END IF;
    NEW.days_count := public.leave_working_days(NEW.start_date, NEW.end_date);
    IF NEW.days_count < 1 THEN
      RAISE EXCEPTION 'These dates have no working days (weekends and holidays aren''t counted).' USING ERRCODE = 'P0001';
    END IF;
    IF _manage THEN
      RETURN NEW;
    END IF;

    NEW.status := 'pending';
    NEW.reviewed_by := NULL;
    NEW.reviewed_at := NULL;
    NEW.review_notes := NULL;

    PERFORM public.check_leave_limits(NEW.employee_id, NEW.leave_type_id, NEW.start_date, NEW.days_count);

    SELECT COALESCE(is_paid, true) INTO _paid FROM public.leave_types WHERE id = NEW.leave_type_id;
    IF _paid THEN
      _available := public.leave_days_available(NEW.employee_id, NEW.leave_type_id,
                                                extract(year FROM NEW.start_date)::int);
      IF NEW.days_count > COALESCE(_available, 0) THEN
        RAISE EXCEPTION 'Not enough leave left: % requested, % available (pending requests count).',
          NEW.days_count, GREATEST(COALESCE(_available, 0), 0) USING ERRCODE = 'P0001';
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  IF _manage THEN
    RETURN NEW;
  END IF;

  -- UPDATE by a manager: decide on a pending request, don't rewrite it
  IF public.changed_outside(to_jsonb(OLD), to_jsonb(NEW),
       ARRAY['status', 'reviewed_by', 'reviewed_at', 'review_notes', 'updated_at']) THEN
    RAISE EXCEPTION 'Managers can only approve or reject leave requests.' USING ERRCODE = '42501';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF OLD.status <> 'pending' OR NEW.status NOT IN ('approved', 'rejected') THEN
      RAISE EXCEPTION 'Use Cancel leave or Change dates for a leave that''s already been decided.' USING ERRCODE = '42501';
    END IF;
    NEW.reviewed_by := public.get_my_employee_id();
    NEW.reviewed_at := now();
  END IF;
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- Changes after submission
-- ---------------------------------------------------------------------------
CREATE TABLE public.leave_request_changes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  leave_request_id uuid NOT NULL REFERENCES public.leave_requests(id) ON DELETE CASCADE,
  action text NOT NULL CHECK (action IN ('withdrawn', 'cancelled', 'dates_changed')),
  old_start_date date NOT NULL,
  old_end_date date NOT NULL,
  old_days integer NOT NULL,
  new_start_date date,
  new_end_date date,
  new_days integer,
  reason text CHECK (reason IS NULL OR length(reason) <= 1000),
  changed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX leave_request_changes_request_idx ON public.leave_request_changes (leave_request_id, created_at DESC);

ALTER TABLE public.leave_request_changes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Deny blocked users" ON public.leave_request_changes AS RESTRICTIVE FOR ALL TO authenticated
  USING (public.is_not_blocked()) WITH CHECK (public.is_not_blocked());
CREATE POLICY "View leave request changes" ON public.leave_request_changes FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.leave_requests r
    WHERE r.id = leave_request_id
      AND (r.employee_id = public.get_my_employee_id()
           OR public.is_manager_of(r.employee_id)
           OR public.can('leaves', 'view'))
  ));

-- Who may change someone's decided leave: their manager or leaves:manage,
-- never on their own leave.
CREATE OR REPLACE FUNCTION public.require_leave_changer(_employee_id uuid)
RETURNS void
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_end_user_request() THEN
    RETURN;
  END IF;
  IF _employee_id = public.get_my_employee_id() THEN
    RAISE EXCEPTION 'You can''t cancel or change your own approved leave. Ask your manager or HR.' USING ERRCODE = '42501';
  END IF;
  IF NOT public.can('leaves', 'manage') AND NOT public.is_manager_of(_employee_id) THEN
    RAISE EXCEPTION 'Only the person''s manager or HR can change an approved leave.' USING ERRCODE = '42501';
  END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.require_leave_changer(uuid) FROM PUBLIC, anon, authenticated;

-- The employee withdraws their own pending request; their manager is told.
CREATE OR REPLACE FUNCTION public.withdraw_leave_request(_request_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _r public.leave_requests%ROWTYPE;
  _manager uuid;
  _name text;
BEGIN
  SELECT * INTO _r FROM public.leave_requests WHERE id = _request_id FOR UPDATE;
  IF NOT FOUND OR (public.is_end_user_request() AND _r.employee_id IS DISTINCT FROM public.get_my_employee_id()) THEN
    RAISE EXCEPTION 'Leave request not found.' USING ERRCODE = 'P0002';
  END IF;
  IF _r.status <> 'pending' THEN
    RAISE EXCEPTION 'Only a pending request can be withdrawn. Ask your manager or HR to cancel an approved leave.' USING ERRCODE = 'P0001';
  END IF;

  PERFORM set_config('peoplo.system_action', 'on', true);
  UPDATE public.leave_requests SET status = 'cancelled', updated_at = now() WHERE id = _request_id;
  PERFORM set_config('peoplo.system_action', 'off', true);

  INSERT INTO public.leave_request_changes (leave_request_id, action, old_start_date, old_end_date, old_days)
  VALUES (_request_id, 'withdrawn', _r.start_date, _r.end_date, _r.days_count);

  SELECT m.user_id, e.first_name || ' ' || e.last_name INTO _manager, _name
  FROM public.employees e LEFT JOIN public.employees m ON m.id = e.manager_id
  WHERE e.id = _r.employee_id;
  IF _manager IS NOT NULL THEN
    PERFORM public.notify_users(ARRAY[_manager], 'Leave request withdrawn',
      format('%s withdrew their leave request for %s to %s.', _name,
             to_char(_r.start_date, 'Mon DD'), to_char(_r.end_date, 'Mon DD, YYYY')),
      'info', '/leaves');
  END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.withdraw_leave_request(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.withdraw_leave_request(uuid) TO authenticated;

-- A manager or HR cancels an approved leave (past ones too); the days go back
-- to the balance and the employee is told in the app (the app also emails).
CREATE OR REPLACE FUNCTION public.cancel_leave_request(_request_id uuid, _reason text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _r public.leave_requests%ROWTYPE;
  _user uuid;
BEGIN
  SELECT * INTO _r FROM public.leave_requests WHERE id = _request_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Leave request not found.' USING ERRCODE = 'P0002';
  END IF;
  PERFORM public.require_leave_changer(_r.employee_id);
  IF _r.status <> 'approved' THEN
    RAISE EXCEPTION 'Only an approved leave can be cancelled here.' USING ERRCODE = 'P0001';
  END IF;
  IF _reason IS NULL OR btrim(_reason) = '' THEN
    RAISE EXCEPTION 'Add a reason for cancelling.' USING ERRCODE = 'P0001';
  END IF;

  PERFORM set_config('peoplo.system_action', 'on', true);
  UPDATE public.leave_requests SET status = 'cancelled', updated_at = now() WHERE id = _request_id;
  PERFORM set_config('peoplo.system_action', 'off', true);

  INSERT INTO public.leave_request_changes (leave_request_id, action, old_start_date, old_end_date, old_days, reason)
  VALUES (_request_id, 'cancelled', _r.start_date, _r.end_date, _r.days_count, left(btrim(_reason), 1000));

  SELECT user_id INTO _user FROM public.employees WHERE id = _r.employee_id;
  IF _user IS NOT NULL THEN
    PERFORM public.notify_users(ARRAY[_user], 'Leave cancelled',
      format('Your leave for %s to %s was cancelled: %s', to_char(_r.start_date, 'Mon DD'),
             to_char(_r.end_date, 'Mon DD, YYYY'), btrim(_reason)),
      'warning', '/leaves');
  END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.cancel_leave_request(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_leave_request(uuid, text) TO authenticated;

-- A manager or HR moves or shortens an approved leave. It stays approved; the
-- days are counted again and (for managers) checked against the balance.
CREATE OR REPLACE FUNCTION public.change_leave_dates(_request_id uuid, _start date, _end date, _reason text)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _r public.leave_requests%ROWTYPE;
  _days integer;
  _paid boolean;
  _available integer;
  _user uuid;
BEGIN
  SELECT * INTO _r FROM public.leave_requests WHERE id = _request_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Leave request not found.' USING ERRCODE = 'P0002';
  END IF;
  PERFORM public.require_leave_changer(_r.employee_id);
  IF _r.status <> 'approved' THEN
    RAISE EXCEPTION 'Only an approved leave can be changed here.' USING ERRCODE = 'P0001';
  END IF;
  IF _reason IS NULL OR btrim(_reason) = '' THEN
    RAISE EXCEPTION 'Add a reason for the change.' USING ERRCODE = 'P0001';
  END IF;
  IF _start IS NULL OR _end IS NULL OR _end < _start THEN
    RAISE EXCEPTION 'Choose a start and end date (the end can''t be before the start).' USING ERRCODE = 'P0001';
  END IF;
  IF _start = _r.start_date AND _end = _r.end_date THEN
    RAISE EXCEPTION 'The dates haven''t changed.' USING ERRCODE = 'P0001';
  END IF;

  _days := public.leave_working_days(_start, _end);
  IF _days < 1 THEN
    RAISE EXCEPTION 'These dates have no working days (weekends and holidays aren''t counted).' USING ERRCODE = 'P0001';
  END IF;

  IF public.is_end_user_request() AND NOT public.can('leaves', 'manage') THEN
    PERFORM public.check_leave_limits(_r.employee_id, _r.leave_type_id, _start, _days, _request_id);
  END IF;

  SELECT COALESCE(is_paid, true) INTO _paid FROM public.leave_types WHERE id = _r.leave_type_id;
  IF _paid AND public.is_end_user_request() AND NOT public.can('leaves', 'manage') THEN
    _available := public.leave_days_available(_r.employee_id, _r.leave_type_id,
                                              extract(year FROM _start)::int, _request_id);
    IF _days > COALESCE(_available, 0) THEN
      RAISE EXCEPTION 'Not enough leave left: % days needed, % available.', _days,
        GREATEST(COALESCE(_available, 0), 0) USING ERRCODE = 'P0001';
    END IF;
  END IF;

  PERFORM set_config('peoplo.system_action', 'on', true);
  UPDATE public.leave_requests
  SET start_date = _start, end_date = _end, days_count = _days, updated_at = now()
  WHERE id = _request_id;
  PERFORM set_config('peoplo.system_action', 'off', true);

  INSERT INTO public.leave_request_changes
    (leave_request_id, action, old_start_date, old_end_date, old_days, new_start_date, new_end_date, new_days, reason)
  VALUES (_request_id, 'dates_changed', _r.start_date, _r.end_date, _r.days_count, _start, _end, _days,
          left(btrim(_reason), 1000));

  SELECT user_id INTO _user FROM public.employees WHERE id = _r.employee_id;
  IF _user IS NOT NULL THEN
    PERFORM public.notify_users(ARRAY[_user], 'Leave dates changed',
      format('Your leave is now %s to %s (%s day%s): %s', to_char(_start, 'Mon DD'),
             to_char(_end, 'Mon DD, YYYY'), _days, CASE WHEN _days = 1 THEN '' ELSE 's' END, btrim(_reason)),
      'info', '/leaves');
  END IF;
  RETURN _days;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.change_leave_dates(uuid, date, date, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.change_leave_dates(uuid, date, date, text) TO authenticated;

-- ---------------------------------------------------------------------------
-- Company-wide dashboard data (everyone who works here sees these)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.company_leave_calendar(_from date, _to date)
RETURNS TABLE (
  leave_request_id uuid,
  employee_id uuid,
  employee_name text,
  avatar_url text,
  department text,
  leave_type text,
  start_date date,
  end_date date,
  days_count integer
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF public.is_end_user_request() AND NOT public.is_active_member() THEN
    RAISE EXCEPTION 'Not available.' USING ERRCODE = '42501';
  END IF;
  IF _from IS NULL OR _to IS NULL OR _to < _from OR _to - _from > 120 THEN
    RAISE EXCEPTION 'Choose a range of up to 120 days.' USING ERRCODE = 'P0001';
  END IF;

  RETURN QUERY
  SELECT r.id, e.id, e.first_name || ' ' || e.last_name, e.avatar_url, d.name, lt.name,
         r.start_date, r.end_date, r.days_count
  FROM public.leave_requests r
  JOIN public.employees e ON e.id = r.employee_id
  JOIN public.leave_types lt ON lt.id = r.leave_type_id
  LEFT JOIN public.departments d ON d.id = e.department_id
  WHERE r.status = 'approved'
    AND r.start_date <= _to AND r.end_date >= _from
    AND e.status <> 'offboarded'
  ORDER BY r.start_date, e.first_name, e.last_name;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.company_leave_calendar(date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.company_leave_calendar(date, date) TO authenticated;

-- Birthdays (day and month only) and work anniversaries of active employees
-- falling in a range. Feb 29 birthdays fall on Feb 28 in other years.
CREATE OR REPLACE FUNCTION public.upcoming_celebrations(_from date, _to date)
RETURNS TABLE (
  employee_id uuid,
  employee_name text,
  avatar_url text,
  kind text,
  celebration_date date,
  years integer
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF public.is_end_user_request() AND NOT public.is_active_member() THEN
    RAISE EXCEPTION 'Not available.' USING ERRCODE = '42501';
  END IF;
  IF _from IS NULL OR _to IS NULL OR _to < _from OR _to - _from > 120 THEN
    RAISE EXCEPTION 'Choose a range of up to 120 days.' USING ERRCODE = 'P0001';
  END IF;

  RETURN QUERY
  WITH yrs AS (
    SELECT generate_series(extract(year FROM _from)::int, extract(year FROM _to)::int) AS y
  ),
  people AS (
    SELECT e.id, e.first_name || ' ' || e.last_name AS name, e.avatar_url, e.date_of_birth, e.hire_date
    FROM public.employees e
    WHERE e.status = 'active'
  ),
  occ AS (
    SELECT p.id, p.name, p.avatar_url, 'birthday'::text AS kind,
           make_date(yrs.y, extract(month FROM p.date_of_birth)::int,
             LEAST(extract(day FROM p.date_of_birth)::int,
                   extract(day FROM (make_date(yrs.y, extract(month FROM p.date_of_birth)::int, 1)
                                     + interval '1 month - 1 day'))::int)) AS d,
           NULL::int AS years
    FROM people p CROSS JOIN yrs
    WHERE p.date_of_birth IS NOT NULL
    UNION ALL
    SELECT p.id, p.name, p.avatar_url, 'anniversary',
           make_date(yrs.y, extract(month FROM p.hire_date)::int,
             LEAST(extract(day FROM p.hire_date)::int,
                   extract(day FROM (make_date(yrs.y, extract(month FROM p.hire_date)::int, 1)
                                     + interval '1 month - 1 day'))::int)),
           yrs.y - extract(year FROM p.hire_date)::int
    FROM people p CROSS JOIN yrs
    WHERE p.hire_date IS NOT NULL AND yrs.y > extract(year FROM p.hire_date)::int
  )
  SELECT occ.id, occ.name, occ.avatar_url, occ.kind, occ.d, occ.years
  FROM occ
  WHERE occ.d BETWEEN _from AND _to
  ORDER BY occ.d, occ.kind, occ.name;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.upcoming_celebrations(date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.upcoming_celebrations(date, date) TO authenticated;
