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

set @has_prompt_template_application_fk := (
  select count(*)
  from information_schema.table_constraints
  where table_schema = database()
    and table_name = 'prompt_templates'
    and constraint_name = 'prompt_templates_application_fk'
);
set @sql := if(
  @has_prompt_template_application_fk = 1,
  'alter table prompt_templates drop foreign key prompt_templates_application_fk',
  'select 1'
);
prepare stmt from @sql;
execute stmt;
deallocate prepare stmt;

set @has_prompt_template_application_idx := (
  select count(*)
  from information_schema.statistics
  where table_schema = database()
    and table_name = 'prompt_templates'
    and index_name = 'prompt_templates_application_idx'
);
set @sql := if(
  @has_prompt_template_application_idx = 1,
  'alter table prompt_templates drop index prompt_templates_application_idx',
  'select 1'
);
prepare stmt from @sql;
execute stmt;
deallocate prepare stmt;

set @has_prompt_template_application_id := (
  select count(*)
  from information_schema.columns
  where table_schema = database()
    and table_name = 'prompt_templates'
    and column_name = 'application_id'
);
set @sql := if(
  @has_prompt_template_application_id = 1,
  'alter table prompt_templates drop column application_id',
  'select 1'
);
prepare stmt from @sql;
execute stmt;
deallocate prepare stmt;
