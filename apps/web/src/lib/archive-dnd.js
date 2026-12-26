function questionNumberFromZone(zone) {
  const el = zone.querySelector("[id*='question-number-']");
  if (!el?.id) return null;
  const match = el.id.match(/question-number-(\d+)/);
  return match ? Number(match[1]) : null;
}

function getZonePanel(zone, root) {
  const group = zone.dataset.dndGroup;
  if (group) {
    return root.querySelector(`.dnd-panel[data-dnd-group="${CSS.escape(group)}"]`);
  }
  const section = zone.closest("[class*='question-section']");
  return section?.querySelector('.dnd-panel') ?? null;
}

function panelAllowsDuplicates(panel) {
  return panel?.dataset.allowDuplicates === 'true';
}

function hiddenInput(zone) {
  return zone.querySelector('input[type="hidden"]');
}

function freeCard(panel, value) {
  if (!panel || !value) return;
  panel.querySelectorAll(`.dnd-card[data-value="${CSS.escape(value)}"]`).forEach((card) => {
    card.classList.remove('dnd-card-used');
  });
}

/**
 * Native HTML5 drag-and-drop used by IELTS_SO summary completion.
 * Drop onto an occupied blank returns the old card to the bank (no swap).
 */
export function bindArchiveDnd(root, options = {}, signal) {
  if (!root?.querySelector?.('.dnd-zone, .dnd-card')) return { applySaved() {} };

  const disabled = Boolean(options.disabled);
  // The page can hold several drag-and-drop blocks, and the zones of one may sit
  // far from its cards (headings: zones in the passage, cards beside the
  // questions), which is why `root` is the whole page. Each binder must only touch
  // its own block's elements, or every block reacts to every drop.
  const ownGroup = options.group || null;
  const owns = (el) =>
    !ownGroup ||
    (el.dataset?.dndGroup ?? el.closest?.('[data-dnd-group]')?.dataset.dndGroup) === ownGroup;
  const zonesOfGroup = () => [...root.querySelectorAll('.dnd-zone')].filter(owns);
  const cardsOfGroup = () => [...root.querySelectorAll('.dnd-card')].filter(owns);
  const panelsOfGroup = () => [...root.querySelectorAll('.dnd-panel')].filter(owns);
  let dragSourceZone = null;
  let selectedCard = null;

  const notify = (zone) => {
    const number = questionNumberFromZone(zone);
    const value = hiddenInput(zone)?.value ?? '';
    if (number && typeof options.onChange === 'function') {
      options.onChange(number, value);
    }
  };

  const removeFromZone = (zone, triggerChange = true) => {
    const input = hiddenInput(zone);
    const value = input?.value ?? '';
    if (!value) return;
    const panel = getZonePanel(zone, root);
    if (input) input.value = '';
    const placeholder = zone.querySelector('.dnd-drop-placeholder');
    const dropValue = zone.querySelector('.dnd-drop-value');
    if (placeholder) placeholder.style.display = '';
    if (dropValue) {
      dropValue.textContent = '';
      dropValue.style.display = 'none';
    }
    zone.classList.remove('dnd-drop-zone-filled');
    zone.removeAttribute('draggable');
    freeCard(panel, value);
    if (triggerChange) notify(zone);
  };

  const assignToZone = (zone, value, silent = false) => {
    if (!value) return;
    const panel = getZonePanel(zone, root);
    const input = hiddenInput(zone);
    const oldValue = input?.value ?? '';
    if (oldValue) freeCard(panel, oldValue);

    const card = panel?.querySelector(`.dnd-card[data-value="${CSS.escape(value)}"]`);
    const allowDuplicates = panelAllowsDuplicates(panel);
    const isZoneToZone = dragSourceZone && dragSourceZone !== zone;

    if (!allowDuplicates) {
      const group = zone.dataset.dndGroup;
      const peers = group
        ? root.querySelectorAll(`.dnd-zone[data-dnd-group="${CSS.escape(group)}"]`)
        : zone.closest("[class*='question-section']")?.querySelectorAll('.dnd-zone') ?? [];
      peers.forEach((peer) => {
        if (peer !== zone && hiddenInput(peer)?.value === value) removeFromZone(peer, true);
      });
    } else if (isZoneToZone && dragSourceZone) {
      removeFromZone(dragSourceZone, false);
    }

    const displayText = card?.dataset.text || value;
    if (input) input.value = value;
    const placeholder = zone.querySelector('.dnd-drop-placeholder');
    const dropValue = zone.querySelector('.dnd-drop-value');
    if (placeholder) placeholder.style.display = 'none';
    if (dropValue) {
      dropValue.textContent = displayText;
      dropValue.style.display = '';
    }
    zone.classList.add('dnd-drop-zone-filled');
    if (!disabled) zone.setAttribute('draggable', 'true');
    if (!allowDuplicates && card) card.classList.add('dnd-card-used');
    if (!silent) notify(zone);
  };

  const applySaved = (saved) => {
    if (!saved) return;
    zonesOfGroup().forEach((zone) => {
      const number = questionNumberFromZone(zone);
      if (!number) return;
      const next = saved[number] ?? saved[String(number)];
      const current = hiddenInput(zone)?.value ?? '';
      if (next !== undefined && String(next).trim()) {
        if (current !== String(next)) assignToZone(zone, String(next), true);
      }
    });
  };

  const add = (target, type, handler, opts) => {
    if (!target || disabled) return;
    target.addEventListener(type, handler, { ...opts, signal });
  };

  cardsOfGroup().forEach((card) => {
    if (!disabled) card.setAttribute('draggable', 'true');
    add(card, 'dragstart', (event) => {
      event.dataTransfer?.setData('text/plain', card.dataset.value || '');
      card.classList.add('dnd-card-dragging');
      dragSourceZone = null;
    });
    add(card, 'dragend', () => {
      card.classList.remove('dnd-card-dragging');
      zonesOfGroup().forEach((zone) => zone.classList.remove('dnd-drop-zone-over'));
    });
    add(card, 'click', () => {
      if (card.classList.contains('dnd-card-used')) return;
      if (selectedCard === card) {
        selectedCard.classList.remove('dnd-card-selected');
        selectedCard = null;
        return;
      }
      selectedCard?.classList.remove('dnd-card-selected');
      selectedCard = card;
      selectedCard.classList.add('dnd-card-selected');
    });
  });

  zonesOfGroup().forEach((zone) => {
    add(zone, 'dragstart', (event) => {
      const value = hiddenInput(zone)?.value;
      if (!value) {
        event.preventDefault();
        return;
      }
      event.dataTransfer?.setData('text/plain', value);
      dragSourceZone = zone;
    });
    add(zone, 'dragend', () => {
      dragSourceZone = null;
      zonesOfGroup().forEach((z) => z.classList.remove('dnd-drop-zone-over'));
    });
    add(zone, 'dragover', (event) => {
      event.preventDefault();
      zone.classList.add('dnd-drop-zone-over');
    });
    add(zone, 'dragleave', () => zone.classList.remove('dnd-drop-zone-over'));
    add(zone, 'drop', (event) => {
      event.preventDefault();
      zone.classList.remove('dnd-drop-zone-over');
      const value = event.dataTransfer?.getData('text/plain');
      if (value) assignToZone(zone, value);
      dragSourceZone = null;
    });
    add(zone, 'click', () => {
      if (!selectedCard?.closest('.dnd-panel')) return;
      const value = selectedCard.dataset.value;
      if (value) assignToZone(zone, value);
      selectedCard.classList.remove('dnd-card-selected');
      selectedCard = null;
    });
    add(zone, 'dblclick', () => {
      if (selectedCard) return;
      removeFromZone(zone);
    });
  });

  panelsOfGroup().forEach((panel) => {
    add(panel, 'dragover', (event) => {
      if (dragSourceZone) event.preventDefault();
    });
    add(panel, 'drop', (event) => {
      event.preventDefault();
      if (dragSourceZone) {
        removeFromZone(dragSourceZone);
        dragSourceZone = null;
      }
    });
  });

  applySaved(options.saved);
  return { applySaved };
}
