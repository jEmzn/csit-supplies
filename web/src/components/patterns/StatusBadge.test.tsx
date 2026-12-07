import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { StatusBadge } from "@/components/patterns/StatusBadge";

describe("StatusBadge (C-02)", () => {
  it.each([
    ["PENDING", "ยังไม่ได้จัดเตรียม", "bg-st-pending-bg"],
    ["ACKNOWLEDGED", "กำลังจัดเตรียม", "bg-st-ack-bg"],
    ["PREPARED", "จัดเตรียมเสร็จสิ้น", "bg-st-done-bg"],
    ["CANCELLED", "ยกเลิก", "bg-st-cancel-bg"],
  ] as const)("requisition %s shows Thai text with its colour", (status, label, cls) => {
    render(<StatusBadge status={status} />);
    const badge = screen.getByTestId("status-badge");
    expect(badge).toHaveTextContent(label);
    expect(badge).toHaveAttribute("data-status", status);
    expect(badge.className).toContain(cls);
    expect(badge.textContent).not.toBe(status);
  });

  it("purchase request statuses: PENDING yellow, DONE green", () => {
    const { rerender } = render(<StatusBadge kind="purchase" status="PENDING" />);
    expect(screen.getByTestId("status-badge")).toHaveTextContent("ยังไม่ได้ดำเนินการ");
    expect(screen.getByTestId("status-badge").className).toContain("bg-st-pending-bg");
    rerender(<StatusBadge kind="purchase" status="DONE" />);
    expect(screen.getByTestId("status-badge")).toHaveTextContent("ดำเนินการเสร็จสิ้น");
    expect(screen.getByTestId("status-badge").className).toContain("bg-st-done-bg");
  });
});
