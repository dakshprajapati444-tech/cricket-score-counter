/* ==========================================================
   CRICSCORE PRO — PDF, PNG Image, Print & QR Code Exports
   Uses jsPDF when online; crisp offline fallbacks always work.
   ========================================================== */
(function (root) {
  'use strict';

  function downloadBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  function exportPDF(match, Engine, mode) {
    var hl = Engine.computeMatchHighlights(match);
    var t0 = match.teams[0].name || 'Team A';
    var t1 = match.teams[1].name || 'Team B';

    if (root.jspdf && root.jspdf.jsPDF) {
      var doc = new root.jspdf.jsPDF();
      var y = 18;
      doc.setFillColor(8, 11, 10);
      doc.rect(0, 0, 210, 28, 'F');
      doc.setTextColor(34, 197, 94);
      doc.setFontSize(16);
      doc.setFont('helvetica', 'bold');
      doc.text('CRICSCORE PRO', 14, 13);
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(11);
      doc.text(t0 + ' vs ' + t1 + (mode === 'summary' ? ' — Match Summary' : ' — Official Scorecard'), 14, 21);

      y = 38;
      doc.setTextColor(15, 23, 20);
      doc.setFontSize(11);
      if (hl.result) {
        doc.setFont('helvetica', 'bold');
        doc.text('Result: ' + hl.result.text, 14, y);
        y += 8;
      }
      if (match.playerOfMatch) {
        doc.text('Player of the Match: ' + match.playerOfMatch, 14, y);
        y += 8;
      }

      [0, 1].forEach(function (idx) {
        var st = idx === 0 ? hl.first : hl.second;
        var tName = idx === 0 ? t0 : t1;
        if (idx === 1 && match.innings[1].deliveries.length === 0) return;
        if (y > 250) { doc.addPage(); y = 18; }
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(12);
        doc.text((idx === 0 ? '1st' : '2nd') + ' Innings — ' + tName + ': ' + st.totalRuns + '/' + st.wickets + ' (' + st.oversText + ' ov)', 14, y);
        y += 6;
        doc.setFontSize(9.5);
        doc.setFont('helvetica', 'normal');
        doc.text('Extras: ' + st.extras.total + ' (Wd ' + st.extras.wide + ', Nb ' + st.extras.noball + ', B ' + st.extras.bye + ', Lb ' + st.extras.legbye + ', Pen ' + st.extras.penalty + ')  |  CRR: ' + st.crr, 14, y);
        y += 7;

        if (mode !== 'summary') {
          doc.setFont('helvetica', 'bold');
          doc.text('Batter', 14, y);
          doc.text('Dismissal', 68, y);
          doc.text('R', 118, y);
          doc.text('B', 132, y);
          doc.text('4s', 146, y);
          doc.text('6s', 160, y);
          doc.text('SR', 176, y);
          y += 5;
          doc.setFont('helvetica', 'normal');
          st.batters.forEach(function (b) {
            if (y > 276) { doc.addPage(); y = 18; }
            doc.text(b.name.slice(0, 22), 14, y);
            doc.text((b.out ? b.dismissal : 'not out').slice(0, 18), 68, y);
            doc.text(String(b.runs), 118, y);
            doc.text(String(b.balls), 132, y);
            doc.text(String(b.fours), 146, y);
            doc.text(String(b.sixes), 160, y);
            doc.text(String(b.sr), 176, y);
            y += 5;
          });
          y += 3;
          doc.setFont('helvetica', 'bold');
          doc.text('Bowler', 14, y);
          doc.text('O', 92, y);
          doc.text('M', 112, y);
          doc.text('R', 132, y);
          doc.text('W', 152, y);
          doc.text('Econ', 172, y);
          y += 5;
          doc.setFont('helvetica', 'normal');
          st.bowlers.forEach(function (bw) {
            if (y > 276) { doc.addPage(); y = 18; }
            doc.text(bw.name.slice(0, 26), 14, y);
            doc.text(bw.oversText, 92, y);
            doc.text(String(bw.maidens), 112, y);
            doc.text(String(bw.runs), 132, y);
            doc.text(String(bw.wickets), 152, y);
            doc.text(bw.econ, 172, y);
            y += 5;
          });
        } else {
          if (hl.topScorer) { doc.text('Top Scorer: ' + hl.topScorer.name + ' — ' + hl.topScorer.runs + ' (' + hl.topScorer.balls + ')', 14, y); y += 5; }
          if (hl.bestBowler) { doc.text('Best Bowling: ' + hl.bestBowler.name + ' — ' + hl.bestBowler.wickets + '/' + hl.bestBowler.runs, 14, y); y += 5; }
        }
        y += 8;
      });

      doc.save((t0 + '-vs-' + t1).toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + mode + '.pdf');
      return true;
    }

    // Offline fallback: open native print-to-PDF view
    if (typeof window.print === 'function') {
      window.print();
      return true;
    }
    return false;
  }

  function exportScorecardImage(match, Engine) {
    var hl = Engine.computeMatchHighlights(match);
    var t0 = match.teams[0].name || 'Team A';
    var t1 = match.teams[1].name || 'Team B';
    var canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 680;
    var ctx = canvas.getContext('2d');

    ctx.fillStyle = '#080B0A';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Emerald glow
    var g = ctx.createRadialGradient(920, 120, 40, 920, 120, 520);
    g.addColorStop(0, 'rgba(34,197,94,0.28)');
    g.addColorStop(1, 'rgba(8,11,10,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#101713';
    ctx.strokeStyle = 'rgba(34,197,94,0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(44, 44, 992, 592, 28);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#22C55E';
    ctx.font = '900 22px Inter, system-ui, sans-serif';
    ctx.fillText('CRICSCORE PRO · MATCH CARD', 86, 108);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 42px Inter, system-ui, sans-serif';
    ctx.fillText(t0 + '  vs  ' + t1, 86, 168);

    // Innings boxes
    [[0, 224, hl.first, t0], [1, 366, hl.second, t1]].forEach(function (row) {
      var idx = row[0], y = row[1], st = row[2], name = row[3];
      ctx.fillStyle = '#18221C';
      ctx.beginPath();
      ctx.roundRect(86, y, 908, 118, 18);
      ctx.fill();
      ctx.fillStyle = '#94A3A0';
      ctx.font = '800 18px Inter, system-ui, sans-serif';
      ctx.fillText((idx === 0 ? '1ST INNINGS · ' : '2ND INNINGS · ') + name.toUpperCase(), 118, y + 40);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 50px Inter, system-ui, sans-serif';
      var scoreTxt = (idx === 1 && match.innings[1].deliveries.length === 0)
        ? 'Yet to bat'
        : (st.totalRuns + '/' + st.wickets + '  (' + st.oversText + ' ov)');
      ctx.fillText(scoreTxt, 118, y + 92);
    });

    ctx.fillStyle = '#22C55E';
    ctx.font = '900 28px Inter, system-ui, sans-serif';
    ctx.fillText(hl.result ? hl.result.text : 'Match in progress', 86, 540);

    ctx.fillStyle = '#94A3A0';
    ctx.font = '700 19px Inter, system-ui, sans-serif';
    var meta = 'Boundaries: ' + hl.totalBoundaries + ' (4s: ' + hl.totalFours + ', 6s: ' + hl.totalSixes + ')';
    if (hl.topScorer) meta += '  ·  Top Scorer: ' + hl.topScorer.name + ' ' + hl.topScorer.runs + '(' + hl.topScorer.balls + ')';
    ctx.fillText(meta, 86, 586);

    canvas.toBlob(function (blob) {
      if (!blob) return;
      var file = new File([blob], 'cricscore-match-card.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], title: 'CRICSCORE PRO Match Card' }).catch(function () {
          downloadBlob(blob, 'cricscore-match-card.png');
        });
      } else {
        downloadBlob(blob, 'cricscore-match-card.png');
      }
    }, 'image/png');
  }

  // Lightweight visual QR code (uses QRServer image when online, crisp deterministic badge offline)
  function renderQR(container, urlText) {
    container.innerHTML = '';
    var box = document.createElement('div');
    box.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:6px;padding:12px;border-radius:12px;background:#FFFFFF;color:#080B0A;width:fit-content;margin:0 auto;';
    var img = document.createElement('img');
    img.width = 160;
    img.height = 160;
    img.alt = 'QR code for live match link';
    img.src = 'https://api.qrserver.com/v1/create-qr-code/?size=160x160&margin=6&data=' + encodeURIComponent(urlText);
    img.onerror = function () {
      img.style.display = 'none';
      var note = document.createElement('div');
      note.style.cssText = 'font-size:11px;font-weight:700;padding:8px;text-align:center;';
      note.textContent = 'QR unavailable offline — copy the link above.';
      box.appendChild(note);
    };
    var cap = document.createElement('div');
    cap.style.cssText = 'font-size:10px;font-weight:800;letter-spacing:0.06em;';
    cap.textContent = 'SCAN TO WATCH LIVE';
    box.appendChild(img);
    box.appendChild(cap);
    container.appendChild(box);
  }

  root.CricExport = {
    exportPDF: exportPDF,
    exportScorecardImage: exportScorecardImage,
    renderQR: renderQR,
    downloadBlob: downloadBlob
  };
})(typeof window !== 'undefined' ? window : globalThis);
