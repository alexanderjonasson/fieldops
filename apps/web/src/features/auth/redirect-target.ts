/**
 * The in-app path to return to after signing in, from `?redirect=`. Only same-site paths are
 * allowed, so the parameter cannot send the user to another site (open redirect).
 */
export function redirectTarget(search: URLSearchParams): string | null {
  const target = search.get("redirect");
  if (!target?.startsWith("/") || target.startsWith("//") || target.startsWith("/\\")) return null;
  return target;
}

/** The sign-in URL that brings the user back to `path` afterwards. */
export function signInPath(path: string): string {
  return path === "/" ? "/sign-in" : `/sign-in?redirect=${encodeURIComponent(path)}`;
}
