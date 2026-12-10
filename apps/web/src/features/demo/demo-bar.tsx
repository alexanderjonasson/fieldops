import { demoRoleSchema, type MeResponse } from "@fieldops/shared";
import { useMutation } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import { roleLabel, startPathForRole } from "@/app/navigation";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { switchDemoRole } from "./demo-api";

/** "Demo: viewing as …" above the app in a demo organization: switch role without starting over. */
export function DemoBar({ me }: { me: MeResponse }) {
  const switchRole = useMutation({
    mutationFn: switchDemoRole,
    // A full page load drops the previous role's cached data. It replaces the page the role
    // switch started from, so Back does not return to it as the new role (FO-077).
    onSuccess: (next) => window.location.replace(startPathForRole(next.role)),
  });

  if (!me.organization.isDemo) return null;

  const onValueChange = (value: string) => {
    const role = demoRoleSchema.safeParse(value);
    if (role.success && role.data !== me.role) switchRole.mutate(role.data);
  };

  return (
    <div className="flex flex-wrap items-center gap-x-3 border-b bg-muted px-4 py-1 text-sm">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="sm" disabled={switchRole.isPending}>
            {switchRole.isPending ? "Switching…" : `Demo: viewing as ${roleLabel[me.role]}`}
            <ChevronDown aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuLabel>View the demo as</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={me.role} onValueChange={onValueChange}>
            {demoRoleSchema.options.map((role) => (
              <DropdownMenuRadioItem key={role} value={role}>
                {roleLabel[role]}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      {switchRole.isError ? (
        <p role="alert" className="text-destructive">
          Could not switch role. Please try again.
        </p>
      ) : null}
    </div>
  );
}
