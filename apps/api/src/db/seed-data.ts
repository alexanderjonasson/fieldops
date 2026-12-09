import { randomUUID } from "node:crypto";
import type { Role, WorkOrderStatus } from "@fieldops/shared";

/**
 * Realistic fake data for one organization (FO-056): people, customers, machines and work orders
 * with a history that follows the status machine. Pure and seeded, so the same seed and size
 * give the same names, statuses and dates (only the IDs differ). `seed.ts` writes it.
 */

/** mulberry32: small, fast and good enough for fake data. */
export const createRandom = (seed: number) => {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (min: number, max: number) => min + Math.floor(next() * (max - min + 1));
  const pick = <T>(items: readonly T[]): T => {
    const item = items[Math.floor(next() * items.length)];
    if (item === undefined) throw new Error("pick from an empty list");
    return item;
  };
  /** Picks a key with probability proportional to its weight. */
  const weighted = <K extends string>(weights: Record<K, number>): K => {
    const entries = Object.entries(weights) as [K, number][];
    let roll = next() * entries.reduce((sum, [, weight]) => sum + weight, 0);
    for (const [key, weight] of entries) {
      roll -= weight;
      if (roll < 0) return key;
    }
    return entries[entries.length - 1]![0];
  };
  return { next, int, pick, weighted, chance: (p: number) => next() < p };
};
type Random = ReturnType<typeof createRandom>;

/** Seeded users only: re-seeding deletes every user with this domain. */
export const SEED_EMAIL_DOMAIN = "@seed.fieldops.test";

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

export type SeedUser = { id: string; name: string; email: string; role: Role };
export type SeedCustomer = {
  id: string;
  name: string;
  orgNumber: string;
  address: string;
  contactEmail: string;
  phone: string;
  archivedAt: Date | null;
  createdAt: Date;
};
export type SeedMachine = {
  id: string;
  customerId: string;
  name: string;
  model: string;
  serialNumber: string;
  location: string;
  installedOn: Date;
  createdAt: Date;
};
export type SeedEvent = {
  type: "CREATED" | "ASSIGNED" | "STATUS_CHANGED";
  actorId: string;
  fromStatus: WorkOrderStatus | null;
  toStatus: WorkOrderStatus;
  assigneeId: string | null;
  createdAt: Date;
};
export type SeedWorkOrder = {
  id: string;
  number: number;
  customerId: string;
  machineId: string | null;
  assigneeId: string | null;
  createdById: string;
  title: string;
  description: string;
  status: WorkOrderStatus;
  priority: "LOW" | "NORMAL" | "HIGH" | "URGENT";
  scheduledFor: Date | null;
  completedAt: Date | null;
  version: number;
  createdAt: Date;
  updatedAt: Date;
  events: SeedEvent[];
  checklist: { label: string; doneAt: Date | null; doneById: string | null }[];
  timeEntries: { userId: string; minutes: number; workedOn: Date; note: string }[];
};
export type SeedData = {
  users: SeedUser[];
  customers: SeedCustomer[];
  machines: SeedMachine[];
  workOrders: SeedWorkOrder[];
};

const people: [string, Role][] = [
  ["Anna Lind", "owner"],
  ["Erik Berg", "admin"],
  ["Maria Holm", "dispatcher"],
  ["Johan Ek", "dispatcher"],
  ["Ali Karimi", "technician"],
  ["Sara Lund", "technician"],
  ["Oskar Nyberg", "technician"],
  ["Lina Sjöberg", "technician"],
  ["Mehmet Aydin", "technician"],
  ["Elin Strand", "technician"],
  ["Viktor Hallberg", "technician"],
  ["Noor Haddad", "technician"],
];

