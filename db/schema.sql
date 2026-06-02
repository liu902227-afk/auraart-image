create table if not exists profiles (
  id char(36) primary key,
  email varchar(320) not null unique,
  password_hash varchar(255) not null,
  display_name varchar(80),
  role enum('user', 'admin') not null default 'user',
  balance_cents int not null default 0,
  created_at datetime(3) not null default current_timestamp(3),
  updated_at datetime(3) not null default current_timestamp(3) on update current_timestamp(3),
  constraint profiles_balance_cents_nonnegative check (balance_cents >= 0)
) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci;

create table if not exists sessions (
  id char(36) primary key,
  user_id char(36) not null,
  token_hash char(64) not null unique,
  expires_at datetime(3) not null,
  created_at datetime(3) not null default current_timestamp(3),
  constraint sessions_user_fk foreign key (user_id) references profiles(id) on delete cascade,
  index sessions_user_id_idx (user_id),
  index sessions_expires_at_idx (expires_at)
) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci;

create table if not exists generation_models (
  id varchar(80) primary key,
  display_name varchar(120) not null,
  api_model_name varchar(120) not null,
  model_type enum('image', 'video') not null default 'image',
  description text not null,
  price_cents int not null,
  pricing json not null,
  edit_pricing json not null,
  defaults json not null,
  is_enabled boolean not null default true,
  created_at datetime(3) not null default current_timestamp(3),
  constraint generation_models_price_cents_positive check (price_cents > 0)
) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci;

create table if not exists generation_channels (
  id varchar(120) primary key,
  display_name varchar(120) not null,
  text_to_image_url varchar(1024),
  image_edit_url varchar(1024),
  text_to_video_url varchar(1024),
  image_to_video_url varchar(1024),
  api_key varchar(1024),
  is_enabled boolean not null default true,
  created_at datetime(3) not null default current_timestamp(3)
) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci;

create table if not exists generation_model_channels (
  model_id varchar(80) not null,
  channel_id varchar(120) not null,
  created_at datetime(3) not null default current_timestamp(3),
  primary key (model_id, channel_id),
  constraint generation_model_channels_model_fk foreign key (model_id) references generation_models(id) on delete cascade,
  constraint generation_model_channels_channel_fk foreign key (channel_id) references generation_channels(id) on delete cascade,
  index generation_model_channels_channel_idx (channel_id)
) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci;

create table if not exists generation_jobs (
  id char(36) primary key,
  user_id char(36) not null,
  model_id varchar(80) not null,
  media_type enum('image', 'video') not null default 'image',
  prompt text not null,
  params json not null,
  status enum('queued', 'running', 'succeeded', 'failed') not null default 'queued',
  estimated_cost_cents int not null,
  provider_job_id varchar(255),
  error_message text,
  created_at datetime(3) not null default current_timestamp(3),
  updated_at datetime(3) not null default current_timestamp(3) on update current_timestamp(3),
  completed_at datetime(3),
  constraint generation_jobs_user_fk foreign key (user_id) references profiles(id) on delete cascade,
  constraint generation_jobs_model_fk foreign key (model_id) references generation_models(id),
  constraint generation_jobs_estimated_cost_cents_positive check (estimated_cost_cents > 0),
  index generation_jobs_user_created_idx (user_id, created_at),
  index generation_jobs_status_idx (status)
) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci;

create table if not exists generation_assets (
  id char(36) primary key,
  job_id char(36) not null,
  user_id char(36) not null,
  storage_path varchar(1024) not null,
  mime_type varchar(120) not null,
  media_type enum('image', 'video') not null default 'image',
  width int,
  height int,
  prompt text not null,
  created_at datetime(3) not null default current_timestamp(3),
  constraint generation_assets_job_fk foreign key (job_id) references generation_jobs(id) on delete cascade,
  constraint generation_assets_user_fk foreign key (user_id) references profiles(id) on delete cascade,
  unique key generation_assets_job_storage_unique (job_id, storage_path(191)),
  index generation_assets_job_idx (job_id),
  index generation_assets_user_idx (user_id)
) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci;

create table if not exists recharge_orders (
  id char(36) primary key,
  user_id char(36) not null,
  provider varchar(80) not null,
  provider_order_id varchar(255) not null,
  provider_trade_id varchar(255),
  amount_cents int not null,
  status enum('pending', 'paid', 'failed', 'cancelled', 'refunded') not null default 'pending',
  paid_at datetime(3),
  metadata json not null,
  created_at datetime(3) not null default current_timestamp(3),
  updated_at datetime(3) not null default current_timestamp(3) on update current_timestamp(3),
  constraint recharge_orders_user_fk foreign key (user_id) references profiles(id) on delete cascade,
  constraint recharge_orders_amount_positive check (amount_cents > 0),
  unique key recharge_orders_provider_order_unique (provider, provider_order_id),
  index recharge_orders_user_created_idx (user_id, created_at),
  index recharge_orders_status_created_idx (status, created_at)
) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci;

