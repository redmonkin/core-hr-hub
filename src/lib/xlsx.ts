// A small .xlsx writer with native (editable) Excel charts. Spreadsheet
// libraries for the browser don't write charts, so this writes the Office Open
// XML parts directly and zips them with fflate.

import { strToU8, zipSync } from "fflate";

export type CellFormat = "text" | "int" | "decimal" | "inr" | "date";
export type CellValue = string | number | null | undefined;

export interface SheetColumn {
  header: string;
  /** Character width; defaults from the header */
  width?: number;
  format?: CellFormat;
}

export interface SheetChart {
  type: "column" | "stacked-column" | "line" | "doughnut";
  title: string;
  /** Column index (0-based) holding the category labels (months, departments) */
  categoryColumn: number;
  /** Column indexes (0-based) plotted as series, named by their headers */
  seriesColumns: number[];
  /** Hex colours (RRGGBB) per series, or per point for a doughnut */
  colors?: string[];
}

export interface SheetSpec {
  name: string;
  /** Bold line above the table */
  title?: string;
  /** Smaller line under the title (period, filters, when it was made) */
  note?: string;
  columns: SheetColumn[];
  rows: CellValue[][];
  /** Bold row under the table (not included in the chart) */
  totals?: CellValue[];
  chart?: SheetChart;
}

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NS_MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const NS_R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const NS_C = "http://schemas.openxmlformats.org/drawingml/2006/chart";
const NS_A = "http://schemas.openxmlformats.org/drawingml/2006/main";
const NS_XDR = "http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing";
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

export const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** Chart colours matching the app (primary blue first). */
export const CHART_HEX = ["0369A1", "16A34A", "F59E0B", "DC2626", "7C3AED", "0891B2", "DB2777", "65A30D"];

// Style indexes in styles.xml (cellXfs), by format and weight
const STYLE = {
  text: 0,
  header: 1,
  int: 2,
  decimal: 3,
  inr: 4,
  date: 5,
  title: 6,
  note: 7,
  totalText: 8,
  totalInt: 9,
  totalDecimal: 10,
  totalInr: 11,
} as const;

const esc = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    // characters XML 1.0 doesn't allow
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");

