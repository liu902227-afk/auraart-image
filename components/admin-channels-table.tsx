"use client";

import { Edit3, Eye, EyeOff, Loader2, Plus, Save, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";

import type { GenerationChannelRow } from "@/lib/db/types";

const auracloudPreset = {
  textToImageUrl: "https://auracloud.cc/v1/images/generations",
  imageEditUrl: "https://auracloud.cc/v1/images/edits"
};

type ChannelFormState = {
  displayName: string;
  textToImageUrl: string;
  imageEditUrl: string;
  apiKey: string;
  isEnabled: boolean;
};

type ChannelDialogState =
  | { mode: "create"; channel?: undefined }
  | { mode: "edit"; channel: GenerationChannelRow }
  | null;

function stateFromChannel(channel?: GenerationChannelRow): ChannelFormState {
  return {
    displayName: channel?.display_name ?? "",
    textToImageUrl: channel?.text_to_image_url ?? "",
    imageEditUrl: channel?.image_edit_url ?? "",
    apiKey: "",
    isEnabled: channel?.is_enabled ?? true
  };
}

function maskApiKey(apiKeySet?: boolean) {
  return apiKeySet ? "已设置（隐藏）" : "未设置";
}

function unset(value?: string | null) {
  return value || "未设置";
}

function ChannelModal({ state, onClose }: { state: Exclude<ChannelDialogState, null>; onClose: () => void }) {
  const router = useRouter();
  const isExisting = state.mode === "edit";
  const channel = state.mode === "edit" ? state.channel : undefined;
  const [form, setForm] = useState<ChannelFormState>(() => stateFromChannel(channel));
  const [message, setMessage] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [showApiKey, setShowApiKey] = useState(false);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !isBusy) {
        onClose();
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isBusy, onClose]);

  function update<K extends keyof ChannelFormState>(key: K, value: ChannelFormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function applyAuracloudPreset() {
    setForm((current) => ({
      ...current,
      textToImageUrl: auracloudPreset.textToImageUrl,
      imageEditUrl: auracloudPreset.imageEditUrl
    }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsBusy(true);
    setMessage("");

    try {
      const response = await fetch(isExisting ? `/api/admin/channels/${channel?.id}` : "/api/admin/channels", {
        method: isExisting ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: form.displayName,
          textToImageUrl: form.textToImageUrl,
          imageEditUrl: form.imageEditUrl,
          apiKey: form.apiKey || undefined,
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
        aria-labelledby="channel-modal-title"
        onMouseDown={(event) => event.stopPropagation()}
        onSubmit={submit}
      >
        <div className="modal-header">
          <div>
            <p className="eyebrow">Channel</p>
            <h2 id="channel-modal-title">{isExisting ? "编辑渠道" : "新增渠道"}</h2>
          </div>
          <button className="icon-button compact-button" type="button" onClick={onClose} disabled={isBusy} aria-label="关闭弹窗">
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="form-actions">
          <button className="secondary-button compact-button" type="button" onClick={applyAuracloudPreset} disabled={isBusy}>
            填入 AURACloud PPIO 地址
          </button>
        </div>

        <div className="admin-form-grid channel-basic-grid">
          <label>
            渠道名称
            <input value={form.displayName} onChange={(event) => update("displayName", event.target.value)} required />
          </label>
          <label>
            文生图接口地址
            <input value={form.textToImageUrl} onChange={(event) => update("textToImageUrl", event.target.value)} placeholder="https://api.example.com/v1/images/generations" />
          </label>
          <label>
            图片编辑接口地址
            <input value={form.imageEditUrl} onChange={(event) => update("imageEditUrl", event.target.value)} placeholder="https://api.example.com/v1/images/edits" />
          </label>
          <label>
            渠道 APIKey
            <div className="input-with-action">
              <input
                value={form.apiKey}
                onChange={(event) => update("apiKey", event.target.value)}
                type={showApiKey ? "text" : "password"}
                placeholder={isExisting ? "留空则保留原 APIKey" : "请输入 Bearer APIKey"}
              />
              <button type="button" onClick={() => setShowApiKey((value) => !value)} aria-label={showApiKey ? "隐藏 APIKey" : "显示 APIKey"}>
                {showApiKey ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
              </button>
            </div>
          </label>
        </div>

        <label className="toggle-row modal-toggle-row">
          <input type="checkbox" checked={form.isEnabled} onChange={(event) => update("isEnabled", event.target.checked)} />
          启用渠道
        </label>

        <div className="form-actions">
          <button className="primary-button" type="submit" disabled={isBusy}>
            {isBusy ? <Loader2 className="spin" size={18} aria-hidden="true" /> : isExisting ? <Save size={18} aria-hidden="true" /> : <Plus size={18} aria-hidden="true" />}
            {isExisting ? "保存修改" : "新增渠道"}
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

export function AdminChannelsTable({ channels }: { channels: GenerationChannelRow[] }) {
  const router = useRouter();
  const [dialog, setDialog] = useState<ChannelDialogState>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  async function deleteChannel(channel: GenerationChannelRow) {
    if (!window.confirm(`确定删除渠道“${channel.display_name}”？删除后会自动解除模型绑定。`)) {
      return;
    }

    setDeletingId(channel.id);

    try {
      const response = await fetch(`/api/admin/channels/${channel.id}`, { method: "DELETE" });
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
          <p className="eyebrow">Channels</p>
          <h2>渠道列表</h2>
          <span>维护图片生成和图片编辑上游接口地址、APIKey 与渠道启停状态。</span>
        </div>
        <button className="primary-button" type="button" onClick={() => setDialog({ mode: "create" })}>
          <Plus size={18} aria-hidden="true" />
          新增渠道
        </button>
      </div>

      <div className="table-card">
        <table>
          <thead>
            <tr>
              <th>渠道名称</th>
              <th>文生图接口地址</th>
              <th>图片编辑接口地址</th>
              <th>渠道 APIKey</th>
              <th>状态</th>
              <th>创建时间</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {channels.map((channel) => (
              <tr key={channel.id}>
                <td>
                  <strong>{channel.display_name}</strong>
                  <span className="muted-block">{channel.id}</span>
                </td>
                <td>{unset(channel.text_to_image_url)}</td>
                <td>{unset(channel.image_edit_url)}</td>
                <td>{maskApiKey(channel.api_key_set)}</td>
                <td>
                  <span className={`status-pill ${channel.is_enabled ? "paid" : "cancelled"}`}>
                    {channel.is_enabled ? "已启用" : "已停用"}
                  </span>
                </td>
                <td>{new Date(channel.created_at).toLocaleString("zh-CN")}</td>
                <td>
                  <div className="inline-controls">
                    <button className="icon-button compact-button" type="button" onClick={() => setDialog({ mode: "edit", channel })}>
                      <Edit3 size={16} aria-hidden="true" />
                      编辑
                    </button>
                    <button
                      className="icon-button compact-button danger-button"
                      type="button"
                      onClick={() => deleteChannel(channel)}
                      disabled={deletingId === channel.id}
                    >
                      {deletingId === channel.id ? <Loader2 className="spin" size={16} aria-hidden="true" /> : <Trash2 size={16} aria-hidden="true" />}
                      删除
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {channels.length === 0 ? (
              <tr>
                <td colSpan={7}>暂无渠道。点击“新增渠道”创建第一个图片上游渠道。</td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {dialog ? <ChannelModal state={dialog} onClose={() => setDialog(null)} /> : null}
    </>
  );
}
