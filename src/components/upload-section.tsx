"use client";

import { useCallback, useState } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  useBuildingStore,
  DrawingType,
  UploadedDrawing,
} from "@/store/use-building-store";
import { pdfToImage, pdfToThumbnail } from "@/lib/pdf-utils";

const DRAWING_TYPES: { type: DrawingType; label: string; desc: string }[] = [
  {
    type: "floor-plan",
    label: "Floor Plan",
    desc: "Top-down view of layout",
  },
  {
    type: "elevation",
    label: "Elevation",
    desc: "Exterior facade views",
  },
  {
    type: "section",
    label: "Section",
    desc: "Cross-section cut-through",
  },
];

function UploadSlot({
  type,
  label,
  desc,
}: {
  type: DrawingType;
  label: string;
  desc: string;
}) {
  const drawing = useBuildingStore((s) => s.drawings[type]);
  const setDrawing = useBuildingStore((s) => s.setDrawing);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  const processFile = useCallback(
    async (file: File) => {
      if (file.type !== "application/pdf") return;
      setIsProcessing(true);
      try {
        const [imageUrl, thumbnailUrl] = await Promise.all([
          pdfToImage(file),
          pdfToThumbnail(file),
        ]);
        const uploadedDrawing: UploadedDrawing = {
          file,
          type,
          imageUrl,
          thumbnailUrl,
        };
        setDrawing(type, uploadedDrawing);
      } catch (err) {
        console.error("Failed to process PDF:", err);
      } finally {
        setIsProcessing(false);
      }
    },
    [type, setDrawing]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      const file = e.dataTransfer.files[0];
      if (file) processFile(file);
    },
    [processFile]
  );

  const handleFileInput = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) processFile(file);
    },
    [processFile]
  );

  const handleRemove = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      setDrawing(type, null);
    },
    [type, setDrawing]
  );

  return (
    <div
      className={`relative border border-dashed rounded-lg p-3 transition-all cursor-pointer group ${
        isDragging
          ? "drag-active border-primary bg-primary/5"
          : drawing
          ? "border-primary/40 bg-primary/5"
          : "border-border hover:border-muted-foreground/50"
      }`}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
      onClick={() => {
        if (!drawing) {
          document.getElementById(`file-${type}`)?.click();
        }
      }}
    >
      <input
        id={`file-${type}`}
        type="file"
        accept=".pdf"
        className="hidden"
        onChange={handleFileInput}
      />

      <div className="flex items-center gap-3">
        {drawing?.thumbnailUrl ? (
          <div className="w-12 h-12 rounded border border-border overflow-hidden flex-shrink-0 bg-black/20">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={drawing.thumbnailUrl}
              alt={label}
              className="w-full h-full object-cover"
            />
          </div>
        ) : (
          <div className="w-12 h-12 rounded border border-border flex items-center justify-center flex-shrink-0 bg-secondary/50">
            {isProcessing ? (
              <svg
                className="w-5 h-5 text-primary animate-spin"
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
            ) : (
              <svg
                className="w-5 h-5 text-muted-foreground"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={1.5}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m6.75 12H9.75m3 0l-3-3m0 0l3-3m-3 3h6.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
            )}
          </div>
        )}

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-foreground">{label}</span>
            {drawing && (
              <Badge
                variant="outline"
                className="text-[10px] px-1.5 py-0 border-primary/30 text-primary"
              >
                Uploaded
              </Badge>
            )}
          </div>
          <p className="text-xs text-muted-foreground truncate">
            {drawing ? drawing.file.name : `${desc} — Drop PDF here`}
          </p>
        </div>

        {drawing && (
          <button
            onClick={handleRemove}
            className="opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive"
          >
            <svg
              className="w-4 h-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        )}
      </div>
    </div>
  );
}

export function UploadSection() {
  return (
    <Card className="p-4 bg-card border-border">
      <div className="flex items-center gap-2 mb-3">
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
            d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5"
          />
        </svg>
        <h2 className="text-sm font-semibold tracking-wide uppercase text-foreground">
          Drawing Upload
        </h2>
      </div>

      <div className="space-y-2">
        {DRAWING_TYPES.map((dt) => (
          <UploadSlot key={dt.type} {...dt} />
        ))}
      </div>
    </Card>
  );
}
