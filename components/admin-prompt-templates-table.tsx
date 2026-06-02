"use client";

import { Edit3, Eye, EyeOff, Loader2, Plus, Save, Trash2, Upload, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { ChangeEvent, FormEvent, useEffect, useMemo, useState } from "react";

import type { PromptTemplate } from "@/lib/db/types";

type TemplateFormState = {
  title: string;
  category: string;
  styleLabel: string;
  tags: string;
  prompt: string;
  sortOrder: string;
  isPublished: boolean;
};

export type TemplateDialogState =
  | { mode: "create"; template?: undefined }
  | { mode: "edit"; template: PromptTemplate }
  | null;

function coverUrl(template: PromptTemplate) {
  return `${template.cover_url}?v=${encodeURIComponent(template.updated_at)}`;
}

function stateFromTemplate(template?: PromptTemplate): TemplateFormState {
  return {
    title: template?.title ?? "",
    category: template?.category ?? "",
    styleLabel: template?.style_label ?? "",
    tags: template?.tags.join("，") ?? "",
    prompt: template?.prompt ?? "",
    sortOrder: String(template?.sort_order ?? 0),
    isPublished: template?.is_published ?? true
  };
}

function appendTemplateFormData(formData: FormData, form: TemplateFormState, coverFile?: File | null) {
  formData.set("title", form.title);
  formData.set("category", form.category);
  formData.set("styleLabel", form.styleLabel);
  formData.set("tags", form.tags);
  formData.set("prompt", form.prompt);
  formData.set("sortOrder", form.sortOrder);
  formData.set("isPublished", String(form.isPublished));

  if (coverFile) {
    formData.set("cover", coverFile);
  }
}

export function PromptTemplateModal({
  state,
  onClose
}: {
  state: Exclude<TemplateDialogState, null>;
  onClose: () => void;
}) {
  const router = useRouter();
  const isExisting = state.mode === "edit";
  const template = state.mode === "edit" ? state.template : undefined;
  const [form, setForm] = useState<TemplateFormState>(() => stateFromTemplate(template));
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState("");
  const [message, setMessage] = useState("");
  const [isBusy, setIsBusy] = useState(false);

  const currentCover = useMemo(() => {
    if (coverPreview) {
      return coverPreview;
    }

    return template?.cover_url ? coverUrl(template) : "";
  }, [coverPreview, template]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !isBusy) {
        onClose();
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isBusy, onClose]);

  useEffect(() => {
    return () => {
      if (coverPreview) {
        URL.revokeObjectURL(coverPreview);
      }
    };
  }, [coverPreview]);

  function update<K extends keyof TemplateFormState>(key: K, value: TemplateFormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function updateCover(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0] ?? null;

    if (coverPreview) {
      URL.revokeObjectURL(coverPreview);
    }

    setCoverFile(file);
    setCoverPreview(file ? URL.createObjectURL(file) : "");
    setMessage("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsBusy(true);
    setMessage("");

    try {
      const formData = new FormData();
      appendTemplateFormData(formData, form, coverFile);

      const response = await fetch(isExisting ? `/api/admin/prompt-templates/${template?.id}` : "/api/admin/prompt-templates", {
        method: isExisting ? "PATCH" : "POST",
        body: formData
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(typeof data.error === "string" ? data.error : "保存失败。");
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
        className="modal-panel prompt-template-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="prompt-template-modal-title"
        onMouseDown={(event) => event.stopPropagation()}
        onSubmit={submit}
      >
        <div className="modal-header">
          <div>
            <p className="eyebrow">Prompt Template</p>
            <h2 id="prompt-template-modal-title">{isExisting ? "编辑模板" : "新增模板"}</h2>
          </div>
          <button className="icon-button compact-button" type="button" onClick={onClose} disabled={isBusy} aria-label="关闭弹框">
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="prompt-template-form-layout">
          <label className="prompt-cover-uploader">
            <span>模板封面</span>
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={updateCover} required={!isExisting} />
            {currentCover ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={currentCover} alt={form.title ? `${form.title} 封面` : "模板封面预览"} />
            ) : (
              <span className="prompt-cover-placeholder">
                <Upload size={24} aria-hidden="true" />
                上传 PNG、JPEG 或 WebP
              </span>
            )}
          </label>

          <div className="prompt-template-fields">
            <div className="admin-form-grid prompt-template-basic-grid">
              <label>
                标题
                <input value={form.title} onChange={(event) => update("title", event.target.value)} maxLength={120} required />
              </label>
              <label>
                分类
                <input value={form.category} onChange={(event) => update("category", event.target.value)} maxLength={80} placeholder="商业海报" required />
              </label>
              <label>
                风格
                <input value={form.styleLabel} onChange={(event) => update("styleLabel", event.target.value)} maxLength={80} placeholder="电影感" required />
              </label>
              <label>
                排序
                <input value={form.sortOrder} onChange={(event) => update("sortOrder", event.target.value)} type="number" step={1} min={-9999} max={9999} required />
              </label>
            </div>

            <label>
              标签（逗号分隔，最多 8 个）
              <input value={form.tags} onChange={(event) => update("tags", event.target.value)} placeholder="高级感，产品摄影，暗调" />
            </label>

            <label>
              大师级 Prompt
              <textarea value={form.prompt} onChange={(event) => update("prompt", event.target.value)} rows={10} minLength={3} maxLength={32000} required />
            </label>

            <label className="toggle-row modal-toggle-row">
              <input type="checkbox" checked={form.isPublished} onChange={(event) => update("isPublished", event.target.checked)} />
              前台发布
            </label>
          </div>
        </div>

        <div className="form-actions">
          <button className="primary-button" type="submit" disabled={isBusy}>
            {isBusy ? <Loader2 className="spin" size={18} aria-hidden="true" /> : isExisting ? <Save size={18} aria-hidden="true" /> : <Plus size={18} aria-hidden="true" />}
            {isExisting ? "保存修改" : "新增模板"}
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

export function AdminPromptTemplatesTable({ templates }: { templates: PromptTemplate[] }) {
  const router = useRouter();
  const [dialog, setDialog] = useState<TemplateDialogState>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function submitTemplateUpdate(template: PromptTemplate, nextPublished?: boolean) {
    setBusyId(template.id);

    try {
      const formData = new FormData();
      appendTemplateFormData(formData, {
        title: template.title,
        category: template.category,
        styleLabel: template.style_label,
        tags: template.tags.join("，"),
        prompt: template.prompt,
        sortOrder: String(template.sort_order),
        isPublished: nextPublished ?? template.is_published
      });

      const response = await fetch(`/api/admin/prompt-templates/${template.id}`, {
        method: "PATCH",
        body: formData
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(typeof data.error === "string" ? data.error : "更新失败。");
      }

      router.refresh();
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "更新失败。");
    } finally {
      setBusyId(null);
    }
  }

  async function deleteTemplate(template: PromptTemplate) {
    if (!window.confirm(`确定删除模板“${template.title}”？封面文件也会一起删除。`)) {
      return;
    }

    setBusyId(template.id);

    try {
      const response = await fetch(`/api/admin/prompt-templates/${template.id}`, { method: "DELETE" });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(typeof data.error === "string" ? data.error : "删除失败。");
      }

      router.refresh();
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "删除失败。");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <div className="channel-toolbar">
        <div>
          <p className="eyebrow">Prompt Templates</p>
          <h2>前台模板列表</h2>
          <span>维护模板库展示的封面、分类、风格标签和可套用 Prompt。</span>
        </div>
        <button className="primary-button" type="button" onClick={() => setDialog({ mode: "create" })}>
          <Plus size={18} aria-hidden="true" />
          新增模板
        </button>
      </div>

      <div className="table-card prompt-template-table-card">
        <table>
          <thead>
            <tr>
              <th>封面</th>
              <th>模板</th>
              <th>分类 / 风格</th>
              <th>标签</th>
              <th>排序</th>
              <th>状态</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {templates.map((template) => (
              <tr key={template.id}>
                <td>
                  <div className="admin-template-cover">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={coverUrl(template)} alt={`${template.title} 封面`} />
                  </div>
                </td>
                <td>
                  <strong>{template.title}</strong>
                  <span className="muted-block template-prompt-preview">{template.prompt}</span>
                </td>
                <td>
                  <strong>{template.category}</strong>
                  <span className="muted-block">{template.style_label}</span>
                </td>
                <td>
                  {template.tags.length > 0 ? (
                    <div className="channel-chip-list">
                      {template.tags.map((tag) => (
                        <span className="channel-chip" key={tag}>
                          {tag}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span className="muted-block">无标签</span>
                  )}
                </td>
                <td>{template.sort_order}</td>
                <td>
                  <span className={`status-pill ${template.is_published ? "paid" : "cancelled"}`}>
                    {template.is_published ? "已发布" : "已下架"}
                  </span>
                </td>
                <td>
                  <div className="inline-controls">
                    <button className="icon-button compact-button" type="button" onClick={() => setDialog({ mode: "edit", template })} disabled={busyId === template.id}>
                      <Edit3 size={16} aria-hidden="true" />
                      编辑
                    </button>
                    <button
                      className="icon-button compact-button"
                      type="button"
                      onClick={() => submitTemplateUpdate(template, !template.is_published)}
                      disabled={busyId === template.id}
                    >
                      {busyId === template.id ? <Loader2 className="spin" size={16} aria-hidden="true" /> : template.is_published ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
                      {template.is_published ? "下架" : "发布"}
                    </button>
                    <button className="icon-button compact-button danger-button" type="button" onClick={() => deleteTemplate(template)} disabled={busyId === template.id}>
                      {busyId === template.id ? <Loader2 className="spin" size={16} aria-hidden="true" /> : <Trash2 size={16} aria-hidden="true" />}
                      删除
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {templates.length === 0 ? (
              <tr>
                <td colSpan={7}>暂无模板。点击“新增模板”上传第一条前台 Prompt。</td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {dialog ? <PromptTemplateModal state={dialog} onClose={() => setDialog(null)} /> : null}
    </>
  );
}
