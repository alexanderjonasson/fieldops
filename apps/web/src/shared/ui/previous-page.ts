import { useEffect, useRef } from "react";
import { NavigationType, useLocation, useNavigationType } from "react-router";

// The page the user came from in this tab, or undefined after Back/Forward or on a fresh load.
// shortcut: module state assumes one router per tab, which is how the app runs.
let previous: string | undefined;

export const previousPathname = () => previous;

/** Keeps track of the previous page for BackLink. Called once, high in the tree. */
export function usePreviousPageTracker() {
  const { pathname } = useLocation();
  const type = useNavigationType();
  const current = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (current.current === pathname) return;
    // A replace does not add a history entry, so the page behind stays the same.
    if (type === NavigationType.Push) previous = current.current;
    if (type === NavigationType.Pop) previous = undefined;
    current.current = pathname;
  }, [pathname, type]);
}
