"use client";

import {
  Badge,
  Edit3,
  Eye,
  EyeOff,
  Layers,
  Loader2,
  MoreHorizontal,
  Palette,
  PenTool,
  Plus,
  Repeat2,
  Save,
  ShoppingBag,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X
} from "lucide-react";
import { useRouter } from "next/navigation";
import { ChangeEvent, Fragment, FormEvent, useEffect, useMemo, useState } from "react";

import type { Application, ApplicationMode, ApplicationPromptExample } from "@/lib/db/types";

type ApplicationFormState = {
  name: string;
  slug: string;
  description: string;
  iconKey: string;
  mode: ApplicationMode;
  sortOrder: string;
  isPublished: boolean;
};

type ExampleFormState = {
  title: string;
  category: string;
  styleLabel: string;
  tags: string;
  prompt: string;
  sortOrder: string;
  isPublished: boolean;
};

type ApplicationDialogState =
  | { mode: "create"; application?: undefined }
  | { mode: "edit"; application: Application }
  | null;

type ExampleDialogState =
  | { mode: "create"; application: Application; example?: undefined }
  | { mode: "edit"; application: Application; example: ApplicationPromptExample }
  | null;

const iconOptions = [
  { key: "ShoppingBag", label: "电商", icon: ShoppingBag },
  { key: "PenTool", label: "设计", icon: PenTool },
  { key: "Repeat2", label: "替换", icon: Repeat2 },
  { key: "Wand2", label: "精修", icon: Wand2 },
  { key: "Badge", label: "标志", icon: Badge },
  { key: "Palette", label: "风格", icon: Palette },
  { key: "Layers", label: "背景", icon: Layers },
  { key: "MoreHorizontal", label: "其他", icon: MoreHorizontal },
  { key: "Sparkles", label: "通用", icon: Sparkles }
];

function stateFromApplication(application?: Application): ApplicationFormState {
  return {
    name: application?.name ?? "",
    slug: application?.slug ?? "",
    description: application?.description ?? "",
    iconKey: application?.icon_key ?? "Sparkles",
    mode: application?.mode ?? "generate",
    sortOrder: String(application?.sort_order ?? 0),
    isPublished: application?.is_published ?? true
  };
}

function stateFromExample(application: Application, example?: ApplicationPromptExample): ExampleFormState {
  return {
    title: example?.title ?? "",
    category: example?.category ?? application.name,
    styleLabel: example?.style_label ?? "",
    tags: example?.tags.join("，") ?? "",
    prompt: example?.prompt ?? "",
    sortOrder: String(example?.sort_order ?? 0),
    isPublished: example?.is_published ?? true
  };
}

