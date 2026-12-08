import type { DemoRole } from "@fieldops/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { FormAlert } from "@/features/auth/form-alert";
import { meQueryKey } from "@/features/session/use-me";
import { demoFailureMessage, startDemo } from "./demo-api";

const demoRoles: { role: DemoRole; title: string; text: string }[] = [
  {
    role: "dispatcher",
    title: "Dispatcher",
    text: "Create work orders, assign technicians and follow every order in one list.",
  },
  {
    role: "technician",
    title: "Technician",
    text: "See today's orders on your phone, tick the checklist and log time.",
  },
  {
    role: "customer",
    title: "Customer",
    text: "See your machines and their service history, and request a service visit.",
  },
];

/** Public start page at / for visitors without a session (docs/design/landing.svg). */
export function LandingPage() {
  const queryClient = useQueryClient();
  const demo = useMutation({
    mutationFn: startDemo,
    // Root swaps this page for the app as soon as the session is in the cache.
    onSuccess: (me) => queryClient.setQueryData(meQueryKey, me),
  });

  return (
    <div className="min-h-svh bg-background">
      <header className="border-b">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <span className="flex-1 text-lg font-semibold tracking-tight">FieldOps</span>
          <nav aria-label="Site" className="flex items-center gap-1">
            <Button asChild variant="ghost">
              <a href="https://github.com/alexanderjonasson/fieldops">GitHub</a>
            </Button>
            <Button asChild variant="ghost">
              <Link to="/sign-in">Sign in</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/sign-up">Sign up</Link>
            </Button>
          </nav>
        </div>
      </header>

      <main id="main" className="mx-auto max-w-5xl px-4 py-12 md:py-20">
        <h1 className="max-w-2xl text-3xl font-semibold tracking-tight md:text-4xl">
          Service orders from dispatch to done
        </h1>
        <p className="mt-4 max-w-2xl text-lg text-muted-foreground">
          Dispatchers create and assign work orders, technicians complete them on their phones, and
          customers follow their machines and orders in a portal.
        </p>

        <section aria-labelledby="demo-heading" className="mt-12">
          <h2 id="demo-heading" className="text-xl font-semibold tracking-tight">
            Try the live demo as…
          </h2>
          {demo.isError ? (
            <div className="mt-4">
              <FormAlert>{demoFailureMessage(demo.error)}</FormAlert>
            </div>
          ) : null}
          <ul className="mt-4 grid gap-4 md:grid-cols-3">
            {demoRoles.map(({ role, title, text }) => {
              const starting = demo.isPending && demo.variables === role;
              return (
                <li key={role} className="flex flex-col rounded-xl border bg-card p-6 shadow-sm">
                  <h3 className="font-semibold">{title}</h3>
                  <p className="mt-2 flex-1 text-sm text-muted-foreground">{text}</p>
                  <Button
                    className="mt-6"
                    disabled={demo.isPending}
                    onClick={() => demo.mutate(role)}
                  >
                    {starting ? <Loader2 aria-hidden="true" className="animate-spin" /> : null}
                    {starting ? "Starting demo…" : `Open as ${title.toLowerCase()}`}
                  </Button>
                </li>
              );
            })}
          </ul>
          <p className="mt-6 text-sm text-muted-foreground">
            You get your own demo company with sample data. Nothing is shared with other visitors,
            and it is deleted after 24 hours.
          </p>
        </section>
      </main>
    </div>
  );
}
