import type { ReactNode } from "react";

interface UserListItemProps {
  username: string;
  subtitle?: string;
  /** Buttons at the right end of the row. */
  children?: ReactNode;
}

/** One user in a friends, requests or blocked list. */
export function UserListItem({
  username,
  subtitle,
  children,
}: UserListItemProps) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3 first:pt-0 last:pb-0">
      <UserAvatar username={username} />
      <div className="min-w-32 flex-1 space-y-0.5">
        <p className="truncate font-medium">{username}</p>
        {subtitle && (
          <p className="text-sm text-muted-foreground">{subtitle}</p>
        )}
      </div>
      {children && (
        <div className="ml-auto flex shrink-0 items-center gap-1">{children}</div>
      )}
    </li>
  );
}

export function UserAvatar({ username }: { username: string }) {
  return (
    <span
      aria-hidden
      className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary font-heading text-lg font-semibold uppercase"
    >
      {username.charAt(0)}
    </span>
  );
}
