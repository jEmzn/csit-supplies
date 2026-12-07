import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

export async function pickOption(id: string, name: string) {
  await userEvent.click(screen.getByTestId(id));
  await userEvent.click(await screen.findByRole("option", { name }));
}

export async function openCalendar(id: string, value: string) {
  await userEvent.click(screen.getByTestId(id));
  const monthOnly = value.length === 7;
  const picker = await screen.findByRole("dialog", { name: monthOnly ? "เลือกเดือนและปี" : "ปฏิทินเลือกวันที่" });
  const view = picker.querySelector("[data-view-month]")!;
  const target = monthOnly ? value.slice(0, 4) : value.slice(0, 7);
  const current = () => view.getAttribute("data-view-month")!.slice(0, target.length);
  for (let index = 0; current() !== target && index < 24; index += 1) {
    const previous = current() > target;
    const label = monthOnly ? previous ? "ปีก่อนหน้า" : "ปีถัดไป" : previous ? "เดือนก่อนหน้า" : "เดือนถัดไป";
    await userEvent.click(screen.getByRole("button", { name: label }));
  }
  return picker;
}

export async function pickDate(id: string, value: string) {
  const picker = await openCalendar(id, value);
  const attribute = value.length === 7 ? "data-month" : "data-date";
  const choice = picker.querySelector<HTMLButtonElement>(`button[${attribute}="${value}"]`);
  if (!choice) throw new Error(`Calendar value unavailable: ${value}`);
  await userEvent.click(choice);
}
