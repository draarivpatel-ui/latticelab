/**
 * LatticeLab - Main Application
 * Offline-first Ashby Materials Selection & Cellular Lattice Mechanics Workbench.
 * Zero external dependencies. All rendering via SVG. Fully deterministic.
 */

import {
  MATERIALS, PERFORMANCE_INDICES, performanceIndex, rankByIndex,
  paretoFrontier, byFamily, getMaterial, isoLine, ecoRank,
} from '../src/engine/ashby.js';
import {
  ARCHITECTURES, ANISOTROPY, analyzeLattice, scalingCurve, compareArchitectures,
} from '../src/engine/lattice.js';
import {
  analyzeComposite, compositeCurves, halpinTsaiLongitudinal, halpinTsaiTransverse,
  voigtUpperBound, reussLowerBound,
} from '../src/engine/composite.js';
import {
  analyzeCantilever, analyzeThreePointBend, stressProfile, fractureScreening,
} from '../src/engine/stress.js';
import {
  PRESETS, getPreset, analyzePreset,
} from '../src/engine/presets.js';
import {
  exportMaterialsCSV, exportMaterialsJSON, exportRankingCSV,
  exportLatticeCSV, exportCompositeCSV, generateSpecSheet, exportPresetJSON,
  downloadFile,
} from '../src/engine/export.js';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const FAMILY_COLORS = {
  polymer: 'var(--polymer)',
  metal: 'var(--metal)',
  composite: 'var(--composite)',
  ceramic: 'var(--ceramic)',
  metamaterial: 'var(--metamaterial)',
};

const SVG_NS = 'http://www.w3.org/2000/svg';

// ---------------------------------------------------------------------------
// Theme
// ---------------------------------------------------------------------------

function initTheme() {
  const toggle = document.getElementById('theme-toggle');
  const icon = document.getElementById('theme-icon');
  const stored = localStorage.getItem('latticelab-theme');
  const theme = stored || 'dark';
  document.documentElement.setAttribute('data-theme', theme);
  icon.textContent = theme === 'dark' ? 'Light' : 'Dark';

  toggle.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme');
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    icon.textContent = next === 'dark' ? 'Light' : 'Dark';
    localStorage.setItem('latticelab-theme', next);
    renderAll();
  });
}

// ---------------------------------------------------------------------------
// Tab Navigation
// ---------------------------------------------------------------------------

function initTabs() {
  const buttons = document.querySelectorAll('.tab-btn');
  buttons.forEach(btn => {
    btn.addEventListener('click', () => {
      buttons.forEach(b => { b.classList.remove('active'); b.setAttribute('aria-selected', 'false'); });
      btn.classList.add('active');
      btn.setAttribute('aria-selected', 'true');
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
      document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
    });
  });
}

// ---------------------------------------------------------------------------
// SVG Helpers
// ---------------------------------------------------------------------------

function svgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, v);
  }
  return el;
}

function clearSvg(svg) {
  while (svg.firstChild) svg.removeChild(svg.firstChild);
}

function getCssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

// ---------------------------------------------------------------------------
// Ashby Chart Explorer
// ---------------------------------------------------------------------------

const ashbyState = {
  xAxis: 'rho',
  yAxis: 'E',
  index: '',
  families: new Set(['polymer', 'metal', 'composite', 'ceramic', 'metamaterial']),
  showPareto: false,
  ecoMode: false,
};

function initAshbyTab() {
  const xSel = document.getElementById('ashby-x-axis');
  const ySel = document.getElementById('ashby-y-axis');
  const idxSel = document.getElementById('ashby-index');
  const famContainer = document.getElementById('ashby-family-filters');
  const paretoToggle = document.getElementById('ashby-pareto-toggle');
  const ecoToggle = document.getElementById('ashby-eco-toggle');

  xSel.addEventListener('change', () => { ashbyState.xAxis = xSel.value; renderAshbyChart(); });
  ySel.addEventListener('change', () => { ashbyState.yAxis = ySel.value; renderAshbyChart(); });
  idxSel.addEventListener('change', () => { ashbyState.index = idxSel.value; renderAshbyChart(); renderAshbyRanking(); });

  famContainer.addEventListener('change', (e) => {
    if (e.target.type === 'checkbox') {
      if (e.target.checked) ashbyState.families.add(e.target.value);
      else ashbyState.families.delete(e.target.value);
      renderAshbyChart();
    }
  });

  paretoToggle.addEventListener('change', () => {
    ashbyState.showPareto = paretoToggle.checked;
    renderAshbyChart();
  });

  ecoToggle.addEventListener('change', () => {
    ashbyState.ecoMode = ecoToggle.checked;
    renderAshbyRanking();
  });

  document.getElementById('ashby-export-csv').addEventListener('click', () => {
    downloadFile(exportMaterialsCSV(), 'latticelab-materials.csv', 'text/csv');
  });
  document.getElementById('ashby-export-json').addEventListener('click', () => {
    downloadFile(exportMaterialsJSON(), 'latticelab-materials.json', 'application/json');
  });
  document.getElementById('ashby-export-ranking-csv').addEventListener('click', () => {
    const idx = ashbyState.index || 'E/rho';
    downloadFile(exportRankingCSV(idx), `latticelab-ranking-${idx.replace(/[/^]/g, '_')}.csv`, 'text/csv');
  });
  document.getElementById('ashby-export-preset-json').addEventListener('click', () => {
    const presetSel = document.getElementById('stress-preset');
    const presetId = presetSel.value || PRESETS[0].id;
    downloadFile(exportPresetJSON(presetId), `latticelab-preset-${presetId}.json`, 'application/json');
  });

  renderAshbyChart();
  renderAshbyRanking();
}

