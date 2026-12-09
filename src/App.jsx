import React, { useMemo, useState } from "react";
import { Activity, Archive, BarChart3, CalendarDays, ChevronRight, CircleHelp, ClipboardList, Dices, Home, Menu, Plus, Settings, Shield, Target, Trophy, Users, X, Undo2, Play, RotateCcw } from "lucide-react";
import { createGame, scoreVisit, undoVisit, X01_STARTS } from "./gameEngine";

const NAV = [
  { id: "dashboard", label: "Prehľad", icon: Home, group: "HLAVNÉ" },
  { id: "tournaments", label: "Turnaje a súťaže", icon: Trophy },
  { id: "players", label: "Hráči", icon: Users },
  { id: "clubs", label: "Kluby", icon: Shield },
  { id: "matches", label: "Zápasy", icon: ClipboardList },
  { id: "freeplay", label: "Voľná hra", icon: Target, group: "HRANIE" },
  { id: "calendar", label: "Kalendár", icon: CalendarDays },
  { id: "statistics", label: "Štatistiky", icon: BarChart3 },
  { id: "settings", label: "Nastavenia", icon: Settings, group: "SYSTÉM" }
];
const TITLES = Object.fromEntries(NAV.map(x => [x.id, x.label]));

function Brand() {
  return <div className="brand"><div className="brand-mark"><Target size={23}/></div><div><strong>ŠÍPKY <span>PRO</span></strong><small>ŠÍPKARSKÁ PLATFORMА</small></div></div>;
}

function FreePlay() {
  const [names, setNames] = useState(["Hráč 1", "Hráč 2"]);
  const [start, setStart] = useState(501);
  const [outMode, setOutMode] = useState("double");
  const [game, setGame] = useState(null);
  const [entry, setEntry] = useState("");
  const [darts, setDarts] = useState(3);
  const [checkout, setCheckout] = useState("single");
  const [error, setError] = useState("");
  const updateName = (index, value) => setNames(old => old.map((name, i) => i === index ? value : name));
  const begin = () => {
    try { setGame(createGame(names, start, outMode)); setEntry(""); setError(""); }
    catch (e) { setError(e.message); }
  };
  const submit = () => {
    try { setGame(old => scoreVisit(old, entry, darts, checkout)); setEntry(""); setDarts(3); setCheckout("single"); setError(""); }
    catch (e) { setError(e.message); }
  };
  if (!game) return <section className="panel setup-panel">
    <div className="section-head"><div><span className="eyebrow">TRÉNING A ZÁBAVA</span><h2>Nová voľná hra</h2><p>Nastav hráčov a pravidlá. Voľná hra podporuje 2 až 8 hráčov.</p></div><div className="panel-icon"><Dices/></div></div>
    <div className="setup-grid">
      <label className="field wide"><span>Hráči ({names.length}/8)</span>{names.map((name, i) => <div className="player-input" key={i}><span>{i+1}</span><input value={name} onChange={e => updateName(i, e.target.value)} aria-label={`Meno hráča ${i+1}`}/>{names.length > 2 && <button className="icon-btn" onClick={() => setNames(old => old.filter((_, n) => n !== i))} aria-label="Odstrániť hráča"><X size={16}/></button>}</div>)}<button className="subtle-btn add-player" disabled={names.length >= 8} onClick={() => setNames(old => [...old, `Hráč ${old.length+1}`])}><Plus size={16}/> Pridať hráča</button></label>
      <label className="field"><span>Začiatočné skóre</span><select value={start} onChange={e => setStart(Number(e.target.value))}>{X01_STARTS.map(n => <option key={n} value={n}>{n}</option>)}</select></label>
      <label className="field"><span>Ukončenie hry</span><select value={outMode} onChange={e => setOutMode(e.target.value)}><option value="double">Double Out</option><option value="straight">Straight Out</option></select></label>
    </div>
    {error && <p className="error-msg">{error}</p>}
    <button className="primary-btn" onClick={begin}><Play size={17}/> Spustiť hru</button>
  </section>;
  const current = game.players[game.currentPlayer];
  const winner = game.players.find(p => p.id === game.winnerId);
  return <div className="game-layout">
    <section className="panel game-panel">
      <div className="section-head"><div><span className="eyebrow">ŽIVÉ SKÓRE</span><h2>{game.startScore} · {game.outMode === "double" ? "Double Out" : "Straight Out"}</h2></div><button className="subtle-btn" onClick={() => setGame(null)}><RotateCcw size={15}/> Nová hra</button></div>
      {winner && <div className="winner-banner"><Trophy/> Víťaz: <strong>{winner.name}</strong></div>}
      <div className="score-list">{game.players.map((p, i) => <div className={`score-player ${i === game.currentPlayer && game.status === "playing" ? "active" : ""} ${p.finished ? "winner" : ""}`} key={p.id}><div className="score-player-name"><span>{i+1}</span><strong>{p.name}</strong>{i === game.currentPlayer && game.status === "playing" && <em>NA ŤAHU</em>}</div><div className="remaining">{p.remaining}</div><div className="score-meta">{p.visits} návštev · {p.darts} šípok</div></div>)}</div>
    </section>
    {game.status === "playing" && <section className="panel entry-panel"><span className="eyebrow">ZÁPIS NÁVŠTEVY</span><h2>{current.name}</h2><div className="entry-value">{entry === "" ? "—" : entry}</div><div className="number-pad">{[1,2,3,4,5,6,7,8,9,"C",0,"⌫"].map(n => <button key={n} className={typeof n === "number" ? "number-key" : "number-key utility"} onClick={() => setEntry(old => n === "C" ? "" : n === "⌫" ? old.slice(0,-1) : String(Math.min(180, Number(old + n)) ))}>{n}</button>)}</div><div className="entry-options"><label className="field"><span>Počet šípok</span><select value={darts} onChange={e => setDarts(Number(e.target.value))}><option value={3}>3</option><option value={2}>2</option><option value={1}>1</option></select></label><label className="field"><span>Posledná šípka</span><select value={checkout} onChange={e => setCheckout(e.target.value)}><option value="single">Single</option><option value="double">Double</option><option value="triple">Triple</option><option value="bull">Bull</option></select></label></div>{error && <p className="error-msg">{error}</p>}<button className="primary-btn full" onClick={submit} disabled={entry === ""}>Potvrdiť návštevu</button><button className="subtle-btn full" onClick={() => setGame(old => undoVisit(old))} disabled={!game.history.length}><Undo2 size={16}/> Vrátiť posledný zápis</button></section>}
  </div>;
}

