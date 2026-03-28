"use client";

import { Suspense, useMemo, useState, useRef, useCallback, useEffect } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, Text, PerspectiveCamera } from "@react-three/drei";
import * as THREE from "three";
import { generateBuilding3D } from "@/lib/3d/building-generator";
import { createWallGeometry } from "@/lib/3d/wall-geometry";
import {
  createGableRoofGeometry,
  createFlatRoofGeometry,
  createHipRoofGeometry,
  createShedRoofGeometry,
} from "@/lib/3d/roof-geometry";
import { createFoundationGeometry } from "@/lib/3d/foundation-geometry";
import type { Building3DModel, Wall3D, Roof3D, Foundation3D } from "@/lib/3d/types";
import {
  DIRECTION_COLORS,
  MATERIAL_COLORS,
} from "@/lib/3d/materials";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { BuildingData, ExteriorCalculation } from "@/lib/ai/types";
import type { GroundTruth } from "@/lib/test/types";

// ─── Shared camera state for synchronization ──────────────────

interface CameraState {
  position: THREE.Vector3;
  target: THREE.Vector3;
}

// ─── Camera sync component ────────────────────────────────────

function CameraSync({
  syncEnabled,
  isLeader,
  sharedState,
  onCameraMove,
}: {
  syncEnabled: boolean;
  isLeader: boolean;
  sharedState: React.MutableRefObject<CameraState>;
  onCameraMove: () => void;
}) {
  const { camera } = useThree();
  const controlsRef = useRef<{ target: THREE.Vector3 } | null>(null);

  useFrame(() => {
    if (!syncEnabled) return;

    if (isLeader) {
      // Leader pushes its camera state to shared ref
      sharedState.current.position.copy(camera.position);
      if (controlsRef.current) {
        sharedState.current.target.copy(controlsRef.current.target);
      }
    } else {
      // Followers copy from shared state
      camera.position.copy(sharedState.current.position);
      if (controlsRef.current) {
        controlsRef.current.target.copy(sharedState.current.target);
      }
    }
  });

  return (
    <OrbitControls
      ref={(ref) => {
        controlsRef.current = ref;
      }}
      enableDamping
      dampingFactor={0.05}
      onChange={() => {
        if (isLeader && syncEnabled) onCameraMove();
      }}
    />
  );
}

// ─── Mini building scene (simplified from main viewer) ────────

function MiniBuildingScene({ model }: { model: Building3DModel }) {
  const gridSize = Math.max(model.dimensions.width, model.dimensions.depth) * 2 + 2;

  return (
    <group>
      {/* Walls */}
      {model.walls.map((wall) => (
        <MiniWall key={wall.id} wall={wall} />
      ))}

      {/* Roof */}
      {model.roof && <MiniRoof roof={model.roof} />}

      {/* Foundation */}
      {model.foundation && <MiniFoundation foundation={model.foundation} />}

      {/* Ground & Grid */}
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[gridSize, gridSize]} />
        <meshStandardMaterial color={MATERIAL_COLORS.ground} transparent opacity={0.4} />
      </mesh>
      <gridHelper args={[gridSize, Math.round(gridSize), MATERIAL_COLORS.grid, MATERIAL_COLORS.gridSub]} />

      {/* Compass */}
      <group position={[0, 0.01, 0]}>
        <Text position={[0, 0, -(gridSize / 2 - 0.5)]} rotation={[-Math.PI / 2, 0, 0]} fontSize={0.25} color={DIRECTION_COLORS.north} anchorX="center">N</Text>
        <Text position={[0, 0, gridSize / 2 - 0.5]} rotation={[-Math.PI / 2, 0, 0]} fontSize={0.25} color={DIRECTION_COLORS.south} anchorX="center">S</Text>
      </group>
    </group>
  );
}

