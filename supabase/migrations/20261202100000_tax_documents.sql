-- Tax documents (Form 16 and the like) by financial year, managed from Payroll.
--
--   employee_documents.financial_year   "2025-26" (April to March); required for
--                                       new tax documents
--   employee_documents.superseded_at    set when a newer file of the same type
--                                       and year replaces it; old files are kept
--                                       as history
--   employee_documents.uploaded_by      who uploaded it
--
-- People with payroll:manage upload and remove tax documents (only those types,
-- only under <employee id>/tax/ in storage); payroll:view sees them. Employees
-- see their own and are told when a new one arrives. Everything else about
-- documents stays with employees/onboarding access as before.

CREATE OR REPLACE FUNCTION public.is_tax_document_type(_type text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT _type IN ('form_16', 'form_12bb', 'form_26as', 'investment_proof', 'tax_statement')
$$;

ALTER TABLE public.employee_documents
  ADD COLUMN financial_year text
    CHECK (financial_year IS NULL OR (
      financial_year ~ '^\d{4}-\d{2}$'
      AND right(financial_year, 2)::int = (left(financial_year, 4)::int + 1) % 100
    )),
  ADD COLUMN superseded_at timestamptz,
  ADD COLUMN uploaded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid();

CREATE INDEX employee_documents_tax_idx
  ON public.employee_documents (employee_id, document_type, financial_year)
  WHERE financial_year IS NOT NULL;

-- ---------------------------------------------------------------------------
-- Access for payroll (added to the existing employees/onboarding policies)
-- ---------------------------------------------------------------------------
CREATE POLICY "View tax documents" ON public.employee_documents FOR SELECT TO authenticated
  USING (public.can('payroll', 'view') AND public.is_tax_document_type(document_type));
CREATE POLICY "Add tax documents" ON public.employee_documents FOR INSERT TO authenticated
  WITH CHECK (
    public.can('payroll', 'manage')
    AND public.is_tax_document_type(document_type)
    AND file_url LIKE employee_id::text || '/tax/%'
  );
CREATE POLICY "Delete tax documents" ON public.employee_documents FOR DELETE TO authenticated
  USING (public.can('payroll', 'manage') AND public.is_tax_document_type(document_type));

CREATE POLICY "View tax files" ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'employee-documents'
    AND (storage.foldername(name))[2] = 'tax'
    AND public.can('payroll', 'view')
  );
CREATE POLICY "Upload tax files" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'employee-documents'
    AND (storage.foldername(name))[2] = 'tax'
    AND public.can('payroll', 'manage')
    AND EXISTS (SELECT 1 FROM public.employees e WHERE e.id::text = (storage.foldername(name))[1])
  );
CREATE POLICY "Delete tax files" ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'employee-documents'
    AND (storage.foldername(name))[2] = 'tax'
    AND public.can('payroll', 'manage')
  );

-- ---------------------------------------------------------------------------
-- New tax documents need a year; a newer file replaces (keeps) the older one,
-- and the employee is told.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_tax_document()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF public.is_tax_document_type(NEW.document_type) AND NEW.financial_year IS NULL
     AND public.is_end_user_request() THEN
    RAISE EXCEPTION 'Choose the financial year this tax document is for.' USING ERRCODE = 'P0001';
  END IF;
  IF public.is_end_user_request() THEN
    NEW.superseded_at := NULL;
    NEW.uploaded_by := auth.uid();
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER guard_tax_document
  BEFORE INSERT ON public.employee_documents
  FOR EACH ROW EXECUTE FUNCTION public.guard_tax_document();

CREATE OR REPLACE FUNCTION public.after_tax_document_added()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _user uuid;
  _label text;
  _replaced boolean;
BEGIN
  IF NOT public.is_tax_document_type(NEW.document_type) OR NEW.financial_year IS NULL THEN
    RETURN NEW;
  END IF;

  UPDATE public.employee_documents
  SET superseded_at = now()
  WHERE employee_id = NEW.employee_id
    AND document_type = NEW.document_type
    AND financial_year = NEW.financial_year
    AND id <> NEW.id
    AND superseded_at IS NULL;
  _replaced := FOUND;

  SELECT user_id INTO _user FROM public.employees WHERE id = NEW.employee_id;
  IF _user IS NOT NULL THEN
    _label := CASE NEW.document_type
      WHEN 'form_16' THEN 'Form 16'
      WHEN 'form_12bb' THEN 'Form 12BB'
      WHEN 'form_26as' THEN 'Form 26AS'
      WHEN 'investment_proof' THEN 'Investment proof'
      ELSE 'Tax statement'
    END;
    PERFORM public.notify_users(ARRAY[_user],
      format('%s for FY %s %s', _label, NEW.financial_year, CASE WHEN _replaced THEN 'updated' ELSE 'is ready' END),
      format('Your %s for the financial year %s is available to download in your profile.', _label, NEW.financial_year),
      'info', '/profile?tab=documents');
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER after_tax_document_added
  AFTER INSERT ON public.employee_documents
  FOR EACH ROW EXECUTE FUNCTION public.after_tax_document_added();

REVOKE EXECUTE ON FUNCTION public.guard_tax_document() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.after_tax_document_added() FROM PUBLIC, anon, authenticated;

-- Removing the current file (e.g. a wrong upload) brings back the previous one.
CREATE OR REPLACE FUNCTION public.after_tax_document_removed()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF OLD.financial_year IS NULL OR OLD.superseded_at IS NOT NULL THEN
    RETURN OLD;
  END IF;
  UPDATE public.employee_documents
  SET superseded_at = NULL
  WHERE id = (
    SELECT id FROM public.employee_documents
    WHERE employee_id = OLD.employee_id
      AND document_type = OLD.document_type
      AND financial_year = OLD.financial_year
    ORDER BY uploaded_at DESC
    LIMIT 1
  );
  RETURN OLD;
END;
$$;

CREATE TRIGGER after_tax_document_removed
  AFTER DELETE ON public.employee_documents
  FOR EACH ROW EXECUTE FUNCTION public.after_tax_document_removed();

REVOKE EXECUTE ON FUNCTION public.after_tax_document_removed() FROM PUBLIC, anon, authenticated;
