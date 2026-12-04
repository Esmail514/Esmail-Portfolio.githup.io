const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
export const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "";

export function assetPath(path: string) {
  return path.startsWith("/") ? `${basePath}${path}` : path;
}
