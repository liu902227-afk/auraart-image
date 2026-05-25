import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

type CreatePageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

const editIntentIds = new Set(["product", "outfit", "id-photo", "retouch", "style", "product-replace", "background"]);

function firstParam(value?: string | string[]) {
  return Array.isArray(value) ? value[0] : value;
}

function appendParams(params: URLSearchParams, key: string, value: string | string[] | undefined) {
  if (typeof value === "undefined" || key === "mode") {
    return;
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      params.append(key, item);
    }
    return;
  }

  params.set(key, value);
}

export default async function CreatePage({ searchParams }: CreatePageProps) {
  const resolvedSearchParams = (await searchParams) ?? {};
  const mode = firstParam(resolvedSearchParams.mode);
  const intent = firstParam(resolvedSearchParams.intent);
  const shouldOpenEdit =
    mode === "edit" ||
    Boolean(firstParam(resolvedSearchParams.jobId)) ||
    Boolean(firstParam(resolvedSearchParams.assetId)) ||
    (typeof intent === "string" && editIntentIds.has(intent));
  const params = new URLSearchParams();

  for (const [key, value] of Object.entries(resolvedSearchParams)) {
    appendParams(params, key, value);
  }

  const query = params.toString();
  redirect(`${shouldOpenEdit ? "/edit" : "/generate"}${query ? `?${query}` : ""}`);
}
