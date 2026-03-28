import type { Direction } from "./types";

// Direction-based wall colors
export const DIRECTION_COLORS: Record<Direction, string> = {
  north: "#4A90D9", // blue
  south: "#E8A838", // orange
  east: "#50B86C", // green
  west: "#D94A6B", // red
};

// Lighter versions for hover highlights
export const DIRECTION_COLORS_HOVER: Record<Direction, string> = {
  north: "#6AAAF0",
  south: "#F0C060",
  east: "#70D08C",
  west: "#F06A8B",
};

// Material types
export const MATERIAL_COLORS = {
  socket: "#8B8B8B", // foundation gray
  socketHover: "#A0A0A0",
  roof: "#6B4C3B", // dark brown
  roofHover: "#8B6C5B",
  window: "#88CCEE", // light blue glass
  windowFrame: "#555555", // dark frame
  door: "#A0785A", // wood brown
  doorFrame: "#444444",
  ground: "#0f172a",
  grid: "#1e3a5f",
  gridSub: "#0f2440",
} as const;

export const WALL_THICKNESS = 0.05; // 50mm visual thickness
export const EAVE_OVERHANG = 0.4; // 400mm default overhang

/** Normalize any direction string to a standard Direction */
export function normalizeDirection(dir: string): Direction {
  const lower = dir.toLowerCase().trim();
  if (lower.includes("north") || lower === "n") return "north";
  if (lower.includes("south") || lower === "s") return "south";
  if (lower.includes("east") || lower === "e") return "east";
  if (lower.includes("west") || lower === "w") return "west";
  // Fallback: assign based on common patterns
  return "north";
}
