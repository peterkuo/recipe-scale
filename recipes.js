'use strict';

// Pure scaling, formatting, built-in recipes, and ingredient line parsing logic.
// Shared between the browser app and Node unit tests (zero DOM dependency).
const BUILTIN_RECIPES = [
  {
    id: 'builtin-souffle',
    builtin: true,
    titleKey: 'rSouffleTitle',
    yieldKey: 'rSouffleYield',
    stepsKey: 'rSouffleSteps',
    ingredients: [
      { id: 'i-eggs', nameKey: 'ingEgg', qty: 2, unitKey: 'uEgg' },
      { id: 'i-milk', nameKey: 'ingMilk', qty: 25, unitKey: 'uMl' },
      { id: 'i-flour', nameKey: 'ingCakeFlour', qty: 40, unitKey: 'uG' },
      { id: 'i-sugar', nameKey: 'ingSugar', qty: 30, unitKey: 'uG' },
      { id: 'i-vanilla', nameKey: 'ingVanilla', qty: 2, unitKey: 'uMl' },
      { id: 'i-butter', nameKey: 'ingButter', qty: 10, unitKey: 'uG' }
    ]
  },
  {
    id: 'builtin-scones',
    builtin: true,
    titleKey: 'rSconesTitle',
    yieldKey: 'rSconesYield',
    stepsKey: 'rSconesSteps',
    ingredients: [
      { id: 'i-flour', nameKey: 'ingApFlour', qty: 250, unitKey: 'uG' },
      { id: 'i-bp', nameKey: 'ingBakingPowder', qty: 12, unitKey: 'uG' },
      { id: 'i-sugar', nameKey: 'ingSugar', qty: 35, unitKey: 'uG' },
      { id: 'i-salt', nameKey: 'ingSalt', qty: 3, unitKey: 'uG' },
      { id: 'i-butter', nameKey: 'ingButter', qty: 65, unitKey: 'uG' },
      { id: 'i-milk', nameKey: 'ingMilk', qty: 125, unitKey: 'uMl' },
      { id: 'i-egg', nameKey: 'ingEgg', qty: 1, unitKey: 'uEgg' }
    ]
  },
  {
    id: 'builtin-pizza',
    builtin: true,
    titleKey: 'rPizzaTitle',
    yieldKey: 'rPizzaYield',
    stepsKey: 'rPizzaSteps',
    ingredients: [
      { id: 'i-flour', nameKey: 'ingBreadFlour', qty: 300, unitKey: 'uG' },
      { id: 'i-water', nameKey: 'ingWarmWater', qty: 195, unitKey: 'uMl' },
      { id: 'i-yeast', nameKey: 'ingYeast', qty: 4, unitKey: 'uG' },
      { id: 'i-salt', nameKey: 'ingSalt', qty: 6, unitKey: 'uG' },
      { id: 'i-oil', nameKey: 'ingOliveOil', qty: 15, unitKey: 'uMl' },
      { id: 'i-sugar', nameKey: 'ingSugar', qty: 5, unitKey: 'uG' }
    ]
  }
];

