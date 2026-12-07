// Launch Radar's page: reads window.RADAR (written beside dashboard/ by main.ts), renders the
// ranked board, a sortable and filterable table, a per-protocol detail dialog with the model's own
// arithmetic and the protocol's farm plan, the methodology panel, and the "already trading"
// reference table. No network: every byte it shows came in data.js.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('app');
  var dialogRoot = document.getElementById('dialog-root');

  var state = { q: '', cat: 'all', chain: 'all', scope: 'all', sort: 'rank', dir: -1, selected: null };

  // ---- formatting ---------------------------------------------------------
  function usdShort(n) {
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(n >= 1e10 ? 0 : 1) + 'B';
    if (n >= 1e6) return '$' + Math.round(n / 1e6) + 'M';
    if (n >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + n;
  }
  function usdFull(n) { return '$' + n.toLocaleString('en-US'); }
  function pct(g) {
    if (g === null || g === undefined) return '<span class="na">—</span>';
    var cls = g > 0.005 ? 'up' : g < -0.005 ? 'down' : 'flat';
    return '<span class="' + cls + '">' + (g > 0 ? '+' : '') + g.toFixed(1) + '%</span>';
  }
  function age(d) {
    if (d === null || d === undefined) return 'unlisted';
    if (d < 31) return d + 'd';
    if (d < 365) return Math.round(d / 30.4) + 'mo';
    return (d / 365).toFixed(d < 730 ? 1 : 0) + 'y';
  }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html !== undefined) e.innerHTML = html;
    return e;
  }

  // ---- data shaping -------------------------------------------------------
  function categories() {
    var seen = {};
    var out = [];
    DATA.rows.forEach(function (r) {
      var c = r.category || 'Uncategorized';
      if (!seen[c]) { seen[c] = true; out.push(c); }
    });
    return out.sort();
  }
  function chains() {
    var seen = {};
    var out = [];
    DATA.rows.forEach(function (r) {
      r.chains.forEach(function (c) { if (!seen[c]) { seen[c] = true; out.push(c); } });
    });
    return out.sort();
  }
  function catMult(name) {
    for (var i = 0; i < DATA.categories.length; i++) if (DATA.categories[i].name === name) return DATA.categories[i];
    return null;
  }
  function filtered() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.scope === 'watchlist' && !r.on_watchlist) return false;
      if (state.scope === 'early' && r.on_watchlist) return false;
      if (state.cat !== 'all' && (r.category || 'Uncategorized') !== state.cat) return false;
      if (state.chain !== 'all' && r.chains.indexOf(state.chain) < 0) return false;
      if (q && r.name.toLowerCase().indexOf(q) < 0 && r.slug.toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
  }
  function sorted(rows) {
    var k = state.sort, dir = state.dir;
    var cmp = {
      rank: function (a, b) { return (a.implied_value_usd - b.implied_value_usd) || (a.slug < b.slug ? -1 : 1); },
      name: function (a, b) { return a.name.localeCompare(b.name); },
      tvl: function (a, b) { return a.tvl_usd - b.tvl_usd; },
      growth: function (a, b) { return (a.change_7d === null ? -1e9 : a.change_7d) - (b.change_7d === null ? -1e9 : b.change_7d); },
      age: function (a, b) { return (a.age_days === null ? -1 : a.age_days) - (b.age_days === null ? -1 : b.age_days); },
      implied: function (a, b) { return a.implied_value_usd - b.implied_value_usd; }
    }[k];
    var out = rows.slice().sort(cmp);
    return dir < 0 ? out.reverse() : out;
  }

  // ---- render -------------------------------------------------------------
  function renderStrip() {
    var s = DATA.summary;
    var strip = el('div', 'strip');
    [
      ['protocols scanned', String(s.protocols), false],
      ['pre-token ranked', String(s.rows), false],
      ['house watchlist', s.watchlist + ' slugs, all covered', true],
      ['early finds (below $' + Math.round(DATA.floor_usd / 1e6) + 'M floor)', String(s.early), false],
      ['already trading', s.live + ' shown separately', false]
    ].forEach(function (f) {
      var d = el('div', 'stat' + (f[2] ? ' amber' : ''));
      d.appendChild(el('b', null, f[1]));
      d.appendChild(el('span', null, f[0]));
      strip.appendChild(d);
    });
    return strip;
  }

  function renderControls() {
    var c = el('div', 'controls');
    var search = document.createElement('input');
    search.type = 'search';
    search.id = 'q';
    search.placeholder = 'Search name or slug…';
    search.value = state.q;
    search.setAttribute('aria-label', 'Search protocols');
    search.addEventListener('input', function () { state.q = search.value; renderTable(); });
    c.appendChild(search);

    function sel(id, label, options, value, on) {
      var lab = el('label', null, label);
      lab.setAttribute('for', id);
      var s = document.createElement('select');
      s.id = id;
      s.setAttribute('aria-label', label);
      options.forEach(function (o) {
        var opt = document.createElement('option');
        opt.value = o[0]; opt.textContent = o[1];
        if (o[0] === value) opt.selected = true;
        s.appendChild(opt);
      });
      s.addEventListener('change', function () { on(s.value); });
      c.appendChild(lab); c.appendChild(s);
    }
    sel('f-cat', 'Category', [['all', 'All categories']].concat(categories().map(function (n) { return [n, n]; })), state.cat, function (v) { state.cat = v; renderTable(); });
    sel('f-chain', 'Chain', [['all', 'All chains']].concat(chains().map(function (n) { return [n, n]; })), state.chain, function (v) { state.chain = v; renderTable(); });
    sel('f-scope', 'Scope', [['all', 'All rows'], ['watchlist', 'House watchlist'], ['early', 'Early (below floor)']], state.scope, function (v) { state.scope = v; renderTable(); });

    var n = filtered().length;
    c.appendChild(el('span', 'count', n + ' of ' + DATA.rows.length + ' rows'));
    c._count = c.querySelector('.count');
    c._search = search;
    return c;
  }

  function sortTh(key, label, extraCls) {
    var th = el('th', 'sortable' + (extraCls ? ' ' + extraCls : ''), esc(label));
    if (state.sort === key) th.innerHTML += '<span class="dir">' + (state.dir > 0 ? '▲' : '▼') + '</span>';
    th.addEventListener('click', function () {
      if (state.sort === key) state.dir = -state.dir;
      else { state.sort = key; state.dir = key === 'name' ? 1 : -1; }
      render();
    });
    return th;
  }

  function renderTable() {
    var old = document.querySelector('.boardwrap');
    var rows = sorted(filtered());
    var wrap = el('div', 'section boardwrap');
    var tw = el('div', 'tablewrap');
    var t = el('table');
    t.id = 'board-table';
    var thead = el('thead');
    var hr = el('tr');
    hr.appendChild(sortTh('rank', '#'));
    hr.appendChild(sortTh('name', 'Protocol'));
    hr.appendChild(el('th', null, 'Category'));
    hr.appendChild(el('th', null, 'Chain'));
    hr.appendChild(sortTh('tvl', 'TVL', 'num'));
    hr.appendChild(sortTh('growth', '7d', 'num'));
    hr.appendChild(sortTh('age', 'Age', 'num'));
    hr.appendChild(el('th', 'num', '×'));
    hr.appendChild(sortTh('implied', 'Implied value', 'num'));
    hr.appendChild(el('th', null, 'Why'));
    thead.appendChild(hr); t.appendChild(thead);
    var tb = el('tbody');
    rows.forEach(function (r) {
      var tr = el('tr', 'row' + (r.on_watchlist ? ' wl' : ''));
      tr.appendChild(el('td', null, '<span class="rank">' + r.rank + '</span>'));
      tr.appendChild(el('td', null, '<span class="pname">' + esc(r.name) + '</span><span class="slug">' + esc(r.slug) + '</span>'));
      tr.appendChild(el('td', null, '<span class="badge cat">' + esc(r.category || 'Uncategorized') + '</span>'));
      var ch = r.chains[0] || '—';
      tr.appendChild(el('td', null, esc(ch) + (r.chains.length > 1 ? ' +' + (r.chains.length - 1) : '')));
      tr.appendChild(el('td', 'num', usdShort(r.tvl_usd)));
      tr.appendChild(el('td', 'num', pct(r.change_7d)));
      tr.appendChild(el('td', 'num', age(r.age_days)));
      tr.appendChild(el('td', 'num', r.multiple.toFixed(2)));
      tr.appendChild(el('td', 'num iv', usdShort(r.implied_value_usd)));
      tr.appendChild(el('td', 'why', esc(r.why)));
      tr.tabIndex = 0;
      tr.setAttribute('role', 'button');
      tr.setAttribute('aria-label', 'Open detail for ' + r.name);
      function open() { openDetail(r.slug); }
      tr.addEventListener('click', open);
      tr.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
      tb.appendChild(tr);
    });
    t.appendChild(tb);
    tw.appendChild(t);
    wrap.appendChild(tw);
    var countEl = document.querySelector('.count');
    if (countEl) countEl.textContent = rows.length + ' of ' + DATA.rows.length + ' rows';
    if (old) old.replaceWith(wrap); else app.appendChild(wrap);
  }

  function renderMethod() {
    var s = el('div', 'section');
    s.appendChild(el('h2', null, 'How the implied value is built — every assumption, stated'));
    var m = el('div', 'method');

    var f = el('div');
    f.appendChild(el('h3', null, 'The formula'));
    f.appendChild(el('p', null, '<code>' + esc('implied = TVL × category × age × momentum') + '</code> — one function scores every row from the snapshot’s own figures. Category multiples are medians of comparable protocols’ day-1 FDV ÷ TVL at their own token launch, rounded to 0.05. Categories with no clean comp set take the conservative default <code>' + DATA.default_multiple.toFixed(2) + '×</code>, below the table median.'));
    f.appendChild(el('h3', null, 'Age decay'));
    var ul = el('ul');
    [['under ' + DATA.age_full_days + ' days tracked', '×' + DATA.age_multiples.full.toFixed(2)],
     [DATA.age_full_days + '–' + DATA.age_decay_days + ' days', '×' + DATA.age_multiples.mid.toFixed(2)],
     ['over ' + DATA.age_decay_days + ' days', '×' + DATA.age_multiples.old.toFixed(2)],
     ['age unlisted', '×' + DATA.age_multiples.mid.toFixed(2) + ' (middle band assumed)']].forEach(function (b) {
      ul.appendChild(el('li', null, esc(b[0]) + ' → <code>×' + b[1].slice(1) + '</code>'));
    });
    f.appendChild(ul);
    f.appendChild(el('p', null, 'Launch programs pay the earliest users: the longer a protocol runs without a token, the smaller a fresh deposit’s expected share of it.'));
    m.appendChild(f);

    var g = el('div');
    g.appendChild(el('h3', null, 'Momentum'));
    g.appendChild(el('p', null, 'TVL down over 7 days → <code>×' + DATA.momentum.dip.toFixed(2) + '</code>; up more than +' + DATA.momentum.surge_over_pct + '% → <code>×' + DATA.momentum.surge.toFixed(2) + '</code>; otherwise <code>×1.00</code>. Unreported flow is scored neutral.'));
    g.appendChild(el('h3', null, 'Who is ranked'));
    g.appendChild(el('p', null, 'Every protocol the snapshot shows with no token recorded — no market cap, no CoinGecko id, no symbol — except wrapped, staked or bridged products of tokens that already trade, exchange book entries, and versioned pools. The house watchlist’s ' + DATA.summary.watchlist + ' slugs are all covered; every other ranked row is an early find. Protocols already trading are never ranked: they appear under “Already trading” at the market’s own value.'));
    m.appendChild(g);

    var t = el('div');
    t.appendChild(el('h3', null, 'Category multiples & anchors'));
    var mt = el('table', 'multtable');
    DATA.categories.forEach(function (c) {
      var tr = el('tr');
      tr.appendChild(el('td', null, esc(c.name)));
      tr.appendChild(el('td', null, c.multiple.toFixed(2) + '×'));
      tr.appendChild(el('td', null, esc(c.anchors) + (c.note ? ' · ' + esc(c.note) : '')));
      mt.appendChild(tr);
    });
    t.appendChild(mt);
    m.appendChild(t);

    var d = el('div');
    d.appendChild(el('h3', null, 'Data'));
    d.appendChild(el('p', null, 'One frozen DefiLlama protocols snapshot, fetched ' + esc(DATA.fetched.replace('DefiLlama ', '')) + ' — ' + DATA.summary.protocols + ' protocols ≥ $5M TVL. The page runs on that file alone: no network, no live prices. All multiples are this dashboard’s own claims, stated so you can disagree with them.'));
    m.appendChild(d);
    s.appendChild(m);
    app.appendChild(s);
  }

  function renderLive() {
    var s = el('div', 'section');
    s.appendChild(el('h2', null, 'Already trading — the market’s own values, never ranked'));
    var tw = el('div', 'tablewrap');
    var t = el('table', 'live');
    var thead = el('thead'); var hr = el('tr');
    ['Protocol', 'Category', 'TVL', 'Market cap', '7d'].forEach(function (h, i) { hr.appendChild(el('th', i >= 2 ? 'num' : null, h)); });
    thead.appendChild(hr); t.appendChild(thead);
    var tb = el('tbody');
    DATA.live.forEach(function (r) {
      var tr = el('tr');
      tr.appendChild(el('td', null, '<span class="pname">' + esc(r.name) + '</span>'));
      tr.appendChild(el('td', null, '<span class="badge">' + esc(r.category || 'Uncategorized') + '</span>'));
      tr.appendChild(el('td', 'num', usdShort(r.tvl_usd)));
      tr.appendChild(el('td', 'num mv', r.mcap_usd === null ? '—' : usdShort(r.mcap_usd)));
      tr.appendChild(el('td', 'num', pct(r.change_7d)));
      tb.appendChild(tr);
    });
    t.appendChild(tb); tw.appendChild(t); s.appendChild(tw);
    app.appendChild(s);
  }

  // ---- detail dialog ------------------------------------------------------
  var dialog = null;
  function closeDetail() {
    if (dialog && dialog.open) dialog.close();
    state.selected = null;
  }
  function openDetail(slug) {
    var r = null;
    DATA.rows.forEach(function (x) { if (x.slug === slug) r = x; });
    if (!r) return;
    state.selected = slug;
    if (dialog) dialog.remove();
    dialog = el('dialog', 'detail');
    dialog.setAttribute('aria-labelledby', 'dtitle');
    var head = el('div', 'dhead');
    var h = el('h2', null, esc(r.name) + '<span class="slug">' + esc(r.slug) + '</span>');
    h.id = 'dtitle';
    head.appendChild(h);
    var closeBtn = el('button', 'dclose', 'Close');
    closeBtn.setAttribute('aria-label', 'Close detail');
    closeBtn.addEventListener('click', closeDetail);
    head.appendChild(closeBtn);
    dialog.appendChild(head);

    var body = el('div', 'dbody');
    var facts = el('div', 'facts');
    [
      ['TVL', usdShort(r.tvl_usd)],
      ['Category', esc(r.category || 'Uncategorized')],
      ['Chains', esc((r.chains.slice(0, 2).join(', ') || '—') + (r.chains.length > 2 ? ' +' + (r.chains.length - 2) : ''))],
      ['7d flow', r.change_7d === null ? 'unreported' : (r.change_7d > 0 ? '+' : '') + r.change_7d.toFixed(1) + '%'],
      ['Tracked since', r.listed_at === null ? 'unlisted' : r.listed_at],
      ['Status', r.on_watchlist ? 'house watchlist' : 'early find']
    ].forEach(function (f) {
      var d = el('div', 'fact');
      d.appendChild(el('span', null, f[0]));
      d.appendChild(el('b', null, f[1]));
      facts.appendChild(d);
    });
    body.appendChild(facts);

    body.appendChild(el('p', 'calc', esc(usdFull(r.tvl_usd) + ' TVL × ' + r.multiple.toFixed(2) + ' × ' + r.age_multiplier.toFixed(2) + ' × ' + r.momentum_multiplier.toFixed(2) + ' = ' + usdFull(r.implied_value_usd) + ' implied')));

    var cm = catMult(r.category || '');
    body.appendChild(el('p', 'anchors', '<b>Where ' + r.multiple.toFixed(2) + '× comes from:</b> ' + esc(cm ? cm.anchors : 'no clean comp set — conservative default ' + DATA.default_multiple.toFixed(2) + '×') + (cm && cm.note ? ' · ' + esc(cm.note) : '') + '. Day-1 FDV ÷ TVL at each comparable’s own launch, rounded.'));
    body.appendChild(el('p', 'dnote', 'Age decay ' + r.age_multiplier.toFixed(2) + '× applies because ' + (r.age_days === null ? 'DefiLlama lists no tracking start, so the middle band is assumed' : r.age_days < DATA.age_full_days ? 'it is inside the ' + DATA.age_full_days + '-day launch window' : r.age_days <= DATA.age_decay_days ? 'it has run ' + Math.round(r.age_days / 30.4) + ' months without a token' : 'it has run over ' + Math.round(DATA.age_decay_days / 365) + ' years without a token') + '.'));

    body.appendChild(el('h3', 'dsub', 'How to farm it'));
    var ol = el('ol', 'steps');
    r.farm_steps.forEach(function (st) {
      var li = el('li');
      li.appendChild(el('div', null, esc(st.text)));
      li.appendChild(el('div', 'sc', 'Cost: ' + esc(st.cost)));
      li.appendChild(el('div', 'st', esc(st.time)));
      ol.appendChild(li);
    });
    body.appendChild(ol);
    body.appendChild(el('p', 'dnote', 'The implied value is this dashboard’s own claim from one frozen snapshot — not a prediction that ' + esc(r.name) + ' issues a token, and not financial advice.'));
    dialog.appendChild(body);
    dialogRoot.appendChild(dialog);
    dialog.addEventListener('close', function () { state.selected = null; });
    dialog.showModal();
  }

  // ---- boot ---------------------------------------------------------------
  function render() {
    app.innerHTML = '';
    app.setAttribute('aria-busy', 'false');
    app.appendChild(renderStrip());
    app.appendChild(renderControls());
    renderTable();
    renderMethod();
    renderLive();
  }
  render();

  // Small hooks so the page's states can be driven (screenshots, tests) without guessing at the DOM.
  window.RADAR_UI = {
    setFilter: function (f) {
      if (f.q !== undefined) { state.q = f.q; }
      if (f.category !== undefined) state.cat = f.category;
      if (f.chain !== undefined) state.chain = f.chain;
      if (f.scope !== undefined) state.scope = f.scope;
      render();
    },
    openDetail: openDetail,
    closeDetail: closeDetail,
    scrollTop: function () { window.scrollTo(0, 0); }
  };
})();