function Placeholder({ page }) {
  const descriptions = {
    tournaments: "Vytváranie turnajov, registrácie hráčov, skupiny, pavúky a ligové súťaže.",
    players: "Centrálna evidencia hráčov, profily, klubová príslušnosť a hráčske štatistiky.",
    clubs: "Správa klubov, členov, administrátorov a klubových dokumentov.",
    matches: "Rozpis zápasov, živé skóre, výsledky a história stretnutí.",
    calendar: "Prehľad turnajov, ligových kôl a klubových udalostí.",
    statistics: "Sezónne rebríčky, výkonnosť hráčov a klubové štatistiky.",
    settings: "Nastavenia platformy, roly, regióny a pravidlá súťaží."
  };
  return <section className="panel placeholder"><div className="panel-icon"><CircleHelp/></div><span className="eyebrow">NOVÁ VERZIA · PRIPRAVUJE SA</span><h2>{TITLES[page]}</h2><p>{descriptions[page]}</p><div className="coming-list"><span><Activity size={16}/> Samostatné moduly a databázové tabuľky</span><span><Shield size={16}/> Kontrola prístupov a oprávnení</span><span><Archive size={16}/> História a audit zmien</span></div></section>;
}

export default function App() {
  const [page, setPage] = useState("dashboard");
  const [mobileOpen, setMobileOpen] = useState(false);
  const today = useMemo(() => new Intl.DateTimeFormat("sk-SK", { dateStyle: "long" }).format(new Date()), []);
  const selectPage = id => { setPage(id); setMobileOpen(false); };
  return <div className="app-shell">
    {mobileOpen && <button className="scrim" onClick={() => setMobileOpen(false)} aria-label="Zavrieť menu"/>}
    <aside className={`sidebar ${mobileOpen ? "open" : ""}`}>
      <div className="sidebar-top"><Brand/><button className="mobile-close" onClick={() => setMobileOpen(false)}><X/></button></div>
      <div className="workspace"><span className="workspace-icon"><Trophy size={18}/></span><div><small>PLATFORMa</small><strong>Šípky Pro</strong></div><span className="workspace-chevron">⌄</span></div>
      <nav>{NAV.map((item, index) => <React.Fragment key={item.id}>{item.group && <div className="nav-group">{item.group}</div>}<button className={`nav-item ${page === item.id ? "selected" : ""}`} onClick={() => selectPage(item.id)}><item.icon size={18}/><span>{item.label}</span>{page === item.id && <ChevronRight size={15}/>}</button></React.Fragment>)}</nav>
      <div className="sidebar-footer"><div className="connection"><i/> Nová inštalácia · režim prípravy</div><div className="user-card"><div className="user-avatar">SP</div><div><strong>Správca platformy</strong><small>SUPERADMIN</small></div></div></div>
    </aside>
    <main className="main"><header className="topbar"><button className="menu-button" onClick={() => setMobileOpen(true)}><Menu/></button><div className="breadcrumb">Šípky Pro <ChevronRight size={14}/><strong>{TITLES[page]}</strong></div><div className="topbar-right"><span>{today}</span><div className="top-avatar">SP</div></div></header>
      <div className="content">
        {page === "dashboard" ? <><div className="welcome-row"><div><span className="eyebrow">NOVÝ ZAČIATOK</span><h1>Vitajte v Šípky Pro</h1><p>Nová platforma sa buduje od čistého základu. Moduly budeme zapínať až po otestovaní.</p></div><div className="welcome-mark"><Target size={38}/></div></div><div className="notice"><span className="notice-dot"/> Samostatná nová verzia. Pôvodný projekt a jeho dáta zostávajú nedotknuté.</div><div className="stats-grid"><div className="stat-card"><span>PLATFORMa</span><strong>Nová verzia</strong><small>Čistý základ</small></div><div className="stat-card"><span>HERNÉ MODULY</span><strong>2–8 hráčov</strong><small>Pripravené jadro voľnej hry</small></div><div className="stat-card"><span>DATABÁZA</span><strong>Nepripojená</strong><small>Čaká na samostatný projekt</small></div><div className="stat-card"><span>BEZPEČNOSŤ</span><strong>Oddelené</strong><small>VAM TAXI mimo rozsahu zmien</small></div></div><div className="dashboard-grid"><section className="panel"><div className="section-head"><div><span className="eyebrow">RÝCHLY PRÍSTUP</span><h2>Pracovné moduly</h2></div></div><div className="quick-grid">{NAV.filter(n => ["tournaments","players","clubs","freeplay"].includes(n.id)).map(n => <button className="quick-card" key={n.id} onClick={() => selectPage(n.id)}><n.icon/><span>{n.label}</span><ChevronRight size={16}/></button>)}</div></section><section className="panel"><span className="eyebrow">PORADIE VÝVOJA</span><h2>Najbližšie kroky</h2><ol className="roadmap"><li><b>01</b><span>Nové aplikačné jadro a dizajn</span></li><li><b>02</b><span>Databáza, účty a roly</span></li><li><b>03</b><span>Hráči, kluby a registrácie</span></li><li><b>04</b><span>Turnaje a súťažná logika</span></li></ol></section></div></> : page === "freeplay" ? <><div className="page-heading"><span className="eyebrow">HERNÝ MODUL</span><h1>Voľná hra</h1><p>Prvý funkčný modul novej verzie – lokálne skórovanie X01 pre 2 až 8 hráčov.</p></div><FreePlay/></> : <><div className="page-heading"><span className="eyebrow">MODUL PLATFORMY</span><h1>{TITLES[page]}</h1><p>Samostatný modul novej platformy Šípky Pro.</p></div><Placeholder page={page}/></>}
        <footer>ŠÍPKY PRO · NOVÁ GENERÁCIA PLATFORMY</footer>
      </div>
    </main>
  </div>;
}
