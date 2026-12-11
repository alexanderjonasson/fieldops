import type { DemoRole } from "@fieldops/shared";
import { Loader2 } from "lucide-react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { FormAlert } from "@/features/auth/form-alert";
import { cn } from "@/lib/utils";
import { Brand } from "@/shared/ui/brand";
import { ThemeToggle } from "@/shared/ui/theme-toggle";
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

/** Public start page at / for visitors without a session (docs/design/landing.svg). */
export function LandingPage() {
  const demo = useStartDemo();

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
        <div className="bg-primary-foreground text-white">
          <div className="mx-auto max-w-7xl px-4 pt-12 pb-10 md:pt-16">
            <p className="font-mono text-xs tracking-wide text-white/60 uppercase">
              Dispatch board · today
            </p>
            <h1 className="mt-3 max-w-2xl text-3xl leading-tight font-semibold tracking-tight md:text-4xl">
              Service orders from dispatch to done
            </h1>
            <p className="mt-3 max-w-2xl text-white/70">
              For companies that service drill rigs, excavators and loaders out on site. Every
              order, every technician and every drive between sites, on one board.
            </p>
            <DispatchBoard />
          </div>
        </div>

        <section aria-labelledby="demo-heading" className="mx-auto max-w-7xl px-4 py-12 md:py-16">
          <h2 id="demo-heading" className="text-xl font-semibold tracking-tight">
            Open the demo
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            You get your own company with sample orders. It is deleted after 24 hours.
          </p>
          {demo.isError ? (
            <div className="mt-4 max-w-xl">
              <FormAlert>{demoFailureMessage(demo.error)}</FormAlert>
            </div>
          ) : null}
          <ul className="mt-8 grid gap-8 md:grid-cols-3 md:gap-0 md:divide-x">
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
        </section>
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

type Slot = "done" | "active" | "waiting" | "planned" | "travel";

/** One row per technician; each slot is [start, length, kind, label] in half hours from 07:00. */
const board: { name: string; slots: [number, number, Slot, string][] }[] = [
  {
    name: "Ali Karimi",
    slots: [
      [0, 2, "travel", "Drive"],
      [2, 4, "done", "WO-2041 · SmartROC T35 #03"],
      [6, 1, "travel", ""],
      [7, 5, "active", "WO-2044 · FlexiROC T15 #02 · leak on boom"],
      [12, 1, "travel", ""],
      [13, 5, "planned", "WO-2047 · Cat 320 #07"],
    ],
  },
  {
    name: "Lina Sjöberg",
    slots: [
      [0, 8, "active", "WO-2039 · Boomer S2 #11 · Mine, level 540"],
      [9, 3, "waiting", "WO-2040 · EC220E #04 · hose on order"],
      [14, 4, "planned", "WO-2048 · L120H #09"],
    ],
  },
  {
    name: "Mehmet Aydin",
    slots: [
      [1, 2, "travel", "Drive"],
      [3, 4, "done", "WO-2042 · 500 h service · A30G #02"],
      [8, 5, "active", "WO-2045 · Cat 336 #10 · slew ring noise"],
      [13, 1, "travel", ""],
      [14, 3, "planned", "WO-2050 · EC300E #01"],
    ],
  },
  {
    name: "Noor Haddad",
    slots: [
      [0, 3, "travel", "Drive to Gällivare"],
      [3, 7, "active", "WO-2043 · PowerROC T30 #05 · feed beam hose"],
      [11, 2, "travel", "Drive"],
      [13, 5, "planned", "WO-2049 · SmartROC D65 #12"],
    ],
  },
];

const slotClass: Record<Slot, string> = {
  done: "bg-white/10 text-white/60",
  active: "bg-primary font-medium text-primary-foreground",
  waiting: "bg-orange-400/25 text-orange-100 ring-1 ring-orange-300/50 ring-inset",
  planned: "bg-sky-400/20 text-sky-100 ring-1 ring-sky-300/40 ring-inset",
  travel:
    "bg-[repeating-linear-gradient(-45deg,rgb(255_255_255/0.09)_0_4px,transparent_4px_9px)] text-white/50",
};

const legend: [Slot, string][] = [
  ["active", "In progress"],
  ["planned", "Assigned"],
  ["waiting", "Waiting for parts"],
  ["done", "Completed"],
  ["travel", "Travel"],
];

const hours = [7, 8, 9, 10, 11, 12, 13, 14, 15];
// The "now" line at 10:30, seven half hours after 07:00.
const now = 7;

/**
 * A day on the dispatch board, the screen a dispatcher works from. Hidden from screen readers:
 * the heading and text above already say what it shows.
 */
function DispatchBoard() {
  return (
    <div aria-hidden="true" className="mt-10 select-none">
      <div className="overflow-x-auto rounded-md border border-white/15 [scrollbar-width:none] pointer-fine:[scrollbar-width:thin]">
        <div className="relative grid min-w-[52rem] grid-cols-[9rem_repeat(18,minmax(0,1fr))] text-xs">
          <div
            className="sticky left-0 z-20 border-b border-white/15 bg-primary-foreground"
            style={{ gridRow: 1, gridColumn: 1 }}
          />
          {hours.map((hour, index) => (
            <div
              key={hour}
              className="border-b border-l border-white/15 px-2 py-2 font-mono text-white/50"
              style={{ gridRow: 1, gridColumn: `${index * 2 + 2} / span 2` }}
            >
              {String(hour).padStart(2, "0")}:00
            </div>
          ))}
          {board.map((row, index) => (
            <div key={row.name} className="contents">
              <div
                className="sticky left-0 z-20 flex items-center border-b border-white/10 bg-primary-foreground px-3 py-3 font-medium text-white/90"
                style={{ gridRow: index + 2, gridColumn: 1 }}
              >
                {row.name}
              </div>
              <div
                className="border-b border-white/10"
                style={{ gridRow: index + 2, gridColumn: "2 / -1" }}
              />
              {row.slots.map(([start, length, kind, label], slot) => (
                <div
                  key={start}
                  className="flex items-center px-0.5 py-1.5"
                  style={{ gridRow: index + 2, gridColumn: `${start + 2} / span ${length}` }}
                >
                  <span
                    className={cn(
                      "block w-full truncate rounded-sm px-2 py-1.5",
                      "animate-reveal-x motion-reduce:animate-none",
                      slotClass[kind],
                    )}
                    // The day fills in row by row, left to right.
                    style={{ animationDelay: `${150 + index * 90 + slot * 70}ms` }}
                  >
                    {label}
                  </span>
                </div>
              ))}
            </div>
          ))}
          <div
            className="pointer-events-none z-10 animate-in border-l-2 border-primary delay-700 duration-500 fill-mode-both fade-in-0 motion-reduce:animate-none"
            style={{ gridRow: `1 / ${board.length + 2}`, gridColumn: now + 2 }}
          />
        </div>
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs text-white/60">
        {legend.map(([kind, label]) => (
          <li key={kind} className="flex items-center gap-2">
            <span className={cn("size-3 rounded-sm", slotClass[kind])} />
            {label}
          </li>
        ))}
        <li className="flex items-center gap-2">
          <span className="h-3 border-l-2 border-primary" />
          Now
        </li>
      </ul>
    </div>
  );
}