function renderAshbyChart() {
  const svg = document.getElementById('ashby-chart');
  clearSvg(svg);

  const W = 800, H = 600;
  const margin = { top: 40, right: 30, bottom: 60, left: 80 };
  const plotW = W - margin.left - margin.right;
  const plotH = H - margin.top - margin.bottom;

  const filtered = MATERIALS.filter(m => ashbyState.families.has(m.family));
  if (filtered.length === 0) return;

  const xVals = filtered.map(m => m[ashbyState.xAxis]).filter(v => v > 0);
  const yVals = filtered.map(m => m[ashbyState.yAxis]).filter(v => v > 0);
  if (xVals.length === 0 || yVals.length === 0) return;

  const xMin = Math.pow(10, Math.floor(Math.log10(Math.min(...xVals))));
  const xMax = Math.pow(10, Math.ceil(Math.log10(Math.max(...xVals))));
  const yMin = Math.pow(10, Math.floor(Math.log10(Math.min(...yVals))));
  const yMax = Math.pow(10, Math.ceil(Math.log10(Math.max(...yVals))));

  const logXMin = Math.log10(xMin), logXMax = Math.log10(xMax);
  const logYMin = Math.log10(yMin), logYMax = Math.log10(yMax);

  const scaleX = (v) => margin.left + ((Math.log10(v) - logXMin) / (logXMax - logXMin)) * plotW;
  const scaleY = (v) => margin.top + plotH - ((Math.log10(v) - logYMin) / (logYMax - logYMin)) * plotH;

  // Grid lines
  for (let i = Math.ceil(logXMin); i <= Math.floor(logXMax); i++) {
    const x = margin.left + ((i - logXMin) / (logXMax - logXMin)) * plotW;
    svg.appendChild(svgEl('line', { x1: x, y1: margin.top, x2: x, y2: margin.top + plotH, class: 'chart-grid' }));
    const label = svgEl('text', { x, y: margin.top + plotH + 20, 'text-anchor': 'middle', class: 'chart-label' });
    label.textContent = `10^${i}`;
    svg.appendChild(label);
  }
  for (let i = Math.ceil(logYMin); i <= Math.floor(logYMax); i++) {
    const y = margin.top + plotH - ((i - logYMin) / (logYMax - logYMin)) * plotH;
    svg.appendChild(svgEl('line', { x1: margin.left, y1: y, x2: margin.left + plotW, y2: y, class: 'chart-grid' }));
    const label = svgEl('text', { x: margin.left - 10, y: y + 4, 'text-anchor': 'end', class: 'chart-label' });
    label.textContent = `10^${i}`;
    svg.appendChild(label);
  }

  // Axes
  svg.appendChild(svgEl('line', { x1: margin.left, y1: margin.top, x2: margin.left, y2: margin.top + plotH, class: 'chart-axis' }));
  svg.appendChild(svgEl('line', { x1: margin.left, y1: margin.top + plotH, x2: margin.left + plotW, y2: margin.top + plotH, class: 'chart-axis' }));

  // Axis labels
  const xLabel = svgEl('text', { x: margin.left + plotW / 2, y: H - 15, 'text-anchor': 'middle', class: 'chart-title' });
  xLabel.textContent = axisLabel(ashbyState.xAxis);
  svg.appendChild(xLabel);

  const yLabel = svgEl('text', { x: 20, y: margin.top + plotH / 2, 'text-anchor': 'middle', class: 'chart-title', transform: `rotate(-90, 20, ${margin.top + plotH / 2})` });
  yLabel.textContent = axisLabel(ashbyState.yAxis);
  svg.appendChild(yLabel);

  // Iso-index lines (with correct unit conversion from Pa to chart units)
  if (ashbyState.index) {
    const def = PERFORMANCE_INDICES.find(d => d.id === ashbyState.index);
    if (def && ((def.axis === 'E' && ashbyState.yAxis === 'E' && ashbyState.xAxis === 'rho') ||
                (def.axis === 'sigma_y' && ashbyState.yAxis === 'sigma_y' && ashbyState.xAxis === 'rho'))) {
      // yUnitScale converts iso-line y from Pa to chart axis units
      const yUnitScale = def.axis === 'E' ? 1e9 : 1e6; // GPa or MPa
      const allVals = MATERIALS.map(m => performanceIndex(m, ashbyState.index)).filter(v => v > 0 && isFinite(v));
      if (allVals.length > 0) {
        const sorted = [...allVals].sort((a, b) => a - b);
        const targets = [sorted[Math.floor(sorted.length * 0.25)], sorted[Math.floor(sorted.length * 0.5)], sorted[Math.floor(sorted.length * 0.75)]];
        for (const tv of targets) {
          if (!isFinite(tv) || tv <= 0) continue;
          const pts = isoLine(ashbyState.index, tv, xMin, xMax, 50, yUnitScale);
          // Build path segments, breaking when line exits chart bounds
          let pathData = '';
          let penDown = false;
          for (let i = 0; i < pts.length; i++) {
            const p = pts[i];
            const px = scaleX(p.x);
            const py = scaleY(p.y);
            const inBounds = py >= margin.top && py <= margin.top + plotH && px >= margin.left && px <= margin.left + plotW;
            if (inBounds) {
              pathData += `${penDown ? 'L' : 'M'}${px.toFixed(1)},${py.toFixed(1)} `;
              penDown = true;
            } else {
              penDown = false;
            }
          }
          if (pathData) {
            svg.appendChild(svgEl('path', { d: pathData.trim(), class: 'chart-iso-line' }));
          }
        }
      }
    }
  }

  // Pareto frontier overlay
  if (ashbyState.showPareto) {
    const minimizeX = ashbyState.xAxis === 'rho' || ashbyState.xAxis === 'co2' || ashbyState.xAxis === 'cost';
    const minimizeY = ashbyState.yAxis === 'rho' || ashbyState.yAxis === 'co2' || ashbyState.yAxis === 'cost';
    const front = paretoFrontier(ashbyState.xAxis, ashbyState.yAxis, minimizeX, minimizeY);
    const frontFiltered = front.filter(f => ashbyState.families.has(f.material.family));
    if (frontFiltered.length > 1) {
      // Sort by x for clean line drawing
      const sorted = [...frontFiltered].sort((a, b) => a.x - b.x);
      const pathData = sorted.map((p, i) => {
        const px = scaleX(p.x);
        const py = scaleY(p.y);
        return `${i === 0 ? 'M' : 'L'}${px.toFixed(1)},${py.toFixed(1)}`;
      }).join(' ');
      svg.appendChild(svgEl('path', {
        d: pathData,
        fill: 'none',
        stroke: 'var(--accent, #e94560)',
        'stroke-width': 2,
        'stroke-dasharray': '8,4',
        opacity: 0.8,
      }));
      // Mark Pareto-optimal points with rings
      for (const p of frontFiltered) {
        const px = scaleX(p.x);
        const py = scaleY(p.y);
        svg.appendChild(svgEl('circle', {
          cx: px, cy: py, r: 10,
          fill: 'none',
          stroke: 'var(--accent, #e94560)',
          'stroke-width': 2,
          opacity: 0.6,
        }));
      }
    }
  }

  // Material bubbles
  const tooltip = document.getElementById('ashby-tooltip');
  for (const m of filtered) {
    const xv = m[ashbyState.xAxis];
    const yv = m[ashbyState.yAxis];
    if (xv <= 0 || yv <= 0) continue;
    const cx = scaleX(xv);
    const cy = scaleY(yv);
    // Bubble size proportional to log of strength or fixed
    const r = 6 + Math.min(10, Math.log10(m.sigma_y + 1) * 2);
    const color = getCssVar(FAMILY_COLORS[m.family].replace('var(', '').replace(')', ''));

    const circle = svgEl('circle', {
      cx, cy, r,
      fill: color || '#888',
      class: 'chart-bubble',
      'data-id': m.id,
    });
    circle.addEventListener('mouseenter', (e) => showTooltip(e, m, tooltip));
    circle.addEventListener('mouseleave', () => tooltip.classList.add('hidden'));
    circle.addEventListener('click', () => {
      downloadFile(generateSpecSheet(m.id), `spec-${m.id}.html`, 'text/html');
    });
    svg.appendChild(circle);

    // Label for larger bubbles
    if (r > 10) {
      const label = svgEl('text', { x: cx, y: cy - r - 4, 'text-anchor': 'middle', class: 'chart-label' });
      label.textContent = m.name;
      svg.appendChild(label);
    }
  }

  // Legend
  const legendY = margin.top + 10;
  let legendX = margin.left + 10;
  for (const fam of ['polymer', 'metal', 'composite', 'ceramic', 'metamaterial']) {
    if (!ashbyState.families.has(fam)) continue;
    const color = getCssVar(FAMILY_COLORS[fam].replace('var(', '').replace(')', ''));
    svg.appendChild(svgEl('circle', { cx: legendX, cy: legendY, r: 5, fill: color || '#888' }));
    const label = svgEl('text', { x: legendX + 10, y: legendY + 4, class: 'chart-label' });
    label.textContent = fam;
    svg.appendChild(label);
    legendX += 90;
  }
}

