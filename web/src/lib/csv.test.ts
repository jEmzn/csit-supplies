import { describe, expect, it } from "vitest";
import { toCsv } from "./csv";

describe("toCsv", () => {
  it("adds a BOM, escapes commas/quotes/newlines and leaves empty cells blank", () => {
    expect(toCsv([["ชื่อ", "จำนวน"], ['ปากกา "แดง", 0.5', 3], ["บรรทัด\nใหม่", null]])).toBe(
      '\uFEFFชื่อ,จำนวน\r\n"ปากกา ""แดง"", 0.5",3\r\n"บรรทัด\nใหม่",\r\n',
    );
  });
});
