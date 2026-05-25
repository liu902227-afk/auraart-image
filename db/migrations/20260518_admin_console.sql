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
