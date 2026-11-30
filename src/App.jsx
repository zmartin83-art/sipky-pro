CREATE OR REPLACE FUNCTION public.sp_assign_tournament_registration_groups(
    p_tournament_id uuid,
    p_assignments jsonb
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $function$
DECLARE
    v_club_id uuid;
    v_updated integer := 0;
    v_requested integer := 0;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Na túto operáciu musíš byť prihlásený.';
    END IF;

    IF p_assignments IS NULL OR jsonb_typeof(p_assignments) <> 'array' THEN
        RAISE EXCEPTION 'Zoznam priradení hráčov nemá správny formát.';
    END IF;

    SELECT t.club_id
      INTO v_club_id
      FROM public.tournaments t
     WHERE t.id = p_tournament_id;

    IF v_club_id IS NULL THEN
        RAISE EXCEPTION 'Turnaj sa nenašiel.';
    END IF;

    IF NOT public.is_club_tournament_manager(v_club_id) THEN
        RAISE EXCEPTION 'Nemáš oprávnenie spravovať tento turnaj.';
    END IF;

    SELECT count(*)::integer
      INTO v_requested
      FROM jsonb_to_recordset(p_assignments)
           AS a(registration_id uuid, group_id uuid);

    IF EXISTS (
        SELECT 1
          FROM jsonb_to_recordset(p_assignments)
               AS a(registration_id uuid, group_id uuid)
          LEFT JOIN public.tournament_registrations r
            ON r.id = a.registration_id
           AND r.tournament_id = p_tournament_id
         WHERE r.id IS NULL
    ) THEN
        RAISE EXCEPTION 'Niektorá prihláška nepatrí do tohto turnaja.';
    END IF;

    IF EXISTS (
        SELECT 1
          FROM jsonb_to_recordset(p_assignments)
               AS a(registration_id uuid, group_id uuid)
          JOIN public.tournament_groups g
            ON g.id = a.group_id
         WHERE a.group_id IS NOT NULL
           AND (g.tournament_id <> p_tournament_id OR g.club_id <> v_club_id)
    ) THEN
        RAISE EXCEPTION 'Niektorá skupina nepatrí do tohto turnaja.';
    END IF;

    UPDATE public.tournament_registrations r
       SET group_id = a.group_id,
           updated_at = now()
      FROM jsonb_to_recordset(p_assignments)
           AS a(registration_id uuid, group_id uuid)
     WHERE r.id = a.registration_id
       AND r.tournament_id = p_tournament_id;

    GET DIAGNOSTICS v_updated = ROW_COUNT;

    IF v_updated <> v_requested THEN
        RAISE EXCEPTION 'Počet aktualizovaných prihlášok nesúhlasí s požadovaným počtom (% z %).', v_updated, v_requested;
    END IF;

    RETURN v_updated;
END;
$function$;

REVOKE ALL ON FUNCTION public.sp_assign_tournament_registration_groups(uuid, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sp_assign_tournament_registration_groups(uuid, jsonb) TO authenticated;
        .sp-standalone-app .sp-sidebar nav button.selected,.sp-standalone-app .sp-sidebar nav button:hover {background:linear-gradient(100deg,#6d28d933,#2563eb18);border-color:#8b5cf655;color:#fff;}
        .sp-standalone-app .sp-sidebar-bottom {border-top:1px solid var(--sa-line);padding-top:18px;}
        .sp-standalone-app .sp-sidebar-bottom button {border:0;background:transparent;color:#cbd5e1;padding:10px 8px;}
        .sp-standalone-app .sp-main {min-width:0;flex:1;}
        .sp-standalone-app .sp-topbar {height:66px;background:rgba(8,15,29,.72);border-bottom:1px solid var(--sa-line);backdrop-filter:blur(16px);padding:0 clamp(18px,4vw,54px);}
        .sp-standalone-app .sp-topbar strong {letter-spacing:.12em;font-size:11px;color:#c4b5fd;}
        .sp-standalone-app .sp-topbar span {font-size:12px;color:#94a3b8;}
        .sp-standalone-app .sp-content {width:min(1120px,100%);margin:0 auto;padding:38px clamp(16px,4vw,52px) 64px;}
        .sp-standalone-app .sp-page-title {margin-bottom:24px;}
        .sp-standalone-app .sp-kicker {color:#a78bfa;font-size:10px;font-weight:800;letter-spacing:.16em;}
        .sp-standalone-app .sp-page-title h1 {font-size:clamp(27px,4vw,38px);line-height:1.12;margin:9px 0;color:#fff;letter-spacing:-.04em;}
        .sp-standalone-app .sp-page-title p,.sp-standalone-app .sp-panel p {color:#9eacc1;line-height:1.6;font-size:13px;}
        .sp-standalone-app .sp-panel {background:linear-gradient(145deg,rgba(23,38,61,.96),rgba(15,27,45,.96));border:1px solid var(--sa-line);border-radius:20px;padding:24px;box-shadow:0 18px 48px rgba(0,0,0,.18);}
        .sp-standalone-app .sp-panel h2 {font-size:20px;letter-spacing:-.025em;margin:8px 0 10px;color:#fff;}
        .sp-standalone-app .sp-overview-grid {display:grid;grid-template-columns:1.4fr 1fr 1fr;gap:14px;}
        .sp-standalone-app .sp-overview-grid .sp-panel {min-height:160px;position:relative;overflow:hidden;}
        .sp-standalone-app .sp-overview-grid .sp-panel:first-child {background:radial-gradient(circle at 100% 0%,#7c3aed44,transparent 48%),linear-gradient(145deg,#1c2b48,#111d30);}
        .sp-standalone-app .sp-overview-grid .sp-panel h2 {font-size:26px;margin-top:14px;}
        .sp-standalone-app .sp-overview-grid .sp-panel:not(:first-child) h2 {font-size:34px;color:#c4b5fd;}
        .sp-standalone-app .sp-add-form {display:flex;gap:10px;flex-wrap:wrap;margin-top:22px;}
        .sp-standalone-app .sp-add-form input {min-width:190px;flex:1;background:#0b1526;border:1px solid #334155;border-radius:12px;padding:14px 15px;color:#fff;outline:none;}
        .sp-standalone-app .sp-add-form input:focus {border-color:#8b5cf6;box-shadow:0 0 0 3px #8b5cf622;}
        .sp-standalone-app .sp-primary {border:0!important;border-radius:12px!important;background:linear-gradient(110deg,#7c3aed,#4f46e5)!important;color:#fff!important;font-weight:750;padding:13px 19px!important;box-shadow:0 8px 22px #6d28d933;}
        .sp-standalone-app .sp-primary:disabled {opacity:.48;box-shadow:none;}
        .sp-standalone-app .sp-tournament-list {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin-top:16px;}
        .sp-standalone-app .sp-tournament-card {background:#0c1728;border:1px solid var(--sa-line);border-radius:16px;padding:19px;min-width:0;transition:transform .2s,border-color .2s;}
        .sp-standalone-app .sp-tournament-card:hover {transform:translateY(-2px);border-color:#8b5cf677;}
        .sp-standalone-app .sp-tournament-card-top {display:flex;flex-direction:column;align-items:flex-start;gap:10px;}
        .sp-standalone-app .sp-tournament-card-top strong {font-size:17px;color:#fff;}
        .sp-standalone-app .sp-status {background:#7c3aed22;color:#c4b5fd;border:1px solid #8b5cf644;border-radius:30px;padding:5px 9px;font-size:10px;font-weight:750;}
        .sp-standalone-app .sp-tournament-meta {display:flex;flex-wrap:wrap;gap:9px 14px;margin:16px 0;color:#aebbd0;font-size:12px;}
        .sp-standalone-app .sp-tournament-meta span {display:flex;align-items:center;gap:6px;}
        .sp-standalone-app .sp-tournament-card>p {font-size:12px;color:#94a3b8;margin:0 0 16px;}
        .sp-standalone-app .sp-outline {border:1px solid #64748b66;border-radius:11px;background:#17263d;color:#e2e8f0;padding:10px 13px;font-weight:650;}
        .sp-standalone-app .sp-registered-badge,.sp-standalone-app .sp-waiting-badge {display:inline-flex;border-radius:30px;padding:7px 11px;font-size:11px;font-weight:750;background:#064e3b55;color:#6ee7b7;border:1px solid #10b98155;}
        .sp-standalone-app .sp-waiting-badge {background:#78350f55;color:#fcd34d;border-color:#f59e0b55;}
        .sp-standalone-app .sp-list-row {display:grid;grid-template-columns:minmax(0,1fr) auto;gap:7px 14px;padding:15px 0;border-bottom:1px solid var(--sa-line);align-items:center;}
        .sp-standalone-app .sp-list-row strong {color:#e2e8f0;font-size:13px;}
        .sp-standalone-app .sp-list-row span {color:#c4b5fd;font-weight:800;}
        .sp-standalone-app .sp-list-row small {grid-column:1/-1;color:#94a3b8;font-size:11px;}
        .sp-standalone-app .sp-empty {color:#94a3b8;background:#0b1526;border:1px dashed #47556988;border-radius:13px;padding:20px;text-align:center;font-size:13px;}
        .sp-standalone-app .sp-notice {margin-bottom:18px;border:1px solid #8b5cf655;background:#7c3aed1c;color:#ddd6fe;padding:13px 16px;border-radius:12px;font-size:13px;}
        @media(max-width:760px) {
          .sp-standalone-app {display:block;padding-bottom:76px;}
          .sp-standalone-app .sp-sidebar {position:fixed;z-index:50;left:0;right:0;bottom:0;top:auto;width:100%;min-height:0;height:72px;padding:7px 12px calc(7px + env(safe-area-inset-bottom));display:block;border-right:0;border-top:1px solid #64748b55;background:rgba(8,15,29,.97);backdrop-filter:blur(18px);}
          .sp-standalone-app .sp-sidebar .sp-brand,.sp-standalone-app .sp-sidebar .sp-club,.sp-standalone-app .sp-sidebar-bottom {display:none;}
          .sp-standalone-app .sp-sidebar nav {height:100%;display:grid;grid-template-columns:repeat(3,1fr);gap:5px;}
          .sp-standalone-app .sp-sidebar nav button {display:flex;flex-direction:column;justify-content:center;align-items:center;gap:4px;padding:5px 2px;font-size:10px;border-radius:10px;}
          .sp-standalone-app .sp-sidebar nav button svg {width:19px;height:19px;}
          .sp-standalone-app .sp-topbar {height:54px;padding:0 17px;}
          .sp-standalone-app .sp-topbar span {max-width:52%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:10px;}
          .sp-standalone-app .sp-content {padding:25px 14px 30px;}
          .sp-standalone-app .sp-page-title {margin-bottom:18px;}
          .sp-standalone-app .sp-page-title h1 {font-size:29px;}
          .sp-standalone-app .sp-panel {padding:17px;border-radius:16px;}
          .sp-standalone-app .sp-overview-grid {grid-template-columns:1fr 1fr;gap:10px;}
          .sp-standalone-app .sp-overview-grid .sp-panel {min-height:135px;padding:15px;}
          .sp-standalone-app .sp-overview-grid .sp-panel:first-child {grid-column:1/-1;min-height:145px;}
          .sp-standalone-app .sp-overview-grid .sp-panel h2 {font-size:22px;}
          .sp-standalone-app .sp-overview-grid .sp-panel:not(:first-child) h2 {font-size:30px;}
          .sp-standalone-app .sp-tournament-list {grid-template-columns:1fr;gap:11px;}
          .sp-standalone-app .sp-tournament-card {padding:16px;}
          .sp-standalone-app .sp-tournament-card .sp-primary {width:100%;}
          .sp-standalone-app .sp-add-form {flex-direction:column;}
          .sp-standalone-app .sp-add-form input,.sp-standalone-app .sp-add-form button {width:100%;min-width:0;}
          .sp-standalone-app #standalone-tournaments,.sp-standalone-app #standalone-matches {scroll-margin-top:15px;}
        }

        `}</style>
      </div>
    );
  }

  const activePlayers = players.filter(p => p.active);

  if (tabletMode) {
    return (
      <TabletMode
        club={club}
        tournaments={tournaments}
        players={activePlayers}
      />
    );
  }

  return (
    <div className="sp-app">
      <aside className={`sp-sidebar ${mobileMenu ? 'open' : ''}`}>
        <div className="sp-brand">
          <div className="sp-brand-mark">SP</div>
          <div>
            <strong>ŠÍPKY <span>PRO</span></strong>
            <small>DARTS PLATFORM</small>
          </div>
        </div>

        <div className="sp-club">
          <span>AKTUÁLNY KLUB</span>
          <strong>{club.name}</strong>
        </div>

        <nav>
          {NAV.map(([label, Icon]) => (
            <button
              key={label}
              className={page === label ? 'selected' : ''}
              onClick={() => {
                setPage(label);
                setMobileMenu(false);
                setSearch('');
              }}
            >
              <Icon size={19} />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="sp-sidebar-bottom">
          <span className="sp-role">{role.toUpperCase()}</span>
          <button onClick={logout}>
            <LogOut size={18} /> Odhlásiť sa
          </button>
        </div>
      </aside>

      <main className="sp-main">
        <header className="sp-topbar">
          <button className="sp-menu" onClick={() => setMobileMenu(!mobileMenu)}>
            <Menu />
          </button>

          <div>
            <span>KLUB</span>
            <strong>{club.name}</strong>
          </div>

          <div className="sp-user">
            <UserRound size={18} />
            <span>{session.user.email}</span>
          </div>
        </header>

        <section className="sp-content">
          {message && (
            <div className="sp-message">
              {message}
              <button onClick={() => setMessage('')}>
                <X size={16} />
              </button>
            </div>
          )}

          {page === 'Prehľad' && (
            <>
              <div className="sp-page-title">
                <div>
                  <span className="sp-kicker">KLUBOVÝ SYSTÉM</span>
                  <h1>Prehľad</h1>
                  <p>Vitaj v platforme Šípky Pro.</p>
                </div>
              </div>

              <div className="sp-overview-grid">
                <div className="sp-overview-card">
                  <Users />
                  <span>Hráči</span>
                  <strong>{players.length}</strong>
                </div>
                <div className="sp-overview-card">
                  <Trophy />
                  <span>Turnaje</span>
                  <strong>{tournaments.length}</strong>
                </div>
                <div className="sp-overview-card">
                  <Target />
                  <span>Prebiehajúce turnaje</span>
                  <strong>{tournaments.filter(t => t.status === 'ongoing').length}</strong>
                </div>
              </div>

              <div className="sp-panel">
                <h2>Posledné turnaje</h2>
                {tournaments.slice(0, 5).map(t => (
                  <div className="sp-list-row" key={t.id}>
                    <strong>{t.name}</strong>
                    <span>{statusLabel(t.status)}</span>
                  </div>
                ))}
                {!tournaments.length && <p className="sp-empty">Zatiaľ tu nie sú žiadne turnaje.</p>}
              </div>
            </>
          )}

          {page === 'Hráči' && (
            <>
              <div className="sp-page-title">
                <div>
                  <span className="sp-kicker">KLUBOVÁ EVIDENCIA</span>
                  <h1>Hráči</h1>
                  <p>Správa hráčov klubu {club.name}.</p>
                </div>
              </div>

              {canManagePlayers && (
                <form className="sp-add-form" onSubmit={addPlayer}>
                  <input
                    placeholder="Meno hráča"
                    value={playerName}
                    onChange={e => setPlayerName(e.target.value)}
                    required
                  />
                  <input
                    placeholder="Prezývka (nepovinné)"
                    value={playerNickname}
                    onChange={e => setPlayerNickname(e.target.value)}
                  />
                  <input
                    type="email"
                    placeholder="E-mail účtu Šípky Pro (nepovinné)"
                    value={playerEmail}
                    onChange={e => setPlayerEmail(e.target.value)}
                  />
                  <button className="sp-primary">
                    <Plus size={17} /> Pridať hráča
                  </button>
                </form>
              )}

              <div className="sp-toolbar">
                <div className="sp-search">
                  <Search size={17} />
                  <input
                    placeholder="Hľadať hráča…"
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                  />
                </div>
                <span>{filteredPlayers.length} hráčov</span>
              </div>

              <div className="sp-panel">
                {filteredPlayers.map(p => (
                  <div className="sp-player-row" key={p.id}>
                    <div className="sp-avatar">{p.name?.[0]?.toUpperCase()}</div>
                    <div className="sp-player-info">
                      <strong>{p.name}</strong>
                      <small>{p.nickname || 'Bez prezývky'}</small>
                      <small className={p.user_id ? 'sp-linked' : 'sp-unlinked'}>
                        {p.user_id ? 'Účet Šípky Pro prepojený' : 'Účet nie je prepojený'}
                      </small>
                    </div>
                    <span className={p.active ? 'sp-active' : 'sp-inactive'}>
                      {p.active ? 'Aktívny' : 'Neaktívny'}
                    </span>
                    {canManagePlayers && (
                      <div className="sp-player-actions">
                        {!p.user_id && (
                          <button
                            className="sp-outline"
                            disabled={linkingPlayer === p.id}
                            onClick={() => linkPlayerAccount(p)}
                          >
                            <UserPlus size={14} />
                            {linkingPlayer === p.id ? 'Prepájam…' : 'Prepojiť účet'}
                          </button>
                        )}
                        <button className="sp-icon-btn" onClick={() => togglePlayer(p)}>
                          {p.active ? 'Deaktivovať' : 'Aktivovať'}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
                {!filteredPlayers.length && <p className="sp-empty">Nenašli sa žiadni hráči.</p>}
              </div>
            </>
          )}

          {page === 'Turnaje' && (
            <>
              <div className="sp-page-title sp-tournament-title">
                <div>
                  <span className="sp-kicker">ŠÍPKY PRO / SÚŤAŽE</span>
                  <h1>Turnaje</h1>
                  <p>Prehľad, registrácia a správa klubových turnajov.</p>
                </div>
                {canManageTournaments && (
                  <button className="sp-primary" onClick={openNewTournament}>
                    <Plus size={18} /> Nový turnaj
                  </button>
                )}
              </div>

              <div className="sp-tournament-stats">
                {tournamentStats.map(item => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      onClick={() => setTournamentFilter(item.id)}
                      className={`sp-stat ${item.color} ${tournamentFilter === item.id ? 'active' : ''}`}
                    >
                      <Icon size={21} />
                      <strong>{item.count}</strong>
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="sp-toolbar">
                <div className="sp-search">
                  <Search size={17} />
                  <input
                    placeholder="Hľadať turnaj…"
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                  />
                </div>
                <span>{filteredTournaments.length} turnajov</span>
              </div>

              {canManageTournaments && (
                <div id="sp-tournament-management" className="sp-panel sp-structure-panel">
                  <div className="sp-structure-heading">
                    <div>
                      <span className="sp-kicker">RIADENIE SÚŤAŽE</span>
                      <h2>Riadenie turnaja</h2>
                      <p>Spravuj prihlásených hráčov a nastavenia súťaže. Archivácia a odstránenie zo zoznamu nemenia výsledky ani štatistiky hráčov.</p>
                    </div>
                    <select value={managingTournamentId || ''} onChange={e => {
                      const selected = tournaments.find(t => t.id === e.target.value);
                      if (selected) openTournamentStructure(selected);
                      else { setManagingTournamentId(null); setTournamentGroups([]); setTournamentMatches([]); }
                    }}>
                      <option value="">Vyber turnaj</option>
                      {tournaments.filter(t => (t.settings?.list_state || 'active') !== 'removed').map(t => (
                        <option key={t.id} value={t.id}>{t.name}{t.settings?.list_state === 'archived' ? ' (archív)' : ''}</option>
                      ))}
                    </select>
                    {!tournaments.length && (
                      <p className="sp-empty-small">Zatiaľ nemáš vytvorený žiadny turnaj.</p>
                    )}
                  </div>
                  {managedTournament && (
                    <>
                      {managedTournament.settings?.registration_closed !== true ? (
                        <div className="sp-structure-controls">
                          <div className="sp-structure-meta" style={{ gridColumn: '1 / -1' }}>
                            Prihlásení hráči: <strong>{getTournamentRegistrations(managedTournament.id).length}</strong>.
                            Po uzavretí prihlasovania vyberieš formát: každý s každým, liga, skupiny, skupiny + playoff, priamy pavúk alebo vlastný kombinovaný systém.
                          </div>
                          <button
                            className="sp-primary"
                            disabled={structureBusy || structureLoading}
                            onClick={() => closeRegistrationAndPrepareFormat(managedTournament)}
                          >
                            Uzavrieť prihlasovanie a nastaviť formát
                          </button>
                        </div>
                      ) : (
                      <>
                      <div className="sp-structure-controls">
                        <label>Herné pravidlá
                          <select value={managedTournament.settings?.game_rule || 'double_out'} onChange={e => {
                            const value = e.target.value;
                            setTournaments(current => current.map(item => item.id === managedTournament.id ? { ...item, settings: { ...(item.settings || {}), game_rule: value } } : item));
                          }}>
                            <option value="double_out">Double Out</option>
                            <option value="single_out">Single Out</option>
                            <option value="master_out">Master Out</option>
                          </select>
                        </label>
                        <label>Legov na zápas
                          <input type="number" min="1" max="99" value={managedTournament.settings?.legs_per_match ?? 3}
                            onChange={e => setTournaments(current => current.map(item => item.id === managedTournament.id ? { ...item, settings: { ...(item.settings || {}), legs_per_match: Number(e.target.value) } } : item))} />
                        </label>
                        <label>Setov na zápas
                          <input type="number" min="1" max="99" value={managedTournament.settings?.sets_per_match ?? 1}
                            onChange={e => setTournaments(current => current.map(item => item.id === managedTournament.id ? { ...item, settings: { ...(item.settings || {}), sets_per_match: Number(e.target.value) } } : item))} />
                        </label>
                        <label>Počet terčov
                          <input type="number" min="1" max="64" value={managedTournament.board_count || 1}
                            onChange={e => setTournaments(current => current.map(item => item.id === managedTournament.id ? { ...item, board_count: Number(e.target.value) } : item))} />
                        </label>
                        <button className="sp-primary" disabled={structureBusy || !!tournamentGroups.length || !!tournamentMatches.length} onClick={async () => {
                          const current = tournaments.find(item => item.id === managedTournament.id) || managedTournament;
                          const { error } = await supabase.from('tournaments').update({
                            settings: current.settings,
                            board_count: Number(current.board_count || 1),
                          }).eq('id', current.id);
                          if (error) setMessage('Nastavenia súťaže sa nepodarilo uložiť: ' + error.message);
                          else setMessage('Herné pravidlá, legy, sety a počet terčov boli uložené.');
                        }}>Uložiť nastavenia súťaže</button>
                      </div>
                      <div className="sp-structure-controls">
                        <label>Systém súťaže
                          <select
                            value={managedTournament.format || 'groups_playoff'}
                            disabled={!!tournamentGroups.length || !!tournamentMatches.length}
                            onChange={async e => {
                              const format = e.target.value;
                              const settings = {
                                ...(managedTournament.settings || {}),
                                playoff_enabled: ['groups_playoff', 'custom'].includes(format),
                                group_count: format === 'round_robin' || format === 'league' ? 1 : (Number(groupCount) || 2),
                                competition_format_selected: true,
                              };
                              const { data: updatedTournament, error } = await supabase
                                .from('tournaments')
                                .update({ format, settings })
                                .eq('id', managedTournament.id)
                                .select('id, format, settings')
                                .single();
                              if (error) setMessage('Systém súťaže sa nepodarilo uložiť: ' + error.message);
                              else if (!updatedTournament?.id) {
                                setMessage('Databáza nepotvrdila uloženie formátu. Skontroluj UPDATE RLS pravidlo tabuľky tournaments.');
                              } else {
                                setTournaments(current => current.map(item => item.id === managedTournament.id ? { ...item, format: updatedTournament.format, settings: updatedTournament.settings } : item));
                                setMessage('Systém súťaže bol uložený.');
                              }
                            }}
                          >
                            <option value="groups_playoff">Skupiny + playoff</option>
                            <option value="double_elimination">Dvojité vyraďovanie</option>
                            <option value="swiss">Švajčiarsky systém</option>
                            <option value="groups_final">Skupiny + finálová skupina</option>
                            <option value="consolation">Vyraďovanie s opravnou vetvou</option>
                            <option value="groups">Skupiny bez playoff</option>
                            <option value="round_robin">Každý s každým (jedna skupina)</option>
                            <option value="league">Liga – každý s každým</option>
                            <option value="single_elimination">Priamy vyraďovací pavúk</option>
                            <option value="custom">Vlastný kombinovaný systém (skupiny + playoff)</option>
                          </select>
                        </label>
                      </div>
                      {managedTournament.format !== 'single_elimination' && (
                      <div className="sp-structure-controls">
                        <label>Počet skupín (1 = každý s každým)
                          <input type="number" min="1" max="32" value={groupCount} onChange={e => setGroupCount(e.target.value)} disabled={!!tournamentGroups.length} />
                        </label>
                        <label>Postupujúcich z každej skupiny
                          <input type="number" min="1" max="64" placeholder="Zadaj počet" value={qualifiersPerGroup} onChange={e => setQualifiersPerGroup(e.target.value)} />
                        </label>
                        <div className="sp-structure-meta">Terče: <strong>{managedTournament.board_count || 1}</strong> · Prihlásení: <strong>{getTournamentRegistrations(managedTournament.id).length}</strong></div>
                        <p className="sp-form-notice" style={{ gridColumn: '1 / -1' }}>Ak počet postupujúcich nebude 2, 4, 8, 16 alebo 32, systém automaticky doplní voľné postupy do najbližšieho väčšieho pavúka. Voľný postup získajú najvyššie nasadení hráči.</p>
                      </div>
                      )}
                      {['double_elimination', 'swiss', 'groups_final', 'consolation'].includes(managedTournament.format) && (
                        <p className="sp-form-notice">Tento systém je možné vybrať a uložiť, ale automatické rozlosovanie preň ešte nie je implementované. Zatiaľ nevytváraj zápasy týmto systémom.</p>
                      )}
                      <div className="sp-structure-actions">
                        {managedTournament.format === 'single_elimination' ? (
                          <button className="sp-primary" disabled={structureBusy || structureLoading} onClick={() => generateDirectKnockout(managedTournament)}>
                            {structureBusy ? 'Spracúvam…' : 'Spárovať / vytvoriť pavúk'}
                          </button>
                        ) : (
                          <button className="sp-primary" disabled={structureBusy || structureLoading} onClick={() => generateTournamentGroups(managedTournament)}>
                            {structureBusy ? 'Spracúvam…' : '1. Spárovať / rozlosovať skupiny'}
                          </button>
                        )}
                        {managedTournament.format !== 'single_elimination' && (
                        <button className="sp-outline" disabled={structureBusy || structureLoading || !tournamentGroups.length || !!tournamentMatches.some(m => m.group_id)} onClick={() => generateGroupMatches(managedTournament)}>
                          2. Vytvoriť zápasy skupín
                        </button>
                        )}
                        <button className="sp-outline" disabled={structureBusy || structureLoading || managedTournament.format === 'groups' || managedTournament.settings?.playoff_enabled === false || !tournamentMatches.some(m => m.group_id)} onClick={() => generatePlayoff(managedTournament)}>
                          3. Vytvoriť playoff
                        </button>
                        <button className="sp-outline" disabled={structureBusy || structureLoading || !tournamentMatches.some(m => !m.group_id)} onClick={() => advancePlayoff(managedTournament)}>
                          Aktualizovať postup v pavúku
                        </button>
                        <button
                          className="sp-primary"
                          disabled={structureBusy || structureLoading || !tournamentMatches.length || managedTournament.status === 'ongoing' || !tournamentMatches.some(m => m.player1_id && m.player2_id && !['completed', 'finished'].includes(String(m.status || '').toLowerCase()))}
                          onClick={() => launchTournament(managedTournament)}
                        >
                          {managedTournament.status === 'ongoing' ? 'Turnaj je spustený' : 'SPUSTIŤ TURNAJ'}
                        </button>
                      </div>
                      <p className="sp-form-notice">Po vytvorení zápasov klikni na <strong>SPUSTIŤ TURNAJ</strong>. Potom pri konkrétnom zápase stlač <strong>Spustiť</strong> – otvorí sa živé počítadlo 501. Toto môžeš urobiť priamo na tablete.</p>
                      {structureLoading ? <p className="sp-empty">Načítavam štruktúru turnaja…</p> : (
                        <>
                          {tournamentGroups.map(group => {
                            const table = calculateGroupStandings(managedTournament, group);
                            const groupMatches = tournamentMatches.filter(m => m.group_id === group.id);
                            return (
                              <div className="sp-group-block" key={group.id}>
                                <div className="sp-group-title"><h3>{group.name}</h3><span>{groupMatches.length} zápasov</span></div>
                                <div className="sp-table-wrap"><table className="sp-standings-table">
                                  <thead><tr><th>#</th><th>Hráč</th><th>Z</th><th>V</th><th>P</th><th>Legy</th><th>Body</th></tr></thead>
                                  <tbody>{table.map((row, index) => <tr key={row.playerId} className={index < Number(qualifiersPerGroup) ? 'qualifies' : ''}>
                                    <td>{index + 1}</td><td>{row.name}</td><td>{row.played}</td><td>{row.wins}</td><td>{row.losses}</td><td>{row.legsFor}:{row.legsAgainst}</td><td><strong>{row.points}</strong></td>
                                  </tr>)}</tbody>
                                </table></div>
                                <div className="sp-group-matches">
                                  {groupMatches.map(match => {
                                    const p1 = players.find(p => p.id === match.player1_id)?.name || 'Hráč 1';
                                    const p2 = players.find(p => p.id === match.player2_id)?.name || 'Hráč 2';
                                    return <div className="sp-fixture" key={match.id}><span>{match.schedule_wave ? `Vlna ${match.schedule_wave}` : `Kolo ${match.round_number}`} · Terč {match.board_number || '—'}</span><strong>{p1} – {p2}</strong><b>{match.score1 ?? 0}:{match.score2 ?? 0}</b><small>{match.status || 'planned'}</small>{canManageTournaments && <button className="sp-outline sp-fixture-action" disabled={!match.player1_id || !match.player2_id || ['completed','finished'].includes(String(match.status).toLowerCase())} onClick={() => startScheduledMatch(match)}>Spustiť</button>}</div>;
                                  })}
                                </div>
                              </div>
                            );
                          })}
                          {tournamentMatches.some(m => !m.group_id) && (
                            <div className="sp-group-block">
                              <div className="sp-group-title"><h3>Playoff pavúk</h3><span>{tournamentMatches.filter(m => !m.group_id).length} pozícií</span></div>
                              {[...new Set(tournamentMatches.filter(m => !m.group_id).map(m => Number(m.round_number)))].sort((a,b)=>a-b).map(round => (
                                <div className="sp-playoff-round" key={round}><strong>{round === Math.max(...tournamentMatches.filter(m => !m.group_id).map(m => Number(m.round_number))) ? 'Finále / posledné kolo' : `Kolo ${round}`}</strong>
                                  {tournamentMatches.filter(m => !m.group_id && Number(m.round_number) === round).map(match => <div className="sp-fixture" key={match.id}><span>Zápas {match.match_number}</span><strong>{players.find(p => p.id === match.player1_id)?.name || 'Čaká na postup'} – {players.find(p => p.id === match.player2_id)?.name || 'Čaká na postup'}</strong><b>{match.score1 ?? 0}:{match.score2 ?? 0}</b><small>{match.winner_id ? 'Ukončený' : 'Pripravený'}</small>{canManageTournaments && <button className="sp-outline sp-fixture-action" disabled={!match.player1_id || !match.player2_id || !!match.winner_id} onClick={() => startScheduledMatch(match)}>Spustiť</button>}</div>)}
                                </div>
                              ))}
                            </div>
                          )}
                        </>
                      )}
                      </>
                      )}
                    </>
                  )}
                </div>
              )}

              <div className="sp-tournament-list">
                {filteredTournaments.map(t => {
                  const confirmed = getTournamentRegistrations(t.id);
                  const waiting = getTournamentWaitlist(t.id);
                  const myRegistration = getMyRegistration(t.id);
                  const linkedPlayer = players.find(
                    p => p.user_id === session.user.id && p.active
                  );
                  const full = t.max_players != null && confirmed.length >= Number(t.max_players);
                  const isOpen = t.status === 'planned';
                  const isBusy = registrationBusy === t.id;

                  return (
                    <article className="sp-tournament-card" key={t.id}>
                      <div className="sp-tournament-card-top">
                        <span className={`sp-status ${t.status}`}>{statusLabel(t.status)}</span>
                        <span className="sp-game">{t.game_type || '501'}</span>
                      </div>

                      <h2>{t.name}</h2>
                      <p className="sp-format">{t.settings?.setup_locked === true ? 'Formát sa určí po uzavretí prihlasovania' : formatLabel(t.format)}</p>

                      <div className="sp-tournament-meta">
                        <span><CalendarDays size={15} /> {t.event_date || 'Dátum neurčený'} {t.start_time?.slice(0, 5) || ''}</span>
                        <span><MapPin size={15} /> {t.location || 'Miesto neurčené'}</span>
                        <span><Users size={15} /> {t.max_players || 'Bez limitu'} hráčov</span>
                        <span><Target size={15} /> {t.board_count} terčov</span>
                      </div>

                      <div className="sp-registration-summary">
                        <div>
                          <strong>{confirmed.length}</strong>
                          <span>Prihlásení</span>
                        </div>
                        <div>
                          <strong>{waiting.length}</strong>
                          <span>Čakacia listina</span>
                        </div>
                        <div>
                          <strong>
                            {t.max_players == null
                              ? '∞'
                              : Math.max(0, Number(t.max_players) - confirmed.length)}
                          </strong>
                          <span>Voľné miesta</span>
                        </div>
                      </div>

                      {(t.registration_opens_at || t.registration_closes_at) && (
                        <div className="sp-registration-dates">
                          <Clock size={14} />
                          <span>
                            Registrácia:
                            {' '}
                            {t.registration_opens_at
                              ? new Date(t.registration_opens_at).toLocaleString('sk-SK')
                              : 'hneď'}
                            {' – '}
                            {t.registration_closes_at
                              ? new Date(t.registration_closes_at).toLocaleString('sk-SK')
                              : 'bez termínu ukončenia'}
                          </span>
                        </div>
                      )}

                      <div className="sp-tournament-card-bottom">
                        <span>Štartovné: <strong>{Number(t.entry_fee || 0).toFixed(2)} €</strong></span>
                        {canManageTournaments && (
                          <div className="sp-card-admin-actions">
                            <button type="button" className="sp-outline" onClick={() => handleManageTournament(t)}>
                              <Settings size={15} /> Spravovať
                            </button>
                            <button className="sp-outline" onClick={() => openEditTournament(t)}>
                              <Pencil size={15} /> Upraviť
                            </button>
                            {(t.settings?.list_state || 'active') === 'archived' ? (
                              <button className="sp-outline" onClick={() => setTournamentListState(t, 'active')}>Obnoviť</button>
                            ) : (t.settings?.list_state || 'active') === 'removed' ? (
                              <button className="sp-outline" onClick={() => setTournamentListState(t, 'active')}>Obnoviť</button>
                            ) : (
                              <>
                                <button className="sp-outline" onClick={() => setTournamentListState(t, 'archived')}>Archivovať</button>
                                <button className="sp-outline" onClick={() => setTournamentListState(t, 'removed')}>Odstrániť</button>
                              </>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="sp-registration-actions">
                        {!myRegistration && isOpen && (
                          <button
                            className="sp-primary sp-register-button"
                            disabled={isBusy || !linkedPlayer}
                            onClick={() => registerForTournament(t)}
                          >
                            <UserPlus size={17} />
                            {isBusy
                              ? 'Spracúvam…'
                              : !linkedPlayer
                                ? 'Najskôr prepoj hráčsky účet'
                                : full
                                  ? 'Prihlásiť sa na čakaciu listinu'
                                  : 'Prihlásiť sa na turnaj'}
                          </button>
                        )}

                        {myRegistration && (
                          <div className="sp-my-registration">
                            <span className={myRegistration.status === 'waitlist' ? 'sp-waiting-badge' : 'sp-registered-badge'}>
                              {myRegistration.status === 'waitlist'
                                ? 'Si na čakacej listine'
                                : 'Si prihlásený na turnaj'}
                            </span>
                            <button
                              className="sp-outline"
                              disabled={isBusy}
                              onClick={() => cancelTournamentRegistration(t)}
                            >
                              <UserMinus size={15} />
                              {isBusy ? 'Spracúvam…' : 'Odhlásiť sa'}
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="sp-registered-list">
                        <details>
                          <summary>
                            <Users size={15} />
                            Prihlásení hráči ({confirmed.length})
                          </summary>
                          {confirmed.length ? (
                            <ol>
                              {confirmed.map((r, index) => (
                                <li key={r.id}>
                                  <span>{index + 1}. {r.players?.name || 'Hráč'}</span>
                                  {r.players?.nickname && <small>{r.players.nickname}</small>}
                                </li>
                              ))}
                            </ol>
                          ) : (
                            <p className="sp-empty-small">Zatiaľ nie je prihlásený žiadny hráč.</p>
                          )}
                        </details>

                        {waiting.length > 0 && (
                          <details>
                            <summary>
                              <Clock size={15} />
                              Čakacia listina ({waiting.length})
                            </summary>
                            <ol>
                              {waiting.map((r, index) => (
                                <li key={r.id}>
                                  <span>{index + 1}. {r.players?.name || 'Hráč'}</span>
                                  {r.players?.nickname && <small>{r.players.nickname}</small>}
                                </li>
                              ))}
                            </ol>
                          </details>
                        )}
                      </div>
                    </article>
                  );
                })}

                {!filteredTournaments.length && (
                  <div className="sp-empty-panel">V tejto kategórii zatiaľ nie sú žiadne turnaje.</div>
                )}
              </div>


            </>
          )}

          {page === 'Zápasy' && (
            <>
              {!matchStarted ? (
                <>
                  <div className="sp-page-title">
                    <div>
                      <span className="sp-kicker">ŠÍPKY PRO / SÚŤAŽE</span>
                      <h1>Zápasy</h1>
                      <p>Príprava a živé skórovanie zápasov.</p>
                    </div>
                  </div>

                  <div className="sp-panel">
                    <h2>Nový živý zápas – 501 Double Out</h2>

                    <div className="sp-form-grid">
                      <label>
                        Prvý hráč
                        <select value={matchPlayer1} onChange={e => setMatchPlayer1(e.target.value)}>
                          <option value="">Vyber hráča</option>
                          {activePlayers.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                        </select>
                      </label>

                      <label>
                        Druhý hráč
                        <select value={matchPlayer2} onChange={e => setMatchPlayer2(e.target.value)}>
                          <option value="">Vyber hráča</option>
                          {activePlayers.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                        </select>
                      </label>
                    </div>

                    <button
                      className="sp-primary"
                      style={{ marginTop: 20 }}
                      disabled={startingMatch || !matchPlayer1 || !matchPlayer2 || matchPlayer1 === matchPlayer2}
                      onClick={startLiveMatch}
                    >
                      <Target size={18} />
                      {startingMatch ? 'Vytváram zápas…' : 'Vytvoriť a spustiť zápas'}
                    </button>

                    {activePlayers.length < 2 && (
                      <p className="sp-empty">Na spustenie zápasu potrebuješ aspoň dvoch aktívnych hráčov.</p>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <button className="sp-outline" style={{ marginBottom: 15 }} onClick={leaveLiveMatch}>
                    ← Späť na zápasy
                  </button>

                  <div className="sp-public-link">
                    <div>
                      <strong>Verejný odkaz pre divákov</strong>
                      <p>Pošli tento odkaz ľuďom, ktorí chcú sledovať zápas online.</p>
                      {publicMatchUrl ? (
                        <input readOnly value={publicMatchUrl} onFocus={e => e.target.select()} />
                      ) : (
                        <p className="sp-error">
                          {publicLinkLoading ? 'Vytváram verejný odkaz…' : publicLinkError || 'Verejný odkaz zatiaľ nie je vytvorený.'}
                        </p>
                      )}
                    </div>

                    <div className="sp-link-actions">
                      {publicMatchUrl ? (
                        <>
                          <button className="sp-primary" onClick={copyPublicLink}>
                            <Copy size={16} /> Kopírovať odkaz
                          </button>
                          <a className="sp-outline" href={publicMatchUrl} target="_blank" rel="noreferrer">
                            <ExternalLink size={16} /> Otvoriť
                          </a>
                        </>
                      ) : (
                        <button className="sp-primary" disabled={publicLinkLoading || !liveMatchId} onClick={() => createPublicLink(liveMatchId)}>
                          {publicLinkLoading ? 'Vytváram…' : 'Vytvoriť odkaz'}
                        </button>
                      )}
                    </div>
                  </div>

                  <LiveScore
                    matchId={liveMatchId}
                    player1={players.find(p => p.id === matchPlayer1)?.name || 'Hráč 1'}
                    player2={players.find(p => p.id === matchPlayer2)?.name || 'Hráč 2'}
                    onFinish={async result => {
                      setMessage(`Výsledok zápasu: ${result.legs[0]} : ${result.legs[1]}.`);
                      setMatchStarted(false);
                      setPage(managingTournamentId ? 'Turnaje' : 'Zápasy');

                      // Zistíme, či ukončený zápas patrí do skupín alebo do playoff.
                      const { data: finishedMatch, error: finishedMatchError } = await supabase
                        .from('matches')
                        .select('id, tournament_id, group_id')
                        .eq('id', liveMatchId)
                        .maybeSingle();

                      if (finishedMatchError) {
                        setMessage(`Výsledok bol uložený, ale turnaj sa nepodarilo obnoviť: ${finishedMatchError.message}`);
                        return;
                      }

                      if (finishedMatch?.tournament_id) {
                        const tournament = tournaments.find(t => t.id === finishedMatch.tournament_id);
                        const { data: freshMatches, error: matchesError } = await supabase
                          .from('matches')
                          .select('*')
                          .eq('tournament_id', finishedMatch.tournament_id)
                          .order('round_number')
                          .order('match_number');

                        if (matchesError) {
                          setMessage(`Výsledok bol uložený, ale zápasy turnaja sa nepodarilo obnoviť: ${matchesError.message}`);
                          return;
                        }

                        setTournamentMatches(freshMatches || []);
                        if (tournament) {
                          if (!finishedMatch.group_id) {
                            await advancePlayoff(tournament, freshMatches || []);
                          } else if (managingTournamentId === tournament.id) {
                            await openTournamentStructure(tournament);
                          }
                        }
                      } else if (managingTournamentId) {
                        const tournament = tournaments.find(t => t.id === managingTournamentId);
                        if (tournament) await openTournamentStructure(tournament);
                      }
                    }}
                  />
                </>
              )}
            </>
          )}

          {page === 'Tréningy' && (
            <Training
              supabase={supabase}
              club={club}
              players={activePlayers}
              role={role}
              userId={session.user.id}
            />
          )}

          {page === 'Kalendár' && (
            <Calendar
              supabase={supabase}
              club={club}
              role={role}
              userId={session.user.id}
            />
          )}

          {page === 'Štatistiky' && (
            <Statistics clubId={club?.id} players={players} role={role} />
          )}

          {page === 'Členovia klubu' && (
            <Members
              supabase={supabase}
              club={club}
              role={role}
              userId={session.user.id}
            />
          )}

          {page === 'Nastavenia' && (
            <div className="sp-page-title">
              <div>
                <span className="sp-kicker">ŠÍPKY PRO</span>
                <h1>Nastavenia</h1>
                <p>Nastavenia klubu budú doplnené v ďalšej fáze vývoja.</p>
              </div>
            </div>
          )}
        </section>
      </main>

      {showTournamentForm && canManageTournaments && (
        <div className="sp-modal-backdrop" onClick={() => setShowTournamentForm(false)}>
          <form className="sp-modal" onSubmit={saveTournament} onClick={e => e.stopPropagation()}>
            <div className="sp-modal-head">
              <div>
                <span className="sp-kicker">SPRÁVA SÚŤAŽÍ</span>
                <h2>{editingTournament ? 'Upraviť turnaj' : 'Nový turnaj'}</h2>
              </div>
              <button type="button" className="sp-icon-btn" onClick={() => setShowTournamentForm(false)}>
                <X />
              </button>
            </div>

            <label>
              Názov turnaja
              <input
                value={tournamentForm.name}
                onChange={e => setTournamentForm({ ...tournamentForm, name: e.target.value })}
                required
              />
            </label>

            <div className="sp-form-grid">
              <label>
                Typ hry
                <select value={tournamentForm.game_type} onChange={e => setTournamentForm({ ...tournamentForm, game_type: e.target.value })}>
                  <option value="501">501</option>
                  <option value="301">301</option>
                  <option value="701">701</option>
                  <option value="Cricket">Cricket</option>
                </select>
              </label>

              <div className="sp-form-notice" style={{ gridColumn: '1 / -1', padding: '14px 16px', border: '1px solid rgba(212,175,92,.35)', borderRadius: '12px', background: 'rgba(212,175,92,.07)' }}>
                <strong>Formát turnaja sa určí po ukončení prihlasovania</strong>
                <p style={{ margin: '6px 0 0', opacity: .8 }}>
                  Najskôr vytvor turnaj a nechaj hráčov prihlásiť sa. Keď bude registrácia uzavretá, podľa skutočného počtu hráčov vyberieš systém hry, počet skupín a počet postupujúcich.
                </p>
              </div>

              <label style={{ gridColumn: '1 / -1' }}>
                Predbežný systém turnaja (iba informačne)
                <select
                  value={tournamentForm.settings?.preliminary_format || tournamentForm.format || 'groups_playoff'}
                  onChange={e => setTournamentForm({
                    ...tournamentForm,
                    format: e.target.value,
                    settings: { ...emptyTournament.settings, ...(tournamentForm.settings || {}), preliminary_format: e.target.value }
                  })}
                >
                  <option value="single_elimination">Priame vyraďovanie (KO)</option>
                  <option value="double_elimination">Dvojité vyraďovanie</option>
                  <option value="round_robin">Skupinový systém – každý s každým</option>
                  <option value="groups_playoff">Skupiny + playoff</option>
                  <option value="league">Ligový systém – jedna spoločná tabuľka</option>
                  <option value="swiss">Švajčiarsky systém</option>
                  <option value="groups_final">Skupiny + finálová skupina</option>
                  <option value="consolation">Vyraďovanie s opravnou vetvou</option>
                  <option value="custom">Vlastný systém</option>
                </select>
                <small style={{ opacity: .75 }}>Ide len o predbežnú informáciu pre hráčov. Organizátor systém definitívne potvrdí po uzavretí registrácie.</small>
              </label>
              <label>
                Stav
                <select value={tournamentForm.status} onChange={e => setTournamentForm({ ...tournamentForm, status: e.target.value })}>
                  <option value="planned">Pripravovaný</option>
                  <option value="ongoing">Prebieha</option>
                  <option value="completed">Ukončený</option>
                  <option value="cancelled">Zrušený</option>
                </select>
              </label>

              <label>
                Dátum turnaja
                <input type="date" value={tournamentForm.event_date} onChange={e => setTournamentForm({ ...tournamentForm, event_date: e.target.value })} />
              </label>

              <label>
                Čas začiatku
                <input type="time" value={tournamentForm.start_time} onChange={e => setTournamentForm({ ...tournamentForm, start_time: e.target.value })} />
              </label>

              <label>
                Počet hráčov
                <input type="number" min="2" value={tournamentForm.max_players} onChange={e => setTournamentForm({ ...tournamentForm, max_players: e.target.value })} />
              </label>

              <label>
                Štartovné (€)
                <input type="number" min="0" step="0.01" value={tournamentForm.entry_fee} onChange={e => setTournamentForm({ ...tournamentForm, entry_fee: e.target.value })} />
              </label>

            </div>

            <div className="sp-registration-form">
              <h3>Registrácia hráčov</h3>
              <p>Nastav, odkedy a dokedy sa môžu hráči prihlasovať.</p>

              <label>
                Začiatok registrácie
                <input
                  type="datetime-local"
                  value={tournamentForm.registration_opens_at}
                  onChange={e => setTournamentForm({
                    ...tournamentForm,
                    registration_opens_at: e.target.value,
                  })}
                />
              </label>

              <label>
                Koniec registrácie
                <input
                  type="datetime-local"
                  value={tournamentForm.registration_closes_at}
                  onChange={e => setTournamentForm({
                    ...tournamentForm,
                    registration_closes_at: e.target.value,
                  })}
                />
              </label>
            </div>

            <label>
              Miesto konania
              <input value={tournamentForm.location} onChange={e => setTournamentForm({ ...tournamentForm, location: e.target.value })} />
            </label>

            <div className="sp-modal-actions">
              <button type="button" className="sp-outline" onClick={() => setShowTournamentForm(false)}>
                Zrušiť
              </button>
              <button className="sp-primary" disabled={busy}>
                {busy ? 'Ukladám…' : 'Uložiť turnaj'}
              </button>
            </div>
          </form>
        </div>
      )}

      <style>{`
        :root {
          --navy:#0b1425;
          --panel:#111f35;
          --panel2:#172944;
          --gold:#d9b45c;
          --gold2:#f1d58d;
          --white:#f5f7fb;
          --muted:#9eacc1;
          --line:rgba(255,255,255,.09);
        }

        * { box-sizing:border-box; }
        body {
          margin:0;
          background:var(--navy);
          color:var(--white);
          font-family:Inter,system-ui,-apple-system,sans-serif;
        }
        button,input,select { font:inherit; }
        button { cursor:pointer; }

        .sp-app {
          min-height:100vh;
          background:radial-gradient(ellipse at 75% 0%,#172944 0%,#0b1425 48%);
          display:flex;
        }
        .sp-sidebar {
          width:245px;
          flex-shrink:0;
          background:#0a1221;
          border-right:1px solid var(--line);
          padding:25px 16px;
          display:flex;
          flex-direction:column;
          min-height:100vh;
        }
        .sp-brand {
          display:flex;
          align-items:center;
          gap:12px;
          padding:0 8px 27px;
          border-bottom:1px solid var(--line);
        }
        .sp-brand-mark {
          width:43px;
          height:43px;
          border-radius:13px;
          background:linear-gradient(135deg,#f1d58d,#b78935);
          color:#101a2c;
          display:grid;
          place-items:center;
          font-weight:950;
        }
        .sp-brand strong { display:block; font-size:17px; letter-spacing:1px; }
        .sp-brand strong span { color:var(--gold); }
        .sp-brand small { font-size:9px; letter-spacing:2px; color:var(--muted); }
        .sp-club {
          margin:25px 7px 20px;
          padding:13px;
          background:#111f35;
          border:1px solid var(--line);
          border-radius:12px;
        }
        .sp-club span {
          display:block;
          font-size:9px;
          letter-spacing:1.5px;
          color:var(--muted);
          margin-bottom:7px;
        }
        .sp-club strong { color:var(--gold2); }
        .sp-sidebar nav { display:grid; gap:6px; }
        .sp-sidebar nav button,.sp-sidebar-bottom button {
          border:0;
          background:transparent;
          color:#aebbd0;
          display:flex;
          align-items:center;
          gap:12px;
          padding:12px;
          border-radius:10px;
          text-align:left;
        }
        .sp-sidebar nav button.selected {
          background:linear-gradient(100deg,rgba(217,180,92,.2),rgba(217,180,92,.04));
          color:var(--gold2);
          border:1px solid rgba(217,180,92,.25);
        }
        .sp-sidebar nav button:hover,.sp-sidebar-bottom button:hover {
          background:#172944;
          color:white;
        }
        .sp-sidebar-bottom {
          margin-top:auto;
          border-top:1px solid var(--line);
          padding-top:18px;
        }
        .sp-role {
          display:inline-block;
          color:var(--gold);
          font-size:10px;
          letter-spacing:1px;
          padding:6px 9px;
          border:1px solid rgba(217,180,92,.25);
          border-radius:7px;
          margin:0 0 10px 8px;
        }
        .sp-main { min-width:0; flex:1; }
        .sp-topbar {
          height:75px;
          border-bottom:1px solid var(--line);
          display:flex;
          align-items:center;
          justify-content:space-between;
          padding:0 34px;
          background:rgba(10,18,33,.7);
        }
        .sp-topbar>div:first-of-type span {
          display:block;
          color:var(--muted);
          font-size:9px;
          letter-spacing:1.5px;
        }
        .sp-topbar>div:first-of-type strong { color:var(--gold2); }
        .sp-user {
          display:flex;
          align-items:center;
          gap:9px;
          color:var(--muted);
          font-size:12px;
        }
        .sp-content { padding:32px; max-width:1450px; margin:auto; }
        .sp-page-title {
          display:flex;
          align-items:center;
          justify-content:space-between;
          gap:20px;
          margin-bottom:25px;
        }
        .sp-kicker {
          font-size:10px;
          font-weight:800;
          letter-spacing:2px;
          color:var(--gold);
        }
        .sp-page-title h1 { font-size:32px; margin:7px 0; color:white; }
        .sp-page-title p { margin:0; color:var(--muted); font-size:13px; }
        .sp-primary {
          border:1px solid #f1d58d;
          background:linear-gradient(135deg,#f1d58d,#bd903c);
          color:#101a2c;
          font-weight:850;
          border-radius:11px;
          padding:12px 17px;
          display:inline-flex;
          align-items:center;
          justify-content:center;
          gap:8px;
          text-decoration:none;
        }
        .sp-primary:hover { filter:brightness(1.08); }
        .sp-primary:disabled { opacity:.6; cursor:not-allowed; }
        .sp-tournament-stats {
          display:grid;
          grid-template-columns:repeat(5,minmax(0,1fr));
          gap:13px;
          margin:20px 0 24px;
        }
        .sp-stat {
          min-height:128px;
          border:1px solid rgba(255,255,255,.09);
          border-top:3px solid var(--gold);
          border-radius:15px;
          background:linear-gradient(145deg,#172944,#101c30);
          color:white;
          padding:17px;
          display:flex;
          flex-direction:column;
          align-items:flex-start;
          justify-content:center;
          gap:8px;
          text-align:left;
          transition:.18s;
        }
        .sp-stat strong { font-size:29px; line-height:1; }
        .sp-stat span { font-size:12px; color:#c1cde0; font-weight:700; }
        .sp-stat.gold { border-top-color:#d9b45c; }
        .sp-stat.blue { border-top-color:#559be8; }
        .sp-stat.green { border-top-color:#39bd85; }
        .sp-stat.silver { border-top-color:#91a4bd; }
        .sp-stat.red { border-top-color:#e36b72; }
        .sp-stat.active {
          border-color:var(--gold);
          box-shadow:0 0 0 1px rgba(217,180,92,.25),0 9px 25px #0005;
          transform:translateY(-2px);
        }
        .sp-stat.blue svg { color:#73b5ff; }
        .sp-stat.green svg { color:#54d7a0; }
        .sp-stat.silver svg { color:#b4c4d9; }
        .sp-stat.red svg { color:#ff8188; }
        .sp-stat.gold svg { color:var(--gold2); }
        .sp-toolbar {
          display:flex;
          align-items:center;
          justify-content:space-between;
          gap:15px;
          margin:20px 0;
          color:var(--muted);
          font-size:12px;
        }
        .sp-search {
          display:flex;
          align-items:center;
          gap:9px;
          max-width:390px;
          width:100%;
          border:1px solid rgba(217,180,92,.22);
          background:#111f35;
          border-radius:10px;
          padding:0 12px;
          color:var(--gold);
        }
        .sp-search input {
          width:100%;
          border:0!important;
          background:transparent!important;
          color:white!important;
          outline:0;
          padding:12px 0!important;
        }
        .sp-tournament-list {
          display:grid;
          grid-template-columns:repeat(2,minmax(0,1fr));
          gap:15px;
        }
        .sp-tournament-card,.sp-panel {
          background:linear-gradient(145deg,#14243b,#101c30);
          border:1px solid var(--line);
          border-radius:15px;
          padding:20px;
        }
        .sp-tournament-card-top {
          display:flex;
          justify-content:space-between;
          align-items:center;
        }
        .sp-status {
          font-size:10px;
          font-weight:800;
          padding:6px 10px;
          border-radius:20px;
          background:#24354c;
          color:#cbd7e7;
        }
        .sp-status.planned { background:#193657; color:#8fc5ff; }
        .sp-status.ongoing { background:#123d32; color:#70e0b0; }
        .sp-status.completed { background:#29394a; color:#c1d0e2; }
        .sp-status.cancelled { background:#48242b; color:#ff9ca3; }
        .sp-game { font-weight:900; color:var(--gold2); font-size:13px; }
        .sp-tournament-card h2 { font-size:19px; margin:17px 0 5px; }
        .sp-format { font-size:12px; color:var(--gold); margin:0 0 17px; }
        .sp-tournament-meta {
          display:grid;
          grid-template-columns:1fr 1fr;
          gap:11px;
          color:var(--muted);
          font-size:11px;
        }
        .sp-tournament-meta span { display:flex; align-items:center; gap:7px; }
        .sp-tournament-meta svg { color:var(--gold); }
        .sp-card-admin-actions { display:flex; flex-wrap:wrap; gap:7px; justify-content:flex-end; }
        .sp-card-admin-actions .sp-outline { font-size:11px; }
        @media(max-width:760px) { .sp-card-admin-actions { justify-content:flex-start; } }
        .sp-tournament-card-bottom {
          display:flex;
          align-items:center;
          justify-content:space-between;
          border-top:1px solid var(--line);
          margin-top:18px;
          padding-top:14px;
          color:var(--muted);
          font-size:12px;
        }
        .sp-tournament-card-bottom strong { color:var(--gold2); }
        .sp-outline {
          border:1px solid rgba(217,180,92,.4);
          background:rgba(217,180,92,.07);
          color:var(--gold2);
          padding:8px 11px;
          border-radius:9px;
          display:inline-flex;
          align-items:center;
          gap:7px;
          text-decoration:none;
        }
        .sp-outline:hover { background:rgba(217,180,92,.16); }
        .sp-overview-grid {
          display:grid;
          grid-template-columns:repeat(3,1fr);
          gap:15px;
          margin-bottom:22px;
        }
        .sp-overview-card {
          background:linear-gradient(145deg,#172944,#101c30);
          border:1px solid var(--line);
          border-radius:15px;
          padding:22px;
          display:grid;
          gap:10px;
        }
        .sp-overview-card svg { color:var(--gold); }
        .sp-overview-card span { font-size:12px; color:var(--muted); }
        .sp-overview-card strong { font-size:29px; }
        .sp-panel h2 { font-size:17px; margin:0 0 15px; }
        .sp-list-row,.sp-player-row {
          display:flex;
          align-items:center;
          gap:13px;
          padding:13px 0;
          border-top:1px solid var(--line);
        }
        .sp-list-row span { margin-left:auto; color:var(--gold); font-size:12px; }
        .sp-add-form { display:flex; gap:10px; margin:20px 0; }
        .sp-add-form input { flex:1; min-width:0; }
        .sp-player-row { min-height:65px; }
        .sp-avatar {
          width:38px;
          height:38px;
          border-radius:12px;
          background:#263a55;
          color:var(--gold2);
          display:grid;
          place-items:center;
          font-weight:900;
          flex-shrink:0;
        }
        .sp-player-info { display:grid; gap:4px; flex:1; min-width:0; }
        .sp-player-info small { color:var(--muted); }
        .sp-active { color:#61dba4; font-size:11px; }
        .sp-inactive { color:#f28b91; font-size:11px; }
        .sp-linked { color:#61dba4!important; font-size:10px; }
        .sp-unlinked { color:#e7b86c!important; font-size:10px; }
        .sp-player-actions { display:flex; align-items:center; gap:5px; flex-wrap:wrap; }
        .sp-icon-btn { border:0; background:transparent; color:var(--gold2); padding:7px; }
        .sp-empty { color:var(--muted); text-align:center; padding:35px; }
        .sp-empty-panel {
          color:var(--muted);
          text-align:center;
          padding:35px;
          grid-column:1/-1;
          border:1px dashed rgba(217,180,92,.25);
          border-radius:14px;
        }
        .sp-registration-summary {
          display:grid;
          grid-template-columns:repeat(3,1fr);
          gap:8px;
          margin-top:18px;
          padding:13px 8px;
          border:1px solid var(--line);
          background:#0e1a2c;
          border-radius:12px;
        }
        .sp-registration-summary div {
          display:grid;
          gap:5px;
          text-align:center;
        }
        .sp-registration-summary strong {
          color:var(--gold2);
          font-size:22px;
        }
        .sp-registration-summary span {
          color:var(--muted);
          font-size:10px;
        }
        .sp-registration-dates {
          display:flex;
          gap:8px;
          align-items:flex-start;
          color:var(--muted);
          font-size:10px;
          line-height:1.5;
          margin-top:12px;
        }
        .sp-registration-dates svg { color:var(--gold); flex-shrink:0; }
        .sp-registration-actions { margin-top:14px; }
        .sp-register-button { width:100%; }
        .sp-my-registration {
          display:flex;
          justify-content:space-between;
          align-items:center;
          flex-wrap:wrap;
          gap:10px;
        }
        .sp-registered-badge,.sp-waiting-badge {
          display:inline-flex;
          align-items:center;
          gap:6px;
          border-radius:20px;
          padding:8px 11px;
          font-size:11px;
          font-weight:800;
        }
        .sp-registered-badge {
          color:#70e0b0;
          background:#123d32;
        }
        .sp-waiting-badge {
          color:#ffcf83;
          background:#49371c;
        }
        .sp-registered-list {
          margin-top:15px;
          border-top:1px solid var(--line);
        }
        .sp-registered-list details { padding:12px 0 0; }
        .sp-registered-list summary {
          display:flex;
          align-items:center;
          gap:8px;
          cursor:pointer;
          color:var(--gold2);
          font-size:12px;
          font-weight:750;
          list-style:none;
        }
        .sp-registered-list summary::-webkit-details-marker { display:none; }
        .sp-registered-list ol {
          padding-left:25px;
          margin:12px 0 0;
          color:#dce5f2;
          font-size:12px;
        }
        .sp-registered-list li {
          padding:7px 0;
          border-bottom:1px solid var(--line);
        }
        .sp-registered-list li small {
          display:block;
          color:var(--muted);
          margin-top:3px;
        }
        .sp-empty-small {
          color:var(--muted);
          font-size:11px;
          padding:8px 0;
        }
        .sp-registration-form {
          display:grid;
          gap:13px;
          padding:15px;
          border:1px solid rgba(217,180,92,.2);
          border-radius:12px;
          background:#0d192b;
        }
        .sp-registration-form h3 {
          margin:0;
          color:var(--gold2);
          font-size:15px;
        }
        .sp-registration-form p {
          color:var(--muted);
          font-size:11px;
          margin:-7px 0 0;
        }
        .sp-public-link {
          display:flex;
          justify-content:space-between;
          align-items:center;
          gap:18px;
          padding:18px;
          margin-bottom:20px;
          background:#111f35;
          border:1px solid rgba(217,180,92,.3);
          border-radius:14px;
        }
        .sp-public-link strong { color:var(--gold2); }
        .sp-public-link p { color:var(--muted); font-size:12px; margin:6px 0 12px; }
        .sp-public-link input { max-width:600px; color:#dce5f2; }
        .sp-link-actions { display:flex; flex-wrap:wrap; gap:9px; }
        input,select {
          width:100%;
          border:1px solid rgba(217,180,92,.24);
          background:#0d192b;
          color:white;
          border-radius:9px;
          padding:11px 12px;
          outline:none;
        }
        input:focus,select:focus { border-color:var(--gold); }
        label {
          display:grid;
          gap:7px;
          color:#c2cee0;
          font-size:12px;
          font-weight:700;
        }
        .sp-structure-panel { margin-top:24px; }
        .sp-structure-heading { display:flex; align-items:center; justify-content:space-between; gap:18px; flex-wrap:wrap; }
        .sp-structure-heading h2 { margin:5px 0; }
        .sp-structure-heading p { margin:0; color:var(--muted); font-size:12px; }
        .sp-structure-heading select { max-width:340px; }
        .sp-structure-controls { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)) minmax(180px,1fr); gap:12px; margin:20px 0; align-items:end; }
        .sp-structure-meta { color:var(--muted); font-size:12px; padding:12px; background:#0d192b; border-radius:9px; }
        .sp-structure-meta strong { color:var(--gold2); }
        .sp-structure-actions { display:flex; flex-wrap:wrap; gap:9px; margin:15px 0 22px; }
        .sp-group-block { margin-top:18px; padding:16px; background:#0d192b; border:1px solid var(--line); border-radius:12px; }
        .sp-group-title { display:flex; justify-content:space-between; align-items:center; gap:12px; }
        .sp-group-title h3 { color:var(--gold2); margin:0 0 12px; }
        .sp-group-title span { color:var(--muted); font-size:11px; }
        .sp-table-wrap { overflow-x:auto; }
        .sp-standings-table { width:100%; border-collapse:collapse; font-size:12px; min-width:420px; }
        .sp-standings-table th,.sp-standings-table td { text-align:left; padding:9px 8px; border-bottom:1px solid var(--line); white-space:nowrap; }
        .sp-standings-table th { color:var(--muted); font-size:10px; text-transform:uppercase; }
        .sp-standings-table tr.qualifies td:first-child { color:var(--gold2); font-weight:900; }
        .sp-standings-table tr.qualifies { background:rgba(217,180,92,.06); }
        .sp-group-matches { display:grid; gap:7px; margin-top:14px; }
        .sp-fixture { display:grid; grid-template-columns:minmax(90px,.7fr) minmax(150px,2fr) auto auto; gap:10px; align-items:center; padding:10px; border:1px solid var(--line); border-radius:8px; color:#dce5f2; font-size:11px; }
        .sp-fixture span,.sp-fixture small { color:var(--muted); }
        .sp-fixture b { color:var(--gold2); font-size:13px; }
        .sp-playoff-round { margin-top:12px; display:grid; gap:8px; }
        .sp-playoff-round>strong { color:var(--gold); font-size:12px; }
        .sp-modal-backdrop {
          position:fixed;
          inset:0;
          background:#030914d9;
          z-index:50;
          display:grid;
          place-items:center;
          padding:18px;
          overflow:auto;
        }
        .sp-modal {
          width:min(650px,100%);
          max-height:95vh;
          overflow:auto;
          background:#101e33;
          border:1px solid rgba(217,180,92,.3);
          border-radius:18px;
          padding:24px;
          display:grid;
          gap:15px;
          box-shadow:0 25px 80px #0009;
        }
        .sp-modal-head { display:flex; justify-content:space-between; align-items:center; }
        .sp-modal-head h2 { margin:5px 0 0; }
        .sp-form-grid { display:grid; grid-template-columns:1fr 1fr; gap:13px; }
        .sp-modal-actions { display:flex; justify-content:flex-end; gap:10px; margin-top:8px; }
        .sp-message {
          padding:12px 15px;
          border:1px solid rgba(217,180,92,.3);
          background:#172944;
          border-radius:10px;
          color:var(--gold2);
          margin-bottom:18px;
          display:flex;
          justify-content:space-between;
          gap:12px;
        }
        .sp-message button { border:0; background:none; color:var(--gold2); }
        .sp-auth {
          min-height:100vh;
          background:radial-gradient(ellipse at 50% 0%,#1b3150,#0b1425 65%);
          display:grid;
          place-items:center;
          padding:20px;
        }
        .sp-auth-card {
          width:min(410px,100%);
          background:#111f35;
          border:1px solid rgba(217,180,92,.3);
          border-radius:20px;
          padding:32px;
          display:grid;
          gap:13px;
          box-shadow:0 25px 80px #0006;
        }
        .sp-logo { font-size:28px; font-weight:950; letter-spacing:2px; }
        .sp-logo span { color:var(--gold); }
        .sp-auth-card h1 { margin:5px 0; }
        .sp-auth-card label { margin-top:6px; }
        .sp-link { background:none; border:0; color:var(--gold2); padding:10px; }
        .sp-error { color:#ff999f; font-size:12px; }
        .sp-invite-notice {
          padding:12px;
          border:1px solid rgba(217,180,92,.3);
          border-radius:10px;
          background:#172944;
          color:var(--gold2);
          font-size:12px;
          line-height:1.5;
        }
        .sp-loading {
          min-height:100vh;
          background:var(--navy);
          display:grid;
          place-content:center;
          justify-items:center;
          color:var(--gold2);
        }
        .sp-spinner {
          width:35px;
          height:35px;
          border:3px solid #34445b;
          border-top-color:var(--gold);
          border-radius:50%;
          animation:sp-spin .8s linear infinite;
        }
        @keyframes sp-spin { to { transform:rotate(360deg); } }
        .sp-menu { display:none; background:none; border:0; color:var(--gold); }

        @media(max-width:1000px) {
          .sp-tournament-stats { grid-template-columns:repeat(3,1fr); }
        }
        @media(max-width:700px) {
          .sp-sidebar {
            position:fixed;
            z-index:40;
            left:-260px;
            top:0;
            transition:.2s;
          }
          .sp-sidebar.open { left:0; }
          .sp-menu { display:block; }
          .sp-topbar { padding:0 15px; gap:12px; }
          .sp-user span { display:none; }
          .sp-content { padding:20px 14px; }
          .sp-page-title { align-items:flex-start; flex-direction:column; }
          .sp-tournament-title .sp-primary { width:100%; }
          .sp-tournament-stats { grid-template-columns:repeat(2,minmax(0,1fr)); gap:9px; }
          .sp-stat { min-height:110px; padding:13px; }
          .sp-stat strong { font-size:25px; }
          .sp-stat span { font-size:11px; }
          .sp-tournament-list { grid-template-columns:1fr; }
          .sp-overview-grid { grid-template-columns:1fr; }
          .sp-add-form { flex-direction:column; }
          .sp-form-grid { grid-template-columns:1fr; }
          .sp-toolbar { align-items:flex-start; }
          .sp-tournament-meta { grid-template-columns:1fr 1fr; }
          .sp-tournament-card { padding:16px; }
          .sp-public-link { flex-direction:column; align-items:stretch; }
          .sp-link-actions { flex-direction:column; }
          .sp-link-actions>* { justify-content:center; }
          .sp-player-row { flex-wrap:wrap; }
          .sp-player-info { min-width:130px; }
          .sp-player-actions { width:100%; }
          .sp-my-registration { align-items:flex-start; flex-direction:column; }
          .sp-structure-controls { grid-template-columns:1fr; }
          .sp-fixture { grid-template-columns:1fr auto; }
          .sp-fixture span,.sp-fixture small { grid-column:1/-1; }
          .sp-structure-actions>* { width:100%; }
        }



      `}</style>
    </div>
  );
}

export default App;
