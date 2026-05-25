alter table generation_channels
  add column text_to_image_url varchar(1024) null after display_name,
  add column image_edit_url varchar(1024) null after text_to_image_url;

update generation_channels
set
  text_to_image_url = case
    when base_url is null or base_url = '' then null
    when base_url like '%/v1/images/generations' then base_url
    else concat(trim(trailing '/' from base_url), '/v1/images/generations')
  end,
  image_edit_url = case
    when base_url is null or base_url = '' then null
    when base_url like '%/v1/images/edits' then base_url
    else concat(trim(trailing '/' from base_url), '/v1/images/edits')
  end;

alter table generation_channels
  drop column provider,
  drop column base_url;
