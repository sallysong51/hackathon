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
  const { result, updateWallSegment, updateOpening, setFloorHeight, setResult } =
    useBuildingStore();

  const handleRecalculate = () => {
    if (!result) return;
    const wallSegments = result.wallSegments.map((seg) => {
      const openingArea = seg.openings.reduce(
        (sum, op) => sum + op.width * op.height,
        0
      );
      return {
        ...seg,
        area: seg.length * seg.height - openingArea,
      };
    });
    const totalWallArea = wallSegments.reduce((sum, s) => sum + s.length * s.height, 0);
    const totalOpeningArea = wallSegments.reduce(
      (sum, s) => sum + s.openings.reduce((os, o) => os + o.width * o.height, 0),
      0
    );
    const perimeter = wallSegments.reduce((sum, s) => sum + s.length, 0);

    setResult({
      ...result,
      wallSegments,
      perimeter,
      totalWallArea,
      totalOpeningArea,
      netCladdingArea: totalWallArea - totalOpeningArea,
    });
  };

  return (
    <Card className="p-4 bg-card border-border">
      <Accordion type="single" collapsible>
        <AccordionItem value="manual" className="border-none">
          <AccordionTrigger className="py-0 hover:no-underline">
            <div className="flex items-center gap-2">
              <svg
                className="w-4 h-4 text-primary"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931z"
                />
              </svg>
              <h2 className="text-sm font-semibold tracking-wide uppercase">
                Manual Corrections
              </h2>
            </div>
          </AccordionTrigger>
          <AccordionContent className="pt-3">
            {!result ? (
              <p className="text-xs text-muted-foreground italic">
                Run an analysis first to get editable dimensions, or enter values
                manually below.
              </p>
            ) : (
              <div className="space-y-4">
                {/* Floor Height */}
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">
                    Floor Height (m)
                  </Label>
                  <Input
                    type="number"
                    step={0.1}
                    value={result.floorHeight}
                    onChange={(e) => setFloorHeight(parseFloat(e.target.value) || 0)}
                    className="h-8 text-xs font-mono bg-input border-border"
                  />
                </div>

                <Separator className="bg-border" />

                {/* Wall Segments */}
                <div className="space-y-3">
                  <Label className="text-xs text-muted-foreground">
                    Wall Segments
                  </Label>
                  {result.wallSegments.map((seg) => (
                    <div
                      key={seg.id}
                      className="p-2 rounded border border-border bg-secondary/30 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium">{seg.label}</span>
                        <Badge
                          variant="outline"
                          className="text-[10px] px-1.5 py-0 font-mono border-primary/30 text-primary"
                        >
                          {seg.area.toFixed(1)} m2
                        </Badge>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <Label className="text-[10px] text-muted-foreground">
                            Length (m)
                          </Label>
                          <Input
                            type="number"
                            step={0.1}
                            value={seg.length}
                            onChange={(e) =>
                              updateWallSegment(seg.id, {
                                length: parseFloat(e.target.value) || 0,
                              })
                            }
                            className="h-7 text-xs font-mono bg-input border-border"
                          />
                        </div>
                        <div>
                          <Label className="text-[10px] text-muted-foreground">
                            Height (m)
                          </Label>
                          <Input
                            type="number"
                            step={0.1}
                            value={seg.height}
                            onChange={(e) =>
                              updateWallSegment(seg.id, {
                                height: parseFloat(e.target.value) || 0,
                              })
                            }
                            className="h-7 text-xs font-mono bg-input border-border"
                          />
                        </div>
                      </div>

                      {/* Openings */}
                      {seg.openings.length > 0 && (
                        <div className="pl-2 border-l-2 border-primary/20 space-y-1">
                          {seg.openings.map((op) => (
                            <div
                              key={op.id}
                              className="flex items-center gap-2"
                            >
                              <Badge
                                variant="outline"
                                className="text-[9px] px-1 py-0 border-border"
                              >
                                {op.type === "window" ? "WIN" : "DOOR"}
                              </Badge>
                              <Input
                                type="number"
                                step={0.1}
                                value={op.width}
                                onChange={(e) =>
                                  updateOpening(seg.id, op.id, {
                                    width: parseFloat(e.target.value) || 0,
                                  })
                                }
                                className="h-6 w-16 text-[10px] font-mono bg-input border-border"
                                placeholder="W"
                              />
                              <span className="text-[10px] text-muted-foreground">
                                x
                              </span>
                              <Input
                                type="number"
                                step={0.1}
                                value={op.height}
                                onChange={(e) =>
                                  updateOpening(seg.id, op.id, {
                                    height: parseFloat(e.target.value) || 0,
                                  })
                                }
                                className="h-6 w-16 text-[10px] font-mono bg-input border-border"
                                placeholder="H"
                              />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* Recalculate */}
                <button
                  onClick={handleRecalculate}
                  className="w-full h-8 rounded-md text-xs font-medium transition-all bg-secondary text-secondary-foreground hover:bg-secondary/80 border border-border"
                >
                  Recalculate
                </button>
              </div>
            )}
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </Card>
  );
}