function axisLabel(axis) {
  const labels = {
    rho: 'Density (kg/m^3)',
    E: "Young's Modulus (GPa)",
    sigma_y: 'Yield Strength (MPa)',
    K_IC: 'Fracture Toughness (MPa m^0.5)',
    co2: 'Embodied CO2 (kg CO2/kg)',
    cost: 'Cost (USD/kg)',
  };
  return labels[axis] || axis;
}

function showTooltip(e, m, tooltip) {
  const rect = e.target.getBoundingClientRect();
  const panelRect = e.target.closest('.panel-viz').getBoundingClientRect();
  tooltip.innerHTML = `
    <div class="tooltip-title">${m.name}</div>
    <div class="tooltip-row"><span>Family</span><span>${m.family}</span></div>
    <div class="tooltip-row"><span>Density</span><span>${m.rho} kg/m^3</span></div>
    <div class="tooltip-row"><span>Modulus</span><span>${m.E} GPa</span></div>
    <div class="tooltip-row"><span>Yield</span><span>${m.sigma_y} MPa</span></div>
    <div class="tooltip-row"><span>K_IC</span><span>${m.K_IC} MPa m^0.5</span></div>
    <div class="tooltip-row"><span>Embodied CO2</span><span>${m.co2} kg CO2/kg</span></div>
    <div class="tooltip-row"><span>Cost</span><span>$${m.cost}/kg</span></div>
  `;
  tooltip.style.left = `${rect.left - panelRect.left + 15}px`;
  tooltip.style.top = `${rect.top - panelRect.top - 10}px`;
  tooltip.classList.remove('hidden');
}

function renderAshbyRanking() {
  const container = document.getElementById('ashby-ranking-list');
  const title = document.getElementById('ashby-ranking-title');
  container.innerHTML = '';

  if (ashbyState.ecoMode) {
    title.textContent = 'Low-Carbon Eco Ranking';
    const ranked = ecoRank();
    const top10 = ranked.slice(0, 10);
    for (const r of top10) {
      const div = document.createElement('div');
      div.className = 'ranking-item';
      div.innerHTML = `
        <span class="ranking-rank">${r.rank}</span>
        <span class="ranking-name">${r.material.name}</span>
        <span class="ranking-value">${r.co2} kg CO2/kg</span>
      `;
      container.appendChild(div);
    }
    return;
  }

  title.textContent = 'Ranking';
  if (!ashbyState.index) {
    container.innerHTML = '<p style="color:var(--text-muted);font-size:0.85rem;">Select a performance index to see rankings.</p>';
    return;
  }
  const ranked = rankByIndex(ashbyState.index);
  const top10 = ranked.slice(0, 10);
  for (let i = 0; i < top10.length; i++) {
    const r = top10[i];
    const div = document.createElement('div');
    div.className = 'ranking-item';
    div.innerHTML = `
      <span class="ranking-rank">${i + 1}</span>
      <span class="ranking-name">${r.material.name}</span>
      <span class="ranking-value">${r.value.toExponential(3)}</span>
    `;
    container.appendChild(div);
  }
}

// ---------------------------------------------------------------------------
// Cellular Lattice Designer
// ---------------------------------------------------------------------------

const latticeState = {
  materialId: 'pla',
  archId: 'bending',
  relDensity: 0.20,
  orientation: 'XY',
};

function initLatticeTab() {
  const matSel = document.getElementById('lattice-material');
  for (const m of MATERIALS) {
    const opt = document.createElement('option');
    opt.value = m.id;
    opt.textContent = `${m.name} (${m.family})`;
    matSel.appendChild(opt);
  }
  matSel.value = latticeState.materialId;

  matSel.addEventListener('change', () => { latticeState.materialId = matSel.value; renderLattice(); });
  document.getElementById('lattice-arch').addEventListener('change', (e) => { latticeState.archId = e.target.value; renderLattice(); });
  document.getElementById('lattice-rd').addEventListener('input', (e) => {
    latticeState.relDensity = parseFloat(e.target.value);
    document.getElementById('lattice-rd-val').textContent = latticeState.relDensity.toFixed(2);
    renderLattice();
  });
  document.getElementById('lattice-orientation').addEventListener('change', (e) => { latticeState.orientation = e.target.value; renderLattice(); });

  document.getElementById('lattice-export-csv').addEventListener('click', () => {
    const mat = getMaterial(latticeState.materialId);
    const csv = exportLatticeCSV(mat, latticeState.archId, latticeState.orientation, 30);
    downloadFile(csv, `lattice-${latticeState.archId}-${latticeState.materialId}.csv`, 'text/csv');
  });

  document.getElementById('lattice-send-to-stress').addEventListener('click', () => {
    sendLatticeToStress();
  });

  renderLattice();
}

