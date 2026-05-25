alter table generation_models
  add column pricing json null after price_cents,
  add column base_url varchar(1024) null after pricing,
  add column api_key varchar(1024) null after base_url;

update generation_models
set pricing = json_object(
  'low', json_object('1K', price_cents, '2K', price_cents * 2, '4K', price_cents * 4),
  'medium', json_object('1K', ceil(price_cents * 1.15), '2K', ceil(price_cents * 2 * 1.15), '4K', ceil(price_cents * 4 * 1.15)),
  'high', json_object('1K', ceil(price_cents * 1.35), '2K', ceil(price_cents * 2 * 1.35), '4K', ceil(price_cents * 4 * 1.35))
)
where pricing is null;

alter table generation_models
  modify pricing json not null;
