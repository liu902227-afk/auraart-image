delete duplicate_asset
from generation_assets duplicate_asset
inner join generation_assets kept_asset
  on kept_asset.job_id = duplicate_asset.job_id
 and kept_asset.storage_path = duplicate_asset.storage_path
 and (
   kept_asset.created_at < duplicate_asset.created_at
   or (kept_asset.created_at = duplicate_asset.created_at and kept_asset.id < duplicate_asset.id)
 );

alter table generation_assets
  add unique key generation_assets_job_storage_unique (job_id, storage_path(191));
