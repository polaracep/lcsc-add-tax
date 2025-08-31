browser.tabs.onActivated.addListener(async ({ tabId }) => {
  const tab = await browser.tabs.get(tabId);
  if (!tab.url) return;
  const { hostname } = new URL(tab.url);
  if (hostname.endsWith("lcsc.com")) {
    try { await browser.tabs.sendMessage(tabId, { command: "sync" }); } catch { }
  }
});