create table if not exists wallet_ledger (
  id char(36) primary key,
  user_id char(36) not null,
  amount_cents int not null,
  balance_after_cents int not null,
  reason varchar(255) not null,
  job_id char(36),
  admin_id char(36),
  created_at datetime(3) not null default current_timestamp(3),
  constraint wallet_ledger_user_fk foreign key (user_id) references profiles(id) on delete cascade,
  constraint wallet_ledger_job_fk foreign key (job_id) references generation_jobs(id) on delete set null,
  constraint wallet_ledger_admin_fk foreign key (admin_id) references profiles(id) on delete set null,
  index wallet_ledger_user_created_idx (user_id, created_at)
) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci;

create table if not exists admin_audit_log (
  id char(36) primary key,
  admin_id char(36),
  action varchar(120) not null,
  target_user_id char(36),
  metadata json not null,
  created_at datetime(3) not null default current_timestamp(3),
  constraint admin_audit_admin_fk foreign key (admin_id) references profiles(id) on delete set null,
  constraint admin_audit_target_fk foreign key (target_user_id) references profiles(id) on delete set null,
  index admin_audit_admin_created_idx (admin_id, created_at)
) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci;

create table if not exists applications (
  id char(36) primary key,
  slug varchar(80) not null,
  name varchar(120) not null,
  description text not null,
  icon_key varchar(80) not null,
  mode enum('generate', 'edit') not null default 'generate',
  sort_order int not null default 0,
  is_published boolean not null default true,
  created_by_admin_id char(36),
  updated_by_admin_id char(36),
  created_at datetime(3) not null default current_timestamp(3),
  updated_at datetime(3) not null default current_timestamp(3) on update current_timestamp(3),
  constraint applications_slug_unique unique (slug),
  constraint applications_created_admin_fk foreign key (created_by_admin_id) references profiles(id) on delete set null,
  constraint applications_updated_admin_fk foreign key (updated_by_admin_id) references profiles(id) on delete set null,
  index applications_published_sort_idx (is_published, sort_order, created_at)
) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci;

create table if not exists prompt_templates (
  id char(36) primary key,
  title varchar(120) not null,
  category varchar(80) not null,
  style_label varchar(80) not null,
  tags json not null,
  prompt text not null,
  cover_storage_path varchar(1024) not null,
  cover_mime_type varchar(120) not null,
  sort_order int not null default 0,
  is_published boolean not null default false,
  created_by_admin_id char(36),
  updated_by_admin_id char(36),
  created_at datetime(3) not null default current_timestamp(3),
  updated_at datetime(3) not null default current_timestamp(3) on update current_timestamp(3),
  constraint prompt_templates_created_admin_fk foreign key (created_by_admin_id) references profiles(id) on delete set null,
  constraint prompt_templates_updated_admin_fk foreign key (updated_by_admin_id) references profiles(id) on delete set null,
  index prompt_templates_published_sort_idx (is_published, sort_order, created_at),
  index prompt_templates_category_idx (category)
) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci;

create table if not exists application_prompt_examples (
  id char(36) primary key,
  application_id char(36) not null,
  title varchar(120) not null,
  category varchar(80) not null,
  style_label varchar(80) not null,
  tags json not null,
  prompt text not null,
  cover_storage_path varchar(1024) not null,
  cover_mime_type varchar(120) not null,
  sort_order int not null default 0,
  is_published boolean not null default false,
  created_by_admin_id char(36),
  updated_by_admin_id char(36),
  created_at datetime(3) not null default current_timestamp(3),
  updated_at datetime(3) not null default current_timestamp(3) on update current_timestamp(3),
  constraint application_prompt_examples_application_fk foreign key (application_id) references applications(id) on delete cascade,
  constraint application_prompt_examples_created_admin_fk foreign key (created_by_admin_id) references profiles(id) on delete set null,
  constraint application_prompt_examples_updated_admin_fk foreign key (updated_by_admin_id) references profiles(id) on delete set null,
  index application_prompt_examples_application_idx (application_id),
  index application_prompt_examples_published_sort_idx (application_id, is_published, sort_order, created_at),
  index application_prompt_examples_category_idx (category)
) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci;

