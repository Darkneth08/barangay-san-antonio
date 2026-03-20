-- Treasury reporting queries for future SQL analytics.
-- These queries assume the reporting_schema.sql tables exist.

-- 1. Monthly collections vs disbursements
SELECT
  DATE_FORMAT(entry_date, '%Y-%m') AS report_month,
  SUM(CASE WHEN section_name = 'collections' THEN amount ELSE 0 END) AS total_collections,
  SUM(CASE WHEN section_name = 'disbursements' THEN amount ELSE 0 END) AS total_disbursements,
  SUM(CASE WHEN section_name = 'collections' THEN amount ELSE 0 END)
    - SUM(CASE WHEN section_name = 'disbursements' THEN amount ELSE 0 END) AS net_balance
FROM treasury_records_report
GROUP BY DATE_FORMAT(entry_date, '%Y-%m')
ORDER BY report_month DESC;

-- 2. Pending approval queue
SELECT
  section_name,
  reference_no,
  title,
  party_name,
  amount,
  entry_date,
  due_date
FROM treasury_records_report
WHERE status_name IN ('draft', 'pending', 'returned')
ORDER BY due_date ASC, entry_date DESC;

-- 3. Overdue treasury items
SELECT
  section_name,
  reference_no,
  title,
  party_name,
  amount,
  due_date,
  status_name
FROM treasury_records_report
WHERE due_date < CURRENT_DATE
  AND status_name IN ('draft', 'pending', 'returned')
ORDER BY due_date ASC;

-- 4. Fund source balance summary
SELECT
  fund_source,
  SUM(CASE WHEN section_name = 'budgets' THEN amount ELSE 0 END) AS allocated_amount,
  SUM(CASE WHEN section_name = 'collections' THEN amount ELSE 0 END) AS collected_amount,
  SUM(CASE WHEN section_name = 'disbursements' THEN amount ELSE 0 END) AS spent_amount,
  SUM(CASE WHEN section_name = 'budgets' THEN amount ELSE 0 END)
    + SUM(CASE WHEN section_name = 'collections' THEN amount ELSE 0 END)
    - SUM(CASE WHEN section_name = 'disbursements' THEN amount ELSE 0 END) AS available_amount
FROM treasury_records_report
GROUP BY fund_source
ORDER BY available_amount DESC;

-- 5. Category utilization
SELECT
  category_name,
  SUM(CASE WHEN section_name = 'budgets' THEN amount ELSE 0 END) AS allocated_amount,
  SUM(CASE WHEN section_name = 'disbursements' THEN amount ELSE 0 END) AS spent_amount
FROM treasury_records_report
GROUP BY category_name
ORDER BY spent_amount DESC;
