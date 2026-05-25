"use client";

import { Edit3, Loader2, Plus, Save, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";

import type {
  GenerationChannelRow,
  GenerationModelRow,
  PriceMatrix,
  PriceQuality,
  PriceResolution
} from "@/lib/db/types";
import { formatCnyFromCents } from "@/lib/money";
import { PRICE_QUALITIES, PRICE_RESOLUTIONS, normalizePricingMatrix } from "@/lib/models";

type PriceMatrixInput = Record<PriceQuality, Record<PriceResolution, string>>;

type ModelFormState = {
  displayName: string;
  apiModelName: string;
  pricing: PriceMatrixInput;
  editPricing: PriceMatrixInput;
  channelIds: string[];
  isEnabled: boolean;
};

type ModelDialogState =
  | { mode: "create"; model?: undefined }
  | { mode: "edit"; model: GenerationModelRow }
  | null;

function yuanFromCents(cents: number) {
  return (cents / 100).toFixed(2);
}

function pricingInputFromMatrix(pricing?: PriceMatrix): PriceMatrixInput {
  return {
    low: {
      "1K": yuanFromCents(pricing?.low["1K"] ?? 800),
      "2K": yuanFromCents(pricing?.low["2K"] ?? 1600),
      "4K": yuanFromCents(pricing?.low["4K"] ?? 3200)
    },
    medium: {
      "1K": yuanFromCents(pricing?.medium["1K"] ?? 1000),
      "2K": yuanFromCents(pricing?.medium["2K"] ?? 2000),
      "4K": yuanFromCents(pricing?.medium["4K"] ?? 4000)
    },
    high: {
      "1K": yuanFromCents(pricing?.high["1K"] ?? 1200),
      "2K": yuanFromCents(pricing?.high["2K"] ?? 2400),
      "4K": yuanFromCents(pricing?.high["4K"] ?? 4800)
    }
  };
}

function stateFromModel(model?: GenerationModelRow): ModelFormState {
  const imagePricing = normalizePricingMatrix(model?.pricing);
  const imageEditPricing = normalizePricingMatrix(model?.edit_pricing ?? model?.pricing);

  return {
    displayName: model?.display_name ?? "",
    apiModelName: model?.api_model_name ?? "",
    pricing: pricingInputFromMatrix(imagePricing),
    editPricing: pricingInputFromMatrix(imageEditPricing),
    channelIds: model?.channels.map((channel) => channel.id) ?? [],
    isEnabled: model?.is_enabled ?? true
  };
}

function getPriceRange(pricing: PriceMatrix) {
  const prices = PRICE_QUALITIES.flatMap((quality) => PRICE_RESOLUTIONS.map((resolution) => pricing[quality][resolution]));
  const minPrice = Math.min(...prices);
  const maxPrice = Math.max(...prices);

  return minPrice === maxPrice ? formatCnyFromCents(minPrice) : `${formatCnyFromCents(minPrice)} - ${formatCnyFromCents(maxPrice)}`;
}

function PriceMatrixEditor({
  title,
  description,
  value,
  onChange
}: {
  title: string;
  description: string;
  value: PriceMatrixInput;
  onChange: (quality: PriceQuality, resolution: PriceResolution, value: string) => void;
}) {
  return (
    <div className="price-matrix">
      <div className="price-matrix-header">
        <strong>{title}</strong>
        <span>{description}</span>
      </div>
      <table>
        <thead>
          <tr>
            <th>质量 / 分辨率</th>
            {PRICE_RESOLUTIONS.map((resolution) => (
              <th key={resolution}>{resolution.toLowerCase()}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {PRICE_QUALITIES.map((quality) => (
            <tr key={quality}>
              <th>{quality}</th>
              {PRICE_RESOLUTIONS.map((resolution) => (
                <td key={resolution}>
                  <input
                    value={value[quality][resolution]}
                    onChange={(event) => onChange(quality, resolution, event.target.value)}
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    aria-label={`${title} ${quality} ${resolution.toLowerCase()} 价格`}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ModelModal({
  state,
  channels,
  onClose
}: {
  state: Exclude<ModelDialogState, null>;
  channels: GenerationChannelRow[];
  onClose: () => void;
}) {
  const router = useRouter();
  const isExisting = state.mode === "edit";
  const model = state.mode === "edit" ? state.model : undefined;
  const [form, setForm] = useState<ModelFormState>(() => stateFromModel(model));
  const [message, setMessage] = useState("");
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !isBusy) {
        onClose();
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isBusy, onClose]);

  function update<K extends keyof ModelFormState>(key: K, value: ModelFormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function updatePrice(field: "pricing" | "editPricing", quality: PriceQuality, resolution: PriceResolution, value: string) {
    setForm((current) => ({
      ...current,
      [field]: {
        ...current[field],
        [quality]: {
          ...current[field][quality],
          [resolution]: value
        }
      }
    }));
  }

  function updateChannel(channelId: string, checked: boolean) {
    setForm((current) => ({
      ...current,
      channelIds: checked
        ? [...new Set([...current.channelIds, channelId])]
        : current.channelIds.filter((id) => id !== channelId)
    }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsBusy(true);
    setMessage("");

    try {
      const response = await fetch(isExisting ? `/api/admin/models/${model?.id}` : "/api/admin/models", {
        method: isExisting ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: form.displayName,
          apiModelName: form.apiModelName,
          modelType: "image",
          pricing: form.pricing,
          editPricing: form.editPricing,
          channelIds: form.channelIds,
          isEnabled: form.isEnabled
        })
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error ?? "保存失败。");
      }

      router.refresh();
      onClose();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "保存失败。");
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <div className="modal-overlay" role="presentation" onMouseDown={() => !isBusy && onClose()}>
      <form
        className="modal-panel channel-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="model-modal-title"
        onMouseDown={(event) => event.stopPropagation()}
        onSubmit={submit}
      >
        <div className="modal-header">
          <div>
            <p className="eyebrow">Model</p>
            <h2 id="model-modal-title">{isExisting ? "编辑模型" : "新增模型"}</h2>
          </div>
          <button className="icon-button compact-button" type="button" onClick={onClose} disabled={isBusy} aria-label="关闭弹窗">
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="admin-form-grid model-basic-grid">
          <label>
            模型名称（用户展示）
            <input value={form.displayName} onChange={(event) => update("displayName", event.target.value)} required />
          </label>
          <label>
            接口模型名称
            <input
              value={form.apiModelName}
              onChange={(event) => update("apiModelName", event.target.value)}
              placeholder="例如 gpt-image-2-pro"
              required
            />
          </label>
        </div>

        <PriceMatrixEditor
          title="Text to Image Price (CNY)"
          description="Set 9 per-image tiers by quality and resolution"
          value={form.pricing}
          onChange={(quality, resolution, value) => updatePrice("pricing", quality, resolution, value)}
        />
        <PriceMatrixEditor
          title="Image Edit Price (CNY)"
          description="Set 9 per-image tiers by quality and resolution"
          value={form.editPricing}
          onChange={(quality, resolution, value) => updatePrice("editPricing", quality, resolution, value)}
        />

        <div className="model-channel-picker">
          <div className="price-matrix-header">
            <strong>对应渠道</strong>
            <span>同一个图片模型可以绑定多个上游渠道。</span>
          </div>
          {channels.length > 0 ? (
            <div className="channel-checkbox-list">
              {channels.map((channel) => (
                <label key={channel.id} className="channel-checkbox">
                  <input
                    type="checkbox"
                    checked={form.channelIds.includes(channel.id)}
                    onChange={(event) => updateChannel(channel.id, event.target.checked)}
                  />
                  <span>
                    <strong>{channel.display_name}</strong>
                    <small>{channel.is_enabled ? "已启用" : "已停用"}</small>
                  </span>
                </label>
              ))}
            </div>
          ) : (
            <p className="empty-inline">暂无渠道，请先在渠道管理中新增渠道。</p>
          )}
        </div>

        <label className="toggle-row modal-toggle-row">
          <input type="checkbox" checked={form.isEnabled} onChange={(event) => update("isEnabled", event.target.checked)} />
          启用模型
        </label>

        <div className="form-actions">
          <button className="primary-button" type="submit" disabled={isBusy}>
            {isBusy ? <Loader2 className="spin" size={18} aria-hidden="true" /> : isExisting ? <Save size={18} aria-hidden="true" /> : <Plus size={18} aria-hidden="true" />}
            {isExisting ? "保存修改" : "新增模型"}
          </button>
          <button className="secondary-button" type="button" onClick={onClose} disabled={isBusy}>
            取消
          </button>
          {message ? <p className="form-message error" role="alert">{message}</p> : null}
        </div>
      </form>
    </div>
  );
}

export function AdminModelsTable({
  models,
  channels
}: {
  models: GenerationModelRow[];
  channels: GenerationChannelRow[];
}) {
  const router = useRouter();
  const [dialog, setDialog] = useState<ModelDialogState>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  async function deleteModel(model: GenerationModelRow) {
    if (!window.confirm(`确定删除模型“${model.display_name}”？已有生成记录的模型不能删除。`)) {
      return;
    }

    setDeletingId(model.id);

    try {
      const response = await fetch(`/api/admin/models/${model.id}`, { method: "DELETE" });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error ?? "删除失败。");
      }

      router.refresh();
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "删除失败。");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <>
      <div className="channel-toolbar">
        <div>
          <p className="eyebrow">Models</p>
          <h2>模型列表</h2>
          <span>维护图片模型的用户展示名称、接口模型名称、价格，并绑定一个或多个上游渠道。</span>
        </div>
        <button className="primary-button" type="button" onClick={() => setDialog({ mode: "create" })}>
          <Plus size={18} aria-hidden="true" />
          新增模型
        </button>
      </div>

      <div className="table-card">
        <table>
          <thead>
            <tr>
              <th>模型名称</th>
              <th>接口模型名称</th>
              <th>价格设置</th>
              <th>对应渠道</th>
              <th>状态</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {models.map((model) => (
              <tr key={model.id}>
                <td>
                  <strong>{model.display_name}</strong>
                </td>
                <td>{model.api_model_name}</td>
                <td>
                  <strong>Text to image</strong>
                  <span className="muted-block">{getPriceRange(normalizePricingMatrix(model.pricing))}</span>
                  <strong className="muted-section-label">Image edit</strong>
                  <span className="muted-block">{getPriceRange(normalizePricingMatrix(model.edit_pricing))}</span>
                </td>
                <td>
                  {model.channels.length > 0 ? (
                    <div className="channel-chip-list">
                      {model.channels.map((channel) => (
                        <span key={channel.id} className={channel.is_enabled ? "channel-chip" : "channel-chip muted"}>
                          {channel.display_name}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span className="muted-block">未绑定渠道</span>
                  )}
                </td>
                <td>
                  <span className={`status-pill ${model.is_enabled ? "paid" : "cancelled"}`}>
                    {model.is_enabled ? "已启用" : "已停用"}
                  </span>
                </td>
                <td>
                  <div className="inline-controls">
                    <button className="icon-button compact-button" type="button" onClick={() => setDialog({ mode: "edit", model })}>
                      <Edit3 size={16} aria-hidden="true" />
                      编辑
                    </button>
                    <button
                      className="icon-button compact-button danger-button"
                      type="button"
                      onClick={() => deleteModel(model)}
                      disabled={deletingId === model.id}
                    >
                      {deletingId === model.id ? <Loader2 className="spin" size={16} aria-hidden="true" /> : <Trash2 size={16} aria-hidden="true" />}
                      删除
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {models.length === 0 ? (
              <tr>
                <td colSpan={6}>暂无模型。点击“新增模型”创建第一个可用图片模型。</td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {dialog ? <ModelModal state={dialog} channels={channels} onClose={() => setDialog(null)} /> : null}
    </>
  );
}
