import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface SectionCardProps {
  icon: LucideIcon;
  title: string;
  description: string;
  /** Shown at the right of the title, e.g. a count badge. */
  aside?: ReactNode;
  children: ReactNode;
}

/** Sub-page card with the icon-tile header the Security page uses. */
export function SectionCard({
  icon: Icon,
  title,
  description,
  aside,
  children,
}: SectionCardProps) {
  return (
    <Card className="border-2 shadow-sm">
      <CardHeader className="space-y-1">
        <div className="flex items-center gap-3">
          <div className="hidden sm:block shrink-0 p-2.5 rounded-xl bg-primary/10 text-primary border border-primary/20">
            <Icon className="w-6 h-6" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-3">
              <CardTitle className="min-w-0 text-xl sm:text-2xl font-bold tracking-tight">
                {title}
              </CardTitle>
              {aside}
            </div>
            <CardDescription>{description}</CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">{children}</CardContent>
    </Card>
  );
}
