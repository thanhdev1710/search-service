import { Request } from "express";

export function getAuthContext(req: Request) {
  const viewerIdHeader = (req as any).user?.sub;
  const roleHeader = (req as any).user?.role;

  const viewerId = viewerIdHeader || undefined;
  const isAdmin = roleHeader === "admin";

  return { viewerId, isAdmin };
}
