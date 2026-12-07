import { Outlet, Link, useLocation } from "react-router-dom";
import { LogIn, History, LayoutDashboard, Sun, Moon, Users, type LucideIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import { useAuth } from "@/context/auth-context";
import { useTheme } from "@/context/theme-context";
import { useServiceWarmup } from "@/hooks/useServiceWarmup";
import { WarmupBanner } from "@/components/WarmupBanner";
import { LanguageToggle } from "@/components/LanguageToggle";
import { AccountMenu } from "@/components/AccountMenu";
import { useFriendNotifications } from "@/hooks/useFriendNotifications";
import { useFriendsControllerListRequests } from "@/api/endpoints/friends/friends";

/** A checker seen from above: the brand mark beside the name. */
function BrandMark({ className = "size-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={`${className} shrink-0 text-primary`}>
      <circle cx="12" cy="12" r="11" fill="currentColor" />
      <circle cx="12" cy="12" r="7.5" fill="none" stroke="var(--color-background)" strokeOpacity=".45" strokeWidth="1.25" />
      <circle cx="12" cy="12" r="3.5" fill="none" stroke="var(--color-background)" strokeOpacity=".3" strokeWidth="1" />
    </svg>
  );
}

interface NavTabProps {
  to: string;
  label: string;
  icon: LucideIcon;
  active: boolean;
  badge?: number;
  ariaLabel?: string;
}

/** A plain text tab; the current page carries a 2px brass bar on the header's bottom line. */
function NavTab({ to, label, icon: Icon, active, badge = 0, ariaLabel }: NavTabProps) {
  return (
    <Link
      to={to}
      aria-current={active ? "page" : undefined}
      aria-label={ariaLabel ?? label}
      className={`relative flex h-16 items-center gap-2 rounded-md px-3 text-sm focus-visible:outline-offset-[-10px] font-medium transition-colors duration-150 after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full ${
        active
          ? "text-foreground after:bg-primary"
          : "text-muted-foreground hover:text-foreground"
      }`}
    >
      {/* Phones get the icon alone so the actions fit; wider screens read the word. */}
      <Icon className="size-[18px] sm:hidden" aria-hidden />
      <span className="hidden sm:inline">{label}</span>
      {badge > 0 && (
        <span
          aria-hidden
          className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-primary px-1 text-xs font-semibold tabular-nums text-primary-foreground max-sm:absolute max-sm:top-3 max-sm:right-0.5"
        >
          {badge}
        </span>
      )}
    </Link>
  );
}

export function Layout() {
  const { isLoggedIn } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const warmupPhase = useServiceWarmup();
  const { t } = useTranslation();
  useFriendNotifications();
  const { data: friendRequests } = useFriendsControllerListRequests({
    query: { enabled: isLoggedIn },
  });
  const pendingRequests = friendRequests?.incoming.length ?? 0;

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-50 w-full border-b bg-background">
        <div className="container mx-auto flex h-16 items-center justify-between gap-2 px-4">
          <Link
            to="/"
            aria-label={t("brand")}
            className="flex min-w-0 items-center gap-2.5 rounded-md"
          >
            <BrandMark />
            {/* The narrowest phones get the mark alone so the actions fit. */}
            <span className="hidden truncate font-heading text-xl font-bold tracking-tight min-[400px]:inline">
              {t("brand")}
            </span>
          </Link>

          <div className="flex shrink-0 items-center gap-1 sm:gap-3">
            {isLoggedIn ? (
              <>
                <nav className="flex items-center">
                  <NavTab
                    to="/"
                    label={t("nav.dashboard")}
                    icon={LayoutDashboard}
                    active={location.pathname === "/"}
                  />
                  <NavTab
                    to="/history"
                    label={t("nav.history")}
                    icon={History}
                    active={location.pathname === "/history"}
                  />
                  <NavTab
                    to="/friends"
                    label={t("nav.friends")}
                    icon={Users}
                    active={location.pathname.startsWith("/friends")}
                    badge={pendingRequests}
                    ariaLabel={
                      pendingRequests > 0
                        ? t("nav.friendsWithRequests", { count: pendingRequests })
                        : undefined
                    }
                  />
                </nav>

                <AccountMenu />
              </>
            ) : (
              <Link
                to="/auth"
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                <LogIn />
                {t("nav.signIn")}
              </Link>
            )}

            <div className="flex items-center">
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={toggleTheme}
                aria-label={
                  theme === "dark"
                    ? t("nav.switchToLight")
                    : t("nav.switchToDark")
                }
                className="text-muted-foreground hover:text-foreground"
              >
                {theme === "dark" ? <Sun /> : <Moon />}
              </Button>

              {/* Language toggle last: it stays put when a switch changes the label widths */}
              <LanguageToggle />
            </div>
          </div>
        </div>
      </header>

      <WarmupBanner phase={warmupPhase} />

      <main className="flex-1 container mx-auto p-4 sm:p-6 md:p-8">
        <Outlet />
      </main>

      <footer className="border-t">
        <div className="container mx-auto flex items-center gap-2.5 px-4 py-6 text-xs text-muted-foreground">
          <BrandMark className="size-4" />
          <p>{t("nav.footer", { year: new Date().getFullYear() })}</p>
        </div>
      </footer>
    </div>
  );
}