/**
 * Transfer the current lattice configuration to the Stress tab and solve.
 * Computes effective lattice properties and populates the stress inputs.
 */
function sendLatticeToStress() {
  const mat = getMaterial(latticeState.materialId);
  if (!mat) return;

  const lattice = analyzeLattice(mat, latticeState.relDensity, latticeState.archId, latticeState.orientation);

  // Populate stress state with lattice effective properties
  stressState.E = lattice.EStar;
  stressState.sigmaY = lattice.sigmaStar;
  stressState.rho = lattice.rhoStar;
  stressState.K_IC = lattice.KICStar != null ? lattice.KICStar : mat.K_IC;
  stressState.bucklingStress = lattice.sigmaElStar;

  // Update UI inputs
  document.getElementById('stress-E').value = lattice.EStar.toFixed(6);
  document.getElementById('stress-sy').value = lattice.sigmaStar.toFixed(4);
  document.getElementById('stress-rho').value = lattice.rhoStar.toFixed(1);
  document.getElementById('stress-kic').value = stressState.K_IC.toFixed(4);

  // Clear preset selection since this is a custom configuration
  document.getElementById('stress-preset').value = '';

  // Switch to stress tab
  document.querySelector('[data-tab="stress"]').click();

  // Solve immediately
  renderStress();
}

function renderLattice() {
  const mat = getMaterial(latticeState.materialId);
  if (!mat) return;

  renderLatticeChart(mat);
  renderLatticeResults(mat);
}

function renderLatticeChart(mat) {
  const svg = document.getElementById('lattice-chart');
  clearSvg(svg);

  const W = 800, H = 600;
  const margin = { top: 40, right: 30, bottom: 60, left: 80 };
  const plotW = W - margin.left - margin.right;
  const plotH = H - margin.top - margin.bottom;

  const curves = {};
  for (const archId of Object.keys(ARCHITECTURES)) {
    curves[archId] = scalingCurve(mat, archId, latticeState.orientation, 40);
  }

  // Find ranges
  let allE = [], allS = [];
  for (const archId of Object.keys(curves)) {
    allE = allE.concat(curves[archId].map(d => d.EStar));
    allS = allS.concat(curves[archId].map(d => d.sigmaStar));
  }
  const eMax = Math.max(...allE) * 1.1;
  const sMax = Math.max(...allS) * 1.1;

  const scaleX = (rd) => margin.left + ((rd - 0.05) / 0.75) * plotW;
  const scaleYE = (v) => margin.top + plotH - (v / eMax) * plotH;
  const scaleYS = (v) => margin.top + plotH - (v / sMax) * plotH;

  // Grid
  for (let i = 0; i <= 5; i++) {
    const x = margin.left + (i / 5) * plotW;
    svg.appendChild(svgEl('line', { x1: x, y1: margin.top, x2: x, y2: margin.top + plotH, class: 'chart-grid' }));
    const label = svgEl('text', { x, y: margin.top + plotH + 20, 'text-anchor': 'middle', class: 'chart-label' });
    label.textContent = (0.05 + (i / 5) * 0.75).toFixed(2);
    svg.appendChild(label);
  }
  for (let i = 0; i <= 5; i++) {
    const y = margin.top + (i / 5) * plotH;
    svg.appendChild(svgEl('line', { x1: margin.left, y1: y, x2: margin.left + plotW, y2: y, class: 'chart-grid' }));
    // Left y-axis tick labels (E* in GPa)
    const eVal = (1 - i / 5) * eMax;
    const labelL = svgEl('text', { x: margin.left - 10, y: y + 4, 'text-anchor': 'end', class: 'chart-label' });
    labelL.textContent = eVal.toFixed(eVal >= 100 ? 0 : eVal >= 10 ? 1 : 2);
    svg.appendChild(labelL);
    // Right y-axis tick labels (sigma* in MPa)
    const sVal = (1 - i / 5) * sMax;
    const labelR = svgEl('text', { x: margin.left + plotW + 10, y: y + 4, 'text-anchor': 'start', class: 'chart-label' });
    labelR.textContent = sVal.toFixed(sVal >= 100 ? 0 : sVal >= 10 ? 1 : 2);
    svg.appendChild(labelR);
  }

  // Axes
  svg.appendChild(svgEl('line', { x1: margin.left, y1: margin.top, x2: margin.left, y2: margin.top + plotH, class: 'chart-axis' }));
  svg.appendChild(svgEl('line', { x1: margin.left, y1: margin.top + plotH, x2: margin.left + plotW, y2: margin.top + plotH, class: 'chart-axis' }));

  // Axis labels
  const xLabel = svgEl('text', { x: margin.left + plotW / 2, y: H - 15, 'text-anchor': 'middle', class: 'chart-title' });
  xLabel.textContent = 'Relative Density (rho*/rho_s)';
  svg.appendChild(xLabel);

  const yLabelL = svgEl('text', { x: 20, y: margin.top + plotH / 4, 'text-anchor': 'middle', class: 'chart-title', transform: `rotate(-90, 20, ${margin.top + plotH / 4})` });
  yLabelL.textContent = 'E* (GPa)';
  svg.appendChild(yLabelL);

  const yLabelR = svgEl('text', { x: W - 10, y: margin.top + plotH / 4, 'text-anchor': 'middle', class: 'chart-title', transform: `rotate(90, ${W - 10}, ${margin.top + plotH / 4})` });
  yLabelR.textContent = 'sigma* (MPa)';
  svg.appendChild(yLabelR);

  // Draw curves
  const archColors = { bending: '#58a6ff', stretching: '#3fb950', gyroid: '#e94560' };
  for (const archId of Object.keys(curves)) {
    const data = curves[archId];
    const color = archColors[archId] || '#888';

    // E* curve
    const ePath = data.map((d, i) => `${i === 0 ? 'M' : 'L'}${scaleX(d.relDensity).toFixed(1)},${scaleYE(d.EStar).toFixed(1)}`).join(' ');
    svg.appendChild(svgEl('path', { d: ePath, class: 'chart-line', stroke: color }));

    // sigma* curve (dashed)
    const sPath = data.map((d, i) => `${i === 0 ? 'M' : 'L'}${scaleX(d.relDensity).toFixed(1)},${scaleYS(d.sigmaStar).toFixed(1)}`).join(' ');
    svg.appendChild(svgEl('path', { d: sPath, class: 'chart-line', stroke: color, 'stroke-dasharray': '5,3', opacity: '0.6' }));
  }

  // Current point marker
  const current = analyzeLattice(mat, latticeState.relDensity, latticeState.archId, latticeState.orientation);
  const cx = scaleX(latticeState.relDensity);
  const cyE = scaleYE(current.EStar);
  svg.appendChild(svgEl('circle', { cx, cy: cyE, r: 6, fill: '#fff', stroke: archColors[latticeState.archId], 'stroke-width': 3 }));

  // Legend
  let lx = margin.left + 10;
  const ly = margin.top + 10;
  for (const archId of Object.keys(ARCHITECTURES)) {
    const color = archColors[archId];
    svg.appendChild(svgEl('line', { x1: lx, y1: ly, x2: lx + 20, y2: ly, stroke: color, 'stroke-width': 2 }));
    const label = svgEl('text', { x: lx + 25, y: ly + 4, class: 'chart-label' });
    label.textContent = ARCHITECTURES[archId].name.split('(')[0].trim();
    svg.appendChild(label);
    lx += 180;
  }
}

