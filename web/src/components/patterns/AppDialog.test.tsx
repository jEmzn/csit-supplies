import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ConfirmModal, Modal } from "@/components/patterns/AppDialog";

describe("ConfirmModal", () => {
  const setup = (over: Partial<React.ComponentProps<typeof ConfirmModal>> = {}) => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(<ConfirmModal open title="ยืนยันการยกเลิกใบเบิกวัสดุ" message="ยืนยันการยกเลิกใบเบิกวัสดุ REQ-202612-0002?" onConfirm={onConfirm} onCancel={onCancel} {...over} />);
    return { onConfirm, onCancel };
  };

  it("renders nothing when closed", () => {
    render(<ConfirmModal open={false} title="x" onConfirm={() => {}} onCancel={() => {}} />);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("is an accessible dialog with title and message", () => {
    setup();
    const dialog = screen.getByRole("dialog", { name: "ยืนยันการยกเลิกใบเบิกวัสดุ" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(screen.getByText("ยืนยันการยกเลิกใบเบิกวัสดุ REQ-202612-0002?")).toBeInTheDocument();
  });

  it("calls onConfirm / onCancel from the buttons", async () => {
    const { onConfirm, onCancel } = setup({ confirmLabel: "ยืนยันยกเลิกใบเบิกวัสดุ" });
    await userEvent.click(screen.getByTestId("confirm-modal-confirm"));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByTestId("confirm-modal-cancel"));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("confirm-modal-confirm")).toHaveTextContent("ยืนยันยกเลิกใบเบิกวัสดุ");
  });

  it("closes with Escape and via the backdrop", async () => {
    const { onCancel } = setup();
    await userEvent.keyboard("{Escape}");
    expect(onCancel).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByTestId("confirm-modal-backdrop"));
    expect(onCancel).toHaveBeenCalledTimes(2);
  });

  it("while loading: confirm shows busy, buttons are disabled and Escape is ignored", async () => {
    const { onConfirm, onCancel } = setup({ loading: true });
    expect(screen.getByTestId("confirm-modal-confirm")).toBeDisabled();
    expect(screen.getByTestId("confirm-modal-confirm")).toHaveAttribute("aria-busy", "true");
    expect(screen.getByTestId("confirm-modal-cancel")).toBeDisabled();
    await userEvent.keyboard("{Escape}");
    expect(onCancel).not.toHaveBeenCalled();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("never uses window.confirm / alert", async () => {
    const confirmSpy = vi.spyOn(window, "confirm");
    const alertSpy = vi.spyOn(window, "alert");
    const { onConfirm } = setup();
    await userEvent.click(screen.getByTestId("confirm-modal-confirm"));
    expect(onConfirm).toHaveBeenCalled();
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it("moves focus into the dialog and keeps Tab inside it", async () => {
    setup();
    expect(screen.getByRole("dialog").contains(document.activeElement)).toBe(true);
    await userEvent.tab();
    await userEvent.tab();
    await userEvent.tab();
    expect(screen.getByRole("dialog").contains(document.activeElement)).toBe(true);
  });
});

describe("Modal", () => {
  it("renders custom footer and children", () => {
    render(
      <Modal open title="บันทึกรับเข้าวัสดุ" onClose={() => {}} footer={<button>ตกลง</button>}>
        <p>เนื้อหา</p>
      </Modal>,
    );
    expect(screen.getByText("เนื้อหา")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "ตกลง" })).toBeInTheDocument();
  });
});
