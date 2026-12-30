/* ==========================================================
   CRICSCORE PRO — Main Application Controller
   Connects Engine, Storage, Charts, Export & Sync to UI.
   ========================================================== */
(function () {
  'use strict';

  var Engine = window.CricEngine;
  var Storage = window.CricStorage;
  var Charts = window.CricCharts;
  var Export = window.CricExport;
  var Sync = window.CricSync;

  var appData = Storage.defaultAppData(Engine);
  var activeView = 'dashboard';
  var scTab = '0';
  var analyticsInn = 0;
  var commInn = 0;
  var pendingShot = null;
  var toastTimer = null;

  var $ = function (id) { return document.getElementById(id); };
  var qs = function (sel) { return document.querySelectorAll(sel); };

  // Expose core engine for automated testing
  window.__CRICSCORE_PRO__ = { Engine: Engine, getData: function () { return appData; } };

  function showToast(msg, isErr) {
    var t = $('toast');
    t.textContent = msg;
    t.className = 'toast show' + (isErr ? ' err' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2200);
  }

  function vibrate(pattern) {
    if (!appData.settings.haptics) return;
    try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (_) {}
  }

  var audioCtx = null;
  function playTone(kind) {
    if (!appData.settings.sound) return;
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      var now = audioCtx.currentTime;
      var osc = audioCtx.createOscillator();
      var g = audioCtx.createGain();
      osc.type = kind === 'wicket' ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(kind === 'wicket' ? 190 : kind === 'boundary' ? 660 : 440, now);
      g.gain.setValueAtTime(0.08, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + (kind === 'boundary' ? 0.25 : 0.12));
      osc.connect(g); g.connect(audioCtx.destination);
      osc.start(now); osc.stop(now + 0.26);
    } catch (_) {}
  }

  function persist() {
    appData.currentMatch.updatedAt = Date.now();
    Storage.saveAppData(appData);
    if (Sync.state.mode === 'broadcast') {
      Sync.pushMatch(appData.currentMatch, updateConnPills);
    }
  }

  function teamInitials(name) {
    var parts = (name || 'TM').trim().split(/\s+/);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return parts[0].slice(0, 2).toUpperCase();
  }

  function applyTheme() {
    var theme = appData.settings.theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', theme);
    $('themeMeta').setAttribute('content', theme === 'dark' ? '#080B0A' : '#F2F5F3');
    $('setThemeSwitch').classList.toggle('on', theme === 'dark');
    $('setSoundSwitch').classList.toggle('on', Boolean(appData.settings.sound));
    $('setHapticSwitch').classList.toggle('on', Boolean(appData.settings.haptics));
    $('setCommSwitch').classList.toggle('on', Boolean(appData.settings.autoCommentary));
    $('setDefaultOvers').value = String(appData.settings.defaultOvers || 0);
  }

  function updateConnPills(customText) {
    var online = typeof navigator === 'undefined' || navigator.onLine !== false;
    var mode = Sync.state.mode;
    var txt = customText || (mode === 'broadcast' ? 'LIVE · ' + Sync.state.roomId : mode === 'watch' ? 'Watching' : mode === 'snapshot' ? 'Snapshot' : online ? 'Online' : 'Offline');
    var cls = 'status-pill' + (mode === 'broadcast' ? ' live' : mode === 'watch' || mode === 'snapshot' ? ' watch' : !online ? ' offline' : '');
    ['desktopConnPill', 'mobileConnPill'].forEach(function (id) {
      var el = $(id);
      if (!el) return;
      el.className = cls;
      el.innerHTML = '<span class="dot"></span><span></span>';
      el.lastChild.textContent = txt;
    });
    var badge = $('syncStatusBadge');
    if (badge) badge.textContent = Sync.state.statusText || txt;
    if (Sync.state.lastUpdated && $('liveLastUpdated')) {
      $('liveLastUpdated').textContent = 'Last updated: ' + new Date(Sync.state.lastUpdated).toLocaleTimeString();
    }
  }

  function openModal(title, builder) {
    $('modalTitle').textContent = title;
    var body = $('modalBody');
    body.innerHTML = '';
    builder(body);
    $('modalBackdrop').classList.add('open');
  }

  function closeModal() {
    $('modalBackdrop').classList.remove('open');
  }

  function navigate(view) {
    activeView = view;
    qs('.view').forEach(function (v) { v.classList.toggle('active', v.id === 'view-' + view); });
    qs('[data-view]').forEach(function (btn) { btn.classList.toggle('active', btn.getAttribute('data-view') === view); });
    renderActiveView();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function archiveMatch(match) {
    var hasBalls = match.innings[0].deliveries.length > 0 || match.innings[1].deliveries.length > 0;
    if (!hasBalls) return false;
    var hl = Engine.computeMatchHighlights(match);
    var t0 = match.teams[0].name || 'Team A';
    var t1 = match.teams[1].name || 'Team B';
    appData.history.unshift({
      id: Engine.makeId('hist'),
      date: new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }),
      title: t0 + ' vs ' + t1,
      format: match.maxOvers > 0 ? (match.maxOvers + ' ov') : 'Unlimited',
      line1: t0 + ' ' + hl.first.totalRuns + '/' + hl.first.wickets + ' (' + hl.first.oversText + ')',
      line2: match.innings[1].deliveries.length > 0 ? (t1 + ' ' + hl.second.totalRuns + '/' + hl.second.wickets + ' (' + hl.second.oversText + ')') : (t1 + ' — Yet to bat'),
      status: hl.result ? (hl.result.status === 'tied' ? 'tied' : 'won') : 'progress',
      result: hl.result ? hl.result.text : 'In Progress',
      summaryText: Engine.buildShareText(match),
      matchData: JSON.parse(JSON.stringify(match))
    });
    if (appData.history.length > 50) appData.history.length = 50;
    return true;
  }

  function openNewMatchModal() {
    openModal('Create New Match', function (body) {
      var m = appData.currentMatch;
      body.innerHTML =
        '<div><label class="field-label">Team 1 (Bats First)</label><input class="input" id="nmT1" placeholder="Team A"></div>' +
        '<div><label class="field-label">Team 2 (Bats Second)</label><input class="input" id="nmT2" placeholder="Team B"></div>' +
        '<div><label class="field-label">Overs Limit (0 = Unlimited)</label><select class="select" id="nmOvers">' +
        '<option value="6">6 Overs</option><option value="8">8 Overs</option><option value="10">10 Overs</option>' +
        '<option value="12">12 Overs</option><option value="20">20 Overs (T20)</option><option value="50">50 Overs (ODI)</option><option value="0">Unlimited</option></select></div>' +
        '<div><label class="field-label">Custom 2nd Innings Target (Optional)</label><input class="input" id="nmTarget" type="number" min="0" placeholder="Auto (1st + 1)"></div>' +
        '<div class="row" style="justify-content:flex-end;margin-top:6px;">' +
        '<button class="btn" id="nmCancel">Cancel</button><button class="btn btn-primary" id="nmCreate">Start Match</button></div>';
      $('nmT1').value = m.teams[0].name || 'Team A';
      $('nmT2').value = m.teams[1].name || 'Team B';
      $('nmOvers').value = String(appData.settings.defaultOvers || 10);
      $('nmCancel').onclick = closeModal;
      $('nmCreate').onclick = function () {
        archiveMatch(appData.currentMatch);
        var ov = Number($('nmOvers').value) || 0;
        appData.currentMatch = Engine.createEmptyMatch({
          maxOvers: ov,
          customTarget: Number($('nmTarget').value) || 0,
          team1: $('nmT1').value.trim() || 'Team A',
          team2: $('nmT2').value.trim() || 'Team B',
          players1: appData.currentMatch.teams[0].players,
          players2: appData.currentMatch.teams[1].players
        });
        persist();
        closeModal();
        showToast('New match started!');
        navigate('live');
      };
    });
  }

  /* ---------- Scoring Logic ---------- */
  function isReadOnly() {
    return Sync.state.mode === 'watch' || Sync.state.mode === 'snapshot';
  }

  function recordDelivery(opts) {
    if (isReadOnly()) { showToast('Spectator mode — read only', true); return; }
    var m = appData.currentMatch;
    var idx = m.activeInnings;
    var lock = Engine.isInningsLocked(m, idx);
    if (lock.locked) { showToast(lock.label, true); vibrate([25, 35]); return; }

    var inn = m.innings[idx];
    var prevLegal = Engine.computeInningsStats(inn.deliveries, m.maxOvers).legalBalls;
    var del = Engine.createDelivery({
      batter: inn.striker,
      nonStriker: inn.nonStriker,
      bowler: inn.bowler,
      batterRuns: opts.batterRuns || 0,
      extraType: opts.extraType || '',
      extraRuns: opts.extraRuns || 0,
      wicket: opts.wicket || null,
      shot: pendingShot
    });
    pendingShot = null;

    inn.deliveries.push(del);
    inn.redoStack = []; // clear redo on new delivery

    // Strike rotation on odd runs
    if (Engine.shouldRotateStrike(del) && inn.striker && inn.nonStriker) {
      var tmp = inn.striker; inn.striker = inn.nonStriker; inn.nonStriker = tmp;
    }

    var afterStats = Engine.computeInningsStats(inn.deliveries, m.maxOvers);
    var completedOver = del.isLegal && Math.floor(afterStats.legalBalls / 6) > Math.floor(prevLegal / 6);

    // End of over strike swap
    if (completedOver && inn.striker && inn.nonStriker) {
      var tmp2 = inn.striker; inn.striker = inn.nonStriker; inn.nonStriker = tmp2;
    }

    persist();
    renderLive();

    if (del.wicket) {
      vibrate([25, 35, 25]); playTone('wicket');
      showToast('WICKET! ' + (del.wicket.dismissed || ''), true);
      if (inn.striker && afterStats.wickets < Engine.MAX_WICKETS) {
        if (del.wicket.dismissed === inn.striker) inn.striker = '';
        else if (del.wicket.dismissed === inn.nonStriker) inn.nonStriker = '';
        persist();
        openCreaseModal('wicket');
      }
    } else if (del.batterRuns === 4 || del.batterRuns === 6) {
      vibrate([18, 22]); playTone('boundary');
      showToast(del.batterRuns === 6 ? 'SIX! Massive hit!' : 'FOUR! Great shot!');
    } else if (completedOver) {
      vibrate([16, 26]); playTone('boundary');
      showToast('Over ' + Math.floor(afterStats.legalBalls / 6) + ' complete');
      if (inn.bowler && !Engine.isInningsLocked(m, idx).locked) openCreaseModal('bowler');
    } else {
      vibrate(10); playTone('run');
    }
  }

  function undoLast() {
    if (isReadOnly()) return;
    var inn = appData.currentMatch.innings[appData.currentMatch.activeInnings];
    if (!inn.deliveries.length) return;
    var d = inn.deliveries.pop();
    inn.redoStack.push(d);
    if (d.batter) inn.striker = d.batter;
    if (d.nonStriker) inn.nonStriker = d.nonStriker;
    if (d.bowler) inn.bowler = d.bowler;
    persist();
    renderLive();
    showToast('Undid: ' + Engine.deliveryLabel(d));
  }

  function redoLast() {
    if (isReadOnly()) return;
    var inn = appData.currentMatch.innings[appData.currentMatch.activeInnings];
    if (!inn.redoStack || !inn.redoStack.length) return;
    var d = inn.redoStack.pop();
    inn.deliveries.push(d);
    persist();
    renderLive();
    showToast('Redid: ' + Engine.deliveryLabel(d));
  }

  function openWicketModal() {
    if (isReadOnly()) return;
    var m = appData.currentMatch;
    var inn = m.innings[m.activeInnings];
    if (Engine.isInningsLocked(m, m.activeInnings).locked) return;
    var freeHit = Engine.isFreeHitActive(inn.deliveries);

    openModal(freeHit ? 'Free Hit — Run Out Only' : 'Record Wicket', function (body) {
      var typeOpts = Engine.WICKET_TYPES.map(function (wt) {
        return '<option value="' + wt.id + '"' + (freeHit && wt.id !== 'runout' ? ' disabled' : '') + '>' + wt.label + '</option>';
      }).join('');
      var batOpts = '';
      if (inn.striker) batOpts += '<option value="' + inn.striker + '">' + inn.striker + ' (Striker)</option>';
      if (inn.nonStriker) batOpts += '<option value="' + inn.nonStriker + '">' + inn.nonStriker + ' (Non-striker)</option>';
      if (!batOpts) batOpts = '<option value="">Current Batter</option>';

      body.innerHTML =
        '<div><label class="field-label">Dismissal Type</label><select class="select" id="wkType">' + typeOpts + '</select></div>' +
        '<div><label class="field-label">Dismissed Batter</label><select class="select" id="wkBatter">' + batOpts + '</select></div>' +
        '<div><label class="field-label">Runs Completed Before Out (e.g. Run Out)</label><input class="input" id="wkRuns" type="number" min="0" max="4" value="0"></div>' +
        '<div><label class="field-label">Delivery Type</label><select class="select" id="wkExtra"><option value="">Legal Ball</option><option value="wide">Wide (+1)</option><option value="noball">No-Ball (+1)</option></select></div>' +
        '<div class="row" style="justify-content:flex-end;margin-top:6px;">' +
        '<button class="btn" id="wkCancel">Cancel</button><button class="btn btn-danger" id="wkConfirm">Confirm Wicket</button></div>';
      if (freeHit) $('wkType').value = 'runout';
      $('wkCancel').onclick = closeModal;
      $('wkConfirm').onclick = function () {
        var extraType = $('wkExtra').value;
        var extraRuns = extraType ? 1 : 0;
        var batterRuns = extraType ? 0 : Math.max(0, Number($('wkRuns').value) || 0);
        var wType = $('wkType').value;
        var wtObj = Engine.WICKET_TYPES.find(function (x) { return x.id === wType; }) || Engine.WICKET_TYPES[0];
        closeModal();
        recordDelivery({
          batterRuns: batterRuns,
          extraType: extraType,
          extraRuns: extraRuns,
          wicket: { type: wType, dismissed: $('wkBatter').value, creditedToBowler: !extraType && batterRuns === 0 && wtObj.bowlerCredit }
        });
      };
    });
  }

  function openMoreExtrasModal() {
    openModal('More Extras', function (body) {
      var combos = [
        ['Wd+1 (2)', { extraType: 'wide', extraRuns: 2 }],
        ['Wd+2 (3)', { extraType: 'wide', extraRuns: 3 }],
        ['Wd+4 (5)', { extraType: 'wide', extraRuns: 5 }],
        ['Nb+1 Bat', { extraType: 'noball', extraRuns: 1, batterRuns: 1 }],
        ['Nb+2 Bat', { extraType: 'noball', extraRuns: 1, batterRuns: 2 }],
        ['Nb+4 FOUR', { extraType: 'noball', extraRuns: 1, batterRuns: 4 }],
        ['Nb+6 SIX', { extraType: 'noball', extraRuns: 1, batterRuns: 6 }],
        ['Bye 2', { extraType: 'bye', extraRuns: 2 }],
        ['Bye 4', { extraType: 'bye', extraRuns: 4 }],
        ['Leg-Bye 2', { extraType: 'legbye', extraRuns: 2 }],
        ['Leg-Bye 4', { extraType: 'legbye', extraRuns: 4 }],
        ['Penalty +5', { extraType: 'penalty', extraRuns: 5 }]
      ];
      var grid = document.createElement('div');
      grid.className = 'grid-3';
      combos.forEach(function (c) {
        var b = document.createElement('button');
        b.className = 'btn';
        b.textContent = c[0];
        b.onclick = function () { closeModal(); recordDelivery(c[1]); };
        grid.appendChild(b);
      });
      body.appendChild(grid);
    });
  }

  function openCreaseModal(focusMode) {
    var m = appData.currentMatch;
    var idx = m.activeInnings;
    var inn = m.innings[idx];
    var batSquad = m.teams[idx].players.map(function (p) { return p.name; }).filter(Boolean);
    var bowlSquad = m.teams[idx === 0 ? 1 : 0].players.map(function (p) { return p.name; }).filter(Boolean);
    var title = focusMode === 'wicket' ? 'Next Batter' : focusMode === 'bowler' ? 'Next Bowler' : 'Batters & Bowler';

    openModal(title, function (body) {
      var makeList = function (arr) {
        return arr.map(function (n) { return '<option value="' + n.replace(/"/g, '') + '">'; }).join('');
      };
      body.innerHTML =
        '<datalist id="dlBat">' + makeList(batSquad) + '</datalist>' +
        '<datalist id="dlBowl">' + makeList(bowlSquad) + '</datalist>' +
        '<div><label class="field-label">Striker *</label><input class="input" id="cmStriker" list="dlBat" placeholder="Striker name"></div>' +
        '<div><label class="field-label">Non-Striker</label><input class="input" id="cmNonStriker" list="dlBat" placeholder="Non-striker name"></div>' +
        '<div><label class="field-label">Bowler</label><input class="input" id="cmBowler" list="dlBowl" placeholder="Bowler name"></div>' +
        '<div class="row" style="justify-content:flex-end;margin-top:6px;">' +
        '<button class="btn" id="cmSkip">Skip</button><button class="btn btn-primary" id="cmSave">Save</button></div>';
      $('cmStriker').value = inn.striker || '';
      $('cmNonStriker').value = inn.nonStriker || '';
      $('cmBowler').value = inn.bowler || '';
      $('cmSkip').onclick = closeModal;
      $('cmSave').onclick = function () {
        inn.striker = $('cmStriker').value.trim();
        inn.nonStriker = $('cmNonStriker').value.trim();
        inn.bowler = $('cmBowler').value.trim();
        persist();
        closeModal();
        renderLive();
      };
    });
  }

  function openShotModal() {
    openModal('Optional Shot Zone (Next Ball)', function (body) {
      var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 360 360');
      svg.className.baseVal = 'wagon-svg';
      var chosen = pendingShot || { angle: -45, distance: 0.72, zone: 'Cover', type: 'Drive' };
      var info = document.createElement('div');
      info.className = 'badge badge-accent';
      info.textContent = 'Zone: ' + chosen.zone;

      var typeSel = document.createElement('select');
      typeSel.className = 'select';
      Engine.SHOT_TYPES.forEach(function (st) {
        var o = document.createElement('option');
        o.value = st; o.textContent = st;
        if (st === chosen.type) o.selected = true;
        typeSel.appendChild(o);
      });

      function paint() {
        Charts.renderWagonWheel(svg, [Object.assign({ runs: 4 }, chosen)], Engine.SHOT_ZONES, function (pick) {
          chosen = Object.assign({ type: typeSel.value }, pick);
          info.textContent = 'Zone: ' + chosen.zone;
          paint();
        });
      }
      paint();

      var actions = document.createElement('div');
      actions.className = 'row';
      actions.style.justifyContent = 'flex-end';
      var clearBtn = document.createElement('button');
      clearBtn.className = 'btn'; clearBtn.textContent = 'Clear';
      clearBtn.onclick = function () { pendingShot = null; closeModal(); showToast('Shot tag cleared'); };
      var saveBtn = document.createElement('button');
      saveBtn.className = 'btn btn-primary'; saveBtn.textContent = 'Attach to Next Ball';
      saveBtn.onclick = function () {
        chosen.type = typeSel.value;
        pendingShot = chosen;
        closeModal();
        showToast('Shot tagged: ' + chosen.zone + ' (' + chosen.type + ')');
      };
      actions.appendChild(clearBtn);
      actions.appendChild(saveBtn);

      body.appendChild(info);
      body.appendChild(svg);
      body.appendChild(typeSel);
      body.appendChild(actions);
    });
  }

  /* ---------- Views ---------- */
  function renderDashboard() {
    var m = appData.currentMatch;
    var hl = Engine.computeMatchHighlights(m);
    var totalRunsHist = appData.history.reduce(function (acc, h) {
      var matchSum = h.matchData ? Engine.computeMatchHighlights(h.matchData).totalRuns : 0;
      return acc + matchSum;
    }, 0) + hl.totalRuns;
    var totalWktsHist = appData.history.reduce(function (acc, h) {
      return acc + (h.matchData ? Engine.computeMatchHighlights(h.matchData).totalWickets : 0);
    }, 0) + hl.totalWickets;

    $('kpiMatches').textContent = String(appData.history.length + (hl.totalRuns > 0 || hl.totalWickets > 0 ? 1 : 0));
    $('kpiRuns').textContent = String(totalRunsHist);
    $('kpiWkts').textContent = String(totalWktsHist);
    $('kpiFavCount').textContent = String((appData.favourites || []).length);

    var cont = $('dashContinueBody');
    cont.innerHTML = '';
    var box = document.createElement('div');
    box.className = 'match-item';
    box.innerHTML =
      '<div class="row-between"><strong style="font-size:15px;">' + m.teams[0].name + ' vs ' + m.teams[1].name + '</strong>' +
      '<span class="badge">' + (m.maxOvers > 0 ? m.maxOvers + ' ov' : 'Unlimited') + '</span></div>' +
      '<div class="match-item-score"><span>1st · ' + m.teams[0].name + '</span><span>' + hl.first.totalRuns + '/' + hl.first.wickets + ' (' + hl.first.oversText + ')</span></div>' +
      '<div class="match-item-score"><span>2nd · ' + m.teams[1].name + '</span><span>' + (m.innings[1].deliveries.length ? hl.second.totalRuns + '/' + hl.second.wickets + ' (' + hl.second.oversText + ')' : 'Yet to bat') + '</span></div>' +
      '<div class="row" style="margin-top:6px;"><button class="btn btn-primary btn-sm" id="contLiveBtn">Open Live Score</button><button class="btn btn-sm" id="contCardBtn">Scorecard</button></div>';
    cont.appendChild(box);
    $('dashLiveBadge').textContent = hl.result ? 'Completed' : 'In Progress';
    $('contLiveBtn').onclick = function () { navigate('live'); };
    $('contCardBtn').onclick = function () { navigate('scorecard'); };

    var tb = $('dashTeamsBody');
    tb.innerHTML = '';
    var recent = [m.teams[0].name, m.teams[1].name];
    appData.history.slice(0, 6).forEach(function (h) {
      if (h.matchData) { recent.push(h.matchData.teams[0].name, h.matchData.teams[1].name); }
    });
    var uniq = Array.from(new Set(recent.filter(Boolean)));
    var wrap = document.createElement('div');
    wrap.className = 'row';
    uniq.slice(0, 8).forEach(function (tn) {
      var pill = document.createElement('span');
      var isFav = (appData.favourites || []).indexOf(tn) !== -1;
      pill.className = 'badge' + (isFav ? ' badge-accent' : '');
      pill.textContent = (isFav ? '★ ' : '') + tn;
      wrap.appendChild(pill);
    });
    tb.appendChild(wrap);

    var rb = $('dashRecentBody');
    rb.innerHTML = '';
    if (!appData.history.length) {
      rb.innerHTML = '<div style="font-size:13px;color:var(--text-muted);">No completed matches yet. Matches auto-save here when you start a new match.</div>';
    } else {
      appData.history.slice(0, 4).forEach(function (h) {
        var el = document.createElement('div');
        el.className = 'match-item';
        el.innerHTML = '<div class="row-between"><strong>' + h.title + '</strong><span class="badge">' + h.date + '</span></div>' +
          '<div style="font-size:12.5px;color:var(--text-muted);">' + h.line1 + ' · ' + h.line2 + '</div>' +
          '<div style="font-size:12.5px;font-weight:800;color:var(--accent);">' + h.result + '</div>';
        rb.appendChild(el);
      });
    }
  }

  function renderLive() {
    var m = appData.currentMatch;
    var idx = m.activeInnings;
    var inn = m.innings[idx];
    var st = Engine.computeInningsStats(inn.deliveries, m.maxOvers);
    var ch = Engine.computeChase(m.innings[0].deliveries, m.innings[1].deliveries, m.maxOvers, m.customTarget);
    var lock = Engine.isInningsLocked(m, idx);
    var res = Engine.computeMatchResult(m);

    $('liveInn0Btn').classList.toggle('active', idx === 0);
    $('liveInn1Btn').classList.toggle('active', idx === 1);
    $('liveFormatBadge').textContent = m.maxOvers > 0 ? (m.maxOvers + ' Overs') : 'Unlimited';
    $('liveTeamAvatar').textContent = teamInitials(m.teams[idx].name);
    $('liveBattingTeam').textContent = m.teams[idx].name;
    $('liveInningsLabel').textContent = idx === 0 ? '1st Innings' : '2nd Innings';
    $('liveRuns').textContent = String(st.totalRuns);
    $('liveWickets').textContent = String(st.wickets);
    $('liveOvers').textContent = st.oversText;
    $('liveOversLimit').textContent = m.maxOvers > 0 ? ('of ' + m.maxOvers) : 'unlimited';
    $('liveCRR').textContent = st.crr;
    $('liveRRR').textContent = (idx === 1 && ch.hasTarget) ? ch.rrr : '—';
    $('liveExtras').textContent = String(st.extras.total);
    $('liveWktLeft').textContent = String(st.wicketsLeft);

    $('liveFreeHitBadge').hidden = lock.locked || !st.freeHit;
    if (st.wickets >= Engine.MAX_WICKETS) {
      $('liveStatusBadge').hidden = false; $('liveStatusBadge').textContent = 'ALL OUT';
    } else if (idx === 1 && ch.targetReached) {
      $('liveStatusBadge').hidden = false; $('liveStatusBadge').textContent = 'WON';
    } else {
      $('liveStatusBadge').hidden = true;
    }

    // Chase strip
    if (idx === 1 && ch.hasTarget) {
      $('liveChaseStrip').hidden = false;
      $('liveChaseStrip').className = 'chase-strip' + (res && res.status === 'won_first' ? ' alert' : '');
      if (res) {
        $('liveChaseMain').textContent = res.text;
        $('liveChaseRight').textContent = 'Target ' + ch.target;
      } else {
        $('liveChaseMain').textContent = 'Need ' + ch.runsNeeded + (ch.runsNeeded === 1 ? ' run' : ' runs') + (ch.ballsLeft !== null ? (' off ' + ch.ballsLeft + ' balls') : '');
        $('liveChaseRight').textContent = 'Target ' + ch.target + (ch.rrr !== '—' ? (' · RRR ' + ch.rrr) : '');
      }
    } else {
      $('liveChaseStrip').hidden = true;
    }

    // Recent 6 balls
    var rb = $('liveRecentBalls');
    rb.innerHTML = '';
    var recLbl = document.createElement('span');
    recLbl.style.cssText = 'font-size:10.5px;font-weight:800;color:#94A3A0;text-transform:uppercase;letter-spacing:0.06em;margin-right:2px;';
    recLbl.textContent = 'Last 6:';
    rb.appendChild(recLbl);
    st.recentSix.forEach(function (d) {
      var p = document.createElement('span');
      var cls = d.wicket ? 'wicket' : d.extraType === 'wide' ? 'wide' : d.extraType === 'noball' ? 'noball'
        : (d.extraType === 'bye' || d.extraType === 'legbye') ? 'bye' : d.batterRuns === 6 ? 'six'
        : d.batterRuns === 4 ? 'four' : d.batterRuns === 0 ? 'dot' : 'run';
      p.className = 'ball-pill ' + cls;
      p.textContent = Engine.deliveryLabel(d);
      rb.appendChild(p);
    });
    for (var e = st.recentSix.length; e < 6; e++) {
      var empty = document.createElement('span');
      empty.className = 'ball-pill empty'; empty.textContent = '·';
      rb.appendChild(empty);
    }

    // Banner
    if (idx === 0 && lock.locked) {
      $('liveBanner').hidden = false;
      $('liveBannerText').textContent = lock.label + ' — ' + m.teams[0].name + ' ' + st.totalRuns + '/' + st.wickets;
      $('liveBannerBtn').textContent = 'Start 2nd Innings';
      $('liveBannerBtn').onclick = function () { m.activeInnings = 1; persist(); renderLive(); };
    } else if (idx === 1 && res) {
      $('liveBanner').hidden = false;
      $('liveBannerText').textContent = res.text;
      $('liveBannerBtn').textContent = 'View Summary';
      $('liveBannerBtn').onclick = function () { navigate('scorecard'); };
    } else {
      $('liveBanner').hidden = true;
    }

    // Batter & Bowler cards
    var sb = inn.striker ? st.batterMap[inn.striker] : null;
    var nsb = inn.nonStriker ? st.batterMap[inn.nonStriker] : null;
    var bw = inn.bowler ? st.bowlerMap[inn.bowler] : null;
    $('liveStrikerName').textContent = inn.striker || 'Set Striker';
    $('liveStrikerStats').textContent = sb ? (sb.runs + ' (' + sb.balls + 'b) · 4s:' + sb.fours + ' · 6s:' + sb.sixes + ' · SR ' + sb.sr) : '0 (0b) · 4s:0 · 6s:0 · SR 0.0';
    $('liveNonStrikerLine').textContent = inn.nonStriker ? ('Non-striker: ' + inn.nonStriker + ' ' + (nsb ? nsb.runs + '(' + nsb.balls + ')' : '0(0)')) : 'Non-striker: Tap to set';
    $('liveBowlerName').textContent = inn.bowler || 'Set Bowler';
    $('liveBowlEcon').textContent = bw ? ('Econ ' + bw.econ) : 'Econ —';
    $('liveBowlerStats').textContent = bw ? ('O ' + bw.oversText + ' · M ' + bw.maidens + ' · R ' + bw.runs + ' · W ' + bw.wickets) : 'O 0.0 · M 0 · R 0 · W 0';
    var cp = st.currentPartnership;
    $('livePartLine').textContent = 'Partnership: ' + cp.runs + ' (' + cp.balls + 'b)';

    // Buttons lock
    var ro = isReadOnly();
    qs('#scoringKeypad button').forEach(function (b) { b.disabled = ro || lock.locked; });
    $('wktKeySub').textContent = st.freeHit ? 'Run Out' : st.wicketsLeft + ' left';
    $('undoBtn').disabled = ro || !inn.deliveries.length;
    $('redoBtn').disabled = ro || !(inn.redoStack && inn.redoStack.length);

    var lastD = inn.deliveries[inn.deliveries.length - 1];
    $('lastCommLine').textContent = lastD ? lastD.commentary : 'Ready for first delivery.';
  }

  function buildScorecardHTML(idx) {
    var m = appData.currentMatch;
    var inn = m.innings[idx];
    var team = m.teams[idx];
    var st = Engine.computeInningsStats(inn.deliveries, m.maxOvers);
    var seen = {};
    var batRows = '';
    st.batters.forEach(function (b) {
      seen[b.name.toLowerCase()] = true;
      var active = !b.out && (inn.striker === b.name || inn.nonStriker === b.name);
      batRows += '<tr class="' + (active ? 'is-striker' : '') + '"><td>' + b.name + (inn.striker === b.name && !b.out ? '*' : '') +
        '<span class="cell-sub">' + (b.out ? b.dismissal : 'not out') + '</span></td><td>' + b.runs + '</td><td>' + b.balls +
        '</td><td>' + b.fours + '</td><td>' + b.sixes + '</td><td>' + b.sr + '</td></tr>';
    });
    team.players.forEach(function (p) {
      if (!p.name || seen[p.name.toLowerCase()]) return;
      batRows += '<tr class="is-muted"><td>' + p.name + '<span class="cell-sub">yet to bat</span></td><td>—</td><td>—</td><td>—</td><td>—</td><td>—</td></tr>';
    });
    if (!batRows) batRows = '<tr class="is-muted"><td colspan="6">No batters recorded yet.</td></tr>';

    var bowlRows = st.bowlers.map(function (bw) {
      return '<tr><td>' + bw.name + '</td><td>' + bw.oversText + '</td><td>' + bw.maidens + '</td><td>' + bw.runs + '</td><td>' + bw.wickets + '</td><td>' + bw.econ + '</td></tr>';
    }).join('') || '<tr class="is-muted"><td colspan="6">No bowlers recorded yet.</td></tr>';

    var fowHtml = st.fow.length
      ? st.fow.map(function (f) { return f.wicket + '-' + f.runs + ' (' + f.batter + ', ' + f.overs + ')'; }).join(' · ')
      : 'None';

    var partHtml = st.partnerships.map(function (p, i) {
      var tot = Math.max(1, p.runs);
      var pct1 = Math.round((p.batter1Runs / tot) * 100);
      var rr = p.balls > 0 ? (p.runs / (p.balls / 6)).toFixed(2) : '0.00';
      return '<div class="part-card"><div class="row-between"><strong>Wkt ' + (i + 1) + ': ' + (p.batter1 || '—') + ' & ' + (p.batter2 || '—') + '</strong><span class="tabular" style="font-weight:900;">' + p.runs + ' (' + p.balls + 'b) · RR ' + rr + '</span></div>' +
        '<div class="part-bar"><div class="p1" style="width:' + pct1 + '%"></div><div class="p2" style="width:' + (100 - pct1) + '%"></div></div></div>';
    }).join('') || '<div style="font-size:12.5px;color:var(--text-muted);">No partnerships yet.</div>';

    return '<div class="card stack">' +
      '<div class="row-between"><strong style="font-size:16px;">' + (idx === 0 ? '1st' : '2nd') + ' · ' + team.name + '</strong><span class="badge badge-accent tabular">' + st.totalRuns + '/' + st.wickets + ' (' + st.oversText + ' ov)</span></div>' +
      '<div class="table-wrap"><table class="data-table"><thead><tr><th>Batter</th><th>R</th><th>B</th><th>4s</th><th>6s</th><th>SR</th></tr></thead><tbody>' + batRows +
      '<tr class="is-muted"><td>Extras</td><td>' + st.extras.total + '</td><td colspan="4" style="text-align:left;font-size:11px;">Wd ' + st.extras.wide + ', Nb ' + st.extras.noball + ', B ' + st.extras.bye + ', Lb ' + st.extras.legbye + ', Pen ' + st.extras.penalty + '</td></tr>' +
      '<tr class="is-total"><td>Total</td><td>' + st.totalRuns + '/' + st.wickets + '</td><td colspan="4" style="text-align:left;font-size:11px;">' + st.oversText + ' ov · CRR ' + st.crr + '</td></tr></tbody></table></div>' +
      '<h3 class="card-title">Bowling Figures</h3>' +
      '<div class="table-wrap"><table class="data-table"><thead><tr><th>Bowler</th><th>O</th><th>M</th><th>R</th><th>W</th><th>Econ</th></tr></thead><tbody>' + bowlRows + '</tbody></table></div>' +
      '<h3 class="card-title">Fall of Wickets</h3><div style="font-size:12.5px;color:var(--text-muted);">' + fowHtml + '</div>' +
      '<h3 class="card-title">Partnerships</h3><div class="stack">' + partHtml + '</div></div>';
  }

  function renderScorecard() {
    var m = appData.currentMatch;
    var hl = Engine.computeMatchHighlights(m);
    var t0 = m.teams[0].name, t1 = m.teams[1].name;
    $('scTab0').classList.toggle('active', scTab === '0');
    $('scTab1').classList.toggle('active', scTab === '1');
    $('scTabAll').classList.toggle('active', scTab === 'all');

    $('scSummaryBody').innerHTML =
      '<div class="grid-4" style="margin-bottom:8px;">' +
      '<div class="kpi-card"><div class="kpi-val tabular">' + hl.first.totalRuns + '/' + hl.first.wickets + '</div><div class="kpi-lbl">' + t0 + ' (' + hl.first.oversText + ')</div></div>' +
      '<div class="kpi-card"><div class="kpi-val tabular">' + (m.innings[1].deliveries.length ? hl.second.totalRuns + '/' + hl.second.wickets : '—') + '</div><div class="kpi-lbl">' + t1 + ' (' + hl.second.oversText + ')</div></div>' +
      '<div class="kpi-card"><div class="kpi-val accent">' + (hl.topScorer ? hl.topScorer.runs : 0) + '</div><div class="kpi-lbl">Top: ' + (hl.topScorer ? hl.topScorer.name : '—') + '</div></div>' +
      '<div class="kpi-card"><div class="kpi-val accent">' + (hl.bestBowler ? hl.bestBowler.wickets + '/' + hl.bestBowler.runs : '—') + '</div><div class="kpi-lbl">Best Bowl: ' + (hl.bestBowler ? hl.bestBowler.name : '—') + '</div></div>' +
      '</div>' +
      '<div style="font-size:13.5px;font-weight:800;color:var(--accent);">' + (hl.result ? hl.result.text : 'Match in progress') + ' · Boundaries: ' + hl.totalBoundaries + ' (4s: ' + hl.totalFours + ', 6s: ' + hl.totalSixes + ')</div>';

    var pomSel = $('pomSelect');
    var allNames = Array.from(new Set(
      hl.first.batters
        .concat(hl.second.batters, hl.first.bowlers, hl.second.bowlers)
        .map(function (p) { return p.name; })
        .concat(m.teams[0].players.concat(m.teams[1].players).map(function (p) { return p.name; }))
    )).filter(Boolean);
    pomSel.innerHTML = '<option value="">Select Player...</option>' + allNames.map(function (n) { return '<option value="' + n + '"' + (m.playerOfMatch === n ? ' selected' : '') + '>' + n + '</option>'; }).join('');

    $('scContent').innerHTML = scTab === 'all' ? (buildScorecardHTML(0) + buildScorecardHTML(1)) : buildScorecardHTML(Number(scTab));
  }

  function renderAnalytics() {
    var m = appData.currentMatch;
    var inn = m.innings[analyticsInn];
    var st = Engine.computeInningsStats(inn.deliveries, m.maxOvers);
    var ch = Engine.computeChase(m.innings[0].deliveries, m.innings[1].deliveries, m.maxOvers, m.customTarget);
    qs('[data-an-inn]').forEach(function (b) { b.classList.toggle('active', Number(b.getAttribute('data-an-inn')) === analyticsInn); });
    Charts.renderAllAnalytics(st, analyticsInn === 1 ? ch : null, {
      runsPerOver: $('chRunsOver'),
      batterRuns: $('chBatterRuns'),
      boundaries: $('chBoundaries'),
      bowlingEcon: $('chBowlEcon'),
      partnerships: $('chPartnerships'),
      fowTimeline: $('chFow'),
      rrrProgress: $('chRRR')
    });

    var filter = $('wagonBatterFilter');
    var prev = filter.value;
    filter.innerHTML = '<option value="__all__">All Batters</option>' + st.batters.map(function (b) { return '<option value="' + b.name + '">' + b.name + '</option>'; }).join('');
    if (prev && Array.from(filter.options).some(function (o) { return o.value === prev; })) filter.value = prev;

    var shots = [];
    inn.deliveries.forEach(function (d) {
      if (d.shot && (filter.value === '__all__' || d.batter === filter.value)) {
        shots.push(Object.assign({ runs: d.batterRuns, batter: d.batter }, d.shot));
      }
    });
    Charts.renderWagonWheel($('wagonSvg'), shots, Engine.SHOT_ZONES, null);
    var sl = $('wagonShotList');
    sl.innerHTML = shots.length
      ? shots.map(function (s) { return '<div class="badge">' + (s.batter || 'Batter') + ' · ' + s.zone + ' · ' + s.type + ' (' + s.runs + ')</div>'; }).join('')
      : '<div style="font-size:12px;color:var(--text-muted);">No tagged shots yet. Use Shot Zone on the Live Score screen.</div>';
  }

  function renderCommentary() {
    var m = appData.currentMatch;
    var inn = m.innings[commInn];
    qs('[data-cm-inn]').forEach(function (b) { b.classList.toggle('active', Number(b.getAttribute('data-cm-inn')) === commInn); });
    var list = $('commentaryList');
    list.innerHTML = '';
    if (!inn.deliveries.length) {
      list.innerHTML = '<div class="card" style="color:var(--text-muted);font-size:13px;">No deliveries recorded in this innings yet.</div>';
      return;
    }
    var legalCount = 0;
    var items = inn.deliveries.map(function (d, i) {
      if (d.isLegal) legalCount++;
      return { d: d, i: i, ov: Engine.formatOvers(legalCount) };
    }).reverse();

    items.forEach(function (it) {
      var el = document.createElement('div');
      el.className = 'comm-item';
      el.innerHTML = '<div class="comm-over">' + it.ov + '</div><div class="comm-body"><div>' + it.d.commentary + '</div>' +
        '<div class="comm-meta">' + (it.d.batter || 'Batter') + ' vs ' + (it.d.bowler || 'Bowler') + ' · ' + Engine.deliveryLabel(it.d) + '</div></div>' +
        '<button class="btn btn-sm" style="min-height:32px;padding:0 9px;">Edit</button>';
      el.lastChild.onclick = function () {
        openModal('Edit Commentary (' + it.ov + ')', function (body) {
          body.innerHTML = '<textarea class="textarea" id="cmEditTxt"></textarea><div class="row" style="justify-content:flex-end;"><button class="btn" id="cmEditCancel">Cancel</button><button class="btn btn-primary" id="cmEditSave">Save</button></div>';
          $('cmEditTxt').value = it.d.commentary;
          $('cmEditCancel').onclick = closeModal;
          $('cmEditSave').onclick = function () {
            it.d.commentary = $('cmEditTxt').value.trim() || Engine.generateCommentary(it.d);
            it.d.manualCommentary = true;
            persist(); closeModal(); renderCommentary();
          };
        });
      };
      list.appendChild(el);
    });
  }

  function renderTeams() {
    var m = appData.currentMatch;
    $('toss0Btn').textContent = m.teams[0].name + ' Won';
    $('toss1Btn').textContent = m.teams[1].name + ' Won';
    $('tossNoneBtn').classList.toggle('btn-primary', m.toss.winner === -1);
    $('toss0Btn').classList.toggle('btn-primary', m.toss.winner === 0);
    $('toss1Btn').classList.toggle('btn-primary', m.toss.winner === 1);
    $('tossChoiceSelect').value = m.toss.choice || 'bat';

    var grid = $('teamsEditorGrid');
    grid.innerHTML = '';
    [0, 1].forEach(function (idx) {
      var team = m.teams[idx];
      var isFav = (appData.favourites || []).indexOf(team.name) !== -1;
      var card = document.createElement('div');
      card.className = 'card stack';
      card.innerHTML =
        '<div class="row-between"><strong class="card-title">' + (idx === 0 ? 'Team 1 (Bats 1st)' : 'Team 2 (Bats 2nd)') + '</strong>' +
        '<button class="btn btn-sm" id="favBtn' + idx + '">' + (isFav ? '★ Favourite' : '☆ Favourite') + '</button></div>' +
        '<input class="input" id="tName' + idx + '" placeholder="Team name">' +
        '<div class="row"><input class="input" id="addP' + idx + '" placeholder="Add player name" style="flex:1;"><button class="btn btn-primary btn-sm" id="addPBtn' + idx + '">+ Add</button></div>' +
        '<textarea class="textarea" id="bulkP' + idx + '" placeholder="Or paste full squad (one per line)..."></textarea>' +
        '<div class="row"><button class="btn btn-sm" id="bulkBtn' + idx + '">Replace Squad</button><button class="btn btn-sm" id="fillBtn' + idx + '">Fill 11</button></div>' +
        '<div id="pList' + idx + '" class="stack"></div>';
      grid.appendChild(card);
      $('tName' + idx).value = team.name;
      $('tName' + idx).oninput = function () { team.name = this.value; persist(); };
      $('favBtn' + idx).onclick = function () {
        var i = appData.favourites.indexOf(team.name);
        if (i === -1) appData.favourites.push(team.name); else appData.favourites.splice(i, 1);
        persist(); renderTeams();
      };
      $('addPBtn' + idx).onclick = function () {
        var v = $('addP' + idx).value.trim();
        if (!v) return;
        team.players.push({ id: Engine.makeId('pl'), name: v, role: '' });
        $('addP' + idx).value = ''; persist(); renderTeams();
      };
      $('bulkBtn' + idx).onclick = function () {
        var lines = $('bulkP' + idx).value.split(/[\r\n,]+/).map(function (x) { return x.replace(/^\d+[.)\-\s]+/, '').trim(); }).filter(Boolean);
        if (!lines.length) return;
        team.players = lines.map(function (n) { return { id: Engine.makeId('pl'), name: n, role: '' }; });
        persist(); renderTeams(); showToast('Saved ' + lines.length + ' players');
      };
      $('fillBtn' + idx).onclick = function () {
        for (var i = team.players.length; i < 11; i++) team.players.push({ id: Engine.makeId('pl'), name: 'Player ' + (i + 1), role: '' });
        persist(); renderTeams();
      };

      var plEl = $('pList' + idx);
      team.players.forEach(function (pl, pi) {
        var row = document.createElement('div');
        row.className = 'row';
        row.innerHTML = '<span style="width:20px;font-size:11px;color:var(--text-muted);font-weight:800;">' + (pi + 1) + '.</span>' +
          '<input class="input" style="flex:1;min-height:38px;padding:6px 10px;" value="">' +
          '<button class="btn btn-sm" style="min-width:44px;">' + (pl.role || '—') + '</button>' +
          '<button class="btn btn-sm btn-danger" style="min-width:38px;">×</button>';
        row.children[1].value = pl.name;
        row.children[1].oninput = function () { pl.name = this.value; persist(); };
        row.children[2].onclick = function () {
          var roles = ['', 'C', 'WK', 'C·WK'];
          pl.role = roles[(roles.indexOf(pl.role) + 1) % roles.length];
          persist(); renderTeams();
        };
        row.children[3].onclick = function () { team.players.splice(pi, 1); persist(); renderTeams(); };
        plEl.appendChild(row);
      });
    });
  }

  function renderHistory() {
    var q = ($('historySearch').value || '').toLowerCase();
    var flt = $('historyFilter').value;
    var items = appData.history.filter(function (h) {
      if (flt !== 'all' && h.status !== flt) return false;
      if (q && (h.title + ' ' + h.result + ' ' + h.line1 + ' ' + h.line2).toLowerCase().indexOf(q) === -1) return false;
      return true;
    });
    var el = $('historyList');
    el.innerHTML = '';
    if (!items.length) {
      el.innerHTML = '<div class="card" style="color:var(--text-muted);font-size:13px;">No matching saved matches found.</div>';
      return;
    }
    items.forEach(function (h) {
      var c = document.createElement('div');
      c.className = 'match-item';
      c.innerHTML = '<div class="row-between"><strong>' + h.title + '</strong><span class="badge">' + h.date + '</span></div>' +
        '<div style="font-size:13px;">' + h.line1 + '</div><div style="font-size:13px;">' + h.line2 + '</div>' +
        '<div style="font-size:12.5px;font-weight:800;color:var(--accent);">' + h.result + '</div>' +
        '<div class="row" style="margin-top:6px;">' +
        (h.matchData ? '<button class="btn btn-sm btn-primary" data-reopen>Reopen</button>' : '') +
        '<button class="btn btn-sm" data-copy>Share</button>' +
        '<button class="btn btn-sm btn-danger" data-del>Delete</button></div>';
      var roBtn = c.querySelector('[data-reopen]');
      if (roBtn) roBtn.onclick = function () { appData.currentMatch = JSON.parse(JSON.stringify(h.matchData)); persist(); navigate('live'); showToast('Match reopened'); };
      c.querySelector('[data-copy]').onclick = function () { navigator.clipboard && navigator.clipboard.writeText(h.summaryText || h.result); showToast('Summary copied!'); };
      c.querySelector('[data-del]').onclick = function () {
        if (!confirm('Delete "' + h.title + '" from history?')) return;
        appData.history = appData.history.filter(function (x) { return x.id !== h.id; });
        persist(); renderHistory();
      };
      el.appendChild(c);
    });
  }

  function renderShare() {
    $('fbUrlInput').value = appData.firebaseUrl || Sync.state.dbUrl || '';
    var isB = Sync.state.mode === 'broadcast';
    var isW = Sync.state.mode === 'watch' || Sync.state.mode === 'snapshot';
    $('startLiveBtn').hidden = isB;
    $('stopLiveBtn').hidden = !isB;
    $('liveShareInfo').hidden = !isB;
    $('spectatorBar').hidden = !isW;
    if (isB) {
      var url = location.href.split('?')[0].split('#')[0] + '?live=' + encodeURIComponent(Sync.state.roomId) + '&db=' + encodeURIComponent(Sync.state.dbUrl);
      $('liveWatchUrlInput').value = url;
      Export.renderQR($('liveQrBox'), url);
    }
    updateConnPills();
  }

  function renderActiveView() {
    if (activeView === 'dashboard') renderDashboard();
    else if (activeView === 'live') renderLive();
    else if (activeView === 'scorecard') renderScorecard();
    else if (activeView === 'analytics') renderAnalytics();
    else if (activeView === 'commentary') renderCommentary();
    else if (activeView === 'teams') renderTeams();
    else if (activeView === 'history') renderHistory();
    else if (activeView === 'share') renderShare();
  }

  function wireEvents() {
    qs('[data-view]').forEach(function (btn) {
      btn.addEventListener('click', function () { navigate(btn.getAttribute('data-view')); });
    });
    $('mobileMoreBtn').onclick = function () {
      openModal('More Views', function (body) {
        [['commentary', 'Commentary'], ['teams', 'Teams & Toss'], ['history', 'Match History'], ['share', 'Live Share & QR'], ['settings', 'Settings']].forEach(function (item) {
          var b = document.createElement('button');
          b.className = 'btn'; b.style.width = '100%'; b.textContent = item[1];
          b.onclick = function () { closeModal(); navigate(item[0]); };
          body.appendChild(b);
        });
      });
    };
    $('modalCloseBtn').onclick = closeModal;
    $('modalBackdrop').onclick = function (e) { if (e.target === $('modalBackdrop')) closeModal(); };

    // Dashboard
    $('dashNewMatchBtn').onclick = openNewMatchModal;
    $('sidebarNewMatchBtn').onclick = openNewMatchModal;
    $('liveResetBtn').onclick = openNewMatchModal;
    $('dashContinueBtn').onclick = function () { navigate('live'); };
    qs('[data-goto]').forEach(function (b) { b.onclick = function () { navigate(b.getAttribute('data-goto')); }; });

    // Live scoring
    $('liveInn0Btn').onclick = function () { appData.currentMatch.activeInnings = 0; persist(); renderLive(); };
    $('liveInn1Btn').onclick = function () { appData.currentMatch.activeInnings = 1; persist(); renderLive(); };
    qs('[data-score]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var type = btn.getAttribute('data-score');
        var val = Number(btn.getAttribute('data-val')) || 0;
        if (type === 'run') recordDelivery({ batterRuns: val });
        else recordDelivery({ extraType: type, extraRuns: val });
      });
    });
    $('wicketKeyBtn').onclick = openWicketModal;
    $('moreExtrasBtn').onclick = openMoreExtrasModal;
    $('undoBtn').onclick = undoLast;
    $('redoBtn').onclick = redoLast;
    $('rotateStrikeBtn').onclick = function () {
      var inn = appData.currentMatch.innings[appData.currentMatch.activeInnings];
      var t = inn.striker; inn.striker = inn.nonStriker; inn.nonStriker = t;
      persist(); renderLive(); showToast('Strike rotated');
    };
    $('openBattersBtn').onclick = function () { openCreaseModal('all'); };
    $('openBowlerBtn').onclick = function () { openCreaseModal('bowler'); };
    $('openShotModalBtn').onclick = openShotModal;

    // Scorecard & exports
    qs('[data-sc-tab]').forEach(function (b) { b.onclick = function () { scTab = b.getAttribute('data-sc-tab'); renderScorecard(); }; });
    $('pomSelect').onchange = function () { appData.currentMatch.playerOfMatch = this.value; persist(); };
    $('shareSummaryBtn').onclick = function () {
      var txt = Engine.buildShareText(appData.currentMatch);
      if (navigator.share) navigator.share({ title: 'CRICSCORE PRO', text: txt }).catch(function () { navigator.clipboard && navigator.clipboard.writeText(txt); showToast('Summary copied!'); });
      else { navigator.clipboard && navigator.clipboard.writeText(txt); showToast('Summary copied!'); }
    };
    $('exportCardPdfBtn').onclick = function () { Export.exportPDF(appData.currentMatch, Engine, 'scorecard'); };
    $('exportSummaryPdfBtn').onclick = function () { Export.exportPDF(appData.currentMatch, Engine, 'summary'); };
    $('exportPngBtn').onclick = function () { Export.exportScorecardImage(appData.currentMatch, Engine); };
    $('printCardBtn').onclick = function () { window.print(); };

    // Analytics & commentary
    qs('[data-an-inn]').forEach(function (b) { b.onclick = function () { analyticsInn = Number(b.getAttribute('data-an-inn')); renderAnalytics(); }; });
    $('wagonBatterFilter').onchange = renderAnalytics;
    qs('[data-cm-inn]').forEach(function (b) { b.onclick = function () { commInn = Number(b.getAttribute('data-cm-inn')); renderCommentary(); }; });

    // Teams & toss
    $('swapTeamsBtn').onclick = function () {
      var t = appData.currentMatch.teams;
      var tmp = t[0]; t[0] = t[1]; t[1] = tmp;
      if (appData.currentMatch.toss.winner === 0) appData.currentMatch.toss.winner = 1;
      else if (appData.currentMatch.toss.winner === 1) appData.currentMatch.toss.winner = 0;
      persist(); renderTeams(); showToast('Batting order swapped');
    };
    $('tossNoneBtn').onclick = function () { appData.currentMatch.toss.winner = -1; persist(); renderTeams(); };
    $('toss0Btn').onclick = function () { appData.currentMatch.toss.winner = 0; persist(); renderTeams(); };
    $('toss1Btn').onclick = function () { appData.currentMatch.toss.winner = 1; persist(); renderTeams(); };
    $('tossChoiceSelect').onchange = function () { appData.currentMatch.toss.choice = this.value; persist(); };

    // History & backup
    $('historySearch').oninput = renderHistory;
    $('historyFilter').onchange = renderHistory;
    function doBackup() {
      Export.downloadBlob(new Blob([Storage.exportBackupJSON(appData)], { type: 'application/json' }), 'cricscore-pro-backup.json');
      showToast('Backup downloaded');
    }
    $('backupJsonBtn').onclick = doBackup;
    $('setBackupBtn').onclick = doBackup;
    $('restoreJsonBtn').onclick = function () { $('restoreFileInput').click(); };
    $('setRestoreBtn').onclick = function () { $('restoreFileInput').click(); };
    $('restoreFileInput').onchange = function () {
      var f = this.files[0]; if (!f) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          appData = Storage.importBackupJSON(String(reader.result), Engine);
          persist(); applyTheme(); renderActiveView(); showToast('Backup restored!');
        } catch (err) { showToast(err.message || 'Invalid backup file', true); }
      };
      reader.readAsText(f);
    };

    // Share & Firebase
    $('copySnapLinkBtn').onclick = function () {
      var url = location.href.split('?')[0].split('#')[0] + '#match=' + Sync.encodeSnapshot(appData.currentMatch);
      navigator.clipboard && navigator.clipboard.writeText(url);
      showToast('Snapshot link copied!');
    };
    $('showSnapQrBtn').onclick = function () {
      var url = location.href.split('?')[0].split('#')[0] + '#match=' + Sync.encodeSnapshot(appData.currentMatch);
      Export.renderQR($('snapQrBox'), url);
    };
    $('startLiveBtn').onclick = function () {
      try {
        var url = Sync.startBroadcast($('fbUrlInput').value, appData.currentMatch, updateConnPills);
        appData.firebaseUrl = Sync.state.dbUrl;
        persist(); renderShare();
        navigator.clipboard && navigator.clipboard.writeText(url);
        showToast('Live broadcast started! Link copied.');
      } catch (err) { showToast(err.message, true); }
    };
    $('stopLiveBtn').onclick = function () { Sync.stopBroadcast(); renderShare(); showToast('Live broadcast stopped'); };
    $('copyLiveWatchBtn').onclick = function () { navigator.clipboard && navigator.clipboard.writeText($('liveWatchUrlInput').value); showToast('Watch link copied!'); };
    $('copyRulesBtn').onclick = function () { navigator.clipboard && navigator.clipboard.writeText($('fbRulesPre').textContent); showToast('Rules copied!'); };
    $('takeoverScorerBtn').onclick = function () {
      Sync.stopBroadcast();
      if (history.replaceState) history.replaceState(null, '', location.pathname);
      persist(); renderShare(); renderLive(); showToast('Scorer mode active');
    };

    // Settings
    $('setThemeSwitch').onclick = function () { appData.settings.theme = appData.settings.theme === 'dark' ? 'light' : 'dark'; applyTheme(); persist(); };
    $('setSoundSwitch').onclick = function () { appData.settings.sound = !appData.settings.sound; applyTheme(); persist(); };
    $('setHapticSwitch').onclick = function () { appData.settings.haptics = !appData.settings.haptics; applyTheme(); persist(); };
    $('setCommSwitch').onclick = function () { appData.settings.autoCommentary = !appData.settings.autoCommentary; applyTheme(); persist(); };
    $('setDefaultOvers').onchange = function () { appData.settings.defaultOvers = Number(this.value) || 0; persist(); };
    $('resetPrefsBtn').onclick = function () {
      appData.settings = Storage.defaultAppData(Engine).settings;
      applyTheme(); persist(); showToast('Preferences reset');
    };

    // Keyboard shortcuts (safe against input typing)
    document.addEventListener('keydown', function (e) {
      var tag = (e.target && e.target.tagName || '').toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (activeView !== 'live' || $('modalBackdrop').classList.contains('open')) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redoLast(); else undoLast(); return; }
      var k = e.key.toLowerCase();
      if (k >= '0' && k <= '6') recordDelivery({ batterRuns: Number(k) });
      else if (k === 'w') openWicketModal();
      else if (k === 'e') recordDelivery({ extraType: 'wide', extraRuns: 1 });
      else if (k === 'n') recordDelivery({ extraType: 'noball', extraRuns: 1 });
      else if (k === 'u') undoLast();
      else if (k === 'r') redoLast();
    });

    // Online/Offline reconnection sync
    window.addEventListener('online', function () {
      updateConnPills();
      if (Sync.state.mode === 'broadcast' && Sync.state.pendingSync) Sync.pushMatch(appData.currentMatch, updateConnPills);
    });
    window.addEventListener('offline', function () { updateConnPills(); });
  }

  function applyRemoteMatch(remote) {
    if (!remote || !remote.innings) return;
    appData.currentMatch.maxOvers = Number(remote.maxOvers) || 0;
    appData.currentMatch.customTarget = Number(remote.customTarget) || 0;
    appData.currentMatch.activeInnings = remote.activeInnings === 1 ? 1 : 0;
    if (remote.toss) appData.currentMatch.toss = remote.toss;
    if (remote.teams) appData.currentMatch.teams = remote.teams;
    if (remote.playerOfMatch) appData.currentMatch.playerOfMatch = remote.playerOfMatch;
    appData.currentMatch.innings = [0, 1].map(function (i) {
      var r = remote.innings[i] || {};
      return {
        deliveries: Array.isArray(r.deliveries) ? r.deliveries : [],
        redoStack: [],
        striker: r.striker || '',
        nonStriker: r.nonStriker || '',
        bowler: r.bowler || ''
      };
    });
    renderActiveView();
  }

  // Register Service Worker for Offline PWA
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch(function () {});
  }

  // Boot
  Storage.loadAppData(Engine).then(function (data) {
    appData = data;
    applyTheme();
    wireEvents();

    // Check URL for Snapshot or Live Watch
    if (location.hash && location.hash.indexOf('#match=') === 0) {
      var snap = Sync.decodeSnapshot(location.hash.slice(7));
      if (snap) {
        Sync.state.mode = 'snapshot';
        applyRemoteMatch(snap);
        navigate('live');
      }
    } else if (location.search) {
      var params = new URLSearchParams(location.search);
      var room = params.get('live');
      var db = params.get('db');
      if (room && db) {
        Sync.startWatch(room, db, applyRemoteMatch, updateConnPills);
        navigate('live');
      }
    }

    updateConnPills();
    renderActiveView();
  });
})();
