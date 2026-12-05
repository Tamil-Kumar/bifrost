// Scratch (not for main): each frame of a page as it starts, written down (the top frame only): what its
// <html> says, its color-scheme, its background, Bifrost's stylesheets and <style>s in it, from the first frame.
(() => {
  if (window.top !== window) return;
  const t0 = performance.now();
  const L = [];
  let last = '';
  const tick = () => {
    const de = document.documentElement;
    let row = 'no html';
    if (de) {
      const cs = getComputedStyle(de);
      const b = document.body ? getComputedStyle(document.body) : null;
      row = [document.readyState, (de.className.match(/skin-theme-clientpref-\w+|client-(no)?js/g) || []).join(' '), cs.colorScheme, cs.backgroundColor, b ? b.backgroundColor : '-', document.adoptedStyleSheets.length, document.querySelectorAll('style').length, matchMedia('(prefers-color-scheme: dark)').matches].join(' | ');
    }
    if (row !== last) { L.push(Math.round(performance.now() - t0) + ' ' + row); last = row; }
    if (performance.now() - t0 < 2500) requestAnimationFrame(tick);
    else { try { document.documentElement.setAttribute('data-bf-frames', JSON.stringify(L)); } catch { /* none */ } }
  };
  requestAnimationFrame(tick);
  addEventListener('DOMContentLoaded', () => L.push(Math.round(performance.now() - t0) + ' DOMContentLoaded'));
})();
