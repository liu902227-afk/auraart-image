-- Existing recharge_orders timestamps came from MySQL current_timestamp in the
-- server local timezone. Normalize rows created before the UTC timestamp fix.
update recharge_orders
set created_at = date_sub(created_at, interval 8 hour),
    updated_at = date_sub(updated_at, interval 8 hour),
    paid_at = case
      when paid_at is null then null
      else date_sub(paid_at, interval 8 hour)
    end
where created_at < '2026-05-20 02:15:00';
