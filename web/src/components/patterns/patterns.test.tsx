import { describe, expect, it, vi } from "vitest";
import { act, render, renderHook, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Pagination } from "@/components/patterns/ListPagination";
import { Tabs } from "@/components/patterns/FilterTabs";
import { HorizontalStatusTimeline } from "@/components/patterns/HorizontalStatusTimeline";
import { ToastProvider, useToast } from "@/providers/ToastProvider";
import { DraftProvider, DRAFT_STORAGE_KEY, useDraft } from "@/providers/DraftProvider";
import { material } from "@/test/fixtures";

describe("Pagination", () => {
  it("renders nothing for a single page", () => {
    const { container } = render(<Pagination page={1} pageSize={20} total={5} onPage={() => {}} />);
    expect(container).toBeEmptyDOMElement();
  });
  it("navigates and disables the edges", async () => {
    const onPage = vi.fn();
    const { rerender } = render(<Pagination page={1} pageSize={20} total={45} onPage={onPage} />);
    expect(screen.getByTestId("page-info")).toHaveTextContent("หน้า 1 / 3");
    expect(screen.getByTestId("page-prev")).toBeDisabled();
    await userEvent.click(screen.getByTestId("page-next"));
    expect(onPage).toHaveBeenCalledWith(2);
    rerender(<Pagination page={3} pageSize={20} total={45} onPage={onPage} />);
    expect(screen.getByTestId("page-next")).toBeDisabled();
    await userEvent.click(screen.getByTestId("page-prev"));
    expect(onPage).toHaveBeenCalledWith(2);
  });
});

describe("Tabs", () => {
  it("marks the selected tab and reports changes", async () => {
    const onChange = vi.fn();
    render(<Tabs label="สถานะ" value="a" onChange={onChange} items={[{ value: "a", label: "ก" }, { value: "b", label: "ข" }]} />);
    expect(screen.getByRole("tab", { name: "ก" })).toHaveAttribute("aria-selected", "true");
    await userEvent.click(screen.getByRole("tab", { name: "ข" }));
    expect(onChange).toHaveBeenCalledWith("b");
  });
});

describe("ToastProvider", () => {
  it("shows a toast, can be dismissed, and auto-dismisses", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ["Date", "setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame"] });
    function Demo() {
      const t = useToast();
      return (
        <>
          <button onClick={() => t.success("สำเร็จ")}>ok</button>
          <button onClick={() => t.error("ผิดพลาด")}>bad</button>
        </>
      );
    }
    render(
      <ToastProvider duration={1000}>
        <Demo />
      </ToastProvider>,
    );
    await userEvent.click(screen.getByText("ok"));
    const notice = screen.getByRole("status");
    expect(notice).toHaveTextContent("สำเร็จ");
    expect(notice.closest("[data-sonner-toaster]")).toHaveAttribute("data-x-position", "center");
    expect(notice.closest("[data-sonner-toaster]")).toHaveAttribute("data-y-position", "bottom");
    await act(async () => { await vi.advanceTimersByTimeAsync(1400); });
    expect(screen.queryByText("สำเร็จ")).toBeNull();
    await userEvent.click(screen.getByText("bad"));
    expect(screen.getByRole("alert")).toHaveTextContent("ผิดพลาด");
    await userEvent.click(screen.getByLabelText("ปิดข้อความ"));
    await act(async () => { await vi.advanceTimersByTimeAsync(50); });
    await act(async () => { await vi.advanceTimersByTimeAsync(250); });
    expect(screen.queryByText("ผิดพลาด")).toBeNull();
    vi.useRealTimers();
  });
  it("useToast outside a provider throws", () => {
    expect(() => renderHook(() => useToast())).toThrow();
  });
});

describe("DraftProvider", () => {
  it("keeps the cart in sessionStorage and can clear it", () => {
    const wrapper = ({ children }: { children: React.ReactNode }) => <DraftProvider>{children}</DraftProvider>;
    const { result } = renderHook(() => useDraft(), { wrapper });
    act(() => {
      const r = result.current.addMaterial(material(), 2);
      expect(r.ok).toBe(true);
    });
    expect(result.current.lines).toHaveLength(1);
    expect(sessionStorage.getItem(DRAFT_STORAGE_KEY)).toContain('"qty":2');
    // a second provider (page navigation) restores the draft
    const second = renderHook(() => useDraft(), { wrapper });
    expect(second.result.current.lines[0].qty).toBe(2);
    act(() => result.current.clear());
    expect(result.current.lines).toHaveLength(0);
  });
});

describe("HorizontalStatusTimeline", () => {
  const steps = (count: number) => Array.from({ length: count }, (_, i) => ({ key: `s${i}`, title: `step ${i}`, detail: null, tone: "todo" as const, current: i === 1 }));

  it("gives a 6-step timeline its own horizontal scroll container", () => {
    render(<HorizontalStatusTimeline label="timeline" steps={steps(6)} />);
    expect(screen.getByTestId("timeline-scroll")).toHaveClass("overflow-x-auto");
    expect(screen.getByTestId("timeline-scroll")).toContainElement(screen.getByTestId("timeline"));
    expect(screen.getByTestId("timeline-s0")).toHaveClass("min-w-24");
  });

  it("leaves a 3-step timeline unchanged", () => {
    render(<HorizontalStatusTimeline label="timeline" steps={steps(3)} />);
    expect(screen.queryByTestId("timeline-scroll")).not.toBeInTheDocument();
    expect(screen.getByTestId("timeline-s0")).toHaveAttribute("class", "relative min-w-0 flex-1 px-1 text-center text-sm");
  });
});
