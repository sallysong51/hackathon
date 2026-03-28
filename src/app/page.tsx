"use client";

import dynamic from "next/dynamic";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { UploadSection } from "@/components/upload-section";
import { ModelSettings } from "@/components/model-settings";
import { ManualInput } from "@/components/manual-input";
import { PlanViewer } from "@/components/plan-viewer";
import { CalculationResults } from "@/components/calculation-results";
import { AILogViewer } from "@/components/ai-log-viewer";
import { AgenticLogViewer } from "@/components/agentic-log-viewer";
import { ModelComparison } from "@/components/test/ModelComparison";
import { useBuildingStore } from "@/store/use-building-store";

// Dynamic import for 3D viewer (heavy WebGL bundle)
const Building3DViewer = dynamic(
  () =>
    import("@/components/building-3d-viewer").then(
      (mod) => mod.Building3DViewer
    ),
  {
    ssr: false,
    loading: () => (
      <div className="h-full flex items-center justify-center">
        <div className="flex flex-col items-center gap-2">
          <svg
            className="w-8 h-8 text-primary animate-spin"
            viewBox="0 0 24 24"
            fill="none"
          >
            <circle
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="2"
              strokeDasharray="60"
              strokeDashoffset="15"
            />
          </svg>
          <span className="text-xs text-muted-foreground">
            Loading 3D engine...
          </span>
        </div>
      </div>
    ),
  }
);

