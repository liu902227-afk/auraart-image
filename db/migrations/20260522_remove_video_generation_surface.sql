update generation_models
set model_type = 'image'
where model_type <> 'image';

update generation_channels
set
  text_to_video_url = null,
  image_to_video_url = null
where text_to_video_url is not null
   or image_to_video_url is not null;
