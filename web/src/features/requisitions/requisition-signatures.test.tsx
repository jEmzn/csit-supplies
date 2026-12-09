import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { officer } from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";
import { RequisitionSignatureSettingsScreen } from "./RequisitionSignatureSettingsScreen";

it("previews each selected signature locally and sends the corresponding file on save", async () => {
  const original = "data:image/png;base64,b3JpZ2luYWw=";
  const saved = "data:image/png;base64,c2F2ZWQ=";
  const settings = { approverName: "หัวหน้าภาคทดสอบ", approverSignature: original, officerName: officer.name, officerSignature: original };
  const requests = vi.fn<typeof fetch>().mockImplementation(async (_, init) => {
    if (init?.method === "PUT") {
      settings.approverSignature = saved;
      return new Response(null, { status: 204 });
    }
    return new Response(JSON.stringify(settings), { headers: { "Content-Type": "application/json" } });
  });
  vi.stubGlobal("fetch", requests);
  const revokeObjectURL = vi.fn();
  vi.stubGlobal("URL", class extends URL {
    static createObjectURL = vi.fn((file: File) => `blob:${file.name}`);
    static revokeObjectURL = revokeObjectURL;
  });
  renderWithProviders(<RequisitionSignatureSettingsScreen />, { user: officer });

  const approver = within(await screen.findByRole("form", { name: "ลายเซ็นผู้อนุมัติ (หัวหน้าภาควิชา)" }));
  const staff = within(screen.getByRole("form", { name: "ลายเซ็นเจ้าหน้าที่พัสดุ" }));
  const approverFile = new File(["signature"], "approver.png", { type: "image/png" });
  const staffFile = new File(["signature"], "staff.jpg", { type: "image/jpeg" });
  const user = userEvent.setup();
  await user.upload(approver.getByLabelText("เลือกรูปลายเซ็น"), approverFile);
  await user.upload(staff.getByLabelText("เลือกรูปลายเซ็น"), staffFile);
  expect(approver.getByRole("img")).toHaveAttribute("src", "blob:approver.png");
  expect(staff.getByRole("img")).toHaveAttribute("src", "blob:staff.jpg");
  expect(requests).toHaveBeenCalledTimes(1);

  await user.click(approver.getByRole("button", { name: "บันทึกลายเซ็น" }));
  await waitFor(() => expect(approver.getByRole("img")).toHaveAttribute("src", saved));
  const [url, init] = requests.mock.calls[1];
  expect(String(url)).toContain("/requisition-signatures/approver");
  expect(init?.method).toBe("PUT");
  expect((init?.body as FormData).get("signature")).toBe(approverFile);
  expect(revokeObjectURL).toHaveBeenCalledWith("blob:approver.png");
  expect(staff.getByRole("img")).toHaveAttribute("src", "blob:staff.jpg");
});
