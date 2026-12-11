import { useSyncExternalStore } from "react";

const isDark = () => document.documentElement.classList.contains("dark");

const subscribe = (onChange: () => void) => {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
};

/** True while the dark theme is on. Follows ThemeToggle, which sets the class on <html>. */
export const useDarkMode = () => useSyncExternalStore(subscribe, isDark);
