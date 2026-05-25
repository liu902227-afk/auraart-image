alter table generation_models
  add column edit_pricing json null after pricing;

update generation_models
set edit_pricing = pricing
where edit_pricing is null;

alter table generation_models
  modify column edit_pricing json not null;
