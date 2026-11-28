// LaunchRadar dashboard. Reads window.RADAR (written beside dashboard/ by main.ts) and renders the
// ranked board with filters and an assumption sandbox, a detail view per protocol with the model's
// waterfall and the farm plan, the live-token comparison set, and the method page that states the
// model, its peer table and its own in-sample check. No network: every byte shown is in data.js.
(function () {
  'use strict';
  var R = window.RADAR;
  var app = document.getElementById('app');
  app.removeAttribute('aria-busy');

  // ---------- formatting ----------
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function money(n) {
    if (n == null) return '—';
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(0) + 'K';
    return '$' + Math.round(n);
  }
  function mult(n) { return (Math.round(n * 100) / 100) + '×'; }
  function chg(n) {
    if (n == null) return '<span class="chains">—</span>';
    var cls = n > 0 ? 'up' : n < 0 ? 'down' : '';
    return '<span class="' + cls + '">' + (n > 0 ? '+' : '') + n.toFixed(1) + '%</span>';
  }
  function confPill(c) { return '<span class="conf ' + c + '">' + c + ' confidence</span>'; }
  function bySlug(slug) {
    for (var i = 0; i < R.rows.length; i++) if (R.rows[i].slug === slug) return R.rows[i];
    return null;
  }
  function bandOf(row) {
    for (var i = 0; i < R.peers.length; i++) if (R.peers[i].category === (row.category || 'Uncategorised')) return R.peers[i];
    return R.global_band;
  }

  // ---------- sandbox state ----------
  var sb = { peerScale: 1, momentum: R.model.growth_weight };
  function sbImplied(row) {
    var g = 1 + (row.growth_pct / 100) * sb.momentum;
    return Math.max(1, Math.round(row.tvl_usd * row.peer_multiple * sb.peerScale * g * row.maturity_multiplier * row.reach_multiplier));
  }
  function sbRange(row) {
    var f = sbImplied(row) / row.implied_value_usd;
    return [Math.round(row.implied_low_usd * f), Math.round(row.implied_high_usd * f)];
  }

  // ---------- chrome ----------
  function header(active) {
    var v = R.validation;
    return '<div class="wrap"><header class="top">' +
      '<div class="brand"><h1>Launch<span class="dot">Radar</span></h1>' +
      '<span class="tag">Pre-token protocols, ranked by what a launch could be worth — with the range, the confidence and the farm plan.</span></div>' +
      '<nav class="tabs">' +
      '<a href="#/"' + (active === 'board' ? ' class="on"' : '') + '>The board</a>' +
      '<a href="#/live"' + (active === 'live' ? ' class="on"' : '') + '>Already launched</a>' +
      '<a href="#/method"' + (active === 'method' ? ' class="on"' : '') + '>Model &amp; honesty check</a>' +
      '</nav>' +
      '<div class="stats">' +
      '<div class="stat"><b>' + R.board_size + '</b><span>protocols ranked</span></div>' +
      '<div class="stat"><b>' + R.watchlist_size + '</b><span>on the $' + (R.floor_usd / 1e6) + 'M watchlist</span></div>' +
      '<div class="stat"><b>' + R.early_size + '</b><span>early finds below it</span></div>' +
      '<div class="stat"><b>' + mult(R.global_band.p50) + '</b><span>median peer multiple</span></div>' +
      '<div class="stat"><b>' + v.median_ratio.toFixed(2) + '×</b><span>model check vs real caps</span></div>' +
      '</div>' +
      '<p class="lede">Every protocol here holds real TVL and has <b>no token yet</b>. The model prices each one the way the market prices its token-bearing category peers — and shows its working: a <b>range</b> from the peers\' spread, a <b>confidence</b> label from the peer count, and a separate <b>launch score</b> for how likely a token is at all. Snapshot: DefiLlama, ' + esc(R.as_of) + '. Analysis, not financial advice; airdrops are speculative.</p>' +
      '</header>';
  }
  function footer() {
    return '<footer>LaunchRadar · model ' + esc(R.model_version) + ' · data: ' + esc(R.source) + ' · Implied values are peer comparisons, not predictions, and use circulating market cap, not FDV. Farm plans are analysis, not financial advice.</footer></div>';
  }

  // ---------- board ----------
  var filt = { q: '', cat: '', chain: '', sort: 'implied' };
  function boardView() {
    var cats = {}, chains = {};
    R.rows.forEach(function (r) {
      if (r.category) cats[r.category] = 1;
      r.chains.forEach(function (c) { chains[c] = 1; });
    });
    var catOpts = Object.keys(cats).sort().map(function (c) {
      return '<option' + (filt.cat === c ? ' selected' : '') + '>' + esc(c) + '</option>';
    }).join('');
    var chainOpts = Object.keys(chains).sort().map(function (c) {
      return '<option' + (filt.chain === c ? ' selected' : '') + '>' + esc(c) + '</option>';
    }).join('');
    app.innerHTML = header('board') +
      '<div class="controls">' +
      '<div><label for="q">Search</label><input type="search" id="q" placeholder="Protocol or category…" value="' + esc(filt.q) + '"></div>' +
      '<div><label for="cat">Category</label><select id="cat"><option value="">All categories</option>' + catOpts + '</select></div>' +
      '<div><label for="chain">Chain</label><select id="chain"><option value="">All chains</option>' + chainOpts + '</select></div>' +
      '<div><label for="sort">Sort by</label><select id="sort">' +
      '<option value="implied"' + (filt.sort === 'implied' ? ' selected' : '') + '>Implied value</option>' +
      '<option value="expected"' + (filt.sort === 'expected' ? ' selected' : '') + '>Value × launch score</option>' +
      '<option value="launch"' + (filt.sort === 'launch' ? ' selected' : '') + '>Launch score</option>' +
      '<option value="tvl"' + (filt.sort === 'tvl' ? ' selected' : '') + '>TVL</option>' +
      '<option value="change"' + (filt.sort === 'change' ? ' selected' : '') + '>7-day TVL change</option>' +
      '</select></div>' +
      '<div class="sandbox"><div class="row">' +
      '<span class="ctl">Peer multiple <input type="range" id="sbPeer" min="0.25" max="3" step="0.05" value="' + sb.peerScale + '"><span class="val" id="sbPeerVal">' + sb.peerScale.toFixed(2) + '×</span></span>' +
      '<span class="ctl">Momentum weight <input type="range" id="sbMom" min="0" max="1" step="0.05" value="' + sb.momentum + '"><span class="val" id="sbMomVal">' + sb.momentum.toFixed(2) + '</span></span>' +
      '<span class="note">Sandbox: drag to re-price the whole board under your own assumptions. The board.json ranking always uses the stated model.</span>' +
      '</div></div></div>' +
      '<div id="boardHost"></div>' + footer();
    document.getElementById('q').addEventListener('input', function (e) { filt.q = e.target.value; drawBoard(); });
    document.getElementById('cat').addEventListener('change', function (e) { filt.cat = e.target.value; drawBoard(); });
    document.getElementById('chain').addEventListener('change', function (e) { filt.chain = e.target.value; drawBoard(); });
    document.getElementById('sort').addEventListener('change', function (e) { filt.sort = e.target.value; drawBoard(); });
    document.getElementById('sbPeer').addEventListener('input', function (e) {
      sb.peerScale = parseFloat(e.target.value);
      document.getElementById('sbPeerVal').textContent = sb.peerScale.toFixed(2) + '×';
      drawBoard();
    });
    document.getElementById('sbMom').addEventListener('input', function (e) {
      sb.momentum = parseFloat(e.target.value);
      document.getElementById('sbMomVal').textContent = sb.momentum.toFixed(2);
      drawBoard();
    });
    drawBoard();
  }
  function drawBoard() {
    var rows = R.rows.filter(function (r) {
      if (filt.cat && r.category !== filt.cat) return false;
      if (filt.chain && r.chains.indexOf(filt.chain) < 0) return false;
      if (filt.q) {
        var q = filt.q.toLowerCase();
        if ((r.name + ' ' + (r.category || '')).toLowerCase().indexOf(q) < 0) return false;
      }
      return true;
    });
    var key = {
      implied: function (r) { return sbImplied(r); },
      expected: function (r) { return sbImplied(r) * r.launch_score / 100; },
      launch: function (r) { return r.launch_score; },
      tvl: function (r) { return r.tvl_usd; },
      change: function (r) { return r.change_7d == null ? -1e9 : r.change_7d; }
    }[filt.sort];
    rows.sort(function (a, b) { return key(b) - key(a); });
    var html = '<p class="count">Showing ' + rows.length + ' of ' + R.rows.length + ' protocols — click any row for its detail, waterfall and farm plan.</p>' +
      '<table class="board"><thead><tr><th>#</th><th>Protocol</th><th class="num">TVL</th><th class="num hideS">7d</th>' +
      '<th class="num">Implied value</th><th class="num hideS">Range (P25–P75)</th><th>Launch score</th><th class="hideS">Confidence</th></tr></thead><tbody>';
    rows.forEach(function (r, i) {
      var rg = sbRange(r);
      html += '<tr data-slug="' + esc(r.slug) + '"><td class="rank">' + (i + 1) + '</td>' +
        '<td><span class="pname">' + esc(r.name) + '</span><br><span class="pcat">' + esc(r.category || 'Uncategorised') + '</span> <span class="chains">' + esc(r.chains.slice(0, 3).join(' · ')) + (r.chains.length > 3 ? ' +' + (r.chains.length - 3) : '') + '</span></td>' +
        '<td class="num">' + money(r.tvl_usd) + '</td>' +
        '<td class="num hideS">' + chg(r.change_7d) + '</td>' +
        '<td class="num"><b>' + money(sbImplied(r)) + '</b></td>' +
        '<td class="num range hideS">' + money(rg[0]) + ' – ' + money(rg[1]) + '</td>' +
        '<td><span class="launchbar"><i style="width:' + r.launch_score + '%"></i></span>' + r.launch_score + '</td>' +
        '<td class="hideS">' + confPill(r.confidence) + '</td></tr>';
    });
    html += '</tbody></table>';
    var host = document.getElementById('boardHost');
    host.innerHTML = html;
    host.querySelectorAll('tr[data-slug]').forEach(function (tr) {
      tr.addEventListener('click', function () { location.hash = '#/p/' + tr.getAttribute('data-slug'); });
    });
  }

  // ---------- detail ----------
  function detailView(slug) {
    var r = bySlug(slug);
    if (!r) { location.hash = '#/'; return; }
    var band = bandOf(r);
    var base = Math.round(r.tvl_usd * r.peer_multiple);
    var steps = [
      ['TVL today', money(r.tvl_usd), ''],
      ['Peer multiple', mult(r.peer_multiple), '× ' + r.peer_count + ' ' + esc(r.category || 'category') + ' peer' + (r.peer_count === 1 ? '' : 's')],
      ['Peer-priced base', money(base), '='],
      ['Momentum', mult(r.growth_multiplier), '× 7d ' + (r.growth_pct > 0 ? '+' : '') + r.growth_pct.toFixed(1) + '%'],
      ['Maturity', mult(r.maturity_multiplier), '× ' + (r.age_days == null ? 'age unknown' : r.age_days + ' days listed')],
      ['Reach', mult(r.reach_multiplier), '× ' + r.chains.length + ' chain' + (r.chains.length === 1 ? '' : 's')],
      ['Implied value', money(r.implied_value_usd), '=']
    ];
    var wf = steps.map(function (s) {
      return '<div class="wf"><div class="k">' + s[0] + '</div><div class="v">' + s[1] + '</div><div class="op">' + s[2] + '</div></div>';
    }).join('');
    // log-scale range bar
    var lo = Math.log(r.implied_low_usd / 1.7), hi = Math.log(r.implied_high_usd * 1.7);
    var pos = function (v) { return Math.max(0, Math.min(100, (Math.log(v) - lo) / (hi - lo) * 100)); };
    var ageTxt = r.age_days == null ? 'unknown' : r.age_days >= 365 ? (r.age_days / 365).toFixed(1) + ' years' : r.age_days + ' days';
    app.innerHTML = header('board') +
      '<a class="back" href="#/">← Back to the board</a>' +
      '<div class="dhead"><h2>' + esc(r.name) + '</h2>' + confPill(r.confidence) +
      '<span class="pcat">' + esc(r.category || 'Uncategorised') + ' · ' + esc(r.chains.join(', ')) + '</span></div>' +
      '<div class="cards">' +
      '<div class="card"><div class="k">Implied value (P50)</div><div class="v">' + money(r.implied_value_usd) + '</div><div class="s">range ' + money(r.implied_low_usd) + ' – ' + money(r.implied_high_usd) + '</div></div>' +
      '<div class="card"><div class="k">TVL</div><div class="v">' + money(r.tvl_usd) + '</div><div class="s">7d change ' + (r.change_7d == null ? '—' : (r.change_7d > 0 ? '+' : '') + r.change_7d.toFixed(1) + '%') + '</div></div>' +
      '<div class="card"><div class="k">Launch score</div><div class="v">' + r.launch_score + ' / 100</div><div class="s">scale, category culture, age, momentum, reach</div></div>' +
      '<div class="card"><div class="k">Board rank</div><div class="v">#' + r.rank + '</div><div class="s">tracked ' + ageTxt + (r.listed_at ? ' · since ' + esc(r.listed_at) : '') + '</div></div>' +
      '</div>' +
      '<section class="block"><h3>Where the number comes from</h3><div class="waterfall">' + wf + '</div>' +
      '<div class="rangebar"><div class="band" style="left:' + pos(r.implied_low_usd) + '%;width:' + Math.max(1.5, pos(r.implied_high_usd) - pos(r.implied_low_usd)) + '%"></div>' +
      '<div class="pt" style="left:' + pos(r.implied_value_usd) + '%"></div></div>' +
      '<div class="rangelabels"><span>P25 ' + money(r.implied_low_usd) + '</span><span>P50 ' + money(r.implied_value_usd) + '</span><span>P75 ' + money(r.implied_high_usd) + '</span></div>' +
      '<p>The range is the <b>spread of the peers themselves</b>: price ' + esc(r.name) + ' at the 25th-percentile ' + esc(r.category || 'category') + ' multiple and you get the low end; at the 75th, the high end. ' +
      (r.peer_count < 4 ? 'This category has only <b>' + r.peer_count + ' token peer' + (r.peer_count === 1 ? '' : 's') + '</b> in the snapshot, so its multiple and range are blended toward the global median (' + mult(R.global_band.p50) + ') and the confidence is honestly low.' :
        'The category contributes <b>' + r.peer_count + ' token peers</b> (P25 ' + mult(band.p25) + ' · P50 ' + mult(band.p50) + ' · P75 ' + mult(band.p75) + '), against a global median of ' + mult(R.global_band.p50) + '.') +
      '</p></section>' +
      '<section class="block"><h3>Farm plan</h3><ol class="farm">' +
      r.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') +
      '</ol><p>Analysis, not financial advice. No launch is promised by any protocol on this board; treat every position as speculation.</p></section>' +
      footer();
    window.scrollTo(0, 0);
  }

  // ---------- live ----------
  function liveView() {
    var html = header('live') +
      '<section class="block"><h3>Already launched — the market\'s own numbers</h3>' +
      '<p>These protocols already trade, so no model prices them: this is the peer evidence the board is built from, the largest by market cap. A pre-token protocol\'s implied value is its TVL priced at multiples like these.</p>' +
      '<table class="peers"><thead><tr><th>Protocol</th><th>Category</th><th>Market cap</th><th>TVL</th><th>Cap / TVL</th><th>7d</th></tr></thead><tbody>';
    R.live.forEach(function (p) {
      html += '<tr><td>' + esc(p.name) + '</td><td>' + esc(p.category || '—') + '</td><td>' + money(p.mcap_usd) + '</td><td>' + money(p.tvl_usd) + '</td><td>' +
        (p.mcap_usd && p.tvl_usd ? mult(p.mcap_usd / p.tvl_usd) : '—') + '</td><td>' + chg(p.change_7d) + '</td></tr>';
    });
    html += '</tbody></table></section>' + footer();
    app.innerHTML = html;
  }

  // ---------- method ----------
  function methodView() {
    var m = R.model, v = R.validation;
    var peerRows = R.peers.map(function (b) {
      return '<tr><td>' + esc(b.category) + '</td><td>' + b.peers + '</td><td>' + mult(b.p25) + '</td><td>' + mult(b.p50) + '</td><td>' + mult(b.p75) + '</td><td>' + mult(b.used) + '</td><td>' + b.confidence + '</td></tr>';
    }).join('');
    app.innerHTML = header('method') +
      '<section class="block"><h3>The model (' + esc(R.model_version) + ')</h3>' +
      '<div class="formula">implied = TVL × peer multiple (category P50, shrunk when thin) × momentum × maturity × reach</div>' +
      '<p><b>Peer multiple.</b> For every category, the market caps of its token-bearing protocols divided by their TVLs, winsorised to [' + m.multiple_min + '×, ' + m.multiple_max + '×]. Categories with fewer than ' + (m.shrink_peers + 3) + ' peers are shrunk toward the global median in proportion to their thinness, and their P25–P75 range is blended with the global spread — a one-peer category never gets to pretend its range is a point.</p>' +
      '<p><b>Momentum</b> = 1 + clamp(7-day TVL change, ' + m.growth_floor + '%, +' + m.growth_cap + '%) × ' + m.growth_weight + '. The weight is deliberately small: seven days of TVL is noisy and one whale can fake it.</p>' +
      '<p><b>Maturity</b> = ' + m.maturity_floor + ' + ' + m.maturity_range + ' × min(age, ' + m.maturity_days + ' days) / ' + m.maturity_days + ' (unknown age counts as ' + m.unknown_age_days + ' days). <b>Reach</b> = 1 + ' + m.reach_per_chain + ' × extra chains, up to ' + m.reach_max_chains + '.</p>' +
      '<p><b>Launch score</b> (0–100) is a separate question — will there be a token at all? — scored from TVL scale, the share of the category that already has tokens, an age sweet spot, positive momentum and multi-chain reach.</p></section>' +
      '<section class="block"><h3>The honesty check</h3>' +
      '<p>We ran this exact formula over the <b>' + v.checked + ' protocols in the snapshot that already have tokens</b>, pretending each was pre-token, and compared the estimate with the market cap the market actually chose. The median estimate lands at <b>' + v.median_ratio.toFixed(2) + '× of the real cap</b>; the middle half of estimates fall between <b>' + v.p25_ratio.toFixed(2) + '× and ' + v.p75_ratio.toFixed(2) + '×</b>, and ' + Math.round(v.within_2x * 100) + '% land within 2×. Read this board as an <b>order-of-magnitude compass</b>, not a price list — that is exactly what the ranges and confidence labels are for.</p>' +
      '<p><b>Known biases, stated plainly.</b> Peers are protocols that chose to launch and succeeded — survivorship bias is built into any peer model, and protocols that never launch will make some rows worth zero. Market cap here is circulating cap, not FDV; a real launch with a small float could print a far higher FDV. The snapshot carries no funding, points-program or team data, so the launch score uses only what is on the record and says so. TVL can be mercenary; the model cannot tell organic TVL from bought TVL, which is one more reason the momentum weight is small.</p></section>' +
      '<section class="block"><h3>Peer multiples by category</h3>' +
      '<table class="peers"><thead><tr><th>Category</th><th>Peers</th><th>P25</th><th>P50</th><th>P75</th><th>Used</th><th>Confidence</th></tr></thead><tbody>' +
      '<tr><td><b>All categories</b></td><td>' + R.global_band.peers + '</td><td>' + mult(R.global_band.p25) + '</td><td>' + mult(R.global_band.p50) + '</td><td>' + mult(R.global_band.p75) + '</td><td>' + mult(R.global_band.used) + '</td><td>' + R.global_band.confidence + '</td></tr>' +
      peerRows + '</tbody></table></section>' + footer();
  }

  // ---------- router ----------
  function route() {
    var h = location.hash || '#/';
    if (h.indexOf('#/p/') === 0) detailView(decodeURIComponent(h.slice(4)));
    else if (h === '#/live') liveView();
    else if (h === '#/method') methodView();
    else boardView();
  }
  window.addEventListener('hashchange', route);
  route();
})();
