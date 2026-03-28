import { readFile } from "fs/promises";
import { join } from "path";
import { NextResponse } from "next/server";
import { getEasyHouseConfig, getHardHouseConfig, getDrawingType, sanitizeFileName } from "@/lib/test/seed-easy-house";

export const maxDuration = 60;

/**
 * POST /api/test/load-files
 *
 * Reads test drawing PDFs from /testfiles/ and returns them as base64
 * strings keyed by drawing type (floor-plan, elevation, section).
 *
 * Body: { testCase: "easy-house" | "hard-house" }
 */
export async function POST(request: Request) {
  let body: { testCase: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const config =
    body.testCase === "hard-house"
      ? getHardHouseConfig()
      : getEasyHouseConfig();

  const projectRoot = process.cwd();
  // Go up from construction-cost-estimator to hackathon root where testfiles/ lives
  const hackathonRoot = join(projectRoot, "..");

  const drawings: Record<string, string> = {};
  const fileInfo: { type: string; name: string; size: number }[] = [];

  try {
    for (const [key, relativePath] of Object.entries(config.files)) {
      const filePath = join(hackathonRoot, relativePath);
      const buffer = await readFile(filePath);
      const base64 = buffer.toString("base64");
      const drawingType = getDrawingType(key);

      drawings[drawingType] = base64;
      fileInfo.push({
        type: drawingType,
        name: sanitizeFileName(relativePath.split("/").pop() || ""),
        size: buffer.length,
      });
    }

    return NextResponse.json({
      testCaseId: config.id,
      testCaseName: config.name,
      drawings,
      fileInfo,
      groundTruth: config.groundTruth,
      officialAnswers: config.officialAnswers,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      { error: `Failed to load test files: ${message}` },
      { status: 500 }
    );
  }
}
