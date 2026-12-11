import { config } from "zod";

// Zod checks once whether `new Function` is allowed, to compile faster validators. Our CSP
// blocks it, and Chrome reports the blocked check as a CSP issue even though Zod catches it.
// main.tsx imports this first, so it runs before any schema parses.
config({ jitless: true });
