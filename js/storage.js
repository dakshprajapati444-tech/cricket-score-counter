/* ==========================================================
   CRICSCORE PRO — IndexedDB + localStorage Dual Persistence
   Preserves legacy v1 & v2 match data automatically.
   ========================================================== */
(function (root) {
  'use strict';

  var DB_NAME = 'cricscore_pro_db';
  var DB_VER = 1;
  var STORE_NAME = 'app_state';
  var STATE_KEY = 'cricscore_pro_state_v3';
  var LEGACY_V2 = 'cricket_scorer_state_v2';
  var LEGACY_V1 = 'cricket_scorer_state_v1';

  var dbPromise = null;

  function openDB() {
    if (dbPromise) return dbPromise;
    if (typeof indexedDB === 'undefined') return Promise.resolve(null);
    dbPromise = new Promise(function (resolve) {
      try {
        var req = indexedDB.open(DB_NAME, DB_VER);
        req.onupgradeneeded = function (e) {
          var db = e.target.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME);
          }
        };
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { resolve(null); };
      } catch (_) {
        resolve(null);
      }
    });
    return dbPromise;
  }

  function idbGet(key) {
    return openDB().then(function (db) {
      if (!db) return null;
      return new Promise(function (resolve) {
        try {
          var tx = db.transaction(STORE_NAME, 'readonly');
          var r = tx.objectStore(STORE_NAME).get(key);
          r.onsuccess = function () { resolve(r.result || null); };
          r.onerror = function () { resolve(null); };
        } catch (_) { resolve(null); }
      });
    });
  }

  function idbSet(key, val) {
    return openDB().then(function (db) {
      if (!db) return false;
      return new Promise(function (resolve) {
        try {
          var tx = db.transaction(STORE_NAME, 'readwrite');
          var r = tx.objectStore(STORE_NAME).put(val, key);
          r.onsuccess = function () { resolve(true); };
          r.onerror = function () { resolve(false); };
        } catch (_) { resolve(false); }
      });
    });
  }

  function defaultAppData(Engine) {
    return {
      version: 3,
      settings: {
        theme: 'dark',
        sound: false,
        haptics: true,
        autoCommentary: true,
        defaultOvers: 10
      },
      firebaseUrl: '',
      favourites: [],
      currentMatch: Engine.createEmptyMatch({ maxOvers: 10 }),
      history: []
    };
  }

  function migrateLegacyData(Engine) {
    var base = defaultAppData(Engine);
    try {
      var rawV2 = localStorage.getItem(LEGACY_V2);
      if (rawV2) {
        var old = JSON.parse(rawV2);
        if (old && typeof old === 'object') {
          base.settings.theme = old.theme === 'light' ? 'light' : 'dark';
          base.settings.sound = Boolean(old.soundEnabled);
          base.firebaseUrl = typeof old.firebaseUrl === 'string' ? old.firebaseUrl : '';
          var m = Engine.createEmptyMatch({
            maxOvers: Number(old.maxOvers) || 0,
            customTarget: Number(old.customTarget) || 0,
            toss: old.toss || { winner: -1, choice: 'bat' },
            team1: old.teams && old.teams[0] ? old.teams[0].name : 'Team A',
            team2: old.teams && old.teams[1] ? old.teams[1].name : 'Team B',
            players1: old.teams && old.teams[0] && Array.isArray(old.teams[0].players) ? old.teams[0].players : [],
            players2: old.teams && old.teams[1] && Array.isArray(old.teams[1].players) ? old.teams[1].players : []
          });
          m.activeInnings = old.activeInnings === 1 ? 1 : 0;
          [0, 1].forEach(function (i) {
            var oldInn = old.innings && old.innings[i];
            if (oldInn) {
              m.innings[i].striker = oldInn.striker || '';
              m.innings[i].nonStriker = oldInn.nonStriker || '';
              m.innings[i].bowler = oldInn.bowler || '';
              if (Array.isArray(oldInn.events)) {
                m.innings[i].deliveries = oldInn.events.map(Engine.migrateEvent).filter(Boolean);
              }
            }
          });
          base.currentMatch = m;
          if (Array.isArray(old.history)) {
            base.history = old.history.map(function (h) {
              return {
                id: h.id || Engine.makeId('hist'),
                date: h.date || '',
                title: h.title || 'Saved Match',
                line1: h.line1 || '',
                line2: h.line2 || '',
                result: h.result || '',
                summaryText: h.summaryText || '',
                matchData: null
              };
            });
          }
          return base;
        }
      }

      var rawV1 = localStorage.getItem(LEGACY_V1);
      if (rawV1) {
        var old1 = JSON.parse(rawV1);
        if (old1 && typeof old1 === 'object' && Array.isArray(old1.events)) {
          base.settings.theme = old1.theme === 'light' ? 'light' : 'dark';
          base.currentMatch.maxOvers = Number(old1.maxOvers) || 0;
          base.currentMatch.innings[0].deliveries = old1.events.map(Engine.migrateEvent).filter(Boolean);
        }
      }
    } catch (_) {}
    return base;
  }

  function loadAppData(Engine) {
    return idbGet(STATE_KEY).then(function (data) {
      if (data && data.version === 3 && data.currentMatch) return data;
      try {
        var raw = localStorage.getItem(STATE_KEY);
        if (raw) {
          var parsed = JSON.parse(raw);
          if (parsed && parsed.version === 3 && parsed.currentMatch) return parsed;
        }
      } catch (_) {}
      return migrateLegacyData(Engine);
    });
  }

  function saveAppData(data) {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify(data));
    } catch (_) {}
    return idbSet(STATE_KEY, data);
  }

  function exportBackupJSON(data) {
    return JSON.stringify(data, null, 2);
  }

  function importBackupJSON(raw, Engine) {
    var parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') throw new Error('Invalid backup JSON');
    if (parsed.version === 3 && parsed.currentMatch) return parsed;
    throw new Error('Unsupported backup format');
  }

  root.CricStorage = {
    STATE_KEY: STATE_KEY,
    defaultAppData: defaultAppData,
    loadAppData: loadAppData,
    saveAppData: saveAppData,
    exportBackupJSON: exportBackupJSON,
    importBackupJSON: importBackupJSON
  };
})(typeof window !== 'undefined' ? window : globalThis);
