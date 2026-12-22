/**
 * Export utilities - re-exports from presets.js for convenience.
 * Also provides download helpers for the browser.
 */

export {
  exportMaterialsCSV,
  exportMaterialsJSON,
  exportRankingCSV,
  exportLatticeCSV,
  exportCompositeCSV,
  generateSpecSheet,
  exportPresetJSON,
} from './presets.js';

/**
 * Trigger a browser download of text content.
 * @param {string} content - file content
 * @param {string} filename - download filename
 * @param {string} mimeType - MIME type
 */
export function downloadFile(content, filename, mimeType = 'text/plain') {
  if (typeof document === 'undefined') {
    throw new Error('downloadFile is only available in browser context');
  }
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
