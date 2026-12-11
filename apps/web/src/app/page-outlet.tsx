import { Outlet, ScrollRestoration, useMatches } from "react-router";
import { isPanel } from "./navigation";

/**
 * Remembers the scroll position per page and URL query, so Back returns to the same spot in a
 * list. A panel shares its page's position, so opening one does not scroll the list away.
 */
export function AppScrollRestoration() {
  return (
    <ScrollRestoration
      getKey={(location, matches) => {
        const page = matches.findLast((match) => !isPanel(match.handle));
        return (page?.pathname ?? location.pathname) + location.search;
      }}
    />
  );
}

/**
 * The page in a layout. A new page fades in briefly; filters, panels and other changes on the same
 * page keep it in place.
 */
export function PageOutlet() {
  const matches = useMatches();
  const page = matches.findLast((match) => !isPanel(match.handle));
  return (
    <div
      key={page?.pathname}
      className="animate-in duration-200 ease-out fade-in-0 slide-in-from-bottom-1 motion-reduce:animate-none"
    >
      <Outlet />
    </div>
  );
}
