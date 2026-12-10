import { NAV_ROUTES, matchRouteRecord } from "@/lib/routes";

export function isNavActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function segmentLabel(pathname: string): string {
  const trimmed = pathname.replace(/\/+$/, "");
  const segment = trimmed.slice(trimmed.lastIndexOf("/") + 1);
  if (segment === "" || segment !== segment.toLowerCase()) return segment;
  return segment.charAt(0).toUpperCase() + segment.slice(1);
}

export function resolveRouteTitle(pathname: string): string {
  const nav = NAV_ROUTES.find((item) => isNavActive(pathname, item.path));
  return nav?.navLabel ?? matchRouteRecord(pathname)?.title ?? segmentLabel(pathname);
}
