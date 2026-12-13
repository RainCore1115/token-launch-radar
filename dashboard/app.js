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
  const ev = data.evidence, cv = ev.valuation.cv, oof = ev.odds.oof;
  const dec = (v, n = 3) => v == null ? '—' : v.toFixed(n);
  const pct = v => v == null ? '—' : (v * 100).toFixed(1) + '%';
  $('evidenceTiles').innerHTML = [
    ['ACCOUNTED', `${ev.accounted.accounted} / ${ev.accounted.total}`, 'Mutually exclusive · every protocol'],
    ['HELD-OUT MEDIAN ERROR', dec(cv.median_abs_log10_error) + ' dex', 'Median |log10(pred / actual)|'],
    ['SCENARIO COVERAGE', pct(cv.band_coverage), 'Held-out actual within 0.45–2.2×'],
    ['ODDS OOF AUC / BRIER', `${dec(oof.auc)} / ${dec(oof.brier)}`, 'Snapshot token-recorded diagnostic'],
    ['BOOTSTRAP', `${ev.bootstrap.B} resamples`, `Category strata · seed ${ev.bootstrap.seed}`]
  ].map(([label, value, note]) => `<div class="evidence-tile"><span>${label}</span><strong>${value}</strong><small>${note}</small></div>`).join('');
  const table = (heads, items) => `<table><thead><tr>${heads.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${items.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  const buckets = { board_candidate: 'Board candidate', live_token_comp: 'Live-token comp', has_token_not_comp: 'Token, not comp', excluded_category: 'Excluded category/name', pre_token_not_selected: 'Pre-token outside TVL selection' };
  const a = ev.farm_assumptions;
  $('evidenceTables').innerHTML = `
    <div><h3>${ev.accounted.total} protocols, one bucket each</h3>${table(['Bucket', 'Count'], Object.entries(ev.accounted.counts).map(([b, n]) => [buckets[b], n]))}
      <p>Priority: ${esc(ev.accounted.priority)}. Calibration uses exactly the live-token comp bucket.</p>
      ${table(['Bucket / reason', 'Count'], ev.accounted.breakdown.map(r => [buckets[r.bucket] + ' / ' + r.reason, r.count]))}
      <p>${esc(ev.accounted.exclusion_rule)}</p></div>
    <div><h3>Single-snapshot valuation validation</h3>${table(['Evaluation', 'n', 'Median log error', 'Median APE', 'Band coverage'], [
      ['Pooled 5-fold', cv.n, dec(cv.median_abs_log10_error), pct(cv.median_ape), pct(cv.band_coverage)],
      ['Age split', ev.valuation.age_split.n, dec(ev.valuation.age_split.median_abs_log10_error), pct(ev.valuation.age_split.median_ape), pct(ev.valuation.age_split.band_coverage)],
      ...cv.folds.map(f => [`Fold ${f.fold} (${f.train_n} train)`, f.n, dec(f.median_abs_log10_error), pct(f.median_ape), pct(f.band_coverage)])])}
      <p>${esc(ev.valuation.prediction)}. ${esc(ev.valuation.fold_method)}. Age cutoff ${esc(ev.valuation.age_split.cutoff_listed_at.slice(0, 10))}; ${ev.valuation.age_split.train_n} old train / ${ev.valuation.age_split.n} recent test; ${ev.valuation.age_split.missing_dates_excluded} missing dates excluded. All market caps and TVL are from one snapshot; this is pseudo walk-forward.</p>
      <h3>Token-recorded propensity diagnostic</h3>${table(['Evaluation', 'AUC', 'Brier', 'Log loss', 'Base rate'], [['In-sample', ev.odds.in_sample], ['Pooled OOF', oof]].map(([label, m]) => [label, dec(m.auc), dec(m.brier), dec(m.log_loss), pct(m.base_rate)]))}
      <p>Logistic regression: log10 TVL, age, chain count, 7D change (missing=0) and missing indicator. Training-only standardization; LR ${ev.odds.training.learning_rate}, ${ev.odds.training.iterations} iterations, L2 ${ev.odds.training.l2}. Board scores use full-data refit. ${esc(ev.odds.interpretation)}</p>
      <h3>Fixed farm assumptions · USD / transaction</h3>${table(['Chain type', 'Gas', 'Fees'], Object.entries(a.chain_type_costs).map(([type, c]) => [type, exactMoney(c.gas_per_transaction_usd), exactMoney(c.fees_per_transaction_usd)]))}
      <p>${esc(a.label)} ${a.weeks}-week usage budget; ${exactMoney(a.hourly_time_usd)}/hour; ${a.entry_exit_transactions} entry/exit transactions plus category activity. ${esc(a.total_cost_formula)} ${esc(a.chain_selection)}</p>
      <p>Bootstrap: ${esc(ev.bootstrap.scope)} Rank and implied quantiles use ${esc(ev.bootstrap.quantiles)}. Full audit data: <a href="../board.json">board.json</a>; compact evidence: <a href="00-evidence.json">JSON</a>.</p></div>`;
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
        <td><span class="badge ${row.confidence}" title="Evidence tier ${row.confidence}">${row.confidence}</span></td>
        <td class="rankrange" title="Bootstrap rank p10 / p50 / p90">${dec(row.bootstrap.rank_p10, 1)} / ${dec(row.bootstrap.rank_p50, 1)} / ${dec(row.bootstrap.rank_p90, 1)}</td>
        <td class="num" title="Snapshot token-recorded propensity; not issuance probability">${pct(row.token_recorded_propensity)}</td>
        <td><span class="costchip" title="Gas + fees + time; principal separate">${exactMoney(row.farm_cost.total_cost_usd)}</span></td>
      </tr>`;
    }).join('') || '<tr><td colspan="13" class="empty">No protocols match the current filters.</td></tr>';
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
      <section class="d-section"><h3>Rank sensitivity & propensity</h3>
        <div class="formula"><span>Bootstrap rank · p10 / p50 / p90</span><b>${dec(row.bootstrap.rank_p10, 1)} / ${dec(row.bootstrap.rank_p50, 1)} / ${dec(row.bootstrap.rank_p90, 1)}</b>
        <span>Implied · bootstrap p10 — p90</span><b>${money(row.bootstrap.implied_p10_usd)} — ${money(row.bootstrap.implied_p90_usd)}</b>
        <span>Snapshot token-recorded propensity</span><b>${pct(row.token_recorded_propensity)}</b></div>
        <p class="diagnostic">200 category-stratified calibration resamples. Fixed candidates and activity factors; ranks are sensitivity intervals. Propensity diagnoses token records in this snapshot; it is not a future issuance probability.</p>
      </section>
      <section class="d-section"><h3>Costed farm budget · fixed assumptions</h3>
        ${table(['Budget item', 'Estimate'], [
          ['Principal at risk · separate from cost', `${exactMoney(row.farm_cost.capital_usd)} (${exactMoney(row.farm_cost.capital_range_usd.min)}–${exactMoney(row.farm_cost.capital_range_usd.max)} range)`],
          ['Route / chain type', `${row.farm_cost.chain || 'Unknown'} / ${row.farm_cost.chain_type}`],
          ['Estimated transactions · entry/exit included', row.farm_cost.estimated_transactions],
          ['Gas allowance', exactMoney(row.farm_cost.estimated_gas_usd)], ['Protocol/service fee allowance', exactMoney(row.farm_cost.estimated_fees_usd)],
          ['Time budget', `${row.farm_cost.minutes_per_week} min/week × ${row.farm_cost.weeks} weeks`],
          ['Time value / opportunity cost', `${exactMoney(row.farm_cost.hourly_time_usd)}/hour / ${exactMoney(row.farm_cost.time_cost_usd)}`],
          ['Total cost = gross break-even reward', exactMoney(row.farm_cost.total_cost_usd)],
          ['Break-even / implied value', dec(row.farm_cost.break_even_bps, 4) + ' bps']]).replace('<table>', '<table class="cost-table">')}
        <p class="diagnostic">${esc(row.farm_cost.estimate_label)} ${esc(row.farm_cost.chain_selection_label)} ${esc(row.farm_cost.horizon_label)} Break-even is an accounting threshold, not a reward allocation estimate. Excludes: ${row.farm_cost.exclusions.map(esc).join(' ')}</p>
      </section>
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
