# LatticeLab: Devpost Submission Pack

**Hackathon**: Future Materials (https://future-materials.devpost.com/)
**Deadline**: December 26, 2026
**Project**: LatticeLab - Offline-first Ashby Materials Selection & 3D-Printed Cellular Lattice Mechanics Workbench
**Live Demo**: https://aariv.xyz/latticelab/

---

## Elevator Pitch

LatticeLab is a zero-dependency, offline-first web workbench that combines four pillars of materials engineering into one interactive tool: Ashby material selection charts, Gibson-Ashby cellular lattice scaling, Halpin-Tsai composite micromechanics, and beam stress/fracture analysis. Design a 3D-printed lattice part, check its safety factor, and export a spec sheet, all without an internet connection.

---

## Problem Statement

Early-stage design of 3D-printed cellular lattice parts requires rapid iteration across material choice, infill architecture, and structural loading. Existing workflows fragment this across multiple tools:

1. **Material selection** happens in Ashby chart tools that are often cloud-based or require licenses.
2. **Lattice property prediction** requires specialized knowledge of Gibson-Ashby scaling laws that are rarely digitized.
3. **Composite optimization** needs Halpin-Tsai calculations typically done in spreadsheets.
4. **Stress verification** demands FEA software that is overkill for initial screening.

The result: engineers either skip rigorous analysis at the concept stage (leading to over-engineered or failing parts) or face long iteration cycles switching between disconnected tools.

---

## Solution

LatticeLab unifies all four analysis domains in a single HTML page that runs entirely offline:

### 1. Ashby Chart Explorer
- 25 curated engineering materials with 11 properties each (density, modulus, yield strength, fracture toughness, thermal conductivity, max service temperature, embodied CO2, cost)
- 6 selectable chart axes including embodied CO2 and cost for sustainability-aware selection
- 6 exact Ashby performance indices with unit-correct iso-index slope lines on a log-log bubble chart
- Pareto frontier overlay with toggle for multi-objective trade-off analysis
- Low-Carbon Eco Ranking view sorting materials by embodied CO2
- CO2 and cost displayed in material tooltips
- One-click printable material spec sheets

### 2. Cellular Lattice Designer
- Three architecture classes with exact Gibson-Ashby / Deshpande-Ashby-Fleck exponents:
  - Bending-dominated (n=2, m=1.5, p=2): Kelvin cells, cubic foams
  - Stretching-dominated (n=1, m=1, p=2): Octet-truss with Euler strut buckling
  - TPMS Gyroid (n=1.6, m=1.35, p=1.8): Smooth minimal surfaces
- Relative density sweep from 0.05 to 0.80
- Build-orientation anisotropy knockdown (XY vs Z) applied to modulus, strength, and buckling stress
- Outputs: effective modulus, strength, buckling stress, scaled fracture toughness K_IC*, density-dependent crush energy absorption (Gibson-Ashby densification model), specific properties with explicit engineering units, embodied CO2
- "Send Lattice to Stress Tab" button for seamless workflow from lattice design to structural verification with preserved material CO2 intensity

### 3. Composite Halpin-Tsai Lab
- Longitudinal modulus E_1 with fiber aspect ratio dependence
- Transverse modulus E_2
- Tsai-Pagano quasi-isotropic estimate using standard 3/8 E1 + 5/8 E2 weighting
- Automatic Voigt/Reuss bounds verification (E_Reuss <= E_HT <= E_Voigt)
- Reinforcement efficiency metric

### 4. Stress & Fracture Check
- Cantilever and 3-point bend load cases
- Von Mises equivalent stress: sigma_vm = sqrt(sigma_x^2 + 3*tau_xy^2)
- Unified PASS/FAIL verdict accounting for all four failure modes: yield, buckling, fracture (using scaled lattice K_IC*), and deflection (L/100 limit)
- Total embodied CO2 computed as part mass times material CO2 intensity
- Cross-section stress heatmap
- 4 realistic presets with physically sensible deflections: 3 passing designs and 1 intentionally overloaded case demonstrating multi-mode failure

---

## Technical Architecture

### Zero-Dep constraints

| Constraint | Implementation |
|-----------|---------------|
| No external URLs | All CSS, JS, and fonts are local. SVG rendering via native browser APIs. |
| No CDNs | No Chart.js, D3, Tailwind, or Google Fonts. Hand-rolled SVG charts. |
| Offline-first | Single HTML file + ES modules + cache-first precaching Service Worker (`sw.js`) for offline reloads. |
| Deterministic | Zero `Math.random()`. All 321 tests produce identical results every run. |
| CPU-light | No browser automation. Tests run via Node built-in `node --test`. |

### File Structure

```
index.html          Application shell with 4 tab panels
styles.css          Light/dark theme, responsive mobile layout with CSS custom properties
sw.js               Cache-first precaching Service Worker (latticelab-v3)
js/app.js           UI controller, SVG chart rendering, SW registration
src/engine/
  ashby.js          Materials DB (25 materials), 6 performance indices, Pareto, ecoRank
  lattice.js        Gibson-Ashby scaling, Euler strut buckling, crush energy model, scaled K_IC
  composite.js      Halpin-Tsai E1/E2, Voigt/Reuss bounds, Tsai-Pagano (3/8+5/8)
  stress.js         Cantilever/3-point bend, Von Mises, unified verdict
  presets.js        4 presets, CSV/JSON/HTML export generators
  export.js         Browser download helpers
  takeaway.js       Live verdict banner helpers (Ashby, lattice, composite, stress)
scripts/check.js    Project hygiene verification (174 checks: syntax, URLs, paths, dashes)
tests/              321 deterministic tests across 8 files
LICENSE             MIT License
```

### Key Equations Implemented

**Ashby Performance Indices**:
- Stiff tie: `M = E/rho`
- Stiff beam: `M = E^(1/2)/rho`
- Stiff plate: `M = E^(1/3)/rho`
- Strong tie: `M = sigma_y/rho`
- Strong beam: `M = sigma_y^(2/3)/rho`
- Strong plate: `M = sigma_y^(1/2)/rho`

**Gibson-Ashby Cellular Scaling**:
- `E*/E_s = C1 * (rho*/rho_s)^n`
- `sigma*/sigma_ys = C2 * (rho*/rho_s)^m`

**Halpin-Tsai**:
- `E_1 = E_m * (1 + 2*(L/D)*eta_L*V_f) / (1 - eta_L*V_f)`
- `E_2 = E_m * (1 + 2*eta_T*V_f) / (1 - eta_T*V_f)`

**Von Mises Stress**:
- `sigma_vm = sqrt(sigma_x^2 + 3*tau_xy^2)`

**Fracture Screening**:
- `K_I = sigma * sqrt(pi * a)`
- `SF_fracture = K_IC / K_I`

---

## Verification

### Test Suite: 321 Deterministic Tests

```
npm test
# tests 321
# pass 321
# fail 0
```

| Test File | Tests | Key Coverage |
|-----------|-------|-------------|
| ashby.test.js | 40 | DB integrity, family taxonomy, all 6 indices with units, ranking, Pareto optimality, iso-lines |
| lattice.test.js | 44 | Scaling exponents, Euler strut buckling (p=2) and Z-orientation knockdown, monotonicity, stretching > bending, anisotropy |
| composite.test.js | 41 | Voigt/Reuss bounds at 101 V_f points, endpoint limits, exact values |
| stress.test.js | 55 | Exact stress/deflection values, Von Mises, negative/zero crackLength guards, scaling laws, edge cases |
| presets.test.js | 38 | All 4 presets, export formats, unit-complete spec sheets, determinism |
| project.test.js | 21 | No external URLs, no randomness, no absolute paths, sw.js verification, hygiene |
| regression.test.js | 45 | Audit fix regressions: unified verdict, iso-line units, Tsai-Pagano, energy model, ecoRank, Tough Judge P0/P1 fixes |
| takeaway.test.js | 37 | Live verdict helpers for all 4 tabs, edge cases, banner and demo wiring, heading hygiene |

### Project Checks

```
npm run check
# Results: 174 passed, 0 failed
# All checks passed.
```

Verifies: JS syntax (node --check, including sw.js), zero external URLs, zero randomness, .nojekyll 0 bytes, zero absolute user paths, zero em/en dashes in docs, AI disclosure present, all required files exist.

---

## How to Run

### Application
Serve the directory with any static HTTP server (ES modules require HTTP, not file://):

```bash
python3 -m http.server 8000
# or: npx serve .
```

Then open http://localhost:8000 in any modern browser. No build step, no internet required.

Live hosted version: https://aariv.xyz/latticelab/

### Tests
```bash
npm test        # 321 tests via node --test
npm run check   # 174 project hygiene checks
```

### Requirements
- Node.js >= 18 (for tests only)
- Any modern browser (Chrome, Firefox, Safari, Edge)

---

## Future Materials Relevance

LatticeLab directly addresses the Future Materials theme through:

1. **Advanced materials database**: Includes metamaterials (carbon aerogel, graphene), advanced composites (CFRP, Kevlar), and high-performance polymers (PEEK) alongside conventional materials, enabling direct comparison.

2. **Cellular lattice design**: TPMS gyroid and octet-truss architectures represent the cutting edge of 3D-printed metamaterials, with exact Gibson-Ashby scaling laws for property prediction.

3. **Sustainability metrics**: Every material carries embodied CO2 and cost indices, enabling sustainability-aware material selection alongside mechanical performance.

4. **Additive manufacturing focus**: Build-orientation anisotropy knockdown factors specifically address 3D printing layer effects, a critical consideration for future distributed manufacturing.

5. **Democratization**: By making materials selection and lattice mechanics accessible in a zero-install, offline-first tool, LatticeLab lowers the barrier for engineers in resource-constrained environments to design advanced material systems.

---

## AI-Assisted Development Disclosure

This project was developed with AI assistance. AI coding tools (Mistral Vibe, built on Mistral AI models) assisted with implementing the codebase, including the materials database, engineering equation implementations, user interface, test suite, and documentation, through collaborative interaction with the human developer. Automated unit tests (321 tests via `node --test`) and project hygiene checks (174 checks via `node scripts/check.js`) verified the calculations and code quality. The human developer directed project scope, selected materials, and made final decisions on features and documentation.

Specific AI contributions:
- Curated 25-material property database from published literature values
- Implemented Ashby, Gibson-Ashby, Halpin-Tsai, Tsai-Pagano, and Euler-Bernoulli beam equations
- Built SVG-based interactive visualizations with zero external dependencies
- Authored 321 deterministic unit tests with exact value verification
- Written project documentation and this submission pack

All engineering formulas are standard published models. Material properties are representative literature values for educational and demonstration purposes.

---

## Team

Built by draarivpatel-ui for the Future Materials Hackathon 2026.

---

## Links

- **Live Demo**: https://aariv.xyz/latticelab/
- **Repository**: https://github.com/draarivpatel-ui/latticelab
- **Devpost**: https://future-materials.devpost.com/
