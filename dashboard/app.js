(() => {
  'use strict';
  const data = window.RADAR;
  const rows = data.rows;
  const bySlug = new Map(rows.map(row => [row.slug, row]));
  const $ = id => document.getElementById(id);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[char]));
  const number = new Intl.NumberFormat('en-US');
  const fmt = value => number.format(Math.round(value));
  const exactMoney = value => '$' + number.format(value);
  const money = value => {
    const absolute = Math.abs(value);
    if (absolute >= 1e9) return '$' + (value / 1e9).toFixed(2) + 'B';
    if (absolute >= 1e6) return '$' + (value / 1e6).toFixed(1) + 'M';
    if (absolute >= 1e3) return '$' + (value / 1e3).toFixed(0) + 'K';
    return '$' + Math.round(value);
  };
  const percent = value => value == null ? '—' : (value > 0 ? '+' : '') + value.toFixed(1) + '%';
  const categoryOf = row => row.category || 'Uncategorized';
  const boardMaximum = Math.max(...rows.map(row => row.implied_value_usd));
  let sortKey = 'rank';
  let direction = 1;
  let returnFocus = null;
  let returnHash = '';

  $('sourceLine').textContent = `SNAPSHOT ${data.as_of} · ${data.source}`;
  $('foot').textContent = `${data.as_of} · ${data.source}`;
  const stats = data.stats;
  $('stats').innerHTML = [
    ['SCANNED', fmt(stats.protocols_scanned)],
    ['PRE-TOKEN', fmt(stats.pre_token_count)],
    ['BOARD ROWS', fmt(stats.board_rows)],
    ['TOTAL IMPLIED', money(stats.total_implied_value_usd)],
    ['MEDIAN COMP', stats.median_multiple.toFixed(3) + '×']
  ].map(([label, value]) => `<div class="stat"><span>${label}</span><strong>${value}</strong></div>`).join('');
  $('calibration').textContent = `Global median ${stats.median_multiple.toFixed(3)}× across ${stats.calibration_comp_count} comps.`;
  for (const [id, values] of [
    ['category', [...new Set(rows.map(categoryOf))].sort()],
    ['chain', [...new Set(rows.flatMap(row => row.chains))].sort()]
  ]) {
    for (const value of values) $(id).add(new Option(value, value));
  }

  function renderLeaders(filtered) {
    const leaders = [...filtered].sort((a, b) => a.rank - b.rank).slice(0, 10);
    const maximum = leaders[0]?.implied_value_usd || 1;
    $('topBars').innerHTML = leaders.map(row => `
      <button type="button" class="topitem" data-detail="${esc(row.slug)}" aria-describedby="tip-${esc(row.slug)}">
        <span class="topname">${esc(row.name)}</span>
        <span class="track"><span class="fill" style="width:${100 * row.implied_value_usd / maximum}%"></span></span>
        <span class="topvalue">${money(row.implied_value_usd)}</span>
        <span class="charttip" id="tip-${esc(row.slug)}" role="tooltip">${exactMoney(row.implied_value_usd)} · ${esc(categoryOf(row))} · ${row.multiple_used.toFixed(3)}× comp</span>
      </button>`).join('') || '<p class="empty">No protocols match the current filters.</p>';
  }

  function render() {
    const query = $('search').value.trim().toLowerCase();
    const category = $('category').value;
    const chain = $('chain').value;
    const minimum = Number($('minTvl').value);
    const confidence = $('confidence').value;
    const watchOnly = $('watch').checked;
    const filtered = rows.filter(row =>
      (!query || row.name.toLowerCase().includes(query) || row.slug.toLowerCase().includes(query)) &&
      (!category || categoryOf(row) === category) && (!chain || row.chains.includes(chain)) &&
      row.tvl_usd >= minimum && (!confidence || row.confidence === confidence) && (!watchOnly || row.watchlist)
    );
    renderLeaders(filtered);
    filtered.sort((a, b) => {
      const left = a[sortKey];
      const right = b[sortKey];
      if (left == null && right != null) return 1;
      if (right == null && left != null) return -1;
      return ((left ?? 0) - (right ?? 0)) * direction || a.rank - b.rank;
    });
    $('count').textContent = `${fmt(filtered.length)} / ${rows.length} protocols`;
    document.querySelectorAll('[data-sort]').forEach(header => {
      const active = header.dataset.sort === sortKey;
      header.setAttribute('aria-sort', active ? direction === 1 ? 'ascending' : 'descending' : 'none');
      header.querySelector('.sortdir').textContent = active ? direction === 1 ? '↑' : '↓' : '↕';
    });
    $('rows').innerHTML = filtered.map(row => {
      const width = 100 * Math.log1p(row.implied_value_usd) / Math.log1p(boardMaximum);
      return `<tr class="${row.rank <= 3 ? 'toprow' : ''}" data-detail="${esc(row.slug)}" tabindex="0" aria-label="Open ${esc(row.name)} details">
        <td class="rank">${row.rank}</td>
        <td class="proto"><strong>${esc(row.name)}${row.watchlist ? '<span class="star" aria-label="Watchlist member"> ★</span>' : ''}</strong><small>${esc(row.slug)}</small></td>
        <td><span class="chip">${esc(categoryOf(row))}</span></td>
        <td class="chains" title="${esc(row.chains.join(', '))}">${row.chains.slice(0, 3).map(esc).join(', ') || '—'}${row.chains.length > 3 ? ' +' + (row.chains.length - 3) : ''}</td>
        <td class="num" title="${exactMoney(row.tvl_usd)}">${money(row.tvl_usd)}</td>
        <td class="num ${row.change_7d > 0 ? 'pos' : row.change_7d < 0 ? 'neg' : ''}">${percent(row.change_7d)}</td>
        <td class="num">${fmt(row.age_days)}d</td>
        <td class="num">${row.multiple_used.toFixed(3)}× <small class="muted">n=${row.category_comp_count}</small></td>
        <td class="value" title="${exactMoney(row.implied_value_usd)}"><strong>${money(row.implied_value_usd)}</strong><span class="track" aria-hidden="true"><i class="fill" style="width:${width}%"></i></span></td>
        <td><span class="badge ${row.confidence}" title="Confidence tier ${row.confidence}">${row.confidence}</span></td>
      </tr>`;
    }).join('') || '<tr><td colspan="10" class="empty">No protocols match the current filters.</td></tr>';
  }

  function stepChips(step) {
    const costs = step.match(/\$[\d,]+(?:[–−-]\$?[\d,]+)?/g) || [];
    const times = step.match(/\d+(?:[–−-]\d+)?(?:-minute| minutes?| weeks?)/g) || [];
    return [...new Set([...costs, ...times])].map(text => `<span class="stepchip">${esc(text)}</span>`).join('');
  }

  function openDetail(slug) {
    const row = bySlug.get(slug);
    if (!row) {
      closeDetail();
      return;
    }
    const dialog = $('detail');
    const wasOpen = dialog.open;
    if (!wasOpen) returnFocus = document.activeElement;
    $('detailBody').innerHTML = `
      <span class="label">RANK #${row.rank} · CATEGORY #${row.category_rank}</span>
      <h2 class="d-name" id="detailName">${esc(row.name)}</h2>
      <div class="d-slug">${esc(row.slug)} · ${esc(categoryOf(row))} · ${esc(row.chains.join(', '))}</div>
      <div class="d-value" title="${exactMoney(row.implied_value_usd)}">${money(row.implied_value_usd)}</div>
      <div class="d-band">SCENARIO BAND ${money(row.low_value_usd)} — ${money(row.high_value_usd)} · TIER ${row.confidence}</div>
      <section class="d-section"><h3>Model breakdown</h3>
        <div class="formula">
          <span>TVL</span><b>${money(row.tvl_usd)}</b>
          <span>Category comps</span><b>n=${row.category_comp_count}</b>
          <span>${row.category_comp_count ? 'Winsorized category median' : 'No category comps · global fallback'}</span><b>${row.category_median.toFixed(3)}×</b>
          <span>Category weight · n/(n+12)</span><b>${(100 * row.category_comp_count / (row.category_comp_count + 12)).toFixed(1)}%</b>
          <span>Global median</span><b>${stats.median_multiple.toFixed(3)}×</b>
          <span>Shrunk multiple · before final clamp</span><b>${row.category_shrunk_multiple.toFixed(3)}×</b>
          <span>Multiple used · clamped [0.03, 1.0]</span><b>${row.multiple_used.toFixed(3)}×</b>
          <span>Growth · ${percent(row.change_7d)} over 7D</span><b>${row.growth_multiplier.toFixed(3)}×</b>
          <span>Maturity · ${fmt(row.age_days)} days</span><b>${row.maturity_multiplier.toFixed(3)}×</b>
          <span>Breadth · ${row.chains.length} chains</span><b>${row.breadth_multiplier.toFixed(3)}×</b>
        </div>
        <p class="equation">${money(row.tvl_usd)} × ${row.multiple_used.toFixed(3)} × ${row.growth_multiplier.toFixed(3)} × ${row.maturity_multiplier.toFixed(3)} × ${row.breadth_multiplier.toFixed(3)} ≈ ${money(row.implied_value_usd)}</p>
      </section>
      <section class="d-section"><h3>Farm plan · budget and cadence</h3>
        <ol class="steps">${row.farm_steps.map(step => `<li>${esc(step)}<div class="stepmeta">${stepChips(step)}</div></li>`).join('')}</ol>
      </section>
      <section class="d-section"><h3>Protocol facts</h3><div class="formula">
        <span>Listed at</span><b>${esc(row.listed_at || 'Unknown · age defaults to 365d')}</b>
        <span>Category rank on board</span><b>#${row.category_rank}</b>
        <span>TVL share of board</span><b>${(row.board_tvl_share * 100).toFixed(2)}%</b>
        <span>Market cap snapshot</span><b>${row.mcap_usd == null ? 'Not recorded' : money(row.mcap_usd)}</b>
        <span>Token identifiers</span><b>${esc([row.symbol, row.gecko_id].filter(Boolean).join(' · ') || 'Not recorded')}</b>
        <span>Watchlist member</span><b>${row.watchlist ? 'Yes' : 'No'}</b>
      </div></section>`;
    if (!wasOpen) dialog.showModal();
    dialog.scrollTop = 0;
    $('close').focus();
  }

  function closeDetail() {
    if ($('detail').open) $('detail').close();
    if (returnFocus?.isConnected) returnFocus.focus();
  }

  function closeAndRestore() {
    closeDetail();
    if (location.hash.startsWith('#detail=')) {
      history.replaceState(null, '', location.pathname + location.search + returnHash);
    }
  }

  function navigateDetail(slug) {
    if (!location.hash.startsWith('#detail=')) returnHash = location.hash;
    const nextHash = '#detail=' + encodeURIComponent(slug);
    if (location.hash === nextHash) openDetail(slug);
    else location.hash = nextHash;
  }

  function applyHash() {
    const hash = location.hash.slice(1);
    let value;
    try { value = decodeURIComponent(hash.slice(hash.indexOf('=') + 1)); }
    catch { closeDetail(); return; }
    if (hash.startsWith('detail=')) openDetail(value);
    else {
      closeDetail();
      if (hash.startsWith('filter=')) {
        $('category').value = [...$('category').options].some(option => option.value === value) ? value : '';
      }
      render();
    }
  }

  document.querySelectorAll('[data-sort] button').forEach(button => button.addEventListener('click', () => {
    const next = button.closest('[data-sort]').dataset.sort;
    if (sortKey === next) direction *= -1;
    else { sortKey = next; direction = next === 'rank' ? 1 : -1; }
    render();
  }));
  for (const id of ['search', 'category', 'chain', 'minTvl', 'confidence', 'watch']) {
    $(id).addEventListener(id === 'search' ? 'input' : 'change', render);
  }
  document.addEventListener('click', event => {
    const target = event.target.closest('[data-detail]');
    if (target) navigateDetail(target.dataset.detail);
  });
  $('rows').addEventListener('keydown', event => {
    if ((event.key === 'Enter' || event.key === ' ') && event.target.matches('[data-detail]')) {
      event.preventDefault();
      navigateDetail(event.target.dataset.detail);
    }
  });
  $('close').addEventListener('click', closeAndRestore);
  $('detail').addEventListener('cancel', event => { event.preventDefault(); closeAndRestore(); });
  $('detail').addEventListener('click', event => { if (event.target === $('detail')) closeAndRestore(); });
  $('live').innerHTML = data.live.map(row => `<tr>
    <td class="proto"><strong>${esc(row.name)}</strong><small>${esc(row.slug)}</small></td>
    <td>${esc(categoryOf(row))}</td><td class="num">${money(row.tvl_usd)}</td>
    <td class="num">${money(row.mcap_usd)}</td><td class="num">${row.actual_multiple.toFixed(3)}×</td>
  </tr>`).join('');
  window.addEventListener('hashchange', applyHash);
  render();
  applyHash();
})();
