import { describe, expect, it } from "vitest";
import { toCsv } from "./csv";

describe("toCsv", () => {
  it("adds a BOM, escapes commas/quotes/newlines and leaves empty cells blank", () => {
    expect(toCsv([["ชื่อ", "จำนวน"], ['ปากกา "แดง", 0.5', 3], ["บรรทัด\nใหม่", null]])).toBe(
      '\uFEFFชื่อ,จำนวน\r\n"ปากกา ""แดง"", 0.5",3\r\n"บรรทัด\nใหม่",\r\n',
    );
  });

  it("keeps user text from running as a spreadsheet formula, and leaves numbers alone", () => {
    expect(toCsv([['=HYPERLINK("http://x")', "+1+1", "@SUM(A1)", "-ห้อง 1"], ["-12.50", -3, "SC2-201"]])).toBe(
      `\uFEFF"'=HYPERLINK(""http://x"")",'+1+1,'@SUM(A1),'-ห้อง 1\r\n-12.50,-3,SC2-201\r\n`,
    );
  });
});
