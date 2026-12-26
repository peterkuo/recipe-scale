'use strict';

(() => {
  const el = id => document.getElementById(id);
  const LANG_KEY = 'recipe-scale.language';
  const DATA_KEY = 'recipe-scale.data.v1';

  const language = el('language');
  const helpDialog = el('helpDialog');
  const scaleDialog = el('scaleDialog');
  const editorDialog = el('editorDialog');

  // Safe global error escape hatch (never leave a blank/stuck UI)
  function showErrorBanner() {
    const banner = el('errorBanner');
    if (banner) banner.hidden = false;
  }
  window.addEventListener('error', showErrorBanner);
  window.addEventListener('unhandledrejection', showErrorBanner);
  el('reloadApp').onclick = () => {
    const banner = el('errorBanner');
    if (banner) banner.hidden = true;
    try { render(); } catch { location.replace(location.href); }
  };

  // Language selection follows webapp-kit priority rules strictly
  let choice = matchLanguage(new URLSearchParams(location.search).get('lang'));
  try { choice ||= matchLanguage(localStorage.getItem(LANG_KEY)); } catch {}

  el('version').textContent = RELEASE + ' · Beta';
  language.add(new Option('', 'auto'));
  for (const [code, text] of Object.entries(messages)) {
    language.add(new Option(text.name, code));
  }

  // Load persisted recipe state safely with corruption recovery
  let state = normalizeState(null);
  let storageCorrupted = false;
  try {
    const raw = localStorage.getItem(DATA_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        state = normalizeState(parsed);
      } else {
        storageCorrupted = true;
      }
    }
  } catch {
    storageCorrupted = true;
    state = normalizeState(null);
  }

  function saveState() {
    try {
      localStorage.setItem(DATA_KEY, JSON.stringify(state));
    } catch { /* Private browsing or quota exceeded: continue in memory */ }
  }

  function currentLang() {
    return choice || detectLanguage(navigator.languages, navigator.language);
  }

  function dict() {
    return messages[currentLang()] || messages.en;
  }

  function formatMsg(template, vars) {
    return String(template || '').replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
  }

  function allCards() {
    const hidden = new Set(state.hiddenBuiltins);
    const builtins = BUILTIN_RECIPES.filter(r => !hidden.has(r.id));
    return [...builtins, ...state.cards];
  }

  function resolveCard(card) {
    const t = dict();
    if (card.builtin) {
      return {
        id: card.id,
        builtin: true,
        title: t[card.titleKey] || card.titleKey,
        yieldText: t[card.yieldKey] || '',
        steps: t[card.stepsKey] || '',
        ingredients: card.ingredients.map(it => ({
          id: it.id,
          name: t[it.nameKey] || it.nameKey,
          qty: it.qty,
          unit: t[it.unitKey] || ''
        }))
      };
    }
    return card;
  }

  function getActiveCard() {
    const list = allCards();
    if (!list.length) return null;
    const found = list.find(c => c.id === state.activeId);
    if (found) return resolveCard(found);
    state.activeId = list[0].id;
    return resolveCard(list[0]);
  }

  // Toast with optional Undo action (top-layer popover when supported, zero layout shift)
  let toastTimer = null;
  let undoHandler = null;
  function hideToast() {
    const box = el('toast');
    if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }
    undoHandler = null;
    try { if (typeof box.hidePopover === 'function' && box.matches(':popover-open')) box.hidePopover(); } catch {}
    box.hidden = true;
  }
  function showToast(text, onUndo = null, duration = 1800) {
    const box = el('toast');
    const undoBtn = el('toastUndo');
    el('toastText').textContent = text;
    undoHandler = onUndo;
    undoBtn.hidden = !onUndo;
    box.hidden = false;
    try {
      if (typeof box.showPopover === 'function') {
        if (box.matches(':popover-open')) box.hidePopover();
        box.showPopover();
      }
    } catch {}
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, onUndo ? Math.max(duration, 6000) : duration);
  }
  el('toastUndo').onclick = () => {
    const fn = undoHandler;
    hideToast();
    if (fn) fn();
  };

  // Wake Lock API only (never silent audio!)
  let wakeLock = null;
  let wakeDesired = false;
  function updateWakeUI() {
    const t = dict();
    const btn = el('wakeToggle');
    const active = Boolean(wakeLock);
    btn.setAttribute('aria-pressed', String(active));
    el('wakeLabel').textContent = active ? t.wakeOn : t.wakeOff;
  }
  async function requestWakeLock(quiet = false) {
    const t = dict();
    if (!('wakeLock' in navigator) || typeof navigator.wakeLock?.request !== 'function') {
      wakeDesired = false;
      if (!quiet) showToast(t.wakeUnsupported, null, 2400);
      updateWakeUI();
      return;
    }
    try {
      const sentinel = await navigator.wakeLock.request('screen');
      wakeLock = sentinel;
      sentinel.addEventListener('release', () => {
        if (wakeLock === sentinel) wakeLock = null;
        updateWakeUI();
      });
    } catch {
      wakeLock = null;
      if (!quiet) {
        wakeDesired = false;
        showToast(t.wakeFailed, null, 2400);
      }
    }
    updateWakeUI();
  }
  async function releaseWakeLock() {
    wakeDesired = false;
    const old = wakeLock;
    wakeLock = null;
    if (old) {
      try { await old.release(); } catch {}
    }
    updateWakeUI();
  }
  el('wakeToggle').onclick = () => {
    if (wakeLock || wakeDesired) releaseWakeLock();
    else {
      wakeDesired = true;
      requestWakeLock(false);
    }
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && wakeDesired && !wakeLock) {
      requestWakeLock(true);
    }
  });

  // Render tabs & active recipe card
  function createSvgCheck() {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', 'M5 12.5l4.2 4.2L19 7');
    svg.appendChild(path);
    return svg;
  }

  function renderTabs(activeId) {
    const bar = el('cardTabs');
    bar.replaceChildren();
    const list = allCards();
    for (const raw of list) {
      const card = resolveCard(raw);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.role = 'tab';
      btn.className = 'tab-btn';
      btn.setAttribute('aria-selected', String(card.id === activeId));
      btn.textContent = card.title;
      btn.onclick = () => {
        state.activeId = card.id;
        saveState();
        render();
        bar.querySelector('[aria-selected="true"]')?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
      };
      bar.appendChild(btn);
    }
  }

  function render() {
    const t = dict();
    const warn = el('storageWarn');
    if (storageCorrupted) {
      warn.textContent = t.storageWarn;
      warn.hidden = false;
    } else {
      warn.hidden = true;
    }

    const active = getActiveCard();
    renderTabs(active ? active.id : null);
    el('helpRestoreBuiltins').hidden = state.hiddenBuiltins.length === 0;

    if (!active) {
      el('tabsBar').hidden = true;
      el('emptyState').hidden = false;
      el('cardStack').hidden = true;
      return;
    }
    el('tabsBar').hidden = false;
    el('emptyState').hidden = true;
    el('cardStack').hidden = false;

    const scaleInfo = state.scales[active.id] || { factor: 1, anchorId: null, anchorQty: null };
    const factor = scaleInfo.factor || 1;
    const isScaled = Math.abs(factor - 1) > 0.001;
    const checkedSet = new Set(state.checked[active.id] || []);

    el('cardTitle').textContent = active.title;
    if (active.yieldText) {
      el('cardYield').textContent = isScaled
        ? formatMsg(t.yieldScaled, { yield: active.yieldText })
        : active.yieldText;
      el('cardYield').hidden = false;
    } else {
      el('cardYield').textContent = '';
      el('cardYield').hidden = true;
    }
    const factorStr = formatFactor(factor);
    el('factorReadout').textContent = factorStr;
    el('factorReadout').setAttribute('aria-label', t.factorEditLabel + ' ' + factorStr);

    const anchorIng = scaleInfo.anchorId
      ? active.ingredients.find(it => it.id === scaleInfo.anchorId)
      : null;
    if (isScaled && anchorIng && scaleInfo.anchorQty !== null) {
      const qtyStr = formatQty(scaleInfo.anchorQty) + (anchorIng.unit ? ' ' + anchorIng.unit : '');
      el('anchorCaption').textContent = formatMsg(t.anchorHint, { name: anchorIng.name, qty: qtyStr });
    } else if (isScaled) {
      el('anchorCaption').textContent = factorStr;
    } else {
      el('anchorCaption').textContent = t.scaleBase;
    }

    for (const chip of document.querySelectorAll('.ratio-chip')) {
      const f = Number(chip.dataset.factor);
      chip.classList.toggle('is-active', Math.abs(factor - f) < 0.005);
    }

    const listEl = el('ingredientList');
    listEl.replaceChildren();
    let doneCount = 0;

    for (const ing of active.ingredients) {
      const isChecked = checkedSet.has(ing.id);
      if (isChecked) doneCount++;
      const isAnchor = Boolean(isScaled && scaleInfo.anchorId === ing.id);

      const li = document.createElement('li');
      li.className = 'ing-row' + (isChecked ? ' is-checked' : '') + (isAnchor ? ' is-anchor' : '');

      const checkBtn = document.createElement('button');
      checkBtn.type = 'button';
      checkBtn.className = 'ing-check';
      checkBtn.setAttribute('aria-pressed', String(isChecked));
      checkBtn.setAttribute('aria-label', ing.name);
      const circle = document.createElement('span');
      circle.className = 'check-circle';
      circle.appendChild(createSvgCheck());
      checkBtn.appendChild(circle);
      checkBtn.onclick = () => toggleCheck(active.id, ing.id);

      const nameWrap = document.createElement('div');
      nameWrap.className = 'ing-name-wrap';
      const nameSpan = document.createElement('span');
      nameSpan.className = 'ing-name';
      nameSpan.textContent = ing.name;
      nameWrap.appendChild(nameSpan);
      if (isAnchor) {
        const badge = document.createElement('span');
        badge.className = 'anchor-tag';
        badge.textContent = t.anchorLabel;
        nameWrap.appendChild(badge);
      }

      li.append(checkBtn, nameWrap);

      if (ing.qty > 0) {
        const scaled = ing.qty * factor;
        const qtyBtn = document.createElement('button');
        qtyBtn.type = 'button';
        qtyBtn.className = 'ing-qty-btn';
        qtyBtn.setAttribute('dir', 'ltr');
        const numSpan = document.createElement('span');
        numSpan.textContent = formatQty(scaled);
        qtyBtn.appendChild(numSpan);
        if (ing.unit) {
          const uSpan = document.createElement('span');
          uSpan.className = 'ing-unit';
          uSpan.textContent = ing.unit;
          qtyBtn.appendChild(uSpan);
        }
        qtyBtn.setAttribute('aria-label', ing.name + ' ' + formatQty(scaled) + (ing.unit ? ' ' + ing.unit : ''));
        qtyBtn.onclick = () => openScaleDialog(active, ing, scaled);
        li.appendChild(qtyBtn);
      } else {
        const staticSpan = document.createElement('span');
        staticSpan.className = 'ing-qty-static';
        staticSpan.textContent = ing.unit || t.uPinch;
        li.appendChild(staticSpan);
      }

      listEl.appendChild(li);
    }

    el('prepProgress').textContent = doneCount > 0
      ? formatMsg(t.doneCount, { done: doneCount, total: active.ingredients.length })
      : '';
    el('clearChecks').hidden = doneCount === 0;

    const stepsPanel = el('stepsPanel');
    if (active.steps) {
      stepsPanel.hidden = false;
      el('stepsText').textContent = active.steps;
    } else {
      stepsPanel.hidden = true;
      stepsPanel.open = false;
    }

    updateWakeUI();
  }

  function toggleCheck(cardId, ingId) {
    const arr = Array.isArray(state.checked[cardId]) ? [...state.checked[cardId]] : [];
    const idx = arr.indexOf(ingId);
    if (idx >= 0) arr.splice(idx, 1);
    else arr.push(ingId);
    state.checked[cardId] = arr;
    saveState();
    render();
  }

  el('clearChecks').onclick = () => {
    const active = getActiveCard();
    if (!active) return;
    const prev = [...(state.checked[active.id] || [])];
    if (!prev.length) return;
    state.checked[active.id] = [];
    saveState();
    render();
    showToast(dict().checksCleared, () => {
      state.checked[active.id] = prev;
      saveState();
      render();
    });
  };

  // Quick ratio chips & custom multiplier
  for (const chip of document.querySelectorAll('.ratio-chip')) {
    chip.onclick = () => {
      const active = getActiveCard();
      if (!active) return;
      const f = Number(chip.dataset.factor);
      if (Math.abs(f - 1) < 0.001) delete state.scales[active.id];
      else state.scales[active.id] = { factor: f, anchorId: null, anchorQty: null };
      saveState();
      render();
    };
  }

  el('factorReadout').onclick = () => {
    const active = getActiveCard();
    if (!active) return;
    const factor = (state.scales[active.id] || { factor: 1 }).factor || 1;
    openFactorDialog(active, factor);
  };

  // Copy scaled recipe as clean plain text
  async function copyText(text, okMsg) {
    const t = dict();
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        showToast(okMsg || t.copied);
        return true;
      }
    } catch {}
    // Fallback textarea copy
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      if (ok) {
        showToast(okMsg || t.copied);
        return true;
      }
    } catch {}
    return false;
  }

  el('copyRecipe').onclick = async () => {
    const active = getActiveCard();
    if (!active) return;
    const t = dict();
    const scaleInfo = state.scales[active.id] || { factor: 1 };
    const factor = scaleInfo.factor || 1;
    const isScaled = Math.abs(factor - 1) > 0.001;
    const lines = [isScaled ? active.title + ' (' + formatFactor(factor) + ')' : active.title];
    if (active.yieldText) {
      lines.push(isScaled ? formatMsg(t.yieldScaled, { yield: active.yieldText }) : active.yieldText);
    }
    for (const ing of active.ingredients) {
      if (ing.qty > 0) {
        lines.push('- ' + ing.name + ': ' + formatQty(ing.qty * factor) + (ing.unit ? ' ' + ing.unit : ''));
      } else {
        lines.push('- ' + ing.name + (ing.unit ? ': ' + ing.unit : ''));
      }
    }
    if (active.steps) lines.push('', active.steps);
    const ok = await copyText(lines.join('\n'), t.recipeCopied);
    if (!ok) showToast(t.copyFailed, null, 2400);
  };

  // Share tool URL inside Help dialog (R053 — never includes user recipes!)
  function publicToolUrl() {
    if (location.protocol === 'https:' || location.protocol === 'http:') {
      return location.origin + location.pathname;
    }
    return 'https://peterkuo.github.io/recipe-scale/';
  }

  el('shareApp').onclick = async () => {
    const t = dict();
    const url = publicToolUrl();
    const fallback = el('shareUrlFallback');
    if (navigator.share) {
      try {
        await navigator.share({ title: t.appTitle, url });
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }
    const ok = await copyText(url, t.copied);
    if (!ok) {
      fallback.value = url;
      fallback.hidden = false;
      fallback.focus();
      fallback.select();
      showToast(t.copyFailed, null, 2400);
    }
  };

  // Quick scale dialog (supports both ingredient-anchor scaling and direct multiplier input)
  let scalingTarget = null;
  function openScaleDialog(card, ing, currentScaled) {
    const t = dict();
    scalingTarget = { mode: 'ingredient', cardId: card.id, ing };
    el('scaleDialogTitle').textContent = t.scaleDialogTitle;
    el('scaleIngName').textContent = ing.name;
    const baseStr = formatQty(ing.qty) + (ing.unit ? ' ' + ing.unit : '');
    el('scaleBaseInfo').textContent = formatMsg(t.scaleCurrentBase, { qty: baseStr });
    el('scaleInput').value = formatQty(currentScaled);
    el('scaleUnit').textContent = ing.unit || '';
    el('scaleError').hidden = true;
    scaleDialog.showModal();
    setTimeout(() => {
      el('scaleInput').focus();
      el('scaleInput').select();
    }, 30);
  }
  function openFactorDialog(card, currentFactor) {
    const t = dict();
    scalingTarget = { mode: 'factor', cardId: card.id };
    el('scaleDialogTitle').textContent = t.factorDialogTitle;
    el('scaleIngName').textContent = card.title;
    el('scaleBaseInfo').textContent = t.factorCurrentBase;
    el('scaleInput').value = formatQty(currentFactor);
    el('scaleUnit').textContent = '×';
    el('scaleError').hidden = true;
    scaleDialog.showModal();
    setTimeout(() => {
      el('scaleInput').focus();
      el('scaleInput').select();
    }, 30);
  }
  el('scaleClose').onclick = () => scaleDialog.close();
  el('scaleCancel').onclick = () => scaleDialog.close();

  function stepScaleInput(delta) {
    const cur = Number(el('scaleInput').value);
    const fallbackBase = scalingTarget?.mode === 'factor' ? 1 : (scalingTarget?.ing?.qty || 1);
    const base = Number.isFinite(cur) && cur > 0 ? cur : fallbackBase;
    let step;
    if (scalingTarget?.mode === 'factor') {
      if (delta > 0) step = base >= 5 ? 0.5 : base >= 1 ? 0.25 : 0.1;
      else step = base > 5 ? 0.5 : base > 1 ? 0.25 : 0.1;
    } else if (delta > 0) {
      step = base >= 100 ? 10 : base >= 20 ? 5 : base >= 5 ? 1 : base >= 1 ? 0.5 : 0.1;
    } else {
      step = base > 100 ? 10 : base > 20 ? 5 : base > 5 ? 1 : base > 1 ? 0.5 : 0.1;
    }
    const next = Math.max(0.01, Math.round((base + delta * step) * 100) / 100);
    el('scaleInput').value = formatQty(next);
    el('scaleError').hidden = true;
  }
  el('scaleMinus').onclick = () => stepScaleInput(-1);
  el('scalePlus').onclick = () => stepScaleInput(1);

  el('scaleForm').onsubmit = event => {
    event.preventDefault();
    if (!scalingTarget) return;
    const val = Number(el('scaleInput').value);
    if (!Number.isFinite(val) || val <= 0) {
      el('scaleError').textContent = dict().scaleInvalid;
      el('scaleError').hidden = false;
      return;
    }
    if (scalingTarget.mode === 'factor') {
      const factor = Math.max(0.01, Math.min(100, val));
      if (Math.abs(factor - 1) < 0.001) delete state.scales[scalingTarget.cardId];
      else state.scales[scalingTarget.cardId] = { factor, anchorId: null, anchorQty: null };
    } else {
      const factor = computeFactor(scalingTarget.ing.qty, val);
      if (Math.abs(factor - 1) < 0.001) {
        delete state.scales[scalingTarget.cardId];
      } else {
        const clampedQty = Math.round((scalingTarget.ing.qty * factor + Number.EPSILON) * 10000) / 10000;
        state.scales[scalingTarget.cardId] = {
          factor,
          anchorId: scalingTarget.ing.id,
          anchorQty: clampedQty
        };
      }
    }
    saveState();
    scaleDialog.close();
    render();
  };

  // Recipe card editor dialog
  let editingCard = null;
  let deleteArmed = false;

  function addEditorRow(data = { name: '', qty: '', unit: '' }) {
    const t = dict();
    const row = document.createElement('div');
    row.className = 'editor-row';
    if (typeof data.id === 'string' && data.id) row.dataset.id = data.id;

    const nameIn = document.createElement('input');
    nameIn.type = 'text';
    nameIn.dataset.col = 'name';
    nameIn.maxLength = 80;
    nameIn.placeholder = t.colName;
    nameIn.value = data.name || '';
    nameIn.setAttribute('aria-label', t.colName);

    const qtyIn = document.createElement('input');
    qtyIn.type = 'number';
    qtyIn.inputMode = 'decimal';
    qtyIn.step = 'any';
    qtyIn.min = '0';
    qtyIn.dataset.col = 'qty';
    qtyIn.placeholder = t.colQty;
    qtyIn.value = data.qty === 0 || data.qty === '' || data.qty === null || data.qty === undefined ? '' : String(data.qty);
    qtyIn.setAttribute('aria-label', t.colQty);

    const unitIn = document.createElement('input');
    unitIn.type = 'text';
    unitIn.dataset.col = 'unit';
    unitIn.maxLength = 20;
    unitIn.placeholder = t.colUnit;
    unitIn.value = data.unit || '';
    unitIn.setAttribute('aria-label', t.colUnit);

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'row-del-btn';
    delBtn.textContent = '×';
    delBtn.setAttribute('aria-label', t.removeRow);
    delBtn.onclick = () => {
      if (el('editorRows').children.length > 1) row.remove();
      else {
        delete row.dataset.id;
        nameIn.value = '';
        qtyIn.value = '';
        unitIn.value = '';
      }
    };

    row.append(nameIn, qtyIn, unitIn, delBtn);
    el('editorRows').appendChild(row);
  }

  function openEditor(card = null) {
    const t = dict();
    editingCard = card;
    deleteArmed = false;
    el('editorTitle').textContent = card ? t.editorEditTitle : t.editorNewTitle;
    el('fieldTitle').value = card ? card.title : '';
    el('fieldYield').value = card ? (card.yieldText || '') : '';
    el('fieldSteps').value = card ? (card.steps || '') : '';
    el('importText').value = '';
    el('importText').placeholder = t.importPlaceholder;
    el('importBox').hidden = true;
    el('importError').hidden = true;
    el('editorError').hidden = true;

    const delBtn = el('deleteCardBtn');
    const dupBtn = el('duplicateCardBtn');
    delBtn.hidden = !card;
    dupBtn.hidden = !card;
    delBtn.textContent = t.deleteCard;
    delBtn.classList.remove('is-armed');

    el('editorRows').replaceChildren();
    if (card && card.ingredients.length) {
      for (const ing of card.ingredients) addEditorRow(ing);
    } else {
      addEditorRow();
      addEditorRow();
      addEditorRow();
    }
    editorDialog.showModal();
  }

  el('newCard').onclick = () => openEditor(null);
  el('emptyNew').onclick = () => openEditor(null);
  el('editCard').onclick = () => {
    const active = getActiveCard();
    if (active) openEditor(active);
  };
  el('editorClose').onclick = () => editorDialog.close();
  el('editorCancel').onclick = () => editorDialog.close();
  el('addRowBtn').onclick = () => addEditorRow();

  el('toggleImport').onclick = () => {
    el('importBox').hidden = !el('importBox').hidden;
    el('importError').hidden = true;
  };

  el('importBtn').onclick = () => {
    const parsed = parseIngredientLines(el('importText').value);
    if (!parsed.length) {
      el('importError').textContent = dict().importEmpty;
      el('importError').hidden = false;
      return;
    }
    // Remove untouched empty starter rows before appending parsed items
    for (const row of [...el('editorRows').children]) {
      const n = row.querySelector('[data-col="name"]').value.trim();
      const q = row.querySelector('[data-col="qty"]').value.trim();
      if (!n && !q) row.remove();
    }
    for (const item of parsed) addEditorRow(item);
    el('importText').value = '';
    el('importBox').hidden = true;
    el('importError').hidden = true;
  };

  function collectEditorCard(preserveIds = true) {
    const t = dict();
    const title = el('fieldTitle').value.trim();
    if (!title) return { error: t.needTitle };
    const ingredients = [];
    const usedIds = new Set();
    for (const row of el('editorRows').children) {
      const name = row.querySelector('[data-col="name"]').value.trim();
      const rawQty = row.querySelector('[data-col="qty"]').value.trim();
      const unit = row.querySelector('[data-col="unit"]').value.trim();
      if (!name) continue;
      const qtyNum = rawQty === '' ? 0 : Number(rawQty);
      let id = preserveIds && row.dataset.id ? row.dataset.id : makeUid('i');
      if (usedIds.has(id)) id = makeUid('i');
      usedIds.add(id);
      ingredients.push({
        id,
        name,
        qty: Number.isFinite(qtyNum) && qtyNum > 0 ? qtyNum : 0,
        unit
      });
    }
    if (!ingredients.length) return { error: t.needIngredient };
    return {
      card: {
        title,
        yieldText: el('fieldYield').value.trim(),
        steps: el('fieldSteps').value.trim(),
        ingredients
      }
    };
  }

  function reconcileScale(prevScale, prevCard, nextIngredients) {
    if (!prevScale || !Number.isFinite(prevScale.factor) || Math.abs(prevScale.factor - 1) <= 0.001) return null;
    if (!prevScale.anchorId) return prevScale;
    const prevIng = prevCard.ingredients.find(i => i.id === prevScale.anchorId);
    const nextIng = nextIngredients.find(i => i.id === prevScale.anchorId);
    if (prevIng && nextIng && nextIng.qty > 0 && Math.abs(nextIng.qty - prevIng.qty) < 1e-9) {
      return prevScale;
    }
    return null;
  }

  el('editorForm').onsubmit = event => {
    event.preventDefault();
    const res = collectEditorCard(true);
    if (res.error) {
      el('editorError').textContent = res.error;
      el('editorError').hidden = false;
      return;
    }
    const validIds = new Set(res.card.ingredients.map(i => i.id));
    if (editingCard && !editingCard.builtin) {
      const idx = state.cards.findIndex(c => c.id === editingCard.id);
      if (idx >= 0) {
        state.cards[idx] = { id: editingCard.id, builtin: false, ...res.card };
        const keptChecks = (state.checked[editingCard.id] || []).filter(id => validIds.has(id));
        if (keptChecks.length) state.checked[editingCard.id] = keptChecks;
        else delete state.checked[editingCard.id];
        const nextScale = reconcileScale(state.scales[editingCard.id], editingCard, res.card.ingredients);
        if (nextScale) state.scales[editingCard.id] = nextScale;
        else delete state.scales[editingCard.id];
        state.activeId = editingCard.id;
      }
    } else if (editingCard && editingCard.builtin) {
      // Editing a starter card converts it into a customized local card while preserving prep checks
      const newId = makeUid('card');
      state.cards.push({ id: newId, builtin: false, ...res.card });
      if (!state.hiddenBuiltins.includes(editingCard.id)) state.hiddenBuiltins.push(editingCard.id);
      const keptChecks = (state.checked[editingCard.id] || []).filter(id => validIds.has(id));
      if (keptChecks.length) state.checked[newId] = keptChecks;
      delete state.checked[editingCard.id];
      const nextScale = reconcileScale(state.scales[editingCard.id], editingCard, res.card.ingredients);
      if (nextScale) state.scales[newId] = nextScale;
      delete state.scales[editingCard.id];
      state.activeId = newId;
    } else {
      const newId = makeUid('card');
      state.cards.push({ id: newId, builtin: false, ...res.card });
      state.activeId = newId;
    }
    storageCorrupted = false;
    saveState();
    editorDialog.close();
    render();
  };

  el('duplicateCardBtn').onclick = () => {
    const res = collectEditorCard(false);
    if (res.error) {
      el('editorError').textContent = res.error;
      el('editorError').hidden = false;
      return;
    }
    const newId = makeUid('card');
    state.cards.push({ id: newId, builtin: false, ...res.card });
    state.activeId = newId;
    saveState();
    editorDialog.close();
    render();
  };

  el('deleteCardBtn').onclick = () => {
    const t = dict();
    if (!editingCard) return;
    if (!deleteArmed) {
      deleteArmed = true;
      el('deleteCardBtn').textContent = t.deleteConfirm;
      el('deleteCardBtn').classList.add('is-armed');
      return;
    }
    const deletedCard = editingCard;
    const prevCards = [...state.cards];
    const prevHidden = [...state.hiddenBuiltins];
    const prevScale = state.scales[deletedCard.id] ? { ...state.scales[deletedCard.id] } : null;
    const prevChecks = state.checked[deletedCard.id] ? [...state.checked[deletedCard.id]] : null;
    const prevActive = state.activeId;

    if (deletedCard.builtin) {
      if (!state.hiddenBuiltins.includes(deletedCard.id)) state.hiddenBuiltins.push(deletedCard.id);
    } else {
      state.cards = state.cards.filter(c => c.id !== deletedCard.id);
    }
    delete state.scales[deletedCard.id];
    delete state.checked[deletedCard.id];
    const remaining = allCards();
    state.activeId = remaining.length ? remaining[0].id : '';
    saveState();
    editorDialog.close();
    render();
    showToast(t.cardDeleted, () => {
      state.cards = prevCards;
      state.hiddenBuiltins = prevHidden;
      if (prevScale) state.scales[deletedCard.id] = prevScale;
      if (prevChecks) state.checked[deletedCard.id] = prevChecks;
      state.activeId = prevActive;
      saveState();
      render();
    });
  };

  function restoreStarterCards(fromHelp = false) {
    state.hiddenBuiltins = [];
    if (!getActiveCard()) state.activeId = BUILTIN_RECIPES[0].id;
    storageCorrupted = false;
    saveState();
    if (fromHelp && helpDialog.open) helpDialog.close();
    render();
    if (fromHelp) showToast(dict().builtinsRestored);
  }
  el('restoreBuiltins').onclick = () => restoreStarterCards(false);
  el('helpRestoreBuiltins').onclick = () => restoreStarterCards(true);

  // Translation & language switching
  function translate() {
    const code = currentLang();
    const t = messages[code] || messages.en;
    document.documentElement.lang = code;
    document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr';
    document.title = t.appTitle;
    language.options[0].textContent = t.auto;
    language.value = choice || 'auto';
    el('language').setAttribute('aria-label', t.language);
    el('help').setAttribute('aria-label', t.help);
    el('close').setAttribute('aria-label', t.close);
    el('scaleClose').setAttribute('aria-label', t.close);
    el('editorClose').setAttribute('aria-label', t.close);
    el('newCard').setAttribute('aria-label', t.newCard);
    for (const node of document.querySelectorAll('[data-text]')) {
      const key = node.dataset.text;
      if (t[key]) node.textContent = t[key];
    }
    const fb = el('feedback');
    if (fb) {
      const ver = typeof RELEASE === 'string' ? RELEASE : '';
      const params = new URLSearchParams({ app: 'recipe-scale', v: ver, lang: code });
      fb.setAttribute('href', 'https://peterkuo.github.io/webApps/feedback/?' + params.toString());
    }
    render();
  }

  language.onchange = () => {
    choice = matchLanguage(language.value);
    try {
      if (choice) localStorage.setItem(LANG_KEY, choice);
      else localStorage.removeItem(LANG_KEY);
    } catch {}
    if (location.protocol !== 'file:') {
      const url = new URL(location.href);
      url.searchParams.delete('lang');
      history.replaceState(null, '', url);
    }
    translate();
  };

  window.addEventListener('languagechange', () => {
    if (!choice) translate();
  });

  // Unified shortcuts: ? opens help, Esc closes dialog
  el('help').onclick = () => {
    el('shareUrlFallback').hidden = true;
    helpDialog.showModal();
  };
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    const tag = event.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (event.key === '?' && !helpDialog.open && !scaleDialog.open && !editorDialog.open) {
      event.preventDefault();
      el('shareUrlFallback').hidden = true;
      helpDialog.showModal();
    }
  });

  translate();
})();
