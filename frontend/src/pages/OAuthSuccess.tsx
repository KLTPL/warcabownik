import { useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/context/auth-context";
import { takeReturnTo } from "@/lib/returnTo";

export function OAuthSuccess() {
  const [searchParams] = useSearchParams();
  const { login } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    const token = searchParams.get("token");
    if (token) {
      login(token);
      navigate(takeReturnTo(), { replace: true });
    } else {
      navigate("/auth", { replace: true });
    }
  }, [searchParams, login, navigate]);

  return null;
}
