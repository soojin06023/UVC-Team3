// DHL planner screen. Plain JS, no build step: served by dhl-service at "/".
// URLs are relative (no leading slash) so the page also works behind the gateway under a prefix like /dhl/.

const STATUSES = ['BOOKED', 'PICKED_UP', 'IN_TRANSIT', 'HELD_AT_CUSTOMS', 'STRIKE', 'UNKNOWN', 'OUT_FOR_DELIVERY', 'DELIVERED', 'FAILED', 'RETURNED'];
const NEXT = { BOOKED: 'PICKED_UP', PICKED_UP: 'IN_TRANSIT', IN_TRANSIT: 'OUT_FOR_DELIVERY', HELD_AT_CUSTOMS: 'IN_TRANSIT', STRIKE: 'IN_TRANSIT', UNKNOWN: 'IN_TRANSIT', OUT_FOR_DELIVERY: 'DELIVERED', FAILED: 'OUT_FOR_DELIVERY' };
const REFRESH_MS = 5_000;

// Selected folder: scope → origin → destination (null = everything above it)
const state = { scope: null, origin: null, destination: null, status: '', attention: false, completedOpen: true, openShipment: null, highlight: null, expanded: new Set(['international', 'local']), tree: null };
const SCOPE_LABEL = { international: 'International', local: 'Local (Netherlands)' };

const $ = (sel) => document.querySelector(sel);

