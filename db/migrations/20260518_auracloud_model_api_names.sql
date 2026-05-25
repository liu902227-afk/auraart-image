update generation_models
set api_model_name = 'gpt-image-2-pro'
where id = 'gpt-image-2'
  and api_model_name = 'gpt-image-2';

update generation_models
set display_name = 'Nano Banana Pro',
    api_model_name = 'nano-banana-pro'
where id = 'banana-pro-custom'
  and api_model_name = 'banana-pro-custom';
