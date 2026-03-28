"use client";

import { Suspense, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, Text, PerspectiveCamera } from "@react-three/drei";
import * as THREE from "three";
import { useBuildingStore, WallSegment } from "@/store/use-building-store";

// Color palette for wall faces
const WALL_COLORS = [
  "#0ea5e9", // sky blue
  "#06b6d4", // cyan
  "#14b8a6", // teal
  "#10b981", // emerald
  "#8b5cf6", // violet
  "#f59e0b", // amber
  "#ef4444", // red
  "#ec4899", // pink
];

function WallMesh({
  segment,
  index,
  position,
  rotation,
  onClick,
  isSelected,
}: {
  segment: WallSegment;
  index: number;
  position: [number, number, number];
  rotation: [number, number, number];
  onClick: () => void;
  isSelected: boolean;
}) {
  const meshRef = useRef<THREE.Mesh>(null);
  const color = WALL_COLORS[index % WALL_COLORS.length];

  return (
    <group position={position} rotation={rotation}>
      <mesh ref={meshRef} onClick={onClick}>
        <boxGeometry args={[segment.length, segment.height, 0.3]} />
        <meshStandardMaterial
          color={color}
          transparent
          opacity={isSelected ? 0.85 : 0.5}
          side={THREE.DoubleSide}
        />
      </mesh>
      {/* Wireframe overlay */}
      <mesh>
        <boxGeometry args={[segment.length, segment.height, 0.3]} />
        <meshBasicMaterial color={color} wireframe transparent opacity={0.3} />
      </mesh>
      {/* Openings (cutouts visualized as darker rectangles) */}
      {segment.openings.map((opening, oi) => {
        const offsetX =
          (oi - (segment.openings.length - 1) / 2) *
          (opening.width + 0.5);
        const offsetY = opening.type === "door" ? -segment.height / 2 + opening.height / 2 : 0;
        return (
          <mesh
            key={opening.id}
            position={[offsetX, offsetY, 0.16]}
          >
            <boxGeometry args={[opening.width, opening.height, 0.02]} />
            <meshStandardMaterial
              color={opening.type === "window" ? "#38bdf8" : "#a78bfa"}
              transparent
              opacity={0.7}
            />
          </mesh>
        );
      })}
    </group>
  );
}

function DemoBuilding() {
  const groupRef = useRef<THREE.Group>(null);

  useFrame((_, delta) => {
    if (groupRef.current) {
      groupRef.current.rotation.y += delta * 0.1;
    }
  });

  return (
    <group ref={groupRef}>
      {/* Simple demo box building */}
      <mesh position={[0, 1.5, 0]}>
        <boxGeometry args={[4, 3, 6]} />
        <meshStandardMaterial
          color="#0ea5e9"
          transparent
          opacity={0.3}
        />
      </mesh>
      <mesh position={[0, 1.5, 0]}>
        <boxGeometry args={[4, 3, 6]} />
        <meshBasicMaterial color="#06b6d4" wireframe transparent opacity={0.5} />
      </mesh>
      {/* Ground plane */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <planeGeometry args={[20, 20]} />
        <meshStandardMaterial color="#0f172a" transparent opacity={0.5} />
      </mesh>
      {/* Grid */}
      <gridHelper args={[20, 20, "#1e3a5f", "#0f2440"]} />
    </group>
  );
}

function BuildingFromData() {
  const result = useBuildingStore((s) => s.result);
  const [selectedWall, setSelectedWall] = useState<string | null>(null);

  if (!result || result.wallSegments.length === 0) {
    return <DemoBuilding />;
  }

  // Arrange walls in a simple rectangular layout
  const segments = result.wallSegments;
  const positions: Array<{
    pos: [number, number, number];
    rot: [number, number, number];
  }> = [];

  let currentX = 0;
  let currentZ = 0;
  let currentAngle = 0;

  segments.forEach((seg, i) => {
    const halfLen = seg.length / 2;
    const dx = Math.cos(currentAngle) * halfLen;
    const dz = Math.sin(currentAngle) * halfLen;
    positions.push({
      pos: [currentX + dx, seg.height / 2, currentZ + dz],
      rot: [0, -currentAngle, 0],
    });
    currentX += Math.cos(currentAngle) * seg.length;
    currentZ += Math.sin(currentAngle) * seg.length;
    if (i < segments.length - 1) {
      currentAngle += Math.PI / 2;
    }
  });

  return (
    <group>
      {segments.map((seg, i) => (
        <WallMesh
          key={seg.id}
          segment={seg}
          index={i}
          position={positions[i]?.pos || [0, 0, 0]}
          rotation={positions[i]?.rot || [0, 0, 0]}
          onClick={() =>
            setSelectedWall(selectedWall === seg.id ? null : seg.id)
          }
          isSelected={selectedWall === seg.id}
        />
      ))}
      {/* Ground */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <planeGeometry args={[30, 30]} />
        <meshStandardMaterial color="#0f172a" transparent opacity={0.5} />
      </mesh>
      <gridHelper args={[30, 30, "#1e3a5f", "#0f2440"]} />

      {/* Selected wall info */}
      {selectedWall && (() => {
        const idx = segments.findIndex((s) => s.id === selectedWall);
        const seg = segments[idx];
        if (!seg || !positions[idx]) return null;
        const p = positions[idx].pos;
        return (
          <Text
            position={[p[0], p[1] + seg.height / 2 + 0.5, p[2]]}
            fontSize={0.3}
            color="#06b6d4"
            anchorX="center"
            anchorY="bottom"
          >
            {`${seg.label}: ${seg.area.toFixed(1)} m²`}
          </Text>
        );
      })()}
    </group>
  );
}

export function Building3DViewer() {
  return (
    <div className="h-full relative">
      <Suspense
        fallback={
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
                Loading 3D viewer...
              </span>
            </div>
          </div>
        }
      >
        <Canvas className="!h-full">
          <PerspectiveCamera makeDefault position={[8, 6, 8]} fov={50} />
          <OrbitControls
            enableDamping
            dampingFactor={0.05}
            minDistance={3}
            maxDistance={40}
          />
          <ambientLight intensity={0.4} />
          <directionalLight position={[10, 10, 5]} intensity={0.8} />
          <directionalLight position={[-5, 5, -5]} intensity={0.3} />
          <fog attach="fog" args={["#060a14", 20, 50]} />
          <BuildingFromData />
        </Canvas>
      </Suspense>

      {/* Controls hint */}
      <div className="absolute bottom-3 left-3 flex items-center gap-3 text-[10px] text-muted-foreground/60">
        <span>Drag to rotate</span>
        <span>Scroll to zoom</span>
        <span>Click wall for details</span>
      </div>
    </div>
  );
}