// Small line icons (instead of emoji), drawn with the current text colour
const ICONS = {
  alert: '<path d="M12 3 2 20h20L12 3z"/><path d="M12 10v4M12 17h.01"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  chevronRight: '<path d="m9 6 6 6-6 6"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  check: '<path d="m5 12 5 5 9-10"/>',
};
const icon = (name, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
// Names that read better than the code name; everything else: BOOKED → Booked, IN_TRANSIT → In transit
const LABELS = { STRIKE: 'Strikes in the region', UNKNOWN: 'Status unknown', strike: 'Strikes in the region', unknown: 'Status unknown' };
const label = (s) => LABELS[s] ?? s.toLowerCase().replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmt = (d) => (d ? new Date(d).toLocaleString('nl-NL', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '–');
const statusesFor = (scope) => (scope === 'local' ? STATUSES.filter((s) => s !== 'HELD_AT_CUSTOMS') : STATUSES);

async function api(path, options = {}) {
  const res = await fetch(path, {
    ...options,
    headers: options.body ? { 'Content-Type': 'application/json' } : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

function showMessage(text, kind = 'ok') {
  const el = $('#message');
  el.textContent = text;
  el.className = `message ${kind}`;
  clearTimeout(showMessage.timer);
  showMessage.timer = setTimeout(() => (el.textContent = ''), 4000);
}

// ---------- List ----------

// ---------- Overall status light ----------
// Green: all fine. Orange: late shipments or a service DHL talks to is unreachable. Red: open incidents.
// Click it to show only the shipments that need attention (in the selected folder); click again for all.

async function loadHealth() {
  try {
    const h = await api('shipments/health');
    const el = $('#health');
    el.className = `health ${h.level}${state.attention ? ' active' : ''}`;
    el.querySelector('.health-level').textContent = { green: 'All clear', orange: 'Attention', red: 'Action needed' }[h.level];
    el.querySelector('.health-text').textContent = h.problems.length ? h.problems.join(' · ') : 'All shipments on track';
    el.title = `${h.problems.length ? h.problems.join('\n') : 'Nothing needs attention'}\n\n${state.attention ? 'Click to show all shipments' : 'Click to show only shipments that need attention'}`;
  } catch {
    /* keep the last state */
  }
}

$('#health').addEventListener('click', () => {
  state.attention = !state.attention;
  closeDetail();
  renderTree();
  loadShipments();
});

// ---------- Route tree ----------

async function loadTree() {
  try {
    state.tree = await api('shipments/routes');
    renderTree();
  } catch (err) {
    showMessage(err.message, 'error');
  }
}

const keyOf = (scope, origin, destination) => [scope, origin, destination].filter(Boolean).join('|');

function renderTree() {
  const t = state.tree;
  if (!t) return;
  const q = $('#route-filter').value.trim().toLowerCase();
  const hit = (name) => !q || name.toLowerCase().includes(q);
  const selected = keyOf(state.scope, state.origin, state.destination);

  const node = (key, name, n, hasChildren, depth) => {
    const open = q || state.expanded.has(key);
    return `<div class="node ${key === selected ? 'selected' : ''} ${n.count ? '' : 'dim'}" data-key="${esc(key)}" style="--depth:${depth}">
      <span class="caret" data-toggle="${esc(key)}">${hasChildren ? icon(open ? 'chevronDown' : 'chevronRight') : ''}</span>
      <span class="dot ${n.openIncidents ? 'red' : n.late ? 'orange' : n.count ? 'green' : ''}"></span>
      <span class="name" title="${esc(name)}">${esc(name)}</span>
      ${n.openIncidents ? `<span class="warn" title="Open incidents">${icon('alert')}${n.openIncidents}</span>` : ''}
      ${n.late ? `<span class="late" title="Late shipments">${icon('clock')}${n.late}</span>` : ''}
      <span class="count">${n.count}</span>
    </div>`;
  };

  let html = `<ul>${`<li>${node('', 'All shipments', t, false, 0)}</li>`}`;
  for (const sc of t.scopes) {
    const origins = sc.origins
      .map((o) => ({ ...o, destinations: o.destinations.filter((d) => hit(d.name) || hit(o.name) || hit(SCOPE_LABEL[sc.scope])) }))
      .filter((o) => o.destinations.length);
    if (q && !origins.length && !hit(SCOPE_LABEL[sc.scope])) continue;
    const scKey = keyOf(sc.scope);
    html += `<li>${node(scKey, SCOPE_LABEL[sc.scope], sc, sc.origins.length > 0, 0)}`;
    if (q || state.expanded.has(scKey)) {
      html += '<ul>';
      for (const o of origins) {
        const oKey = keyOf(sc.scope, o.name);
        html += `<li>${node(oKey, `From ${o.name}`, o, true, 1)}`;
        if (q || state.expanded.has(oKey)) {
          html += `<ul>${o.destinations.map((d) => `<li>${node(keyOf(sc.scope, o.name, d.name), `→ ${d.name}`, d, false, 2)}</li>`).join('')}</ul>`;
        }
        html += '</li>';
      }
      html += '</ul>';
    }
    html += '</li>';
  }
  $('#tree').innerHTML = html + '</ul>';

  const where = [state.scope && SCOPE_LABEL[state.scope], state.origin && `From ${state.origin}`, state.destination && `→ ${state.destination}`].filter(Boolean);
  $('#crumbs').innerHTML = `<span class="trail">${where.length ? ['All shipments', ...where.slice(0, -1).map(esc)].join(' / ') : 'Overview'}</span><h1>${esc(where.at(-1) ?? 'All shipments')}${state.attention ? '<span class="attention-tag">Needs attention</span>' : ''}</h1>`;
}

function selectNode({ scope = null, origin = null, destination = null }) {
  Object.assign(state, { scope, origin, destination });
  if (scope) state.expanded.add(scope);
  if (origin) state.expanded.add(keyOf(scope, origin));
  closeDetail();
  fillStatusFilter();
  renderTree();
  loadShipments();
}

$('#tree').addEventListener('click', (e) => {
  const toggle = e.target.closest('[data-toggle]');
  if (toggle && toggle.textContent.trim()) {
    const key = toggle.dataset.toggle;
    state.expanded.has(key) ? state.expanded.delete(key) : state.expanded.add(key);
    return renderTree();
  }
  const n = e.target.closest('.node');
  if (!n) return;
  const [scope = null, origin = null, destination = null] = n.dataset.key ? n.dataset.key.split('|') : [];
  selectNode({ scope, origin, destination });
});

$('#route-filter').addEventListener('input', renderTree);

async function loadShipments() {
  const params = new URLSearchParams();
  for (const k of ['scope', 'origin', 'destination', 'status']) if (state[k]) params.set(k, state[k]);
  if (state.attention) params.set('attention', 'true');
  try {
    const shipments = await api(`shipments?${params}`);
    renderRows(shipments);
    loadTree();
    loadHealth();
    $('#refresh').textContent = `Updated ${new Date().toLocaleTimeString('nl-NL')}`;
  } catch (err) {
    showMessage(err.message, 'error');
  }
}

// ---------- Auto-processing progress bars ----------
// The server says how long each shipment has left (remainingMs of totalMs); the bars count down locally.

let barsFetchedAt = performance.now();
let refreshQueued = false;

function progressBar(s) {
  if (!s.auto) return '';
  if (s.auto.waiting) return `<div class="waiting" title="Auto-processing skips this shipment until the incident is resolved">Waiting for planner</div>`;
  return `<div class="progress" data-remaining="${s.auto.remainingMs}" data-total="${s.auto.totalMs}" title="Auto-processing moves this shipment to ${label(s.auto.next)}">
      <div class="progress-track"><div class="progress-fill"></div></div>
      <span class="progress-label"></span>
    </div>`;
}

function updateBars() {
  const elapsed = performance.now() - barsFetchedAt;
  let due = false;
  document.querySelectorAll('.progress').forEach((bar) => {
    const total = Number(bar.dataset.total);
    const left = Math.max(0, Number(bar.dataset.remaining) - elapsed);
    bar.querySelector('.progress-fill').style.width = `${Math.min(100, 100 - (left / total) * 100)}%`;
    bar.querySelector('.progress-label').textContent = left > 0 ? `Next step in ${Math.ceil(left / 1000)} s` : 'Moving…';
    if (left <= 0) due = true;
  });
  // A delivered shipment whose linger time is up moves down to Completed
  if (lastList.some((s) => !shownCompleted.has(s.shipmentNo) && isCompleted(s))) drawRows();
  // Pick up the new status right after the server moved it (it checks every second)
  if (due && !refreshQueued) {
    refreshQueued = true;
    setTimeout(() => refresh(true).finally(() => (refreshQueued = false)), 1200);
  }
}
setInterval(updateBars, 200);

// One line per party: name (cut off with … when too long, full name on hover) and city, country below
function partyCell(p) {
  const city = p.address.split(',').pop().trim();
  return `<td class="party" title="${esc(p.name)}\n${esc(p.address)} (${esc(p.country)})"><div class="party-name">${esc(p.name)}</div><div class="sub">${esc(city)}, ${esc(p.country)}</div></td>`;
}

// ---------- Shipment table: Ongoing on top, Completed below ----------
// A delivered (or returned) shipment stays among the ongoing ones for LINGER_MS, so you see it arrive,
// then moves to the Completed section.

const LINGER_MS = 6000;
let lastList = [];

const finishedFor = (s) => (s.finishedAgoMs ?? -1) + (performance.now() - barsFetchedAt);
const isCompleted = (s) => s.finishedAgoMs !== null && s.finishedAgoMs !== undefined && finishedFor(s) >= LINGER_MS;

function rowHtml(s, completed) {
  const last = s.events[0];
  const late = s.eta && !s.deliveredAt && new Date(s.eta) < new Date();
  const lingering = !completed && s.finishedAgoMs !== null && s.finishedAgoMs !== undefined;
  const options = statusesFor(s.scope)
    .map((st) => `<option value="${st}" ${st === s.status ? 'selected' : ''}>${label(st)}</option>`)
    .join('');
  const next = NEXT[s.status];
  const tone = s.incidents.length ? 'tone-red' : late ? 'tone-amber' : completed || lingering ? 'tone-done' : 'tone-ok';
  const classes = [tone, s.shipmentNo === state.highlight ? 'new' : '', completed ? 'completed' : '', lingering ? 'lingering' : '', completed && justMoved.has(s.shipmentNo) ? 'arrived' : ''];
  return `
    <tr data-no="${esc(s.shipmentNo)}" class="${classes.join(' ')}">
      <td class="no">${esc(s.shipmentNo)}${s.incidents.length ? `<span class="row-alert" title="Open incident">${icon('alert')}</span>` : ''}</td>
      ${partyCell(s.sender)}
      ${partyCell(s.receiver)}
      <td class="nowrap">${esc(s.sourceOrderNo)} <span class="prio ${esc(s.priority)}" title="Priority">${esc(s.priority)}</span><div class="sub">${s._count.lines} line(s), ${s.weightKg} kg</div></td>
      <td><span class="badge ${esc(s.status)}">${label(s.status)}</span>${lingering ? '<div class="linger-note">Moving to Completed…</div>' : progressBar(s)}</td>
      <td class="nowrap ${late ? 'late' : ''}">${fmt(s.eta)}</td>
      <td class="last" title="${esc(last?.location ?? '')}">${last ? `<div class="nowrap">${fmt(last.occurredAt)}</div><div class="sub cut">${esc(last.location)}</div>` : '–'}</td>
      <td>
        <div class="actions" data-stop>
          <select data-action="set">${options}</select>
          ${s.incidents.length
            ? `<button class="primary resolve-btn" data-action="resolve" title="Resolve the open ${esc(s.incidents.map((i) => i.type).join(', '))} incident">Resolve incident</button>`
            : `<button class="primary" data-action="advance" ${next ? '' : 'disabled'} title="${next ? `Move to ${label(next)}` : 'No next step'}">Next step</button>`}
        </div>
      </td>
    </tr>`;
}

const justMoved = new Set();
let shownCompleted = new Set();
let lingeringShown = new Set();

function renderRows(shipments) {
  barsFetchedAt = performance.now();
  lastList = shipments;
  drawRows();
}

/** Draws both sections from the last fetched list (also called when a delivered shipment's linger time is up). */
function drawRows() {
  const ongoing = lastList.filter((s) => !isCompleted(s));
  const completed = lastList.filter(isCompleted).sort((a, b) => a.finishedAgoMs - b.finishedAgoMs); // most recent first
  // Rows that were lingering in Ongoing and now moved down get a short highlight
  justMoved.clear();
  for (const s of completed) if (lingeringShown.has(s.shipmentNo)) justMoved.add(s.shipmentNo);
  shownCompleted = new Set(completed.map((s) => s.shipmentNo));
  lingeringShown = new Set(ongoing.filter((s) => s.finishedAgoMs !== null && s.finishedAgoMs !== undefined).map((s) => s.shipmentNo));

  $('#empty').hidden = lastList.length > 0;
  $('#rows').innerHTML =
    `<tr class="section"><td colspan="8">Ongoing <span class="count">${ongoing.length}</span></td></tr>` +
    (ongoing.length ? ongoing.map((s) => rowHtml(s, false)).join('') : '<tr class="section-empty"><td colspan="8">No ongoing shipments here.</td></tr>') +
    (completed.length
      ? `<tr class="section completed-head" data-toggle-completed><td colspan="8"><span class="caret">${icon(state.completedOpen ? 'chevronDown' : 'chevronRight')}</span>Completed <span class="section-sub">delivered or returned</span><span class="count">${completed.length}</span></td></tr>` +
        (state.completedOpen ? completed.map((s) => rowHtml(s, true)).join('') : '')
      : '');
  renderKpis();
  updateBars();
}

// Key figures for the selected folder (from the list on screen)
function renderKpis() {
  const active = lastList.filter((s) => !['DELIVERED', 'RETURNED'].includes(s.status));
  const late = active.filter((s) => s.eta && new Date(s.eta) < new Date()).length;
  const incidents = lastList.filter((s) => s.incidents.length).length;
  const moving = active.filter((s) => ['PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY'].includes(s.status)).length;
  const delivered = lastList.filter((s) => s.status === 'DELIVERED').length;
  const part = (value, name, tone = '') => `<span class="${value && tone ? tone : ''}"><b>${value}</b> ${name}</span>`;
  $('#kpis').innerHTML = [
    part(active.length, 'ongoing'),
    part(moving, 'on the road'),
    part(incidents, incidents === 1 ? 'open incident' : 'open incidents', 'red'),
    part(late, 'late', 'amber'),
    part(delivered, 'delivered'),
  ].join('<span class="sep">·</span>');
}

async function setStatus(shipmentNo, status, location, note) {
  try {
    await api(`shipments/${encodeURIComponent(shipmentNo)}/status`, {
      method: 'POST',
      body: JSON.stringify({ status, ...(location ? { location } : {}), ...(note ? { note } : {}) }),
    });
    showMessage(`${shipmentNo} is now ${label(status)}`);
  } catch (err) {
    showMessage(err.message, 'error');
  }
  await refresh();
}

async function advance(shipmentNo) {
  try {
    const s = await api(`shipments/${encodeURIComponent(shipmentNo)}/advance`, { method: 'POST', body: '{}' });
    showMessage(`${shipmentNo} is now ${label(s.status)}`);
  } catch (err) {
    showMessage(err.message, 'error');
  }
  await refresh();
}

// ---------- Automation, intake and control tower ----------

async function loadAutomation() {
  try {
    const a = await api('automation');
    $('#auto-enabled').checked = a.autoProcessing.enabled;
    const step = String(a.autoProcessing.stepSeconds);
    if (![...$('#auto-step').options].some((o) => o.value === step)) $('#auto-step').insertAdjacentHTML('beforeend', `<option value="${step}">${step} s</option>`);
    $('#auto-step').value = step;

    const sources = a.intake.sources.length
      ? a.intake.sources.map((src) => {
          const r = a.intake.lastRun?.results.find((x) => x.source === src);
          return `<span class="${r && !r.ok ? 'bad' : ''}">${esc(src)}${r ? (r.ok ? ' ✓' : ` ✗ ${esc(r.error)}`) : ''}</span>`;
        }).join(', ')
      : 'none configured (other services can push to POST /transport-requests)';
    const ct = a.controlTower;
    const push = ct.url
      ? `pushing to ${esc(ct.url)}${ct.lastPush ? (ct.lastPush.ok ? ' ✓' : ` <span class="bad">✗ ${esc(ct.lastPush.error)}</span>`) : ''}`
      : 'push off (set CONTROL_TOWER_URL)';
    $('#connections').innerHTML = `
      <div><strong>Incoming from services:</strong> ${sources}</div>
      <div><strong>Control tower:</strong> ${push} · pull feed at <code>GET /status-feed</code></div>`;
  } catch {
    /* automation info is optional on the screen */
  }
}

async function saveAutomation(changes) {
  try {
    await api('automation', { method: 'PUT', body: JSON.stringify(changes) });
    showMessage(changes.enabled === false ? 'Auto-processing paused' : 'Auto-processing on');
  } catch (err) {
    showMessage(err.message, 'error');
  }
  loadAutomation();
  loadShipments(); // bars appear, restart or disappear
}

$('#auto-enabled').addEventListener('change', (e) => saveAutomation({ enabled: e.target.checked }));
$('#auto-step').addEventListener('change', (e) => e.target.blur() || saveAutomation({ stepSeconds: Number(e.target.value), enabled: $('#auto-enabled').checked }));

$('#simulate').addEventListener('click', async () => {
  try {
    const s = await api('transport-requests/simulate', { method: 'POST', body: '{}' });
    showMessage(`${s.shipmentNo} received from ${s.sender.name} (order ${s.sourceOrderNo})`);
    state.highlight = s.shipmentNo;
    selectNode({ scope: s.scope });
  } catch (err) {
    showMessage(err.message, 'error');
  }
});

// ---------- New shipment (receive a transport request) ----------

let parties = [];

function lineRow() {
  return `<div class="line-row">
    <input name="sku" placeholder="SKU, e.g. MUG-RED" required />
    <input name="quantity" type="number" min="1" value="1" required />
    <button type="button" class="secondary" data-remove-line title="Remove">×</button>
  </div>`;
}

async function openNewShipment() {
  state.openShipment = null;
  try {
    parties = await api('parties');
  } catch (err) {
    return showMessage(err.message, 'error');
  }
  const partyOptions = parties.map((p) => `<option value="${p.id}">${esc(p.name)} (${esc(p.country)}, ${esc(p.role)})</option>`).join('');
  $('#detail-body').innerHTML = `
    <h2>New shipment</h2>
    <p class="sub">Register a transport request from a sending service. It starts as Booked.</p>
    <form id="new-form">
      <label>Sender <select name="senderId" required>${partyOptions}</select></label>
      <label>Receiver <select name="receiverId" required>${partyOptions}</select></label>
      <div class="scope-hint" id="scope-hint"></div>
      <div class="row-2">
        <label>Order number <input name="sourceOrderNo" placeholder="SUP-0103, WH-0413, PRZ-0032" required /></label>
        <label>Priority <select name="priority"><option>B2B</option><option selected>B2C</option></select></label>
      </div>
      <div class="row-3">
        <label>Length (cm) <input name="lengthCm" type="number" min="0.1" step="0.1" required /></label>
        <label>Width (cm) <input name="widthCm" type="number" min="0.1" step="0.1" required /></label>
        <label>Height (cm) <input name="heightCm" type="number" min="0.1" step="0.1" required /></label>
      </div>
      <label>Weight (kg) <input name="weightKg" type="number" min="0.01" step="0.01" required /></label>
      <div class="row-2">
        <label>Planned pickup <input name="plannedPickupAt" type="datetime-local" /></label>
        <label>ETA <input name="eta" type="datetime-local" /></label>
      </div>
      <label>Items</label>
      <div id="lines">${lineRow()}</div>
      <button type="button" class="secondary" id="add-line">+ Add item</button>
      <button class="primary" type="submit">Register shipment</button>
    </form>`;
  $('#detail').hidden = false;

  const form = $('#new-form');
  const receiver = form.elements.receiverId;
  if (parties[1]) receiver.value = String(parties[1].id);
  const updateHint = () => {
    const from = parties.find((p) => p.id === Number(form.elements.senderId.value));
    const to = parties.find((p) => p.id === Number(receiver.value));
    const local = from?.country === 'NL' && to?.country === 'NL';
    $('#scope-hint').textContent = `This will be a ${local ? 'Local (Netherlands)' : 'International'} shipment.`;
  };
  form.addEventListener('change', updateHint);
  updateHint();

  $('#add-line').addEventListener('click', () => $('#lines').insertAdjacentHTML('beforeend', lineRow()));
  $('#lines').addEventListener('click', (e) => {
    if (e.target.dataset.removeLine !== undefined && $('#lines').children.length > 1) e.target.closest('.line-row').remove();
  });

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = new FormData(form);
    const skus = f.getAll('sku');
    const quantities = f.getAll('quantity');
    const toIso = (v) => (v ? new Date(v).toISOString() : undefined);
    const body = {
      senderId: f.get('senderId'),
      receiverId: f.get('receiverId'),
      sourceOrderNo: f.get('sourceOrderNo'),
      priority: f.get('priority'),
      lengthCm: f.get('lengthCm'),
      widthCm: f.get('widthCm'),
      heightCm: f.get('heightCm'),
      weightKg: f.get('weightKg'),
      plannedPickupAt: toIso(f.get('plannedPickupAt')),
      eta: toIso(f.get('eta')),
      lines: skus.map((sku, i) => ({ sku, quantity: quantities[i] })),
    };
    try {
      const created = await api('shipments', { method: 'POST', body: JSON.stringify(body) });
      showMessage(`${created.shipmentNo} registered as Booked`);
      state.highlight = created.shipmentNo;
      selectNode({ scope: created.scope });
      await openDetail(created.shipmentNo);
    } catch (err) {
      showMessage(err.message, 'error');
    }
  });
}

// "Resolve incident" button: resolves every open incident of the shipment.
// A customs hold then goes back to In transit and a failed delivery is retried (server side).
async function resolveOpenIncidents(shipmentNo) {
  try {
    const s = await api(`shipments/${encodeURIComponent(shipmentNo)}`);
    let latest = s;
    for (const i of s.incidents.filter((x) => x.status === 'open')) {
      latest = await api(`shipments/${encodeURIComponent(shipmentNo)}/incidents/${i.id}/resolve`, { method: 'POST', body: '{}' });
    }
    showMessage(`${shipmentNo} resolved, now ${label(latest.status)}`);
  } catch (err) {
    showMessage(err.message, 'error');
  }
  await refresh();
}

// ---------- Detail panel ----------

const toLocalInput = (d) => (d ? new Date(new Date(d).getTime() - new Date(d).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '');

async function openDetail(shipmentNo) {
  state.openShipment = shipmentNo;
  try {
    const s = await api(`shipments/${encodeURIComponent(shipmentNo)}`);
    renderDetail(s);
    $('#detail').hidden = false;
  } catch (err) {
    showMessage(err.message, 'error');
  }
}

function renderDetail(s) {
  const options = statusesFor(s.scope).map((st) => `<option value="${st}" ${st === s.status ? 'selected' : ''}>${label(st)}</option>`).join('');
  $('#detail-body').innerHTML = `
    <h2>${esc(s.shipmentNo)}</h2>
    <span class="badge ${esc(s.status)}">${label(s.status)}</span>
    <span class="sub">${SCOPE_LABEL[s.scope]} · ${esc(s.priority)}</span>

    <h3>Shipment</h3>
    <dl>
      <dt>From</dt><dd>${esc(s.sender.name)}<div class="sub">${esc(s.sender.address)}</div></dd>
      <dt>To</dt><dd>${esc(s.receiver.name)}<div class="sub">${esc(s.receiver.address)}</div></dd>
      <dt>Order</dt><dd>${esc(s.sourceOrderNo)}</dd>
      <dt>Package</dt><dd>${s.lengthCm}×${s.widthCm}×${s.heightCm} cm, ${s.weightKg} kg</dd>
      <dt>Contents</dt><dd>${s.lines.map((l) => `${l.quantity}× ${esc(l.sku)}`).join('<br>')}</dd>
      <dt>Delivered</dt><dd>${fmt(s.deliveredAt)}</dd>
    </dl>

    <h3>Change status</h3>
    <form id="status-form">
      <label>New status <select name="status">${options}</select></label>
      <label>Location <input name="location" placeholder="${s.scope === 'local' ? 'e.g. Sorting centre Goes' : 'e.g. Schiphol customs'}" /></label>
      <label>Note <input name="note" placeholder="Optional" /></label>
      <button class="primary" type="submit">Save status</button>
    </form>

    <h3>Planning</h3>
    <form id="plan-form">
      <label>Planned pickup <input type="datetime-local" name="plannedPickupAt" value="${toLocalInput(s.plannedPickupAt)}" /></label>
      <label>ETA <input type="datetime-local" name="eta" value="${toLocalInput(s.eta)}" /></label>
      <label>Priority
        <select name="priority">${['B2B', 'B2C'].map((p) => `<option ${p === s.priority ? 'selected' : ''}>${p}</option>`).join('')}</select>
      </label>
      <button class="secondary" type="submit">Save planning</button>
    </form>

    <h3>Incidents</h3>
    ${s.incidents.length ? s.incidents.map((i) => `
      <div class="incident ${esc(i.status)}"><strong>${label(i.type)}</strong> (${esc(i.effect)}) at ${esc(i.location)} · ${esc(i.status)}
        ${i.status === 'open' ? `<button class="secondary resolve" data-incident="${i.id}">Resolve</button>` : ''}
        <div class="sub">Reported ${fmt(i.reportedAt)}${i.resolvedAt ? `, resolved ${fmt(i.resolvedAt)}` : ''}</div></div>`).join('') : '<p class="sub">None</p>'}
    <form id="incident-form" class="incident-form">
      <div class="row-3">
        <label>Exception <select name="type">${['damage', 'delay', 'capacity', 'failed', 'strike', 'unknown', ...(s.scope === 'international' ? ['customs'] : [])].map((t) => `<option value="${t}">${label(t)}</option>`).join('')}</select></label>
        <label>Effect <select name="effect">${['time', 'quality', 'amount'].map((e) => `<option value="${e}">${label(e)}</option>`).join('')}</select></label>
        <label>Location <input name="location" placeholder="Optional" /></label>
      </div>
      <button class="secondary" type="submit">Report exception</button>
    </form>

    <h3>Tracking history</h3>
    <ul class="timeline">
      ${s.events.map((e) => `<li><strong>${label(e.status)}</strong> · ${esc(e.location)}<div class="sub">${fmt(e.occurredAt)}${e.note ? ` · ${esc(e.note)}` : ''}</div></li>`).join('')}
    </ul>`;

  $('#status-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = new FormData(ev.target);
    await setStatus(s.shipmentNo, f.get('status'), f.get('location').trim(), f.get('note').trim());
  });

  $('#detail-body').querySelectorAll('.resolve').forEach((btn) =>
    btn.addEventListener('click', async () => {
      try {
        await api(`shipments/${encodeURIComponent(s.shipmentNo)}/incidents/${btn.dataset.incident}/resolve`, { method: 'POST', body: '{}' });
        showMessage(`Incident on ${s.shipmentNo} resolved`);
      } catch (err) {
        showMessage(err.message, 'error');
      }
      await refresh();
    }),
  );

  $('#incident-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = new FormData(ev.target);
    try {
      await api(`shipments/${encodeURIComponent(s.shipmentNo)}/incidents`, {
        method: 'POST',
        body: JSON.stringify({ type: f.get('type'), effect: f.get('effect'), ...(f.get('location').trim() ? { location: f.get('location').trim() } : {}) }),
      });
      showMessage(`Exception reported on ${s.shipmentNo}`);
    } catch (err) {
      showMessage(err.message, 'error');
    }
    await refresh();
  });

  $('#plan-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = new FormData(ev.target);
    const toIso = (v) => (v ? new Date(v).toISOString() : null);
    try {
      await api(`shipments/${encodeURIComponent(s.shipmentNo)}`, {
        method: 'PATCH',
        body: JSON.stringify({ eta: toIso(f.get('eta')), plannedPickupAt: toIso(f.get('plannedPickupAt')), priority: f.get('priority') }),
      });
      showMessage(`Planning of ${s.shipmentNo} saved`);
    } catch (err) {
      showMessage(err.message, 'error');
    }
    await refresh();
  });
}

function closeDetail() {
  state.openShipment = null;
  $('#detail').hidden = true;
}

// auto = true for the timed refresh: then the panel isn't re-rendered while someone is typing in it
async function refresh(auto = false) {
  await loadShipments();
  loadAutomation();
  if (state.openShipment && !(auto && $('#detail').contains(document.activeElement))) await openDetail(state.openShipment);
}

// ---------- Events ----------

$('#new-shipment').addEventListener('click', openNewShipment);

function fillStatusFilter() {
  const select = $('#status-filter');
  if (!statusesFor(state.scope).includes(state.status)) state.status = '';
  select.innerHTML = '<option value="">All</option>' + statusesFor(state.scope).map((s) => `<option value="${s}" ${s === state.status ? 'selected' : ''}>${label(s)}</option>`).join('');
}

$('#status-filter').addEventListener('change', (e) => {
  state.status = e.target.value;
  loadShipments();
});

$('#rows').addEventListener('change', (e) => {
  if (e.target.dataset.action !== 'set') return;
  e.target.blur();
  setStatus(e.target.closest('tr').dataset.no, e.target.value);
});

$('#rows').addEventListener('click', (e) => {
  const row = e.target.closest('tr');
  if (!row) return;
  if (row.matches('[data-toggle-completed]')) {
    state.completedOpen = !state.completedOpen;
    return drawRows();
  }
  if (!row.dataset.no) return;
  if (e.target.dataset.action === 'advance') return advance(row.dataset.no);
  if (e.target.dataset.action === 'resolve') return resolveOpenIncidents(row.dataset.no);
  if (e.target.closest('[data-stop]')) return; // clicks on the dropdown shouldn't open the panel
  openDetail(row.dataset.no);
});

$('#close-detail').addEventListener('click', closeDetail);

fillStatusFilter();
loadShipments();
loadAutomation();
// Picks up changes made elsewhere (another browser, the API, a reseed)
setInterval(() => {
  const busy = document.activeElement && document.activeElement.tagName === 'SELECT';
  if (!busy) refresh(true);
}, REFRESH_MS);
