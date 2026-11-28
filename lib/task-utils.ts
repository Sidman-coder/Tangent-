interface ResourceClickResource {
  label: string
  url: string
}

interface ResourceClickTask {
  id?: string
  title?: string
  planId?: string | null
}

export function handleResourceClick(resource: ResourceClickResource, task: ResourceClickTask): void {
  window.open(resource.url, "_blank", "noopener,noreferrer")
}

/** Links worth showing: real http(s) URLs. Live 2026-11-28: 72 older Canvas
 *  tasks still hold "[object Object]" (saved before the sync fix, and Canvas
 *  no longer lists them, so the real link can't be recovered); their dead
 *  "View in Canvas" buttons are hidden instead of opening nothing. */
export function usableResources<T extends { url: string }>(resources: readonly T[] | undefined): T[] {
  return (resources ?? []).filter((r) => /^https?:\/\//i.test(String(r.url).trim()));
}
