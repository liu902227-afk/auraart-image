-- Existing generation_jobs.created_at/updated_at values came from MySQL current_timestamp
-- in the server local timezone, while completed_at values were written by the app in UTC.
-- Normalize affected historical rows so the app's UTC datetime reader displays usage logs correctly.
update generation_jobs
set created_at = date_sub(created_at, interval 8 hour),
    updated_at = date_sub(updated_at, interval 8 hour)
where completed_at is not null
  and timestampdiff(minute, completed_at, created_at) between 420 and 540;

-- Wallet usage logs were affected by the same local-time default.
update wallet_ledger
set created_at = date_sub(created_at, interval 8 hour);
