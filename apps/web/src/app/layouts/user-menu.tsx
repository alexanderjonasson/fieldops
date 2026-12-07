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
import { roleLabel } from "../navigation";

export function UserMenu({ me }: { me: MeResponse }) {
  const queryClient = useQueryClient();

  const signOut = async () => {
    // Better Auth's own endpoint clears the session cookie. Then drop all cached data.
    await fetch("/api/auth/sign-out", { method: "POST", credentials: "same-origin" });
    queryClient.clear();
    window.location.assign("/");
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
        <DropdownMenuItem onSelect={() => void signOut()}>
          <LogOut aria-hidden="true" />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
