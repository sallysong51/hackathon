"use client";

import { Suspense, useMemo, useState, useRef, useEffect } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import {
  OrbitControls,
  Text,
  PerspectiveCamera,
  Html,
} from "@react-three/drei";
import * as THREE from "three";
import { useBuildingStore } from "@/store/use-building-store";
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
  DIRECTION_COLORS_HOVER,
  MATERIAL_COLORS,
} from "@/lib/3d/materials";

// ─── Direction Legend ──────────────────────────────────────────

const LEGEND_ITEMS = [
  { dir: "North", color: DIRECTION_COLORS.north },
  { dir: "South", color: DIRECTION_COLORS.south },
  { dir: "East", color: DIRECTION_COLORS.east },
  { dir: "West", color: DIRECTION_COLORS.west },
  { dir: "Roof", color: MATERIAL_COLORS.roof },
  { dir: "Socket", color: MATERIAL_COLORS.socket },
] as const;

function ColorLegend() {
  return (
    <div className="absolute top-3 right-3 bg-card/80 backdrop-blur border border-border rounded-lg p-2 space-y-1">
      {LEGEND_ITEMS.map((item) => (
        <div key={item.dir} className="flex items-center gap-2">
          <div
            className="w-3 h-3 rounded-sm border border-border/50"
            style={{ backgroundColor: item.color }}
          />
          <span className="text-[10px] text-muted-foreground">{item.dir}</span>
        </div>
      ))}
    </div>
  );
}

// ─── Wall Tooltip ──────────────────────────────────────────────

function WallTooltip({ wall }: { wall: Wall3D }) {
  return (
    <Html
      position={[0, wall.height / 2 + 0.3, 0]}
      center
      distanceFactor={8}
      style={{ pointerEvents: "none" }}
    >
      <div className="bg-card/95 backdrop-blur border border-primary/40 rounded-lg px-3 py-2 shadow-xl min-w-[160px]">
        <p className="text-[11px] font-semibold text-primary capitalize mb-1">
          {wall.direction} Wall
        </p>
        <div className="space-y-0.5 text-[10px] font-mono text-muted-foreground">
          <div className="flex justify-between gap-4">
            <span>Gross area</span>
            <span className="text-foreground">{wall.grossArea.toFixed(1)} m²</span>
          </div>
          <div className="flex justify-between gap-4">
            <span>Openings</span>
            <span className="text-destructive">-{wall.openingArea.toFixed(1)} m²</span>
          </div>
          <div className="flex justify-between gap-4 border-t border-border/50 pt-0.5">
            <span className="font-semibold text-foreground">Net area</span>
            <span className="font-bold text-primary">{wall.netArea.toFixed(1)} m²</span>
          </div>
        </div>
        <p className="text-[9px] text-muted-foreground/60 mt-1">
          {wall.width.toFixed(1)}m × {wall.height.toFixed(1)}m · {wall.openings.length} opening{wall.openings.length !== 1 ? "s" : ""}
        </p>
      </div>
    </Html>
  );
}

// ─── Wall Mesh Component ───────────────────────────────────────