insert into applications (id, slug, name, description, icon_key, mode, sort_order, is_published)
values
  ('00000000-0000-4000-8000-000000000001', 'ecommerce-design', '电商设计', '快速生成商品主图、活动视觉和详情页配图。', 'ShoppingBag', 'generate', 10, true),
  ('00000000-0000-4000-8000-000000000002', 'graphic-design', '平面设计', '生成海报、社媒封面、品牌物料和活动主视觉。', 'PenTool', 'generate', 20, true),
  ('00000000-0000-4000-8000-000000000003', 'product-replace', '商品替换', '保留场景和光线，把画面中的商品替换成目标商品。', 'Repeat2', 'edit', 30, true),
  ('00000000-0000-4000-8000-000000000004', 'retouch', '产品精修', '去除杂物、增强材质、补光并提升商业质感。', 'Wand2', 'edit', 40, true),
  ('00000000-0000-4000-8000-000000000005', 'logo', '标志设计', '生成品牌符号、图形标和简洁视觉方向。', 'Badge', 'generate', 50, true),
  ('00000000-0000-4000-8000-000000000006', 'style', '风格转换', '保持主体与构图，将图片转换为指定视觉风格。', 'Palette', 'edit', 60, true),
  ('00000000-0000-4000-8000-000000000007', 'background', '背景转换', '保留主体，将背景替换为白底、场景图或商业环境。', 'Layers', 'edit', 70, true),
  ('00000000-0000-4000-8000-000000000008', 'other', '其他', '自由描述图片目标，从通用生成流程开始。', 'MoreHorizontal', 'generate', 80, true)
on duplicate key update id = id;

insert into generation_channels (id, display_name, text_to_image_url, image_edit_url, text_to_video_url, image_to_video_url, api_key, is_enabled)
values
  ('openai-default', 'OpenAI 默认渠道', null, null, null, null, null, true),
  ('banana-rest-default', 'Banana REST 默认渠道', null, null, null, null, null, true)
on duplicate key update
  display_name = values(display_name),
  text_to_image_url = values(text_to_image_url),
  image_edit_url = values(image_edit_url),
  text_to_video_url = values(text_to_video_url),
  image_to_video_url = values(image_to_video_url),
  api_key = coalesce(generation_channels.api_key, values(api_key)),
  is_enabled = values(is_enabled);

insert into generation_models (id, display_name, api_model_name, model_type, description, price_cents, pricing, edit_pricing, defaults, is_enabled)
values
  (
    'gpt-image-2',
    'GPT Image 2',
    'gpt-image-2-pro',
    'image',
    '适合高质量视觉创意、真实世界知识和细节稳定性。',
    800,
    json_object(
      'low', json_object('1K', 800, '2K', 1600, '4K', 3200),
      'medium', json_object('1K', 920, '2K', 1840, '4K', 3680),
      'high', json_object('1K', 1080, '2K', 2160, '4K', 4320)
    ),
    json_object(
      'low', json_object('1K', 800, '2K', 1600, '4K', 3200),
      'medium', json_object('1K', 920, '2K', 1840, '4K', 3680),
      'high', json_object('1K', 1080, '2K', 2160, '4K', 4320)
    ),
    json_object('aspectRatio', '1:1', 'quality', 'medium', 'resolution', '1K', 'outputFormat', 'png', 'n', 1),
    true
  ),
  (
    'banana-pro-custom',
    'Nano Banana Pro',
    'nano-banana-pro',
    'image',
    '通过 AuraArt 自定义 REST 网关接入第三方 Banana Pro 上游。',
    1200,
    json_object(
      'low', json_object('1K', 1200, '2K', 2400, '4K', 4800),
      'medium', json_object('1K', 1380, '2K', 2760, '4K', 5520),
      'high', json_object('1K', 1620, '2K', 3240, '4K', 6480)
    ),
    json_object(
      'low', json_object('1K', 1200, '2K', 2400, '4K', 4800),
      'medium', json_object('1K', 1380, '2K', 2760, '4K', 5520),
      'high', json_object('1K', 1620, '2K', 3240, '4K', 6480)
    ),
    json_object('aspectRatio', '1:1', 'quality', 'high', 'resolution', '1K', 'outputFormat', 'png', 'n', 1),
    true
  )
on duplicate key update
  display_name = values(display_name),
  api_model_name = values(api_model_name),
  model_type = values(model_type),
  description = values(description),
  price_cents = values(price_cents),
  pricing = values(pricing),
  edit_pricing = values(edit_pricing),
  defaults = values(defaults),
  is_enabled = values(is_enabled);

insert ignore into generation_model_channels (model_id, channel_id)
values
  ('gpt-image-2', 'openai-default'),
  ('banana-pro-custom', 'banana-rest-default');
