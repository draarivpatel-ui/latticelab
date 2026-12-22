# LatticeLab: Devpost Submission Pack

**Hackathon**: Future Materials (https://future-materials.devpost.com/)
**Deadline**: December 26, 2026
**Project**: LatticeLab - Offline-first Ashby Materials Selection & 3D-Printed Cellular Lattice Mechanics Workbench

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
- 27 curated engineering materials with 11 properties each (density, modulus, yield strength, fracture toughness, thermal conductivity, max service temperature, embodied CO2, cost)
- 6 exact Ashby performance indices with iso-index slope lines on a log-log bubble chart
- Pareto frontier extraction for multi-objective trade-off analysis
- One-click printable material spec sheets

### 2. Cellular Lattice Designer
- Three architecture classes with exact Gibson-Ashby exponents:
  - Bending-dominated (n=2, m=1.5): Kelvin cells, cubic foams
  - Stretching-dominated (n=1, m=1): Octet-truss
  - TPMS Gyroid (n=1.6, m=1.35): Smooth minimal surfaces
- Relative density sweep from 0.05 to 0.80
- Build-orientation anisotropy knockdown (XY vs Z)
- Outputs: effective modulus, strength, buckling stress, energy absorption per mass, specific properties

### 3. Composite Halpin-Tsai Lab
- Longitudinal modulus E_1 with fiber aspect ratio dependence
- Transverse modulus E_2
- Tsai-Pagano quasi-isotropic estimate
- Automatic Voigt/Reuss bounds verification (E_Reuss <= E_HT <= E_Voigt)
- Reinforcement efficiency metric

### 4. Stress & Fracture Check
- Cantilever and 3-point bend load cases
- Von Mises equivalent stress: sigma_vm = sqrt(sigma_x^2 + 3*tau_xy^2)
- Safety factor against yield and fracture (via K_I stress intensity)
- Cross-section stress heatmap
- 4 realistic presets covering drone arms, medical brackets, aerospace cores, and crash bumpers

---

## Technical Architecture

### Zero-Dep constraints

| Constraint | Implementation |
|-----------|---------------|
| No external URLs | All CSS, JS, and fonts are local. SVG rendering via native browser APIs. |
| No CDNs | No Chart.js, D3, Tailwind, or Google Fonts. Hand-rolled SVG charts. |
| Offline-first | Single HTML file + ES modules. Works from file:// protocol. |
| Deterministic | Zero `Math.random()`. All 232 tests produce identical results every run. |
| CPU-light | No browser automation. Tests run via Node built-in `node --test`. |

### File Structure

```
index.html          Application shell with 4 tab panels
styles.css          Light/dark theme with CSS custom properties
js/app.js           UI controller (~1000 lines, SVG chart rendering)
src/engine/
  ashby.js          Materials DB (27 materials), 6 performance indices, Pareto
  lattice.js        Gibson-Ashby scaling for 3 architecture classes
  composite.js      Halpin-Tsai E1/E2, Voigt/Reuss bounds, Tsai-Pagano
  stress.js         Cantilever/3-point bend, Von Mises, fracture screening
  presets.js        4 presets, CSV/JSON/HTML export generators
  export.js         Browser download helpers
scripts/check.js    Project hygiene verification (Syntax, URLs, paths, dashes)
tests/              232 deterministic tests across 6 files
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

### Test Suite: 232 Deterministic Tests

```
npm test
# tests 232
# pass 232
# fail 0
```

| Test File | Tests | Key Coverage |
|-----------|-------|-------------|
| ashby.test.js | 40 | DB integrity, all 6 indices, ranking, Pareto optimality, iso-lines |
| lattice.test.js | 38 | Scaling exponents, monotonicity, stretching > bending, anisotropy |
| composite.test.js | 42 | Voigt/Reuss bounds at 101 V_f points, endpoint limits, exact values |
| stress.test.js | 52 | Exact stress/deflection values, Von Mises, scaling laws, edge cases |
| presets.test.js | 38 | All 4 presets, export formats, spec sheets, determinism |
| project.test.js | 22 | No external URLs, no randomness, no absolute paths, hygiene |

### Project Checks

```
npm run check
# All checks passed.
```

Verifies: JS syntax (node --check), zero external URLs, zero randomness, .nojekyll 0 bytes, zero absolute user paths, zero em/en dashes in docs, AI disclosure present, all required files exist.

---

## How to Run

### Application
Open `index.html` in any modern browser. No server, no build step, no internet required.

### Tests
```bash
npm test        # 232 tests via node --test
npm run check   # Project hygiene verification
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

This project was developed with AI assistance. The codebase, including the materials database, engineering equation implementations, user interface, test suite, and documentation, was generated and refined through collaborative interaction with an AI coding assistant (Mistral Vibe, built on Mistral AI models). All code was reviewed, tested, and validated by the human developer before submission.

Specific AI contributions:
- Curated 27-material property database from published literature values
- Implemented Ashby, Gibson-Ashby, Halpin-Tsai, Tsai-Pagano, and Euler-Bernoulli beam equations
- Built SVG-based interactive visualizations with zero external dependencies
- Authored 232 deterministic unit tests with exact value verification
- Written project documentation and this submission pack

All engineering formulas are standard published models. Material properties are representative literature values for educational and demonstration purposes.

---

## Team

Built by draarivpatel-ui for the Future Materials Hackathon 2026.

---

## Links

- **Demo**: Open `index.html` in any browser (fully offline)
- **Repository**: Local git repository on `main` branch
- **Devpost**: https://future-materials.devpost.com/