function appendExampleFormData(formData: FormData, form: ExampleFormState, coverFile?: File | null) {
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

function ApplicationIcon({ iconKey, size = 18 }: { iconKey: string; size?: number }) {
  const Icon = iconOptions.find((option) => option.key === iconKey)?.icon ?? Sparkles;
  return <Icon size={size} aria-hidden="true" />;
}

function modeLabel(mode: ApplicationMode) {
  return mode === "edit" ? "图片编辑" : "图像生成";
}

function coverUrl(example: ApplicationPromptExample) {
  return `${example.cover_url}?v=${encodeURIComponent(example.updated_at)}`;
}

function ApplicationModal({ state, onClose }: { state: Exclude<ApplicationDialogState, null>; onClose: () => void }) {
  const router = useRouter();
  const isExisting = state.mode === "edit";
  const application = state.mode === "edit" ? state.application : undefined;
  const [form, setForm] = useState<ApplicationFormState>(() => stateFromApplication(application));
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

  function update<K extends keyof ApplicationFormState>(key: K, value: ApplicationFormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsBusy(true);
    setMessage("");

    try {
      const response = await fetch(isExisting ? `/api/admin/apps/${application?.id}` : "/api/admin/apps", {
        method: isExisting ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          slug: form.slug,
          description: form.description,
          iconKey: form.iconKey,
          mode: form.mode,
          sortOrder: form.sortOrder,
          isPublished: form.isPublished
        })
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
        className="modal-panel channel-modal application-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="application-modal-title"
        onMouseDown={(event) => event.stopPropagation()}
        onSubmit={submit}
      >
        <div className="modal-header">
          <div>
            <p className="eyebrow">Applications</p>
            <h2 id="application-modal-title">{isExisting ? "编辑应用" : "新增应用"}</h2>
          </div>
          <button className="icon-button compact-button" type="button" onClick={onClose} disabled={isBusy} aria-label="关闭弹窗">
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="admin-form-grid application-basic-grid">
          <label>
            应用名称
            <input value={form.name} onChange={(event) => update("name", event.target.value)} maxLength={120} required />
          </label>
          <label>
            链接标识
            <input value={form.slug} onChange={(event) => update("slug", event.target.value)} maxLength={80} placeholder="ecommerce-design" required />
          </label>
          <label>
            图标
            <select value={form.iconKey} onChange={(event) => update("iconKey", event.target.value)}>
              {iconOptions.map((option) => (
                <option key={option.key} value={option.key}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            模式
            <select value={form.mode} onChange={(event) => update("mode", event.target.value as ApplicationMode)}>
              <option value="generate">图像生成</option>
              <option value="edit">图片编辑</option>
            </select>
          </label>
          <label>
            排序
            <input value={form.sortOrder} onChange={(event) => update("sortOrder", event.target.value)} type="number" step={1} min={-9999} max={9999} required />
          </label>
        </div>

        <label>
          应用描述
          <textarea value={form.description} onChange={(event) => update("description", event.target.value)} rows={4} maxLength={500} required />
        </label>

        <label className="toggle-row modal-toggle-row">
          <input type="checkbox" checked={form.isPublished} onChange={(event) => update("isPublished", event.target.checked)} />
          前台发布
        </label>

        <div className="form-actions">
          <button className="primary-button" type="submit" disabled={isBusy}>
            {isBusy ? <Loader2 className="spin" size={18} aria-hidden="true" /> : isExisting ? <Save size={18} aria-hidden="true" /> : <Plus size={18} aria-hidden="true" />}
            {isExisting ? "保存修改" : "新增应用"}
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

function ApplicationExampleModal({ state, onClose }: { state: Exclude<ExampleDialogState, null>; onClose: () => void }) {
  const router = useRouter();
  const isExisting = state.mode === "edit";
  const example = state.mode === "edit" ? state.example : undefined;
  const [form, setForm] = useState<ExampleFormState>(() => stateFromExample(state.application, example));
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState("");
  const [message, setMessage] = useState("");
  const [isBusy, setIsBusy] = useState(false);

  const currentCover = useMemo(() => {
    if (coverPreview) {
      return coverPreview;
    }

    return example?.cover_url ? coverUrl(example) : "";
  }, [coverPreview, example]);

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

  function update<K extends keyof ExampleFormState>(key: K, value: ExampleFormState[K]) {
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
      appendExampleFormData(formData, form, coverFile);

      const response = await fetch(
        isExisting
          ? `/api/admin/apps/${state.application.id}/examples/${example?.id}`
          : `/api/admin/apps/${state.application.id}/examples`,
        {
          method: isExisting ? "PATCH" : "POST",
          body: formData
        }
      );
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
        aria-labelledby="application-example-modal-title"
        onMouseDown={(event) => event.stopPropagation()}
        onSubmit={submit}
      >
        <div className="modal-header">
          <div>
            <p className="eyebrow">{state.application.name}</p>
            <h2 id="application-example-modal-title">{isExisting ? "编辑应用示例" : "新增应用示例"}</h2>
          </div>
          <button className="icon-button compact-button" type="button" onClick={onClose} disabled={isBusy} aria-label="关闭弹窗">
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="prompt-template-form-layout">
          <label className="prompt-cover-uploader">
            <span>示例封面</span>
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={updateCover} required={!isExisting} />
            {currentCover ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={currentCover} alt={form.title ? `${form.title} 封面` : "示例封面预览"} />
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
                <input value={form.category} onChange={(event) => update("category", event.target.value)} maxLength={80} required />
              </label>
              <label>
                风格
                <input value={form.styleLabel} onChange={(event) => update("styleLabel", event.target.value)} maxLength={80} required />
              </label>
              <label>
                排序
                <input value={form.sortOrder} onChange={(event) => update("sortOrder", event.target.value)} type="number" step={1} min={-9999} max={9999} required />
              </label>
            </div>

            <label>
              标签（逗号分隔，最多 8 个）
              <input value={form.tags} onChange={(event) => update("tags", event.target.value)} />
            </label>

            <label>
              Prompt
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
            {isExisting ? "保存修改" : "新增示例"}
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

export function AdminApplicationsTable({ applications }: { applications: Application[] }) {
  const router = useRouter();
  const [dialog, setDialog] = useState<ApplicationDialogState>(null);
  const [exampleDialog, setExampleDialog] = useState<ExampleDialogState>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function submitApplicationUpdate(application: Application, nextPublished?: boolean) {
    setBusyId(`application:${application.id}`);

    try {
      const response = await fetch(`/api/admin/apps/${application.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: application.name,
          slug: application.slug,
          description: application.description,
          iconKey: application.icon_key,
          mode: application.mode,
          sortOrder: application.sort_order,
          isPublished: nextPublished ?? application.is_published
        })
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

  async function deleteApplication(application: Application) {
    if (!window.confirm(`确定删除应用「${application.name}」？该应用下的应用示例和封面文件都会一起删除。`)) {
      return;
    }

    setBusyId(`application:${application.id}`);

    try {
      const response = await fetch(`/api/admin/apps/${application.id}`, { method: "DELETE" });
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

  async function submitExampleUpdate(application: Application, example: ApplicationPromptExample, nextPublished?: boolean) {
    setBusyId(`example:${example.id}`);

    try {
      const formData = new FormData();
      appendExampleFormData(formData, stateFromExample(application, {
        ...example,
        is_published: nextPublished ?? example.is_published
      }));

      const response = await fetch(`/api/admin/apps/${application.id}/examples/${example.id}`, {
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

  async function deleteExample(application: Application, example: ApplicationPromptExample) {
    if (!window.confirm(`确定删除应用示例「${example.title}」？封面文件也会一起删除。`)) {
      return;
    }

    setBusyId(`example:${example.id}`);

    try {
      const response = await fetch(`/api/admin/apps/${application.id}/examples/${example.id}`, { method: "DELETE" });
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
          <p className="eyebrow">Applications</p>
          <h2>应用列表</h2>
          <span>维护用户端“全部应用”的入口、跳转模式、发布状态，以及每个应用下独立的应用示例。</span>
        </div>
        <button className="primary-button" type="button" onClick={() => setDialog({ mode: "create" })}>
          <Plus size={18} aria-hidden="true" />
          新增应用
        </button>
      </div>

      <div className="table-card admin-applications-card">
        <table>
          <thead>
            <tr>
              <th>应用</th>
              <th>链接标识</th>
              <th>模式</th>
              <th>应用示例数</th>
              <th>排序</th>
              <th>状态</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {applications.map((application) => {
              const examples = application.prompt_examples ?? [];
              const appBusy = busyId === `application:${application.id}`;

              return (
                <Fragment key={application.id}>
                  <tr>
                    <td>
                      <div className="admin-app-summary">
                        <span className="admin-app-icon">
                          <ApplicationIcon iconKey={application.icon_key} size={20} />
                        </span>
                        <span>
                          <strong>{application.name}</strong>
                          <span className="muted-block">{application.description}</span>
                        </span>
                      </div>
                    </td>
                    <td>{application.slug}</td>
                    <td>{modeLabel(application.mode)}</td>
                    <td>{examples.length}</td>
                    <td>{application.sort_order}</td>
                    <td>
                      <span className={`status-pill ${application.is_published ? "paid" : "cancelled"}`}>
                        {application.is_published ? "已发布" : "已下架"}
                      </span>
                    </td>
                    <td>
                      <div className="inline-controls">
                        <button className="icon-button compact-button" type="button" onClick={() => setDialog({ mode: "edit", application })} disabled={appBusy}>
                          <Edit3 size={16} aria-hidden="true" />
                          编辑
                        </button>
                        <button
                          className="icon-button compact-button"
                          type="button"
                          onClick={() => submitApplicationUpdate(application, !application.is_published)}
                          disabled={appBusy}
                        >
                          {appBusy ? <Loader2 className="spin" size={16} aria-hidden="true" /> : application.is_published ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
                          {application.is_published ? "下架" : "发布"}
                        </button>
                        <button className="icon-button compact-button danger-button" type="button" onClick={() => deleteApplication(application)} disabled={appBusy}>
                          {appBusy ? <Loader2 className="spin" size={16} aria-hidden="true" /> : <Trash2 size={16} aria-hidden="true" />}
                          删除
                        </button>
                      </div>
                    </td>
                  </tr>
                  <tr className="admin-app-template-row">
                    <td colSpan={7}>
                      <div className="admin-app-template-panel">
                        <div className="admin-app-template-header">
                          <div>
                            <strong>应用示例</strong>
                            <span>{examples.length > 0 ? `该应用下共有 ${examples.length} 条应用示例。` : "该应用下还没有应用示例。"}</span>
                          </div>
                          <button
                            className="secondary-button compact-button"
                            type="button"
                            onClick={() => setExampleDialog({ mode: "create", application })}
                          >
                            <Plus size={16} aria-hidden="true" />
                            新增应用示例
                          </button>
                        </div>

                        {examples.length > 0 ? (
                          <div className="admin-app-template-list">
                            {examples.map((example) => {
                              const exampleBusy = busyId === `example:${example.id}`;

                              return (
                                <div className="admin-app-template-item" key={example.id}>
                                  <div>
                                    <strong>{example.title}</strong>
                                    <span>
                                      {example.category} / {example.style_label}
                                    </span>
                                  </div>
                                  <span className={`status-pill ${example.is_published ? "paid" : "cancelled"}`}>
                                    {example.is_published ? "已发布" : "已下架"}
                                  </span>
                                  <div className="inline-controls">
                                    <button
                                      className="icon-button compact-button"
                                      type="button"
                                      onClick={() => setExampleDialog({ mode: "edit", application, example })}
                                      disabled={exampleBusy}
                                    >
                                      <Edit3 size={16} aria-hidden="true" />
                                      编辑
                                    </button>
                                    <button
                                      className="icon-button compact-button"
                                      type="button"
                                      onClick={() => submitExampleUpdate(application, example, !example.is_published)}
                                      disabled={exampleBusy}
                                    >
                                      {exampleBusy ? <Loader2 className="spin" size={16} aria-hidden="true" /> : example.is_published ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
                                      {example.is_published ? "下架" : "发布"}
                                    </button>
                                    <button className="icon-button compact-button danger-button" type="button" onClick={() => deleteExample(application, example)} disabled={exampleBusy}>
                                      {exampleBusy ? <Loader2 className="spin" size={16} aria-hidden="true" /> : <Trash2 size={16} aria-hidden="true" />}
                                      删除
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                </Fragment>
              );
            })}
            {applications.length === 0 ? (
              <tr>
                <td colSpan={7}>暂无应用。点击“新增应用”创建第一个用户端应用入口。</td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {dialog ? <ApplicationModal state={dialog} onClose={() => setDialog(null)} /> : null}
      {exampleDialog ? <ApplicationExampleModal state={exampleDialog} onClose={() => setExampleDialog(null)} /> : null}
    </>
  );
}
