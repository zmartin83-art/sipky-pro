import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Users, UserPlus, Copy, RefreshCw, Shield, UserRound, Trash2, Mail,
  CheckCircle2, ArrowLeftRight, Clock, Check, X, History, Send
} from 'lucide-react';

const ROLE_LABELS = {
  admin: 'Administrátor',
  organizer: 'Organizátor',
  scorer: 'Zapisovateľ',
  viewer: 'Divák',
};
const ROLE_OPTIONS = [
  { value: 'organizer', label: 'Organizátor' },
  { value: 'scorer', label: 'Zapisovateľ' },
  { value: 'viewer', label: 'Divák' },
];
const TRANSFER_STATUS = {
  pending: 'Čaká na schválenie klubov',
  rejected: 'Zamietnutý klubom',
  association_review: 'Čaká na rozhodnutie asociácie',
  approved: 'Dokončený',
  cancelled: 'Zrušený',
};
const errText = (e) => e?.message || String(e || 'Neznáma chyba');
const dateText = (v) => {
  if (!v) return '—';
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('sk-SK');
};

export default function Members({ supabase, club, role, userId }) {
  const [members, setMembers] = useState([]);
  const [players, setPlayers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('viewer');
  const [inviteLink, setInviteLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionUser, setActionUser] = useState(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const [clubs, setClubs] = useState([]);
  const [transfers, setTransfers] = useState([]);
  const [history, setHistory] = useState([]);
  const [associationAdmin, setAssociationAdmin] = useState(false);
  const [transferPlayerId, setTransferPlayerId] = useState('');
  const [targetClubId, setTargetClubId] = useState('');
  const [transferNotes, setTransferNotes] = useState({});
  const [transferBusy, setTransferBusy] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(false);

  const isAdmin = String(role || '').toLowerCase() === 'admin';

  const getPlayerName = useCallback((member) => {
    const player = players.find((p) =>
      p.auth_user_id === member.user_id || p.user_id === member.user_id
    );
    return player?.name || (member.user_id === userId ? 'Tvoj účet' : 'Člen klubu');
  }, [players, userId]);

  const loadMembers = useCallback(async () => {
    if (!club?.id) {
      setMembers([]); setPlayers([]); setLoading(false); return;
    }
    setLoading(true);
    try {
      const [m, p] = await Promise.all([
        supabase.from('club_members').select('id,user_id,role').eq('club_id', club.id).is('left_at', null).order('role'),
        supabase.from('players').select('id,name,nickname,auth_user_id,user_id,club_id,active').eq('club_id', club.id).order('name'),
      ]);
      if (m.error) throw m.error;
      if (p.error) throw p.error;
      setMembers(m.data || []);
      setPlayers(p.data || []);
    } catch (e) {
      setError('Členov alebo hráčov sa nepodarilo načítať: ' + errText(e));
    } finally { setLoading(false); }
  }, [supabase, club?.id]);

  const loadTransfers = useCallback(async () => {
    if (!club?.id) { setTransfers([]); setHistory([]); setClubs([]); return; }
    setHistoryLoading(true);
    try {
      const [t, c, h, a] = await Promise.all([
        supabase.from('club_transfers').select('*')
          .or(`from_club_id.eq.${club.id},to_club_id.eq.${club.id}`)
          .order('created_at', { ascending: false }),
        supabase.from('clubs').select('id,name').order('name'),
        supabase.from('player_club_membership_history')
          .select('id,player_id,club_id,transfer_id,valid_from,valid_to,is_legacy,created_at')
          .order('created_at', { ascending: false }),
        supabase.rpc('is_association_admin'),
      ]);
      if (t.error) throw t.error;
      setTransfers(t.data || []);
      setClubs(c.error ? [] : (c.data || []));
      setHistory(h.error ? [] : (h.data || []));
      setAssociationAdmin(!a.error && a.data === true);
    } catch (e) {
      setError('Prestupy sa nepodarilo načítať: ' + errText(e));
    } finally { setHistoryLoading(false); }
  }, [supabase, club?.id]);

  const refreshAll = useCallback(async () => {
    await Promise.all([loadMembers(), loadTransfers()]);
  }, [loadMembers, loadTransfers]);

  useEffect(() => { refreshAll(); }, [refreshAll]);

  const clubNames = useMemo(
    () => Object.fromEntries(clubs.map((c) => [c.id, c.name])), [clubs]
  );
  const playerNames = useMemo(
    () => Object.fromEntries(players.map((p) => [p.id, p.name])), [players]
  );
  const activePlayers = useMemo(
    () => players.filter((p) => p.active !== false), [players]
  );
  const associationCases = transfers.filter((t) => t.status === 'association_review');

  async function createInvitation(event) {
    event.preventDefault();
    if (!isAdmin || !club?.id || busy) return;
    setBusy(true); setError(''); setMessage(''); setInviteLink('');
    try {
      const { data, error: e } = await supabase.rpc('create_club_invitation', {
        p_club_id: club.id, p_email: email.trim() || null, p_role: inviteRole,
      });
      if (e) throw e;
      const token = Array.isArray(data) ? data[0] : data;
      if (!token) throw new Error('Databáza nevrátila token pozvánky.');
      const url = new URL(window.location.href);
      url.search = '';
      url.searchParams.set('invite', token);
      setInviteLink(url.toString());
      setMessage('Pozvánka bola úspešne vytvorená.');
      setEmail('');
    } catch (e) {
      setError('Pozvánku sa nepodarilo vytvoriť: ' + errText(e));
    } finally { setBusy(false); }
  }

  async function copyInvitation() {
    if (!inviteLink) return;
    try {
      await navigator.clipboard.writeText(inviteLink);
      setMessage('Pozvánkový odkaz bol skopírovaný.'); setError('');
    } catch { setError('Odkaz ozna a skopíruj ručne.'); }
  }

  async function changeRole(member, newRole) {
    if (!isAdmin || member.role === 'admin' ||
      !ROLE_OPTIONS.some((o) => o.value === newRole) || member.role === newRole) return;
    setActionUser(member.user_id); setError(''); setMessage('');
    try {
      const { error: e } = await supabase.rpc('sp_update_club_member_role', {
        p_club_id: club.id, p_user_id: member.user_id, p_role: newRole,
      });
      if (e) throw e;
      setMessage('Rola člena bola úspešne zmenená.');
      await loadMembers();
    } catch (e) { setError('Rolu sa nepodarilo zmeniť: ' + errText(e)); }
    finally { setActionUser(null); }
  }

  async function removeMember(member) {
    if (!isAdmin || member.role === 'admin' || member.user_id === userId || actionUser) return;
    if (!window.confirm('Naozaj chceš odstrániť tohto člena z klubu?')) return;
    setActionUser(member.user_id); setError(''); setMessage('');
    try {
      const { error: e } = await supabase.rpc('sp_remove_club_member', {
        p_club_id: club.id, p_user_id: member.user_id,
      });
      if (e) throw e;
      setMessage('Člen bol odstránený z klubu.');
      await loadMembers();
    } catch (e) { setError('Člena sa nepodarilo odstrániť: ' + errText(e)); }
    finally { setActionUser(null); }
  }

  async function requestTransfer(event) {
    event.preventDefault();
    if (!isAdmin || !transferPlayerId || !targetClubId || transferBusy) return;
    setTransferBusy('new'); setError(''); setMessage('');
    try {
      const { data, error: e } = await supabase.rpc('request_club_transfer', {
        p_player_id: transferPlayerId, p_to_club_id: targetClubId,
      });
      if (e) throw e;
      if (!data) throw new Error('Databáza nevrátila ID žiadosti.');
      setMessage('Žiadosť o prestup bola vytvorená. Čaká na rozhodnutie oboch klubov.');
      setTransferPlayerId(''); setTargetClubId('');
      await loadTransfers();
    } catch (e) { setError('Žiadosť o prestup sa nepodarilo vytvoriť: ' + errText(e)); }
    finally { setTransferBusy(null); }
  }

  async function reviewTransfer(t, approve) {
    if (!isAdmin || transferBusy) return;
    if (!window.confirm(`Naozaj chceš ${approve ? 'schváliť' : 'zamietnuť'} tento prestup za klub ${club.name}?`)) return;
    setTransferBusy(t.id); setError(''); setMessage('');
    try {
      // Používame novú jednoznačnú signatúru s p_club_id.
      const { data, error: e } = await supabase.rpc('review_club_transfer', {
        p_transfer_id: t.id, p_club_id: club.id,
        p_approve: approve, p_note: transferNotes[t.id] || null,
      });
      if (e) throw e;
      setMessage(data === 'approved'
        ? 'Oba kluby súhlasili. Prestup bol dokončený.'
        : data === 'rejected'
          ? 'Prestup bol zamietnutý. Zúčastnený klub môže požiadať asociáciu o rozhodnutie.'
          : 'Súhlas bol zaznamenaný. Čaká sa na druhý klub.');
      setTransferNotes((s) => ({ ...s, [t.id]: '' }));
      await refreshAll();
    } catch (e) { setError('Rozhodnutie klubu sa nepodarilo uložiť: ' + errText(e)); }
    finally { setTransferBusy(null); }
  }

  async function requestAssociationReview(t) {
    if (!isAdmin || transferBusy) return;
    if (!window.confirm('Odovzdať tento zamietnutý prestup administrátorovi asociácie?')) return;
    setTransferBusy(t.id); setError(''); setMessage('');
    try {
      const { error: e } = await supabase.rpc('request_association_transfer_review', {
        p_transfer_id: t.id, p_note: transferNotes[t.id] || null,
      });
      if (e) throw e;
      setMessage('Prestup bol odovzdaný asociácii na rozhodnutie.');
      setTransferNotes((s) => ({ ...s, [t.id]: '' }));
      await loadTransfers();
    } catch (e) { setError('Prestup sa nepodarilo odovzdať asociácii: ' + errText(e)); }
    finally { setTransferBusy(null); }
  }

  async function decideAssociation(t, approve) {
    if (!associationAdmin || transferBusy) return;
    if (!window.confirm(`Ako administrátor asociácie chceš ${approve ? 'schváliť' : 'zamietnuť'} tento prestup?`)) return;
    setTransferBusy(t.id); setError(''); setMessage('');
    try {
      const { data, error: e } = await supabase.rpc('decide_club_transfer', {
        p_transfer_id: t.id, p_approve: approve, p_note: transferNotes[t.id] || null,
      });
      if (e) throw e;
      setMessage(data === 'approved'
        ? 'Asociácia schválila prestup a systém ho dokončil.'
        : 'Asociácia prestup zamietla.');
      setTransferNotes((s) => ({ ...s, [t.id]: '' }));
      await refreshAll();
    } catch (e) { setError('Rozhodnutie asociácie sa nepodarilo uložiť: ' + errText(e)); }
    finally { setTransferBusy(null); }
  }

  if (!club?.id) {
    return <div className="sp-members"><div className="sp-panel">
      <h2>Nie je vybraný klub</h2><p>Pre zobrazenie členov najskôr vyber klub.</p>
    </div></div>;
  }

  return (
    <div className="sp-members">
      <div className="sp-page-title">
        <div>
          <span className="sp-kicker">KLUBOVÁ ADMINISTRÁCIA</span>
          <h1>Členovia klubu</h1>
          <p>Správa členstva a prístupových oprávnení klubu {club.name}.</p>
        </div>
        <button className="sp-outline" onClick={refreshAll} disabled={loading || historyLoading}>
          <RefreshCw size={16} /> Obnoviť
        </button>
      </div>

      {message && <div className="sp-member-success"><CheckCircle2 size={17} />{message}</div>}
      {error && <div className="sp-member-error">{error}</div>}

      <div className="sp-member-stats">
        <div className="sp-panel"><Users size={23} /><span>Počet členov</span><strong>{members.length}</strong></div>
        <div className="sp-panel"><Shield size={23} /><span>Administrátori</span><strong>{members.filter((m) => m.role === 'admin').length}</strong></div>
        <div className="sp-panel"><UserRound size={23} /><span>Ostatní členovia</span><strong>{members.filter((m) => m.role !== 'admin').length}</strong></div>
      </div>

      {isAdmin && (
        <div className="sp-panel sp-invitation-panel">
          <h2><UserPlus size={20} /> Pozvať nového člena</h2>
          <p>Vytvor pozvánkový odkaz a pošli ho osobe, ktorú chceš pridať do klubu.</p>
          <form onSubmit={createInvitation}>
            <label>E-mail pozvaného (nepovinný)
              <input type="email" placeholder="meno@email.sk" value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            <label>Pridelená rola
              <select value={inviteRole} onChange={(e) => setInviteRole(e.target.value)}>
                {ROLE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </label>
            <button className="sp-primary" disabled={busy}><UserPlus size={17} />{busy ? 'Vytváram pozvánku…' : 'Vytvoriť pozvánku'}</button>
          </form>
          {inviteLink && <div className="sp-generated-invite">
            <label>Vytvorený pozvánkový odkaz</label>
            <input readOnly value={inviteLink} onFocus={(e) => e.target.select()} />
            <button type="button" className="sp-primary" onClick={copyInvitation}><Copy size={17} /> Kopírovať odkaz</button>
          </div>}
        </div>
      )}

      <div className="sp-panel sp-members-list">
        <div className="sp-members-heading"><h2><Users size={20} /> Zoznam členov</h2><span>{members.length} členov</span></div>
        {loading ? <p className="sp-empty">Načítavam členov…</p> :
          members.length === 0 ? <p className="sp-empty">Klub zatiaľ nemá žiadnych členov.</p> :
          members.map((member) => <div className="sp-member-row" key={member.id || member.user_id}>
            <div className="sp-member-avatar"><UserRound size={20} /></div>
            <div className="sp-member-details">
              <strong>{getPlayerName(member)}</strong>
              <small>{member.user_id === userId ? 'Tvoj účet' : member.user_id}</small>
              <span className="sp-member-role">{ROLE_LABELS[member.role] || member.role}</span>
            </div>
            {isAdmin && member.role !== 'admin' && <div className="sp-member-actions">
              <select value={ROLE_OPTIONS.some((o) => o.value === member.role) ? member.role : 'viewer'}
                disabled={actionUser === member.user_id} onChange={(e) => changeRole(member, e.target.value)}>
                {ROLE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
              <button type="button" className="sp-member-remove" title="Odstrániť člena"
                disabled={actionUser === member.user_id} onClick={() => removeMember(member)}><Trash2 size={17} /></button>
            </div>}
            {member.role === 'admin' && <span className="sp-admin-label"><Shield size={15} /> Administrátor</span>}
          </div>)}
      </div>

      <section className="sp-panel" style={{ marginTop: 18 }}>
        <h2><ArrowLeftRight size={20} /> Prestupy hráčov</h2>
        <p>Prestup sa dokončí až po súhlase pôvodného aj nového klubu. Pri nezhode môže zúčastnený klub odovzdať prípad administrátorovi asociácie.</p>
        {isAdmin ? <form onSubmit={requestTransfer} style={{ display: 'grid', gap: 12, marginTop: 16 }}>
          <h3 style={{ margin: 0 }}>Vytvoriť žiadosť o prestup</h3>
          <label>Hráč z klubu {club.name}
            <select required value={transferPlayerId} onChange={(e) => setTransferPlayerId(e.target.value)}>
              <option value="">Vyber hráča</option>
              {activePlayers.map((p) => <option key={p.id} value={p.id}>{p.name}{p.nickname ? ` (${p.nickname})` : ''}</option>)}
            </select>
          </label>
          <label>Cieľový klub
            <select required value={targetClubId} onChange={(e) => setTargetClubId(e.target.value)}>
              <option value="">Vyber cieľový klub</option>
              {clubs.filter((c) => c.id !== club.id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <button className="sp-primary" type="submit" disabled={transferBusy === 'new' || !transferPlayerId || !targetClubId}>
            <Send size={17} />{transferBusy === 'new' ? 'Vytváram žiadosť…' : 'Odoslať žiadosť o prestup'}
          </button>
        </form> : <p className="sp-empty">Vytváranie a schvaľovanie prestupov je dostupné administrátorovi klubu.</p>}
      </section>

      <section className="sp-panel" style={{ marginTop: 18 }}>
        <div className="sp-members-heading"><h2><Clock size={20} /> Žiadosti o prestup</h2><span>{transfers.length} záznamov</span></div>
        {historyLoading ? <p className="sp-empty">Načítavam prestupy…</p> :
          transfers.length === 0 ? <p className="sp-empty">Pre tento klub zatiaľ neevidujeme žiadne žiadosti o prestup.</p> :
          <div style={{ display: 'grid', gap: 14 }}>
            {transfers.map((t) => {
              const source = t.from_club_id === club.id;
              const canReview = isAdmin && t.status === 'pending';
              const canEscalate = isAdmin && t.status === 'rejected';
              const canDecide = associationAdmin && t.status === 'association_review';
              const playerName = playerNames[t.player_id] || `Hráč (${t.player_id.slice(0, 8)}…)`;
              return <article key={t.id} style={{ border: '1px solid var(--sp-border, rgba(128,128,128,.25))', borderRadius: 12, padding: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                  <div><strong>{playerName}</strong>
                    <p style={{ margin: '5px 0' }}>{clubNames[t.from_club_id] || 'Pôvodný klub'} → {clubNames[t.to_club_id] || 'Cieľový klub'}</p>
                    <small>Vytvorené: {dateText(t.created_at)}</small>
                  </div>
                  <span className="sp-member-role">{TRANSFER_STATUS[t.status] || t.status}</span>
                </div>
                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 10, fontSize: 13 }}>
                  <span>Pôvodný klub: {t.from_club_approved === true ? 'Súhlasí' : t.from_club_approved === false ? 'Nesúhlasí' : 'Bez rozhodnutia'}</span>
                  <span>Nový klub: {t.to_club_approved === true ? 'Súhlasí' : t.to_club_approved === false ? 'Nesúhlasí' : 'Bez rozhodnutia'}</span>
                </div>
                {(canReview || canEscalate || canDecide) && <div style={{ display: 'grid', gap: 9, marginTop: 12 }}>
                  <textarea rows={2} placeholder={canDecide ? 'Poznámka / odôvodnenie rozhodnutia asociácie' : 'Poznámka k rozhodnutiu (nepovinná)'}
                    value={transferNotes[t.id] || ''} onChange={(e) => setTransferNotes((s) => ({ ...s, [t.id]: e.target.value }))} />
                  {canReview && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button type="button" className="sp-primary" disabled={transferBusy === t.id} onClick={() => reviewTransfer(t, true)}>
                      <Check size={16} /> Schváliť za {source ? 'pôvodný' : 'nový'} klub
                    </button>
                    <button type="button" className="sp-outline" disabled={transferBusy === t.id} onClick={() => reviewTransfer(t, false)}>
                      <X size={16} /> Zamietnuť
                    </button>
                  </div>}
                  {canEscalate && <button type="button" className="sp-primary" disabled={transferBusy === t.id} onClick={() => requestAssociationReview(t)}>
                    <Shield size={16} /> Požiadať asociáciu o rozhodnutie
                  </button>}
                  {canDecide && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button type="button" className="sp-primary" disabled={transferBusy === t.id} onClick={() => decideAssociation(t, true)}><Check size={16} /> Schváliť prestup</button>
                    <button type="button" className="sp-outline" disabled={transferBusy === t.id} onClick={() => decideAssociation(t, false)}><X size={16} /> Zamietnuť prestup</button>
                  </div>}
                </div>}
              </article>;
            })}
          </div>}
      </section>

      <section className="sp-panel" style={{ marginTop: 18 }}>
        <div className="sp-members-heading"><h2><History size={20} /> História klubovej príslušnosti</h2><span>{history.length} záznamov</span></div>
        {historyLoading ? <p className="sp-empty">Načítavam históriu…</p> :
          history.length === 0 ? <p className="sp-empty">História prestupov sa zobrazí po prvom dokončenom prestupe.</p> :
          <div style={{ display: 'grid', gap: 9 }}>
            {history.map((h) => <div key={h.id} className="sp-member-row">
              <div className="sp-member-avatar"><History size={18} /></div>
              <div className="sp-member-details">
                <strong>{playerNames[h.player_id] || `Hráč ${h.player_id.slice(0, 8)}…`}</strong>
                <small>{clubNames[h.club_id] || 'Klub'}</small>
                <span className="sp-member-role">{h.valid_to ? `Do: ${dateText(h.valid_to)}` : `Od: ${dateText(h.valid_from)}`}{h.is_legacy ? ' · Starší záznam' : ''}</span>
              </div>
            </div>)}
          </div>}
      </section>

      {associationAdmin && <section className="sp-panel" style={{ marginTop: 18 }}>
        <h2><Shield size={20} /> Administrácia asociácie</h2>
        <p>Máš oprávnenie administrátora asociácie. Prípady odovzdané asociácii sú označené stavom „Čaká na rozhodnutie asociácie“.</p>
        <strong>{associationCases.length} čakajúcich prípadov v načítaných záznamoch</strong>
      </section>}

      <div className="sp-panel" style={{ marginTop: 18 }}>
        <h2><Mail size={20} /> Členstvo a pozvánky</h2>
        <p>Pozvánky používajú existujúcu databázovú funkciu. Prestupy používajú existujúce profily hráčov; profil ani historické výsledky sa pri prestupe nemažú.</p>
      </div>
    </div>
  );
}
