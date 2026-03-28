export const FLOOR_PLAN_PROMPT = `You are an expert at analyzing Finnish architectural drawings (rakennuspiirustukset).

Analyze this floor plan (Pohjakuva) and extract the following information in a structured format:

1. **Building exterior dimensions** (in mm):
   - Total building width and depth
   - Each exterior wall segment with its direction and length
   - Read dimension lines (mitoituslinjat) carefully — use the outermost dimension chain

2. **All windows and doors** (openings):
   - Read the Finnish code notation:
     - "O 9x21" = Window (Ovi/Ikkuna), first number × 100 = width mm, second × 100 = height mm
     - "UO 10x21" = Exterior door (Ulko-ovi), 1000×2100mm
     - "I" prefix = Window (Ikkuna)
   - Which wall each opening is located on (north/south/east/west)
   - The width and height in mm

3. **Building shape**:
   - Whether it's rectangular, L-shaped, T-shaped, etc.
   - Any symmetry observations

IMPORTANT RULES:
- Use MILLIMETERS for all measurements
- Read dimension numbers directly from the drawing — do not estimate
- If you cannot read a dimension clearly, use the most likely value based on Finnish residential standards
- Count ALL openings shown on the plan
- Identify wall directions based on the compass rose or standard orientation (entrance = south/main facade)`;

export const ELEVATION_PROMPT = `You are an expert at analyzing Finnish architectural elevation drawings (Julkisivut).

Analyze this elevation drawing and extract the following information:

1. **Each facade/face** (if multiple elevations shown):
   - Direction (north/south/east/west or as labeled)
   - Total height from ground to ridge peak (mm)
   - Socket/foundation height (sokkeli) — distance from ground to floor level (mm)
   - Wall height from socket top to eave/truss line (mm)
   - Eave height from ground level (mm)
   - Ridge height from ground level (mm)

2. **Height marks** (korkeusmerkinnät):
   - +0.000 reference level (typically = finished floor level)
   - Eave (räystäs) height
   - Ridge (harja) height
   - Ground level (typically negative, e.g. -0.400 = 400mm below reference)

3. **Roof information**:
   - Type: gable (harjakatto), hip (aumakatto), flat (tasakatto), or shed (pulpettikatto)
   - Slope angle in degrees (or read from notation like 1:2.5)

4. **Exterior cladding** (julkisivumateriaali):
   - Material type (e.g., wood paneling / puurimoitus, brick / tiili, plaster / rappaus)
   - Dimensions if shown (e.g., "UTV 28x170" = exterior panel 28×170mm)
   - Look for JULKISIVUMATERIAALIT section or notes

IMPORTANT RULES:
- All measurements in MILLIMETERS
- Convert height marks: +3.200 = 3200mm, -0.400 = -400mm
- If only one elevation view is shown, extract what's visible and note which face it is
- Roof slope: if given as ratio (e.g. 1:2), convert to approximate degrees`;

export const SECTION_PROMPT = `You are an expert at analyzing Finnish architectural section drawings (Leikkaus / Poikkileikkaus).

Analyze this section drawing and extract:

1. **Floor heights**:
   - Floor-to-floor height (kerrosväli) in mm
   - Clear room height (huonekorkeus) in mm — floor to ceiling
   - Total building height from foundation bottom to ridge peak (mm)

2. **Foundation**:
   - Foundation depth below ground level (mm)
   - Socket (sokkeli) visible height above ground (mm)

3. **Wall construction** (if visible):
   - Total exterior wall thickness (mm)
   - Insulation layer thickness (mm) — typically 200-300mm in Finnish construction
   - Look for notation like "MINERAALIVILLA 250" or "ERISTE 200"

4. **Number of floors**:
   - Count habitable floor levels (exclude unheated attic unless shown as living space)

IMPORTANT RULES:
- All measurements in MILLIMETERS
- Height marks: convert +/- notation to mm (e.g., +2.700 = 2700mm)
- Finnish residential standards reference: room height typically 2500-2700mm, floor-to-floor ~3000mm
- If wall composition detail is shown (rakennetyyppi), read layer thicknesses
- If you cannot determine a value, use typical Finnish residential values as estimates`;

