import type { GenerationStatus, MediaType } from "@/lib/schema";

export type ApplicationMode = "generate" | "edit";

export type ApplicationSummary = {
  id: string;
  slug: string;
  name: string;
  mode: ApplicationMode;
};

export type Application = ApplicationSummary & {
  description: string;
  icon_key: string;
  sort_order: number;
  is_published: boolean;
  created_by_admin_id: string | null;
  updated_by_admin_id: string | null;
  created_at: string;
  updated_at: string;
  prompt_examples?: ApplicationPromptExample[];
};

export type Profile = {
  id: string;
  email: string;
  display_name: string | null;
  role: "user" | "admin";
  balance_cents: number;
  created_at: string;
  updated_at: string;
};

export type ProfileWithPassword = Profile & {
  password_hash: string;
};

export type GenerationModelRow = {
  id: string;
  display_name: string;
  api_model_name: string;
  model_type: MediaType;
  price_cents: number;
  pricing: ModelPricing;
  edit_pricing: ModelPricing;
  defaults: Record<string, unknown>;
  is_enabled: boolean;
  created_at: string;
  channels: GenerationChannelRow[];
};

export type GenerationChannelRow = {
  id: string;
  display_name: string;
  text_to_image_url: string | null;
  image_edit_url: string | null;
  text_to_video_url: string | null;
  image_to_video_url: string | null;
  api_key: string | null;
  api_key_set?: boolean;
  is_enabled: boolean;
  created_at: string;
};

export type PriceQuality = "low" | "medium" | "high";
export type PriceResolution = "1K" | "2K" | "4K";
export type PriceMatrix = Record<PriceQuality, Record<PriceResolution, number>>;
export type ModelPricing = PriceMatrix;

export type GenerationAsset = {
  id: string;
  job_id: string;
  user_id: string;
  storage_path: string;
  mime_type: string;
  media_type: MediaType;
  width: number | null;
  height: number | null;
  prompt: string;
  created_at: string;
  signed_url?: string | null;
  thumbnail_url?: string | null;
};

export type PromptTemplate = {
  id: string;
  title: string;
  category: string;
  style_label: string;
  tags: string[];
  prompt: string;
  cover_storage_path: string;
  cover_mime_type: string;
  sort_order: number;
  is_published: boolean;
  created_by_admin_id: string | null;
  updated_by_admin_id: string | null;
  created_at: string;
  updated_at: string;
  cover_url?: string | null;
  cover_thumbnail_url?: string | null;
};

export type ApplicationPromptExample = {
  id: string;
  application_id: string;
  application?: ApplicationSummary | null;
  title: string;
  category: string;
  style_label: string;
  tags: string[];
  prompt: string;
  cover_storage_path: string;
  cover_mime_type: string;
  sort_order: number;
  is_published: boolean;
  created_by_admin_id: string | null;
  updated_by_admin_id: string | null;
  created_at: string;
  updated_at: string;
  cover_url?: string | null;
  cover_thumbnail_url?: string | null;
};

export type GenerationJob = {
  id: string;
  user_id: string;
  model_id: string;
  media_type: MediaType;
  prompt: string;
  params: Record<string, unknown>;
  status: GenerationStatus;
  estimated_cost_cents: number;
  provider_job_id: string | null;
  error_message: string | null;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
  generation_assets?: GenerationAsset[];
};

export type WalletLedgerItem = {
  id: string;
  user_id: string;
  amount_cents: number;
  balance_after_cents: number;
  reason: string;
  job_id: string | null;
  admin_id: string | null;
  created_at: string;
};

export type RechargeOrderStatus = "pending" | "paid" | "failed" | "cancelled" | "refunded";

export type RechargeOrder = {
  id: string;
  user_id: string;
  provider: string;
  provider_order_id: string;
  provider_trade_id: string | null;
  amount_cents: number;
  status: RechargeOrderStatus;
  paid_at: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
  user_email?: string;
  user_display_name?: string | null;
};
