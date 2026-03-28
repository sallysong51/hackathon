"use client";

import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useBuildingStore } from "@/store/use-building-store";

function StatCard({
  label,
  value,
  unit,
  accent = false,
}: {
  label: string;
  value: string;
  unit: string;
  accent?: boolean;
}) {
  return (
    <div
      className={`p-3 rounded-lg border ${
        accent
          ? "border-primary/30 bg-primary/5"
          : "border-border bg-secondary/30"
      }`}
    >
      <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">
        {label}
      </p>
      <div className="flex items-baseline gap-1">
        <span
          className={`text-xl font-mono font-bold ${
            accent ? "text-primary" : "text-foreground"
          }`}
        >
          {value}
        </span>
        <span className="text-xs text-muted-foreground">{unit}</span>
      </div>
    </div>
  );
}

function exportCSV(result: {
  perimeter: number;
  totalWallArea: number;
  totalOpeningArea: number;
  netCladdingArea: number;
  wallSegments: Array<{
    label: string;
    length: number;
    height: number;
    openings: Array<{ width: number; height: number; type: string }>;
  }>;
}) {
  const rows = [
    ["Wall", "Length (m)", "Height (m)", "Gross Area (m²)", "Opening Area (m²)", "Net Area (m²)"],
    ...result.wallSegments.map((seg) => {
      const gross = seg.length * seg.height;
      const opArea = seg.openings.reduce((s, o) => s + o.width * o.height, 0);
      return [seg.label, seg.length.toFixed(2), seg.height.toFixed(2), gross.toFixed(2), opArea.toFixed(2), (gross - opArea).toFixed(2)];
    }),
    [],
    ["Summary"],
    ["Perimeter", result.perimeter.toFixed(2), "m"],
    ["Total Wall Area", result.totalWallArea.toFixed(2), "m²"],
    ["Total Opening Area", result.totalOpeningArea.toFixed(2), "m²"],
    ["Net Cladding Area", result.netCladdingArea.toFixed(2), "m²"],
  ];

  const csv = rows.map((r) => r.join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `exterior-calculation-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportPrintableReport(result: {
  perimeter: number;
  totalWallArea: number;
  totalOpeningArea: number;
  netCladdingArea: number;
  wallSegments: Array<{
    label: string;
    length: number;
    height: number;
    area: number;
    openings: Array<{ width: number; height: number; type: string }>;
  }>;
}) {
  // Build the report HTML safely using DOM APIs
  const win = window.open("", "_blank");
  if (!win) {
    alert("Please allow popups to generate the report.");
    return;
  }

  const doc = win.document;
  doc.title = "Exterior Calculation Report";

  // Add styles
  const style = doc.createElement("style");
  style.textContent = `
    body { font-family: system-ui, sans-serif; max-width: 800px; margin: 40px auto; padding: 20px; color: #1a1a1a; }
    h1 { font-size: 20px; border-bottom: 2px solid #0ea5e9; padding-bottom: 8px; }
    h2 { font-size: 14px; color: #666; margin-top: 24px; text-transform: uppercase; letter-spacing: 1px; }
    table { width: 100%; border-collapse: collapse; margin: 12px 0; font-size: 13px; }
    th, td { padding: 8px 12px; border: 1px solid #ddd; text-align: right; }
    th { background: #f5f5f5; text-align: left; font-weight: 600; }
    td:first-child { text-align: left; font-weight: 500; }
    .summary { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin: 16px 0; }
    .stat { padding: 12px; border: 1px solid #ddd; border-radius: 6px; }
    .stat-label { font-size: 10px; text-transform: uppercase; color: #888; letter-spacing: 0.5px; }
    .stat-value { font-size: 22px; font-weight: bold; font-family: monospace; }
    .accent .stat-value { color: #0ea5e9; }
    .footer { margin-top: 32px; font-size: 11px; color: #aaa; border-top: 1px solid #eee; padding-top: 12px; }
    @media print { body { margin: 0; } }
  `;
  doc.head.appendChild(style);

  // Title
  const h1 = doc.createElement("h1");
  h1.textContent = "Exterior Cladding Calculation Report";
  doc.body.appendChild(h1);

  // Date
  const dateP = doc.createElement("p");
  dateP.style.cssText = "color:#666;font-size:12px";
  dateP.textContent = `Generated: ${new Date().toLocaleString()}`;
  doc.body.appendChild(dateP);

  // Summary heading
  const h2Summary = doc.createElement("h2");
  h2Summary.textContent = "Summary";
  doc.body.appendChild(h2Summary);

  // Summary stats
  const summaryDiv = doc.createElement("div");
  summaryDiv.className = "summary";
  const stats = [
    { label: "Building Perimeter", value: `${result.perimeter.toFixed(1)} m`, accent: false },
    { label: "Total Wall Area", value: `${result.totalWallArea.toFixed(1)} m²`, accent: false },
    { label: "Opening Area", value: `${result.totalOpeningArea.toFixed(1)} m²`, accent: false },
    { label: "Net Cladding Area", value: `${result.netCladdingArea.toFixed(1)} m²`, accent: true },
  ];
  for (const s of stats) {
    const statDiv = doc.createElement("div");
    statDiv.className = s.accent ? "stat accent" : "stat";
    const labelDiv = doc.createElement("div");
    labelDiv.className = "stat-label";
    labelDiv.textContent = s.label;
    const valueDiv = doc.createElement("div");
    valueDiv.className = "stat-value";
    valueDiv.textContent = s.value;
    statDiv.appendChild(labelDiv);
    statDiv.appendChild(valueDiv);
    summaryDiv.appendChild(statDiv);
  }
  doc.body.appendChild(summaryDiv);

  // Wall breakdown heading
  const h2Walls = doc.createElement("h2");
  h2Walls.textContent = "Wall Breakdown";
  doc.body.appendChild(h2Walls);

  // Table
  const table = doc.createElement("table");
  const thead = doc.createElement("thead");
  const headerRow = doc.createElement("tr");
  for (const header of ["Wall", "Length (m)", "Height (m)", "Gross (m²)", "Openings (m²)", "Net (m²)"]) {
    const th = doc.createElement("th");
    th.textContent = header;
    headerRow.appendChild(th);
  }
  thead.appendChild(headerRow);
  table.appendChild(thead);

  const tbody = doc.createElement("tbody");
  for (const seg of result.wallSegments) {
    const gross = seg.length * seg.height;
    const opArea = seg.openings.reduce((s, o) => s + o.width * o.height, 0);
    const tr = doc.createElement("tr");
    const values = [seg.label, seg.length.toFixed(2), seg.height.toFixed(2), gross.toFixed(2), `-${opArea.toFixed(2)}`, (gross - opArea).toFixed(2)];
    values.forEach((val, idx) => {
      const td = doc.createElement("td");
      td.textContent = val;
      if (idx === 4) td.style.color = "#ef4444";
      if (idx === 5) td.style.fontWeight = "bold";
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  }
  table.appendChild(tbody);

  // Footer row
  const tfoot = doc.createElement("tfoot");
  const footRow = doc.createElement("tr");
  footRow.style.cssText = "font-weight:bold;background:#f0f9ff";
  const footValues = ["Total", result.perimeter.toFixed(2), "—", result.totalWallArea.toFixed(2), `-${result.totalOpeningArea.toFixed(2)}`, result.netCladdingArea.toFixed(2)];
  footValues.forEach((val, idx) => {
    const td = doc.createElement("td");
    td.textContent = val;
    if (idx === 4) td.style.color = "#ef4444";
    footRow.appendChild(td);
  });
  tfoot.appendChild(footRow);
  table.appendChild(tfoot);
  doc.body.appendChild(table);

  // Footer
  const footer = doc.createElement("div");
  footer.className = "footer";
  footer.textContent = "Construction Cost Estimator — AI Vision Analysis Report";
  doc.body.appendChild(footer);

  doc.close();
  win.print();
}

export function CalculationResults() {
  const result = useBuildingStore((s) => s.result);
  const exteriorCalc = useBuildingStore((s) => s.exteriorCalc);

  if (!result) {
    return (
      <div className="h-full flex flex-col items-center justify-center gap-3 p-6">
        <svg
          className="w-16 h-16 text-muted-foreground/20"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={0.75}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M15.75 15.75V18m-7.5-6.75h.008v.008H8.25v-.008zm0 2.25h.008v.008H8.25V13.5zm0 2.25h.008v.008H8.25v-.008zm0 2.25h.008v.008H8.25V18zm2.498-6.75h.007v.008h-.007v-.008zm0 2.25h.007v.008h-.007V13.5zm0 2.25h.007v.008h-.007v-.008zm0 2.25h.007v.008h-.007V18zm2.504-6.75h.008v.008h-.008v-.008zm0 2.25h.008v.008h-.008V13.5zm0 2.25h.008v.008h-.008v-.008zm0 2.25h.008v.008h-.008V18zm2.498-6.75h.008v.008h-.008v-.008zm0 2.25h.008v.008h-.008V13.5zM8.25 6h7.5v2.25h-7.5V6zM12 2.25c-1.892 0-3.758.11-5.593.322C5.307 2.7 4.5 3.65 4.5 4.757V19.5a2.25 2.25 0 002.25 2.25h10.5a2.25 2.25 0 002.25-2.25V4.757c0-1.108-.806-2.057-1.907-2.185A48.507 48.507 0 0012 2.25z"
          />
        </svg>
        <div className="text-center">
          <p className="text-sm text-muted-foreground">No results yet</p>
          <p className="text-xs text-muted-foreground/60 mt-1">
            Upload drawings and run analysis to see calculations
          </p>
        </div>
      </div>
    );
  }

  return (
    <ScrollArea className="h-full">
      <div className="p-4 space-y-4">
        {/* Export buttons */}
        <div className="flex gap-2">
          <button
            onClick={() => exportCSV(result)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs border border-border bg-secondary/50 text-foreground hover:bg-secondary transition-colors"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
            </svg>
            CSV
          </button>
          <button
            onClick={() => exportPrintableReport(result)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs border border-border bg-secondary/50 text-foreground hover:bg-secondary transition-colors"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6.72 13.829c-.24.03-.48.062-.72.096m.72-.096a42.415 42.415 0 0110.56 0m-10.56 0L6.34 18m10.94-4.171c.24.03.48.062.72.096m-.72-.096L17.66 18m0 0l.229 2.523a1.125 1.125 0 01-1.12 1.227H7.231c-.662 0-1.18-.568-1.12-1.227L6.34 18m11.318 0h1.091A2.25 2.25 0 0021 15.75V9.456c0-1.081-.768-2.015-1.837-2.175a48.055 48.055 0 00-1.913-.247M6.34 18H5.25A2.25 2.25 0 013 15.75V9.456c0-1.081.768-2.015 1.837-2.175a48.041 48.041 0 011.913-.247m10.5 0a48.536 48.536 0 00-10.5 0m10.5 0V3.375c0-.621-.504-1.125-1.125-1.125h-8.25c-.621 0-1.125.504-1.125 1.125v3.659M18.75 12h.008v.008h-.008V12zm-8.25 0h.008v.008H10.5V12z" />
            </svg>
            PDF
          </button>
        </div>

        {/* Summary Stats */}
        <div className="grid grid-cols-2 gap-2">
          <StatCard
            label="Building Perimeter"
            value={result.perimeter.toFixed(1)}
            unit="m"
          />
          <StatCard
            label="Total Wall Area"
            value={result.totalWallArea.toFixed(1)}
            unit="m²"
          />
          <StatCard
            label="Opening Area"
            value={result.totalOpeningArea.toFixed(1)}
            unit="m²"
          />
          <StatCard
            label="Net Cladding Area"
            value={result.netCladdingArea.toFixed(1)}
            unit="m²"
            accent
          />
        </div>

        {/* Gable & waste from exteriorCalc */}
        {exteriorCalc && (
          <div className="grid grid-cols-2 gap-2">
            <StatCard
              label="Gable Area"
              value={exteriorCalc.gableArea.toFixed(1)}
              unit="m²"
            />
            <StatCard
              label="Total Cladding (+10%)"
              value={exteriorCalc.claddingArea.toFixed(1)}
              unit="m²"
              accent
            />
          </div>
        )}

        <Separator className="bg-border" />

        {/* Wall Breakdown Table */}
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
            Wall Breakdown
          </h3>
          <div className="rounded-lg border border-border overflow-hidden">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-secondary/50 border-b border-border">
                  <th className="text-left p-2 font-medium text-muted-foreground">Wall</th>
                  <th className="text-right p-2 font-medium text-muted-foreground">Length</th>
                  <th className="text-right p-2 font-medium text-muted-foreground">Height</th>
                  <th className="text-right p-2 font-medium text-muted-foreground">Gross</th>
                  <th className="text-right p-2 font-medium text-muted-foreground">Openings</th>
                  <th className="text-right p-2 font-medium text-muted-foreground">Net</th>
                </tr>
              </thead>
              <tbody className="font-mono">
                {result.wallSegments.map((seg, i) => {
                  const gross = seg.length * seg.height;
                  const openingArea = seg.openings.reduce(
                    (s, o) => s + o.width * o.height,
                    0
                  );
                  return (
                    <tr
                      key={seg.id}
                      className={`border-b border-border/50 ${
                        i % 2 === 0 ? "" : "bg-secondary/20"
                      }`}
                    >
                      <td className="p-2 font-sans font-medium">{seg.label}</td>
                      <td className="p-2 text-right">{seg.length.toFixed(1)} m</td>
                      <td className="p-2 text-right">{seg.height.toFixed(1)} m</td>
                      <td className="p-2 text-right">{gross.toFixed(1)} m²</td>
                      <td className="p-2 text-right text-destructive">
                        -{openingArea.toFixed(1)} m²
                      </td>
                      <td className="p-2 text-right text-primary font-bold">
                        {(gross - openingArea).toFixed(1)} m²
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-primary/5 font-bold">
                  <td className="p-2 font-sans">Total</td>
                  <td className="p-2 text-right">{result.perimeter.toFixed(1)} m</td>
                  <td className="p-2 text-right">—</td>
                  <td className="p-2 text-right">{result.totalWallArea.toFixed(1)} m²</td>
                  <td className="p-2 text-right text-destructive">
                    -{result.totalOpeningArea.toFixed(1)} m²
                  </td>
                  <td className="p-2 text-right text-primary">
                    {result.netCladdingArea.toFixed(1)} m²
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        <Separator className="bg-border" />

        {/* Cladding Material Estimate */}
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
            Cladding Material Estimate
          </h3>
          {exteriorCalc && (
            <p className="text-[10px] text-muted-foreground mb-2">
              Material: {exteriorCalc.claddingMaterial.type} ({exteriorCalc.claddingMaterial.dimensions})
            </p>
          )}
          <div className="space-y-2">
            {[
              { name: "Standard Panels (1200x600mm)", coverage: 0.72 },
              { name: "Large Panels (2400x1200mm)", coverage: 2.88 },
              { name: "Brick Slips (per m²)", coverage: 1.0 },
            ].map((mat) => {
              const area = exteriorCalc?.claddingArea || result.netCladdingArea;
              const qty = Math.ceil(area / mat.coverage);
              const withWaste = Math.ceil(qty * 1.1);
              return (
                <div
                  key={mat.name}
                  className="flex items-center justify-between p-2 rounded border border-border bg-secondary/20"
                >
                  <span className="text-xs">{mat.name}</span>
                  <div className="flex items-center gap-2">
                    <Badge
                      variant="outline"
                      className="text-[10px] px-1.5 py-0 font-mono border-border"
                    >
                      {qty} units
                    </Badge>
                    <Badge
                      variant="outline"
                      className="text-[10px] px-1.5 py-0 font-mono border-primary/30 text-primary"
                    >
                      +10%: {withWaste}
                    </Badge>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </ScrollArea>
  );
}