function renderLatticeResults(mat) {
  const container = document.getElementById('lattice-results');
  const a = analyzeLattice(mat, latticeState.relDensity, latticeState.archId, latticeState.orientation);
  const arch = ARCHITECTURES[latticeState.archId];

  // Embodied CO2 per kg of lattice material (same base material CO2 per kg of solid)
  const co2PerKg = mat.co2;

  container.innerHTML = `
    <h3>Results: ${arch.name}</h3>
    <div class="result-row"><span class="result-label">Relative Density</span><span class="result-value">${a.relDensity.toFixed(3)}</span></div>
    <div class="result-row"><span class="result-label">Effective Density rho*</span><span class="result-value">${a.rhoStar.toFixed(1)} kg/m^3</span></div>
    <div class="result-row"><span class="result-label">Effective Modulus E*</span><span class="result-value">${a.EStar.toFixed(4)} GPa</span></div>
    <div class="result-row"><span class="result-label">Effective Strength sigma*</span><span class="result-value">${a.sigmaStar.toFixed(3)} MPa</span></div>
    <div class="result-row"><span class="result-label">Buckling Stress sigma_el*</span><span class="result-value">${a.sigmaElStar.toFixed(3)} MPa</span></div>
    <div class="result-row"><span class="result-label">Scaled Fracture Toughness K_IC*</span><span class="result-value">${a.KICStar != null ? a.KICStar.toFixed(3) + ' MPa m^0.5' : 'N/A'}</span></div>
    <div class="result-row"><span class="result-label">Energy Absorption (crush)</span><span class="result-value">${a.energyAbsorption.toFixed(4)} kJ/kg</span></div>
    <div class="result-row"><span class="result-label">Specific Modulus E*/rho*</span><span class="result-value">${a.specificModulus.toExponential(3)}</span></div>
    <div class="result-row"><span class="result-label">Specific Strength sigma*/rho*</span><span class="result-value">${a.specificStrength.toExponential(3)}</span></div>
    <div class="result-row"><span class="result-label">Embodied CO2 (material)</span><span class="result-value">${co2PerKg} kg CO2/kg</span></div>
    <div class="result-row"><span class="result-label">Scaling Exponents</span><span class="result-value">n=${arch.n}, m=${arch.m}</span></div>
    <div class="result-row"><span class="result-label">Orientation</span><span class="result-value">${ANISOTROPY[latticeState.orientation].label}</span></div>
  `;
}

// ---------------------------------------------------------------------------
// Composite Halpin-Tsai Lab
// ---------------------------------------------------------------------------

const compState = {
  Em: 3.5,
  Ef: 230,
  Vf: 0.50,
  aspectRatio: 50,
};

function initCompositeTab() {
  document.getElementById('comp-em').addEventListener('input', (e) => { compState.Em = parseFloat(e.target.value) || 0.01; renderComposite(); });
  document.getElementById('comp-ef').addEventListener('input', (e) => { compState.Ef = parseFloat(e.target.value) || 1; renderComposite(); });
  document.getElementById('comp-vf').addEventListener('input', (e) => {
    compState.Vf = parseFloat(e.target.value);
    document.getElementById('comp-vf-val').textContent = compState.Vf.toFixed(2);
    renderComposite();
  });
  document.getElementById('comp-ar').addEventListener('input', (e) => { compState.aspectRatio = parseFloat(e.target.value) || 1; renderComposite(); });

  document.getElementById('comp-export-csv').addEventListener('click', () => {
    const csv = exportCompositeCSV(compState.Em, compState.Ef, compState.aspectRatio, 30);
    downloadFile(csv, 'halpin-tsai-curves.csv', 'text/csv');
  });

  renderComposite();
}

function renderComposite() {
  renderCompositeChart();
  renderCompositeResults();
}

