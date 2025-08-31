
async function syncData() {
  await saveOptions();
  const tabs = await browser.tabs.query({ active: true, currentWindow: true });
  data = await loadOptions()
  sendReload(
    tabs, data.lcsc_show, data.lcsc_tax, data.lcsc_custom_tax, data.lcsc_convert, data.lcsc_currency);
}

function sendReload(tabs, _show, _showTax, _tax, _convert, _currency) {
  browser.tabs.sendMessage(tabs[0].id, {
    command: "reload",
    show: _show,
    showTax: _showTax,
    tax: _tax,
    convert: _convert,
    currency: _currency
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  // loading options
  await loadOptions();

  // Update the slider value
  const range = document.getElementById('custom-tax');
  const out = document.getElementById('tax-output');

  const syncBar = () => { out.value = range.value; out.textContent = range.value; };
  range.addEventListener('input', syncBar);
  syncBar(); // initialize

  //  document.getElementById("show").addEventListener("change", saveOptions);
  //  document.getElementById("tax").addEventListener("change", saveOptions);
  //  document.getElementById("custom-tax").addEventListener("change", saveOptions);
  //  document.getElementById("convert").addEventListener("change", saveOptions);
  //  document.getElementById("currency").addEventListener("change", saveOptions);
  document.getElementById("reload-values").addEventListener("click", syncData);
  document.getElementById("reset-defaults").addEventListener("click", async function() {
    await browser.storage.local.set({
      lcsc_show: true,
      lcsc_tax: true,
      lcsc_custom_tax: "21",
      lcsc_convert: true,
      lcsc_currency: "CZK",
    });
    await loadOptions();
    document.getElementById("tax-output").textContent = "21";
    syncData();

  });

});

async function loadOptions() {
  // with default values
  const data = await browser.storage.local.get(
    {
      "lcsc_show": true,
      "lcsc_tax": true,
      "lcsc_custom_tax": "21",
      "lcsc_convert": true,
      "lcsc_currency": "CZK"
    });
  document.getElementById("show").checked = !!data.lcsc_show;
  document.getElementById("tax").checked = !!data.lcsc_tax;
  document.getElementById("custom-tax").value = data.lcsc_custom_tax;
  document.getElementById("convert").checked = !!data.lcsc_convert;
  document.getElementById("currency").value = data.lcsc_currency;

  return data;
}

async function saveOptions() {
  await browser.storage.local.set({
    lcsc_show: document.getElementById("show").checked,
    lcsc_tax: document.getElementById("tax").checked,
    lcsc_custom_tax: document.getElementById("custom-tax").value,
    lcsc_convert: document.getElementById("convert").checked,
    lcsc_currency: document.getElementById("currency").value,
  });
}

