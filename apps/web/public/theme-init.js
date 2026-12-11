/* global matchMedia, document */
// Runs before the first paint, so a dark-mode visitor never sees a white flash. A file of its
// own because the CSP allows no inline scripts (vercel.json).
try {
  var theme = localStorage.getItem("theme");
  if (
    theme === "dark" ||
    (theme !== "light" && matchMedia("(prefers-color-scheme: dark)").matches)
  ) {
    document.documentElement.classList.add("dark");
  }
} catch {
  // Storage blocked: the light theme stays.
}
