import type { DemoRole } from "@fieldops/shared";
import { ArrowDown, Loader2 } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { FormAlert } from "@/features/auth/form-alert";
import { cn } from "@/lib/utils";
import { Brand } from "@/shared/ui/brand";
import { ThemeToggle } from "@/shared/ui/theme-toggle";
import { useDarkMode } from "@/shared/ui/use-dark-mode";
import { demoFailureMessage, useStartDemo } from "./demo-api";

const demoRoles: { role: DemoRole; place: string; title: string; text: string }[] = [
  {
    role: "dispatcher",
    place: "At the desk",
    title: "Dispatcher",
    text: "Takes the call, creates the order and puts it on a technician's day.",
  },
  {
    role: "technician",
    place: "On site",
    title: "Technician",
    text: "Opens the order on the phone at the rig, ticks the checklist and logs the hours.",
  },
  {
    role: "customer",
    place: "At the contractor",
    title: "Customer",
    text: "Follows the fleet and open orders, and reports a fault with photos.",
  },
];

type ShotProps = {
  name: "order" | "list" | "phone" | "portal";
  width: number;
  height: number;
  alt: string;
  /** The intro's picture is on screen at once: load it first instead of lazily. */
  priority?: boolean;
};

const steps: { place: string; title: string; text: string; facts: string[]; shot: ShotProps }[] = [
  {
    place: "At the desk",
    title: "The call comes in",
    text: "A contractor calls about a drill rig that loses pressure. The dispatcher creates the order for that customer and machine, sets the priority and puts it on a technician's day.",
    facts: ["Every order in one list, filtered by status", "Urgent jobs flagged in the list"],
    shot: {
      name: "list",
      width: 1280,
      height: 800,
      alt: "The work order list with statuses, customers, machines and technicians",
    },
  },
  {
    place: "On site",
    title: "The technician works from the phone",
    text: "At the machine, the technician opens the order, works through the checklist, adds photos of the fault and the finished job, and logs the hours. No paper to type in afterwards.",
    facts: [
      "The customer's address and the machine on the order",
      "The order can't close with checklist items left",
    ],
    shot: {
      name: "phone",
      width: 390,
      height: 720,
      alt: "A technician's active orders on a phone",
    },
  },
  {
    place: "At the contractor",
    title: "The customer follows along",
    text: "The customer sees their own machines and every order on them in a portal, and reports the next fault with photos, without calling the office.",
    facts: ["Only their own machines and orders", "Service requests land as new orders"],
    shot: {
      name: "portal",
      width: 1280,
      height: 600,
      alt: "The customer portal with the customer's orders and their status",
    },
  },
];

const machineFacts: [string, string][] = [
  [
    "Hour meters",
    'Each machine keeps its meter reading. Within 50 hours of the next service it is flagged "Service due".',
  ],
  ["Service history", "Every order on a machine, with hours, checklist and who did the work."],
  [
    "Photos",
    "Of the fault, the rating plate and the finished job, on the order and on the machine.",
  ],
  [
    "Roles",
    "Office, technicians and customers each see what their job needs, and nothing of other companies.",
  ],
];

/** Public start page at / for visitors without a session. */
export function LandingPage() {
  return (
    <div className="min-h-svh bg-background">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-7xl items-center gap-2 px-4 py-3">
          <span className="flex-1">
            <Brand className="text-lg" />
          </span>
          <nav aria-label="Site" className="flex items-center gap-1">
            <Button asChild variant="ghost" className="hidden sm:inline-flex">
              <a href="https://github.com/alexanderjonasson/fieldops">GitHub</a>
            </Button>
            <Button asChild variant="ghost">
              <Link to="/sign-in">Sign in</Link>
            </Button>
          </nav>
          <ThemeToggle />
        </div>
      </header>

      <main id="main">
        <Intro />
        <HowItWorks />
        <BuiltForMachines />
        <Demo />
      </main>

      <footer className="border-t">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-6 text-sm text-muted-foreground">
          <p>FieldOps, a portfolio project by Alexander and Niklas.</p>
          <a
            href="https://github.com/alexanderjonasson/fieldops"
            className="rounded-md underline-offset-4 hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            Source on GitHub
          </a>
        </div>
      </footer>
    </div>
  );
}

function Intro() {
  return (
    <section className="mx-auto grid max-w-7xl items-center gap-10 px-4 pt-12 pb-16 md:pt-20 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14">
      <div className="animate-in duration-500 fill-mode-both fade-in-0 slide-in-from-bottom-2 motion-reduce:animate-none">
        <p className="font-mono text-xs tracking-wide text-muted-foreground uppercase">
          Service orders for heavy machinery
        </p>
        <h1 className="mt-3 text-3xl leading-tight font-semibold tracking-tight md:text-5xl md:leading-[1.1]">
          Service orders from dispatch to done
        </h1>
        <p className="mt-5 text-lg text-muted-foreground">
          FieldOps is for companies that service drill rigs, excavators and loaders out on site. The
          office plans the day, technicians work from their phones at the machine, and customers
          follow every job in their own portal.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Button asChild size="lg">
            <a href="#demo">
              Open the demo
              <ArrowDown aria-hidden="true" />
            </a>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link to="/sign-up">Create your company</Link>
          </Button>
        </div>
        <p className="mt-4 text-sm text-muted-foreground">
          No account needed for the demo. It is deleted after 24 hours.
        </p>
      </div>
      <Frame className="animate-in delay-150 duration-700 fill-mode-both fade-in-0 slide-in-from-bottom-4 motion-reduce:animate-none">
        <Screenshot
          name="order"
          width={1280}
          height={800}
          alt="A work order in FieldOps: customer, machine, technician, checklist and activity"
          priority
        />
      </Frame>
    </section>
  );
}

