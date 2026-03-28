"use client";

import { useBuildingStore, DrawingType } from "@/store/use-building-store";

const TAB_LABELS: { type: DrawingType; label: string }[] = [
  { type: "floor-plan", label: "Floor Plan" },
  { type: "elevation", label: "Elevation" },
  { type: "section", label: "Section" },
];

export function PlanViewer() {
  const { drawings, activeDrawingTab, setActiveDrawingTab } = useBuildingStore();
  const currentDrawing = drawings[activeDrawingTab];

  return (
    <div className="h-full flex flex-col">
      {/* Sub-tabs for drawing types */}
      <div className="flex items-center gap-1 px-3 pt-3 pb-2">
        {TAB_LABELS.map((tab) => {
          const hasDrawing = drawings[tab.type] !== null;
          const isActive = activeDrawingTab === tab.type;
          return (
            <button
              key={tab.type}
              onClick={() => setActiveDrawingTab(tab.type)}
              className={`px-3 py-1.5 rounded text-xs font-medium transition-all ${
                isActive
                  ? "bg-primary/15 text-primary border border-primary/30"
                  : hasDrawing
                  ? "bg-secondary/50 text-foreground hover:bg-secondary border border-transparent"
                  : "text-muted-foreground hover:text-foreground border border-transparent"
              }`}
            >
              {tab.label}
              {hasDrawing && (
                <span className="ml-1.5 inline-block w-1.5 h-1.5 rounded-full bg-primary" />
              )}
            </button>
          );
        })}
      </div>

      {/* Drawing display area */}
      <div className="flex-1 relative overflow-hidden m-3 mt-0 rounded-lg border border-border blueprint-grid">
        {currentDrawing?.imageUrl ? (
          <div className="absolute inset-0 flex items-center justify-center p-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={currentDrawing.imageUrl}
              alt={`${activeDrawingTab} drawing`}
              className="max-w-full max-h-full object-contain rounded"
              style={{ filter: "brightness(0.95) contrast(1.05)" }}
            />
            {/* Overlay placeholder for AI annotations */}
            <div className="absolute inset-0 pointer-events-none">
              {/* AI-detected dimensions will be rendered here as overlays */}
            </div>
          </div>
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
            <svg
              className="w-16 h-16 text-muted-foreground/30"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={0.75}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M2.25 21h19.5m-18-18v18m10.5-18v18m6-13.5V21M6.75 6.75h.75m-.75 3h.75m-.75 3h.75m3-6h.75m-.75 3h.75m-.75 3h.75M6.75 21v-3.375c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21M3 3h12m-.75 4.5H21m-3.75 7.5h.008v.008h-.008v-.008zm0 3h.008v.008h-.008v-.008z"
              />
            </svg>
            <div className="text-center">
              <p className="text-sm text-muted-foreground">No drawing uploaded</p>
              <p className="text-xs text-muted-foreground/60 mt-1">
                Upload a {activeDrawingTab.replace("-", " ")} PDF to view it here
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