function WallMeshComponent({
  wall,
  showAreas,
  isHovered,
  isSelected,
  onHover,
  onClick,
}: {
  wall: Wall3D;
  showAreas: boolean;
  isHovered: boolean;
  isSelected: boolean;
  onHover: (hovered: boolean) => void;
  onClick: () => void;
}) {
  const geometry = useMemo(
    () => createWallGeometry(wall.width, wall.height, wall.thickness, wall.openings),
    [wall.width, wall.height, wall.thickness, wall.openings]
  );

  useEffect(() => {
    return () => { geometry.dispose(); };
  }, [geometry]);

  const baseColor = DIRECTION_COLORS[wall.direction];
  const hoverColor = DIRECTION_COLORS_HOVER[wall.direction];
  const color = isHovered || isSelected ? hoverColor : baseColor;
  const opacity = isHovered || isSelected ? 0.85 : 0.6;

  return (
    <group
      position={wall.position}
      rotation={[0, wall.rotationY, 0]}
    >
      {/* Wall mesh with cutouts */}
      <mesh
        geometry={geometry}
        onPointerOver={(e) => { e.stopPropagation(); onHover(true); }}
        onPointerOut={() => onHover(false)}
        onClick={(e) => { e.stopPropagation(); onClick(); }}
      >
        <meshStandardMaterial
          color={color}
          transparent
          opacity={opacity}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Wireframe overlay */}
      <mesh geometry={geometry}>
        <meshBasicMaterial
          color={baseColor}
          wireframe
          transparent
          opacity={0.2}
        />
      </mesh>

      {/* Opening fills (glass/door material) */}
      {wall.openings.map((op, i) => {
        const isWindow = op.type === "window";
        return (
          <mesh
            key={`opening-${i}`}
            position={[op.x - wall.width / 2 + op.width / 2, op.y + op.height / 2, 0]}
          >
            <planeGeometry args={[op.width * 0.95, op.height * 0.95]} />
            <meshStandardMaterial
              color={isWindow ? MATERIAL_COLORS.window : MATERIAL_COLORS.door}
              transparent
              opacity={isWindow ? 0.4 : 0.7}
              side={THREE.DoubleSide}
            />
          </mesh>
        );
      })}

      {/* Opening frames */}
      {wall.openings.map((op, i) => {
        const isWindow = op.type === "window";
        const frameThickness = 0.04;
        const cx = op.x - wall.width / 2 + op.width / 2;
        const cy = op.y + op.height / 2;
        return (
          <group key={`frame-${i}`} position={[cx, cy, wall.thickness / 2 + 0.001]}>
            {/* Top frame */}
            <mesh position={[0, op.height / 2, 0]}>
              <boxGeometry args={[op.width + frameThickness, frameThickness, 0.02]} />
              <meshStandardMaterial color={isWindow ? MATERIAL_COLORS.windowFrame : MATERIAL_COLORS.doorFrame} />
            </mesh>
            {/* Bottom frame */}
            <mesh position={[0, -op.height / 2, 0]}>
              <boxGeometry args={[op.width + frameThickness, frameThickness, 0.02]} />
              <meshStandardMaterial color={isWindow ? MATERIAL_COLORS.windowFrame : MATERIAL_COLORS.doorFrame} />
            </mesh>
            {/* Left frame */}
            <mesh position={[-op.width / 2, 0, 0]}>
              <boxGeometry args={[frameThickness, op.height, 0.02]} />
              <meshStandardMaterial color={isWindow ? MATERIAL_COLORS.windowFrame : MATERIAL_COLORS.doorFrame} />
            </mesh>
            {/* Right frame */}
            <mesh position={[op.width / 2, 0, 0]}>
              <boxGeometry args={[frameThickness, op.height, 0.02]} />
              <meshStandardMaterial color={isWindow ? MATERIAL_COLORS.windowFrame : MATERIAL_COLORS.doorFrame} />
            </mesh>
            {/* Opening label */}
            {showAreas && (
              <Text
                position={[0, 0, 0.02]}
                fontSize={0.08}
                color="#ffffff"
                anchorX="center"
                anchorY="middle"
              >
                {op.code || `${isWindow ? "W" : "D"} ${(op.width * 1000).toFixed(0)}x${(op.height * 1000).toFixed(0)}`}
              </Text>
            )}
          </group>
        );
      })}

      {/* Area label on wall face */}
      {showAreas && (
        <Text
          position={[0, wall.height - 0.2, wall.thickness / 2 + 0.01]}
          fontSize={0.15}
          color="#ffffff"
          anchorX="center"
          anchorY="top"
          outlineWidth={0.01}
          outlineColor="#000000"
        >
          {`${wall.netArea.toFixed(1)} m²`}
        </Text>
      )}

      {/* Tooltip on hover/select */}
      {(isHovered || isSelected) && <WallTooltip wall={wall} />}
    </group>
  );
}

