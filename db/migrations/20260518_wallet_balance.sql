alter table profiles
  drop check profiles_credit_balance_nonnegative;

alter table profiles
  change column credit_balance balance_cents int not null default 0;

alter table profiles
  add constraint profiles_balance_cents_nonnegative check (balance_cents >= 0);

alter table generation_models
  drop check generation_models_credit_cost_positive;

alter table generation_models
  change column credit_cost price_cents int not null;

alter table generation_models
  add constraint generation_models_price_cents_positive check (price_cents > 0);

alter table generation_jobs
  drop check generation_jobs_estimated_credits_positive;

alter table generation_jobs
  change column estimated_credits estimated_cost_cents int not null;

alter table generation_jobs
  add constraint generation_jobs_estimated_cost_cents_positive check (estimated_cost_cents > 0);

rename table credit_ledger to wallet_ledger;

alter table wallet_ledger
  change column delta amount_cents int not null,
  change column balance_after balance_after_cents int not null;

update profiles set balance_cents = balance_cents * 100;
update generation_models set price_cents = price_cents * 100;
update generation_jobs set estimated_cost_cents = estimated_cost_cents * 100;
update wallet_ledger
set
  amount_cents = amount_cents * 100,
  balance_after_cents = balance_after_cents * 100;

update wallet_ledger
set reason = replace(reason, '积分', '余额')
where reason like '%积分%';

update admin_audit_log
set
  action = 'adjust_balance',
  metadata = json_object(
    'delta_cents',
    cast(json_unquote(json_extract(metadata, '$.delta')) as signed) * 100,
    'reason',
    replace(json_unquote(json_extract(metadata, '$.reason')), '积分', '余额'),
    'balance_after_cents',
    cast(json_unquote(json_extract(metadata, '$.balance_after')) as signed) * 100
  )
where action = 'adjust_credits';
