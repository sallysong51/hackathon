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
