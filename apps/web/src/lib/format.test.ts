import { paperExportFilename } from "@/lib/format";

describe("paperExportFilename", () => {
  it.each([
    ["EMNLP 2026", "EMNLP_2026"],
    ["ACL 2026", "ACL_2026"],
    ["NAACL 2027", "NAACL_2027"],
    ["example.org/2027/Track A", "example.org_2027_Track_A"]
  ])("uses the venue name and local export date for %s", (venueName, prefix) => {
    const localDate = new Date(2026, 0, 5, 0, 15);
    expect(paperExportFilename(venueName, localDate)).toBe(`${prefix}_Papers_2026-01-05.xlsx`);
  });
});