function renderCompositeChart() {
  const svg = document.getElementById('comp-chart');
  clearSvg(svg);

  const W = 800, H = 600;
  const margin = { top: 40, right: 30, bottom: 60, left: 80 };
  const plotW = W - margin.left - margin.right;
  const plotH = H - margin.top - margin.bottom;

  const data = compositeCurves(compState.Em, compState.Ef, compState.aspectRatio, 50);
  const eMax = Math.max(compState.Ef, ...data.map(d => d.E1)) * 1.05;

  const scaleX = (vf) => margin.left + vf * plotW;
  const scaleY = (v) => margin.top + plotH - (v / eMax) * plotH;

  // Grid
  for (let i = 0; i <= 5; i++) {
    const x = margin.left + (i / 5) * plotW;
    svg.appendChild(svgEl('line', { x1: x, y1: margin.top, x2: x, y2: margin.top + plotH, class: 'chart-grid' }));
    const label = svgEl('text', { x, y: margin.top + plotH + 20, 'text-anchor': 'middle', class: 'chart-label' });
    label.textContent = (i / 5).toFixed(1);
    svg.appendChild(label);
  }
  for (let i = 0; i <= 5; i++) {
    const y = margin.top + (i / 5) * plotH;
    svg.appendChild(svgEl('line', { x1: margin.left, y1: y, x2: margin.left + plotW, y2: y, class: 'chart-grid' }));
    const label = svgEl('text', { x: margin.left - 10, y: y + 4, 'text-anchor': 'end', class: 'chart-label' });
    label.textContent = ((1 - i / 5) * eMax).toFixed(0);
    svg.appendChild(label);
  }

  // Axes
  svg.appendChild(svgEl('line', { x1: margin.left, y1: margin.top, x2: margin.left, y2: margin.top + plotH, class: 'chart-axis' }));
  svg.appendChild(svgEl('line', { x1: margin.left, y1: margin.top + plotH, x2: margin.left + plotW, y2: margin.top + plotH, class: 'chart-axis' }));

  const xLabel = svgEl('text', { x: margin.left + plotW / 2, y: H - 15, 'text-anchor': 'middle', class: 'chart-title' });
  xLabel.textContent = 'Fiber Volume Fraction V_f';
  svg.appendChild(xLabel);

  const yLabel = svgEl('text', { x: 20, y: margin.top + plotH / 2, 'text-anchor': 'middle', class: 'chart-title', transform: `rotate(-90, 20, ${margin.top + plotH / 2})` });
  yLabel.textContent = 'Modulus (GPa)';
  svg.appendChild(yLabel);

  // Curves
  const curves = [
    { key: 'E1', color: '#e94560', label: 'E_1 (Halpin-Tsai Longitudinal)', dash: '' },
    { key: 'E2', color: '#58a6ff', label: 'E_2 (Halpin-Tsai Transverse)', dash: '' },
    { key: 'EVoigt', color: '#3fb950', label: 'Voigt Upper Bound', dash: '6,3' },
    { key: 'EReuss', color: '#d29922', label: 'Reuss Lower Bound', dash: '6,3' },
  ];

  for (const c of curves) {
    const path = data.map((d, i) => `${i === 0 ? 'M' : 'L'}${scaleX(d.Vf).toFixed(1)},${scaleY(d[c.key]).toFixed(1)}`).join(' ');
    svg.appendChild(svgEl('path', { d: path, class: 'chart-line', stroke: c.color, 'stroke-dasharray': c.dash }));
  }

  // Current Vf marker
  const current = analyzeComposite(compState.Em, compState.Ef, compState.Vf, compState.aspectRatio);
  const cx = scaleX(compState.Vf);
  svg.appendChild(svgEl('circle', { cx, cy: scaleY(current.E1), r: 6, fill: '#fff', stroke: '#e94560', 'stroke-width': 3 }));
  svg.appendChild(svgEl('circle', { cx, cy: scaleY(current.E2), r: 6, fill: '#fff', stroke: '#58a6ff', 'stroke-width': 3 }));

  // Legend (wraps to second row to avoid overlap)
  let lx = margin.left + 10;
  let ly = margin.top + 10;
  const legendItemWidth = 200;
  const legendRowHeight = 20;
  for (const c of curves) {
    if (lx + legendItemWidth > margin.left + plotW) {
      lx = margin.left + 10;
      ly += legendRowHeight;
    }
    svg.appendChild(svgEl('line', { x1: lx, y1: ly, x2: lx + 20, y2: ly, stroke: c.color, 'stroke-width': 2, 'stroke-dasharray': c.dash }));
    const label = svgEl('text', { x: lx + 25, y: ly + 4, class: 'chart-label' });
    label.textContent = c.label;
    svg.appendChild(label);
    lx += legendItemWidth;
  }
}

function renderCompositeResults() {
  const container = document.getElementById('comp-results');
  const c = analyzeComposite(compState.Em, compState.Ef, compState.Vf, compState.aspectRatio);

  container.innerHTML = `
    <h3>Halpin-Tsai Results</h3>
    <div class="result-row"><span class="result-label">E_1 (Longitudinal)</span><span class="result-value">${c.E1.toFixed(3)} GPa</span></div>
    <div class="result-row"><span class="result-label">E_2 (Transverse)</span><span class="result-value">${c.E2.toFixed(3)} GPa</span></div>
    <div class="result-row"><span class="result-label">E_iso (Quasi-Isotropic)</span><span class="result-value">${c.EIso.toFixed(3)} GPa</span></div>
    <div class="result-row"><span class="result-label">Voigt Upper Bound</span><span class="result-value">${c.EVoigt.toFixed(3)} GPa</span></div>
    <div class="result-row"><span class="result-label">Reuss Lower Bound</span><span class="result-value">${c.EReuss.toFixed(3)} GPa</span></div>
    <div class="result-row"><span class="result-label">Bounds Check</span><span class="result-value ${c.boundsOk ? 'pass' : 'fail'}">${c.boundsOk ? 'PASS: Reuss <= HT <= Voigt' : 'FAIL'}</span></div>
    <div class="result-row"><span class="result-label">Reinforcement Efficiency</span><span class="result-value">${(c.reinforcementEfficiency * 100).toFixed(1)}%</span></div>
  `;
}

// ---------------------------------------------------------------------------
// Stress & Fracture Check
// ---------------------------------------------------------------------------

const stressState = {
  loadCase: 'cantilever',
  L: 100, b: 20, h: 10, F: 100,
  E: 3.5, sigmaY: 50, rho: 1240,
  K_IC: 1.0, crackLength: 1.0,
  bucklingStress: null,
};

function initStressTab() {
  // Populate presets
  const presetSel = document.getElementById('stress-preset');
  for (const p of PRESETS) {
    const opt = document.createElement('option');
    opt.value = p.id;
    opt.textContent = p.name;
    presetSel.appendChild(opt);
  }

  presetSel.addEventListener('change', () => {
    if (presetSel.value) loadPreset(presetSel.value);
  });

  document.getElementById('stress-case').addEventListener('change', (e) => { stressState.loadCase = e.target.value; renderStress(); });

  const inputs = ['L', 'b', 'h', 'F', 'E', 'sy', 'rho', 'kic', 'crack'];
  const stateKeys = { L: 'L', b: 'b', h: 'h', F: 'F', E: 'E', sy: 'sigmaY', rho: 'rho', kic: 'K_IC', crack: 'crackLength' };
  for (const id of inputs) {
    document.getElementById(`stress-${id}`).addEventListener('input', (e) => {
      stressState[stateKeys[id]] = parseFloat(e.target.value) || 0;
      presetSel.value = '';
      renderStress();
    });
  }

  renderStress();
}

