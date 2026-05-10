export type WorkspaceLayout = "top" | "sidebar";

export const WORKSPACE_LAYOUT_STORAGE_KEY = "planflow-workspace-layout";
export const WORKSPACE_LAYOUT_CHANGE_EVENT = "planflow-workspace-layout-change";
export const DEFAULT_WORKSPACE_LAYOUT: WorkspaceLayout = "sidebar";

export function isWorkspaceLayout(value: string | null | undefined): value is WorkspaceLayout {
  return value === "top" || value === "sidebar";
}

export function resolveWorkspaceLayout(value: string | null | undefined): WorkspaceLayout {
  return isWorkspaceLayout(value) ? value : DEFAULT_WORKSPACE_LAYOUT;
}

export function isMobileWorkspaceUserAgent(userAgent: string | null | undefined): boolean {
  if (!userAgent) return false;
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(userAgent);
}

export function resolveInitialWorkspaceLayout(
  value: string | null | undefined,
  userAgent: string | null | undefined
): WorkspaceLayout {
  return isMobileWorkspaceUserAgent(userAgent) ? "top" : resolveWorkspaceLayout(value);
}
