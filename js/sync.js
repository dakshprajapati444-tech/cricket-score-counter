/* ==========================================================
   CRICSCORE PRO — Firebase RTDB Live Sync & Snapshot Share
   Read-only spectator mode, scorer token writes, dedup safe.
   ========================================================== */
(function (root) {
  'use strict';

  var Sync = {
    mode: 'local', // 'local' | 'broadcast' | 'watch' | 'snapshot'
    roomId: '',
    dbUrl: '',
    scorerToken: '',
    lastUpdated: null,
    statusText: 'Local',
    eventSource: null,
    pendingSync: false
  };

  function makeRoomCode() {
    var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    var out = 'CS';
    for (var i = 0; i < 4; i++) out += chars[Math.floor(Math.random() * chars.length)];
    return out;
  }

  function makeToken() {
    return 'tok_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10);
  }

  function encodeSnapshot(match) {
    try {
      var json = JSON.stringify(match);
      var bytes = new TextEncoder().encode(json);
      var bin = '';
      for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    } catch (_) {
      return '';
    }
  }

  function decodeSnapshot(str) {
    try {
      var b64 = str.replace(/-/g, '+').replace(/_/g, '/');
      while (b64.length % 4) b64 += '=';
      var bin = atob(b64);
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return JSON.parse(new TextDecoder().decode(bytes));
    } catch (_) {
      return null;
    }
  }

  function buildPayload(match) {
    return {
      meta: {
        updatedAt: Date.now(),
        scorerToken: Sync.scorerToken
      },
      id: match.id,
      maxOvers: match.maxOvers,
      customTarget: match.customTarget,
      activeInnings: match.activeInnings,
      formatLabel: match.formatLabel,
      toss: match.toss,
      playerOfMatch: match.playerOfMatch || '',
      teams: match.teams,
      innings: [
        {
          deliveries: match.innings[0].deliveries,
          striker: match.innings[0].striker,
          nonStriker: match.innings[0].nonStriker,
          bowler: match.innings[0].bowler
        },
        {
          deliveries: match.innings[1].deliveries,
          striker: match.innings[1].striker,
          nonStriker: match.innings[1].nonStriker,
          bowler: match.innings[1].bowler
        }
      ]
    };
  }

  function pushMatch(match, onStatus) {
    if (Sync.mode !== 'broadcast' || !Sync.dbUrl || !Sync.roomId) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      Sync.pendingSync = true;
      Sync.statusText = 'Offline (queued)';
      if (onStatus) onStatus(Sync.statusText);
      return;
    }
    var url = Sync.dbUrl.replace(/\/+$/, '') + '/matches/' + encodeURIComponent(Sync.roomId) + '.json';
    var payload = buildPayload(match);
    Sync.statusText = 'Syncing...';
    if (onStatus) onStatus(Sync.statusText);

    fetch(url, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      Sync.pendingSync = false;
      Sync.lastUpdated = payload.meta.updatedAt;
      Sync.statusText = 'Connected';
      if (onStatus) onStatus(Sync.statusText);
    }).catch(function () {
      Sync.pendingSync = true;
      Sync.statusText = 'Sync failed (retry pending)';
      if (onStatus) onStatus(Sync.statusText);
    });
  }

  function startBroadcast(dbUrl, match, onStatus) {
    var clean = (dbUrl || '').trim().replace(/\/+$/, '');
    if (!/^https:\/\/.+/.test(clean)) throw new Error('Enter a valid https:// Firebase RTDB URL');
    Sync.dbUrl = clean;
    if (!Sync.roomId) Sync.roomId = makeRoomCode();
    if (!Sync.scorerToken) Sync.scorerToken = makeToken();
    Sync.mode = 'broadcast';
    pushMatch(match, onStatus);
    var base = location.href.split('?')[0].split('#')[0];
    return base + '?live=' + encodeURIComponent(Sync.roomId) + '&db=' + encodeURIComponent(Sync.dbUrl);
  }

  function stopBroadcast() {
    if (Sync.eventSource) {
      Sync.eventSource.close();
      Sync.eventSource = null;
    }
    Sync.mode = 'local';
    Sync.pendingSync = false;
    Sync.statusText = 'Local';
  }

  function startWatch(room, dbUrl, onUpdate, onStatus) {
    Sync.mode = 'watch';
    Sync.roomId = room;
    Sync.dbUrl = dbUrl.replace(/\/+$/, '');
    var url = Sync.dbUrl + '/matches/' + encodeURIComponent(room) + '.json';
    Sync.statusText = 'Connecting...';
    if (onStatus) onStatus(Sync.statusText);

    function handleData(d) {
      if (!d || !d.innings) return;
      var ts = d.meta && d.meta.updatedAt ? d.meta.updatedAt : Date.now();
      if (Sync.lastUpdated && ts < Sync.lastUpdated) return; // ignore stale out-of-order updates
      Sync.lastUpdated = ts;
      Sync.statusText = 'Watching Live';
      if (onStatus) onStatus(Sync.statusText);
      onUpdate(d);
    }

    if (typeof EventSource !== 'undefined') {
      var es = new EventSource(url);
      Sync.eventSource = es;
      es.addEventListener('put', function (ev) {
        try {
          var msg = JSON.parse(ev.data);
          if (msg && msg.data) handleData(msg.data);
        } catch (_) {}
      });
      es.addEventListener('patch', function () {
        fetch(url).then(function (r) { return r.json(); }).then(handleData).catch(function () {});
      });
      es.onerror = function () {
        Sync.statusText = 'Reconnecting...';
        if (onStatus) onStatus(Sync.statusText);
      };
    } else {
      fetch(url).then(function (r) { return r.json(); }).then(handleData).catch(function () {});
    }
  }

  root.CricSync = {
    state: Sync,
    makeRoomCode: makeRoomCode,
    encodeSnapshot: encodeSnapshot,
    decodeSnapshot: decodeSnapshot,
    startBroadcast: startBroadcast,
    pushMatch: pushMatch,
    stopBroadcast: stopBroadcast,
    startWatch: startWatch
  };
})(typeof window !== 'undefined' ? window : globalThis);
