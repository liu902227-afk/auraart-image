create table if not exists generation_channels (
  id varchar(120) primary key,
  display_name varchar(120) not null,
  provider varchar(80) not null,
  base_url varchar(1024),
  api_key varchar(1024),
  is_enabled boolean not null default true,
  created_at datetime(3) not null default current_timestamp(3)
) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci;

insert into generation_channels (id, display_name, provider, base_url, api_key, is_enabled, created_at)
select concat(left(id, 111), '-channel'), concat(display_name, ' 默认渠道'), provider, base_url, api_key, is_enabled, created_at
from generation_models
on duplicate key update
  display_name = values(display_name),
  provider = values(provider),
  base_url = values(base_url),
  api_key = coalesce(generation_channels.api_key, values(api_key)),
  is_enabled = values(is_enabled);

create table if not exists generation_model_channels (
  model_id varchar(80) not null,
  channel_id varchar(120) not null,
  created_at datetime(3) not null default current_timestamp(3),
  primary key (model_id, channel_id),
  constraint generation_model_channels_model_fk foreign key (model_id) references generation_models(id) on delete cascade,
  constraint generation_model_channels_channel_fk foreign key (channel_id) references generation_channels(id) on delete cascade,
  index generation_model_channels_channel_idx (channel_id)
) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci;

insert ignore into generation_model_channels (model_id, channel_id)
select id, concat(left(id, 111), '-channel')
from generation_models;

alter table generation_models
  drop column provider,
  drop column base_url,
  drop column api_key;