/** 0 -> A, 25 -> Z, 26 -> AA */
export function columnLetter(index: number): string {
  let n = index + 1;
  let s = "";
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

/** Excel serial date for a yyyy-MM-dd string (days since 1899-12-30). */
export function excelDate(iso: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return null;
  return Math.round((Date.UTC(+m[1], +m[2] - 1, +m[3]) - Date.UTC(1899, 11, 30)) / 86400000);
}

/** Sheet names: at most 31 characters, none of []:*?/\, unique in the workbook. */
export function safeSheetNames(names: string[]): string[] {
  const used = new Set<string>();
  return names.map((raw) => {
    const base = raw.replace(/[[\]:*?/\\]/g, "-").trim().slice(0, 31) || "Sheet";
    let name = base;
    for (let i = 2; used.has(name.toLowerCase()); i++) name = `${base.slice(0, 28)} (${i})`;
    used.add(name.toLowerCase());
    return name;
  });
}

const quoteSheet = (name: string) => `'${name.replace(/'/g, "''")}'`;

interface Layout {
  headerRow: number; // 1-based
  firstDataRow: number;
  lastDataRow: number; // equals headerRow when there are no rows
}

function layoutOf(sheet: SheetSpec): Layout {
  const headerRow = sheet.title || sheet.note ? 4 : 1;
  return { headerRow, firstDataRow: headerRow + 1, lastDataRow: headerRow + sheet.rows.length };
}

function cellXml(ref: string, value: CellValue, format: CellFormat, total = false): string {
  if (value === null || value === undefined || value === "") return "";
  if (format === "date" && typeof value === "string") {
    const serial = excelDate(value);
    if (serial !== null) return `<c r="${ref}" s="${STYLE.date}"><v>${serial}</v></c>`;
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    const style =
      format === "inr"
        ? total ? STYLE.totalInr : STYLE.inr
        : format === "decimal"
          ? total ? STYLE.totalDecimal : STYLE.decimal
          : format === "int"
            ? total ? STYLE.totalInt : STYLE.int
            : total ? STYLE.totalText : STYLE.text;
    return `<c r="${ref}" s="${style}"><v>${value}</v></c>`;
  }
  return `<c r="${ref}" t="inlineStr" s="${total ? STYLE.totalText : STYLE.text}"><is><t xml:space="preserve">${esc(String(value))}</t></is></c>`;
}

function sheetXml(sheet: SheetSpec, hasDrawing: boolean): string {
  const { headerRow, firstDataRow, lastDataRow } = layoutOf(sheet);
  const lastCol = columnLetter(Math.max(sheet.columns.length - 1, 0));
  const rows: string[] = [];
  if (sheet.title) {
    rows.push(`<row r="1"><c r="A1" t="inlineStr" s="${STYLE.title}"><is><t>${esc(sheet.title)}</t></is></c></row>`);
  }
  if (sheet.note) {
    rows.push(`<row r="2"><c r="A2" t="inlineStr" s="${STYLE.note}"><is><t>${esc(sheet.note)}</t></is></c></row>`);
  }
  rows.push(
    `<row r="${headerRow}">${sheet.columns
      .map((c, i) => `<c r="${columnLetter(i)}${headerRow}" t="inlineStr" s="${STYLE.header}"><is><t>${esc(c.header)}</t></is></c>`)
      .join("")}</row>`,
  );
  sheet.rows.forEach((row, r) => {
    const rowNum = firstDataRow + r;
    rows.push(
      `<row r="${rowNum}">${sheet.columns
        .map((c, i) => cellXml(`${columnLetter(i)}${rowNum}`, row[i], c.format ?? "text"))
        .join("")}</row>`,
    );
  });
  if (sheet.totals) {
    const rowNum = lastDataRow + 1;
    rows.push(
      `<row r="${rowNum}">${sheet.columns
        .map((c, i) => cellXml(`${columnLetter(i)}${rowNum}`, sheet.totals![i], c.format ?? "text", true))
        .join("")}</row>`,
    );
  }

  const cols = sheet.columns
    .map((c, i) => {
      const longest = Math.max(
        c.header.length,
        ...sheet.rows.slice(0, 200).map((r) => (r[i] === null || r[i] === undefined ? 0 : String(r[i]).length)),
      );
      const width = c.width ?? Math.min(Math.max(longest + 2, c.format === "date" ? 13 : 8), 48);
      return `<col min="${i + 1}" max="${i + 1}" width="${width}" customWidth="1"/>`;
    })
    .join("");

  return (
    XML +
    `<worksheet xmlns="${NS_MAIN}" xmlns:r="${NS_R}">` +
    `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${headerRow}" topLeftCell="A${headerRow + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` +
    `<sheetFormatPr defaultRowHeight="15"/>` +
    (cols ? `<cols>${cols}</cols>` : "") +
    `<sheetData>${rows.join("")}</sheetData>` +
    (sheet.rows.length > 0 ? `<autoFilter ref="A${headerRow}:${lastCol}${lastDataRow}"/>` : "") +
    `<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>` +
    (hasDrawing ? `<drawing r:id="rId1"/>` : "") +
    `</worksheet>`
  );
}

const STYLES_XML =
  XML +
  `<styleSheet xmlns="${NS_MAIN}">` +
  `<numFmts count="2">` +
  `<numFmt numFmtId="164" formatCode="&quot;₹&quot;#,##0"/>` +
  `<numFmt numFmtId="165" formatCode="mmm d, yyyy"/>` +
  `</numFmts>` +
  `<fonts count="5">` +
  `<font><sz val="11"/><name val="Calibri"/><family val="2"/></font>` +
  `<font><b/><sz val="11"/><name val="Calibri"/><family val="2"/></font>` +
  `<font><b/><sz val="14"/><name val="Calibri"/><family val="2"/></font>` +
  `<font><i/><sz val="10"/><color rgb="FF64748B"/><name val="Calibri"/><family val="2"/></font>` +
  `<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font>` +
  `</fonts>` +
  `<fills count="4">` +
  `<fill><patternFill patternType="none"/></fill>` +
  `<fill><patternFill patternType="gray125"/></fill>` +
  `<fill><patternFill patternType="solid"><fgColor rgb="FF0369A1"/><bgColor indexed="64"/></patternFill></fill>` +
  `<fill><patternFill patternType="solid"><fgColor rgb="FFF1F5F9"/><bgColor indexed="64"/></patternFill></fill>` +
  `</fills>` +
  `<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>` +
  `<border><left/><right/><top style="thin"><color rgb="FF94A3B8"/></top><bottom/><diagonal/></border></borders>` +
  `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
  `<cellXfs count="12">` +
  `<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>` + // 0 text
  `<xf numFmtId="0" fontId="4" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>` + // 1 header
  `<xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>` + // 2 int
  `<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>` + // 3 decimal (General: 4, 2.5)
  `<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>` + // 4 inr
  `<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>` + // 5 date
  `<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>` + // 6 title
  `<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>` + // 7 note
  `<xf numFmtId="0" fontId="1" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>` + // 8 total text
  `<xf numFmtId="3" fontId="1" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>` + // 9 total int
  `<xf numFmtId="0" fontId="1" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>` + // 10 total decimal
  `<xf numFmtId="164" fontId="1" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>` + // 11 total inr
  `</cellXfs>` +
  `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>` +
  `</styleSheet>`;

function drawingXml(sheet: SheetSpec): string {
  // Chart to the right of the table, 9 columns by 20 rows
  const fromCol = sheet.columns.length + 1;
  const fromRow = layoutOf(sheet).headerRow - 1;
  return (
    XML +
    `<xdr:wsDr xmlns:xdr="${NS_XDR}" xmlns:a="${NS_A}">` +
    `<xdr:twoCellAnchor editAs="oneCell">` +
    `<xdr:from><xdr:col>${fromCol}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${fromRow}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>` +
    `<xdr:to><xdr:col>${fromCol + 9}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${fromRow + 20}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>` +
    `<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="2" name="Chart 1"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr>` +
    `<xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm>` +
    `<a:graphic><a:graphicData uri="${NS_C}"><c:chart xmlns:c="${NS_C}" xmlns:r="${NS_R}" r:id="rId1"/></a:graphicData></a:graphic>` +
    `</xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor></xdr:wsDr>`
  );
}

const fill = (hex: string) => `<a:solidFill><a:srgbClr val="${hex}"/></a:solidFill>`;
const txPr = (size = 900, bold = false) =>
  `<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="${size}" b="${bold ? 1 : 0}"><a:solidFill><a:srgbClr val="334155"/></a:solidFill></a:defRPr></a:pPr><a:endParaRPr lang="en-US"/></a:p></c:txPr>`;

function chartXml(sheet: SheetSpec, sheetName: string): string {
  const chart = sheet.chart!;
  const { headerRow, firstDataRow, lastDataRow } = layoutOf(sheet);
  const ref = (col: number, from: number, to: number) =>
    `${quoteSheet(sheetName)}!$${columnLetter(col)}$${from}:$${columnLetter(col)}$${to}`;
  const catCol = chart.categoryColumn;
  const colors = chart.colors ?? CHART_HEX;

  const strCache = (values: CellValue[]) =>
    `<c:strCache><c:ptCount val="${values.length}"/>${values
      .map((v, i) => `<c:pt idx="${i}"><c:v>${esc(String(v ?? ""))}</c:v></c:pt>`)
      .join("")}</c:strCache>`;
  const numCache = (values: CellValue[]) =>
    `<c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="${values.length}"/>${values
      .map((v, i) => (typeof v === "number" && Number.isFinite(v) ? `<c:pt idx="${i}"><c:v>${v}</c:v></c:pt>` : ""))
      .join("")}</c:numCache>`;

  const series = chart.seriesColumns
    .map((col, s) => {
      const color = colors[s % colors.length];
      const values = sheet.rows.map((r) => r[col]);
      const points =
        chart.type === "doughnut"
          ? sheet.rows.map((_, i) => `<c:dPt><c:idx val="${i}"/><c:bubble3D val="0"/><c:spPr>${fill(colors[i % colors.length])}<a:ln w="12700"><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill></a:ln></c:spPr></c:dPt>`).join("")
          : "";
      const spPr =
        chart.type === "line"
          ? `<c:spPr><a:ln w="31750" cap="rnd">${fill(color)}<a:round/></a:ln></c:spPr><c:marker><c:symbol val="circle"/><c:size val="6"/><c:spPr>${fill(color)}<a:ln>${fill(color)}</a:ln></c:spPr></c:marker>`
          : chart.type === "doughnut"
            ? ""
            : `<c:spPr>${fill(color)}</c:spPr><c:invertIfNegative val="0"/>`;
      return (
        `<c:ser><c:idx val="${s}"/><c:order val="${s}"/>` +
        `<c:tx><c:strRef><c:f>${quoteSheet(sheetName)}!$${columnLetter(col)}$${headerRow}</c:f>${strCache([sheet.columns[col].header])}</c:strRef></c:tx>` +
        spPr +
        points +
        (chart.type === "doughnut"
          ? `<c:dLbls><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>${txPr(900, true)}<c:showLegendKey val="0"/><c:showVal val="1"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="0"/><c:showBubbleSize val="0"/><c:showLeaderLines val="1"/></c:dLbls>`
          : "") +
        `<c:cat><c:strRef><c:f>${ref(catCol, firstDataRow, lastDataRow)}</c:f>${strCache(sheet.rows.map((r) => r[catCol]))}</c:strRef></c:cat>` +
        `<c:val><c:numRef><c:f>${ref(col, firstDataRow, lastDataRow)}</c:f>${numCache(values)}</c:numRef></c:val>` +
        (chart.type === "line" ? `<c:smooth val="0"/>` : "") +
        `</c:ser>`
      );
    })
    .join("");

  // Whole-number counts get whole-number steps when they're small (no "0.5 hires")
  const counts = chart.seriesColumns.every((c) => sheet.columns[c]?.format === "int");
  const maxValue = Math.max(0, ...chart.seriesColumns.flatMap((c) => sheet.rows.map((r) => (typeof r[c] === "number" ? (r[c] as number) : 0))));
  const majorUnit = counts && maxValue <= 10 ? `<c:majorUnit val="1"/>` : "";

  const axes =
    `<c:catAx><c:axId val="500000001"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="b"/>` +
    `<c:numFmt formatCode="General" sourceLinked="1"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/>` +
    `<c:spPr><a:ln w="9525"><a:solidFill><a:srgbClr val="CBD5E1"/></a:solidFill></a:ln></c:spPr>${txPr()}` +
    `<c:crossAx val="500000002"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>` +
    `<c:valAx><c:axId val="500000002"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="l"/>` +
    `<c:majorGridlines><c:spPr><a:ln w="9525"><a:solidFill><a:srgbClr val="E2E8F0"/></a:solidFill></a:ln></c:spPr></c:majorGridlines>` +
    `<c:numFmt formatCode="${sheet.columns[chart.seriesColumns[0]]?.format === "inr" ? "&quot;₹&quot;#,##0" : "General"}" sourceLinked="0"/>` +
    `<c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln><a:noFill/></a:ln></c:spPr>${txPr()}` +
    `<c:crossAx val="500000001"/><c:crosses val="autoZero"/><c:crossBetween val="between"/>${majorUnit}</c:valAx>`;

  let plot: string;
  if (chart.type === "doughnut") {
    plot = `<c:doughnutChart><c:varyColors val="1"/>${series}<c:firstSliceAng val="0"/><c:holeSize val="55"/></c:doughnutChart>`;
  } else if (chart.type === "line") {
    plot = `<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>${series}<c:marker val="1"/><c:axId val="500000001"/><c:axId val="500000002"/></c:lineChart>${axes}`;
  } else {
    const stacked = chart.type === "stacked-column";
    plot =
      `<c:barChart><c:barDir val="col"/><c:grouping val="${stacked ? "stacked" : "clustered"}"/><c:varyColors val="0"/>${series}` +
      `<c:gapWidth val="${stacked ? 60 : 80}"/>${stacked ? `<c:overlap val="100"/>` : `<c:overlap val="-10"/>`}` +
      `<c:axId val="500000001"/><c:axId val="500000002"/></c:barChart>${axes}`;
  }

  const showLegend = chart.type === "doughnut" || chart.seriesColumns.length > 1;
  return (
    XML +
    `<c:chartSpace xmlns:c="${NS_C}" xmlns:a="${NS_A}" xmlns:r="${NS_R}">` +
    `<c:roundedCorners val="0"/>` +
    `<c:chart>` +
    `<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1300" b="1"/></a:pPr><a:r><a:rPr lang="en-US" sz="1300" b="1"><a:solidFill><a:srgbClr val="0F172A"/></a:solidFill></a:rPr><a:t>${esc(chart.title)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title>` +
    `<c:autoTitleDeleted val="0"/>` +
    `<c:plotArea><c:layout/>${plot}</c:plotArea>` +
    (showLegend ? `<c:legend><c:legendPos val="b"/><c:overlay val="0"/>${txPr()}</c:legend>` : "") +
    `<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/>` +
    `</c:chart>` +
    `<c:spPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:ln><a:noFill/></a:ln></c:spPr>` +
    `</c:chartSpace>`
  );
}

