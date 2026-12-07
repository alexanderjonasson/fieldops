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
import { roleLabel } from "../navigation";

export function UserMenu({ me }: { me: MeResponse }) {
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
        <Button variant="ghost" className="max-w-full justify-between gap-2">
          <span className="truncate">{me.user.name}</span>
          <ChevronDown aria-hidden="true" />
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