function loadPreset(presetId) {
  const preset = getPreset(presetId);
  if (!preset) return;
  const mat = getMaterial(preset.material);
  const lattice = analyzeLattice(mat, preset.relDensity, preset.architecture, preset.orientation);

  stressState.loadCase = preset.loadCase;
  stressState.L = preset.geometry.L;
  stressState.b = preset.geometry.b;
  stressState.h = preset.geometry.h;
  stressState.F = preset.geometry.F;
  stressState.E = lattice.EStar;
  stressState.sigmaY = lattice.sigmaStar;
  stressState.rho = lattice.rhoStar;
  stressState.K_IC = lattice.KICStar != null ? lattice.KICStar : mat.K_IC;
  stressState.bucklingStress = lattice.sigmaElStar;

  // Update UI
  document.getElementById('stress-case').value = preset.loadCase;
  document.getElementById('stress-L').value = preset.geometry.L;
  document.getElementById('stress-b').value = preset.geometry.b;
  document.getElementById('stress-h').value = preset.geometry.h;
  document.getElementById('stress-F').value = preset.geometry.F;
  document.getElementById('stress-E').value = lattice.EStar.toFixed(6);
  document.getElementById('stress-sy').value = lattice.sigmaStar.toFixed(4);
  document.getElementById('stress-rho').value = lattice.rhoStar.toFixed(1);
  document.getElementById('stress-kic').value = stressState.K_IC.toFixed(4);

  renderStress();
}

function renderStress() {
  renderStressChart();
  renderStressResults();
}

function getStressParams() {
  return {
    L: stressState.L, b: stressState.b, h: stressState.h, F: stressState.F,
    E: stressState.E, sigmaY: stressState.sigmaY, rho: stressState.rho,
    bucklingStress: stressState.bucklingStress,
    K_IC: stressState.K_IC,
    crackLength: stressState.crackLength,
  };
}

function renderStressChart() {
  const svg = document.getElementById('stress-chart');
  clearSvg(svg);

  const W = 800, H = 600;
  const margin = { top: 40, right: 30, bottom: 60, left: 80 };
  const plotW = W - margin.left - margin.right;
  const plotH = H - margin.top - margin.bottom;

  let params;
  try {
    params = getStressParams();
    if (params.L <= 0 || params.b <= 0 || params.h <= 0 || params.E <= 0 || params.sigmaY <= 0 || params.rho <= 0) return;
  } catch { return; }

  const profile = stressProfile(params, stressState.loadCase, 40);
  const maxVm = Math.max(...profile.map(p => p.sigmaVm), 0.001);

  // Draw beam cross-section with stress heatmap
  const beamX = margin.left + 50;
  const beamW = 120;
  const beamTop = margin.top + 40;
  const beamH = plotH - 80;

  // Heatmap rectangles
  for (let i = 0; i < profile.length - 1; i++) {
    const p = profile[i];
    const yFrac = (p.y + params.h / 2) / params.h; // 0 at bottom, 1 at top
    const rectY = beamTop + beamH - yFrac * beamH;
    const rectH = beamH / (profile.length - 1) + 1;
    const intensity = p.sigmaVm / maxVm;
    // Color gradient: blue (low) -> yellow -> red (high)
    const color = stressColor(intensity);
    svg.appendChild(svgEl('rect', {
      x: beamX, y: rectY - rectH, width: beamW, height: rectH,
      fill: color, stroke: 'none',
    }));
  }

  // Beam outline
  svg.appendChild(svgEl('rect', {
    x: beamX, y: beamTop, width: beamW, height: beamH,
    fill: 'none', stroke: 'var(--text-primary)', 'stroke-width': 2,
  }));

  // Neutral axis
  const naY = beamTop + beamH / 2;
  svg.appendChild(svgEl('line', {
    x1: beamX - 10, y1: naY, x2: beamX + beamW + 10, y2: naY,
    stroke: 'var(--text-muted)', 'stroke-width': 1, 'stroke-dasharray': '4,4',
  }));
  const naLabel = svgEl('text', { x: beamX + beamW + 15, y: naY + 4, class: 'chart-label' });
  naLabel.textContent = 'Neutral Axis';
  svg.appendChild(naLabel);

  // Stress profile curve (sigma_vm vs y)
  const curveX = beamX + beamW + 80;
  const curveW = plotW - beamW - 180;
  const scaleCurveX = (vm) => curveX + (vm / maxVm) * curveW;
  const scaleCurveY = (y) => beamTop + beamH - ((y + params.h / 2) / params.h) * beamH;

  // Axes for curve
  svg.appendChild(svgEl('line', { x1: curveX, y1: beamTop, x2: curveX, y2: beamTop + beamH, class: 'chart-axis' }));
  svg.appendChild(svgEl('line', { x1: curveX, y1: beamTop + beamH, x2: curveX + curveW, y2: beamTop + beamH, class: 'chart-axis' }));

  const path = profile.map((p, i) => `${i === 0 ? 'M' : 'L'}${scaleCurveX(p.sigmaVm).toFixed(1)},${scaleCurveY(p.y).toFixed(1)}`).join(' ');
  svg.appendChild(svgEl('path', { d: path, class: 'chart-line', stroke: '#e94560' }));

  // Labels
  const title = svgEl('text', { x: margin.left + plotW / 2, y: 25, 'text-anchor': 'middle', class: 'chart-title' });
  title.textContent = `Von Mises Stress Distribution - ${stressState.loadCase === 'cantilever' ? 'Cantilever' : '3-Point Bend'}`;
  svg.appendChild(title);

  const xl = svgEl('text', { x: curveX + curveW / 2, y: beamTop + beamH + 30, 'text-anchor': 'middle', class: 'chart-label' });
  xl.textContent = 'sigma_vm (MPa)';
  svg.appendChild(xl);

  const yl = svgEl('text', { x: beamX - 30, y: beamTop + beamH / 2, 'text-anchor': 'middle', class: 'chart-label', transform: `rotate(-90, ${beamX - 30}, ${beamTop + beamH / 2})` });
  yl.textContent = 'Cross-section height (mm)';
  svg.appendChild(yl);

  // Color legend
  const legX = margin.left + plotW - 120;
  const legY = margin.top + 20;
  for (let i = 0; i <= 10; i++) {
    svg.appendChild(svgEl('rect', {
      x: legX, y: legY + i * 12, width: 20, height: 12,
      fill: stressColor(1 - i / 10),
    }));
  }
  const legLabel = svgEl('text', { x: legX + 25, y: legY + 6, class: 'chart-label' });
  legLabel.textContent = 'High';
  svg.appendChild(legLabel);
  const legLabel2 = svgEl('text', { x: legX + 25, y: legY + 126, class: 'chart-label' });
  legLabel2.textContent = 'Low';
  svg.appendChild(legLabel2);
}

