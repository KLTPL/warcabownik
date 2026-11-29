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
    <li className="flex items-center gap-3 rounded-lg border p-3">
      <UserAvatar username={username} />
      <div className="flex-1 min-w-0 space-y-0.5">
        <p className="truncate font-medium">{username}</p>
        {subtitle && (
          <p className="text-xs text-muted-foreground">{subtitle}</p>
        )}
      </div>
      {children && (
        <div className="flex shrink-0 items-center gap-1">{children}</div>
      )}
    </li>
  );
}

export function UserAvatar({ username }: { username: string }) {
  return (
    <span
      aria-hidden
      className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary border border-primary/20 font-semibold uppercase"
    >
      {username.charAt(0)}
    </span>
  );
}