// ─── Roof Mesh Component ───────────────────────────────────────

function RoofMesh({ roof }: { roof: Roof3D }) {
  const [hovered, setHovered] = useState(false);

  const geometry = useMemo(() => {
    switch (roof.type) {
      case "gable":
        return createGableRoofGeometry(roof.width, roof.depth, roof.ridgeHeight, roof.eaveOverhang);
      case "hip":
        return createHipRoofGeometry(roof.width, roof.depth, roof.ridgeHeight, roof.eaveOverhang);
      case "shed":
        return createShedRoofGeometry(roof.width, roof.depth, roof.ridgeHeight, roof.eaveOverhang);
      case "flat":
        return createFlatRoofGeometry(roof.width, roof.depth, roof.eaveOverhang);
    }
  }, [roof.type, roof.width, roof.depth, roof.ridgeHeight, roof.eaveOverhang]);

  useEffect(() => {
    return () => { geometry.dispose(); };
  }, [geometry]);

  const color = hovered ? MATERIAL_COLORS.roofHover : MATERIAL_COLORS.roof;

  return (
    <group position={[0, roof.eaveY, 0]}>
      <mesh
        geometry={geometry}
        onPointerOver={(e) => { e.stopPropagation(); setHovered(true); }}
        onPointerOut={() => setHovered(false)}
      >
        <meshStandardMaterial
          color={color}
          transparent
          opacity={0.7}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh geometry={geometry}>
        <meshBasicMaterial color={MATERIAL_COLORS.roof} wireframe transparent opacity={0.15} />
      </mesh>
    </group>
  );
}

// ─── Foundation Mesh Component ─────────────────────────────────

