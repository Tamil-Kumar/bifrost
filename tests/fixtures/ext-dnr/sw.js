(async () => {
  const out = {};
  try {
    await chrome.declarativeNetRequest.updateSessionRules({
      removeRuleIds: [1, 2],
      addRules: [
        { id: 1, priority: 1, action: { type: 'modifyHeaders', requestHeaders: [{ header: 'x-bifrost-dnr', operation: chrome.declarativeNetRequest.HeaderOperation.SET, value: 'yes' }], responseHeaders: [{ header: 'x-dnr-answer', operation: 'set', value: 'set' }] }, condition: { urlFilter: '/echo-headers', resourceTypes: ['main_frame', 'xmlhttprequest'] } },
        { id: 2, priority: 1, action: { type: 'block' }, condition: { urlFilter: '||127.0.0.1^*blocked-by-dnr', resourceTypes: ['xmlhttprequest'] } },
      ],
    });
    await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: [10], addRules: [{ id: 10, action: { type: 'redirect', redirect: { url: 'http://127.0.0.1/' } }, condition: { regexFilter: '^https://redirect\\.invalid/', resourceTypes: ['xmlhttprequest'] } }] });
    out.session = (await chrome.declarativeNetRequest.getSessionRules()).map((r) => r.id);
    out.dynamic = (await chrome.declarativeNetRequest.getDynamicRules()).map((r) => r.id);
    try { await chrome.declarativeNetRequest.updateSessionRules({ addRules: [{ id: 1, action: { type: 'block' }, condition: {} }] }); out.dup = 'allowed'; } catch (e) { out.dup = String(e.message || e); }
  } catch (e) { out.error = String((e && e.message) || e); }
  console.log('DNR ' + JSON.stringify(out));
})();
