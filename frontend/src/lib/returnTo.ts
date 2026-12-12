const KEY = "returnTo";

/**
 * Where to go once signed in. Kept in sessionStorage, not router state, so
 * it survives the OAuth round trip through the provider and the server.
 */
export function rememberReturnTo(path: string): void {
  sessionStorage.setItem(KEY, path);
}

/**
 * The remembered path, cleared once read, or "/" when there is none. Only
 * same-site paths count: "//host" would leave the site.
 */
export function takeReturnTo(): string {
  const path = sessionStorage.getItem(KEY);
  sessionStorage.removeItem(KEY);
  return path?.startsWith("/") && !path.startsWith("//") ? path : "/";
}
