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

export function CalculationResults() {
  const result = useBuildingStore((s) => s.result);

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
            unit="m2"
          />
          <StatCard
            label="Opening Area"
            value={result.totalOpeningArea.toFixed(1)}
            unit="m2"
          />
          <StatCard
            label="Net Cladding Area"
            value={result.netCladdingArea.toFixed(1)}
            unit="m2"
            accent
          />
        </div>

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
                  <th className="text-left p-2 font-medium text-muted-foreground">
                    Wall
                  </th>
                  <th className="text-right p-2 font-medium text-muted-foreground">
                    Length
                  </th>
                  <th className="text-right p-2 font-medium text-muted-foreground">
                    Height
                  </th>
                  <th className="text-right p-2 font-medium text-muted-foreground">
                    Gross
                  </th>
                  <th className="text-right p-2 font-medium text-muted-foreground">
                    Openings
                  </th>
                  <th className="text-right p-2 font-medium text-muted-foreground">
                    Net
                  </th>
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
                      <td className="p-2 font-sans font-medium">
                        {seg.label}
                      </td>
                      <td className="p-2 text-right">{seg.length.toFixed(1)} m</td>
                      <td className="p-2 text-right">{seg.height.toFixed(1)} m</td>
                      <td className="p-2 text-right">{gross.toFixed(1)} m2</td>
                      <td className="p-2 text-right text-destructive">
                        -{openingArea.toFixed(1)} m2
                      </td>
                      <td className="p-2 text-right text-primary font-bold">
                        {(gross - openingArea).toFixed(1)} m2
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-primary/5 font-bold">
                  <td className="p-2 font-sans">Total</td>
                  <td className="p-2 text-right">
                    {result.perimeter.toFixed(1)} m
                  </td>
                  <td className="p-2 text-right">—</td>
                  <td className="p-2 text-right">
                    {result.totalWallArea.toFixed(1)} m2
                  </td>
                  <td className="p-2 text-right text-destructive">
                    -{result.totalOpeningArea.toFixed(1)} m2
                  </td>
                  <td className="p-2 text-right text-primary">
                    {result.netCladdingArea.toFixed(1)} m2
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
          <div className="space-y-2">
            {[
              { name: "Standard Panels (1200x600mm)", coverage: 0.72 },
              { name: "Large Panels (2400x1200mm)", coverage: 2.88 },
              { name: "Brick Slips (per m2)", coverage: 1.0 },
            ].map((mat) => {
              const qty = Math.ceil(
                result.netCladdingArea / mat.coverage
              );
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
                      +10% waste: {withWaste}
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