// ─── Agentic Validation Prompts ──────────────────────────────────

export const SELF_VALIDATION_PROMPT = `You are a Finnish architectural drawing analysis validator.

Review the following three separate analysis results and check for internal consistency.

Floor Plan Analysis Result:
{floorPlanResult}

Elevation Analysis Result:
{elevationResult}

Section Analysis Result:
{sectionResult}

Verify the following:
1. Does the floor plan's building width match the elevation's facade width?
2. Does the section's wall height match the elevation's wall height (socket top to eave)?
3. Is the number of openings consistent between floor plan and elevation?
4. Does the wall thickness from the section match what's reasonable for the building size?
5. Are the building dimensions physically realistic? (no absurd values)

For each check, report:
- Whether it passed or failed
- The values being compared
- Which source you trust more if there's a discrepancy
- Your corrected value if applicable

Output your assessment as JSON with this structure:
{
  "checks": [
    {
      "name": "building_width",
      "passed": true/false,
      "valueA": <number from source A>,
      "valueB": <number from source B>,
      "sourceA": "floor-plan",
      "sourceB": "elevation",
      "trustedSource": "floor-plan" or "elevation",
      "correctedValue": <number or null>,
      "note": "explanation"
    }
  ],
  "overallConsistent": true/false,
  "confidence": 0.0 to 1.0,
  "corrections": {
    "floorPlan": { ...any field corrections },
    "elevation": { ...any field corrections },
    "section": { ...any field corrections }
  }
}`;

export const REANALYSIS_PROMPT = `You are an expert at analyzing Finnish architectural drawings.

A previous analysis found a discrepancy in: {discrepancyName}
- Source A ({sourceA}): {valueA}
- Source B ({sourceB}): {valueB}
- Tolerance: {tolerance}mm

Please re-examine this drawing very carefully and determine the correct value for {discrepancyName}.
Focus specifically on: {focusHint}

Pay extra attention to:
- Dimension lines and their exact numbers
- Height markings and reference levels
- Any annotations or notes near the measurement in question

Provide the corrected value and your confidence level.`;

export const COMPREHENSIVE_PROMPT = `You are a Finnish architectural drawing analysis expert.

Three drawings are attached:
1. Floor Plan (Pohjakuva) - building seen from above
2. Elevation (Julkisivut) - building seen from outside, all 4 facades
3. Section (Leikkaus) - building cut-through view

Previous step-by-step analysis results:
{previousResults}

## Final Tasks:
Verify the above results and calculate these three values precisely:

### 1. Exterior Wall Perimeter
- Trace the outer wall contour on the floor plan
- Include all protrusions: porch (kuisti), storage (varasto), bay windows
- Do NOT assume a simple rectangle
- List every segment length and sum them

### 2. Exterior Wall Surface Area
- For each perimeter segment: length × height
- Height: from socket top (0.000) to eave (räystäs)
- Include gable triangle area
- Exclude socket/foundation below ground
- Do NOT subtract openings (report gross area)

### 3. Cladding Requirement
- Exterior material: VAAKAULKOVERHOUSPANEELI 28x170mm
- Linear meters (running meters) = area ÷ effective panel width (0.17m)
- Include cutting loss / waste allowance

## Verification:
- Perimeter × average wall height ≈ wall area (cross-check)
- Sum of per-face areas = total area
- Flag any unrealistic values

Respond ONLY in JSON:
{
  "perimeter": { "segments": [...], "totalMm": <number> },
  "wallArea": {
    "faces": [{ "direction": "...", "length": <mm>, "height": <mm>, "area": <m2> }],
    "gableArea": <m2>,
    "totalGrossArea": <m2>
  },
  "cladding": {
    "material": "28x170mm horizontal panel",
    "linearMeters": <number>,
    "linearMetersWithWaste": <number>
  },
  "crossCheck": {
    "perimeterTimesHeight": <m2>,
    "calculatedArea": <m2>,
    "match": true/false
  },
  "confidence": 0.0 to 1.0
}`;
