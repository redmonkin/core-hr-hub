# Changelog

All notable changes to Peoplo are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/). Releases up to v1.1.1 are described on [GitHub Releases](https://github.com/redmonkin/core-hr-hub/releases).

When you update a self-hosted copy, read the **Upgrade notes** of every version since yours: they list new migrations, secrets and settings. The steps are in [Updating to a new version](docs/self-hosting.md#updating-to-a-new-version).

## [Unreleased]

### Fixed

- **Invitations can't be claimed by editing a profile email**: when HR invites someone, the invite function used to find an existing account by the email on its profile, which the account holder can edit. Someone could copy a pending hire's email into their own profile and have the hire's record linked to their account. It now matches only on the account's sign-in email. Redeploy `invite-employee`.
- **Push notifications go only to browser push services**: subscriptions are saved by users themselves, so `send-push-notification` could be made to send a request to any address. It now contacts only HTTPS endpoints of known push services (Google, Mozilla, Apple, Microsoft), and it removes failed subscriptions by their own id instead of by endpoint, which could also remove other people's. Redeploy `send-push-notification`.
- **Edge functions use zod 4.6.7** (`invite-employee`, `offboarding-email`, `salary-revisions`), for the same memory-exhaustion fix as the app. Redeploy those three.
- **Security updates for dependencies**: Vite 6.4.6, Vitest 5.1.2 and zod 4.6.7, plus patched cross-spawn, DOMPurify, semver, terser and typescript-eslint. This clears all 4 critical and both high `npm audit` findings (23 down to 6 moderate, which are build-time only: the PWA service-worker generator and the Tailwind typography plugin).
- **Weekly calendar email reached only some people**: it sent one request per person all at once, and the email service refused most of them for going too fast (on 7 December only 10 of 38 were sent). It now sends through the email service's batch endpoint (up to 100 emails per request), waits and retries when told to slow down, and logs anyone it couldn't email, with the reason. Redeploy `event-notification`.

### Tax documents (Form 16) from Payroll

- **Payroll → Tax documents**: people who manage payroll can now upload Form 16 and other tax documents (12BB, 26AS, investment proofs, tax statements), even without access to employee records. Pick the financial year (April to March, defaulting to the one that just ended) and the document type, and see who has one and who doesn't, including people who have left.
- **Bulk upload**: select many files at once; each is matched to an employee by the employee ID in its file name (e.g. `Form16_RM-012.pdf`). Review and correct the matches before uploading.
- **History**: uploading a new file for the same person, type and year replaces it but keeps the old one under "Earlier versions". Removing a wrong upload brings back the previous file.
- **Employees** see their tax documents grouped by financial year in Profile → Documents and get a notification when one is added or updated.
- Payroll access covers tax documents only; other employee documents still need employee or onboarding access.

### Upgrade notes (tax documents)

- Apply `20261202100000_tax_documents.sql`. Existing tax documents keep working and show under "Other" until re-uploaded with a year.

### Excel exports with charts

- **Reports overview**: each chart (headcount, employee growth, departments, leave, payroll) has an **Excel** button, and **Download {year} (Excel)** puts all of them in one workbook. For each chart there's a chart sheet (the numbers the chart plots, with an editable Excel chart) and a data sheet with the records behind it: who joined or left, everyone employed in the year, active employees by department, every approved leave. Payroll is exported as department totals per month only, never individual salaries.
- **Every report tab** (attendance, payroll summary, leave balances, asset inventory, employee report) now has **Export Excel** next to Export PDF, with the same tables, real numbers and dates you can sort and filter, and charts where there's a summary (payroll by department, leave used and left, assets by status and category). The payroll summary Excel has department totals only; the PDF still lists each employee.
- **Departments**: the employee count now leaves out people who have left, and the page no longer shows blank counts until you refresh.

### Leave: carry forward, changes after approval, and the calendar for everyone

- **Carry forward**: each leave type has a "Carry forward up to" setting (Annual Leave: 5 days). On 1 January, unused days up to that limit roll into the new year and last the whole year. Balances show "includes 5 carried from 2026". HR can adjust anyone's carried days, with a reason, from the leave balance report.
- **Withdraw a pending request**: employees can withdraw their own request before it's decided, from Leaves or their profile. Their manager is told.
- **Cancel or change approved leave**: the person's manager or HR can cancel an approved leave (past ones too) or change its dates, with a reason the employee sees. The days go back to the balance or are counted again, and the employee is notified in the app and by email. Nobody can do this on their own leave.
- **Balances are enforced**: requests waiting for approval now count against the balance, and the database counts the days (weekends and holidays excluded, multi-day holidays included) and refuses paid leave beyond what's left. Balances follow the year the leave starts in, so leave requested for January uses next year's allowance.
- **Unpaid leave warning**: choosing Unpaid Leave while paid leave is left shows what's still available, with a one-tap switch.
- **Leave limits**: each leave type can have "Most days in one request" and "Most days a year" (Settings → Leave types). Annual Leave starts at 10 days per request and Unpaid Leave at 15 days a year (approved and pending). The request form shows what's left and explains a refusal. The database enforces both limits, and so does changing the dates of approved leave. People with leave management access can still record leave beyond them.
- **Dashboard for everyone**: Who's out today, Upcoming celebrations and the Team calendar now show the whole company to every employee (birthdays show the day, never the year). The team calendar moved under Recent activity.
- **Status today**: shows the leave type, holiday or company event name (e.g. "Team offsite"), and uses your local date instead of UTC, so it no longer shows yesterday's status before 5:30 am IST.
- **Weekly calendar email**: goes out on Monday at 09:00 IST and covers the following week (Monday to Sunday) instead of the current one. It now lists who's on leave and birthdays and work anniversaries as well as holidays and events.

### Upgrade notes (leave)

- Apply `20261201100000_leave_carry_forward_and_changes.sql`. The first carry forward is into the year after you apply it, so earlier years aren't carried.
- Deploy the `leave-status-notification` and `event-notification` functions.
- Scheduled jobs ([Part 6](docs/self-hosting.md#part-6-scheduled-jobs)): move `weekly-event-notifications` to `30 3 * * 1`, and add the daily `leave-carry-forward` job.

### Security and dependencies

- Updated the app's libraries (Radix UI, Supabase client, React Query, React Router, jsPDF and others) and their sub-dependencies. This fixes a critical jsPDF issue in PDF generation and known issues in DOMPurify, PostCSS and React Router.
### Assets: repairs, damage, loss and retirement

- **New statuses**: In repair (was Maintenance), Damaged, Lost and Retired, each set from the asset's menu with a reason. Lost and retired assets are taken off whoever had them.
- **Repairs**: Send for repair records the problem, vendor, expected return date and estimated cost; Back from repair records the actual cost and whether it was repaired (it goes back to whoever had it) or is beyond repair (marked damaged).
- **Employees report problems** with their own assets from Profile → Assets. Asset managers are notified and see them under Assets → Problems reported, where they can send the asset for repair, resolve or dismiss; the employee is told the outcome.
- **History**: every change is recorded (who, when, what and why), shown as a timeline with costs.
- **Table view** with code, status, holder, cost, repair spend and warranty (expiring soon highlighted), alongside the cards. Status tiles filter the list; retired assets are hidden unless you ask for them. Warranty end date can be recorded.
- **Reports**: repair spend this year and in total, a repairs list with costs, and the new statuses.

### Upgrade notes (assets)

- Apply `20261021100100_asset_lifecycle.sql` with the website update: it renames the Maintenance status to In repair.

### Reimbursements, payroll lock, leave report and profile

- **Approve, reject or mark paid in bulk**: tick claims in Reimbursements → Pending or Approved (or "Select all") and act on them together. A bar shows how many are selected and the total amount, and the confirmation lists every claim. Each employee still gets their own email, and you can't select your own claim.
- **Leave balance report redesigned**: one column per leave type showing days used out of the allowance ("3 / 12"), days left, a usage bar (amber past 60%, red past 90%) and leave pending approval. It follows each person's leave eligibility, has search, department filter and sorting (most used, least left), and summary tiles. The PDF uses the same layout.
- **Payroll is locked once processed**: a processed or paid record can't be edited or deleted (enforced in the database). Revert it to pending to correct it, then process it again.
- **Profile**: the work schedule is now read-only and set by HR (saving a changed schedule used to fail), with "Contact HR" hints on name and schedule, and a new **Bank details** card showing bank name, account number (masked, tap to show) and IFSC.

### Upgrade notes (payroll lock)

- Apply `20261021100000_payroll_lock.sql`.

### Salary revisions (appraisals)

- **Revise salary** from Payroll → Salary structure or Employees → Edit → Salary: type (annual appraisal, promotion, market correction, adjustment, other), effective date, reason, an optional linked performance review, and the new components. A quick "increase every earning by %" fills them in; old vs new and the % change are shown before saving.
- **Takes effect on its date**: future revisions wait as *Scheduled* and are applied automatically; a revision part-way through a month that hasn't been run is prorated; a **backdated** revision adds **arrears** to the next payroll, shown on the payslip as "Salary Revision Arrears".
- **Payslips keep the salary they were generated with**, so a revision never changes an old payslip.
- **Rules**: only people with payroll manage access can revise; nobody revises (or cancels a revision of) their own salary except admins, and it's recorded with their name. Revisions can't be edited, only cancelled and redone.
- **Optional approval** (Settings → Payroll, off by default, admins only): revisions then wait for another payroll admin; nobody approves a revision they proposed or one to their own salary. Revisions waiting for approval are listed on the Payroll page. Setting up someone's first salary doesn't need approval.
- **Revision letter** (PDF) and an **email** to the employee when the revision is applied (can be unticked), plus a **Compensation** card in Profile → Payslips with the current salary, upcoming and past revisions and their letters.
- Salary structures are no longer edited directly: the Edit button became **Revise salary**, which also shows the history.

### Upgrade notes (salary revisions)

- Apply `20261011100000_salary_revisions.sql`, deploy `salary-revisions` and redeploy `generate-monthly-payroll`, and schedule `salary-revisions-daily` (see the self-hosting guide). Deploy the website at the same time: the old Edit salary form is blocked by the new rules.

### Onboarding, simplified

- **One step to add and invite**: adding an employee in Onboarding creates their record and emails them an invitation to set up their account. The separate "invite to self-onboard" flow, the employee-submitted onboarding request and the Requests tab are gone.
- **Pending shows who hasn't joined yet**: each new hire's invitation state (sent, link expired, not sent, cancelled) with **Resend** and **Cancel invitation**, plus who joined in the last 30 days.
- **Joining is automatic**: when the new hire opens the link and chooses a password (a new welcome screen), their invitation is accepted, their record becomes active, leave balances are created, and whoever invited them is notified. "Mark as joined" is still available for people who won't use the app.
- **Invite anyone without an account** from their row in Employees.
- The Add employee form no longer asks for a base salary; set pay in **Employees → Edit → Salary**, which covers the full structure (allowances and deductions).
- **One invitation email**, with a working link: previously Supabase's email and ours were both sent, and the second made the first link invalid. Resending to someone who never set up their account now works.
- The daily onboarding reminder only tells HR about new hires whose link expired or who were never invited, instead of emailing every pending hire a link they couldn't use.

### Upgrade notes (onboarding)

- Apply `20261006100000_onboarding_invites.sql` and redeploy `invite-employee` and `onboarding-reminders`. The `onboarding-request-notification` function is no longer used and can be deleted from your project.

### Offboarding emails

- **Department-wise offboarding checklist** (IT, HR, Finance, Facilities/Admin), edited from Onboarding → Leaving → **Edit checklist**.
- When HR starts an offboarding or approves a resignation, they **pick who gets the checklist email**: anyone in the team (the reporting manager and department managers are suggested) and outside addresses such as it@company.com, with an optional note and a **preview**. Replies go to the HR person who sent it. A **reminder** goes to the same people on the last working day, and the email can be resent from the Leaving tab.
- **Resignations are emailed** to HR and the reporting manager, with a confirmation to the employee; approvals (with the confirmed last day) and declines are emailed to the employee.
- The in-app tick-box checklist is replaced by the emailed checklist; teams confirm by replying to the email.

### Upgrade notes (offboarding emails)

- Apply `20261009100000_offboarding_emails.sql`, deploy `offboarding-email` and `offboarding-reminders`, and schedule the reminder (see the self-hosting guide).


- **Start offboarding** from an employee's row in Employees: reason, notice date and last working day. They stay active through their notice period and show as "Leaving <date>".
- **Resignations**: employees can resign from their profile with a proposed last day; HR approves (confirming the date) or declines with a note. Employees can withdraw until it's approved.
- **Leaving tab** in Onboarding: resignations to review, everyone leaving with a checklist (each assigned asset to return, which ticks itself when the asset is returned, plus reimbursements, leave, final payroll, handover and exit interview, and your own items), and who left in the last 90 days.
- **Automatic on the last day**: the morning after the last working day the person is marked offboarded, their sign-in is blocked and pending leave is cancelled; HR and their manager are notified. HR can also complete it on the day, change the date, or cancel.
- **Payroll** no longer pays people who have left, and prorates the final month to the last working day. Reports count leavers by their last working day.
- Employee **status is now set by the workflows** (joining and offboarding) and shown read-only when editing; the unused **Inactive** status and the bulk "Set as active / inactive" actions are gone.

### Upgrade notes (offboarding)

- Apply `20261008100000_offboarding.sql`, redeploy `generate-monthly-payroll`, and schedule the daily job: `select cron.schedule('process-employee-exits', '30 0 * * *', $$select public.process_employee_exits()$$);`

### Bank details

- Employee bank details now include the **IFSC code** (Employees → Edit → Personal). It's checked for the standard 11-character format and shown on payslips.

### Upgrade notes (bank details)

- Apply `20261007100000_bank_ifsc.sql`.

### Payroll at month end

- Payroll is now generated automatically on the **last day of each month** (previously the 27th).
- Payslip PDFs are dated to the **last day of their pay month** ("Generated on 30 September 2026"), not the day they were downloaded.

### Upgrade notes (payroll)

- Reschedule the payroll job: `select cron.schedule('monthly-payroll-generation', '0 9 $ * *', ...)` with the same command as before (see [Scheduled jobs](docs/self-hosting.md)). Scheduling a job with an existing name replaces it.

### License

- Peoplo is now licensed under the **AGPL-3.0** (previously MIT). Versions released before this change remain available under MIT. The app shows a **Source code** link, configurable with `VITE_REPO_URL`.

### Features

- **Permissions per module**: roles set default view/manage access for each module (employees, onboarding, attendance, leaves, reimbursements, performance, assets, payroll, calendar, settings), and admins can give one person extra access from **Settings → Users & access**.
- **Invite-only accounts**: nobody can sign up without an invitation. Invitations are managed from **Onboarding**, can be revoked or extended, and can be limited to approved email domains.
- **Payroll**: choose the month when generating payroll; mid-month joiners are prorated. Payslip PDFs follow a standard salary-slip layout. The Payroll page has a pay-period picker that opens on the latest month with records.
- **Colleague directory** for employees, showing only safe fields.
- **New landing and features pages** presenting Peoplo as open source, with recreated 3D product previews instead of screenshots, and a self-hosting guide.

### Fixes

- Onboarding's Pending tab was always empty; the employee details dialog didn't show the manager.
- Editing an asset erased its purchase date and vendor.
- Payroll summary cards ignored the selected month; the salary form lost focus on every keystroke.
- Processed-leave filters, sorting and export didn't work; leave dates could shift by a day in some time zones.
- Reports: payroll axis in ₹, consistent headcount figures, whole-number axes.
- Calendar counts and highlights, team calendar date range, dashboard "status today" on non-working days.
- Notification delivery, and links in emails now use the configured app address.
- Mobile: every page fits a phone screen, tables become cards, dialogs keep their buttons visible, the menu closes on navigation, and pinch-zoom works again. Text contrast and screen-reader labels throughout.

### Security

- Every table's access rules were rebuilt on the module permissions and enforced with row-level security, plus a restrictive policy that locks out blocked users.
- Triggers guard sensitive changes: leave and reimbursement requests always start as pending and only the right approver can decide them; attendance can't be backdated or edited after clock-out; ratings can only be set by their owner; review acknowledgements and onboarding documents are checked.
- Bank details moved from `employees` into a separate `employee_bank_details` table, readable only by the employee and people with payroll or employee-management access.
- Storage policies follow the module permissions.
- Edge functions verify the caller and their permissions, load data from the database instead of trusting the request, escape all email HTML, and validate invite redirect URLs. Scheduled functions require the `x-cron-secret` header.

### Upgrade notes

- Apply all migrations up to `20261003100300_integrity_guards.sql` with `npx supabase db push`. It moves bank details into a new table and rebuilds every access rule; take a backup first.
- Redeploy **all** edge functions (`npx supabase functions deploy`).
- Set the function secrets `APP_URL` (your site's `https://` address), `RESEND_FROM_EMAIL` and `CRON_SECRET`. Scheduled functions refuse every call until `CRON_SECRET` is set; update your `pg_cron` jobs to send it in an `x-cron-secret` header (see [Scheduled jobs](docs/self-hosting.md#part-6-scheduled-jobs)).
- Existing users keep their roles. Turn off **Allow new users to sign up** in Supabase Auth, and set **Settings → Domain whitelist**.
- Optional: set `VITE_REPO_URL` if you run a modified fork.

[Unreleased]: https://github.com/redmonkin/core-hr-hub/compare/v1.1.1...HEAD
