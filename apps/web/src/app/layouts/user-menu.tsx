import type { MeResponse } from "@fieldops/shared";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronDown, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { signOut } from "@/features/auth/auth-api";
import { cn } from "@/lib/utils";
import { Initials } from "@/shared/ui/initials";
import { roleLabel } from "../navigation";

export function UserMenu({
  me,
  className,
  onDark = false,
  compact = false,
}: {
  me: MeResponse;
  className?: string;
  /** On the dark sidebar or top bar. */
  onDark?: boolean;
  /** Only the initials, for the narrow mobile top bar. */
  compact?: boolean;
}) {
  const queryClient = useQueryClient();

  const onSignOut = async () => {
    await signOut();
    // Drop the old session's cached data, then a full page load starts clean.
    queryClient.clear();
    window.location.assign("/sign-in");
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          className={cn(
            "h-auto max-w-full justify-start gap-2 px-2 py-1.5",
            onDark &&
              "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
            className,
          )}
        >
          <Initials
            name={me.user.name}
            className="size-7 bg-primary text-xs text-primary-foreground"
          />
          {compact ? (
            <span className="sr-only">{me.user.name}</span>
          ) : (
            <>
              <span className="min-w-0 flex-1 text-left">
                <span className="block truncate text-sm font-medium">{me.user.name}</span>
                <span className="block truncate text-xs opacity-70">{roleLabel[me.role]}</span>
              </span>
              <ChevronDown aria-hidden="true" className="opacity-70" />
            </>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="font-normal">
          <div className="truncate font-medium">{me.user.name}</div>
          <div className="truncate text-muted-foreground">{me.user.email}</div>
          <div className="truncate text-muted-foreground">
            {roleLabel[me.role]} · {me.organization.name}
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void onSignOut()}>
          <LogOut aria-hidden="true" />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
