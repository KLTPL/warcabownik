import { useEffect } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { rememberReturnTo } from "@/lib/returnTo";

/** Sends a signed-out visitor to sign in, then back to this page. */
export function RedirectToAuth() {
  const { pathname, search } = useLocation();
  // Same commit as <Navigate>'s effect, so it is stored before /auth renders.
  useEffect(() => rememberReturnTo(pathname + search), [pathname, search]);
  return <Navigate to="/auth" replace />;
}