function stressColor(intensity) {
  // Blue -> Cyan -> Green -> Yellow -> Red
  const stops = [
    [0.0, [88, 166, 255]],
    [0.25, [63, 185, 80]],
    [0.5, [210, 153, 34]],
    [0.75, [233, 69, 96]],
    [1.0, [248, 81, 73]],
  ];
  const t = Math.max(0, Math.min(1, intensity));
  for (let i = 0; i < stops.length - 1; i++) {
    if (t >= stops[i][0] && t <= stops[i + 1][0]) {
      const local = (t - stops[i][0]) / (stops[i + 1][0] - stops[i][0]);
      const r = Math.round(stops[i][1][0] + local * (stops[i + 1][1][0] - stops[i][1][0]));
      const g = Math.round(stops[i][1][1] + local * (stops[i + 1][1][1] - stops[i][1][1]));
      const b = Math.round(stops[i][1][2] + local * (stops[i + 1][1][2] - stops[i][1][2]));
      return `rgb(${r},${g},${b})`;
    }
  }
  return 'rgb(248,81,73)';
}

function renderStressResults() {
  const container = document.getElementById('stress-results');
  let analysis;
  try {
    const params = getStressParams();
    analysis = stressState.loadCase === 'cantilever'
      ? analyzeCantilever(params)
      : analyzeThreePointBend(params);
  } catch (e) {
    container.innerHTML = `<p style="color:var(--danger)">Error: ${e.message}</p>`;
    return;
  }

  const deflection = stressState.loadCase === 'cantilever' ? analysis.deltaTip : analysis.deltaMid;
  const deflectionKey = stressState.loadCase === 'cantilever' ? 'Tip Deflection' : 'Midspan Deflection';

  // Find current material for CO2 lookup (match by density + modulus if possible)
  const matchedMat = MATERIALS.find(m =>
    Math.abs(m.rho - stressState.rho) < 1 ||
    (Math.abs(m.E - stressState.E) < 0.01 && Math.abs(m.sigma_y - stressState.sigmaY) < 0.01)
  );
  const co2PerKg = matchedMat ? matchedMat.co2 : null;
  const embodiedCO2 = co2PerKg != null ? analysis.mass_kg * co2PerKg : null;

  const failureModeText = analysis.failureModes.length > 0
    ? analysis.failureModes.join(', ')
    : 'none';

  container.innerHTML = `
    <h3>Stress Analysis: ${stressState.loadCase === 'cantilever' ? 'Cantilever' : '3-Point Bend'}</h3>
    <div class="result-row"><span class="result-label">Max Bending Stress</span><span class="result-value">${analysis.sigmaBend.toFixed(3)} MPa</span></div>
    <div class="result-row"><span class="result-label">Max Shear Stress</span><span class="result-value">${analysis.tauMax.toFixed(3)} MPa</span></div>
    <div class="result-row"><span class="result-label">Von Mises (max)</span><span class="result-value">${analysis.sigmaVmMax.toFixed(3)} MPa</span></div>
    <div class="result-row"><span class="result-label">${deflectionKey}</span><span class="result-value">${deflection.toFixed(4)} mm (limit: ${analysis.deflectionLimit.toFixed(2)} mm)</span></div>
    <div class="result-row"><span class="result-label">Part Mass</span><span class="result-value">${analysis.mass_g.toFixed(2)} g</span></div>
    ${embodiedCO2 != null ? `<div class="result-row"><span class="result-label">Embodied CO2 (part)</span><span class="result-value">${embodiedCO2.toFixed(4)} kg CO2</span></div>` : ''}
    <div class="result-row"><span class="result-label">Safety Factor (Yield)</span><span class="result-value ${analysis.yieldPass ? 'pass' : 'fail'}">${analysis.safetyFactor.toFixed(3)} ${analysis.yieldPass ? 'PASS' : 'FAIL'}</span></div>
    ${analysis.bucklingStress != null ? `<div class="result-row"><span class="result-label">Buckling Check</span><span class="result-value ${analysis.bucklingPass ? 'pass' : 'fail'}">${analysis.sigmaVmMax.toFixed(3)} vs ${analysis.bucklingStress.toFixed(3)} MPa ${analysis.bucklingPass ? 'PASS' : 'FAIL'}</span></div>` : ''}
    ${analysis.fractureSF != null ? `<div class="result-row"><span class="result-label">Safety Factor (Fracture)</span><span class="result-value ${analysis.fracturePass ? 'pass' : 'fail'}">${analysis.fractureSF.toFixed(3)} ${analysis.fracturePass ? 'PASS' : 'FAIL'}</span></div>` : ''}
    <div class="result-row"><span class="result-label">Deflection Check</span><span class="result-value ${analysis.deflectionPass ? 'pass' : 'fail'}">${analysis.deflectionPass ? 'PASS' : 'FAIL'}</span></div>
    <div class="result-row"><span class="result-label">Overall Verdict</span><span class="result-value"><span class="pass-badge ${analysis.overallPass ? 'pass' : 'fail'}">${analysis.overallPass ? 'PASS' : 'FAIL'}</span></span></div>
    <div class="result-row"><span class="result-label">Failure Modes</span><span class="result-value">${failureModeText}</span></div>
  `;
}

// ---------------------------------------------------------------------------
// Guided Demo
// ---------------------------------------------------------------------------

function initDemo() {
  document.getElementById('demo-btn').addEventListener('click', () => {
    const tabs = ['ashby', 'lattice', 'composite', 'stress'];
    const tabIndex = tabs.findIndex(t => document.getElementById(`tab-${t}`).classList.contains('active'));
    const nextIndex = (tabIndex + 1) % tabs.length;
    document.querySelector(`[data-tab="${tabs[nextIndex]}"]`).click();

    // Cycle through presets on stress tab
    if (tabs[nextIndex] === 'stress') {
      const presetSel = document.getElementById('stress-preset');
      const currentIdx = PRESETS.findIndex(p => p.id === presetSel.value);
      const nextPreset = PRESETS[(currentIdx + 1) % PRESETS.length];
      presetSel.value = nextPreset.id;
      loadPreset(nextPreset.id);
    }
  });
}

// ---------------------------------------------------------------------------
// Render All (on theme change)
// ---------------------------------------------------------------------------

function renderAll() {
  renderAshbyChart();
  renderLattice();
  renderComposite();
  renderStress();
}

// ---------------------------------------------------------------------------
// Init
// ---------------------------------------------------------------------------

function init() {
  initTheme();
  initTabs();
  initAshbyTab();
  initLatticeTab();
  initCompositeTab();
  initStressTab();
  initDemo();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
