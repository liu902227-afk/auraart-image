"use client";

import Link from "next/link";
import { ArrowRight, Copy, Search, Tags, X } from "lucide-react";
import { useMemo, useState } from "react";

import type { ApplicationMode, ApplicationPromptExample, PromptTemplate } from "@/lib/db/types";
import { buildApplicationExampleUseHref, buildPromptTemplateUseHref } from "@/lib/prompt-template-links";

type TemplateLibraryItem = PromptTemplate | ApplicationPromptExample;

function coverUrl(template: TemplateLibraryItem) {
  return `${template.cover_url}?v=${encodeURIComponent(template.updated_at)}`;
}

function coverThumbnailUrl(template: TemplateLibraryItem) {
  return `${template.cover_thumbnail_url ?? `${template.cover_url}?variant=thumbnail`}&v=${encodeURIComponent(template.updated_at)}`;
}

function matchesTemplate(template: TemplateLibraryItem, query: string, category: string) {
  const normalizedQuery = query.trim().toLowerCase();
  const categoryMatched = category === "全部" || template.category === category;

  if (!categoryMatched) {
    return false;
  }

  if (!normalizedQuery) {
    return true;
  }

  return [template.title, template.category, template.style_label, template.prompt, ...template.tags]
    .join(" ")
    .toLowerCase()
    .includes(normalizedQuery);
}

export function PromptTemplateLibrary({
  templates,
  source = "prompt-template",
  useMode = "generate"
}: {
  templates: TemplateLibraryItem[];
  source?: "prompt-template" | "application-example";
  useMode?: ApplicationMode;
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("全部");
  const [selectedTemplate, setSelectedTemplate] = useState<TemplateLibraryItem | null>(null);
  const [copiedId, setCopiedId] = useState("");
  const categories = useMemo(() => ["全部", ...Array.from(new Set(templates.map((template) => template.category)))], [templates]);
  const visibleTemplates = useMemo(
    () => templates.filter((template) => matchesTemplate(template, query, category)),
    [templates, query, category]
  );

  async function copyPrompt(template: TemplateLibraryItem) {
    try {
      await navigator.clipboard.writeText(template.prompt);
      setCopiedId(template.id);
      window.setTimeout(() => setCopiedId((current) => (current === template.id ? "" : current)), 1800);
    } catch {
      setCopiedId("");
      window.alert("复制失败，请手动选择 Prompt。");
    }
  }

  return (
    <>
      <section className="template-library-toolbar" aria-label="应用案例筛选">
        <label className="template-search-field">
          <Search size={18} aria-hidden="true" />
          <span className="sr-only">搜索应用案例</span>
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索标题、风格、标签或 Prompt" />
        </label>
        <div className="template-category-tabs" aria-label="应用案例分类">
          {categories.map((item) => (
            <button key={item} className={category === item ? "active" : ""} type="button" onClick={() => setCategory(item)}>
              {item}
            </button>
          ))}
        </div>
      </section>

      {visibleTemplates.length > 0 ? (
        <section className="template-grid" aria-label="应用案例列表">
          {visibleTemplates.map((template) => (
            <article className="template-card" key={template.id}>
              <button className="template-cover-button" type="button" onClick={() => setSelectedTemplate(template)} aria-label={`查看应用案例：${template.title}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={coverThumbnailUrl(template)} alt={`${template.title} 示例图`} loading="lazy" />
              </button>
            </article>
          ))}
        </section>
      ) : (
        <div className="empty-state">
          <Tags size={28} aria-hidden="true" />
          <h2>没有匹配应用案例</h2>
          <p>调整搜索词或切换分类后再试。</p>
        </div>
      )}

      {selectedTemplate ? (
        <div className="image-lightbox" role="dialog" aria-modal="true" aria-label="应用案例详情" onMouseDown={() => setSelectedTemplate(null)}>
          <div className="image-lightbox-panel template-detail-panel" onMouseDown={(event) => event.stopPropagation()}>
            <div className="template-detail-cover">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={coverUrl(selectedTemplate)} alt={`${selectedTemplate.title} 示例图`} />
            </div>
            <aside className="image-lightbox-details" aria-label="应用案例信息">
              <div className="image-lightbox-toolbar">
                <div className="status-info">
                  <span className="status-pill paid">{selectedTemplate.category}</span>
                  <span>{selectedTemplate.style_label}</span>
                </div>
                <button className="icon-button compact-button" type="button" onClick={() => setSelectedTemplate(null)} aria-label="关闭详情">
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
              <div className="template-detail-heading">
                <h2>{selectedTemplate.title}</h2>
                {selectedTemplate.tags.length > 0 ? (
                  <div className="template-tag-row">
                    {selectedTemplate.tags.map((tag) => (
                      <span key={tag}>{tag}</span>
                    ))}
                  </div>
                ) : null}
              </div>
              <div className="lightbox-prompt">
                <span>Prompt</span>
                <p>{selectedTemplate.prompt}</p>
              </div>
              <div className="inline-controls image-lightbox-actions">
                <button className="icon-button compact-button" type="button" onClick={() => copyPrompt(selectedTemplate)}>
                  <Copy size={16} aria-hidden="true" />
                  {copiedId === selectedTemplate.id ? "已复制" : "复制 Prompt"}
                </button>
                <Link
                  className="primary-button compact-button"
                  href={source === "application-example"
                    ? buildApplicationExampleUseHref(selectedTemplate.id, useMode)
                    : buildPromptTemplateUseHref(selectedTemplate.id, useMode)}
                >
                  套用案例
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </div>
            </aside>
          </div>
        </div>
      ) : null}
    </>
  );
}
