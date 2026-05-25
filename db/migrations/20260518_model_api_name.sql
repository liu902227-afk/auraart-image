alter table generation_models
  add column api_model_name varchar(120) null after display_name;

update generation_models
set api_model_name = id
where api_model_name is null or api_model_name = '';

alter table generation_models
  modify api_model_name varchar(120) not null;
