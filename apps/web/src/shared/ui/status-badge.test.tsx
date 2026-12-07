import { workOrderStatusSchema } from "@fieldops/shared";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { StatusBadge } from "./status-badge";
import { statusLabel } from "./status-label";

afterEach(cleanup);

describe("StatusBadge", () => {
  it.each(workOrderStatusSchema.options)("shows %s as text, not only colour", (status) => {
    render(<StatusBadge status={status} />);

    expect(screen.getByText(statusLabel[status])).toBeDefined();
  });
});
