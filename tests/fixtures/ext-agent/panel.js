document.getElementById('t').textContent = 'For tab ' + new URLSearchParams(location.search).get('tabId');
// (the test asks the worker through this page)
window.ask = (m) => chrome.runtime.sendMessage(m);