function HowItWorks() {
  return (
    <section aria-labelledby="how-heading" className="border-y bg-card">
      <div className="mx-auto max-w-7xl px-4 py-16 md:py-20">
        <h2 id="how-heading" className="text-2xl font-semibold tracking-tight md:text-3xl">
          How it works
        </h2>
        <p className="mt-2 max-w-2xl text-muted-foreground">
          One order, three people: from the phone call to the customer seeing the job done.
        </p>
        <ol className="mt-12 grid gap-16 md:gap-20">
          {steps.map((step, index) => (
            <li key={step.title} className="grid items-center gap-8 md:grid-cols-2 md:gap-14">
              {/* Every other step puts its picture on the left. */}
              <div className={cn(index % 2 === 1 && "md:order-2")}>
                <p className="font-mono text-xs tracking-wide text-muted-foreground uppercase">
                  {String(index + 1).padStart(2, "0")} · {step.place}
                </p>
                <h3 className="mt-2 text-xl font-semibold tracking-tight">{step.title}</h3>
                <p className="mt-3 text-muted-foreground">{step.text}</p>
                <ul className="mt-5 grid gap-2 text-sm">
                  {step.facts.map((fact) => (
                    <li key={fact} className="flex gap-3">
                      <span aria-hidden="true" className="mt-2.5 h-px w-4 shrink-0 bg-primary" />
                      {fact}
                    </li>
                  ))}
                </ul>
              </div>
              {step.shot.name === "phone" ? (
                // A phone screenshot is narrow: show it on a panel as wide as the others.
                <div className="flex justify-center rounded-lg bg-muted px-6 pt-8 md:order-1">
                  <Frame className="w-full max-w-64 rounded-b-none border-b-0">
                    <Screenshot {...step.shot} />
                  </Frame>
                </div>
              ) : (
                <Frame>
                  <Screenshot {...step.shot} />
                </Frame>
              )}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function BuiltForMachines() {
  return (
    <section
      aria-labelledby="machines-heading"
      className="mx-auto grid max-w-7xl gap-10 px-4 py-16 md:py-20 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14"
    >
      <div>
        <h2 id="machines-heading" className="text-2xl font-semibold tracking-tight md:text-3xl">
          Built for machines that run on hours
        </h2>
        <p className="mt-3 text-muted-foreground">
          A drill rig is serviced every 250 or 500 hours, not every spring. FieldOps keeps track of
          the machines as well as the orders.
        </p>
      </div>
      <dl className="grid gap-x-10 sm:grid-cols-2">
        {machineFacts.map(([term, description]) => (
          <div key={term} className="border-t py-5">
            <dt className="font-medium">{term}</dt>
            <dd className="mt-1 text-sm text-muted-foreground">{description}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Demo() {
  const demo = useStartDemo();

  return (
    <section id="demo" aria-labelledby="demo-heading" className="scroll-mt-4 border-t bg-card">
      <div className="mx-auto max-w-7xl px-4 py-16 md:py-20">
        <h2 id="demo-heading" className="text-2xl font-semibold tracking-tight md:text-3xl">
          Open the demo
        </h2>
        <p className="mt-2 text-muted-foreground">
          You get your own company with sample orders. It is deleted after 24 hours.
        </p>
        {demo.isError ? (
          <div className="mt-4 max-w-xl">
            <FormAlert>{demoFailureMessage(demo.error)}</FormAlert>
          </div>
        ) : null}
        <p role="status" className="mt-2 min-h-6 text-muted-foreground">
          {demo.isPending
            ? "Starting your demo. If the server was asleep, this can take up to a minute."
            : null}
        </p>
        <ul className="mt-6 grid gap-8 md:grid-cols-3 md:gap-0 md:divide-x">
          {demoRoles.map(({ role, place, title, text }) => {
            const starting = demo.isPending && demo.variables === role;
            return (
              <li key={role} className="flex flex-col md:px-6 md:first:pl-0 md:last:pr-0">
                <p className="font-mono text-xs tracking-wide text-muted-foreground uppercase">
                  {place}
                </p>
                <h3 className="mt-2 text-lg font-semibold">{title}</h3>
                <p className="mt-1 flex-1 text-sm text-muted-foreground">{text}</p>
                <Button
                  variant={role === "dispatcher" ? "default" : "outline"}
                  className="mt-4 self-start"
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
        <p className="mt-12 border-t pt-6 text-sm text-muted-foreground">
          Running a service company?{" "}
          <Link
            to="/sign-up"
            className="font-medium text-foreground underline underline-offset-4 hover:decoration-2"
          >
            Create your company
          </Link>{" "}
          and add your own customers, machines and technicians.
        </p>
      </div>
    </section>
  );
}

/** A screenshot's border and shadow, like a window on the page. */
function Frame({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-lg border bg-background shadow-xl shadow-black/5",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** A real screenshot of the app (public/landing), in the theme the visitor has on. */
function Screenshot({ name, width, height, alt, priority = false }: ShotProps) {
  const dark = useDarkMode();
  return (
    <img
      src={`/landing/${name}-${dark ? "dark" : "light"}.jpg`}
      alt={alt}
      width={width}
      height={height}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : "auto"}
      decoding="async"
      className="block h-auto w-full"
    />
  );
}
