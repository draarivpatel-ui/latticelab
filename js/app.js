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
import {
  ashbyTakeaway, latticeTakeaway, compositeTakeaway, stressTakeaway,
} from '../src/engine/takeaway.js';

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
      if (!isDemoProgrammaticTabSwitch) {
        clearDemoTimers();
        const toast = document.getElementById('demo-toast');
        if (toast) toast.classList.add('hidden');
      }
      buttons.forEach(b => { b.classList.remove('active'); b.setAttribute('aria-selected', 'false'); });
      btn.classList.add('active');
      btn.setAttribute('aria-selected', 'true');
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
      document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
      renderVerdictBanner();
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
// Live Verdict Banner
// ---------------------------------------------------------------------------

function renderVerdictBanner() {
  const banner = document.getElementById('verdict-banner');
  const textEl = document.getElementById('verdict-text');
  if (!banner || !textEl) return;

  const activeBtn = document.querySelector('.tab-btn.active');
  const tab = activeBtn ? activeBtn.dataset.tab : 'ashby';

  let result;
  try {
    if (tab === 'lattice') {
      result = latticeTakeaway({
        material: getMaterial(latticeState.materialId),
        relDensity: latticeState.relDensity,
        archId: latticeState.archId,
        orientation: latticeState.orientation,
      });
    } else if (tab === 'composite') {
      result = compositeTakeaway({
        Em: compState.Em,
        Ef: compState.Ef,
        Vf: compState.Vf,
        aspectRatio: compState.aspectRatio,
      });
    } else if (tab === 'stress') {
      const params = getStressParams();
      const analysis = stressState.loadCase === 'cantilever'
        ? analyzeCantilever(params)
        : analyzeThreePointBend(params);
      result = stressTakeaway(analysis);
    } else {
      result = ashbyTakeaway({
        index: ashbyState.index,
        families: ashbyState.families,
        ecoMode: ashbyState.ecoMode,
        xAxis: ashbyState.xAxis,
        yAxis: ashbyState.yAxis,
      });
    }
  } catch (e) {
    result = { ok: false, status: 'warn', text: 'Adjust the inputs to see a live verdict.' };
  }

  textEl.textContent = result.text;
  banner.dataset.status = String(result.status || (result.ok ? 'info' : 'warn')).toLowerCase();
}

// ---------------------------------------------------------------------------
// Ashby Chart Explorer
// ---------------------------------------------------------------------------

const ashbyState = {
  xAxis: 'rho',
  yAxis: 'E',
  index: 'E^0.5/rho',
  families: new Set(['polymer', 'metal', 'composite', 'ceramic', 'metamaterial']),
  showPareto: true,
  ecoMode: false,
};

