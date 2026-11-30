let redirectStarted = false;

const STAFF_AREAS = [
  "/admin",
  "/doctor",
  "/first-login-password",
  "/imaging",
  "/owner",
  "/reception",
  "/staff-home",
  "/workspace",
];

function stripBasePath(pathname: string, basePath: string): string {
  const base = basePath.replace(/\/+$/, "");
  if (!base) return pathname;
  if (pathname === base) return "/";
  return pathname.startsWith(`${base}/`)
    ? pathname.slice(base.length)
    : pathname;
}

/** Send an expired authenticated route to the login screen for its user area. */
export function redirectAfterSessionExpiry(): void {
  if (typeof window === "undefined" || redirectStarted) return;

  const basePath = process.env.NEXT_BASE_PATH ?? "";
  const pathname = stripBasePath(window.location.pathname, basePath);
  let destination: string | null = null;

  if (pathname === "/portal" || pathname.startsWith("/portal/")) {
    const next = `${pathname}${window.location.search}${window.location.hash}`;
    destination = `${basePath}/login?next=${encodeURIComponent(next)}`;
  } else if (
    STAFF_AREAS.some(
      (area) => pathname === area || pathname.startsWith(`${area}/`),
    )
  ) {
    destination = `${basePath}/staff-login`;
  }

  if (destination) {
    redirectStarted = true;
    window.location.replace(destination);
  }
}
