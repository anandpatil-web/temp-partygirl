/**
 * JewelleryHotspot — one refined marker: thin ivory ring, small plus, a single
 * pulse when it first appears, editorial label on hover/focus.
 */
export function createHotspotButton({ label, productName, onSelect }) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'hs';
  btn.tabIndex = -1;
  btn.setAttribute('aria-label', `${label}: discover the ${productName}`);
  btn.innerHTML = `
    <span class="hs__ring" aria-hidden="true">
      <svg viewBox="0 0 12 12"><path d="M6 1.5v9M1.5 6h9"/></svg>
    </span>
    <span class="hs__label" aria-hidden="true"><em>${label}</em><b>${productName}</b></span>`;
  btn.addEventListener('click', (e) => { e.stopPropagation(); onSelect(); });
  return btn;
}
