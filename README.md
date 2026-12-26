# LatticeLab

Offline-first Ashby Materials Selection & 3D-Printed Cellular Lattice Mechanics Workbench.

Live demo: https://aariv.xyz/latticelab/

Built for the Future Materials Hackathon (https://future-materials.devpost.com/, closes Dec 26, 2026).

## Problem

Engineers designing 3D-printed parts need to answer three questions simultaneously:

1. Which material gives the best stiffness-to-weight or strength-to-weight ratio?
2. How does a cellular lattice infill pattern scale the effective properties?
3. Will the part survive the intended load without yielding or fracturing?

Existing tools are either cloud-dependent (breaking offline workflows), use black-box finite element solvers (overkill for early-stage design), or ignore the specific mechanics of 3D-printed cellular lattices. LatticeLab combines Ashby material selection charts, Gibson-Ashby cellular scaling laws, Halpin-Tsai composite micromechanics, and beam stress analysis into a single offline-first workbench that runs entirely in the browser with zero external dependencies.

## Features

### Ashby Chart Explorer
- 25 engineering and advanced materials across 5 families (polymers, metals, composites, ceramics, metamaterials)
- Interactive log-log bubble chart with family filtering, collision-free material labels, and viewport-clamped tooltips
- 6 selectable axes: density, modulus, yield strength, fracture toughness, embodied CO2, cost
- 6 exact Ashby performance indices with unit-correct iso-index slope lines (defaults on load to Stiff Beam `E^(1/2)/rho` with Pareto frontier active, and auto-switches Y axis when selecting strength indices):
  - Stiff tie: E/rho
  - Stiff beam: E^(1/2)/rho
  - Stiff plate: E^(1/3)/rho
  - Strong tie: sigma_y/rho
  - Strong beam: sigma_y^(2/3)/rho
  - Strong plate: sigma_y^(1/2)/rho
- Pareto frontier overlay and live rankings filtered by active material families, displaying explicit SI engineering units
- Low-Carbon Eco Ranking view (materials sorted by embodied CO2)
- Click any bubble to download a printable material spec sheet with explicit units
- CO2 and cost shown in material tooltips

### Cellular Lattice Designer
- Gibson-Ashby scaling for three architecture classes:
  - Bending-dominated (Kelvin/cubic foam): n=2, m=1.5, p=2
  - Stretching-dominated (octet-truss): n=1, m=1, p=2 (Deshpande-Ashby-Fleck Euler strut buckling)
  - TPMS gyroid: n=1.6, m=1.35, p=1.8
- Relative density range: 0.05 to 0.80
- Print-layer anisotropy knockdown (XY vs Z build orientation) applied to modulus, strength, and elastic buckling stress
- Computes effective modulus E*, yield strength sigma*, elastic buckling stress, scaled fracture toughness K_IC*, density-dependent crush energy absorption (Gibson-Ashby densification model), and specific properties with explicit engineering units
- Live dual-axis scaling curves for all three architectures with full left/right axes, tick labels, and solid (`E*`) vs dashed (`sigma*`) legend
- Embodied CO2 per kg displayed in results
- "Send Lattice to Stress Tab" button transfers current lattice configuration and explicit material CO2 intensity to stress analysis

### Composite Halpin-Tsai Lab
- Halpin-Tsai longitudinal modulus E_1 with aspect ratio dependence
- Halpin-Tsai transverse modulus E_2
- Tsai-Pagano quasi-isotropic laminate estimate (3/8 E1 + 5/8 E2 weighting)
- Voigt (upper) and Reuss (lower) bounds with automatic verification
- Reinforcement efficiency metric
- Interactive V_f slider with live curve plotting

### Stress & Fracture Check
- Cantilever and 3-point bend load cases
- Maximum bending stress, transverse shear stress, Von Mises equivalent stress
- Tip/midspan deflection calculation with configurable limit (default L/100)
- Part mass estimation and total embodied CO2 (mass_kg * co2_per_kg)
- Unified PASS/FAIL verdict accounting for ALL failure modes:
  - Yield (SF = sigma_y / sigma_vm)
  - Buckling (applied stress vs elastic buckling stress)
  - Fracture (K_I vs scaled lattice K_IC*)
  - Deflection (delta vs L/100 limit)
- Cross-section stress heatmap visualization
- 4 realistic presets with physically sensible deflections: 3 passing (drone arm, PEEK bracket, aerospace core) and 1 intentionally overloaded (crash bumper)

### Export
- CSV export for materials database, rankings, lattice curves, composite curves
- JSON export for materials and preset analyses
- Ranking CSV export button
- Preset JSON export button
- Printable HTML material spec sheets

## Architecture

```
latticelab-futurematerials/
├── index.html              # Single-page application shell
├── styles.css              # Light/dark theme, responsive materials-science aesthetic
├── sw.js                   # Cache-first precaching Service Worker (latticelab-v3)
├── js/
│   └── app.js              # UI controller, SVG chart rendering, SW registration
├── src/
│   └── engine/
│       ├── ashby.js        # Materials database + performance indices + Pareto
│       ├── lattice.js      # Gibson-Ashby cellular scaling
│       ├── composite.js    # Halpin-Tsai + Voigt/Reuss bounds
│       ├── stress.js       # Cantilever/3-point bend + Von Mises + fracture
│       ├── presets.js      # 4 presets + CSV/JSON/HTML export
│       ├── export.js       # Browser download helpers
│       └── takeaway.js     # Live verdict banner helpers
├── scripts/
│   └── check.js            # Project hygiene verification
├── tests/
│   ├── ashby.test.js       # Materials DB, indices, ranking, Pareto, iso-lines
│   ├── lattice.test.js     # Scaling laws, monotonicity, anisotropy
│   ├── composite.test.js   # Halpin-Tsai, bounds compliance, endpoints
│   ├── stress.test.js      # Exact stress/deflection values, Von Mises
│   ├── presets.test.js     # Preset analysis, export formats
│   ├── project.test.js     # Hygiene: no external URLs, no randomness, etc.
│   ├── regression.test.js  # Regression tests for audit fixes
│   └── takeaway.test.js    # Live verdict helpers, banner wiring, hygiene
├── package.json
├── LICENSE                 # MIT License
├── .nojekyll               # 0-byte file for GitHub Pages
├── README.md
└── DEVPOST_SUBMISSION_PACK.md
```

### Design Principles

1. **Zero external runtime URLs**: No CDNs, no Google Fonts, no external fetch. Pure local HTML/CSS/ES modules + SVG.
2. **Offline-first and deterministic**: Zero `Math.random()` anywhere. All computations are pure functions of their inputs.
3. **CPU-light**: No browser automation required. Verification via `node --test` and `node scripts/check.js`.
4. **ES modules**: Native browser ES modules, no bundler required.

## Key Equations

### Ashby Performance Indices

| Index | Formula | Application |
|-------|---------|-------------|
| Stiff tie | E/rho | Tie rods, cables |
| Stiff beam | E^(1/2)/rho | Beams in bending |
| Stiff plate | E^(1/3)/rho | Plates in bending |
| Strong tie | sigma_y/rho | Tension members |
| Strong beam | sigma_y^(2/3)/rho | Beams in bending |
| Strong plate | sigma_y^(1/2)/rho | Plates in bending |

### Gibson-Ashby Cellular Scaling

```
E* / E_s       = C1 * (rho*/rho_s)^n
sigma* / sigma_ys = C2 * (rho*/rho_s)^m
sigma_el*      = C3 * E_s * (rho*/rho_s)^p
```

| Architecture | n (modulus) | m (strength) | p (buckling) |
|-------------|-------------|--------------|--------------|
| Bending-dominated | 2 | 1.5 | 2 |
| Stretching-dominated | 1 | 1 | 2 |
| TPMS Gyroid | 1.6 | 1.35 | 1.8 |

### Halpin-Tsai Composite Moduli

```
eta_L = (E_f/E_m - 1) / (E_f/E_m + 2*L/D)
E_1   = E_m * (1 + 2*(L/D)*eta_L*V_f) / (1 - eta_L*V_f)

eta_T = (E_f/E_m - 1) / (E_f/E_m + 2)
E_2   = E_m * (1 + 2*eta_T*V_f) / (1 - eta_T*V_f)
```

Bounds verification: `E_Reuss <= E_HT <= E_Voigt`

```
E_Voigt = E_f*V_f + E_m*(1-V_f)           (upper bound)
E_Reuss = 1 / (V_f/E_f + (1-V_f)/E_m)     (lower bound)
```

### Beam Stress and Von Mises

```
sigma_bend = M / W           (bending stress)
tau_max    = 3/2 * V / A     (transverse shear, rectangular)
sigma_vm   = sqrt(sigma_x^2 + 3*tau_xy^2)  (Von Mises)
SF         = sigma_y / sigma_vm            (safety factor)
K_I        = sigma * sqrt(pi * a)          (stress intensity)
```

Cantilever: `M = F*L`, `delta = F*L^3/(3*E*I)`
3-point bend: `M = F*L/4`, `delta = F*L^3/(48*E*I)`

## Installation and Usage

### Prerequisites
- Node.js >= 18.0.0 (for tests and check script only)
- Any modern web browser (for the application)

### Running the Application

No build step required. Because the app uses native ES modules, it must be served over HTTP (opening via `file://` will not work due to browser CORS restrictions on module scripts). Serve the directory with any static server:

```bash
# Option 1: Python static server
python3 -m http.server 8000

# Option 2: Node static server
npx serve .

# Then open http://localhost:8000 (or the URL shown by your server)
```

Live hosted version: https://aariv.xyz/latticelab/

### Running Tests

```bash
npm test
```

Expected output: **321 tests, 321 pass, 0 fail**

### Running Project Checks

```bash
npm run check
```

Expected output: **174 passed, 0 failed**

Verifies: syntax on all JS files (including `sw.js`), zero external URLs, zero randomness, .nojekyll is 0 bytes, zero absolute user paths, zero em/en dashes in docs, AI disclosure present, all required files exist.

## Testing

The test suite contains **321 deterministic unit tests** across 8 test files:

| Test File | Tests | Coverage |
|-----------|-------|----------|
| ashby.test.js | 40 | Materials DB integrity, family taxonomy, all 6 performance indices with units, ranking order, Pareto optimality, iso-line geometry |
| lattice.test.js | 44 | Architecture definitions, modulus/strength scaling, monotonicity, stretching > bending at low density, Euler strut buckling (p=2) and Z-orientation knockdown, energy absorption, determinism |
| composite.test.js | 41 | Endpoint limits (V_f=0, V_f=1), Voigt/Reuss bound compliance across full V_f range, monotonicity, aspect ratio effects, exact values, Tsai-Pagano, E1 >= E2 |
| stress.test.js | 55 | Exact cantilever and 3-point bend values, Von Mises formula verification, stress profile shape, fracture screening, negative/zero crackLength validation, scaling laws, zero-load edge cases |
| presets.test.js | 38 | All 4 presets, preset analysis integration, CSV/JSON export format, unit-complete spec sheet generation, determinism, no external URLs in exports |
| project.test.js | 21 | No randomness in source, no external URLs, no absolute paths, .nojekyll 0 bytes, no em/en dashes, AI disclosure, syntax validity, sw.js precaching check, project structure |
| regression.test.js | 45 | Regression tests for audit fixes: CO2/cost axes, ecoRank, unified verdict, iso-line units, Tsai-Pagano 3/8+5/8, crush energy model, scaled K_IC, family classification, octet buckling/anisotropy, pre-filtered Pareto/rankings, SW registration, UI/doc hygiene |
| takeaway.test.js | 37 | Live verdict helpers for all 4 tabs, edge cases (empty filter, extreme density, failing safety factor), banner wiring, demo restart, heading hygiene |

### Test Categories

- **Ashby index ordering and Pareto optimality**: Verifies ranking correctness and that Pareto frontier members are truly non-dominated.
- **Gibson-Ashby scaling monotonicity**: E* and sigma* strictly increase with relative density. Stretching-dominated architectures exceed bending-dominated at low density.
- **Halpin-Tsai bound compliance**: `E_Reuss <= E_HT <= E_Voigt` verified at 101 points across V_f in [0,1] for both E_1 and E_2. Endpoint limits: V_f=0 returns E_m, V_f=1 returns E_f.
- **Von Mises stress and deflection exact values**: Hand-computed reference values for cantilever and 3-point bend configurations.

## AI-Assisted Development Disclosure

This project was developed with AI assistance. AI coding tools (Mistral Vibe, built on Mistral AI models) assisted with implementing the materials database, engineering equations, user interface, test suite, and documentation through collaborative interaction with the human developer. Automated unit tests (321 tests via `node --test`) and project hygiene checks (174 checks via `node scripts/check.js`) verified the calculations and code quality. The human developer directed the project scope, selected materials, and made final decisions on features and documentation.

AI coding tools contributed to:

- Curating the 25-material property database from published literature values
- Implementing the Ashby, Gibson-Ashby, Halpin-Tsai, Tsai-Pagano, and beam mechanics equations
- Building the SVG-based interactive visualizations
- Writing the deterministic test suite
- Authoring project documentation

All engineering formulas are standard published models (Ashby, Gibson-Ashby, Halpin-Tsai, Tsai-Pagano, Euler-Bernoulli beam theory). Material property values are representative literature values intended for educational and hackathon demonstration purposes, not for safety-critical engineering design.

## Material Data References

Material property values are representative ranges compiled from:

- M.F. Ashby, "Materials Selection in Mechanical Design" (5th ed.), Butterworth-Heinemann, 2016. Property charts and index derivations.
- L.J. Gibson and M.F. Ashby, "Cellular Solids: Structure and Properties" (2nd ed.), Cambridge University Press, 1997. Scaling laws for cellular materials.
- M.F. Ashby, "Materials and the Environment: Eco-informed Material Choice", Butterworth-Heinemann, 2012. Embodied CO2 and cost data.
- Manufacturer datasheets for 3D-printing filaments (PLA, PETG, ABS, PEEK, PA12, PC, TPU) and aerospace alloys (Al 6061-T6, Ti-6Al-4V, 316L, Inconel 718).

## License

MIT. See the [LICENSE](LICENSE) file for details.

## Acknowledgments

- M.F. Ashby for materials selection methodology and performance indices
- L.J. Gibson and M.F. Ashby for cellular solid scaling laws
- J.C. Halpin and J.L. Kardos for the Halpin-Tsai equations
- S.W. Tsai and N.J. Pagano for invariant-based composite analysis
