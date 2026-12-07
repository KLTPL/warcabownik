import { useId, type ReactNode } from "react";

interface SectionCardProps {
  title: string;
  description: string;
  /** Shown at the right of the title, e.g. a count badge. */
  aside?: ReactNode;
  children: ReactNode;
}

/** One titled panel of a sub-page, same surface as the history list. */
export function SectionCard({
  title,
  description,
  aside,
  children,
}: SectionCardProps) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className="space-y-4 rounded-xl border bg-card p-5 sm:p-6"
    >
      <header className="space-y-1">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id={id} className="text-xl font-semibold">
            {title}
          </h2>
          {aside}
        </div>
        <p className="text-sm text-muted-foreground">{description}</p>
      </header>
      {children}
    </section>
  );
}