function FoundationMesh({ foundation }: { foundation: Foundation3D }) {
  const geometry = useMemo(
    () => createFoundationGeometry(foundation.width, foundation.depth, foundation.height),
    [foundation.width, foundation.depth, foundation.height]
  );

  useEffect(() => {
    return () => { geometry.dispose(); };
  }, [geometry]);

  return (
    <mesh geometry={geometry}>
      <meshStandardMaterial
        color={MATERIAL_COLORS.socket}
        transparent
        opacity={0.8}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

// ─── Compass Rose ──────────────────────────────────────────────

function CompassRose({ size }: { size: number }) {
  const r = size + 2;
  return (
    <group position={[0, 0.01, 0]}>
      <Text position={[0, 0, -r]} rotation={[-Math.PI / 2, 0, 0]} fontSize={0.4} color={DIRECTION_COLORS.north} anchorX="center">N</Text>
      <Text position={[0, 0, r]} rotation={[-Math.PI / 2, 0, 0]} fontSize={0.4} color={DIRECTION_COLORS.south} anchorX="center">S</Text>
      <Text position={[r, 0, 0]} rotation={[-Math.PI / 2, 0, 0]} fontSize={0.4} color={DIRECTION_COLORS.east} anchorX="center">E</Text>
      <Text position={[-r, 0, 0]} rotation={[-Math.PI / 2, 0, 0]} fontSize={0.4} color={DIRECTION_COLORS.west} anchorX="center">W</Text>
    </group>
  );
}

// ─── Auto Camera ───────────────────────────────────────────────

function AutoCamera({ dimensions }: { dimensions: { width: number; depth: number; totalHeight: number } }) {
  const { camera } = useThree();
  const initialized = useRef(false);

  useEffect(() => {
    if (initialized.current) return;
    const maxDim = Math.max(dimensions.width, dimensions.depth, dimensions.totalHeight);
    const dist = maxDim * 1.8;
    camera.position.set(dist * 0.8, dist * 0.6, dist * 0.8);
    camera.lookAt(0, dimensions.totalHeight / 3, 0);
    initialized.current = true;
  }, [camera, dimensions]);

  return null;
}

// ─── Demo Building (no data) ───────────────────────────────────

function DemoBuilding() {
  return (
    <group>
      <mesh position={[0, 1.5, 0]}>
        <boxGeometry args={[4, 3, 6]} />
        <meshStandardMaterial color="#0ea5e9" transparent opacity={0.2} />
      </mesh>
      <mesh position={[0, 1.5, 0]}>
        <boxGeometry args={[4, 3, 6]} />
        <meshBasicMaterial color="#06b6d4" wireframe transparent opacity={0.3} />
      </mesh>
      {/* Simple gable roof hint */}
      <mesh position={[0, 3.75, 0]} rotation={[0, 0, Math.PI / 4]} scale={[2.83, 2.83, 6]}>
        <boxGeometry args={[1, 0.05, 1]} />
        <meshStandardMaterial color={MATERIAL_COLORS.roof} transparent opacity={0.4} />
      </mesh>
      <CompassRose size={5} />
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[20, 20]} />
        <meshStandardMaterial color={MATERIAL_COLORS.ground} transparent opacity={0.5} />
      </mesh>
      <gridHelper args={[20, 20, MATERIAL_COLORS.grid, MATERIAL_COLORS.gridSub]} />
      <Text
        position={[0, 4.5, 0]}
        fontSize={0.3}
        color="#64748b"
        anchorX="center"
      >
        Upload drawings & run analysis to generate 3D model
      </Text>
    </group>
  );
}

// ─── Full Building Scene ───────────────────────────────────────

function BuildingScene({
  model,
  showAreas,
  showRoof,
  showFoundation,
}: {
  model: Building3DModel;
  showAreas: boolean;
  showRoof: boolean;
  showFoundation: boolean;
}) {
  const [hoveredWall, setHoveredWall] = useState<string | null>(null);
  const [selectedWall, setSelectedWall] = useState<string | null>(null);

  const gridSize = Math.max(model.dimensions.width, model.dimensions.depth) * 2 + 4;

  return (
    <group>
      <AutoCamera dimensions={model.dimensions} />

      {/* Walls */}
      {model.walls.map((wall) => (
        <WallMeshComponent
          key={wall.id}
          wall={wall}
          showAreas={showAreas}
          isHovered={hoveredWall === wall.id}
          isSelected={selectedWall === wall.id}
          onHover={(h) => setHoveredWall(h ? wall.id : null)}
          onClick={() => setSelectedWall(selectedWall === wall.id ? null : wall.id)}
        />
      ))}

      {/* Roof */}
      {showRoof && model.roof && <RoofMesh roof={model.roof} />}

      {/* Foundation */}
      {showFoundation && model.foundation && (
        <FoundationMesh foundation={model.foundation} />
      )}

      {/* Compass */}
      <CompassRose size={Math.max(model.dimensions.width, model.dimensions.depth) / 2} />

      {/* Ground & Grid */}
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[gridSize, gridSize]} />
        <meshStandardMaterial color={MATERIAL_COLORS.ground} transparent opacity={0.5} />
      </mesh>
      <gridHelper args={[gridSize, Math.round(gridSize), MATERIAL_COLORS.grid, MATERIAL_COLORS.gridSub]} />
    </group>
  );
}

// ─── View Controls Toolbar ─────────────────────────────────────

function ViewControls({
  showAreas,
  setShowAreas,
  showRoof,
  setShowRoof,
  showFoundation,
  setShowFoundation,
}: {
  showAreas: boolean;
  setShowAreas: (v: boolean) => void;
  showRoof: boolean;
  setShowRoof: (v: boolean) => void;
  showFoundation: boolean;
  setShowFoundation: (v: boolean) => void;
}) {
  return (
    <div className="absolute top-3 left-3 flex gap-1">
      <ToggleButton
        active={showAreas}
        onClick={() => setShowAreas(!showAreas)}
        label="Areas"
        icon={
          <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9m5.25 11.25h-4.5m4.5 0v-4.5m0 4.5L15 15" />
          </svg>
        }
      />
      <ToggleButton
        active={showRoof}
        onClick={() => setShowRoof(!showRoof)}
        label="Roof"
        icon={
          <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 21h19.5m-18-18v18m10.5-18v18m6-13.5V21M6.75 6.75h.75m-.75 3h.75m-.75 3h.75m3-6h.75m-.75 3h.75m-.75 3h.75" />
          </svg>
        }
      />
      <ToggleButton
        active={showFoundation}
        onClick={() => setShowFoundation(!showFoundation)}
        label="Foundation"
        icon={
          <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 21v-8.25M15.75 21v-8.25M8.25 21v-8.25M3 9l9-6 9 6m-1.5 12V10.332A48.36 48.36 0 0012 9.75c-2.551 0-5.056.2-7.5.582V21" />
          </svg>
        }
      />
    </div>
  );
}

