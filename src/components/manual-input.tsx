"use client";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { useBuildingStore } from "@/store/use-building-store";

export function ManualInput() {
  const {
    buildingData,
    updateBuildingWallLength,
    updateBuildingDimensions,
    updateBuildingOpening,
    recalculateFromBuildingData,
  } = useBuildingStore();

  if (!buildingData) {
    return (
      <Card className="p-4 bg-card border-border">
        <Accordion type="single" collapsible>
          <AccordionItem value="manual" className="border-none">
            <AccordionTrigger className="py-0 hover:no-underline">
              <div className="flex items-center gap-2">
                <svg className="w-4 h-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931z" />
                </svg>
                <h2 className="text-sm font-semibold tracking-wide uppercase">Manual Corrections</h2>
              </div>
            </AccordionTrigger>
            <AccordionContent className="pt-3">
              <p className="text-xs text-muted-foreground italic">
                Run an analysis first to get editable dimensions.
              </p>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </Card>
    );
  }

  const { floorPlan, elevation } = buildingData;
  const primaryFace = elevation.faces[0];
  const wallHeightMm = primaryFace?.wallHeight
    ?? (primaryFace ? primaryFace.eaveHeight - primaryFace.socketHeight : 2700);

  return (
    <Card className="p-4 bg-card border-border">
      <Accordion type="single" collapsible>
        <AccordionItem value="manual" className="border-none">
          <AccordionTrigger className="py-0 hover:no-underline">
            <div className="flex items-center gap-2">
              <svg className="w-4 h-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931z" />
              </svg>
              <h2 className="text-sm font-semibold tracking-wide uppercase">Manual Corrections</h2>
              <Badge variant="outline" className="text-[9px] px-1.5 py-0 border-primary/30 text-primary font-mono">
                LIVE 3D
              </Badge>
            </div>
          </AccordionTrigger>
          <AccordionContent className="pt-3">
            <div className="space-y-4">
              {/* Building Dimensions */}
              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">Building Dimensions (mm)</Label>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label className="text-[10px] text-muted-foreground">Width</Label>
                    <Input
                      type="number"
                      step={100}
                      value={floorPlan.buildingWidth}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value) || 0;
                        updateBuildingDimensions(val, floorPlan.buildingDepth);
                      }}
                      className="h-8 text-xs font-mono bg-input border-border"
                    />
                  </div>
                  <div>
                    <Label className="text-[10px] text-muted-foreground">Depth</Label>
                    <Input
                      type="number"
                      step={100}
                      value={floorPlan.buildingDepth}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value) || 0;
                        updateBuildingDimensions(floorPlan.buildingWidth, val);
                      }}
                      className="h-8 text-xs font-mono bg-input border-border"
                    />
                  </div>
                </div>
                <div>
                  <Label className="text-[10px] text-muted-foreground">Wall Height (mm)</Label>
                  <Input
                    type="number"
                    step={100}
                    value={wallHeightMm}
                    disabled
                    className="h-8 text-xs font-mono bg-input border-border opacity-60"
                  />
                  <p className="text-[9px] text-muted-foreground/60 mt-0.5">From elevation analysis</p>
                </div>
              </div>

              <Separator className="bg-border" />

              {/* Wall Segments */}
              <div className="space-y-3">
                <Label className="text-xs text-muted-foreground">Wall Segments</Label>
                {floorPlan.wallSegments.map((seg, i) => {
                  const wallOpenings = floorPlan.openings.filter(
                    (o) => o.wallDirection.toLowerCase() === seg.direction.toLowerCase()
                  );
                  const lengthM = seg.length / 1000;
                  const heightM = wallHeightMm / 1000;
                  const grossArea = lengthM * heightM;
                  const openingArea = wallOpenings.reduce(
                    (sum, o) => sum + (o.width / 1000) * (o.height / 1000),
                    0
                  );
                  const netArea = Math.max(0, grossArea - openingArea);

                  return (
                    <div
                      key={`${seg.direction}-${i}`}
                      className="p-2 rounded border border-border bg-secondary/30 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium capitalize">{seg.direction}</span>
                        <Badge
                          variant="outline"
                          className="text-[10px] px-1.5 py-0 font-mono border-primary/30 text-primary"
                        >
                          {netArea.toFixed(1)} m²
                        </Badge>
                      </div>
                      <div>
                        <Label className="text-[10px] text-muted-foreground">Length (mm)</Label>
                        <Input
                          type="number"
                          step={100}
                          value={seg.length}
                          onChange={(e) =>
                            updateBuildingWallLength(seg.direction, parseFloat(e.target.value) || 0)
                          }
                          className="h-7 text-xs font-mono bg-input border-border"
                        />
                      </div>

                      {/* Openings on this wall */}
                      {wallOpenings.length > 0 && (
                        <div className="pl-2 border-l-2 border-primary/20 space-y-1">
                          {wallOpenings.map((op) => {
                            const globalIdx = floorPlan.openings.indexOf(op);
                            return (
                              <div key={globalIdx} className="flex items-center gap-2">
                                <Badge variant="outline" className="text-[9px] px-1 py-0 border-border shrink-0">
                                  {op.type === "window" ? "WIN" : "DOOR"}
                                </Badge>
                                <span className="text-[9px] text-muted-foreground shrink-0">{op.code}</span>
                                <Input
                                  type="number"
                                  step={10}
                                  value={op.width}
                                  onChange={(e) =>
                                    updateBuildingOpening(globalIdx, {
                                      width: parseFloat(e.target.value) || 0,
                                    })
                                  }
                                  className="h-6 w-16 text-[10px] font-mono bg-input border-border"
                                  placeholder="W"
                                />
                                <span className="text-[10px] text-muted-foreground">x</span>
                                <Input
                                  type="number"
                                  step={10}
                                  value={op.height}
                                  onChange={(e) =>
                                    updateBuildingOpening(globalIdx, {
                                      height: parseFloat(e.target.value) || 0,
                                    })
                                  }
                                  className="h-6 w-16 text-[10px] font-mono bg-input border-border"
                                  placeholder="H"
                                />
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Recalculate */}
              <button
                onClick={recalculateFromBuildingData}
                className="w-full h-8 rounded-md text-xs font-medium transition-all bg-primary text-primary-foreground hover:bg-primary/90 border border-primary/50"
              >
                Recalculate Areas
              </button>
              <p className="text-[9px] text-muted-foreground/60 text-center">
                3D model updates in real-time. Click Recalculate to update area calculations.
              </p>
            </div>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </Card>
  );
}
