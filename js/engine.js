/* ==========================================================
   CRICSCORE PRO — Centralized Cricket Scoring Engine (Pure JS)
   Stores overs strictly as integer legal ball counts.
   All stats are derived from structured delivery records.
   ========================================================== */
(function (root) {
  'use strict';

  var MAX_WICKETS = 10;
  var WICKET_TYPES = [
    { id: 'bowled', label: 'Bowled', bowlerCredit: true },
    { id: 'caught', label: 'Caught', bowlerCredit: true },
    { id: 'lbw', label: 'LBW', bowlerCredit: true },
    { id: 'runout', label: 'Run Out', bowlerCredit: false },
    { id: 'stumped', label: 'Stumped', bowlerCredit: true },
    { id: 'hitwicket', label: 'Hit Wicket', bowlerCredit: true },
    { id: 'retired', label: 'Retired Out', bowlerCredit: false }
  ];

  var SHOT_ZONES = [
    'Third Man', 'Point', 'Cover', 'Extra Cover',
    'Long Off', 'Long On', 'Mid-Wicket', 'Fine Leg'
  ];

  var SHOT_TYPES = ['Drive', 'Pull', 'Cut', 'Flick', 'Sweep', 'Lofted', 'Scoop', 'Push'];

  function makeId(prefix) {
    return (prefix || 'd') + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function formatOvers(legalBalls) {
    var b = Math.max(0, Math.floor(Number(legalBalls) || 0));
    return Math.floor(b / 6) + '.' + (b % 6);
  }

  function generateCommentary(d) {
    var bat = d.batter ? d.batter : 'Batter';
    var bowl = d.bowler ? d.bowler : 'Bowler';
    if (d.wicket) {
      var wt = WICKET_TYPES.find(function (x) { return x.id === d.wicket.type; });
      var wLabel = wt ? wt.label : 'Out';
      var outName = d.wicket.dismissed || bat;
      var runPart = d.runs > 0 ? (' (+' + d.runs + (d.runs === 1 ? ' run)' : ' runs)')) : '';
      return 'WICKET! ' + outName + ' dismissed (' + wLabel + ')' + (d.bowler ? ' off ' + bowl : '') + runPart + '.';
    }
    if (d.extraType === 'penalty') return 'Penalty! ' + d.extraRuns + ' bonus runs awarded to batting side.';
    if (d.extraType === 'wide') {
      return d.extraRuns > 1 ? ('Wide ball! ' + d.extraRuns + ' extras conceded.') : 'Wide ball.';
    }
    if (d.extraType === 'noball') {
      return d.batterRuns > 0
        ? ('NO-BALL! ' + bat + ' scores ' + d.batterRuns + (d.batterRuns === 4 ? ' — FOUR!' : d.batterRuns === 6 ? ' — SIX!' : ' off it.') + ' Free hit coming up.')
        : 'No-ball! Free hit coming up.';
    }
    if (d.extraType === 'bye') return d.extraRuns + (d.extraRuns === 1 ? ' bye taken.' : ' byes taken.');
    if (d.extraType === 'legbye') return d.extraRuns + (d.extraRuns === 1 ? ' leg-bye.' : ' leg-byes.');
    if (d.batterRuns === 0) return 'No run.';
    if (d.batterRuns === 1) return 'Single taken by ' + bat + '.';
    if (d.batterRuns === 2) return 'Two runs completed.';
    if (d.batterRuns === 3) return 'Three runs — great running!';
    if (d.batterRuns === 4) return 'FOUR! Beautiful shot by ' + bat + '.';
    if (d.batterRuns === 5) return 'Five runs! Rare bonus off the bat.';
    if (d.batterRuns === 6) return 'SIX! Massive hit from ' + bat + '!';
    return d.runs + ' runs.';
  }

  function deliveryLabel(d) {
    if (d.wicket) {
      if (d.extraType === 'wide') return 'Wd+W';
      if (d.extraType === 'noball') return 'Nb+W';
      return d.batterRuns > 0 ? ('W+' + d.batterRuns) : 'W';
    }
    if (d.extraType === 'penalty') return 'P' + d.extraRuns;
    if (d.extraType === 'wide') return d.extraRuns > 1 ? ('Wd+' + (d.extraRuns - 1)) : 'Wd';
    if (d.extraType === 'noball') return d.batterRuns > 0 ? ('Nb+' + d.batterRuns) : 'Nb';
    if (d.extraType === 'bye') return 'B' + d.extraRuns;
    if (d.extraType === 'legbye') return 'Lb' + d.extraRuns;
    return String(d.batterRuns || 0);
  }

  function createDelivery(opts) {
    var batterRuns = Math.max(0, Math.floor(Number(opts.batterRuns) || 0));
    var extraType = opts.extraType || '';
    var extraRuns = Math.max(0, Math.floor(Number(opts.extraRuns) || 0));
    var isLegal = opts.isLegal !== undefined
      ? Boolean(opts.isLegal)
      : (extraType !== 'wide' && extraType !== 'noball' && extraType !== 'penalty');

    var wicket = null;
    if (opts.wicket) {
      var wt = WICKET_TYPES.find(function (x) { return x.id === opts.wicket.type; }) || WICKET_TYPES[0];
      wicket = {
        type: wt.id,
        dismissed: opts.wicket.dismissed || opts.batter || '',
        creditedToBowler: typeof opts.wicket.creditedToBowler === 'boolean' ? opts.wicket.creditedToBowler : wt.bowlerCredit
      };
    }

    var d = {
      id: opts.id || makeId('del'),
      batter: (opts.batter || '').trim(),
      nonStriker: (opts.nonStriker || '').trim(),
      bowler: (opts.bowler || '').trim(),
      batterRuns: batterRuns,
      extraType: extraType,
      extraRuns: extraRuns,
      runs: batterRuns + extraRuns,
      isLegal: isLegal,
      wicket: wicket,
      shot: opts.shot || null,
      commentary: '',
      manualCommentary: Boolean(opts.manualCommentary),
      timestamp: opts.timestamp || Date.now()
    };
    d.commentary = opts.commentary || generateCommentary(d);
    return d;
  }

  // Safely upgrade legacy v1/v2 events into structured v3 deliveries
  function migrateEvent(e) {
    if (!e || typeof e !== 'object') return null;
    // Already v3 delivery format
    if (typeof e.batterRuns === 'number' && 'extraType' in e && 'timestamp' in e) {
      return e;
    }
    var type = e.type || 'dot';
    var runs = Number(e.runs) || 0;
    var extraRuns = Number(e.extraRuns) || 0;
    var batterRuns = 0;
    var extraType = '';
    if (type === 'wide') {
      extraType = 'wide';
      extraRuns = Math.max(1, runs);
    } else if (type === 'noball') {
      extraType = 'noball';
      extraRuns = 1;
      batterRuns = Math.max(0, runs - 1);
    } else if (type === 'bye') {
      extraType = 'bye';
      extraRuns = runs;
    } else if (type === 'legbye') {
      extraType = 'legbye';
      extraRuns = runs;
    } else if (type === 'run' || (type === 'wicket' && runs > 0)) {
      batterRuns = runs;
    }

    var wicket = e.isWicket ? {
      type: (type === 'wide' || type === 'noball' || (type === 'wicket' && runs > 0)) ? 'runout' : 'bowled',
      dismissed: e.outBatter || e.striker || '',
      creditedToBowler: !(type === 'wicket' && runs > 0) && type !== 'wide' && type !== 'noball'
    } : null;

    return createDelivery({
      id: e.id || makeId('mig'),
      batter: e.striker || '',
      nonStriker: e.nonStriker || '',
      bowler: e.bowler || '',
      batterRuns: batterRuns,
      extraType: extraType,
      extraRuns: extraRuns,
      isLegal: typeof e.isLegal === 'boolean' ? e.isLegal : (extraType !== 'wide' && extraType !== 'noball'),
      wicket: wicket,
      commentary: e.desc || '',
      timestamp: Date.now()
    });
  }

  function isFreeHitActive(deliveries) {
    for (var i = deliveries.length - 1; i >= 0; i--) {
      if (deliveries[i].extraType === 'wide' || deliveries[i].extraType === 'penalty') continue;
      return deliveries[i].extraType === 'noball';
    }
    return false;
  }

  function shouldRotateStrike(d) {
    if (!d || d.extraType === 'penalty') return false;
    var ran = 0;
    if (d.extraType === 'wide') ran = Math.max(0, d.extraRuns - 1);
    else if (d.extraType === 'noball') ran = d.batterRuns;
    else if (d.extraType === 'bye' || d.extraType === 'legbye') ran = d.extraRuns;
    else ran = d.batterRuns;
    return ran % 2 === 1;
  }

  function computeInningsStats(deliveries, maxOvers) {
    var list = Array.isArray(deliveries) ? deliveries : [];
    var totalRuns = 0;
    var wickets = 0;
    var legalBalls = 0;
    var extras = { total: 0, wide: 0, noball: 0, bye: 0, legbye: 0, penalty: 0 };
    var fours = 0;
    var sixes = 0;
    var dots = 0;
    var runBalls = 0;
    var fow = [];
    var overs = [];
    var curOver = { number: 1, deliveries: [], legalBalls: 0, runs: 0, bowlerRuns: 0, wickets: 0, maiden: false };

    var batterMap = {};
    var batters = [];
    var bowlerMap = {};
    var bowlers = [];

    var partnerships = [];
    var curPart = {
      wicketNum: 0,
      runs: 0,
      balls: 0,
      batter1: '',
      batter1Runs: 0,
      batter2: '',
      batter2Runs: 0,
      broken: false
    };

    var rrrSeries = [];

    function getBat(name) {
      if (!name) return null;
      if (!batterMap[name]) {
        var b = { name: name, runs: 0, balls: 0, fours: 0, sixes: 0, sr: '0.0', out: false, dismissal: 'not out', shots: [] };
        batterMap[name] = b;
        batters.push(b);
      }
      return batterMap[name];
    }

    function getBowl(name) {
      if (!name) return null;
      if (!bowlerMap[name]) {
        var bw = { name: name, legalBalls: 0, maidens: 0, runs: 0, wickets: 0, oversText: '0.0', econ: '—', econNum: 0 };
        bowlerMap[name] = bw;
        bowlers.push(bw);
      }
      return bowlerMap[name];
    }

    // Track per-bowler runs inside each over for accurate maiden credit
    var curOverBowlerRuns = {};

    for (var i = 0; i < list.length; i++) {
      var d = list[i];
      totalRuns += d.runs;
      extras.total += d.extraRuns || 0;
      if (d.extraType === 'wide') extras.wide += d.extraRuns;
      else if (d.extraType === 'noball') extras.noball += d.extraRuns;
      else if (d.extraType === 'bye') extras.bye += d.extraRuns;
      else if (d.extraType === 'legbye') extras.legbye += d.extraRuns;
      else if (d.extraType === 'penalty') extras.penalty += d.extraRuns;

      if (d.batterRuns === 4) fours += 1;
      else if (d.batterRuns === 6) sixes += 1;
      else if (d.isLegal && d.runs === 0 && !d.wicket) dots += 1;
      else if (d.batterRuns > 0) runBalls += 1;

      if (d.isLegal) legalBalls += 1;

      // Batter stats
      var bat = getBat(d.batter);
      if (d.nonStriker) getBat(d.nonStriker);
      if (bat) {
        if (d.isLegal || d.extraType === 'noball') bat.balls += 1;
        bat.runs += d.batterRuns;
        if (d.batterRuns === 4) bat.fours += 1;
        if (d.batterRuns === 6) bat.sixes += 1;
        if (d.shot) bat.shots.push({ angle: d.shot.angle, distance: d.shot.distance, zone: d.shot.zone, type: d.shot.type, runs: d.batterRuns });
      }

      // Partnership tracking
      if (d.batter && !curPart.batter1) curPart.batter1 = d.batter;
      if (d.nonStriker && !curPart.batter2 && d.nonStriker !== curPart.batter1) curPart.batter2 = d.nonStriker;
      curPart.runs += d.runs;
      if (d.isLegal || d.extraType === 'noball') curPart.balls += 1;
      if (d.batter && d.batter === curPart.batter1) curPart.batter1Runs += d.batterRuns;
      else if (d.batter && d.batter === curPart.batter2) curPart.batter2Runs += d.batterRuns;

      // Bowler stats
      var bowlRuns = (d.extraType === 'bye' || d.extraType === 'legbye' || d.extraType === 'penalty') ? 0 : d.runs;
      var bowl = getBowl(d.bowler);
      if (bowl) {
        if (d.isLegal) bowl.legalBalls += 1;
        bowl.runs += bowlRuns;
        if (d.wicket && d.wicket.creditedToBowler) bowl.wickets += 1;
      }

      // Wicket / FoW
      if (d.wicket) {
        wickets += 1;
        var outName = d.wicket.dismissed || d.batter;
        var outBat = getBat(outName);
        if (outBat) {
          outBat.out = true;
          var wt = WICKET_TYPES.find(function (x) { return x.id === d.wicket.type; });
          outBat.dismissal = wt ? wt.label.toLowerCase() : 'out';
        }
        fow.push({ wicket: wickets, runs: totalRuns, legalBalls: legalBalls, overs: formatOvers(legalBalls), batter: outName });
        curPart.broken = true;
        curPart.wicketNum = wickets;
        partnerships.push(curPart);
        curPart = { wicketNum: wickets + 1, runs: 0, balls: 0, batter1: '', batter1Runs: 0, batter2: '', batter2Runs: 0, broken: false };
      }

      // Over accumulation
      curOver.deliveries.push(d);
      curOver.runs += d.runs;
      curOver.bowlerRuns += bowlRuns;
      if (d.wicket) curOver.wickets += 1;
      if (d.isLegal) curOver.legalBalls += 1;
      if (d.bowler) curOverBowlerRuns[d.bowler] = (curOverBowlerRuns[d.bowler] || 0) + bowlRuns;

      if (curOver.legalBalls === 6) {
        if (curOver.bowlerRuns === 0) {
          curOver.maiden = true;
          // Credit maiden to the bowler who bowled the over (last bowler if single bowler)
          var overBowlers = Object.keys(curOverBowlerRuns);
          if (overBowlers.length === 1 && bowlerMap[overBowlers[0]]) {
            bowlerMap[overBowlers[0]].maidens += 1;
          }
        }
        overs.push(curOver);
        rrrSeries.push({ over: curOver.number, totalRuns: totalRuns, legalBalls: legalBalls });
        curOver = { number: overs.length + 1, deliveries: [], legalBalls: 0, runs: 0, bowlerRuns: 0, wickets: 0, maiden: false };
        curOverBowlerRuns = {};
      }
    }

    if (curOver.deliveries.length > 0) {
      overs.push(curOver);
      rrrSeries.push({ over: curOver.number, totalRuns: totalRuns, legalBalls: legalBalls });
    }

    if (curPart.runs > 0 || curPart.balls > 0 || curPart.batter1) {
      partnerships.push(curPart);
    }

    for (var bi = 0; bi < batters.length; bi++) {
      var bb = batters[bi];
      bb.sr = bb.balls > 0 ? ((bb.runs / bb.balls) * 100).toFixed(1) : '0.0';
    }
    for (var wi = 0; wi < bowlers.length; wi++) {
      var bw = bowlers[wi];
      bw.oversText = formatOvers(bw.legalBalls);
      bw.econNum = bw.legalBalls > 0 ? bw.runs / (bw.legalBalls / 6) : 0;
      bw.econ = bw.legalBalls > 0 ? bw.econNum.toFixed(2) : '—';
    }

    var crrNum = legalBalls > 0 ? totalRuns / (legalBalls / 6) : 0;
    var crr = legalBalls > 0 ? crrNum.toFixed(2) : '—';
    var projected = (maxOvers > 0 && legalBalls >= 6) ? Math.round(crrNum * maxOvers) : null;

    return {
      totalRuns: totalRuns,
      wickets: wickets,
      wicketsLeft: Math.max(0, MAX_WICKETS - wickets),
      legalBalls: legalBalls,
      oversText: formatOvers(legalBalls),
      extras: extras,
      fours: fours,
      sixes: sixes,
      dots: dots,
      runBalls: runBalls,
      crrNum: crrNum,
      crr: crr,
      projected: projected,
      fow: fow,
      overs: overs,
      batters: batters,
      batterMap: batterMap,
      bowlers: bowlers,
      bowlerMap: bowlerMap,
      partnerships: partnerships,
      currentPartnership: curPart,
      rrrSeries: rrrSeries,
      freeHit: isFreeHitActive(list),
      recentSix: list.slice(-6)
    };
  }

  function computeChase(firstDeliveries, secondDeliveries, maxOvers, customTarget) {
    var s1 = computeInningsStats(firstDeliveries, maxOvers);
    var s2 = computeInningsStats(secondDeliveries, maxOvers);
    var manual = Number(customTarget);
    var hasCustom = Number.isFinite(manual) && manual > 0;
    var hasTarget = hasCustom || firstDeliveries.length > 0;
    var target = hasCustom ? Math.floor(manual) : s1.totalRuns + 1;
    var runsNeeded = Math.max(0, target - s2.totalRuns);
    var ballsLimit = maxOvers > 0 ? maxOvers * 6 : 0;
    var ballsLeft = ballsLimit > 0 ? Math.max(0, ballsLimit - s2.legalBalls) : null;
    var rrr = '—';
    var rrrNum = 0;
    if (hasTarget && runsNeeded > 0 && ballsLeft !== null && ballsLeft > 0) {
      rrrNum = runsNeeded / (ballsLeft / 6);
      rrr = rrrNum.toFixed(2);
    } else if (hasTarget && runsNeeded === 0) {
      rrr = '0.00';
    }
    return {
      hasTarget: hasTarget,
      hasCustomTarget: hasCustom,
      target: target,
      runsNeeded: runsNeeded,
      ballsLeft: ballsLeft,
      rrr: rrr,
      rrrNum: rrrNum,
      targetReached: hasTarget && s2.totalRuns >= target,
      firstStats: s1,
      secondStats: s2
    };
  }

  function isInningsLocked(match, idx) {
    var inn = match.innings[idx];
    var st = computeInningsStats(inn.deliveries, match.maxOvers);
    if (st.wickets >= MAX_WICKETS) return { locked: true, reason: 'all_out', label: 'All Out (10 Wickets)' };
    if (match.maxOvers > 0 && st.legalBalls >= match.maxOvers * 6) return { locked: true, reason: 'overs', label: match.maxOvers + ' Overs Complete' };
    if (idx === 1) {
      var ch = computeChase(match.innings[0].deliveries, inn.deliveries, match.maxOvers, match.customTarget);
      if (ch.targetReached) return { locked: true, reason: 'target', label: 'Target Reached' };
    }
    return { locked: false, reason: null, label: '' };
  }

  function computeMatchResult(match) {
    var ch = computeChase(match.innings[0].deliveries, match.innings[1].deliveries, match.maxOvers, match.customTarget);
    if (!ch.hasTarget) return null;
    var t1 = (match.teams[0].name || 'Team A').trim();
    var t2 = (match.teams[1].name || 'Team B').trim();
    var firstTotal = ch.target - 1;
    if (ch.targetReached) {
      var wLeft = Math.max(0, MAX_WICKETS - ch.secondStats.wickets);
      return { status: 'won_second', winner: t2, margin: wLeft + (wLeft === 1 ? ' wicket' : ' wickets'), text: t2 + ' won by ' + wLeft + (wLeft === 1 ? ' wicket' : ' wickets') };
    }
    var lock2 = isInningsLocked(match, 1);
    if (lock2.locked) {
      if (ch.secondStats.totalRuns === firstTotal) {
        return { status: 'tied', winner: '', margin: 'Tie', text: 'Match Tied!' };
      }
      var rDiff = firstTotal - ch.secondStats.totalRuns;
      return { status: 'won_first', winner: t1, margin: rDiff + (rDiff === 1 ? ' run' : ' runs'), text: t1 + ' won by ' + rDiff + (rDiff === 1 ? ' run' : ' runs') };
    }
    return null;
  }

  function computeMatchHighlights(match) {
    var s1 = computeInningsStats(match.innings[0].deliveries, match.maxOvers);
    var s2 = computeInningsStats(match.innings[1].deliveries, match.maxOvers);
    var allBat = s1.batters.map(function (b) { return Object.assign({ team: match.teams[0].name }, b); })
      .concat(s2.batters.map(function (b) { return Object.assign({ team: match.teams[1].name }, b); }));
    var allBowl = s1.bowlers.map(function (b) { return Object.assign({ team: match.teams[1].name }, b); })
      .concat(s2.bowlers.map(function (b) { return Object.assign({ team: match.teams[0].name }, b); }));

    var topScorer = null;
    allBat.forEach(function (b) {
      if (b.runs > 0 && (!topScorer || b.runs > topScorer.runs || (b.runs === topScorer.runs && b.balls < topScorer.balls))) {
        topScorer = b;
      }
    });
    var bestBowler = null;
    allBowl.forEach(function (bw) {
      if (bw.wickets > 0 || bw.legalBalls > 0) {
        if (!bestBowler || bw.wickets > bestBowler.wickets || (bw.wickets === bestBowler.wickets && bw.runs < bestBowler.runs)) {
          bestBowler = bw;
        }
      }
    });

    return {
      first: s1,
      second: s2,
      topScorer: topScorer,
      bestBowler: bestBowler,
      totalFours: s1.fours + s2.fours,
      totalSixes: s1.sixes + s2.sixes,
      totalBoundaries: s1.fours + s2.fours + s1.sixes + s2.sixes,
      totalRuns: s1.totalRuns + s2.totalRuns,
      totalWickets: s1.wickets + s2.wickets,
      result: computeMatchResult(match)
    };
  }

  function buildShareText(match) {
    var t0 = (match.teams[0].name || 'Team A').trim();
    var t1 = (match.teams[1].name || 'Team B').trim();
    var hl = computeMatchHighlights(match);
    var ch = computeChase(match.innings[0].deliveries, match.innings[1].deliveries, match.maxOvers, match.customTarget);
    var lines = ['🏏 CRICSCORE PRO — ' + t0 + ' vs ' + t1];
    if (match.maxOvers > 0) lines.push('Format: ' + match.maxOvers + ' overs');
    if (match.toss && (match.toss.winner === 0 || match.toss.winner === 1)) {
      var wName = match.toss.winner === 0 ? t0 : t1;
      lines.push('Toss: ' + wName + ' won & chose to ' + (match.toss.choice === 'bowl' ? 'bowl' : 'bat'));
    }
    lines.push('1st — ' + t0 + ': ' + hl.first.totalRuns + '/' + hl.first.wickets + ' (' + hl.first.oversText + ' ov)');
    if (match.innings[1].deliveries.length > 0) {
      lines.push('2nd — ' + t1 + ': ' + hl.second.totalRuns + '/' + hl.second.wickets + ' (' + hl.second.oversText + ' ov)');
    } else {
      lines.push('2nd — ' + t1 + ': Yet to bat');
    }
    if (hl.result) lines.push('Result: ' + hl.result.text);
    else if (ch.hasTarget) lines.push('Target: ' + ch.target + ' · Need ' + ch.runsNeeded + (ch.ballsLeft !== null ? ' off ' + ch.ballsLeft + 'b' : ''));
    if (hl.topScorer) lines.push('Top Scorer: ' + hl.topScorer.name + ' ' + hl.topScorer.runs + '(' + hl.topScorer.balls + ')');
    if (hl.bestBowler && hl.bestBowler.wickets > 0) lines.push('Best Bowling: ' + hl.bestBowler.name + ' ' + hl.bestBowler.wickets + '/' + hl.bestBowler.runs);
    return lines.join('\n');
  }

  function createEmptyMatch(opts) {
    opts = opts || {};
    return {
      id: opts.id || makeId('match'),
      createdAt: opts.createdAt || Date.now(),
      updatedAt: Date.now(),
      formatLabel: opts.formatLabel || (opts.maxOvers ? (opts.maxOvers + ' Overs') : 'Unlimited'),
      maxOvers: Math.max(0, Math.floor(Number(opts.maxOvers) || 0)),
      customTarget: Math.max(0, Math.floor(Number(opts.customTarget) || 0)),
      activeInnings: 0,
      playerOfMatch: '',
      venue: opts.venue || '',
      toss: opts.toss || { winner: -1, choice: 'bat' },
      teams: [
        { name: (opts.team1 || 'Team A').trim(), players: opts.players1 || [] },
        { name: (opts.team2 || 'Team B').trim(), players: opts.players2 || [] }
      ],
      innings: [
        { deliveries: [], redoStack: [], striker: '', nonStriker: '', bowler: '' },
        { deliveries: [], redoStack: [], striker: '', nonStriker: '', bowler: '' }
      ]
    };
  }

  var Engine = {
    MAX_WICKETS: MAX_WICKETS,
    WICKET_TYPES: WICKET_TYPES,
    SHOT_ZONES: SHOT_ZONES,
    SHOT_TYPES: SHOT_TYPES,
    makeId: makeId,
    formatOvers: formatOvers,
    generateCommentary: generateCommentary,
    deliveryLabel: deliveryLabel,
    createDelivery: createDelivery,
    migrateEvent: migrateEvent,
    isFreeHitActive: isFreeHitActive,
    shouldRotateStrike: shouldRotateStrike,
    computeInningsStats: computeInningsStats,
    computeChase: computeChase,
    isInningsLocked: isInningsLocked,
    computeMatchResult: computeMatchResult,
    computeMatchHighlights: computeMatchHighlights,
    buildShareText: buildShareText,
    createEmptyMatch: createEmptyMatch
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Engine;
  else root.CricEngine = Engine;
})(typeof window !== 'undefined' ? window : globalThis);