function ToggleButton({
  active,
  onClick,
  label,
  icon,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  icon: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-1.5 px-2 py-1 rounded text-[10px] border transition-all ${
        active
          ? "bg-primary/15 border-primary/40 text-primary"
          : "bg-card/60 border-border/50 text-muted-foreground hover:bg-card/80"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

// ─── Main Viewer Component ─────────────────────────────────────

export function Building3DViewer() {
  const buildingData = useBuildingStore((s) => s.buildingData);
  const [showAreas, setShowAreas] = useState(false);
  const [showRoof, setShowRoof] = useState(true);
  const [showFoundation, setShowFoundation] = useState(true);

  const model = useMemo(() => {
    if (!buildingData) return null;
    return generateBuilding3D(buildingData);
  }, [buildingData]);

  return (
    <div className="h-full relative">
      {/* View toggles */}
      {model && (
        <ViewControls
          showAreas={showAreas}
          setShowAreas={setShowAreas}
          showRoof={showRoof}
          setShowRoof={setShowRoof}
          showFoundation={showFoundation}
          setShowFoundation={setShowFoundation}
        />
      )}

      {/* Color legend */}
      {model && <ColorLegend />}

      <Suspense
        fallback={
          <div className="h-full flex items-center justify-center">
            <div className="flex flex-col items-center gap-2">
              <svg className="w-8 h-8 text-primary animate-spin" viewBox="0 0 24 24" fill="none">
                <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2" strokeDasharray="60" strokeDashoffset="15" />
              </svg>
              <span className="text-xs text-muted-foreground">Loading 3D viewer...</span>
            </div>
          </div>
        }
      >
        <Canvas className="!h-full">
          <PerspectiveCamera
            makeDefault
            position={model ? [10, 8, 10] : [8, 6, 8]}
            fov={50}
          />
          <OrbitControls
            enableDamping
            dampingFactor={0.05}
            minDistance={2}
            maxDistance={50}
            target={model ? [0, (model.dimensions.totalHeight || 3) / 3, 0] : [0, 1.5, 0]}
          />
          <ambientLight intensity={0.5} />
          <directionalLight position={[15, 20, 10]} intensity={0.8} castShadow />
          <directionalLight position={[-10, 15, -10]} intensity={0.3} />
          <hemisphereLight args={["#87CEEB", "#362907", 0.3]} />
          <fog attach="fog" args={["#060a14", 25, 60]} />

          {model ? (
            <BuildingScene
              model={model}
              showAreas={showAreas}
              showRoof={showRoof}
              showFoundation={showFoundation}
            />
          ) : (
            <DemoBuilding />
          )}
        </Canvas>
      </Suspense>

      {/* Info bar */}
      <div className="absolute bottom-3 left-3 flex items-center gap-3 text-[10px] text-muted-foreground/60">
        <span>Drag to rotate</span>
        <span>Scroll to zoom</span>
        <span>Click wall for details</span>
        {model && (
          <span className="text-primary/60">
            {model.dimensions.width.toFixed(1)} × {model.dimensions.depth.toFixed(1)} × {model.dimensions.totalHeight.toFixed(1)} m
          </span>
        )}
      </div>
    </div>
  );
}
