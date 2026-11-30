/* Atlas du technicien : application de révision hors ligne (code, calcul, réseau et sécurité, IA).
   Données pédagogiques : data/contenu.json et data/parcours.json. Données de l'utilisateur : localStorage, jamais envoyées. */
(function () {
  'use strict';
  var APP_VERSION = '1.2.0';
  var SITE = { url: 'https://jpdev34.github.io/atlas-du-technicien/', nom: 'Atlas du technicien', editeur: 'JPdev34', contact: 'jptdev34@gmail.com', dons: 'https://ko-fi.com/jpdev34',
    autres: [{ nom: 'Anglais pratique', url: 'https://jpdev34.github.io/anglais-pratique/', texte: "L'anglais du quotidien et de l'informatique." }, { nom: 'Analyse comportementale', url: 'https://jpdev34.github.io/analyse-comportementale/', texte: 'Biais, observation, entretien éthique.' }] };
  var STORE_KEY = 'atlas-donnees', THEME_KEY = 'atlas-theme', NAV_KEY = 'atlas-nav';
  var OLD_KEYS = { 'codex-aventurier-code': 'code', 'codex-aventurier-calcul': 'calcul', 'codex-aventurier-infra-securite': 'infra', 'codex-aventurier-ia-claude': 'ia' };
  var NIVEAUX = ['Débutant', 'Intermédiaire', 'Avancé'];
  var RES_TYPES = ['Site', 'Cours en ligne', 'Appli (téléphone)', 'Logiciel (ordinateur)', "Plateforme d'entraînement"];

  var C = null, PA = null;            // contenu, parcours
  var PART = {}, FI = {}, CMD = {}, EXO = {}, PROMPT_BASE = {}, RES = {};
  var app = document.getElementById('app');

  /* ---------- Outils ---------- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function norm(t) { return String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
  function plural(n, s, p) { return n + ' ' + (n > 1 ? (p || s + 's') : s); }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function today() { var d = new Date(); return Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 864e5); }
  function toast(msg) { var old = document.querySelector('.toast'); if (old) old.remove(); var t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg; document.body.appendChild(t); setTimeout(function () { t.remove(); }, 2400); }
  function copyText(txt, msg) {
    var done = function () { toast(msg || 'Copié.'); };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(txt).then(done, fallback); else fallback();
    function fallback() { var ta = document.createElement('textarea'); ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); done(); } catch (e) { toast('Copie impossible : sélectionne le texte à la main.'); } ta.remove(); }
  }
  function fk(p, id) { return p + '/' + id; }

  /* ---------- Thème ---------- */
  function getTheme() { try { var t = localStorage.getItem(THEME_KEY); return t === 'light' || t === 'dark' ? t : 'auto'; } catch (e) { return 'auto'; } }
  function applyTheme() { var t = getTheme(), r = document.documentElement; if (t === 'auto') r.removeAttribute('data-theme'); else r.setAttribute('data-theme', t); }
  function cycleTheme() { var t = getTheme(), n = t === 'auto' ? 'light' : t === 'light' ? 'dark' : 'auto'; try { localStorage.setItem(THEME_KEY, n); } catch (e) {} applyTheme(); toast(n === 'auto' ? 'Thème : automatique (comme ton appareil)' : n === 'light' ? 'Thème : clair' : 'Thème : sombre'); }

  /* ---------- Données de l'utilisateur ---------- */
  var mem = null, storeOk = true;
  function blank() { return { app: 'atlas-du-technicien', schema: 1, fiches: {}, notes: {}, favoris: {}, exos: {}, cartes: {}, quiz: {}, parcours: {}, prompts: {}, essais: {}, tp: {}, creeLe: new Date().toISOString() }; }
  function ensure(o) { var b = blank(); Object.keys(b).forEach(function (k) { if (o[k] == null || (typeof b[k] === 'object' && typeof o[k] !== 'object')) o[k] = b[k]; }); return o; }
  function U() {
    if (mem) return mem;
    try { var raw = localStorage.getItem(STORE_KEY); mem = raw ? ensure(JSON.parse(raw)) : blank(); } catch (e) { storeOk = false; mem = blank(); }
    return mem;
  }
  function save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(mem)); storeOk = true; } catch (e) { storeOk = false; } }
  function ficheState(k) { return U().fiches[k] || ''; }
  function isFav(k) { return !!U().favoris[k]; }

  /* ---------- Accès au contenu ---------- */
  function fichesOf(p, m) { return C.fiches.filter(function (f) { return f.partie === p && (!m || f.matiere === m); }).sort(function (a, b) { return NIVEAUX.indexOf(a.niveau) - NIVEAUX.indexOf(b.niveau); }); }
  function cmdsOf(p) { return C.commandes.filter(function (c) { return c.partie === p; }); }
  function exosOf(p, fid) { return C.exercices.filter(function (e) { return e.partie === p && (!fid || e.sub === fid); }); }
  function allPrompts() {
    var u = U().prompts, perso = Object.keys(u).map(function (id) { var p = u[id]; return { id: id, titre: p.titre, texte: p.texte, description: p.description, partie: p.partie || '', perso: true }; });
    return perso.concat(C.prompts);
  }
  function promptById(id) { var u = U().prompts[id]; if (u) return { id: id, titre: u.titre, texte: u.texte, description: u.description, partie: u.partie || '', perso: true }; return PROMPT_BASE[id]; }
  function partStats(p) {
    var fs = fichesOf(p), u = U(), ok = 0, rv = 0;
    fs.forEach(function (f) { var s = u.fiches[fk(p, f.id)]; if (s === 'compris') ok++; else if (s === 'revoir') rv++; });
    var ex = exosOf(p), exOk = ex.filter(function (e) { return u.exos[fk(p, e.id)]; }).length;
    return { total: fs.length, ok: ok, revoir: rv, exos: ex.length, exOk: exOk };
  }
  function statePill(k) { var s = ficheState(k); return s === 'compris' ? '<span class="pill ok">Compris</span>' : s === 'revoir' ? '<span class="pill warn">À revoir</span>' : ''; }

  /* ---------- Navigation ---------- */
  function route() { var h = decodeURIComponent((location.hash || '#accueil').slice(1)); var parts = h.split('/'); return { name: parts[0] || 'accueil', a: parts[1], b: parts[2], raw: h }; }
  function go(h) { if (location.hash === '#' + h) render(); else location.hash = h; }
  function navStack() { try { return JSON.parse(sessionStorage.getItem(NAV_KEY) || '[]'); } catch (e) { return []; } }
  function setStack(s) { try { sessionStorage.setItem(NAV_KEY, JSON.stringify(s.slice(-80))); } catch (e) {} }
  function track() { var s = navStack(), h = location.hash || '#accueil'; if (s[s.length - 1] !== h) { if (s[s.length - 2] === h) s.pop(); else s.push(h); } setStack(s); }
  function back() { var s = navStack(); if (s.length > 1) { s.pop(); var prev = s[s.length - 1]; setStack(s.slice(0, -1)); location.hash = prev; } else go(parentOf(route())); }
  function parentOf(r) {
    switch (r.name) {
      case 'matiere': case 'reference': case 'exercices': case 'cartes': case 'quiz': return r.a && PART[r.a] ? 'partie/' + r.a : 'accueil';
      case 'fiche': var f = FI[fk(r.a, r.b)]; return f ? 'matiere/' + r.a + '/' + f.matiere : 'accueil';
      case 'commande': return 'reference/' + r.a;
      case 'parcours': return r.a ? 'parcours' : 'accueil';
      default: return 'accueil';
    }
  }
  var scrollMem = {};

  /* ---------- Rendu général ---------- */
  var LOGO = '<svg width="30" height="30" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="14" fill="#1f5fa8"/><circle cx="32" cy="32" r="17" fill="none" stroke="#fff" stroke-width="4"/><path d="M32 12v40M12 32h40" stroke="#9fd2ff" stroke-width="3"/><circle cx="32" cy="32" r="5" fill="#fff"/></svg>';
  function shell(inner, r) {
    var isHome = r.name === 'accueil';
    return '<header class="top no-print"><div class="wrap">' +
      '<button class="icon-btn" data-act="back" aria-label="Retour" title="Retour"' + (isHome ? ' hidden' : '') + '>←</button>' +
      '<a class="brand" href="#accueil" aria-label="Accueil">' + LOGO + '<b>Atlas du technicien</b></a>' +
      '<a class="icon-btn" href="#recherche" aria-label="Rechercher" title="Rechercher"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg></a>' +
      '<button class="icon-btn" data-act="theme" aria-label="Changer de thème" title="Thème clair, sombre ou automatique"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 0 0 16z" fill="currentColor"/></svg></button>' +
      '</div></header><main id="main" tabindex="-1"><div class="wrap stack" style="gap:20px">' + inner + '</div></main>';
  }
  function render() {
    var r = route(), html;
    try { html = (VIEWS[r.name] || notFound)(r); } catch (e) { console.error(e); html = notFound(); }
    var pp = r.a && PART[r.a] ? r.a : ''; if (pp) document.documentElement.setAttribute('data-part', pp); else document.documentElement.removeAttribute('data-part');
    app.innerHTML = shell(html, r);
    var titleEl = app.querySelector('h1');
    document.title = (r.name === 'accueil' || !titleEl ? '' : titleEl.textContent + ' · ') + 'Atlas du technicien';
    after(r);
    var y = scrollMem[location.hash || '#accueil'];
    window.scrollTo(0, y || 0);
  }
  function notFound() { return '<section class="panel"><h1>Page introuvable</h1><p><a href="#accueil">Revenir à l\'accueil</a></p></section>'; }
  function crumbs(list) { return '<nav class="crumbs" aria-label="Fil d\'Ariane">' + list.map(function (c, i) { return (i ? '<span aria-hidden="true">›</span>' : '') + (c[0] ? '<a href="#' + c[0] + '">' + esc(c[1]) + '</a>' : '<span>' + esc(c[1]) + '</span>'); }).join('') + '</nav>'; }
  function tile(href, ico, title, text, meta, cls) { return '<a class="tile ' + (cls || '') + '" href="#' + href + '"><span class="ico" aria-hidden="true">' + ico + '</span><div class="stack" style="gap:4px"><h3>' + esc(title) + '</h3>' + (text ? '<p>' + esc(text) + '</p>' : '') + '</div>' + (meta ? '<div class="meta">' + meta + '</div>' : '') + '</a>'; }
  function bar(ok, total, cls) { var pct = total ? Math.round(ok / total * 100) : 0; return '<div class="bar" role="img" aria-label="' + pct + ' %"><i class="' + (cls || '') + '" style="width:' + pct + '%"></i></div>'; }

  function heroArt() {
    var pts = [[40,60],[110,30],[170,90],[240,40],[320,80],[370,30],[80,150],[160,180],[230,140],[300,190],[360,140],[120,230],[260,235],[340,240]], ln = [[0,1],[1,2],[2,3],[3,4],[4,5],[0,6],[6,7],[7,8],[2,8],[8,9],[9,10],[4,10],[7,11],[9,12],[12,13],[10,13],[3,8]];
    var cols = ['#6aa6ff', '#f0b44c', '#3fd1a6', '#b18cff'];
    return ln.map(function (l) { return '<line x1="' + pts[l[0]][0] + '" y1="' + pts[l[0]][1] + '" x2="' + pts[l[1]][0] + '" y2="' + pts[l[1]][1] + '"/>'; }).join('') +
      pts.map(function (p, i) { return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + (i % 3 ? 4 : 6) + '" fill="' + cols[i % 4] + '"/>'; }).join('');
  }
  var VIEWS = {};

  /* ---------- Accueil ---------- */
  VIEWS.accueil = function () {
    var nbF = C.fiches.length, nbC = C.commandes.length, nbE = C.exercices.length;
    var h = '<section class="hero"><svg class="hero-art" viewBox="0 0 400 260" aria-hidden="true">' + heroArt() + '</svg><div class="hero-in"><div class="eyebrow">Apprendre · Pratiquer · Réviser</div><h1>Atlas du technicien</h1>' +
      '<p>Python, algorithmes, réseau, cybersécurité défensive et IA, expliqués simplement. Des fiches claires, des exemples commentés, des exercices et des cartes mémoire, gratuitement et même sans connexion.</p>' +
      '<div class="actions"><a class="btn hero-cta" href="#parcours">Suivre un parcours</a><a class="btn ghost" href="#reviser">Réviser aujourd\'hui</a></div>' +
      '<div class="figures"><span><b>' + nbF + '</b>fiches</span><span><b>' + nbC + '</b>commandes et formules</span><span><b>' + nbE + '</b>exercices</span><span><b>' + C.glossaire.length + '</b>termes au glossaire</span></div></div></section>';
    h += '<section class="stack"><h2>Choisis une partie</h2><div class="tiles parts">' + C.parties.map(function (p) {
      var s = partStats(p.id), pct = s.total ? Math.round(s.ok / s.total * 100) : 0;
      return '<a class="tile ptile p-' + p.id + '" href="#partie/' + p.id + '"><div class="band"><span class="pico" aria-hidden="true">' + esc(p.icone) + '</span><span class="pcount">' + s.total + '<small>fiches</small></span></div>' +
        '<div class="pbody"><h3>' + esc(p.nom) + '</h3><p>' + esc(p.sousTitre) + '</p><div class="pbar" role="img" aria-label="' + pct + ' % compris"><i style="width:' + pct + '%"></i></div><span class="small muted">' + (s.ok ? s.ok + ' comprise' + (s.ok > 1 ? 's' : '') + ' sur ' + s.total : 'Pas encore commencé') + '</span></div></a>';
    }).join('') + '</div></section>';
    h += '<section class="stack"><h2>Outils</h2><div class="tiles">' +
      tile('parcours', '⇢', 'Parcours', 'Des programmes de formation jour par jour, avec les fiches à lire.', '', 'p-code') +
      tile('reviser', '↻', 'Réviser', 'Cartes mémoire et quiz, pour chaque partie.', '', 'p-infra') +
      tile('prompts', '✎', 'Atelier de prompts', 'Écris ton prompt, compare-le à un modèle, garde les meilleurs.', '', 'p-ia') +
      tile('ressources', '↗', 'Ressources', 'Sites, cours et applis recommandés, gratuits en priorité.', '', 'p-calcul') +
      tile('glossaire', 'A–Z', 'Glossaire', 'Tous les mots techniques, définis en une phrase.', '', 'p-code') +
      tile('favoris', '★', 'Favoris', 'Ce que tu as mis de côté.', '', 'p-calcul') +
      tile('progression', '▮', 'Ma progression', 'Fiches comprises, à revoir, exercices réussis.', '', 'p-infra') +
      tile('sauvegarde', '⇩', 'Sauvegarde', 'Exporter ou importer tes données.', '', 'p-ia') +
      tile('installer', '⤓', 'Installer l\'appli', 'Sur ordinateur ou téléphone, utilisable hors connexion.', '', 'p-code') +
      '</div></section>';
    h += donBox();
    h += '<p class="foot no-print"><a href="#a-propos">À propos</a><a href="#mentions">Mentions légales et données</a>' + (SITE.dons ? '<a href="' + esc(SITE.dons) + '" target="_blank" rel="noopener">Faire un don</a>' : '') + '<button class="linklike" data-act="share">Partager l\'application</button></p>';
    return h;
  };

  /* ---------- Partie ---------- */
  VIEWS.partie = function (r) {
    var p = PART[r.a]; if (!p) return notFound();
    var s = partStats(p.id), hasEx = s.exos > 0;
    var h = crumbs([['accueil', 'Accueil'], [null, p.nom]]) +
      '<header class="part-hero"><span class="pico" aria-hidden="true">' + esc(p.icone) + '</span><div class="stack" style="gap:6px"><div class="eyebrow">' + esc(p.sousTitre) + '</div><h1>' + esc(p.nom) + '</h1><p>' + esc(p.description) + '</p></div></header>';
    h += '<section class="stack"><h2>Matières</h2><div class="tiles big">' + p.matieres.map(function (m) {
      var fs = fichesOf(p.id, m.id), ok = fs.filter(function (f) { return ficheState(fk(p.id, f.id)) === 'compris'; }).length;
      return tile('matiere/' + p.id + '/' + m.id, esc(m.icone), m.nom, m.description, '<span class="pill">' + plural(fs.length, 'fiche') + '</span>' + (ok ? '<span class="pill ok">' + ok + ' comprise' + (ok > 1 ? 's' : '') + '</span>' : ''));
    }).join('') + '</div></section>';
    h += '<section class="stack"><h2>Pour travailler</h2><div class="tiles">' +
      tile('reference/' + p.id, '⌘', p.cmdNom, plural(cmdsOf(p.id).length, 'élément') + ', avec exemple expliqué.') +
      (hasEx ? tile('exercices/' + p.id, '✓', 'Exercices', s.exOk + ' réussi' + (s.exOk > 1 ? 's' : '') + ' sur ' + s.exos + '.') : '') +
      tile('cartes/' + p.id, '↻', 'Cartes mémoire', 'Retenir les notions et les commandes.') +
      tile('quiz/' + p.id, '?', 'Quiz', '10 questions tirées des fiches.') +
      tile('ressources/' + p.id, '↗', 'Ressources', 'Sites et applis pour cette partie.') +
      tile('prompts/' + p.id, '✎', 'Atelier de prompts', 'Écris ton prompt, puis compare-le au modèle.') +
      '</div></section>';
    h += '<section class="panel"><h2>Ta progression</h2><p class="small muted">' + s.ok + ' fiche' + (s.ok > 1 ? 's' : '') + ' comprise' + (s.ok > 1 ? 's' : '') + ' sur ' + s.total + (s.revoir ? ', ' + s.revoir + ' à revoir' : '') + '.</p>' + bar(s.ok, s.total, 'ok') + '</section>';
    return h;
  };

  /* ---------- Matière ---------- */
  VIEWS.matiere = function (r) {
    var p = PART[r.a]; if (!p) return notFound();
    var m = p.matieres.filter(function (x) { return x.id === r.b; })[0]; if (!m) return notFound();
    var fs = fichesOf(p.id, m.id);
    var h = crumbs([['accueil', 'Accueil'], ['partie/' + p.id, p.nom], [null, m.nom]]) +
      '<header class="stack" style="gap:6px"><div class="eyebrow">' + esc(p.nom) + '</div><h1>' + esc(m.nom) + '</h1><p class="muted">' + esc(m.description) + '</p></header>';
    NIVEAUX.forEach(function (n) {
      var l = fs.filter(function (f) { return f.niveau === n; }); if (!l.length) return;
      h += '<section class="stack"><h2>' + n + '</h2><div class="rows">' + l.map(function (f) {
        var k = fk(p.id, f.id), nEx = exosOf(p.id, f.id).length;
        return '<a class="row-btn" href="#fiche/' + k + '"><span class="t"><b>' + esc(f.titre) + '</b><span>' + esc(cut(f.definition, 120)) + '</span></span>' + statePill(k) + (nEx ? '<span class="pill">' + plural(nEx, 'exercice') + '</span>' : '') + (isFav('f:' + k) ? '<span aria-label="Favori">★</span>' : '') + '</a>';
      }).join('') + '</div></section>';
    });
    return h;
  };
  function cut(t, n) { t = String(t || ''); return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : t; }

  /* ---------- Fiche ---------- */
  VIEWS.fiche = function (r) {
    var k = fk(r.a, r.b), f = FI[k], p = PART[r.a]; if (!f || !p) return notFound();
    var m = p.matieres.filter(function (x) { return x.id === f.matiere; })[0] || { nom: '' };
    var st = ficheState(k), fav = isFav('f:' + k);
    var list = fichesOf(p.id, f.matiere), i = list.indexOf(f);
    var h = crumbs([['accueil', 'Accueil'], ['partie/' + p.id, p.nom], ['matiere/' + p.id + '/' + f.matiere, m.nom], [null, f.titre]]);
    h += '<header class="fiche-head"><div class="actions" style="gap:6px"><span class="pill accent">' + esc(f.niveau) + '</span>' + statePill(k) + '</div><h1>' + esc(f.titre) + '</h1>' +
      '<div class="actions no-print"><button class="btn ' + (st === 'compris' ? 'ok' : 'ghost') + '" data-act="state" data-k="' + k + '" data-v="compris" aria-pressed="' + (st === 'compris') + '">✓ J\'ai compris</button>' +
      '<button class="btn ' + (st === 'revoir' ? 'warn' : 'ghost') + '" data-act="state" data-k="' + k + '" data-v="revoir" aria-pressed="' + (st === 'revoir') + '">↻ À revoir</button>' +
      '<button class="btn ghost" data-act="fav" data-k="f:' + k + '" aria-pressed="' + fav + '">' + (fav ? '★ Favori' : '☆ Favori') + '</button></div></header>';
    if (f.image) h += '<p class="image">' + esc(f.image) + '</p>';
    if (f.tp) h += tpBody(f, k);
    else h += '<section class="panel">' + field('C\'est quoi ?', '<p>' + esc(f.definition) + '</p>') + field('À quoi ça sert ?', '<p>' + esc(f.utilite) + '</p>') + '</section>';
    if (f.mots && f.mots.length) h += '<section class="panel">' + field('Les mots à connaître', ul(f.mots, true)) + '</section>';
    if (f.regles && f.regles.length) h += '<section class="panel">' + field('Les règles', ul(f.regles)) + '</section>';
    if (f.exempleCode) h += '<section class="panel">' + field('Exemple', codeBox(f.exempleCode) + (f.exempleEtapes && f.exempleEtapes.length ? '<h3 style="margin-top:12px" class="small muted">Explication, ligne par ligne</h3><ol class="steps">' + f.exempleEtapes.map(function (x) { return '<li><span>' + esc(x) + '</span></li>'; }).join('') + '</ol>' : '')) + '</section>';
    if (f.erreurs && f.erreurs.length) h += '<section class="panel warn">' + field('Les erreurs fréquentes', ul(f.erreurs)) + '</section>';
    var cl = cmdsOf(p.id).filter(function (c) { return (c.liens || []).indexOf(f.id) >= 0; });
    if (cl.length) h += '<section class="stack"><h2>' + esc(p.cmdNom) + ' liés</h2><div class="chips">' + cl.map(function (c) { return '<a class="chip-btn" href="#commande/' + p.id + '/' + c.id + '"><code>' + esc(c.nom) + '</code></a>'; }).join('') + '</div></section>';
    var ex = exosOf(p.id, f.id);
    if (ex.length) h += '<section class="stack" id="exos"><h2>Exercices</h2>' + ex.map(function (e) { return renderExo(e); }).join('') + '</section>';
    var li = (f.liens || []).map(function (id) { return FI[id.indexOf("/") > 0 ? id : fk(p.id, id)]; }).filter(Boolean);
    if (li.length) h += '<section class="stack"><h2>Notions liées</h2><div class="chips">' + li.map(function (x) { return '<a class="chip-btn" href="#fiche/' + x.partie + '/' + x.id + '">' + esc(x.titre) + '</a>'; }).join('') + '</div></section>';
    h += '<section class="panel no-print"><label class="f" for="note">Mes notes sur cette fiche<textarea id="note" data-note="' + k + '" placeholder="Écris ici ce que tu veux retenir, un exemple à toi, une question…">' + esc(U().notes[k] || '') + '</textarea></label><p class="small muted">Enregistré automatiquement sur cet appareil.</p></section>';
    h += '<nav class="actions no-print" style="justify-content:space-between">' + (i > 0 ? '<a class="btn ghost" href="#fiche/' + p.id + '/' + list[i - 1].id + '">← ' + esc(cut(list[i - 1].titre, 34)) + '</a>' : '<span></span>') + (i < list.length - 1 ? '<a class="btn ghost" href="#fiche/' + p.id + '/' + list[i + 1].id + '">' + esc(cut(list[i + 1].titre, 34)) + ' →</a>' : '') + '</nav>';
    return h;
  };
  function tpBody(f, k) {
    var done = (U().tp || {})[k] || {}, n = (f.etapes || []).filter(function (e, i) { return done[i]; }).length, tot = (f.etapes || []).length;
    var h = '<section class="panel">' + field('Objectif', '<p>' + esc(f.definition) + '</p>') + field('Ce que tu vas apprendre', '<p>' + esc(f.utilite) + '</p>') +
      '<div class="actions" style="gap:6px"><span class="pill">⏱ ' + esc(f.duree || '') + '</span><span class="pill" id="tp-prog">' + n + ' / ' + tot + ' étapes faites</span></div></section>';
    if (f.materiel && f.materiel.length) h += '<section class="panel">' + field('Ce qu\'il te faut', ul(f.materiel)) + '</section>';
    h += '<section class="stack"><h2>Les étapes</h2>' + (f.etapes || []).map(function (e, i) {
      return '<article class="panel tp-step' + (done[i] ? ' done' : '') + '"><div class="tp-num">' + (i + 1) + '</div><div class="tp-body"><h3>' + esc(e.titre) + '</h3><p>' + esc(e.texte) + '</p>' + (e.code ? codeBox(e.code) : '') +
        (e.verif ? '<p class="small"><b>Vérifie :</b> ' + esc(e.verif) + '</p>' : '') +
        '<label class="tp-check no-print"><input type="checkbox" data-tp="' + k + '" data-i="' + i + '"' + (done[i] ? ' checked' : '') + '> Étape faite</label></div></article>';
    }).join('') + '</section>';
    if (f.resultat) h += '<section class="panel ok">' + field('Résultat attendu', '<p>' + esc(f.resultat) + '</p>') + '</section>';
    if (f.plusLoin && f.plusLoin.length) h += '<section class="panel">' + field('Pour aller plus loin', ul(f.plusLoin)) + '</section>';
    return h;
  }
  function field(t, inner) { return '<div class="field"><h3>' + t + '</h3>' + inner + '</div>'; }
  function ul(a, bold) { return '<ul>' + a.map(function (x) { if (bold && x.indexOf(' : ') > 0) { var i = x.indexOf(' : '); return '<li><b>' + esc(x.slice(0, i)) + '</b> : ' + esc(x.slice(i + 3)) + '</li>'; } return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>'; }
  function codeBox(code) { return '<div class="code-box"><pre class="code">' + esc(code) + '</pre><button class="btn ghost small copy no-print" data-act="copy" data-text="' + esc(code) + '">Copier</button></div>'; }

  /* ---------- Exercices ---------- */
  var exoUI = {};
  function ui(id) { return exoUI[id] || (exoUI[id] = { hints: 0, soluce: false, fb: null, val: '', order: null }); }
  function mix(n) { var a = shuffle(Array.from({ length: n }, function (_, i) { return i; })); if (n > 1 && a.every(function (v, i) { return v === i; })) a.reverse(); return a; }
  function renderExo(e) {
    var k = fk(e.partie, e.id), u = ui(k), done = U().exos[k];
    if (e.type === 'ordre' && !u.order) u.order = mix((e.etapes || []).length);
    var body;
    if (e.type === 'qcm') body = '<div role="radiogroup" class="stack" style="gap:6px">' + (e.choix || []).map(function (c) {
      var cls = u.fb && u.val === c ? (u.fb.ok ? ' good' : ' wrong') : '';
      return '<label class="choice' + cls + '"><input type="radio" name="q-' + esc(k) + '" value="' + esc(c) + '"' + (u.val === c ? ' checked' : '') + ' data-act="exo-pick" data-k="' + esc(k) + '"><span>' + esc(c) + '</span></label>';
    }).join('') + '</div>';
    else if (e.type === 'ordre') body = '<ol class="order">' + u.order.map(function (ix, pos) { return '<li><span>' + esc(e.etapes[ix]) + '</span><button class="btn ghost small" data-act="exo-up" data-k="' + esc(k) + '" data-pos="' + pos + '" aria-label="Monter"' + (pos === 0 ? ' disabled' : '') + '>↑</button><button class="btn ghost small" data-act="exo-down" data-k="' + esc(k) + '" data-pos="' + pos + '" aria-label="Descendre"' + (pos === u.order.length - 1 ? ' disabled' : '') + '>↓</button></li>'; }).join('') + '</ol>';
    else body = '<label class="f">Ta réponse<input type="text" value="' + esc(u.val) + '" data-exo-input="' + esc(k) + '" autocomplete="off" autocapitalize="off" spellcheck="false"></label>';
    var nH = (e.indices || []).length;
    return '<article class="exo' + (done ? ' done' : '') + '" id="exo-' + esc(k.replace('/', '-')) + '">' +
      '<div class="actions" style="justify-content:space-between;align-items:center"><h3>' + esc(e.titre || 'Exercice') + '</h3>' + (done ? '<span class="pill ok">Réussi</span>' : '') + '</div>' +
      '<p>' + esc(e.enonce) + '</p>' + (e.code ? '<pre class="code">' + esc(e.code) + '</pre>' : '') + body +
      (e.indices || []).slice(0, u.hints).map(function (x, i) { return '<div class="hint"><b>Indice ' + (i + 1) + '.</b> ' + esc(x) + '</div>'; }).join('') +
      (u.fb ? '<p class="fb ' + (u.fb.ok ? 'ok' : 'bad') + '" role="status">' + esc(u.fb.msg) + '</p>' : '') +
      (u.soluce ? '<div class="soluce"><b>Solution.</b> ' + esc(e.soluce || '') + (e.type === 'ordre' ? '<ol style="margin-top:6px">' + e.etapes.map(function (x) { return '<li><code>' + esc(x) + '</code></li>'; }).join('') + '</ol>' : e.reponse ? '<div class="small" style="margin-top:4px">Réponse : <code>' + esc(String(e.reponse).split('|')[0].trim()) + '</code></div>' : '') + '</div>' : '') +
      '<div class="actions no-print"><button class="btn ghost" data-act="exo-hint" data-k="' + esc(k) + '"' + (u.hints >= nH ? ' disabled' : '') + '>Indice' + (nH ? ' (' + Math.min(u.hints + 1, nH) + '/' + nH + ')' : '') + '</button>' +
      '<button class="btn" data-act="exo-check" data-k="' + esc(k) + '">Vérifier</button>' +
      '<button class="btn ghost" data-act="exo-soluce" data-k="' + esc(k) + '"' + (u.soluce ? ' disabled' : '') + '>Solution</button>' +
      (e.type === 'ordre' ? '<button class="btn ghost" data-act="exo-mix" data-k="' + esc(k) + '">Mélanger</button>' : '') + '</div></article>';
  }
  var nrm = function (s) { return String(s || '').toLowerCase().replace(/[\s,;"'`.]+/g, '').trim(); };
  function checkExo(e) {
    var k = fk(e.partie, e.id), u = ui(k), ok = false;
    if (e.type === 'qcm') { if (!u.val) { u.fb = { ok: false, msg: 'Choisis une réponse avant de vérifier.' }; return; } ok = nrm(u.val) === nrm(e.reponse); }
    else if (e.type === 'ordre') ok = u.order.every(function (v, i) { return v === i; });
    else { if (!u.val.trim()) { u.fb = { ok: false, msg: 'Écris une réponse avant de vérifier.' }; return; } ok = String(e.reponse || '').split('|').some(function (x) { return nrm(x) === nrm(u.val); }); }
    if (ok) { U().exos[k] = { date: new Date().toISOString(), avecSolution: !!u.soluce }; save(); }
    u.fb = ok ? { ok: true, msg: u.soluce ? 'C\'est juste. Refais-le demain sans regarder la solution pour vérifier que c\'est acquis.' : 'Bravo, c\'est juste !' } : { ok: false, msg: 'Pas encore. Relis l\'énoncé ou prends un indice.' };
  }
  function rerenderExo(k) { var e = EXO[k], el = document.getElementById('exo-' + k.replace('/', '-')); if (!e || !el) return; var t = document.createElement('div'); t.innerHTML = renderExo(e); el.replaceWith(t.firstElementChild); }
  VIEWS.exercices = function (r) {
    var p = PART[r.a]; if (!p) return notFound();
    var h = crumbs([['accueil', 'Accueil'], ['partie/' + p.id, p.nom], [null, 'Exercices']]) + '<header class="stack" style="gap:6px"><div class="eyebrow">' + esc(p.nom) + '</div><h1>Exercices</h1><p class="muted">Utilise les indices avant la solution. Un exercice réussi est enregistré sur cet appareil.</p></header>';
    p.matieres.forEach(function (m) {
      fichesOf(p.id, m.id).forEach(function (f) {
        var ex = exosOf(p.id, f.id); if (!ex.length) return;
        h += '<section class="stack"><div class="actions" style="justify-content:space-between;align-items:center"><h2>' + esc(f.titre) + '</h2><a class="btn ghost small" href="#fiche/' + p.id + '/' + f.id + '">Relire la fiche</a></div>' + ex.map(renderExo).join('') + '</section>';
      });
    });
    return h;
  };

  /* ---------- Référence (commandes, formules, fonctions) ---------- */
  var refState = { cat: '', q: '' };
  VIEWS.reference = function (r) {
    var p = PART[r.a]; if (!p) return notFound();
    var list = cmdsOf(p.id), cats = p.categories.filter(function (c) { return list.some(function (x) { return x.cat === c; }); });
    if (refState.part !== p.id) refState = { part: p.id, cat: '', q: '' };
    var h = crumbs([['accueil', 'Accueil'], ['partie/' + p.id, p.nom], [null, p.cmdNom]]) +
      '<header class="stack" style="gap:6px"><div class="eyebrow">' + esc(p.nom) + '</div><h1>' + esc(p.cmdNom) + '</h1><p class="muted">Clique sur un élément pour voir ce qu\'il veut dire en clair, comment s\'en servir, et un exemple expliqué.</p></header>' +
      '<div class="chips no-print"><button class="chip-btn" data-act="ref-cat" data-v="" aria-pressed="' + (!refState.cat) + '">Tout</button>' + cats.map(function (c) { return '<button class="chip-btn" data-act="ref-cat" data-v="' + esc(c) + '" aria-pressed="' + (refState.cat === c) + '">' + esc(c) + '</button>'; }).join('') + '</div>' +
      '<input type="search" id="ref-q" value="' + esc(refState.q) + '" placeholder="Filtrer la liste…" aria-label="Filtrer la liste" class="no-print"><div class="rows" id="ref-list">' + refRows(p) + '</div>';
    return h;
  };
  function refRows(p) {
    var q = norm(refState.q);
    var l = cmdsOf(p.id).filter(function (c) { return (!refState.cat || c.cat === refState.cat) && (!q || norm(c.nom + ' ' + (c.signification || '') + ' ' + (c.clair || '') + ' ' + (c.utilite || '')).indexOf(q) >= 0); });
    if (!l.length) return '<p class="empty">Aucun élément ne correspond.</p>';
    return l.map(function (c) { return '<a class="row-btn" href="#commande/' + p.id + '/' + c.id + '"><span class="t"><b><code>' + esc(c.nom) + '</code></b><span>' + esc(c.signification || '') + '</span></span><span class="pill">' + esc(c.cat) + '</span>' + (isFav('c:' + fk(p.id, c.id)) ? '★' : '') + '</a>'; }).join('');
  }
  VIEWS.commande = function (r) {
    var p = PART[r.a], c = CMD[fk(r.a, r.b)]; if (!p || !c) return notFound();
    var k = 'c:' + fk(p.id, c.id), fav = isFav(k);
    var h = crumbs([['accueil', 'Accueil'], ['partie/' + p.id, p.nom], ['reference/' + p.id, p.cmdNom], [null, c.nom]]) +
      '<header class="fiche-head"><div class="actions" style="gap:6px"><span class="pill accent">' + esc(c.cat) + '</span></div><h1><code>' + esc(c.nom) + '</code></h1><p class="muted">' + esc(c.signification || '') + '</p>' +
      '<div class="actions no-print"><button class="btn ghost" data-act="fav" data-k="' + k + '" aria-pressed="' + fav + '">' + (fav ? '★ Favori' : '☆ Favori') + '</button><button class="btn ghost" data-act="copy" data-text="' + esc(cmdText(c)) + '">Copier la fiche</button></div></header>';
    if (c.clair) h += '<p class="image">' + esc(c.clair) + '</p>';
    h += '<section class="panel">' + (c.syntaxe ? field('Syntaxe', codeBox(c.syntaxe)) : '') + (c.utilite ? field('À quoi ça sert ?', '<p>' + esc(c.utilite) + '</p>') : '') + '</section>';
    if (c.exemple) h += '<section class="panel">' + field('Exemple', codeBox(c.exemple) + (c.lecture && c.lecture.length ? '<ol class="steps" style="margin-top:10px">' + c.lecture.map(function (x) { return '<li><span>' + esc(x) + '</span></li>'; }).join('') + '</ol>' : '')) + '</section>';
    if (c.precautions && c.precautions.length) h += '<section class="prec stack" style="gap:6px"><b>⚠ Précautions</b>' + ul(c.precautions) + '</section>';
    var li = (c.liens || []).map(function (id) { return FI[id.indexOf("/") > 0 ? id : fk(p.id, id)]; }).filter(Boolean);
    if (li.length) h += '<section class="stack"><h2>Fiches liées</h2><div class="chips">' + li.map(function (x) { return '<a class="chip-btn" href="#fiche/' + x.partie + '/' + x.id + '">' + esc(x.titre) + '</a>'; }).join('') + '</div></section>';
    return h;
  };
  function cmdText(c) { return [c.nom, c.clair || c.signification, c.syntaxe ? 'Syntaxe : ' + c.syntaxe : '', c.exemple ? 'Exemple :\n' + c.exemple : '', c.precautions && c.precautions.length ? 'Précautions :\n- ' + c.precautions.join('\n- ') : ''].filter(Boolean).join('\n'); }

  /* ---------- Réviser : cartes mémoire et quiz ---------- */
  VIEWS.reviser = function () {
    var due = dueCards('').length;
    var h = '<header class="stack" style="gap:6px"><div class="eyebrow">Réviser</div><h1>Réviser</h1><p class="muted">Les cartes mémoire reviennent au bon moment : une carte que tu connais revient de plus en plus tard, une carte à revoir revient vite.</p></header>';
    h += '<section class="stack"><h2>Cartes mémoire</h2><div class="tiles">' + tile('cartes/tout', '↻', 'Toutes les parties', due + ' carte' + (due > 1 ? 's' : '') + ' à revoir aujourd\'hui.') + C.parties.map(function (p) { var d = dueCards(p.id).length; return tile('cartes/' + p.id, esc(p.icone), p.nom, d + ' carte' + (d > 1 ? 's' : '') + ' à revoir aujourd\'hui.'); }).join('') + '</div></section>';
    h += '<section class="stack"><h2>Quiz</h2><div class="tiles">' + C.parties.map(function (p) { var q = U().quiz[p.id]; return tile('quiz/' + p.id, '?', 'Quiz ' + p.nom, q ? 'Meilleur score : ' + q.best + '/10.' : '10 questions, avec la correction.'); }).join('') + '</div></section>';
    var rv = C.fiches.filter(function (f) { return ficheState(fk(f.partie, f.id)) === 'revoir'; });
    if (rv.length) h += '<section class="stack"><h2>Fiches marquées « à revoir »</h2><div class="chips">' + rv.map(function (f) { return '<a class="chip-btn" href="#fiche/' + f.partie + '/' + f.id + '">' + esc(f.titre) + '</a>'; }).join('') + '</div></section>';
    return h;
  };
  function allCards(pid) {
    var out = [];
    C.fiches.forEach(function (f) { if (!pid || f.partie === pid) out.push({ k: 'f:' + fk(f.partie, f.id), q: f.titre, a: f.definition, extra: f.image, href: '#fiche/' + f.partie + '/' + f.id, part: f.partie }); });
    C.commandes.forEach(function (c) { if (!pid || c.partie === pid) out.push({ k: 'c:' + fk(c.partie, c.id), q: c.nom, mono: true, a: c.clair || c.signification, extra: c.syntaxe, href: '#commande/' + c.partie + '/' + c.id, part: c.partie }); });
    return out;
  }
  function dueCards(pid) { var u = U().cartes, t = today(); return allCards(pid).filter(function (c) { var s = u[c.k]; return !s || s.next <= t; }); }
  var cardSess = null;
  var GAPS = [0, 1, 3, 7, 14, 30];
  VIEWS.cartes = function (r) {
    var pid = r.a === 'tout' ? '' : r.a, p = PART[pid];
    if (pid && !p) return notFound();
    if (!cardSess || cardSess.pid !== pid) { var d = dueCards(pid); var fresh = d.filter(function (c) { return !U().cartes[c.k]; }), old = d.filter(function (c) { return U().cartes[c.k]; }); cardSess = { pid: pid, list: shuffle(old).concat(shuffle(fresh)).slice(0, 20), i: 0, shown: false, ok: 0 }; }
    var s = cardSess, title = 'Cartes mémoire' + (p ? ' · ' + p.nom : '');
    var h = crumbs([['accueil', 'Accueil'], ['reviser', 'Réviser'], [null, title]]) + '<h1>' + esc(title) + '</h1>';
    if (!s.list.length) return h + '<section class="panel"><p>Rien à revoir pour aujourd\'hui. Reviens demain, ou fais le quiz.</p><div class="actions"><a class="btn" href="#quiz/' + (pid || 'code') + '">Faire un quiz</a><button class="btn ghost" data-act="cards-more">Réviser quand même 20 cartes</button></div></section>';
    if (s.i >= s.list.length) return h + '<section class="panel"><h2>Séance terminée</h2><p>' + s.ok + ' carte' + (s.ok > 1 ? 's' : '') + ' sue' + (s.ok > 1 ? 's' : '') + ' sur ' + s.list.length + '. Les cartes à revoir reviendront dès demain.</p><div class="actions"><button class="btn" data-act="cards-again">Nouvelle séance</button><a class="btn ghost" href="#reviser">Retour</a></div></section>';
    var c = s.list[s.i];
    h += '<p class="small muted">Carte ' + (s.i + 1) + ' sur ' + s.list.length + (pid ? '' : ' · ' + esc(PART[c.part].nom)) + '</p>' + bar(s.i, s.list.length);
    h += '<section class="flash"><div class="q">' + (c.mono ? '<code>' + esc(c.q) + '</code>' : esc(c.q)) + '</div>' + (s.shown ? '<div class="a">' + esc(c.a) + '</div>' + (c.extra ? '<div class="small muted">' + (c.mono ? '<code>' + esc(c.extra) + '</code>' : esc(c.extra)) + '</div>' : '') + '<div><a class="small" href="' + c.href + '">Ouvrir la fiche complète</a></div>' : '<p class="muted small">Essaie de te souvenir de la définition, puis retourne la carte.</p>') + '</section>';
    h += '<div class="actions" style="justify-content:center">' + (s.shown ? '<button class="btn warn" data-act="card" data-v="0">↻ À revoir</button><button class="btn ok" data-act="card" data-v="1">✓ Je savais</button>' : '<button class="btn" data-act="card-show">Retourner la carte</button>') + '</div>';
    return h;
  };
  var quizSess = null;
  function maskTitle(def, titre) {
    var core = titre.replace(/^(Le |La |Les |L'|L’|Un |Une |Des )/i, '').replace(/\s*\(.*\)$/, '').split(/[ :,]/)[0];
    if (core.length < 4) return def;
    return def.replace(new RegExp(core.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '…');
  }
  function buildQuiz(pid) {
    var fs = C.fiches.filter(function (f) { return f.partie === pid; }), cs = cmdsOf(pid), qs = [];
    shuffle(fs).slice(0, 5).forEach(function (f) { var opts = shuffle(fs.filter(function (x) { return x !== f; })).slice(0, 3).map(function (x) { return x.titre; }).concat(f.titre); qs.push({ q: 'Quelle notion correspond à cette définition ?', ctx: maskTitle(f.definition, f.titre), choix: shuffle(opts), rep: f.titre, href: '#fiche/' + pid + '/' + f.id, expl: f.definition }); });
    shuffle(cs.filter(function (c) { return c.signification; })).slice(0, 3).forEach(function (c) { var others = shuffle(cs.filter(function (x) { return x !== c && x.signification && x.signification !== c.signification; })).slice(0, 3).map(function (x) { return x.signification; }); qs.push({ q: 'Que veut dire ou que fait :', code: c.nom, choix: shuffle(others.concat(c.signification)), rep: c.signification, href: '#commande/' + pid + '/' + c.id, expl: c.clair || c.signification }); });
    var ex = shuffle(exosOf(pid).filter(function (e) { return e.type === 'qcm'; }));
    var need = 10 - qs.length;
    ex.slice(0, need).forEach(function (e) { qs.push({ q: e.enonce, code: e.code, choix: shuffle(e.choix), rep: e.reponse, href: '#fiche/' + pid + '/' + e.sub, expl: e.soluce }); });
    while (qs.length < 10 && fs.length > 5) { var f = fs[Math.floor(Math.random() * fs.length)]; var o = shuffle(fs.filter(function (x) { return x !== f; })).slice(0, 3).map(function (x) { return x.titre; }).concat(f.titre); qs.push({ q: 'Quelle notion correspond à cette utilité ?', ctx: maskTitle(f.utilite, f.titre), choix: shuffle(o), rep: f.titre, href: '#fiche/' + pid + '/' + f.id, expl: f.utilite }); }
    return { pid: pid, qs: shuffle(qs).slice(0, 10), i: 0, pick: null, score: 0, done: false };
  }
  VIEWS.quiz = function (r) {
    var p = PART[r.a]; if (!p) return notFound();
    if (!quizSess || quizSess.pid !== p.id) quizSess = buildQuiz(p.id);
    var s = quizSess, h = crumbs([['accueil', 'Accueil'], ['reviser', 'Réviser'], [null, 'Quiz ' + p.nom]]) + '<h1>Quiz ' + esc(p.nom) + '</h1>';
    if (s.i >= s.qs.length) {
      var q = U().quiz[p.id] || { best: 0, n: 0 }; if (!s.done) { s.done = true; q.best = Math.max(q.best, s.score); q.n++; q.last = s.score; U().quiz[p.id] = q; save(); }
      return h + '<section class="panel"><h2>Score : ' + s.score + ' / ' + s.qs.length + '</h2><p>' + (s.score >= 8 ? 'Très bien, ces notions sont solides.' : s.score >= 5 ? 'Bon début. Relis les fiches des questions ratées.' : 'Reprends les fiches tranquillement, puis refais un quiz.') + ' Meilleur score : ' + q.best + '/10.</p><div class="actions"><button class="btn" data-act="quiz-new">Nouveau quiz</button><a class="btn ghost" href="#partie/' + p.id + '">Retour à ' + esc(p.nom) + '</a></div></section>';
    }
    var cq = s.qs[s.i];
    h += '<p class="small muted">Question ' + (s.i + 1) + ' sur ' + s.qs.length + ' · score ' + s.score + '</p>' + bar(s.i, s.qs.length);
    h += '<section class="exo"><p><b>' + esc(cq.q) + '</b></p>' + (cq.ctx ? '<p class="image">' + esc(cq.ctx) + '</p>' : '') + (cq.code ? '<pre class="code">' + esc(cq.code) + '</pre>' : '') +
      '<div class="stack" style="gap:6px">' + cq.choix.map(function (c, i) { var cls = s.pick == null ? '' : c === cq.rep ? ' good' : i === s.pick ? ' wrong' : ''; return '<button class="choice' + cls + '" style="font:inherit;text-align:left;background:var(--surface);color:var(--ink)" data-act="quiz-pick" data-i="' + i + '"' + (s.pick != null ? ' disabled' : '') + '>' + esc(c) + '</button>'; }).join('') + '</div>' +
      (s.pick != null ? '<p class="fb ' + (cq.choix[s.pick] === cq.rep ? 'ok">Bonne réponse.' : 'bad">Ce n\'est pas ça. La bonne réponse est : ' + esc(cq.rep)) + '</p><p class="small">' + esc(cq.expl || '') + ' <a href="' + cq.href + '">Voir la fiche</a></p><div class="actions"><button class="btn" data-act="quiz-next">' + (s.i < s.qs.length - 1 ? 'Question suivante' : 'Voir mon score') + '</button></div>' : '') + '</section>';
    return h;
  };

  /* ---------- Prompts ---------- */
  var prState = { part: '', q: '' };
  VIEWS.prompts = function (r) {
    if (r.a !== undefined && r.a !== prState.routePart) { prState.part = r.a || ''; prState.routePart = r.a; }
    var h = crumbs([['accueil', 'Accueil'], [null, 'Atelier de prompts']]) + '<header class="stack" style="gap:6px"><div class="eyebrow">Atelier</div><h1>Atelier de prompts</h1><p class="muted">Pour chaque objectif, <b>écris d\'abord ton propre prompt</b>, puis compare-le au modèle : l\'atelier te montre les techniques des fiches « L\'art du prompt » que tu as utilisées et celles qui manquent. Tes meilleurs prompts vont dans ton carnet (« Mes prompts »). Cette application n\'est reliée à aucune IA : tu copies le prompt, puis tu le colles dans ta conversation.</p></header>' +
      '<div class="actions no-print"><button class="btn" data-act="prompt-new">+ Nouveau prompt</button></div>' +
      '<div class="chips no-print">' + [['', 'Tous'], ['perso', 'Mes prompts']].concat(C.parties.map(function (p) { return [p.id, p.nom]; })).map(function (x) { return '<button class="chip-btn" data-act="pr-part" data-v="' + x[0] + '" aria-pressed="' + (prState.part === x[0]) + '">' + esc(x[1]) + '</button>'; }).join('') + '</div>' +
      '<input type="search" id="pr-q" value="' + esc(prState.q) + '" placeholder="Chercher un prompt…" aria-label="Chercher un prompt" class="no-print"><div class="stack" id="pr-list">' + promptCards() + '</div>';
    return h;
  };
  function promptCards() {
    var q = norm(prState.q);
    var l = allPrompts().filter(function (p) { return (!prState.part || (prState.part === 'perso' ? p.perso : p.partie === prState.part)) && (!q || norm(p.titre + ' ' + p.texte + ' ' + (p.description || '')).indexOf(q) >= 0); });
    if (!l.length) return '<p class="empty">' + (prState.part === 'perso' ? 'Tu n\'as pas encore de prompt personnel. Clique sur « + Nouveau prompt ».' : 'Aucun prompt ne correspond.') + '</p>';
    return l.map(promptCard).join('');
  }
  function placeholders(t) { var m = String(t).match(/\[[^\]\n]{2,60}\]/g) || [], seen = {}; return m.filter(function (x) { if (seen[x]) return false; seen[x] = 1; return true; }); }
  var TECHS = [
    ['Un rôle', /\btu es\b|joue le r[oô]le|agis comme|en tant que|\bsois\b/i, 'Dire qui l\'IA doit être (« Tu es un professeur patient »).', 'contexte-role'],
    ['Le contexte et le public', /je (d[ée]bute|suis|travaille|pr[ée]pare|veux|cherche|n'ai)|mon niveau|d[ée]butant|contexte|\bpour (un|une|des|moi)\b/i, 'Dire qui tu es, ton niveau et pourquoi tu demandes.', 'contexte-role'],
    ['Un format de réponse', /\n\s*\d+[.)-]|\bliste\b|tableau|en \d+ (phrases|points|lignes|mots)|\bformat\b|doit contenir|structure/i, 'Décrire la forme attendue : liste numérotée, tableau, nombre de phrases.', 'bon-prompt'],
    ['Des étapes', /[ée]tape|d'abord|ensuite|puis\b|une par une/i, 'Demander un raisonnement ou une réponse étape par étape.', 'etapes'],
    ['Un exemple', /exemple/i, 'Montrer un exemple de ce que tu attends.', 'exemples'],
    ['Des limites claires', /ne (me )?(donne|r[ée]v[eè]le|fais|dis|[ée]cris) pas|\bsans\b|jamais|maximum|au plus|pas plus|seulement|uniquement/i, 'Dire ce qu\'il ne faut pas faire, ou une limite de longueur.', 'bon-prompt'],
    ['Des cases à remplir', /\[[^\]\n]{2,60}\]/, 'Mettre entre crochets ce qui change d\'une fois à l\'autre, comme [NOTION].', 'prompt-socle'],
    ['Des balises', /<[a-z_]+>/i, 'Entourer les documents ou exemples de balises comme <texte>…</texte>.', 'balises']];
  function techsOf(t) { return TECHS.map(function (x) { return x[1].test(t || ''); }); }
  function promptCard(p) {
    if (!p.perso && PROMPT_BASE[p.id]) return promptExo(p);
    return promptCardModel(p);
  }
  function promptExo(p) {
    var e = U().essais[p.id] || {}, mine = e.texte || '';
    var head = '<div class="actions" style="justify-content:space-between;align-items:center"><h3>' + esc(p.titre) + '</h3><div class="actions" style="gap:6px">' + (e.vu ? '<span class="pill ok">Comparé</span>' : '<span class="pill">À écrire</span>') + (p.partie ? '<span class="pill">' + esc(PART[p.partie].nom) + '</span>' : '') + '</div></div>' +
      (p.description ? '<p class="small"><b>Objectif :</b> ' + esc(p.description) + '</p>' : '');
    if (!e.vu) return '<article class="panel" style="gap:10px">' + head + '<label class="f" for="pe-' + esc(p.id) + '">Ton prompt<textarea id="pe-' + esc(p.id) + '" class="mono" rows="5" data-essai="' + esc(p.id) + '" placeholder="Écris ici le prompt que tu enverrais pour atteindre cet objectif.">' + esc(mine) + '</textarea></label>' +
      '<div class="actions no-print"><button class="btn small" data-act="pr-reveal" data-id="' + esc(p.id) + '">Comparer avec le modèle</button></div><p class="small muted">Écris au moins une phrase complète avant de comparer : c\'est en essayant qu\'on apprend.</p></article>';
    var tm = techsOf(p.texte), tu = techsOf(mine), rows = TECHS.map(function (x, i) { if (!tm[i] && !tu[i]) return ''; return '<tr><td><a href="#fiche/ia/' + x[3] + '">' + esc(x[0]) + '</a><div class="small muted">' + esc(x[2]) + '</div></td><td class="c">' + (tm[i] ? '✓' : '–') + '</td><td class="c ' + (tu[i] ? 'yes' : tm[i] ? 'miss' : '') + '">' + (tu[i] ? '✓' : tm[i] ? '✗ à ajouter' : '–') + '</td></tr>'; }).join('');
    var nb = tm.filter(function (v, i) { return v && tu[i]; }).length, tot = tm.filter(Boolean).length;
    return '<article class="panel" style="gap:10px">' + head +
      '<div class="cmp"><div><div class="eyebrow">Ton prompt</div><div class="prompt-text">' + esc(mine) + '</div></div><div><div class="eyebrow">Le modèle</div><div class="prompt-text">' + esc(p.texte).replace(/\[[^\]\n]{2,60}\]/g, function (m) { return '<mark class="ph">' + m + '</mark>'; }) + '</div></div></div>' +
      '<p><b>Techniques du modèle présentes dans ton prompt : ' + nb + ' sur ' + tot + '.</b> ' + (nb === tot ? 'Excellent : tu utilises toutes les techniques du modèle.' : 'Ajoute celles qui manquent, puis enregistre ta version améliorée.') + '</p>' +
      '<div class="table-wrap"><table class="tech"><thead><tr><th>Technique</th><th>Modèle</th><th>Toi</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<p class="small muted">La comparaison repère des indices dans le texte : elle ne juge pas la qualité. Le meilleur test reste d\'envoyer ton prompt et de regarder la réponse.</p>' +
      '<div class="actions no-print"><button class="btn small" data-act="pr-keep" data-id="' + esc(p.id) + '">Enregistrer mon prompt dans mon carnet</button><button class="btn small ghost" data-act="copy" data-text="' + esc(p.texte) + '" data-msg="Modèle copié.">Copier le modèle</button>' + (placeholders(p.texte).length ? '<button class="btn small ghost" data-act="prompt-fill" data-id="' + esc(p.id) + '">Remplir et copier le modèle</button>' : '') + '<button class="btn small ghost" data-act="pr-retry" data-id="' + esc(p.id) + '">Réécrire mon prompt</button></div></article>';
  }
  function promptCardModel(p) {
    var k = 'p:' + p.id, fav = isFav(k), ph = placeholders(p.texte);
    return '<article class="panel" style="gap:8px"><div class="actions" style="justify-content:space-between;align-items:center"><h3>' + esc(p.titre) + '</h3><div class="actions" style="gap:6px">' + (p.perso ? '<span class="pill accent">Mon prompt</span>' : p.partie ? '<span class="pill">' + esc(PART[p.partie].nom) + '</span>' : '') + '</div></div>' +
      (p.description ? '<p class="small muted"><b>Objectif :</b> ' + esc(p.description) + '</p>' : '') + '<div class="prompt-text">' + esc(p.texte).replace(/\[[^\]\n]{2,60}\]/g, function (m) { return '<mark class="ph">' + m + '</mark>'; }) + '</div>' +
      '<div class="actions no-print"><button class="btn small" data-act="copy" data-text="' + esc(p.texte) + '" data-msg="Prompt copié.">Copier</button>' + (ph.length ? '<button class="btn small ghost" data-act="prompt-fill" data-id="' + esc(p.id) + '">Remplir et copier</button>' : '') +
      '<button class="btn small ghost" data-act="fav" data-k="' + esc(k) + '" aria-pressed="' + fav + '">' + (fav ? '★' : '☆') + ' Favori</button>' +
      (p.perso ? '<button class="btn small ghost" data-act="prompt-edit" data-id="' + esc(p.id) + '">Modifier</button><button class="btn small danger" data-act="prompt-del" data-id="' + esc(p.id) + '">Supprimer</button>' : '<button class="btn small ghost" data-act="prompt-dup" data-id="' + esc(p.id) + '">Copier dans mes prompts</button>') + '</div></article>';
  }
  function modal(inner, onReady) {
    var bg = document.createElement('div'); bg.className = 'modal-bg'; bg.innerHTML = '<div class="modal panel" role="dialog" aria-modal="true">' + inner + '</div>';
    document.body.appendChild(bg);
    var close = function () { bg.remove(); document.removeEventListener('keydown', onKey); };
    var onKey = function (e) { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    bg.addEventListener('click', function (e) { if (e.target === bg || e.target.closest('[data-close]')) close(); });
    var f = bg.querySelector('input,textarea,select,button'); if (f) f.focus();
    if (onReady) onReady(bg, close);
    return close;
  }
  function promptForm(p) {
    p = p || { titre: '', texte: '', description: '', partie: '' };
    modal('<div class="actions" style="justify-content:space-between;align-items:center"><button class="btn ghost small" data-close>← Retour</button></div><h2>' + (p.id ? 'Modifier le prompt' : 'Nouveau prompt') + '</h2>' +
      '<label class="f">Titre<input type="text" id="pf-t" value="' + esc(p.titre) + '"></label>' +
      '<label class="f">Partie<select id="pf-p"><option value="">Aucune</option>' + C.parties.map(function (x) { return '<option value="' + x.id + '"' + (p.partie === x.id ? ' selected' : '') + '>' + esc(x.nom) + '</option>'; }).join('') + '</select></label>' +
      '<label class="f">Objectif (une phrase)<input type="text" id="pf-d" value="' + esc(p.description || '') + '"></label>' +
      '<label class="f">Texte du prompt<textarea id="pf-x" class="mono" rows="10" placeholder="Mets entre crochets ce qui change, par exemple [NOTION].">' + esc(p.texte) + '</textarea></label>' +
      '<div class="actions"><button class="btn" id="pf-save">Enregistrer</button><button class="btn ghost" data-close>Annuler</button></div>', function (bg, close) {
      bg.querySelector('#pf-save').onclick = function () {
        var t = bg.querySelector('#pf-t').value.trim(), x = bg.querySelector('#pf-x').value.trim();
        if (!t || !x) { toast('Il faut au moins un titre et un texte.'); return; }
        var id = p.perso && p.id ? p.id : 'u-' + Date.now().toString(36);
        U().prompts[id] = { titre: t, texte: x, description: bg.querySelector('#pf-d').value.trim(), partie: bg.querySelector('#pf-p').value, modifieLe: new Date().toISOString() };
        save(); close(); toast('Prompt enregistré.'); prState.part = 'perso'; render();
      };
    });
  }
  function promptFill(p) {
    var ph = placeholders(p.texte);
    modal('<div class="actions"><button class="btn ghost small" data-close>← Retour</button></div><h2>' + esc(p.titre) + '</h2><p class="small muted">Remplis les cases, puis copie le prompt.</p>' +
      ph.map(function (x, i) { var big = /CODE|ERREUR|MESSAGE|COLLE|TEXTE|R[ÉE]PONSE|PROMPT/i.test(x); return '<label class="f">' + esc(x.slice(1, -1).toLowerCase().replace(/^./, function (c) { return c.toUpperCase(); })) + (big ? '<textarea data-ph="' + i + '" class="mono"></textarea>' : '<input type="text" data-ph="' + i + '">') + '</label>'; }).join('') +
      '<div class="actions"><button class="btn" id="pf-copy">Copier le prompt rempli</button><button class="btn ghost" data-close>Annuler</button></div>', function (bg, close) {
      bg.querySelector('#pf-copy').onclick = function () {
        var t = p.texte; ph.forEach(function (x, i) { var v = bg.querySelector('[data-ph="' + i + '"]').value.trim(); if (v) t = t.split(x).join(v); });
        copyText(t, 'Prompt copié. Colle-le dans ta conversation.'); close();
      };
    });
  }

  /* ---------- Ressources ---------- */
  var resPart = '';
  VIEWS.ressources = function (r) {
    if (r.a !== undefined) resPart = PART[r.a] ? r.a : '';
    var l = C.ressources.filter(function (x) { return !resPart || x.partie === resPart; });
    var h = crumbs([['accueil', 'Accueil'], [null, 'Ressources']]) + '<header class="stack" style="gap:6px"><div class="eyebrow">Aller plus loin</div><h1>Ressources</h1><p class="muted">Une sélection de sites, de cours et d\'applications, avec leur coût et leur langue. Les adresses peuvent changer : si un lien ne marche plus, cherche le nom du site.</p></header>' +
      '<div class="chips no-print"><button class="chip-btn" data-act="res-part" data-v="" aria-pressed="' + (!resPart) + '">Toutes</button>' + C.parties.map(function (p) { return '<button class="chip-btn" data-act="res-part" data-v="' + p.id + '" aria-pressed="' + (resPart === p.id) + '">' + esc(p.nom) + '</button>'; }).join('') + '</div>';
    (resPart ? [PART[resPart]] : C.parties).forEach(function (p) {
      p.matieres.forEach(function (m) {
        var rl = l.filter(function (x) { return x.partie === p.id && x.matiere === m.id; }); if (!rl.length) return;
        h += '<section class="stack"><h2>' + esc(m.nom) + (resPart ? '' : ' <span class="small muted">· ' + esc(p.nom) + '</span>') + '</h2><div class="two">' + rl.map(resCard).join('') + '</div></section>';
      });
    });
    return h;
  };
  function resCard(x) {
    var k = 'r:' + x.id, fav = isFav(k);
    return '<article class="panel" style="gap:6px"><h3>' + esc(x.nom) + '</h3><div class="actions" style="gap:6px"><span class="pill">' + esc(x.type || 'Site') + '</span><span class="pill ' + (/^Gratuit$/i.test(x.cout) ? 'ok' : '') + '">' + esc(x.cout || '') + '</span>' + (x.langue ? '<span class="pill">' + esc(x.langue) + '</span>' : '') + (x.verifie ? '<span class="pill ok" title="Lien vérifié le 30/11/2026">✓ Lien vérifié</span>' : '<span class="pill warn" title="Le site n\'a pas pu être contrôlé automatiquement">Lien à vérifier</span>') + '</div><p class="small">' + esc(x.utilite || '') + '</p>' +
      '<div class="actions">' + (x.url ? '<a class="btn small" href="' + esc(x.url) + '" target="_blank" rel="noopener">Ouvrir ↗</a>' : '') + '<button class="btn small ghost" data-act="fav" data-k="' + esc(k) + '" aria-pressed="' + fav + '">' + (fav ? '★' : '☆') + ' Favori</button></div></article>';
  }

  /* ---------- Glossaire ---------- */
  var gloQ = '';
  VIEWS.glossaire = function () {
    return crumbs([['accueil', 'Accueil'], [null, 'Glossaire']]) + '<header class="stack" style="gap:6px"><div class="eyebrow">De A à Z</div><h1>Glossaire</h1><p class="muted">' + C.glossaire.length + ' termes tirés des fiches. Clique sur un terme pour ouvrir sa fiche.</p></header>' +
      '<input type="search" id="glo-q" value="' + esc(gloQ) + '" placeholder="Chercher un terme…" aria-label="Chercher un terme"><dl class="glo" id="glo-list">' + gloRows() + '</dl>';
  };
  function gloRows() {
    var q = norm(gloQ), l = C.glossaire.filter(function (g) { return !q || norm(g.terme + ' ' + g.definition).indexOf(q) >= 0; });
    if (!l.length) return '<p class="empty">Aucun terme ne correspond.</p>';
    return l.slice(0, 400).map(function (g) { return '<div><dt><a href="#fiche/' + g.partie + '/' + g.fiche + '">' + esc(g.terme) + '</a> <span class="pill">' + esc(PART[g.partie].nom) + '</span></dt><dd>' + esc(g.definition) + '</dd></div>'; }).join('');
  }

  /* ---------- Recherche ---------- */
  var searchQ = '';
  VIEWS.recherche = function () {
    return '<header class="stack" style="gap:6px"><h1>Rechercher</h1><p class="muted">Dans les fiches, les commandes, le glossaire, les prompts et les ressources.</p></header>' +
      '<input type="search" id="s-q" value="' + esc(searchQ) + '" placeholder="Par exemple : boucle, DNS, pourcentage, prompt…" aria-label="Rechercher"><div class="stack" id="s-res">' + searchResults() + '</div>';
  };
  function searchResults() {
    var q = norm(searchQ).trim(); if (q.length < 2) return '<p class="empty">Tape au moins deux lettres.</p>';
    var words = q.split(/\s+/), has = function (t) { t = norm(t); return words.every(function (w) { return t.indexOf(w) >= 0; }); };
    var f = C.fiches.filter(function (x) { return has(x.titre + ' ' + x.definition + ' ' + (x.mots || []).join(' ') + ' ' + x.utilite); }).sort(function (a, b) { return (has(b.titre) ? 1 : 0) - (has(a.titre) ? 1 : 0); });
    var c = C.commandes.filter(function (x) { return has(x.nom + ' ' + (x.signification || '') + ' ' + (x.clair || '')); });
    var p = allPrompts().filter(function (x) { return has(x.titre + ' ' + (x.description || '')); });
    var r = C.ressources.filter(function (x) { return has(x.nom + ' ' + (x.utilite || '')); });
    var g = C.glossaire.filter(function (x) { return has(x.terme); });
    if (!f.length && !c.length && !p.length && !r.length && !g.length) return '<p class="empty">Aucun résultat. Essaie un autre mot, ou un mot plus court.</p>';
    var h = '';
    if (f.length) h += '<h2>Fiches</h2><div class="rows">' + f.slice(0, 30).map(function (x) { return '<a class="row-btn" href="#fiche/' + x.partie + '/' + x.id + '"><span class="t"><b>' + esc(x.titre) + '</b><span>' + esc(cut(x.definition, 110)) + '</span></span><span class="pill">' + esc(PART[x.partie].nom) + '</span></a>'; }).join('') + '</div>';
    if (c.length) h += '<h2>Commandes et formules</h2><div class="rows">' + c.slice(0, 30).map(function (x) { return '<a class="row-btn" href="#commande/' + x.partie + '/' + x.id + '"><span class="t"><b><code>' + esc(x.nom) + '</code></b><span>' + esc(x.signification || '') + '</span></span><span class="pill">' + esc(PART[x.partie].nom) + '</span></a>'; }).join('') + '</div>';
    if (g.length) h += '<h2>Glossaire</h2><dl class="glo">' + g.slice(0, 15).map(function (x) { return '<div><dt><a href="#fiche/' + x.partie + '/' + x.fiche + '">' + esc(x.terme) + '</a></dt><dd>' + esc(x.definition) + '</dd></div>'; }).join('') + '</dl>';
    if (p.length) h += '<h2>Prompts</h2><div class="rows">' + p.slice(0, 10).map(function (x) { return '<a class="row-btn" href="#prompts"><span class="t"><b>' + esc(x.titre) + '</b><span>' + esc(x.description || '') + '</span></span></a>'; }).join('') + '</div>';
    if (r.length) h += '<h2>Ressources</h2><div class="two">' + r.slice(0, 10).map(resCard).join('') + '</div>';
    return h;
  }

  /* ---------- Favoris ---------- */
  VIEWS.favoris = function () {
    var keys = Object.keys(U().favoris).filter(function (k) { return U().favoris[k]; });
    var h = crumbs([['accueil', 'Accueil'], [null, 'Favoris']]) + '<h1>Favoris</h1>';
    var rows = keys.map(function (k) {
      var t = k.slice(0, 1), id = k.slice(2);
      if (t === 'f' && FI[id]) return '<a class="row-btn" href="#fiche/' + id + '"><span class="t"><b>' + esc(FI[id].titre) + '</b><span>Fiche · ' + esc(PART[FI[id].partie].nom) + '</span></span></a>';
      if (t === 'c' && CMD[id]) return '<a class="row-btn" href="#commande/' + id + '"><span class="t"><b><code>' + esc(CMD[id].nom) + '</code></b><span>' + esc(PART[CMD[id].partie].cmdNom) + '</span></span></a>';
      if (t === 'p') { var p = promptById(id); if (p) return '<a class="row-btn" href="#prompts"><span class="t"><b>' + esc(p.titre) + '</b><span>Prompt</span></span></a>'; }
      if (t === 'r' && RES[id]) return '<a class="row-btn" href="' + esc(RES[id].url) + '" target="_blank" rel="noopener"><span class="t"><b>' + esc(RES[id].nom) + ' ↗</b><span>Ressource</span></span></a>';
      return '';
    }).filter(Boolean);
    return h + (rows.length ? '<div class="rows">' + rows.join('') + '</div>' : '<section class="panel"><p class="empty">Aucun favori pour l\'instant. Utilise le bouton « ☆ Favori » sur une fiche, une commande, un prompt ou une ressource.</p></section>');
  };

  /* ---------- Parcours ---------- */
  VIEWS.parcours = function (r) {
    if (!r.a) {
      return crumbs([['accueil', 'Accueil'], [null, 'Parcours']]) + '<header class="stack" style="gap:6px"><div class="eyebrow">Se former pas à pas</div><h1>Parcours</h1><p class="muted">Des programmes de formation complets. Chaque séance renvoie vers les fiches de l\'application. Coche ce que tu as fait : c\'est enregistré sur cet appareil.</p></header>' +
        '<div class="tiles big">' + PA.parcours.map(function (p) { var n = parcoursCount(p); return tile('parcours/' + p.id, '⇢', p.titre, p.resume, '<span class="pill">' + n.done + ' / ' + n.total + ' fait' + (n.done > 1 ? 's' : '') + '</span>'); }).join('') + '</div>';
    }
    var p = PA.parcours.filter(function (x) { return x.id === r.a; })[0]; if (!p) return notFound();
    var n = parcoursCount(p);
    var h = crumbs([['accueil', 'Accueil'], ['parcours', 'Parcours'], [null, p.titre]]) + '<header class="stack" style="gap:8px"><div class="eyebrow">Parcours</div><h1>' + esc(p.titre) + '</h1><p>' + esc(p.resume) + '</p><p class="small muted">' + esc(p.rythme) + '</p>' + bar(n.done, n.total, 'ok') + '<p class="small muted">' + n.done + ' étape' + (n.done > 1 ? 's' : '') + ' faite' + (n.done > 1 ? 's' : '') + ' sur ' + n.total + '.</p></header>';
    if (p.regle) h += '<p class="prec">' + esc(p.regle) + '</p>';
    if (p.seance) h += '<section class="panel"><h2>Une séance type</h2>' + ul(p.seance) + '</section>';
    if (p.phases && p.phases[0] && p.phases[0].semaines) {
      p.phases.forEach(function (ph) {
        h += '<section class="stack"><h2>' + esc(ph.titre) + '</h2>' + ph.semaines.map(function (w) {
          var d = w.jours.filter(function (j) { return U().parcours[p.id + '/' + j.id]; }).length;
          return '<details class="week"' + (d && d < w.jours.length ? ' open' : '') + '><summary>' + esc(w.titre) + '<span class="pill ' + (d === w.jours.length ? 'ok' : '') + '">' + d + '/' + w.jours.length + '</span></summary><div class="in">' + w.jours.map(function (j) {
            var k = p.id + '/' + j.id, done = !!U().parcours[k], proj = /^Projet de synthèse/.test(j.titre);
            return '<div class="day' + (done ? ' done' : '') + '"><div class="head"><label><input type="checkbox" data-act="pc" data-k="' + esc(k) + '"' + (done ? ' checked' : '') + '><span><b>' + (isNaN(+j.id.charAt(j.id.length - 1)) ? '' : '') + 'Séance ' + esc(j.id) + '</b> · ' + esc(j.titre) + '</span></label>' + (proj ? '<span class="pill accent">Projet</span>' : '') + '</div>' + (j.fiches.length ? '<div class="chips">' + j.fiches.map(ficheChip).join('') + '</div>' : '') + '</div>';
          }).join('') + '</div></details>';
        }).join('') + '</section>';
      });
      if (p.conseils) h += '<section class="panel tint"><h2>Pour progresser</h2>' + ul(p.conseils) + '</section>';
    } else {
      h += '<section class="stack"><h2>Les grandes étapes</h2><div class="rows">' + p.phases.map(function (ph) { return '<div class="day"><b>' + esc(ph.titre) + '</b>' + (ph.texte ? '<span class="small muted">' + esc(ph.texte) + '</span>' : '<span class="small muted">Détaillée ci-dessous.</span>') + (ph.fiches && ph.fiches.length ? '<div class="chips">' + ph.fiches.map(ficheChip).join('') + '</div>' : '') + '</div>'; }).join('') + '</div></section>';
      h += '<section class="stack"><h2>Phase 1 : fondations réseau, semaine par semaine</h2>' + p.semaines.map(function (w) {
        var tot = w.pratique.length, d = w.pratique.filter(function (_, i) { return U().parcours[p.id + '/' + w.id + '/' + i]; }).length;
        return '<details class="week"><summary>' + esc(w.titre) + '<span class="pill ' + (d === tot ? 'ok' : '') + '">' + d + '/' + tot + '</span></summary><div class="in"><p class="image">' + esc(w.image) + '</p><p><b>Théorie :</b> ' + esc(w.theorie) + '</p><div><b>Pratique :</b>' + w.pratique.map(function (x, i) { var k = p.id + '/' + w.id + '/' + i; return '<label class="check"><input type="checkbox" data-act="pc" data-k="' + esc(k) + '"' + (U().parcours[k] ? ' checked' : '') + '><span>' + esc(x) + '</span></label>'; }).join('') + '</div><p class="panel tint" style="padding:12px 14px"><span><b>Côté défense :</b> ' + esc(w.defense) + '</span></p>' + (w.fiches.length ? '<div class="chips">' + w.fiches.map(ficheChip).join('') + '</div>' : '') + '</div></details>';
      }).join('') + '</section>';
      if (p.bilan) h += '<section class="panel"><h2>Prêt pour la phase 2 ? Coche ce que tu sais faire</h2>' + p.bilan.map(function (x, i) { var k = p.id + '/bilan/' + i; return '<label class="check"><input type="checkbox" data-act="pc" data-k="' + esc(k) + '"' + (U().parcours[k] ? ' checked' : '') + '><span>' + esc(x) + '</span></label>'; }).join('') + '<p class="small muted">Si tout est coché, les fondations sont solides. Sinon, reprends la semaine concernée : c\'est normal.</p></section>';
    }
    return h;
  };
  function ficheChip(ref) { var f = FI[ref]; return f ? '<a class="chip-btn" href="#fiche/' + ref + '">' + esc(f.titre) + '</a>' : ''; }
  function parcoursCount(p) {
    var keys = [];
    if (p.phases[0] && p.phases[0].semaines) p.phases.forEach(function (ph) { ph.semaines.forEach(function (w) { w.jours.forEach(function (j) { keys.push(p.id + '/' + j.id); }); }); });
    else { p.semaines.forEach(function (w) { w.pratique.forEach(function (_, i) { keys.push(p.id + '/' + w.id + '/' + i); }); }); }
    return { total: keys.length, done: keys.filter(function (k) { return U().parcours[k]; }).length };
  }

  /* ---------- Progression ---------- */
  VIEWS.progression = function () {
    var h = crumbs([['accueil', 'Accueil'], [null, 'Ma progression']]) + '<header class="stack" style="gap:6px"><h1>Ma progression</h1><p class="muted">Tout est calculé à partir de ce que tu as indiqué sur cet appareil : fiches marquées « J\'ai compris », exercices réussis, quiz et parcours.</p></header>';
    h += '<div class="two">' + C.parties.map(function (p) {
      var s = partStats(p.id), q = U().quiz[p.id];
      return '<section class="panel"><h2><a href="#partie/' + p.id + '">' + esc(p.nom) + '</a></h2><p class="small">Fiches comprises : <b>' + s.ok + ' / ' + s.total + '</b>' + (s.revoir ? ' · à revoir : ' + s.revoir : '') + '</p>' + bar(s.ok, s.total, 'ok') + (s.exos ? '<p class="small">Exercices réussis : <b>' + s.exOk + ' / ' + s.exos + '</b></p>' + bar(s.exOk, s.exos) : '') + '<p class="small muted">' + (q ? 'Quiz : meilleur score ' + q.best + '/10 (' + plural(q.n, 'quiz', 'quiz') + ')' : 'Aucun quiz pour l\'instant') + '</p></section>';
    }).join('') + '</div>';
    h += '<section class="panel"><h2>Parcours</h2>' + PA.parcours.map(function (p) { var n = parcoursCount(p); return '<p class="small"><a href="#parcours/' + p.id + '">' + esc(p.titre) + '</a> : ' + n.done + ' / ' + n.total + '</p>' + bar(n.done, n.total, 'ok'); }).join('') + '</section>';
    var cards = Object.keys(U().cartes).length;
    h += '<section class="panel"><h2>Cartes mémoire</h2><p class="small">' + plural(cards, 'carte déjà étudiée', 'cartes déjà étudiées') + ' sur ' + allCards('').length + '. <a href="#reviser">Réviser maintenant</a></p></section>';
    h += donBox('progression');
    return h;
  };

  /* ---------- Sauvegarde ---------- */
  VIEWS.sauvegarde = function () {
    var u = U();
    return crumbs([['accueil', 'Accueil'], [null, 'Sauvegarde']]) + '<header class="stack" style="gap:6px"><h1>Sauvegarde</h1><p class="muted">Tes données (fiches comprises, notes, favoris, exercices, cartes, parcours, prompts personnels) sont enregistrées <b>uniquement dans ce navigateur, sur cet appareil</b>. Elles ne passent pas d\'un appareil à l\'autre toutes seules.</p></header>' +
      (storeOk ? '' : '<p class="prec">Ce navigateur bloque l\'enregistrement (navigation privée ?). Tes données seront perdues en fermant la page : exporte-les avant.</p>') +
      '<section class="panel"><h2>Exporter ma sauvegarde</h2><p>Télécharge un fichier <code>.json</code> avec toutes tes données. Range-le sur ton ordinateur, une clé USB ou ton espace en ligne. Pour changer d\'appareil : exporte ici, puis importe sur l\'autre appareil.</p><p class="small muted">' + plural(Object.keys(u.fiches).length, 'fiche suivie', 'fiches suivies') + ', ' + plural(Object.keys(u.notes).filter(function (k) { return u.notes[k]; }).length, 'note') + ', ' + plural(Object.keys(u.prompts).length, 'prompt personnel', 'prompts personnels') + ', ' + plural(Object.keys(u.favoris).filter(function (k) { return u.favoris[k]; }).length, 'favori') + '.</p><div class="actions"><button class="btn" data-act="export">⇩ Exporter ma sauvegarde</button></div></section>' +
      '<section class="panel"><h2>Importer une sauvegarde</h2><p>Choisis un fichier exporté depuis cette application. Les données sont <b>ajoutées</b> aux tiennes : rien n\'est effacé. Les fichiers exportés depuis les anciens « Codex de l\'aventurier » sont aussi acceptés : leurs favoris, fiches comprises, exercices réussis et prompts ajoutés sont repris.</p><div class="actions"><label class="btn ghost" style="cursor:pointer">⇧ Choisir un fichier<input type="file" id="imp" accept=".json,application/json" class="sr"></label></div><div id="imp-out"></div></section>' +
      '<section class="panel"><h2>Tout effacer</h2><p class="small">Supprime toutes tes données de cet appareil. Pense à exporter d\'abord.</p><div class="actions"><button class="btn danger" data-act="reset">Effacer mes données</button></div></section>';
  };
  function doExport() {
    var data = JSON.stringify(Object.assign({ exporteLe: new Date().toISOString(), version: APP_VERSION }, U()), null, 2);
    var name = 'atlas-du-technicien-sauvegarde-' + new Date().toISOString().slice(0, 10) + '.json';
    try {
      var blob = new Blob([data], { type: 'application/json' }), url = URL.createObjectURL(blob), a = document.createElement('a');
      a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      toast('Sauvegarde téléchargée : ' + name);
    } catch (e) { modal('<h2>Copie ta sauvegarde</h2><p class="small">Le téléchargement est bloqué ici. Copie ce texte et colle-le dans un fichier ' + esc(name) + '.</p><textarea class="mono" rows="10">' + esc(data) + '</textarea><div class="actions"><button class="btn" data-close>Fermer</button></div>'); }
  }
  function analyseImport(obj) {
    var res = { ok: false, fiches: {}, notes: {}, favoris: {}, exos: {}, cartes: {}, quiz: {}, parcours: {}, prompts: {}, essais: {}, tp: {}, src: '' };
    if (obj && obj.app === 'atlas-du-technicien') {
      ['fiches', 'notes', 'favoris', 'exos', 'cartes', 'quiz', 'parcours', 'prompts', 'essais', 'tp'].forEach(function (k) { if (obj[k] && typeof obj[k] === 'object') res[k] = obj[k]; });
      res.ok = true; res.src = 'Atlas du technicien'; return res;
    }
    var key = obj && (obj.codex || (obj.data && obj.data.codex)), pid = OLD_KEYS[key];
    if (pid && obj.data) {
      var d = obj.data, prog = d.progression || {};
      Object.keys(prog.auto || {}).forEach(function (sid) { var v = prog.auto[sid] && prog.auto[sid].val; if (FI[fk(pid, sid)] && (v === 'compris' || v === 'revoir')) res.fiches[fk(pid, sid)] = v; });
      Object.keys(prog.exos || {}).forEach(function (eid) { if (prog.exos[eid] && prog.exos[eid].reussi && EXO[fk(pid, eid)]) res.exos[fk(pid, eid)] = { date: new Date().toISOString(), avecSolution: !prog.exos[eid].sansSoluce }; });
      (d.favoris || []).forEach(function (k) { var i = k.indexOf(':'), coll = k.slice(0, i), id = k.slice(i + 1);
        if (coll === 'subs' && FI[fk(pid, id)]) res.favoris['f:' + fk(pid, id)] = true;
        else if (coll === 'commandes' && CMD[fk(pid, id)]) res.favoris['c:' + fk(pid, id)] = true;
        else if (coll === 'prompts' && PROMPT_BASE[pid + '-' + id]) res.favoris['p:' + pid + '-' + id] = true;
        else if (coll === 'ressources' && RES[pid + '-' + id]) res.favoris['r:' + pid + '-' + id] = true; });
      var pr = (d.items && d.items.prompts) || {};
      Object.keys(pr).forEach(function (id) { var p = pr[id]; if (!p || !p.texte || PROMPT_BASE[pid + '-' + id]) return; res.prompts['old-' + pid + '-' + id] = { titre: p.titre || 'Prompt importé', texte: p.texte, description: p.description || '', partie: pid, modifieLe: new Date().toISOString() }; });
      res.ok = true; res.src = 'ancien Codex (' + PART[pid].nom + ')'; return res;
    }
    return res;
  }
  function count(o) { return Object.keys(o).length; }
  function importFile(file) {
    var out = document.getElementById('imp-out');
    var rd = new FileReader();
    rd.onload = function () {
      var obj; try { obj = JSON.parse(rd.result); } catch (e) { out.innerHTML = '<p class="prec">Ce fichier n\'est pas une sauvegarde lisible (JSON invalide).</p>'; return; }
      var a = analyseImport(obj);
      if (!a.ok) { out.innerHTML = '<p class="prec">Ce fichier n\'est pas une sauvegarde de cette application ni d\'un ancien Codex.</p>'; return; }
      var u = U(), newF = Object.keys(a.fiches).filter(function (k) { return !u.fiches[k]; }).length, conf = Object.keys(a.fiches).filter(function (k) { return u.fiches[k] && u.fiches[k] !== a.fiches[k]; }).length;
      out.innerHTML = '<div class="panel tint" style="margin-top:8px"><b>Aperçu : sauvegarde ' + esc(a.src) + '</b><ul class="small"><li>' + count(a.fiches) + ' fiche(s) suivie(s), dont ' + newF + ' nouvelle(s)' + (conf ? ' et ' + conf + ' différente(s) de ce que tu as déjà (ta version actuelle est gardée)' : '') + '</li><li>' + count(a.exos) + ' exercice(s) réussi(s)</li><li>' + count(a.favoris) + ' favori(s)</li><li>' + count(a.prompts) + ' prompt(s) personnel(s)</li><li>' + count(a.notes) + ' note(s), ' + count(a.parcours) + ' étape(s) de parcours, ' + count(a.cartes) + ' carte(s)</li></ul><div class="actions"><button class="btn" id="imp-go">Importer et fusionner</button><button class="btn ghost" id="imp-no">Annuler</button></div></div>';
      document.getElementById('imp-no').onclick = function () { out.innerHTML = ''; };
      document.getElementById('imp-go').onclick = function () {
        ['fiches', 'favoris', 'exos', 'cartes', 'parcours', 'prompts', 'essais', 'tp'].forEach(function (k) { u[k] = u[k] || {}; Object.keys(a[k]).forEach(function (x) { if (u[k][x] == null) u[k][x] = a[k][x]; }); });
        Object.keys(a.notes).forEach(function (x) { if (!u.notes[x]) u.notes[x] = a.notes[x]; else if (u.notes[x] !== a.notes[x] && a.notes[x]) u.notes[x] = u.notes[x] + '\n\n— Note importée —\n' + a.notes[x]; });
        Object.keys(a.quiz).forEach(function (x) { var q = a.quiz[x], m = u.quiz[x]; u.quiz[x] = m ? { best: Math.max(m.best || 0, q.best || 0), n: (m.n || 0) + (q.n || 0), last: m.last } : q; });
        save(); toast('Import terminé.'); render();
      };
    };
    rd.readAsText(file);
  }

  /* ---------- Installer ---------- */
  var installEvt = null;
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); installEvt = e; var b = document.getElementById('inst-btn'); if (b) b.hidden = false; });
  VIEWS.installer = function () {
    var standalone = window.matchMedia && window.matchMedia('(display-mode: standalone)').matches;
    return crumbs([['accueil', 'Accueil'], [null, 'Installer l\'appli']]) + '<header class="stack" style="gap:6px"><h1>Installer l\'application</h1><p class="muted">Une fois installée, l\'application a son icône, s\'ouvre dans sa propre fenêtre et fonctionne <b>sans connexion</b>. Rien à télécharger sur un magasin d\'applications.</p></header>' +
      (standalone ? '<p class="panel tint">C\'est fait : tu utilises déjà l\'application installée.</p>' : '<div class="actions"><button class="btn" id="inst-btn" data-act="install"' + (installEvt ? '' : ' hidden') + '>⤓ Installer maintenant</button></div>') +
      '<div class="two">' +
      '<section class="panel"><h2>Windows (Edge ou Chrome)</h2><ol><li>Ouvre l\'application dans Edge ou Chrome.</li><li>Clique sur l\'icône d\'installation à droite de la barre d\'adresse (un écran avec une flèche).</li><li>Ou : menu ⋯ ou ⋮ → <b>Applications</b> (ou <b>Caster, enregistrer et partager</b>) → <b>Installer Atlas du technicien</b>.</li></ol></section>' +
      '<section class="panel"><h2>Mac</h2><ol><li>Avec Safari (macOS Sonoma ou plus récent) : menu <b>Fichier</b> → <b>Ajouter au Dock</b>.</li><li>Avec Chrome ou Edge : même méthode que sur Windows.</li></ol></section>' +
      '<section class="panel"><h2>Android</h2><ol><li>Ouvre l\'application dans Chrome.</li><li>Touche le menu ⋮ en haut à droite.</li><li>Choisis <b>Installer l\'application</b> ou <b>Ajouter à l\'écran d\'accueil</b>.</li></ol></section>' +
      '<section class="panel"><h2>iPhone et iPad</h2><ol><li>Ouvre l\'application dans <b>Safari</b>.</li><li>Touche le bouton <b>Partager</b> (le carré avec une flèche vers le haut).</li><li>Choisis <b>Sur l\'écran d\'accueil</b>, puis <b>Ajouter</b>.</li></ol></section>' +
      '</div><section class="panel"><h2>Mises à jour</h2><p>L\'application se met à jour toute seule quand tu l\'ouvres avec Internet. Un bandeau te prévient quand une nouvelle version est prête. Tes données sont conservées.</p><div class="actions"><button class="btn ghost" data-act="upd">⟳ Vérifier les mises à jour</button></div><p class="small muted" id="upd-state" role="status">Version installée : ' + APP_VERSION + '</p></section>';
  };

  /* ---------- À propos, mentions, dons ---------- */
  function donBox(kind) {
    if (!SITE.dons) return '';
    return '<section class="panel don no-print"><div class="don-row"><div class="stack" style="gap:4px"><h3>' + (kind === 'progression' ? 'Tu avances bien !' : 'Une application gratuite, sans publicité') + '</h3><p class="small">Elle est développée bénévolement et le restera. Si elle t\'aide, tu peux soutenir le projet par un petit don.</p><p class="small muted">Rien n\'est débloqué en échange. Dons réservés aux personnes majeures.</p></div><a class="btn" href="' + esc(SITE.dons) + '" target="_blank" rel="noopener">♥ Soutenir sur Ko-fi</a></div></section>';
  }
  VIEWS['a-propos'] = function () {
    return crumbs([['accueil', 'Accueil'], [null, 'À propos']]) + '<header class="stack" style="gap:6px"><div class="eyebrow">Version ' + APP_VERSION + '</div><h1>À propos</h1></header>' +
      '<section class="panel"><p>L\'Atlas du technicien rassemble les bases utiles à toute personne qui se forme à l\'informatique : programmation en Python et algorithmes, calcul et géométrie, réseau, systèmes Windows et Linux, cybersécurité défensive, et bon usage d\'un assistant d\'IA.</p><p>Contenu : version ' + esc(C.version) + ' du ' + esc(C.date.split('-').reverse().join('/')) + '. Les mises à jour remplacent seulement le contenu ; tes données restent à part et ne sont jamais effacées.</p><p class="small muted">La partie cybersécurité est uniquement éducative et défensive : on s\'entraîne sur ses propres machines ou sur des plateformes prévues pour ça. Les fonctions des assistants d\'IA évoluent souvent ; en cas de doute, consulte leur aide officielle. Cette application n\'est affiliée à aucun éditeur de logiciel ni d\'IA cité.</p></section>' +
      '<section class="panel"><h2>Partager l\'application</h2><p>Elle est gratuite : envoie-la à tes camarades ou collègues. Chacun garde sa progression sur son propre appareil.</p><img src="icons/qr.png" width="180" height="180" alt="QR code qui ouvre l\'application" style="background:#fff;padding:8px;border-radius:10px"><div class="actions"><button class="btn" data-act="share">Partager</button><button class="btn ghost" data-act="copy" data-text="' + esc(SITE.url) + '" data-msg="Lien copié.">Copier le lien</button></div></section>' +
      donBox() +
      (SITE.autres.length ? '<section class="panel"><h2>Autres applications</h2><div class="rows">' + SITE.autres.map(function (a) { return '<a class="row-btn" href="' + esc(a.url) + '" target="_blank" rel="noopener"><span class="t"><b>' + esc(a.nom) + ' ↗</b><span>' + esc(a.texte) + '</span></span></a>'; }).join('') + '</div></section>' : '') +
      '<p><a href="#mentions">Mentions légales et données</a></p>';
  };
  VIEWS.mentions = function () {
    return crumbs([['accueil', 'Accueil'], [null, 'Mentions légales']]) + '<header class="stack" style="gap:6px"><h1>Mentions légales et données</h1></header>' +
      '<section class="panel"><h2>Qui publie cette application</h2><p>Éditeur : ' + esc(SITE.editeur) + ', particulier, à titre non professionnel. L\'application est gratuite ; elle peut être soutenue par des dons volontaires.</p><p>Contact : <a href="mailto:' + esc(SITE.contact) + '?subject=' + encodeURIComponent('Atlas du technicien') + '">' + esc(SITE.contact) + '</a></p><p>Hébergement : GitHub Pages, service de GitHub, Inc., 88 Colin P. Kelly Jr. Street, San Francisco, CA 94107, États-Unis.</p></section>' +
      '<section class="panel"><h2>Tes données</h2><p>L\'application ne demande ni compte, ni adresse e-mail, ni nom. Ce que tu enregistres (progression, notes, favoris, prompts) reste <b>uniquement dans le navigateur de ton appareil</b> et n\'est envoyé à personne, pas même à l\'éditeur.</p><p>Pour tout supprimer : page « Sauvegarde » → « Effacer mes données », ou efface les données du site dans les réglages du navigateur.</p><p>Pas de publicité, pas de mesure d\'audience, pas de cookie de suivi.</p></section>' +
      '<section class="panel"><h2>Contenu</h2><p>Les fiches servent à apprendre. Les liens externes mènent vers des sites qui ne dépendent pas de l\'éditeur. Si tu repères une erreur, signale-la : elle sera corrigée.</p><p>© ' + esc(SITE.editeur) + '. Tous droits réservés.</p></section>';
  };
  function doShare() {
    var data = { title: SITE.nom, text: 'Une application gratuite pour réviser le code, le réseau, la cybersécurité et l\'IA, même sans connexion.', url: SITE.url };
    if (navigator.share) navigator.share(data).catch(function () {}); else copyText(SITE.url, 'Lien copié : ' + SITE.url);
  }

  /* ---------- Après le rendu : champs dynamiques ---------- */
  function after(r) {
    var q;
    if ((q = document.getElementById('ref-q'))) q.addEventListener('input', function () { refState.q = this.value; document.getElementById('ref-list').innerHTML = refRows(PART[r.a]); });
    if ((q = document.getElementById('pr-q'))) q.addEventListener('input', function () { prState.q = this.value; document.getElementById('pr-list').innerHTML = promptCards(); });
    if ((q = document.getElementById('glo-q'))) q.addEventListener('input', function () { gloQ = this.value; document.getElementById('glo-list').innerHTML = gloRows(); });
    if ((q = document.getElementById('s-q'))) { q.addEventListener('input', function () { searchQ = this.value; document.getElementById('s-res').innerHTML = searchResults(); }); if (!searchQ) q.focus(); }
    document.querySelectorAll('[data-essai]').forEach(function (ta) { ta.addEventListener('input', function () { var id = ta.getAttribute('data-essai'), es = U().essais[id] || {}; es.texte = ta.value; U().essais[id] = es; clearTimeout(ta._t); ta._t = setTimeout(save, 400); }); });
    if ((q = document.getElementById('imp'))) q.addEventListener('change', function () { if (this.files[0]) importFile(this.files[0]); this.value = ''; });
    var note = document.querySelector('[data-note]'), tmr;
    if (note) note.addEventListener('input', function () { clearTimeout(tmr); tmr = setTimeout(function () { var k = note.getAttribute('data-note'); if (note.value.trim()) U().notes[k] = note.value; else delete U().notes[k]; save(); }, 400); });
  }

  /* ---------- Clics ---------- */
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-act]'); if (!b || b.closest('.modal-bg') && !b.closest('[data-act]')) return;
    var act = b.getAttribute('data-act'), k = b.getAttribute('data-k');
    switch (act) {
      case 'back': back(); return;
      case 'theme': cycleTheme(); return;
      case 'share': doShare(); return;
      case 'copy': copyText(b.getAttribute('data-text'), b.getAttribute('data-msg') || 'Copié.'); return;
      case 'state': { var u = U(), v = b.getAttribute('data-v'); if (u.fiches[k] === v) delete u.fiches[k]; else u.fiches[k] = v; save(); render(); toast(u.fiches[k] === 'compris' ? 'Noté : compris.' : u.fiches[k] === 'revoir' ? 'Noté : à revoir.' : 'Marque retirée.'); return; }
      case 'fav': { var f = U().favoris; if (f[k]) { delete f[k]; toast('Retiré des favoris.'); } else { f[k] = true; toast('Ajouté aux favoris.'); } save(); render(); return; }
      case 'exo-pick': ui(k).val = b.value; return;
      case 'exo-hint': ui(k).hints++; rerenderExo(k); return;
      case 'exo-soluce': ui(k).soluce = true; rerenderExo(k); return;
      case 'exo-check': { var inp = document.querySelector('[data-exo-input="' + k + '"]'); if (inp) ui(k).val = inp.value; checkExo(EXO[k]); rerenderExo(k); return; }
      case 'exo-mix': ui(k).order = mix(EXO[k].etapes.length); ui(k).fb = null; rerenderExo(k); return;
      case 'exo-up': case 'exo-down': { var o = ui(k).order, pos = +b.getAttribute('data-pos'), to = act === 'exo-up' ? pos - 1 : pos + 1; var t = o[pos]; o[pos] = o[to]; o[to] = t; ui(k).fb = null; rerenderExo(k); var nb = document.querySelector('#exo-' + k.replace('/', '-') + ' [data-pos="' + to + '"][data-act="' + act + '"]'); if (nb && !nb.disabled) nb.focus(); return; }
      case 'ref-cat': refState.cat = b.getAttribute('data-v'); render(); return;
      case 'pr-part': prState.part = b.getAttribute('data-v'); render(); return;
      case 'res-part': resPart = b.getAttribute('data-v'); go('ressources' + (resPart ? '/' + resPart : '')); return;
      case 'card-show': cardSess.shown = true; render(); return;
      case 'card': { var c = cardSess.list[cardSess.i], st = U().cartes[c.k] || { n: 0 }; if (b.getAttribute('data-v') === '1') { st.n = Math.min(st.n + 1, GAPS.length - 1); cardSess.ok++; } else st.n = 0; st.next = today() + GAPS[st.n]; U().cartes[c.k] = st; save(); cardSess.i++; cardSess.shown = false; render(); return; }
      case 'cards-again': cardSess = null; render(); return;
      case 'cards-more': { var pid = cardSess.pid; cardSess = { pid: pid, list: shuffle(allCards(pid)).slice(0, 20), i: 0, shown: false, ok: 0 }; render(); return; }
      case 'quiz-pick': if (quizSess.pick == null) { quizSess.pick = +b.getAttribute('data-i'); if (quizSess.qs[quizSess.i].choix[quizSess.pick] === quizSess.qs[quizSess.i].rep) quizSess.score++; render(); } return;
      case 'quiz-next': quizSess.i++; quizSess.pick = null; render(); return;
      case 'quiz-new': quizSess = null; render(); return;
      case 'pc': { var pc = U().parcours; if (b.checked) pc[k] = new Date().toISOString().slice(0, 10); else delete pc[k]; save(); var day = b.closest('.day'); if (day) day.classList.toggle('done', b.checked); var det = b.closest('details'); if (det) { var all = det.querySelectorAll('input[type=checkbox]'), n = 0; all.forEach(function (x) { if (x.checked) n++; }); var pill = det.querySelector('summary .pill'); if (pill) { pill.textContent = n + '/' + all.length; pill.classList.toggle('ok', n === all.length); } } return; }
      case 'pr-reveal': { var ta = document.getElementById('pe-' + b.getAttribute('data-id')), v = ta ? ta.value.trim() : ''; if (v.length < 25) { toast('Écris d\'abord ton propre prompt (au moins une phrase complète).'); if (ta) ta.focus(); return; } U().essais[b.getAttribute('data-id')] = { texte: v, vu: true, date: new Date().toISOString() }; save(); render(); return; }
      case 'pr-retry': { var rid = b.getAttribute('data-id'), es = U().essais[rid] || {}; es.vu = false; U().essais[rid] = es; save(); render(); setTimeout(function () { var t = document.getElementById('pe-' + rid); if (t) t.focus(); }, 50); return; }
      case 'pr-keep': { var pid = b.getAttribute('data-id'), base = PROMPT_BASE[pid], es2 = U().essais[pid]; if (!base || !es2) return; U().prompts['u-' + Date.now().toString(36)] = { titre: base.titre + ' (ma version)', texte: es2.texte, description: base.description || '', partie: base.partie, modifieLe: new Date().toISOString() }; save(); toast('Ton prompt est dans ton carnet (« Mes prompts »).'); return; }
      case 'prompt-new': promptForm(); return;
      case 'prompt-edit': promptForm(promptById(b.getAttribute('data-id'))); return;
      case 'prompt-dup': { var p = promptById(b.getAttribute('data-id')); promptForm({ titre: p.titre + ' (ma version)', texte: p.texte, description: p.description, partie: p.partie }); return; }
      case 'prompt-del': { var id = b.getAttribute('data-id'); if (confirm('Supprimer ce prompt ? Cette action est définitive.')) { delete U().prompts[id]; delete U().favoris['p:' + id]; save(); render(); toast('Prompt supprimé.'); } return; }
      case 'prompt-fill': promptFill(promptById(b.getAttribute('data-id'))); return;
      case 'export': doExport(); return;
      case 'reset': if (confirm('Effacer toutes tes données de cet appareil ? Exporte-les d\'abord si tu veux les garder.') && confirm('Dernière confirmation : tout effacer ?')) { mem = blank(); save(); render(); toast('Données effacées.'); } return;
      case 'install': if (installEvt) { installEvt.prompt(); installEvt.userChoice.finally(function () { installEvt = null; render(); }); } return;
      case 'upd': checkUpdate(); return;
    }
  });
  document.addEventListener('change', function (ev) { var t = ev.target; if (t.matches('input[type=radio][data-act="exo-pick"]')) ui(t.getAttribute('data-k')).val = t.value;
    if (t.matches('input[data-tp]')) { var d = U(); d.tp = d.tp || {}; var k = t.getAttribute('data-tp'), o = d.tp[k] = d.tp[k] || {}; if (t.checked) o[t.getAttribute('data-i')] = true; else delete o[t.getAttribute('data-i')]; save();
      var art = t.closest('.tp-step'); if (art) art.classList.toggle('done', t.checked); var all = document.querySelectorAll('input[data-tp]'), n = 0; all.forEach(function (x) { if (x.checked) n++; }); var pg = document.getElementById('tp-prog'); if (pg) pg.textContent = n + ' / ' + all.length + ' étapes faites'; } });
  document.addEventListener('keydown', function (ev) { var t = ev.target; if (ev.key === 'Enter' && t.matches && t.matches('[data-exo-input]')) { var k = t.getAttribute('data-exo-input'); ui(k).val = t.value; checkExo(EXO[k]); rerenderExo(k); } });
  window.addEventListener('hashchange', function () { track(); render(); var m = document.getElementById('main'); if (m) m.focus({ preventScroll: true }); });
  window.addEventListener('scroll', function () { scrollMem[location.hash || '#accueil'] = window.scrollY; }, { passive: true });

  /* ---------- Mises à jour (service worker) ---------- */
  function updateBanner(reg) {
    if (document.getElementById('upd')) return;
    var d = document.createElement('div'); d.className = 'update'; d.id = 'upd'; d.setAttribute('role', 'status');
    d.innerHTML = '<p>Une nouvelle version est disponible. Tes données sont conservées.</p><button class="btn" type="button">Mettre à jour</button>';
    d.querySelector('button').onclick = function () { if (reg.waiting) reg.waiting.postMessage('skipWaiting'); };
    document.body.appendChild(d);
  }
  var swReg = null;
  function checkUpdate() {
    var st = document.getElementById('upd-state'), say = function (t) { if (st) st.textContent = t; };
    if (!swReg) { say('Vérification impossible ici. Ouvre l\'application depuis son adresse internet.'); return; }
    say('Vérification en cours…');
    swReg.update().then(function () { setTimeout(function () { say(swReg.waiting || swReg.installing ? 'Nouvelle version trouvée : l\'application va se recharger.' : 'Tu as déjà la dernière version (' + APP_VERSION + ').'); }, 1500); }).catch(function () { say('Pas de connexion : réessaie plus tard. Version installée : ' + APP_VERSION); });
  }
  function initSW() {
    if (!('serviceWorker' in navigator) || !/^(https:|http:\/\/localhost|http:\/\/127\.0\.0\.1)/.test(location.href)) return;
    navigator.serviceWorker.register('sw.js').then(function (reg) {
      swReg = reg;
      if (reg.waiting && navigator.serviceWorker.controller) updateBanner(reg);
      reg.addEventListener('updatefound', function () { var w = reg.installing; if (!w) return; w.addEventListener('statechange', function () { if (w.state === 'installed' && navigator.serviceWorker.controller) updateBanner(reg); }); });
      reg.update().catch(function () {});
      document.addEventListener('visibilitychange', function () { if (!document.hidden) reg.update().catch(function () {}); });
    }).catch(function () {});
    var reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () { if (!reloading) { reloading = true; location.reload(); } });
  }

  /* ---------- Démarrage ---------- */
  applyTheme();
  app.innerHTML = '<div class="wrap" style="padding:40px 16px">Chargement…</div>';
  Promise.all(['data/contenu.json', 'data/parcours.json'].map(function (u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error(u); return r.json(); }); })).then(function (res) {
    C = res[0]; PA = res[1];
    C.parties.forEach(function (p) { PART[p.id] = p; });
    C.fiches.forEach(function (f) { FI[fk(f.partie, f.id)] = f; });
    C.commandes.forEach(function (c) { CMD[fk(c.partie, c.id)] = c; });
    C.exercices.forEach(function (e) { EXO[fk(e.partie, e.id)] = e; });
    C.prompts.forEach(function (p) { PROMPT_BASE[p.id] = p; });
    C.ressources.forEach(function (r) { RES[r.id] = r; });
    U(); track(); render();
  }).catch(function (e) {
    console.error(e);
    app.innerHTML = '<div class="wrap" style="padding:40px 16px"><h1>L\'application n\'a pas pu se charger</h1><p>Vérifie ta connexion, puis recharge la page. Une fois installée, elle fonctionne aussi sans Internet.</p></div>';
  });
  initSW();
})();