/** Builds the .xlsx file. Sheets with a `chart` get a native Excel chart next to their table. */
export function buildWorkbook(sheets: SheetSpec[]): Uint8Array {
  if (sheets.length === 0) throw new Error("A workbook needs at least one sheet");
  const names = safeSheetNames(sheets.map((s) => s.name));
  const files: Record<string, Uint8Array> = {};
  const put = (path: string, xml: string) => (files[path] = strToU8(xml));

  let chartCount = 0;
  const overrides: string[] = [
    `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>`,
    `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>`,
    `<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>`,
  ];

  sheets.forEach((sheet, i) => {
    const n = i + 1;
    const hasChart = !!sheet.chart && sheet.rows.length > 0;
    put(`xl/worksheets/sheet${n}.xml`, sheetXml(sheet, hasChart));
    overrides.push(
      `<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
    );
    if (hasChart) {
      const c = ++chartCount;
      put(
        `xl/worksheets/_rels/sheet${n}.xml.rels`,
        `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/drawing" Target="../drawings/drawing${c}.xml"/></Relationships>`,
      );
      put(`xl/drawings/drawing${c}.xml`, drawingXml(sheet));
      put(
        `xl/drawings/_rels/drawing${c}.xml.rels`,
        `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/chart" Target="../charts/chart${c}.xml"/></Relationships>`,
      );
      put(`xl/charts/chart${c}.xml`, chartXml(sheet, names[i]));
      overrides.push(
        `<Override PartName="/xl/drawings/drawing${c}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`,
        `<Override PartName="/xl/charts/chart${c}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>`,
      );
    }
  });

  // Filters need a hidden defined name per sheet for Excel to keep them
  const definedNames = sheets
    .map((sheet, i) => {
      if (sheet.rows.length === 0) return "";
      const { headerRow, lastDataRow } = layoutOf(sheet);
      const lastCol = columnLetter(sheet.columns.length - 1);
      return `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${esc(quoteSheet(names[i]))}!$A$${headerRow}:$${lastCol}$${lastDataRow}</definedName>`;
    })
    .join("");

  put(
    "xl/workbook.xml",
    XML +
      `<workbook xmlns="${NS_MAIN}" xmlns:r="${NS_R}"><bookViews><workbookView/></bookViews><sheets>${names
        .map((name, i) => `<sheet name="${esc(name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
        .join("")}</sheets>${definedNames ? `<definedNames>${definedNames}</definedNames>` : ""}</workbook>`,
  );
  put(
    "xl/_rels/workbook.xml.rels",
    `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${names
      .map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`)
      .join("")}<Relationship Id="rId${names.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
  );
  put("xl/styles.xml", STYLES_XML);
  put(
    "docProps/core.xml",
    `${XML}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:creator>Peoplo</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().replace(/\.\d{3}Z$/, "Z")}</dcterms:created></cp:coreProperties>`,
  );
  put(
    "_rels/.rels",
    `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`,
  );
  put(
    "[Content_Types].xml",
    `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${overrides.join("")}</Types>`,
  );

  return zipSync(files, { level: 6 });
}

/** Builds the workbook and has the browser save it. */
export function downloadWorkbook(fileName: string, sheets: SheetSpec[]) {
  const bytes = buildWorkbook(sheets);
  const blob = new Blob([bytes as Uint8Array<ArrayBuffer>], { type: XLSX_MIME });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName.endsWith(".xlsx") ? fileName : `${fileName}.xlsx`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
