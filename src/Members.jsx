
import React, { useCallback, useEffect, useState } from 'react';
import {
  Users,
  UserPlus,
  Copy,
  RefreshCw,
  Shield,
  UserRound,
  Trash2,
  Mail,
  CheckCircle2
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

  const normalizedRole = String(role || '').toLowerCase();
  const isAdmin = normalizedRole === 'admin';

  const getPlayerName = useCallback((member) => {
    const player = players.find((item) =>
      item.auth_user_id === member.user_id ||
      item.user_id === member.user_id
    );

    if (player?.name) return player.name;

    return member.user_id === userId
      ? 'Tvoj účet'
      : 'Člen klubu';
  }, [players, userId]);

  const loadMembers = useCallback(async () => {
    if (!club?.id) {
      setMembers([]);
      setPlayers([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');

    try {
      const [membersResult, playersResult] = await Promise.all([
        supabase
          .from('club_members')
          .select('id, user_id, role')
          .eq('club_id', club.id)
          .order('role'),

        supabase
          .from('players')
          .select('id, name, auth_user_id, user_id')
          .eq('club_id', club.id)
      ]);

      if (membersResult.error) {
        throw membersResult.error;
      }

      setMembers(membersResult.data || []);

      if (!playersResult.error) {
        setPlayers(playersResult.data || []);
      } else {
        setPlayers([]);
      }
    } catch (loadError) {
      setError(
        'Členov sa nepodarilo načítať: ' + loadError.message
      );
    } finally {
      setLoading(false);
    }
  }, [supabase, club?.id]);

  useEffect(() => {
    loadMembers();
  }, [loadMembers]);

  async function createInvitation(event) {
    event.preventDefault();

    if (!isAdmin || !club?.id || busy) return;

    setBusy(true);
    setError('');
    setMessage('');
    setInviteLink('');

    try {
      const { data, error: inviteError } = await supabase.rpc(
        'create_club_invitation',
        {
          p_club_id: club.id,
          p_email: email.trim() || null,
          p_role: inviteRole,
        }
      );

      if (inviteError) throw inviteError;

      const token = Array.isArray(data) ? data[0] : data;

      if (!token) {
        throw new Error('Databáza nevrátila token pozvánky.');
      }

      const url = new URL(window.location.href);
      url.search = '';
      url.searchParams.set('invite', token);

      setInviteLink(url.toString());
      setMessage('Pozvánka bola úspešne vytvorená.');
      setEmail('');
    } catch (inviteError) {
      setError(
        'Pozvánku sa nepodarilo vytvoriť: ' + inviteError.message
      );
    } finally {
      setBusy(false);
    }
  }

  async function copyInvitation() {
    if (!inviteLink) return;

    try {
      await navigator.clipboard.writeText(inviteLink);
      setMessage('Pozvánkový odkaz bol skopírovaný.');
      setError('');
    } catch {
      setError('Odkaz ozna a skopíruj ručne.');
    }
  }

  async function changeRole(member, newRole) {
    if (
      !isAdmin ||
      member.role === 'admin' ||
      !ROLE_OPTIONS.some(option => option.value === newRole) ||
      member.role === newRole
    ) {
      return;
    }

    setActionUser(member.user_id);
    setError('');
    setMessage('');

    try {
      const { error: updateError } = await supabase.rpc(
        'sp_update_club_member_role',
        {
          p_club_id: club.id,
          p_user_id: member.user_id,
          p_role: newRole,
        }
      );

      if (updateError) throw updateError;

      setMessage('Rola člena bola úspešne zmenená.');
      await loadMembers();
    } catch (updateError) {
      setError('Rolu sa nepodarilo zmeniť: ' + updateError.message);
    } finally {
      setActionUser(null);
    }
  }

  async function removeMember(member) {
    if (
      !isAdmin ||
      member.role === 'admin' ||
      member.user_id === userId ||
      actionUser
    ) {
      return;
    }

    const confirmed = window.confirm(
      'Naozaj chceš odstrániť tohto člena z klubu?'
    );

    if (!confirmed) return;

    setActionUser(member.user_id);
    setError('');
    setMessage('');

    try {
      const { error: removeError } = await supabase.rpc(
        'sp_remove_club_member',
        {
          p_club_id: club.id,
          p_user_id: member.user_id,
        }
      );

      if (removeError) throw removeError;

      setMessage('Člen bol odstránený z klubu.');
      await loadMembers();
    } catch (removeError) {
      setError('Člena sa nepodarilo odstrániť: ' + removeError.message);
    } finally {
      setActionUser(null);
    }
  }

  if (!club?.id) {
    return (
      <div className="sp-members">
        <div className="sp-panel">
          <h2>Nie je vybraný klub</h2>
          <p>Pre zobrazenie členov najskôr vyber klub.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="sp-members">
      <div className="sp-page-title">
        <div>
          <span className="sp-kicker">KLUBOVÁ ADMINISTRÁCIA</span>
          <h1>Členovia klubu</h1>
          <p>
            Správa členstva a prístupových oprávnení klubu {club.name}.
          </p>
        </div>

        <button
          className="sp-outline"
          onClick={loadMembers}
          disabled={loading}
        >
          <RefreshCw size={16} />
          Obnoviť
        </button>
      </div>

      {message && (
        <div className="sp-member-success">
          <CheckCircle2 size={17} />
          {message}
        </div>
      )}

      {error && (
        <div className="sp-member-error">
          {error}
        </div>
      )}

      <div className="sp-member-stats">
        <div className="sp-panel">
          <Users size={23} />
          <span>Počet členov</span>
          <strong>{members.length}</strong>
        </div>

        <div className="sp-panel">
          <Shield size={23} />
          <span>Administrátori</span>
          <strong>
            {members.filter(member => member.role === 'admin').length}
          </strong>
        </div>

        <div className="sp-panel">
          <UserRound size={23} />
          <span>Ostatní členovia</span>
          <strong>
            {members.filter(member => member.role !== 'admin').length}
          </strong>
        </div>
      </div>

      {isAdmin && (
        <div className="sp-panel sp-invitation-panel">
          <h2>
            <UserPlus size={20} />
            Pozvať nového člena
          </h2>

          <p>
            Vytvor pozvánkový odkaz a pošli ho osobe,
            ktorú chceš pridať do klubu.
          </p>

          <form onSubmit={createInvitation}>
            <label>
              E-mail pozvaného (nepovinný)
              <input
                type="email"
                placeholder="meno@email.sk"
                value={email}
                onChange={event => setEmail(event.target.value)}
              />
            </label>

            <label>
              Pridelená rola
              <select
                value={inviteRole}
                onChange={event => setInviteRole(event.target.value)}
              >
                {ROLE_OPTIONS.map(option => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <button className="sp-primary" disabled={busy}>
              <UserPlus size={17} />
              {busy ? 'Vytváram pozvánku…' : 'Vytvoriť pozvánku'}
            </button>
          </form>

          {inviteLink && (
            <div className="sp-generated-invite">
              <label>Vytvorený pozvánkový odkaz</label>

              <input
                readOnly
                value={inviteLink}
                onFocus={event => event.target.select()}
              />

              <button
                type="button"
                className="sp-primary"
                onClick={copyInvitation}
              >
                <Copy size={17} />
                Kopírovať odkaz
              </button>
            </div>
          )}
        </div>
      )}

      <div className="sp-panel sp-members-list">
        <div className="sp-members-heading">
          <h2>
            <Users size={20} />
            Zoznam členov
          </h2>
          <span>{members.length} členov</span>
        </div>

        {loading ? (
          <p className="sp-empty">Načítavam členov…</p>
        ) : members.length === 0 ? (
          <p className="sp-empty">
            Klub zatiaľ nemá žiadnych členov.
          </p>
        ) : (
          members.map(member => (
            <div className="sp-member-row" key={member.id || member.user_id}>
              <div className="sp-member-avatar">
                <UserRound size={20} />
              </div>

              <div className="sp-member-details">
                <strong>{getPlayerName(member)}</strong>

                <small>
                  {member.user_id === userId
                    ? 'Tvoj účet'
                    : member.user_id}
                </small>

                <span className="sp-member-role">
                  {ROLE_LABELS[member.role] || member.role}
                </span>
              </div>

              {isAdmin && member.role !== 'admin' && (
                <div className="sp-member-actions">
                  <select
                    value={
                      ROLE_OPTIONS.some(option => option.value === member.role)
                        ? member.role
                        : 'viewer'
                    }
                    disabled={actionUser === member.user_id}
                    onChange={event =>
                      changeRole(member, event.target.value)
                    }
                  >
                    {ROLE_OPTIONS.map(option => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    className="sp-member-remove"
                    title="Odstrániť člena"
                    disabled={actionUser === member.user_id}
                    onClick={() => removeMember(member)}
                  >
                    <Trash2 size={17} />
                  </button>
                </div>
              )}

              {member.role === 'admin' && (
                <span className="sp-admin-label">
                  <Shield size={15} />
                  Administrátor
                </span>
              )}
            </div>
          ))
        )}
      </div>

      <div className="sp-panel" style={{ marginTop: 18 }}>
        <h2>
          <Mail size={20} />
          Členstvo a pozvánky
        </h2>
        <p>
          Pozvánky sa vytvárajú prostredníctvom existujúcej
          databázovej funkcie. Evidenciu žiadostí o vstup,
          prestupov a históriu členstva doplníme v ďalšom kroku
          po kontrole ich databázovej štruktúry.
        </p>
      </div>
    </div>
  );
}
