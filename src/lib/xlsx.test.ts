import { describe, expect, it } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import { buildWorkbook, columnLetter, excelDate, safeSheetNames, type SheetSpec } from "./xlsx";

const leaveChart: SheetSpec = {
  name: "Leave – chart data",
  title: "Approved leave days, 2026",
  note: "By month and leave type",
  columns: [{ header: "Month" }, { header: "Annual Leave", format: "decimal" }, { header: "Sick Leave", format: "decimal" }],
  rows: [
    ["Jan", 3, 1],
    ["Feb", 0, 2.5],
  ],
  totals: ["Total", 3, 3.5],
  chart: { type: "stacked-column", title: "Leave days by month", categoryColumn: 0, seriesColumns: [1, 2] },
};

const unzip = (sheets: SheetSpec[]) => {
  const files = unzipSync(buildWorkbook(sheets));
  return Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strFromU8(v)]));
};

describe("xlsx helpers", () => {
  it("names columns like Excel", () => {
    expect([0, 25, 26, 27, 701, 702].map(columnLetter)).toEqual(["A", "Z", "AA", "AB", "ZZ", "AAA"]);
  });

  it("turns dates into Excel serial numbers", () => {
    expect(excelDate("1900-03-01")).toBe(61);
    expect(excelDate("2026-12-01")).toBe(46357);
    expect(excelDate("not a date")).toBeNull();
  });

  it("makes sheet names valid and unique", () => {
    expect(safeSheetNames(["Leave: data/2026", "A".repeat(40), "a".repeat(31)])).toEqual([
      "Leave- data-2026",
      "A".repeat(31),
      `${"a".repeat(28)} (2)`,
    ]);
  });
});

describe("workbook", () => {
  it("contains a sheet, a drawing and a chart wired together", () => {
    const files = unzip([leaveChart, { name: "Leave – full data", columns: [{ header: "Employee" }], rows: [["Asha"]] }]);
    expect(Object.keys(files).sort()).toEqual(
      [
        "[Content_Types].xml",
        "_rels/.rels",
        "docProps/core.xml",
        "xl/_rels/workbook.xml.rels",
        "xl/charts/chart1.xml",
        "xl/drawings/_rels/drawing1.xml.rels",
        "xl/drawings/drawing1.xml",
        "xl/styles.xml",
        "xl/workbook.xml",
        "xl/worksheets/_rels/sheet1.xml.rels",
        "xl/worksheets/sheet1.xml",
        "xl/worksheets/sheet2.xml",
      ].sort(),
    );
    expect(files["xl/worksheets/sheet1.xml"]).toContain('<drawing r:id="rId1"/>');
    expect(files["xl/worksheets/sheet2.xml"]).not.toContain("<drawing");
    expect(files["[Content_Types].xml"]).toContain("/xl/charts/chart1.xml");
  });

  it("points the chart at the table's cells, header in row 4 under the title", () => {
    const chart = unzip([leaveChart])["xl/charts/chart1.xml"];
    expect(chart).toContain("<c:grouping val=\"stacked\"/>");
    expect(chart).toContain("'Leave – chart data'!$A$5:$A$6");
    expect(chart).toContain("'Leave – chart data'!$B$5:$B$6");
    expect(chart).toContain("'Leave – chart data'!$C$4");
    // the totals row isn't plotted
    expect(chart).not.toContain("$A$7");
  });

  it("writes numbers as numbers, dates as dates, and escapes text", () => {
    const sheet = unzip([
      {
        name: "Data",
        columns: [{ header: "Name" }, { header: "Joined", format: "date" }, { header: "Net", format: "inr" }],
        rows: [["A & B <Ltd>", "2026-12-01", 125000]],
      },
    ])["xl/worksheets/sheet1.xml"];
    expect(sheet).toContain("A &amp; B &lt;Ltd&gt;");
    expect(sheet).toContain('<c r="B2" s="5"><v>46357</v></c>');
    expect(sheet).toContain('<c r="C2" s="4"><v>125000</v></c>');
    expect(sheet).toContain('<autoFilter ref="A1:C2"/>');
  });

  it("leaves the chart out when there is nothing to plot", () => {
    const files = unzip([{ ...leaveChart, rows: [], totals: undefined }]);
    expect(files["xl/charts/chart1.xml"]).toBeUndefined();
  });
});