function MiniWall({ wall }: { wall: Wall3D }) {
  const geometry = useMemo(
    () => createWallGeometry(wall.width, wall.height, wall.thickness, wall.openings),
    [wall.width, wall.height, wall.thickness, wall.openings]
  );
  useEffect(() => () => { geometry.dispose(); }, [geometry]);

  return (
    <group position={wall.position} rotation={[0, wall.rotationY, 0]}>
      <mesh geometry={geometry}>
        <meshStandardMaterial
          color={DIRECTION_COLORS[wall.direction]}
          transparent
          opacity={0.6}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
}

function MiniRoof({ roof }: { roof: Roof3D }) {
  const geometry = useMemo(() => {
    switch (roof.type) {
      case "gable": return createGableRoofGeometry(roof.width, roof.depth, roof.ridgeHeight, roof.eaveOverhang);
      case "hip": return createHipRoofGeometry(roof.width, roof.depth, roof.ridgeHeight, roof.eaveOverhang);
      case "shed": return createShedRoofGeometry(roof.width, roof.depth, roof.ridgeHeight, roof.eaveOverhang);
      case "flat": return createFlatRoofGeometry(roof.width, roof.depth, roof.eaveOverhang);
      default: return new THREE.BufferGeometry();
    }
  }, [roof]);
  useEffect(() => () => { geometry?.dispose(); }, [geometry]);

  return (
    <group position={[0, roof.eaveY, 0]}>
      <mesh geometry={geometry}>
        <meshStandardMaterial color={MATERIAL_COLORS.roof} transparent opacity={0.6} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

function MiniFoundation({ foundation }: { foundation: Foundation3D }) {
  const geometry = useMemo(
    () => createFoundationGeometry(foundation.width, foundation.depth, foundation.height),
    [foundation]
  );
  useEffect(() => () => { geometry.dispose(); }, [geometry]);

  return (
    <mesh geometry={geometry}>
      <meshStandardMaterial color={MATERIAL_COLORS.socket} transparent opacity={0.7} side={THREE.DoubleSide} />
    </mesh>
  );
}

// ─── Single 3D panel ──────────────────────────────────────────

interface ModelPanelProps {
  label: string;
  buildingData: BuildingData | null;
  calculations: ExteriorCalculation | null;
  accuracy?: number | null;
  isReference?: boolean;
  syncEnabled: boolean;
  isLeader: boolean;
  sharedCameraState: React.MutableRefObject<CameraState>;
  onCameraMove: () => void;
}

function ModelPanel({
  label,
  buildingData,
  calculations,
  accuracy,
  isReference,
  syncEnabled,
  isLeader,
  sharedCameraState,
  onCameraMove,
}: ModelPanelProps) {
  const model = useMemo(() => {
    if (!buildingData) return null;
    return generateBuilding3D(buildingData);
  }, [buildingData]);

  const cameraPos: [number, number, number] = model
    ? [
        Math.max(model.dimensions.width, model.dimensions.depth) * 1.2,
        model.dimensions.totalHeight * 1.5,
        Math.max(model.dimensions.width, model.dimensions.depth) * 1.2,
      ]
    : [10, 8, 10];

  return (
    <Card className={`flex flex-col overflow-hidden ${isReference ? "border-primary/40" : "border-border"}`}>
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-border bg-card/50">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-foreground">{label}</span>
          {isReference && (
            <Badge variant="outline" className="text-[9px] border-primary/30 text-primary">
              Reference
            </Badge>
          )}
          {isLeader && syncEnabled && (
            <Badge variant="outline" className="text-[9px]">
              Leader
            </Badge>
          )}
        </div>
        {accuracy != null && (
          <Badge
            variant="outline"
            className={`text-[10px] font-mono ${
              accuracy >= 90
                ? "text-green-500 border-green-500/30"
                : accuracy >= 70
                  ? "text-yellow-500 border-yellow-500/30"
                  : "text-red-500 border-red-500/30"
            }`}
          >
            {accuracy.toFixed(1)}%
          </Badge>
        )}
      </div>

      {/* 3D Canvas */}
      <div className="flex-1 min-h-[250px] relative">
        {model ? (
          <Suspense
            fallback={
              <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
                Loading...
              </div>
            }
          >
            <Canvas>
              <PerspectiveCamera makeDefault position={cameraPos} fov={50} />
              <CameraSync
                syncEnabled={syncEnabled}
                isLeader={isLeader}
                sharedState={sharedCameraState}
                onCameraMove={onCameraMove}
              />
              <ambientLight intensity={0.5} />
              <directionalLight position={[15, 20, 10]} intensity={0.7} />
              <directionalLight position={[-10, 15, -10]} intensity={0.25} />
              <hemisphereLight args={["#87CEEB", "#362907", 0.25]} />
              <fog attach="fog" args={["#060a14", 20, 50]} />
              <MiniBuildingScene model={model} />
            </Canvas>
          </Suspense>
        ) : (
          <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
            No data
          </div>
        )}
      </div>

      {/* Footer stats */}
      {calculations && (
        <div className="px-3 py-2 border-t border-border bg-card/50 grid grid-cols-3 gap-2 text-center">
          <div>
            <div className="text-[10px] text-muted-foreground">Perimeter</div>
            <div className="text-xs font-mono font-semibold text-foreground">
              {calculations.perimeter.toFixed(2)}m
            </div>
          </div>
          <div>
            <div className="text-[10px] text-muted-foreground">Wall Area</div>
            <div className="text-xs font-mono font-semibold text-foreground">
              {calculations.grossWallArea.toFixed(1)}m²
            </div>
          </div>
          <div>
            <div className="text-[10px] text-muted-foreground">Cladding</div>
            <div className="text-xs font-mono font-semibold text-foreground">
              {calculations.cladding.linearMeters.toFixed(0)}m
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}

// ─── Main comparison component ────────────────────────────────

interface ThreeDComparisonProps {
  analyses: {
    modelId: string;
    building: BuildingData | null;
    calculations: ExteriorCalculation | null;
    accuracy?: number | null;
  }[];
  groundTruth?: GroundTruth;
  /** Optional BuildingData constructed from ground truth for the reference panel */
  referenceBuilding?: BuildingData | null;
  referenceCalculations?: ExteriorCalculation | null;
}

export function ThreeDComparison({
  analyses,
  referenceBuilding,
  referenceCalculations,
}: ThreeDComparisonProps) {
  const [syncEnabled, setSyncEnabled] = useState(true);
  const [leaderIdx] = useState(0);
  const sharedCameraState = useRef<CameraState>({
    position: new THREE.Vector3(10, 8, 10),
    target: new THREE.Vector3(0, 2, 0),
  });

  // Force all canvases to re-render when leader changes camera
  const [, setTick] = useState(0);
  const onCameraMove = useCallback(() => setTick((t) => t + 1), []);

  const panels = useMemo(() => {
    const result: {
      key: string;
      label: string;
      building: BuildingData | null;
      calculations: ExteriorCalculation | null;
      accuracy?: number | null;
      isReference: boolean;
    }[] = [];

    if (referenceBuilding) {
      result.push({
        key: "reference",
        label: "Ground Truth",
        building: referenceBuilding,
        calculations: referenceCalculations ?? null,
        accuracy: 100,
        isReference: true,
      });
    }

    for (const a of analyses) {
      result.push({
        key: a.modelId,
        label: a.modelId.split("/")[1] ?? a.modelId,
        building: a.building,
        calculations: a.calculations,
        accuracy: a.accuracy,
        isReference: false,
      });
    }

    return result;
  }, [analyses, referenceBuilding, referenceCalculations]);

  const gridCols =
    panels.length <= 2 ? "grid-cols-1 sm:grid-cols-2" :
    panels.length <= 3 ? "grid-cols-1 sm:grid-cols-3" :
    "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4";

  return (
    <div className="space-y-3">
      {/* Controls */}
      <div className="flex items-center gap-3 px-1">
        <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
          <input
            type="checkbox"
            checked={syncEnabled}
            onChange={(e) => setSyncEnabled(e.target.checked)}
            className="rounded border-border"
          />
          Camera sync
        </label>
        <span className="text-[10px] text-muted-foreground">
          {syncEnabled ? "Rotating one view rotates all" : "Independent cameras"}
        </span>
      </div>

      {/* Panels grid */}
      <div className={`grid ${gridCols} gap-3`}>
        {panels.map((panel, idx) => (
          <ModelPanel
            key={panel.key}
            label={panel.label}
            buildingData={panel.building}
            calculations={panel.calculations}
            accuracy={panel.accuracy}
            isReference={panel.isReference}
            syncEnabled={syncEnabled}
            isLeader={idx === leaderIdx}
            sharedCameraState={sharedCameraState}
            onCameraMove={onCameraMove}
          />
        ))}
      </div>
    </div>
  );
}