function initAshbyTab() {
  const xSel = document.getElementById('ashby-x-axis');
  const ySel = document.getElementById('ashby-y-axis');
  const idxSel = document.getElementById('ashby-index');
  const famContainer = document.getElementById('ashby-family-filters');
  const paretoToggle = document.getElementById('ashby-pareto-toggle');
  const ecoToggle = document.getElementById('ashby-eco-toggle');

  // Sync initial controls with default state (first-10-seconds Ashby UX)
  xSel.value = ashbyState.xAxis;
  ySel.value = ashbyState.yAxis;
  idxSel.value = ashbyState.index;
  paretoToggle.checked = ashbyState.showPareto;

  xSel.addEventListener('change', () => { ashbyState.xAxis = xSel.value; renderAshbyChart(); });
  ySel.addEventListener('change', () => { ashbyState.yAxis = ySel.value; renderAshbyChart(); });
  idxSel.addEventListener('change', () => {
    ashbyState.index = idxSel.value;
    if (ashbyState.index) {
      const def = PERFORMANCE_INDICES.find(d => d.id === ashbyState.index);
      if (def) {
        if (def.axis === 'sigma_y' && ashbyState.yAxis !== 'sigma_y') {
          ashbyState.yAxis = 'sigma_y';
          ySel.value = 'sigma_y';
        } else if (def.axis === 'E' && ashbyState.yAxis !== 'E') {
          ashbyState.yAxis = 'E';
          ySel.value = 'E';
        }
        if (ashbyState.xAxis !== 'rho') {
          ashbyState.xAxis = 'rho';
          xSel.value = 'rho';
        }
      }
    }
    renderAshbyChart();
    renderAshbyRanking();
  });

  famContainer.addEventListener('change', (e) => {
    if (e.target.type === 'checkbox') {
      if (e.target.checked) ashbyState.families.add(e.target.value);
      else ashbyState.families.delete(e.target.value);
      renderAshbyChart();
      renderAshbyRanking();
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
  renderVerdictBanner();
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
      const allVals = filtered.map(m => performanceIndex(m, ashbyState.index)).filter(v => v > 0 && isFinite(v));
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

  // Pareto frontier overlay (computed on active family subset)
  const paretoIds = new Set();
  if (ashbyState.showPareto) {
    const minimizeX = ashbyState.xAxis === 'rho' || ashbyState.xAxis === 'co2' || ashbyState.xAxis === 'cost';
    const minimizeY = ashbyState.yAxis === 'rho' || ashbyState.yAxis === 'co2' || ashbyState.yAxis === 'cost';
    const frontFiltered = paretoFrontier(ashbyState.xAxis, ashbyState.yAxis, minimizeX, minimizeY, filtered);
    for (const p of frontFiltered) paretoIds.add(p.material.id);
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
    }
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

  // Material bubbles + collision-free labels
  const tooltip = document.getElementById('ashby-tooltip');
  const labelCandidates = [];
  for (const m of filtered) {
    const xv = m[ashbyState.xAxis];
    const yv = m[ashbyState.yAxis];
    if (xv <= 0 || yv <= 0) continue;
    const cx = scaleX(xv);
    const cy = scaleY(yv);
    // Bubble size proportional to log of strength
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

    if (r > 9.5 || paretoIds.has(m.id)) {
      labelCandidates.push({ m, cx, cy, r, isPareto: paretoIds.has(m.id) });
    }
  }

  // Legend
  const legendY = margin.top + 10;
  let legendX = margin.left + 10;
  const activeFams = ['polymer', 'metal', 'composite', 'ceramic', 'metamaterial'].filter(f => ashbyState.families.has(f));
  for (const fam of activeFams) {
    const color = getCssVar(FAMILY_COLORS[fam].replace('var(', '').replace(')', ''));
    svg.appendChild(svgEl('circle', { cx: legendX, cy: legendY, r: 5, fill: color || '#888' }));
    const label = svgEl('text', { x: legendX + 10, y: legendY + 4, class: 'chart-label' });
    label.textContent = fam;
    svg.appendChild(label);
    legendX += 90;
  }

  // Place non-overlapping material labels (prioritize Pareto points, then larger bubbles)
  const placedBoxes = [
    { x1: margin.left, y1: margin.top - 2, x2: margin.left + activeFams.length * 90 + 20, y2: legendY + 14 },
  ];
  labelCandidates.sort((a, b) => (b.isPareto - a.isPareto) || (b.r - a.r));
  for (const cand of labelCandidates) {
    const textW = cand.m.name.length * 6.4;
    const textH = 13;
    const offsets = [
      { x: cand.cx, y: cand.cy - cand.r - 5, anchor: 'middle', bx1: cand.cx - textW / 2, by1: cand.cy - cand.r - 5 - textH },
      { x: cand.cx, y: cand.cy + cand.r + 13, anchor: 'middle', bx1: cand.cx - textW / 2, by1: cand.cy + cand.r + 13 - textH },
      { x: cand.cx + cand.r + 5, y: cand.cy + 4, anchor: 'start', bx1: cand.cx + cand.r + 5, by1: cand.cy + 4 - textH },
      { x: cand.cx - cand.r - 5, y: cand.cy + 4, anchor: 'end', bx1: cand.cx - cand.r - 5 - textW, by1: cand.cy + 4 - textH },
    ];
    for (const pos of offsets) {
      const box = { x1: pos.bx1 - 2, y1: pos.by1 - 2, x2: pos.bx1 + textW + 2, y2: pos.by1 + textH + 2 };
      const inBounds = box.x1 >= margin.left + 2 && box.x2 <= margin.left + plotW - 2 &&
                       box.y1 >= margin.top + 2 && box.y2 <= margin.top + plotH - 2;
      if (!inBounds) continue;
      const overlaps = placedBoxes.some(b => !(box.x2 < b.x1 || box.x1 > b.x2 || box.y2 < b.y1 || box.y1 > b.y2));
      if (!overlaps) {
        const label = svgEl('text', { x: pos.x, y: pos.y, 'text-anchor': pos.anchor, class: 'chart-label' });
        label.textContent = cand.m.name;
        svg.appendChild(label);
        placedBoxes.push(box);
        break;
      }
    }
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
  tooltip.classList.remove('hidden');

  const tipW = tooltip.offsetWidth || 220;
  const tipH = tooltip.offsetHeight || 160;
  let left = rect.left - panelRect.left + 15;
  let top = rect.top - panelRect.top - 10;

  const viewportRightLimit = window.innerWidth - panelRect.left - tipW - 8;
  const panelRightLimit = panelRect.width - tipW - 8;
  const maxLeft = Math.max(8, Math.min(panelRightLimit, viewportRightLimit));
  if (left > maxLeft) {
    left = rect.left - panelRect.left - tipW - 15;
  }
  left = Math.max(8, Math.min(left, maxLeft));

  const maxTop = Math.max(8, panelRect.height - tipH - 8);
  top = Math.max(8, Math.min(top, maxTop));

  tooltip.style.left = `${left}px`;
  tooltip.style.top = `${top}px`;
}

function renderAshbyRanking() {
  renderVerdictBanner();
  const container = document.getElementById('ashby-ranking-list');
  const title = document.getElementById('ashby-ranking-title');
  container.innerHTML = '';

  const filtered = MATERIALS.filter(m => ashbyState.families.has(m.family));
  if (filtered.length === 0) {
    title.textContent = ashbyState.ecoMode ? 'Low-Carbon Eco Ranking' : 'Ranking';
    container.innerHTML = '<p style="color:var(--text-muted);font-size:0.85rem;">Select at least one material family.</p>';
    return;
  }

  if (ashbyState.ecoMode) {
    title.textContent = 'Low-Carbon Eco Ranking';
    const ranked = ecoRank(filtered);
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

  if (!ashbyState.index) {
    title.textContent = 'Ranking';
    container.innerHTML = '<p style="color:var(--text-muted);font-size:0.85rem;">Select a performance index to see rankings.</p>';
    return;
  }
  const idxDef = PERFORMANCE_INDICES.find(d => d.id === ashbyState.index);
  const unit = idxDef ? idxDef.unit : '';
  title.textContent = idxDef ? `Ranking: ${idxDef.label} (${idxDef.formula})` : 'Ranking';
  const ranked = rankByIndex(ashbyState.index, filtered);
  const top10 = ranked.slice(0, 10);
  for (let i = 0; i < top10.length; i++) {
    const r = top10[i];
    const div = document.createElement('div');
    div.className = 'ranking-item';
    div.innerHTML = `
      <span class="ranking-rank">${i + 1}</span>
      <span class="ranking-name">${r.material.name}</span>
      <span class="ranking-value">${r.value.toExponential(3)} ${unit}</span>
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
  stressState.co2PerKg = mat.co2;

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
  renderVerdictBanner();
  const mat = getMaterial(latticeState.materialId);
  if (!mat) return;

  renderLatticeChart(mat);
  renderLatticeResults(mat);
}

function renderLatticeChart(mat) {
  const svg = document.getElementById('lattice-chart');
  clearSvg(svg);

  const W = 800, H = 600;
  const margin = { top: 44, right: 86, bottom: 60, left: 80 };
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
    const labelR = svgEl('text', { x: margin.left + plotW + 8, y: y + 4, 'text-anchor': 'start', class: 'chart-label' });
    labelR.textContent = sVal.toFixed(sVal >= 100 ? 0 : sVal >= 10 ? 1 : 2);
    svg.appendChild(labelR);
  }

  // Axes (left Y, bottom X, and right Y)
  svg.appendChild(svgEl('line', { x1: margin.left, y1: margin.top, x2: margin.left, y2: margin.top + plotH, class: 'chart-axis' }));
  svg.appendChild(svgEl('line', { x1: margin.left, y1: margin.top + plotH, x2: margin.left + plotW, y2: margin.top + plotH, class: 'chart-axis' }));
  svg.appendChild(svgEl('line', { x1: margin.left + plotW, y1: margin.top, x2: margin.left + plotW, y2: margin.top + plotH, class: 'chart-axis' }));

  // Axis labels (both Y-axis titles centered at plotH / 2)
  const xLabel = svgEl('text', { x: margin.left + plotW / 2, y: H - 15, 'text-anchor': 'middle', class: 'chart-title' });
  xLabel.textContent = 'Relative Density (rho*/rho_s)';
  svg.appendChild(xLabel);

  const yMid = margin.top + plotH / 2;
  const yLabelL = svgEl('text', { x: 22, y: yMid, 'text-anchor': 'middle', class: 'chart-title', transform: `rotate(-90, 22, ${yMid})` });
  yLabelL.textContent = 'E* (GPa)';
  svg.appendChild(yLabelL);

  const yLabelR = svgEl('text', { x: W - 18, y: yMid, 'text-anchor': 'middle', class: 'chart-title', transform: `rotate(90, ${W - 18}, ${yMid})` });
  yLabelR.textContent = 'sigma* (MPa)';
  svg.appendChild(yLabelR);

  // Draw curves
  const archColors = { bending: '#58a6ff', stretching: '#3fb950', gyroid: '#e94560' };
  for (const archId of Object.keys(curves)) {
    const data = curves[archId];
    const color = archColors[archId] || '#888';

    // E* curve (solid)
    const ePath = data.map((d, i) => `${i === 0 ? 'M' : 'L'}${scaleX(d.relDensity).toFixed(1)},${scaleYE(d.EStar).toFixed(1)}`).join(' ');
    svg.appendChild(svgEl('path', { d: ePath, class: 'chart-line', stroke: color }));

    // sigma* curve (dashed)
    const sPath = data.map((d, i) => `${i === 0 ? 'M' : 'L'}${scaleX(d.relDensity).toFixed(1)},${scaleYS(d.sigmaStar).toFixed(1)}`).join(' ');
    svg.appendChild(svgEl('path', { d: sPath, class: 'chart-line', stroke: color, 'stroke-dasharray': '5,3', opacity: '0.65' }));
  }

  // Current point markers (E* and sigma*)
  const current = analyzeLattice(mat, latticeState.relDensity, latticeState.archId, latticeState.orientation);
  const cx = scaleX(latticeState.relDensity);
  svg.appendChild(svgEl('circle', { cx, cy: scaleYE(current.EStar), r: 6, fill: '#fff', stroke: archColors[latticeState.archId], 'stroke-width': 3 }));
  svg.appendChild(svgEl('circle', { cx, cy: scaleYS(current.sigmaStar), r: 4, fill: 'var(--bg-card)', stroke: archColors[latticeState.archId], 'stroke-width': 2 }));

  // Legend row 1: architectures
  let lx = margin.left + 10;
  const ly = margin.top + 12;
  for (const archId of Object.keys(ARCHITECTURES)) {
    const color = archColors[archId];
    svg.appendChild(svgEl('line', { x1: lx, y1: ly, x2: lx + 18, y2: ly, stroke: color, 'stroke-width': 2.5 }));
    const label = svgEl('text', { x: lx + 23, y: ly + 4, class: 'chart-label' });
    label.textContent = ARCHITECTURES[archId].name.split('(')[0].trim();
    svg.appendChild(label);
    lx += 160;
  }

  // Legend row 2: solid E* vs dashed sigma*
  const ly2 = margin.top + 30;
  const keyX1 = margin.left + 10;
  svg.appendChild(svgEl('line', { x1: keyX1, y1: ly2, x2: keyX1 + 22, y2: ly2, stroke: 'var(--text-primary)', 'stroke-width': 2 }));
  const keyLabel1 = svgEl('text', { x: keyX1 + 28, y: ly2 + 4, class: 'chart-label' });
  keyLabel1.textContent = 'Solid: E* (GPa)';
  svg.appendChild(keyLabel1);

  const keyX2 = keyX1 + 140;
  svg.appendChild(svgEl('line', { x1: keyX2, y1: ly2, x2: keyX2 + 22, y2: ly2, stroke: 'var(--text-primary)', 'stroke-width': 2, 'stroke-dasharray': '5,3', opacity: '0.75' }));
  const keyLabel2 = svgEl('text', { x: keyX2 + 28, y: ly2 + 4, class: 'chart-label' });
  keyLabel2.textContent = 'Dashed: sigma* (MPa)';
  svg.appendChild(keyLabel2);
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
    <div class="result-row"><span class="result-label">Specific Modulus E*/rho*</span><span class="result-value">${a.specificModulus.toExponential(3)} GPa/(kg/m^3)</span></div>
    <div class="result-row"><span class="result-label">Specific Strength sigma*/rho*</span><span class="result-value">${a.specificStrength.toExponential(3)} MPa/(kg/m^3)</span></div>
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

function clampPositive(raw, minVal, fallback) {
  const v = parseFloat(raw);
  if (!isFinite(v) || v <= 0) return fallback;
  return Math.max(minVal, v);
}

function initCompositeTab() {
  document.getElementById('comp-em').addEventListener('input', (e) => {
    compState.Em = clampPositive(e.target.value, 0.01, 0.01);
    renderComposite();
  });
  document.getElementById('comp-ef').addEventListener('input', (e) => {
    compState.Ef = clampPositive(e.target.value, 0.01, 1);
    renderComposite();
  });
  document.getElementById('comp-vf').addEventListener('input', (e) => {
    const raw = parseFloat(e.target.value);
    compState.Vf = isFinite(raw) ? Math.min(1, Math.max(0, raw)) : 0;
    document.getElementById('comp-vf-val').textContent = compState.Vf.toFixed(2);
    renderComposite();
  });
  document.getElementById('comp-ar').addEventListener('input', (e) => {
    compState.aspectRatio = clampPositive(e.target.value, 0.1, 1);
    renderComposite();
  });

  document.getElementById('comp-export-csv').addEventListener('click', () => {
    const csv = exportCompositeCSV(compState.Em, compState.Ef, compState.aspectRatio, 30);
    downloadFile(csv, 'halpin-tsai-curves.csv', 'text/csv');
  });

  renderComposite();
}

function renderComposite() {
  renderVerdictBanner();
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
  co2PerKg: 2.5,
};

function lookupExactSolidCo2(rho, E, sigmaY) {
  const mat = MATERIALS.find(m =>
    Math.abs(m.rho - rho) < 0.5 &&
    Math.abs(m.E - E) < 0.01 &&
    Math.abs(m.sigma_y - sigmaY) < 0.1
  );
  return mat ? mat.co2 : null;
}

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
    if (presetSel.value) {
      loadPreset(presetSel.value);
    } else {
      stressState.bucklingStress = null;
      stressState.co2PerKg = lookupExactSolidCo2(stressState.rho, stressState.E, stressState.sigmaY);
      renderStress();
    }
  });

  document.getElementById('stress-case').addEventListener('change', (e) => { stressState.loadCase = e.target.value; renderStress(); });

  const inputs = ['L', 'b', 'h', 'F', 'E', 'sy', 'rho', 'kic', 'crack'];
  const stateKeys = { L: 'L', b: 'b', h: 'h', F: 'F', E: 'E', sy: 'sigmaY', rho: 'rho', kic: 'K_IC', crack: 'crackLength' };
  for (const id of inputs) {
    document.getElementById(`stress-${id}`).addEventListener('input', (e) => {
      const parsed = parseFloat(e.target.value);
      stressState[stateKeys[id]] = isNaN(parsed) ? 0 : parsed;
      presetSel.value = '';
      // Clear stale lattice bucklingStress and recompute CO2 cleanly for custom solid inputs
      stressState.bucklingStress = null;
      stressState.co2PerKg = lookupExactSolidCo2(stressState.rho, stressState.E, stressState.sigmaY);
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
  stressState.co2PerKg = mat.co2;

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
  renderVerdictBanner();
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
  let params;
  try {
    params = getStressParams();
    if (params.L <= 0 || params.b <= 0 || params.h <= 0 || params.E <= 0 || params.sigmaY <= 0 || params.rho <= 0) return;
  } catch { return; }

  const profile = stressProfile(params, stressState.loadCase, 40);
  const maxVm = Math.max(...profile.map(p => p.sigmaVm), 0.001);

  const beamX = 96;
  const beamW = 110;
  const beamTop = 64;
  const beamH = 440;

  // Main title
  const title = svgEl('text', { x: W / 2, y: 26, 'text-anchor': 'middle', class: 'chart-title' });
  title.textContent = `Von Mises Stress Distribution - ${stressState.loadCase === 'cantilever' ? 'Cantilever' : '3-Point Bend'}`;
  svg.appendChild(title);

  // Chart panel labels
  const beamSub = svgEl('text', { x: beamX + beamW / 2, y: beamTop - 12, 'text-anchor': 'middle', class: 'chart-label' });
  beamSub.textContent = 'Cross-Section Heatmap';
  svg.appendChild(beamSub);

  // Heatmap rectangles
  for (let i = 0; i < profile.length - 1; i++) {
    const p = profile[i];
    const yFrac = (p.y + params.h / 2) / params.h; // 0 at bottom, 1 at top
    const rectY = beamTop + beamH - yFrac * beamH;
    const rectH = beamH / (profile.length - 1) + 1;
    const intensity = p.sigmaVm / maxVm;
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

  // Beam height ticks (left of beam)
  const heightFracs = [1, 0.75, 0.5, 0.25, 0];
  for (const frac of heightFracs) {
    const ty = beamTop + (1 - frac) * beamH;
    const yMm = (frac - 0.5) * params.h;
    svg.appendChild(svgEl('line', { x1: beamX - 5, y1: ty, x2: beamX, y2: ty, class: 'chart-axis' }));
    const lbl = svgEl('text', { x: beamX - 9, y: ty + 4, 'text-anchor': 'end', class: 'chart-label' });
    lbl.textContent = yMm === 0 ? '0' : `${yMm > 0 ? '+' : ''}${yMm.toFixed(1)}`;
    svg.appendChild(lbl);
  }

  const yl = svgEl('text', { x: 20, y: beamTop + beamH / 2, 'text-anchor': 'middle', class: 'chart-title', transform: `rotate(-90, 20, ${beamTop + beamH / 2})` });
  yl.textContent = 'Height y (mm)';
  svg.appendChild(yl);

  // Neutral axis dashed line & clearly separated label
  const naY = beamTop + beamH / 2;
  svg.appendChild(svgEl('line', {
    x1: beamX - 8, y1: naY, x2: beamX + beamW + 8, y2: naY,
    stroke: 'var(--text-muted)', 'stroke-width': 1.2, 'stroke-dasharray': '4,4',
  }));
  const naLabel = svgEl('text', { x: beamX + beamW + 12, y: naY - 8, 'text-anchor': 'start', class: 'chart-label' });
  naLabel.textContent = 'Neutral Axis';
  svg.appendChild(naLabel);

  // Stress profile curve (sigma_vm vs y) with dedicated right margin for color legend
  const curveX = 340;
  const curveW = 340;
  const scaleCurveX = (vm) => curveX + (vm / maxVm) * curveW;
  const scaleCurveY = (y) => beamTop + beamH - ((y + params.h / 2) / params.h) * beamH;

  const curveSub = svgEl('text', { x: curveX + curveW / 2, y: beamTop - 12, 'text-anchor': 'middle', class: 'chart-label' });
  curveSub.textContent = 'Von Mises Profile';
  svg.appendChild(curveSub);

  // Grid & numeric ticks for curve X axis (sigma_vm in MPa)
  const fmtStress = (v) => (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2));
  for (let i = 0; i <= 4; i++) {
    const frac = i / 4;
    const gx = curveX + frac * curveW;
    svg.appendChild(svgEl('line', { x1: gx, y1: beamTop, x2: gx, y2: beamTop + beamH, class: 'chart-grid' }));
    svg.appendChild(svgEl('line', { x1: gx, y1: beamTop + beamH, x2: gx, y2: beamTop + beamH + 5, class: 'chart-axis' }));
    const tick = svgEl('text', { x: gx, y: beamTop + beamH + 20, 'text-anchor': 'middle', class: 'chart-label' });
    tick.textContent = i === 0 ? '0' : fmtStress(frac * maxVm);
    svg.appendChild(tick);
  }

  // Grid & numeric ticks for curve Y axis (height in mm)
  for (const frac of heightFracs) {
    const gy = beamTop + (1 - frac) * beamH;
    const yMm = (frac - 0.5) * params.h;
    svg.appendChild(svgEl('line', { x1: curveX, y1: gy, x2: curveX + curveW, y2: gy, class: 'chart-grid' }));
    svg.appendChild(svgEl('line', { x1: curveX - 5, y1: gy, x2: curveX, y2: gy, class: 'chart-axis' }));
    const tick = svgEl('text', { x: curveX - 9, y: gy + 4, 'text-anchor': 'end', class: 'chart-label' });
    tick.textContent = yMm === 0 ? '0' : `${yMm > 0 ? '+' : ''}${yMm.toFixed(1)}`;
    svg.appendChild(tick);
  }

  // Axes for curve
  svg.appendChild(svgEl('line', { x1: curveX, y1: beamTop, x2: curveX, y2: beamTop + beamH, class: 'chart-axis' }));
  svg.appendChild(svgEl('line', { x1: curveX, y1: beamTop + beamH, x2: curveX + curveW, y2: beamTop + beamH, class: 'chart-axis' }));

  const path = profile.map((p, i) => `${i === 0 ? 'M' : 'L'}${scaleCurveX(p.sigmaVm).toFixed(1)},${scaleCurveY(p.y).toFixed(1)}`).join(' ');
  svg.appendChild(svgEl('path', { d: path, class: 'chart-line', stroke: '#e94560' }));

  const xl = svgEl('text', { x: curveX + curveW / 2, y: beamTop + beamH + 46, 'text-anchor': 'middle', class: 'chart-title' });
  xl.textContent = 'Von Mises Stress sigma_vm (MPa)';
  svg.appendChild(xl);

  // Dedicated right-column color legend (completely clear of Von Mises curve)
  const legX = 708;
  const legY = beamTop + 20;
  const legSteps = 15;
  const legSegH = 12;
  const legTitle = svgEl('text', { x: legX, y: legY - 8, 'text-anchor': 'start', class: 'chart-label' });
  legTitle.textContent = 'Stress';
  svg.appendChild(legTitle);

  for (let i = 0; i < legSteps; i++) {
    svg.appendChild(svgEl('rect', {
      x: legX, y: legY + i * legSegH, width: 18, height: legSegH + 0.5,
      fill: stressColor(1 - i / (legSteps - 1)),
    }));
  }
  svg.appendChild(svgEl('rect', {
    x: legX, y: legY, width: 18, height: legSteps * legSegH,
    fill: 'none', stroke: 'var(--border)', 'stroke-width': 1,
  }));

  const legHigh = svgEl('text', { x: legX + 24, y: legY + 9, 'text-anchor': 'start', class: 'chart-label' });
  legHigh.textContent = 'High';
  svg.appendChild(legHigh);
  const legHighVal = svgEl('text', { x: legX + 24, y: legY + 23, 'text-anchor': 'start', class: 'chart-label' });
  legHighVal.textContent = `${fmtStress(maxVm)} MPa`;
  svg.appendChild(legHighVal);

  const legBottom = legY + legSteps * legSegH;
  const legLow = svgEl('text', { x: legX + 24, y: legBottom - 14, 'text-anchor': 'start', class: 'chart-label' });
  legLow.textContent = 'Low';
  svg.appendChild(legLow);
  const legLowVal = svgEl('text', { x: legX + 24, y: legBottom, 'text-anchor': 'start', class: 'chart-label' });
  legLowVal.textContent = '0 MPa';
  svg.appendChild(legLowVal);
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

  // Use explicit co2PerKg tracked by loadPreset(), sendLatticeToStress(), or exact solid match
  const embodiedCO2 = stressState.co2PerKg != null ? analysis.mass_kg * stressState.co2PerKg : null;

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

const DEMO_TABS = ['ashby', 'lattice', 'composite', 'stress'];
const DEMO_STEP_MS = 5000;

let demoTimers = [];
let demoToastTimer = null;
let isDemoProgrammaticTabSwitch = false;

function clearDemoTimers() {
  for (const t of demoTimers) clearTimeout(t);
  demoTimers = [];
  if (demoToastTimer) {
    clearTimeout(demoToastTimer);
    demoToastTimer = null;
  }
}

function showDemoToast(message) {
  const toast = document.getElementById('demo-toast');
  if (!toast) return;
  toast.textContent = message;
  toast.classList.remove('hidden');
  if (demoToastTimer) clearTimeout(demoToastTimer);
  demoToastTimer = setTimeout(() => {
    toast.classList.add('hidden');
    demoToastTimer = null;
  }, DEMO_STEP_MS);
}

function runDemoStep(stepIndex) {
  const tab = DEMO_TABS[stepIndex];
  isDemoProgrammaticTabSwitch = true;
  try {
    document.querySelector(`[data-tab="${tab}"]`).click();
  } finally {
    isDemoProgrammaticTabSwitch = false;
  }

  if (tab === 'ashby') {
    showDemoToast('Step 1/4: Ashby Explorer - Stiff Beam E^(1/2)/rho iso-lines, Pareto frontier, and live rankings.');
  } else if (tab === 'lattice') {
    showDemoToast('Step 2/4: Cellular Lattice Designer - Compare bending, octet-truss, and TPMS gyroid scaling curves.');
  } else if (tab === 'composite') {
    showDemoToast('Step 3/4: Composite Halpin-Tsai Lab - E_1/E_2 moduli verified inside Voigt and Reuss bounds.');
  } else if (tab === 'stress') {
    const presetSel = document.getElementById('stress-preset');
    const currentIdx = PRESETS.findIndex(p => p.id === presetSel.value);
    const nextPreset = PRESETS[(currentIdx + 1) % PRESETS.length];
    presetSel.value = nextPreset.id;
    loadPreset(nextPreset.id);
    showDemoToast(`Step 4/4: Stress & Fracture Check - Loaded "${nextPreset.name}" (expected ${nextPreset.expectedVerdict.toUpperCase()}).`);
  }
}

function initDemo() {
  document.getElementById('demo-btn').addEventListener('click', () => {
    // Clean restart: clear every pending timer and hide any visible toast,
    // then replay the walkthrough from step 1 so re-clicking never leaves
    // stale timers or overlapping toasts behind.
    clearDemoTimers();
    const toast = document.getElementById('demo-toast');
    if (toast) toast.classList.add('hidden');

    runDemoStep(0);
    for (let i = 1; i < DEMO_TABS.length; i++) {
      demoTimers.push(setTimeout(() => runDemoStep(i), i * DEMO_STEP_MS));
    }
  });
}

// ---------------------------------------------------------------------------
// Service Worker Registration
// ---------------------------------------------------------------------------

function initServiceWorker() {
  if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Offline precaching is optional when service workers are unavailable
    });
  }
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
  initServiceWorker();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
