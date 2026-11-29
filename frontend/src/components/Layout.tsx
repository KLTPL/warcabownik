import { Outlet, Link, useNavigate, useLocation } from "react-router-dom";
import { Crown, LogIn, History, LayoutDashboard, Sun, Moon, Users } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/auth-context";
import { useTheme } from "@/context/theme-context";
import { useServiceWarmup } from "@/hooks/useServiceWarmup";
import { WarmupBanner } from "@/components/WarmupBanner";
import { LanguageToggle } from "@/components/LanguageToggle";
import { AccountMenu } from "@/components/AccountMenu";
import { useFriendNotifications } from "@/hooks/useFriendNotifications";
import { useFriendsControllerListRequests } from "@/api/endpoints/friends/friends";

export function Layout() {
  const { isLoggedIn } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const warmupPhase = useServiceWarmup();
  const { t } = useTranslation();
  useFriendNotifications();
  const { data: friendRequests } = useFriendsControllerListRequests({
    query: { enabled: isLoggedIn },
  });
  const pendingRequests = friendRequests?.incoming.length ?? 0;

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground antialiased">
      {/* Sticky Header with Blur Effect */}
      <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="container mx-auto flex h-16 items-center justify-between px-4">
          
          {/* Logo & Branding */}
          <Link
            to="/"
            aria-label={t("brand")}
            className="flex min-w-0 items-center gap-2.5 font-bold text-base sm:text-xl tracking-tight transition-opacity hover:opacity-90"
          >
            <div className="shrink-0 p-2 rounded-xl bg-primary/10 text-primary border border-primary/20 shadow-sm">
              <Crown className="w-5 h-5" />
            </div>
            {/* The narrowest phones get the logo alone so the actions fit. */}
            <span className="hidden truncate min-[400px]:inline">{t("brand")}</span>
          </Link>

          {/* Navigation & Actions */}
          <div className="flex shrink-0 items-center gap-1 sm:gap-4">
            {isLoggedIn ? (
              <>
                {/* Navigation links for logged-in users */}
                <nav className="flex items-center gap-1 sm:mr-2">
                  <Button
                    variant={location.pathname === "/" ? "secondary" : "ghost"}
                    size="sm"
                    className="gap-2"
                    onClick={() => navigate("/")}
                  >
                    <LayoutDashboard className="w-4 h-4" />
                    <span className="hidden sm:inline">{t("nav.dashboard")}</span>
                  </Button>

                  <Button
                    variant={location.pathname === "/history" ? "secondary" : "ghost"}
                    size="sm"
                    className="gap-2"
                    onClick={() => navigate("/history")}
                  >
                    <History className="w-4 h-4" />
                    <span className="hidden sm:inline">{t("nav.history")}</span>
                  </Button>

                  <Button
                    variant={location.pathname.startsWith("/friends") ? "secondary" : "ghost"}
                    size="sm"
                    className="relative gap-2"
                    onClick={() => navigate("/friends")}
                    aria-label={
                      pendingRequests > 0
                        ? t("nav.friendsWithRequests", { count: pendingRequests })
                        : undefined
                    }
                  >
                    <Users className="w-4 h-4" />
                    <span className="hidden sm:inline">{t("nav.friends")}</span>
                    {pendingRequests > 0 && (
                      <span
                        aria-hidden
                        className="absolute -top-1 -right-1 flex min-w-4 h-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground"
                      >
                        {pendingRequests}
                      </span>
                    )}
                  </Button>
                </nav>

                {/* Account menu: security settings + logout */}
                <AccountMenu />
              </>
            ) : (
              /* Login button */
              <Link to="/auth">
                <Button size="sm" className="gap-2">
                  <LogIn className="w-4 h-4" />
                  {t("nav.signIn")}
                </Button>
              </Link>
            )}

            {/* Theme toggle */}
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              aria-label={
                theme === "dark"
                  ? t("nav.switchToLight")
                  : t("nav.switchToDark")
              }
            >
              {theme === "dark" ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </Button>

            {/* Language toggle last: it stays put when a switch changes the label widths */}
            <LanguageToggle />
          </div>
        </div>
      </header>

      <WarmupBanner phase={warmupPhase} />

      {/* Main content of subpages  */}
      <main className="flex-1 container mx-auto p-4 sm:p-6 md:p-8">
        <Outlet />
      </main>

      {/* Footer */}
      <footer className="border-t py-6 text-center text-xs text-muted-foreground">
        <div className="container mx-auto">
          <p>{t("nav.footer", { year: new Date().getFullYear() })}</p>
        </div>
      </footer>
    </div>
  );
}