const places = ["Lund", "Malmö", "Nordic", "Berg", "Sjöstad", "Ekhaga", "Granby", "Strand", "Vasa"];
const places2 = ["Söder", "Norr", "Hamn", "Torg", "Park", "Skog", "Bro", "Kvarn", "Älv"];
const businesses = [
  "Bakery",
  "Café",
  "Hotel",
  "Restaurant",
  "Pizzeria",
  "School Kitchen",
  "Care Home",
  "Patisserie",
  "Bistro",
  "Canteen",
];
const streets = [
  "Storgatan",
  "Kungsgatan",
  "Drottninggatan",
  "Hamngatan",
  "Parkvägen",
  "Skolgatan",
];
const cities = ["Lund", "Malmö", "Helsingborg", "Ystad", "Landskrona", "Trelleborg"];

const machineTypes = [
  {
    name: "Oven",
    models: ["Rational iCombi Pro 10-1/1", "Rational iCombi Pro 6-1/1", "Convotherm 4 easyTouch"],
  },
  {
    name: "Dishwasher",
    models: ["Hobart Profi FXL", "Winterhalter UC-M", "Electrolux Green&Clean"],
  },
  {
    name: "Espresso machine",
    models: ["La Marzocco Linea PB", "Victoria Arduino Eagle One", "Rancilio Classe 9"],
  },
  { name: "Mixer", models: ["Hobart HL600", "Bear Varimixer AR60", "KitchenAid Pro 6.9 L"] },
  { name: "Fridge", models: ["Gram Superior 72", "Electrolux ecostore", "Porkka Future Plus"] },
  { name: "Freezer", models: ["Gram Superior F 72", "Porkka Future F"] },
  { name: "Ice machine", models: ["Scotsman AC 126", "Hoshizaki IM-45"] },
  { name: "Fryer", models: ["Frifri Kwik", "Valentine EVO 2200"] },
] as const;
const locations = [
  "Kitchen",
  "Kitchen, back wall",
  "Bakery floor",
  "Bar",
  "Dish room",
  "Storage",
  "Front counter",
];

const problems: Record<string, string[]> = {
  Oven: [
    "Does not reach temperature",
    "Steam generator fault",
    "Door seal worn",
    "Error E34 on display",
    "Fan noisy",
  ],
  Dishwasher: [
    "Leaking water",
    "Rinse arm blocked",
    "Does not drain",
    "Detergent pump fault",
    "Water not hot enough",
  ],
  "Espresso machine": [
    "Group head leaking",
    "Low pressure",
    "Grinder jammed",
    "Steam wand blocked",
    "Descaling",
  ],
  Mixer: ["Gearbox noise", "Bowl lift stuck", "Display error E12", "Speed switch broken"],
  Fridge: [
    "Temperature too high",
    "Compressor noisy",
    "Ice on the evaporator",
    "Door does not close",
  ],
  Freezer: ["Alarm keeps sounding", "Temperature too high", "Door seal worn"],
  "Ice machine": ["Makes no ice", "Water leak", "Cleaning"],
  Fryer: ["Oil does not heat", "Thermostat fault", "Drain valve leaking"],
};
const routine = [
  "Yearly service",
  "Preventive maintenance",
  "Safety inspection",
  "Installation check",
];
const checklistLabels = [
  "Check error log",
  "Inspect seals",
  "Clean filters",
  "Test safety cut-out",
  "Check water connection",
  "Calibrate temperature",
  "Replace worn parts",
  "Test run with customer",
];
const notes = ["Diagnosis", "Repair", "Travel", "Fitted new parts", "Test run", ""];

/** "Malmö Söder Café" → "malmosodercafe": for made-up email domains. */
const slug = (text: string) =>
  text
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z]+/g, "");

/** The way through the status machine to `status` (NEW → … → status). */
const pathTo = (status: WorkOrderStatus, random: Random): WorkOrderStatus[] => {
  switch (status) {
    case "NEW":
      return ["NEW"];
    case "ASSIGNED":
      return ["NEW", "ASSIGNED"];
    case "CANCELLED":
      return random.chance(0.5) ? ["NEW", "CANCELLED"] : ["NEW", "ASSIGNED", "CANCELLED"];
    case "IN_PROGRESS":
      return ["NEW", "ASSIGNED", "IN_PROGRESS"];
    case "WAITING_FOR_PARTS":
      return ["NEW", "ASSIGNED", "IN_PROGRESS", "WAITING_FOR_PARTS"];
    case "COMPLETED":
    case "INVOICED": {
      const done: WorkOrderStatus[] = random.chance(0.25)
        ? ["NEW", "ASSIGNED", "IN_PROGRESS", "WAITING_FOR_PARTS", "IN_PROGRESS", "COMPLETED"]
        : ["NEW", "ASSIGNED", "IN_PROGRESS", "COMPLETED"];
      return status === "INVOICED" ? [...done, "INVOICED"] : done;
    }
  }
};

