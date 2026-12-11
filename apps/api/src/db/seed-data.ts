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
  hourMeter: number;
  nextServiceHours: number;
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

// Contractors, quarries and mines that run heavy machinery. Made-up names; the machine models
// are real ones, so the demo reads like a service company for rigs and earthmovers.
const regions = [
  "Norrbotten",
  "Kiruna",
  "Bohus",
  "Mälardalens",
  "Bergslagens",
  "Dalarnas",
  "Västkust",
  "Roslagens",
  "Jämtlands",
  "Vätterns",
  "Sörmlands",
  "Gällivare",
];
const businesses = [
  "Bergteknik AB",
  "Schakt AB",
  "Entreprenad AB",
  "Sprängteknik AB",
  "Mark & Anläggning AB",
  "Grus & Berg AB",
  "Bergborrning AB",
  "Infra AB",
  "Stenkross AB",
  "Gruvservice AB",
];
const streets = [
  "Industrivägen",
  "Verkstadsgatan",
  "Bergsvägen",
  "Grustagsvägen",
  "Hamnvägen",
  "Kraftverksvägen",
];
const cities = [
  "Kiruna",
  "Gällivare",
  "Luleå",
  "Borlänge",
  "Västerås",
  "Uddevalla",
  "Norrtälje",
  "Östersund",
];

type MachineKind = "Drill rig" | "Underground rig" | "Excavator" | "Wheel loader" | "Hauler";
const machineTypes: { name: string; model: string; kind: MachineKind; serial: string }[] = [
  { name: "SmartROC T35", model: "Epiroc SmartROC T35", kind: "Drill rig", serial: "TMG" },
  { name: "FlexiROC T15", model: "Epiroc FlexiROC T15 R", kind: "Drill rig", serial: "TMG" },
  { name: "PowerROC T30", model: "Epiroc PowerROC T30", kind: "Drill rig", serial: "TMG" },
  { name: "SmartROC D65", model: "Epiroc SmartROC D65", kind: "Drill rig", serial: "TMG" },
  { name: "Boomer S2", model: "Epiroc Boomer S2", kind: "Underground rig", serial: "TMG" },
  { name: "EC220E", model: "Volvo EC220E", kind: "Excavator", serial: "VCE" },
  { name: "EC300E", model: "Volvo EC300E", kind: "Excavator", serial: "VCE" },
  { name: "Cat 320", model: "Caterpillar 320", kind: "Excavator", serial: "CAT" },
  { name: "Cat 336", model: "Caterpillar 336", kind: "Excavator", serial: "CAT" },
  { name: "L120H", model: "Volvo L120H", kind: "Wheel loader", serial: "VCE" },
  { name: "Cat 966", model: "Caterpillar 966 GC", kind: "Wheel loader", serial: "CAT" },
  { name: "A30G", model: "Volvo A30G", kind: "Hauler", serial: "VCE" },
];
const locations = [
  "Quarry, bench 3",
  "Quarry, crusher area",
  "Tunnel site, E4 north",
  "Road project 222",
  "Gravel pit north",
  "Mine, level 540",
  "Contractor's workshop",
  "Harbour expansion",
];

