import { useEffect, useState } from "react";

/**
 * Copies text to the clipboard. `copied` is true for a few seconds after it worked, so the
 * button can say "Copied". `failed` lets the caller show the text to copy by hand instead
 * (no clipboard permission, or an insecure origin).
 */
export const useCopy = () => {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  useEffect(() => {
    if (state !== "copied") return;
    const timer = setTimeout(() => setState("idle"), 3000);
    return () => clearTimeout(timer);
  }, [state]);

  return {
    copied: state === "copied",
    failed: state === "failed",
    copy: async (text: string) => {
      try {
        await navigator.clipboard.writeText(text);
        setState("copied");
      } catch {
        setState("failed");
      }
    },
  };
};
