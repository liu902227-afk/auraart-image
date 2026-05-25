alter table generation_models
  add column model_type enum('image', 'video') not null default 'image' after api_model_name;

alter table generation_channels
  add column text_to_video_url varchar(1024) null after image_edit_url,
  add column image_to_video_url varchar(1024) null after text_to_video_url;

alter table generation_jobs
  add column media_type enum('image', 'video') not null default 'image' after model_id;

alter table generation_assets
  add column media_type enum('image', 'video') not null default 'image' after mime_type;

update generation_models
set model_type = 'image'
where model_type is null;

update generation_jobs
set media_type = 'image'
where media_type is null;

update generation_assets
set media_type = 'image'
where media_type is null;