const problems: Record<MachineKind, string[]> = {
  "Drill rig": [
    "Hydraulic leak on boom",
    "Rock drill loses impact pressure",
    "Feed beam hose worn",
    "Compressor overheating",
    "Rod handling system stuck",
    "Dust collector clogged",
    "Fault code on rig control system",
  ],
  "Underground rig": [
    "Boom does not hold position",
    "Cable reel fault",
    "Flushing water pressure too low",
    "Rock drill loses impact pressure",
  ],
  Excavator: [
    "Hydraulic leak on arm cylinder",
    "Track tension low",
    "Slew ring noise",
    "Engine warning light on",
    "AC not cooling in cab",
    "Quick coupler does not lock",
  ],
  "Wheel loader": [
    "Brakes feel weak",
    "Transmission shifts late",
    "Bucket cylinder leaking",
    "Engine warning light on",
  ],
  Hauler: ["Tipping body lifts slowly", "Tyre damage", "Retarder fault", "Engine warning light on"],
};
const routine = ["250 h service", "500 h service", "1000 h service", "Annual inspection"];
// What the operator says on the phone, keyed by problem title.
const reports: Record<string, string> = {
  "Hydraulic leak on boom": "Oil dripping from the boom lift cylinder, about a litre per shift.",
  "Rock drill loses impact pressure": "Penetration rate has dropped by half since Monday.",
  "Feed beam hose worn": "Outer layer on the feed hose is worn through where it rubs the beam.",
  "Compressor overheating":
    "Compressor shuts down on high temperature after 20 minutes of drilling.",
  "Rod handling system stuck": "Rod changer stops halfway when adding the third rod.",
  "Dust collector clogged": "Heavy dust around the hole, cleaning the filters did not help.",
  "Fault code on rig control system":
    "Control system shows fault code 4012 and will not start drilling.",
  "Boom does not hold position": "Boom slowly drops when the rig is idle.",
  "Cable reel fault": "Cable reel does not wind in when tramming backwards.",
  "Flushing water pressure too low": "Flushing pressure reads 8 bar, normally 15.",
  "Hydraulic leak on arm cylinder": "Arm cylinder leaks at the rod seal, oil on the tracks.",
  "Track tension low": "Left track sags and jumped off once yesterday.",
  "Slew ring noise": "Grinding noise from the slew ring when turning left.",
  "Engine warning light on": "Yellow engine warning on the display, no loss of power yet.",
  "AC not cooling in cab": "AC blows warm air, operator cannot keep the windows shut.",
  "Quick coupler does not lock": "Coupler warning stays on after locking the bucket.",
  "Brakes feel weak": "Long stopping distance when loaded, worse downhill.",
  "Transmission shifts late": "Shifts from 2nd to 3rd late and with a jerk.",
  "Bucket cylinder leaking": "Bucket tilt cylinder leaking, bucket drops when parked.",
  "Tipping body lifts slowly": "Body takes twice as long to tip as before.",
  "Tyre damage": "Cut in the sidewall of the rear left tyre.",
  "Retarder fault": "Retarder warning on the display, operator uses the brakes on the ramp.",
};
const machineStates = [
  "Machine is parked until you have looked at it.",
  "Still running, but we want it checked this week.",
  "Operator can be reached on site from 06:30.",
  "Machine stands by the site office.",
];
const checklistLabels = [
  "Read out fault codes",
  "Check hydraulic oil level",
  "Inspect hoses and couplings",
  "Replace engine oil and filter",
  "Grease boom and feed",
  "Check drill steel and bits",
  "Test emergency stop",
  "Test run with operator",
];
const notes = ["Diagnosis", "Repair", "Travel to site", "Fitted new parts", "Test run", ""];

/** "Kiruna Schakt AB" → "kirunaschaktab": for made-up email domains. */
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
    customerNames.add(`${random.pick(regions)} ${random.pick(businesses)}`);
  }
  const customers: SeedCustomer[] = [...customerNames].map((name, index) => ({
    id: randomUUID(),
    name,
    orgNumber: `55${random.int(6000, 9999)}-${random.int(1000, 9999)}`,
    address: `${random.pick(streets)} ${random.int(1, 80)}, ${random.int(711, 984)} ${random.int(10, 99)} ${random.pick(cities)}`,
    contactEmail: `info@${slug(name)}.example`,
    phone: `010-${random.int(100, 999)} ${random.int(10, 99)} ${random.int(10, 99)}`,
    // Two customers that stopped being customers, to show archived ones.
    archivedAt: index >= 38 ? between(now.getTime() - 60 * DAY, now.getTime() - DAY) : null,
    createdAt: between(yearAgo - 30 * DAY, yearAgo),
  }));

  const machines: SeedMachine[] = customers.flatMap((customer) => {
    const count = random.int(1, 5);
    // Fleets number their machines: "SmartROC T35 #07" is unit 7 of that customer.
    const units = new Set<number>();
    return Array.from({ length: count }, () => {
      const type = random.pick(machineTypes);
      let unit = random.int(1, 40);
      while (units.has(unit)) unit = random.int(1, 40);
      units.add(unit);
      // Services every 500 h; about one machine in seven has run past its service.
      const hourMeter = random.int(400, 14000);
      const nextService = Math.ceil((hourMeter + 1) / 500) * 500;
      return {
        id: randomUUID(),
        customerId: customer.id,
        name: `${type.name} #${String(unit).padStart(2, "0")}`,
        model: type.model,
        serialNumber: `${type.serial}${random.int(1000000, 9999999)}`,
        location: random.pick(locations),
        installedOn: new Date(
          Date.UTC(random.int(2016, 2025), random.int(0, 11), random.int(1, 28)),
        ),
        hourMeter,
        nextServiceHours: random.chance(0.15) ? nextService - 500 : nextService,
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
    const kind = machine
      ? (machineTypes.find((type) => machine.name.startsWith(type.name))?.kind ?? "Excavator")
      : random.pick(machineTypes).kind;
    const isRoutine = random.chance(0.2);
    const title = isRoutine ? random.pick(routine) : random.pick(problems[kind]);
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
        : `${reports[title] ?? `${title}.`} ${random.pick(machineStates)}`,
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