/** Older orders are mostly done; this week's are mostly open. */
const statusFor = (ageDays: number, random: Random): WorkOrderStatus => {
  if (ageDays < 3) {
    return random.weighted({ NEW: 45, ASSIGNED: 30, IN_PROGRESS: 20, WAITING_FOR_PARTS: 5 });
  }
  if (ageDays < 30) {
    return random.weighted({
      NEW: 5,
      ASSIGNED: 15,
      IN_PROGRESS: 20,
      WAITING_FOR_PARTS: 15,
      COMPLETED: 35,
      CANCELLED: 10,
    });
  }
  return random.weighted({ COMPLETED: 15, INVOICED: 75, CANCELLED: 8, WAITING_FOR_PARTS: 2 });
};

export const generateSeedData = ({
  orders,
  seed = 56,
  now = new Date(),
  emailDomain = SEED_EMAIL_DOMAIN,
}: {
  orders: number;
  seed?: number;
  now?: Date;
  /** "@seed.fieldops.test" for the dev seed; each demo organization has its own (FO-050). */
  emailDomain?: string;
}): SeedData => {
  const random = createRandom(seed);
  const yearAgo = now.getTime() - 365 * DAY;
  const between = (from: number, to: number) => new Date(from + random.next() * (to - from));

  const users: SeedUser[] = people.map(([name, role]) => ({
    id: randomUUID(),
    name,
    email: `${name.split(" ").map(slug).join(".")}${emailDomain}`,
    role,
  }));
  const office = users.filter((user) => user.role === "dispatcher" || user.role === "admin");
  const technicians = users.filter((user) => user.role === "technician");

  const customerNames = new Set<string>();
  while (customerNames.size < 40) {
    const place = random.chance(0.5)
      ? random.pick(places)
      : `${random.pick(places)} ${random.pick(places2)}`;
    customerNames.add(`${place} ${random.pick(businesses)}`);
  }
  const customers: SeedCustomer[] = [...customerNames].map((name, index) => ({
    id: randomUUID(),
    name,
    orgNumber: `55${random.int(6000, 9999)}-${random.int(1000, 9999)}`,
    address: `${random.pick(streets)} ${random.int(1, 80)}, ${random.int(211, 299)} ${random.int(10, 99)} ${random.pick(cities)}`,
    contactEmail: `info@${slug(name)}.example`,
    phone: `040-${random.int(100, 999)} ${random.int(10, 99)} ${random.int(10, 99)}`,
    // Two customers that stopped being customers, to show archived ones.
    archivedAt: index >= 38 ? between(now.getTime() - 60 * DAY, now.getTime() - DAY) : null,
    createdAt: between(yearAgo - 30 * DAY, yearAgo),
  }));

  const machines: SeedMachine[] = customers.flatMap((customer) => {
    const count = random.int(1, 5);
    const used = new Map<string, number>();
    return Array.from({ length: count }, () => {
      const type = random.pick(machineTypes);
      const n = (used.get(type.name) ?? 0) + 1;
      used.set(type.name, n);
      return {
        id: randomUUID(),
        customerId: customer.id,
        name: n === 1 ? type.name : `${type.name} ${n}`,
        model: random.pick(type.models),
        serialNumber: `${type.name.slice(0, 2).toUpperCase()}${random.int(100000, 999999)}`,
        location: random.pick(locations),
        installedOn: new Date(
          Date.UTC(random.int(2015, 2025), random.int(0, 11), random.int(1, 28)),
        ),
        createdAt: customer.createdAt,
      };
    });
  });
  const machinesOf = new Map<string, SeedMachine[]>();
  for (const machine of machines) {
    machinesOf.set(machine.customerId, [...(machinesOf.get(machine.customerId) ?? []), machine]);
  }
  const activeCustomers = customers.filter((customer) => !customer.archivedAt);

  // Created times, oldest first, so numbers go up with time like in the real app.
  const createdTimes = Array.from({ length: orders }, () => between(yearAgo, now.getTime() - HOUR))
    .map((date) => date.getTime())
    .sort((a, b) => a - b);

  const workOrders: SeedWorkOrder[] = createdTimes.map((created, index) => {
    const customer = random.pick(activeCustomers);
    const machine = random.chance(0.85)
      ? random.pick(machinesOf.get(customer.id) ?? [])
      : undefined;
    const machineType = machine
      ? (machineTypes.find((type) => machine.name.startsWith(type.name))?.name ?? "Oven")
      : random.pick(machineTypes).name;
    const isRoutine = random.chance(0.2);
    const title = isRoutine
      ? random.pick(routine)
      : random.pick(problems[machineType] ?? ["Service"]);
    const status = statusFor((now.getTime() - created) / DAY, random);
    const statuses = pathTo(status, random);
    const dispatcher = random.pick(office);
    const technician = random.pick(technicians);

    // One event per step, spaced out but never after now.
    const events: SeedEvent[] = [];
    let at = created;
    statuses.forEach((step, i) => {
      if (i > 0) at = Math.min(at + random.int(1, 48) * HOUR, now.getTime() - 60_000);
      const previous = statuses[i - 1] ?? null;
      const byTechnician = ["IN_PROGRESS", "WAITING_FOR_PARTS", "COMPLETED"].includes(step);
      events.push({
        type: i === 0 ? "CREATED" : step === "ASSIGNED" ? "ASSIGNED" : "STATUS_CHANGED",
        actorId: byTechnician ? technician.id : dispatcher.id,
        fromStatus: previous,
        toStatus: step,
        assigneeId: step === "ASSIGNED" ? technician.id : null,
        createdAt: new Date(at),
      });
    });

    const started = statuses.includes("IN_PROGRESS");
    const completedAt = events.find((event) => event.toStatus === "COMPLETED")?.createdAt ?? null;
    const items = started ? random.int(3, 5) : 0;
    const labels = [...checklistLabels].sort(() => random.next() - 0.5).slice(0, items);
    const checklist = labels.map((label, i) => {
      const done = completedAt !== null || (status !== "NEW" && i < items / 2);
      return {
        label,
        doneAt: done ? new Date(completedAt?.getTime() ?? at) : null,
        doneById: done ? technician.id : null,
      };
    });
    const timeEntries = started
      ? Array.from({ length: random.int(1, 3) }, () => {
          // Some day between starting the work and the last step.
          const startedAt =
            events.find((event) => event.toStatus === "IN_PROGRESS")?.createdAt.getTime() ?? at;
          const day = between(startedAt, at);
          return {
            userId: technician.id,
            minutes: random.pick([30, 45, 60, 90, 120, 150, 180, 240]),
            workedOn: new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate())),
            note: random.pick(notes),
          };
        })
      : [];

    const assigned = statuses.includes("ASSIGNED");
    return {
      id: randomUUID(),
      number: 1001 + index,
      customerId: customer.id,
      machineId: machine?.id ?? null,
      assigneeId: assigned ? technician.id : null,
      createdById: dispatcher.id,
      title,
      description: isRoutine
        ? `${title} as agreed in the service contract.`
        : `Reported by ${customer.name}: ${title.toLowerCase()}.`,
      status,
      priority: random.weighted({ LOW: 15, NORMAL: 60, HIGH: 20, URGENT: 5 }),
      scheduledFor:
        status === "ASSIGNED" ? new Date(now.getTime() + random.int(1, 14) * DAY) : null,
      completedAt,
      version: events.length - 1,
      createdAt: new Date(created),
      updatedAt: new Date(at),
      events,
      checklist,
      timeEntries,
    };
  });

  return { users, customers, machines, workOrders };
};