function roundClean(value, decimals) {
  const factor = Math.pow(10, decimals);
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

function formatQty(value) {
  if (!Number.isFinite(value) || value <= 0) return '0';
  let rounded;
  if (value >= 100) rounded = Math.round(value);
  else if (value >= 10) rounded = roundClean(value, 1);
  else if (value >= 0.01) rounded = roundClean(value, 2);
  else return '<0.01';
  return String(rounded).replace(/\.0+$|(\.\d*[1-9])0+$/, '$1');
}

function formatFactor(factor) {
  if (!Number.isFinite(factor) || factor <= 0) return '×1.00';
  if (factor >= 10) return '×' + roundClean(factor, 1).toFixed(1);
  if (factor < 0.1) return '×' + roundClean(factor, 3).toFixed(3);
  return '×' + roundClean(factor, 2).toFixed(2);
}

function computeFactor(baseQty, targetQty) {
  if (!Number.isFinite(baseQty) || baseQty <= 0) return 1;
  if (!Number.isFinite(targetQty) || targetQty <= 0) return 1;
  return Math.max(0.01, Math.min(100, targetQty / baseQty));
}

function parseNumericToken(token) {
  const clean = String(token || '').trim();
  const frac = /^(\d+)\s*\/\s*(\d+)$/.exec(clean);
  if (frac) {
    const den = Number(frac[2]);
    return den > 0 ? Number(frac[1]) / den : NaN;
  }
  const mixed = /^(\d+)\s+(\d+)\s*\/\s*(\d+)$/.exec(clean);
  if (mixed) {
    const den = Number(mixed[3]);
    return den > 0 ? Number(mixed[1]) + Number(mixed[2]) / den : NaN;
  }
  const num = Number(clean);
  return Number.isFinite(num) ? num : NaN;
}

function parseIngredientLines(text) {
  const lines = String(text || '').split(/\r?\n/);
  const result = [];
  for (const raw of lines) {
    const line = raw.trim().replace(/^(?:[-*•·]|\d+[.)、]|\(\d+\))\s*/, '');
    if (!line) continue;

    // Pattern A1: "180g flour", "1/2 tsp salt", "2 eggs"
    let m = /^(\d+\s+\d+\s*\/\s*\d+|\d+\s*\/\s*\d+|\d+(?:\.\d+)?)\s*([A-Za-z%°μ\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]{0,12})?\s+(.+)$/.exec(line);
    if (m) {
      const qty = parseNumericToken(m[1]);
      if (Number.isFinite(qty) && qty >= 0) {
        result.push({ name: m[3].trim(), qty, unit: (m[2] || '').trim() });
        continue;
      }
    }

    // Pattern A2: "200g高筋麵粉", "15ml橄欖油" (number + ASCII unit directly followed by CJK name)
    m = /^(\d+\s*\/\s*\d+|\d+(?:\.\d+)?)\s*([A-Za-z%°μ]{1,8})([\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af].+)$/.exec(line);
    if (m) {
      const qty = parseNumericToken(m[1]);
      if (Number.isFinite(qty) && qty >= 0) {
        result.push({ name: m[3].trim(), qty, unit: m[2].trim() });
        continue;
      }
    }

    // Pattern A3: "2顆雞蛋", "1.5大匙醬油", "1/2小匙鹽" (number + CJK unit directly followed by name)
    m = /^(\d+\s*\/\s*\d+|\d+(?:\.\d+)?)(大匙|小匙|茶匙|湯匙|大さじ|小さじ|公克|公斤|毫升|公升|克|杯|顆|個|隻|片|條|根|瓣|把|匙|碗|盒|包|罐|瓶|滴|撮|份|斤|兩)([\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7afA-Za-z].+)$/.exec(line);
    if (m) {
      const qty = parseNumericToken(m[1]);
      if (Number.isFinite(qty) && qty >= 0) {
        result.push({ name: m[3].trim(), qty, unit: m[2].trim() });
        continue;
      }
    }

    // Pattern B1: "高筋麵粉 300g", "Eggs 2 pcs", "Milk 125 ml", "Salt: 3g"
    m = /^(.+?)\s*[:：]?\s+(\d+\s+\d+\s*\/\s*\d+|\d+\s*\/\s*\d+|\d+(?:\.\d+)?)\s*(.*)$/.exec(line);
    if (m) {
      const qty = parseNumericToken(m[2]);
      if (Number.isFinite(qty) && qty >= 0) {
        result.push({ name: m[1].trim(), qty, unit: (m[3] || '').trim() });
        continue;
      }
    }

    // Pattern B2: "高筋麵粉200g", "雞蛋2顆", "高筋麵粉：300g" (no space between name and number)
    m = /^([^\d]+?)\s*[:：]?\s*(\d+\s*\/\s*\d+|\d+(?:\.\d+)?)\s*([A-Za-z%°μ\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]{0,12})$/.exec(line);
    if (m && m[1].trim()) {
      const qty = parseNumericToken(m[2]);
      if (Number.isFinite(qty) && qty >= 0) {
        result.push({ name: m[1].trim(), qty, unit: (m[3] || '').trim() });
        continue;
      }
    }

    // Pattern C: "鹽 少許" or plain name without numeric quantity
    result.push({ name: line, qty: 0, unit: '' });
  }
  return result;
}

function makeUid(prefix) {
  return prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
}

function normalizeState(raw) {
  const fallback = {
    schemaVersion: 1,
    activeId: BUILTIN_RECIPES[0].id,
    cards: [],
    scales: {},
    checked: {},
    hiddenBuiltins: []
  };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fallback;
  const hiddenBuiltins = Array.isArray(raw.hiddenBuiltins)
    ? raw.hiddenBuiltins.filter(id => typeof id === 'string')
    : [];
  const cards = [];
  if (Array.isArray(raw.cards)) {
    for (const c of raw.cards) {
      if (!c || typeof c !== 'object' || typeof c.id !== 'string' || typeof c.title !== 'string') continue;
      const ingredients = Array.isArray(c.ingredients)
        ? c.ingredients
            .filter(it => it && typeof it === 'object' && typeof it.name === 'string')
            .map(it => ({
              id: typeof it.id === 'string' && it.id ? it.id : makeUid('i'),
              name: it.name.slice(0, 80),
              qty: Number.isFinite(Number(it.qty)) && Number(it.qty) >= 0 ? Number(it.qty) : 0,
              unit: typeof it.unit === 'string' ? it.unit.slice(0, 20) : ''
            }))
        : [];
      if (!ingredients.length) continue;
      cards.push({
        id: c.id.slice(0, 80),
        builtin: false,
        title: c.title.slice(0, 80),
        yieldText: typeof c.yieldText === 'string' ? c.yieldText.slice(0, 60) : '',
        steps: typeof c.steps === 'string' ? c.steps.slice(0, 1200) : '',
        ingredients
      });
    }
  }
  const scales = {};
  if (raw.scales && typeof raw.scales === 'object' && !Array.isArray(raw.scales)) {
    for (const [k, v] of Object.entries(raw.scales)) {
      if (v && typeof v === 'object' && Number.isFinite(Number(v.factor)) && Number(v.factor) > 0) {
        scales[k] = {
          factor: Math.max(0.01, Math.min(100, Number(v.factor))),
          anchorId: typeof v.anchorId === 'string' ? v.anchorId : null,
          anchorQty: Number.isFinite(Number(v.anchorQty)) ? Number(v.anchorQty) : null
        };
      }
    }
  }
  const checked = {};
  if (raw.checked && typeof raw.checked === 'object' && !Array.isArray(raw.checked)) {
    for (const [k, v] of Object.entries(raw.checked)) {
      if (Array.isArray(v)) checked[k] = v.filter(id => typeof id === 'string');
    }
  }
  const activeId = typeof raw.activeId === 'string' ? raw.activeId : fallback.activeId;
  return { schemaVersion: 1, activeId, cards, scales, checked, hiddenBuiltins };
}

if (typeof module !== 'undefined') {
  module.exports = {
    BUILTIN_RECIPES,
    formatQty,
    formatFactor,
    computeFactor,
    parseIngredientLines,
    normalizeState,
    makeUid
  };
}
