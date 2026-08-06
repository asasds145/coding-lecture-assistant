export function studentRouteConfig(urlValue) {
  const url = new URL(urlValue, "http://localhost/");
  const pathMatch = url.pathname.match(/^\/session\/([^/]+)\/?$/);
  let pathSession = "";
  if (pathMatch) {
    try { pathSession = decodeURIComponent(pathMatch[1]); } catch { pathSession = ""; }
  }
  return {
    sessionId: url.searchParams.get("sessionId") || pathSession || "default",
    code: url.searchParams.get("code") || url.searchParams.get("accessCode") || "",
  };
}
