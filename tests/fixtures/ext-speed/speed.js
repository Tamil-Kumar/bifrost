let rate = 1;
setInterval(() => { for (const v of document.querySelectorAll('video')) if (v.playbackRate !== rate) v.playbackRate = rate; }, 1000);
addEventListener('keydown', (e) => {
  if (e.code !== 'KeyD' || !chrome.runtime?.id) return;
  e.preventDefault(); e.stopImmediatePropagation();
  rate = Math.round((rate + 0.1) * 100) / 100;
  for (const v of document.querySelectorAll('video')) v.playbackRate = rate;
  document.documentElement.dataset.ext = rate;
}, true);
