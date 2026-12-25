export type WorkspaceSection = "home" | "inbox" | "resources" | "folders" | "tags" | "notes" | "search" | "settings";

/** 将详情深链归入稳定的主导航，避免阅读或问答时侧栏失去当前位置。 */
export function workspaceSection(pathname: string): WorkspaceSection {
  const page = pathname.split(/[/?]/, 1)[0];
  if (["resource", "source", "question"].includes(page)) return "resources";
  if (["topic", "topic-source"].includes(page)) return "folders";
  if (["home", "inbox", "resources", "folders", "tags", "notes", "search", "settings"].includes(page)) {
    return page as WorkspaceSection;
  }
  return "home";
}

/** 标签筛选写入地址，返回列表或刷新后可恢复相同上下文。 */
export function tagFilterHash(pathname: string, tagId: string) {
  const route = pathname.split("?", 1)[0];
  return `${route}${tagId ? `?tag=${encodeURIComponent(tagId)}` : ""}`;
}

/** 分页游标写入地址，打开详情或使用浏览器返回时仍回到原列表页。 */
export function cursorFilterHash(pathname: string, cursor?: string) {
  const [route, params = ""] = pathname.split("?", 2);
  const query = new URLSearchParams(params);
  if (cursor) query.set("cursor", cursor);
  else query.delete("cursor");
  const suffix = query.toString();
  return suffix ? `${route}?${suffix}` : route;
}

/** 资料详情携带当前列表地址，返回时保留标签筛选等上下文。 */
export function resourceDetailHash(resourceId: string, from: string) {
  return `/resource/${resourceId}?from=${encodeURIComponent(from)}`;
}

/** 规范化详情返回地址：兼容 #/resources 与 #resources 两种写法，非法值退回全部资料页。 */
export function detailReturnHref(value: string | null): string {
  if (!value || !value.startsWith("#") || value.startsWith("#//")) return "#/resources";
  return value.startsWith("#/") ? value : `#/${value.slice(1)}`;
}
