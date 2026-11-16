export function getSafeRedirect(
  redirectParam: unknown,
  fallback = "/",
): string {
  if (typeof redirectParam !== "string") return fallback;

  if (
    !redirectParam.startsWith("/") ||
    redirectParam.startsWith("//") ||
    redirectParam.startsWith("/\\")
  ) {
    return fallback;
  }

  return redirectParam;
}
