/**
 * Append a <span> after every text match of PRICE_RX across the page,
 * without breaking markup. Also handles dynamically-added content.
 */

/** Match prices like "€ 12.34" not followed by a digit or "(" */
const PRICE_RX = /€\s?\d+\.?\d*(?!\d)(?!\s*\()/g;
/** Exact (whole-node) match of a single price */
const PRICE_RX_WHOLE = /^€\s?\d+\.?\d*(?!\d)(?!\s*\()$/;

/** Elements whose text we should ignore */
const SKIP_TAGS = new Set([
  "SCRIPT",
  "STYLE",
  "NOSCRIPT",
  "TEXTAREA",
  "CODE",
  "PRE",
]);


const REMOVE_TAGS = ["price-tax", "price-notax"];

/** Exchange-rate config (optional) */
const DEFAULT_BASE_CURRENCY = "EUR";
const DEFAULT_TARGET_CURRENCY = "CZK";

var showPrices = true;
var taxed = true;
var doConvert = true;
var taxRate = 1.21;
var targetCurrency = DEFAULT_TARGET_CURRENCY;

/** Fallback rate; will be updated by getRates() if the request succeeds. */
let currencyRate = 1;

/** Fetch latest exchange rate (EUR -> ???). Fail-soft if network fails. */
async function getRates() {
  const RATE_ENDPOINT = `https://hexarate.paikama.co/api/rates/latest/${DEFAULT_BASE_CURRENCY}?target=${targetCurrency}`;
  try {
    const r = await fetch(RATE_ENDPOINT);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const json = await r.json();
    const mid = json?.data?.mid; // mid lives under data.mid
    currencyRate = mid;
  } catch (e) {
    console.error("Fetch failed:", e);
    currencyRate = 0;
  }
}

/** Should we skip processing text under this element? */
function shouldSkip(element) {
  if (!element) return true;
  if (SKIP_TAGS.has(element.nodeName)) return true;
  if (element.closest && element.closest("[contenteditable='true']"))
    return true;
  return false;
}

/** Format number with 2 decimals using locale formatting. */
function formatNumber(n) {
  try {
    return new Intl.NumberFormat(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(n);
  } catch {
    return n.toFixed(2);
  }
}

/** From a matched "€ 12.34" string, compute converted CZK text. */
function makeConvertedText(eurMatch) {
  const m = eurMatch.match(/\d+\.?\d*/);
  const eur = m ? parseFloat(m[0]) : NaN;
  if (!isFinite(eur)) return " (—)";
  var converted = eur;
  var currency_text = "";

  if (doConvert) {
    converted *= currencyRate;
    currency_text = targetCurrency;
  } else {
    currency_text = "EUR";
  }
  if (taxed) converted *= taxRate;

  return ` (${formatNumber(converted)} ${currency_text})`;
}

/** Create the span to append after each match */
function createAppendSpan(originalPrice, text) {
  const span = document.createElement("span");
  span.dataset.priceAugmented = "1"; // marker to avoid double-adding
  span.id = "added-price";
  span.dataset.originalPrice = String(originalPrice);

  if (taxed) span.className = "price-tax";
  else span.className = "price-notax";

  span.textContent = text;
  return span;
}

/** Get the next sibling, skipping whitespace-only text nodes */
function nextNonEmptySibling(node) {
  let s = node.nextSibling;
  while (s && s.nodeType === Node.TEXT_NODE && s.nodeValue.trim() === "") {
    s = s.nextSibling;
  }
  return s;
}

/** Does this node already have our augmentation immediately after (ignoring whitespace)? */
function hasAugmentedAfter(node) {
  const s = nextNonEmptySibling(node);
  return !!(
    s &&
    s.nodeType === Node.ELEMENT_NODE &&
    s.dataset?.priceAugmented === "1"
  );
}

/** In a single Text node, append <span> after each regex match */
function appendSpanAfterMatches(textNode) {
  const parent = textNode.parentNode;
  if (shouldSkip(parent)) return;

  // If this whole text node is exactly one price and it's already augmented, bail early.
  const whole = textNode.nodeValue || "";
  if (PRICE_RX_WHOLE.test(whole) && hasAugmentedAfter(textNode)) return;

  let node = textNode;

  // Process left-to-right: split around each match and insert a span
  while (true) {
    const s = node.nodeValue || "";
    PRICE_RX.lastIndex = 0;
    const m = PRICE_RX.exec(s);
    if (!m) break;

    removeSiblings(node.parentNode, node);
    const start = m.index;
    const end = start + m[0].length;

    // Split: [before][match][after]
    const matchNode = node.splitText(start);
    const afterNode = matchNode.splitText(end - start);

    const spanText = makeConvertedText(matchNode.nodeValue);
    // If the next non-empty sibling is already our marker span, skip re-adding
    if (hasAugmentedAfter(matchNode)) {
      const s = nextNonEmptySibling(matchNode);
      if (s.id === "added-price") {
        parent.removeChild(s);
      }
    }
    matchNode.after(
      createAppendSpan(
        matchNode.nodeValue.split("€")[1].trim(),
        spanText
      )
    );

    // Continue scanning the remainder
    node = afterNode;
  }
}

function clearSpans() {
  const spans = document.querySelectorAll("#added-price");
  spans.forEach((span) => {
    span.priceAugmented = "0";
    span.textContent = "";
  });
}

function populateSpans() {
  const spans = document.querySelectorAll("#added-price");
  spans.forEach((span) => {
    const originalPrice = span.dataset?.originalPrice;
    span.textContent = makeConvertedText(originalPrice);
    if (taxed) span.className = "price-tax";
    else span.className = "price-notax";
  });
}

/** Walk text nodes under a root and process them */
function walkAndProcess(root) {
  if (root.nodeType === Node.TEXT_NODE) {
    appendSpanAfterMatches(root);
    return;
  }
  if (root.nodeType !== Node.ELEMENT_NODE || shouldSkip(root)) return;

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = walker.nextNode())) appendSpanAfterMatches(n);
}

function removeSiblings(pNode, noRemove) {
  let childern = pNode.childNodes;
  childern.forEach(c => {
    if (c != noRemove)
      pNode.removeChild(c);
  });
}

/** Handle mutations so dynamically-added content is processed too */
function handleMutation(m) {
  if (m.type === "characterData") {
    if (!PRICE_RX.test(m.target.nodeValue)) return;
    appendSpanAfterMatches(m.target);
  }


  if (shouldSkip(m)) return;
  m.addedNodes.forEach((node) => {
    if (shouldSkip(node)) return;
    if (!showPrices) return;
    if (node.nodeType === Node.TEXT_NODE) {
      appendSpanAfterMatches(node);
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      walkAndProcess(node);
    }
  });
}

async function loadOptions() {
  // with default values
  const data = await browser.storage.local.get({
    lcsc_show: true,
    lcsc_tax: true,
    lcsc_custom_tax: "21",
    lcsc_convert: true,
    lcsc_currency: "CZK",
  });
  showPrices = !!data.lcsc_show;
  taxed = !!data.lcsc_tax;
  taxRate = 1 + data.lcsc_custom_tax / 100;
  doConvert = !!data.lcsc_convert;
  targetCurrency = data.lcsc_currency;

  return data;
}

async function handleSync(message) {
  if (message.command === "reload") {
    clearSpans();
    if (typeof message.showTax == "boolean") taxed = message.showTax;
    if (typeof message.convert == "boolean") doConvert = message.convert;
    if (typeof message.tax == "number" || typeof Number(message.tax) == "number")
      taxRate = 1 + message.tax / 100;
    if (typeof message.currency == "string" && message.currency !== targetCurrency) {
      targetCurrency = message.currency;
      await getRates();
    }

    showPrices = message.show;
    if (showPrices === true) populateSpans();
  } else if (message.command === "sync") {
    await loadOptions();
    clearSpans();
    if (showPrices === true) populateSpans();
  }
}

const observer = new MutationObserver((muts) => muts.forEach(handleMutation));

async function main() {
  // load last settings
  await loadOptions();

  await getRates();

  browser.runtime.onMessage.addListener(msg => {
    observer.disconnect();
    handleSync(msg);
    observer.observe(document.body, {
      childList: true,
      characterData: true,
      subtree: true
    });
  });

  walkAndProcess(document.body); // initial pass
  observer.observe(document.body, {
    childList: true,
    characterData: true,
    subtree: true
  });
}

main();