export default function Home() {
  const { activeRightTab, setActiveRightTab, batchResponse, batchProgress, batchRunning } = useBuildingStore();

  return (
    <div className="h-screen w-screen flex flex-col bg-background">
      {/* Header */}
      <header className="h-12 border-b border-border flex items-center justify-between px-4 flex-shrink-0 bg-card/50 backdrop-blur">
        <div className="flex items-center gap-3">
          {/* Logo mark */}
          <div className="w-7 h-7 rounded bg-primary/15 border border-primary/30 flex items-center justify-center">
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
                d="M2.25 21h19.5m-18-18v18m10.5-18v18m6-13.5V21M6.75 6.75h.75m-.75 3h.75m-.75 3h.75m3-6h.75m-.75 3h.75m-.75 3h.75M6.75 21v-3.375c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21M3 3h12m-.75 4.5H21m-3.75 7.5h.008v.008h-.008v-.008zm0 3h.008v.008h-.008v-.008z"
              />
            </svg>
          </div>
          <div>
            <h1 className="text-sm font-semibold tracking-tight text-foreground">
              Construction Cost Estimator
            </h1>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge
            variant="outline"
            className="text-[10px] px-2 py-0.5 border-primary/30 text-primary font-mono"
          >
            v0.1.0
          </Badge>
          <Badge
            variant="outline"
            className="text-[10px] px-2 py-0.5 border-border text-muted-foreground"
          >
            AI Vision Analysis
          </Badge>
        </div>
      </header>

      {/* Main content */}
      <div className="flex-1 flex min-h-0">
        {/* Left panel — 40% */}
        <aside className="w-[40%] min-w-[360px] max-w-[520px] border-r border-border flex flex-col">
          <ScrollArea className="flex-1">
            <div className="p-4 space-y-3">
              <UploadSection />
              <ModelSettings />
              <ManualInput />
            </div>
          </ScrollArea>
        </aside>

        {/* Right panel — 60% */}
        <main className="flex-1 flex flex-col min-w-0">
          <Tabs
            value={activeRightTab}
            onValueChange={setActiveRightTab}
            className="flex-1 flex flex-col"
          >
            <div className="border-b border-border px-4 flex items-center justify-between">
              <TabsList className="bg-transparent h-10 gap-1">
                <TabsTrigger
                  value="viewer"
                  className="text-xs data-[state=active]:bg-primary/10 data-[state=active]:text-primary data-[state=active]:shadow-none rounded px-3"
                >
                  <svg
                    className="w-3.5 h-3.5 mr-1.5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909M3.75 21h16.5a2.25 2.25 0 002.25-2.25V5.25a2.25 2.25 0 00-2.25-2.25H3.75A2.25 2.25 0 001.5 5.25v13.5A2.25 2.25 0 003.75 21z"
                    />
                  </svg>
                  Drawing Viewer
                </TabsTrigger>
                <TabsTrigger
                  value="3d"
                  className="text-xs data-[state=active]:bg-primary/10 data-[state=active]:text-primary data-[state=active]:shadow-none rounded px-3"
                >
                  <svg
                    className="w-3.5 h-3.5 mr-1.5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M21 7.5l-9-5.25L3 7.5m18 0l-9 5.25m9-5.25v9l-9 5.25M3 7.5l9 5.25M3 7.5v9l9 5.25m0-9v9"
                    />
                  </svg>
                  3D Model
                </TabsTrigger>
                <TabsTrigger
                  value="results"
                  className="text-xs data-[state=active]:bg-primary/10 data-[state=active]:text-primary data-[state=active]:shadow-none rounded px-3"
                >
                  <svg
                    className="w-3.5 h-3.5 mr-1.5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M3.75 3v11.25A2.25 2.25 0 006 16.5h2.25M3.75 3h-1.5m1.5 0h16.5m0 0h1.5m-1.5 0v11.25A2.25 2.25 0 0118 16.5h-2.25m-7.5 0h7.5m-7.5 0l-1 3m8.5-3l1 3m0 0l.5 1.5m-.5-1.5h-9.5m0 0l-.5 1.5"
                    />
                  </svg>
                  Results
                </TabsTrigger>
                <TabsTrigger
                  value="ai-log"
                  className="text-xs data-[state=active]:bg-primary/10 data-[state=active]:text-primary data-[state=active]:shadow-none rounded px-3"
                >
                  <svg
                    className="w-3.5 h-3.5 mr-1.5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m5.231 13.481L15 17.25m-4.5-15H5.625c-.621 0-1.125.504-1.125 1.125v16.5c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9zm3.75 11.625a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z"
                    />
                  </svg>
                  AI Log
                </TabsTrigger>
                <TabsTrigger
                  value="agent"
                  className="text-xs data-[state=active]:bg-primary/10 data-[state=active]:text-primary data-[state=active]:shadow-none rounded px-3"
                >
                  <svg
                    className="w-3.5 h-3.5 mr-1.5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M9.75 3.104v5.714a2.25 2.25 0 01-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.301 24.301 0 014.5 0m0 0v5.714c0 .597.237 1.17.659 1.591L19.8 15.3M14.25 3.104c.251.023.501.05.75.082M19.8 15.3l-1.57.393A9.065 9.065 0 0112 15a9.065 9.065 0 00-6.23.693L5 14.5m14.8.8l1.402 1.402c1.232 1.232.65 3.318-1.067 3.611A48.309 48.309 0 0112 21c-2.773 0-5.491-.235-8.135-.687-1.718-.293-2.3-2.379-1.067-3.61L5 14.5"
                    />
                  </svg>
                  Agent
                </TabsTrigger>
                <TabsTrigger
                  value="comparison"
                  className="text-xs data-[state=active]:bg-primary/10 data-[state=active]:text-primary data-[state=active]:shadow-none rounded px-3"
                >
                  <svg
                    className="w-3.5 h-3.5 mr-1.5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z"
                    />
                  </svg>
                  Comparison
                </TabsTrigger>
              </TabsList>
            </div>

            <TabsContent value="viewer" className="flex-1 mt-0 min-h-0">
              <PlanViewer />
            </TabsContent>
            <TabsContent value="3d" className="flex-1 mt-0 min-h-0">
              <Building3DViewer />
            </TabsContent>
            <TabsContent value="results" className="flex-1 mt-0 min-h-0">
              <CalculationResults />
            </TabsContent>
            <TabsContent value="ai-log" className="flex-1 mt-0 min-h-0">
              <AILogViewer />
            </TabsContent>
            <TabsContent value="agent" className="flex-1 mt-0 min-h-0">
              <AgenticLogViewer />
            </TabsContent>
            <TabsContent value="comparison" className="flex-1 mt-0 min-h-0">
              <ModelComparison
                batchResponse={batchResponse}
                progressMessages={batchProgress}
                isRunning={batchRunning}
              />
            </TabsContent>
          </Tabs>
        </main>
      </div>
    </div>
  );
}
