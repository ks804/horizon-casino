const PROTECTED = ["/lobby", "/games", "/me", "/ranking"];

function matches(path: string, base: string): boolean {
  return path === base || path.startsWith(`${base}/`);
}

export function resolveAccess(i: {
  path: string;
  signedIn: boolean;
  onboarded: boolean;
}): string | null {
  const { path, signedIn, onboarded } = i;
  if (PROTECTED.some((p) => matches(path, p))) {
    if (!signedIn) return "/login";
    return onboarded ? null : "/onboarding";
  }
  if (path === "/onboarding") {
    if (!signedIn) return "/login";
    return onboarded ? "/lobby" : null;
  }
  if (path === "/" || path === "/login") {
    if (!signedIn) return null;
    return onboarded ? "/lobby" : "/onboarding";
  }
  return null;
}
