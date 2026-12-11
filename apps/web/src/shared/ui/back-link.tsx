import type { ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import { previousPathname } from "./previous-page";

/**
 * A link back to a list. When the user just came from that list, it goes back in history
 * instead, so the list keeps its filters, page and scroll position.
 */
export function BackLink({
  to,
  className,
  children,
}: {
  to: string;
  className?: string;
  children: ReactNode;
}) {
  const navigate = useNavigate();
  return (
    <Link
      to={to}
      className={className}
      onClick={(event) => {
        const plainClick = !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
        if (plainClick && previousPathname() === to) {
          event.preventDefault();
          void navigate(-1);
        }
      }}
    >
      {children}
    </Link>
  );
}
