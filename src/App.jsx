
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { supabase, supabaseConfigured } from './supabase';
import LiveScore from './LiveScore';
import PublicMatch from './PublicMatch';
import PublicTournament from './PublicTournament';
import TabletMode from './TabletMode';
import Statistics from './Statistics';
import Members from './Members';
import Calendar from './Calendar';
import Training from './Training';
import {
  LayoutDashboard, Users, Trophy, Target, BarChart3, Settings,
  LogOut, Plus, Search, CalendarDays, MapPin, Pencil,
  X, Menu, Shield, UserRound, CheckCircle2, Copy, ExternalLink,
  UserPlus, UserMinus, Clock, Check, Camera, Save, Trash2, Award, Percent, Medal, Building2
} from 'lucide-react';


// Pomocné nastavenia turnaja sú priamo v App.jsx, aby aplikácia
// nebola závislá od chýbajúcich samostatných súborov.
const emptyTournament = {
  name: '',
  game_type: '501',
  format: 'groups_playoff',
  status: 'planned',
  event_date: '',
  start_time: '',
  registration_opens_at: '',
  registration_closes_at: '',
  max_players: 32,
  entry_fee: 0,
  location: '',
  board_count: 8,
  settings: {
    participant_type: 'individual',
    group_count: 1,
    qualifiers_per_group: 4,
    draw_method: 'random',
    matches_per_pair: 1,
    playoff_enabled: true,
    game_rule: 'double_out',
    legs_per_match: 3,
    sets_per_match: 1,
    setup_locked: true,
    registration_closed: false,
    competition_format_selected: false,
  },
};

function toDateTimeLocal(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

function shuffled(items) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

const NAV = [
  ['Prehľad', LayoutDashboard],
  ['Kluby', Building2],
  ['Hráči', Users],
  ['Turnaje', Trophy],
  ['Zápasy', Target],
  ['Tréningy', Target],
  ['Kalendár', CalendarDays],
  ['Štatistiky', BarChart3],
  ['Členovia klubu', Shield],
  ['Nastavenia', Settings],
];

const STATUS = [
  { id: 'all', label: 'Všetky', color: 'gold', icon: Trophy },
  { id: 'planned', label: 'Pripravované', color: 'blue', icon: CalendarDays },
  { id: 'ongoing', label: 'Prebiehajúce', color: 'green', icon: Target },
  { id: 'completed', label: 'Ukončené', color: 'silver', icon: CheckCircle2 },
  { id: 'cancelled', label: 'Zrušené', color: 'red', icon: X },
  { id: 'archived', label: 'Archív', color: 'silver', icon: Clock },
  { id: 'removed', label: 'Odstránené', color: 'red', icon: X },
];


function App() {
  const params = new URLSearchParams(window.location.search);
  const watchToken = params.get('watch');
  const liveTournamentToken = params.get('live');
  const inviteToken = params.get('invite');
  const tabletMode = params.get('tablet') === '1';
  const invitationProcessed = useRef(false);

  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authMode, setAuthMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const [page, setPage] = useState('Prehľad');
  const [club, setClub] = useState(null);
  const [role, setRole] = useState('viewer');
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [platformClubs, setPlatformClubs] = useState([]);
  const [platformClubsLoading, setPlatformClubsLoading] = useState(false);
  const [platformAdminView, setPlatformAdminView] = useState('overview');
  const [platformClubSearch, setPlatformClubSearch] = useState('');
  const [selectedPlatformClubId, setSelectedPlatformClubId] = useState(null);
  const [platformManagedClubId, setPlatformManagedClubId] = useState(null);
  const [platformClubEditName, setPlatformClubEditName] = useState('');
  const [platformClubSaving, setPlatformClubSaving] = useState(false);
  const [platformClubRequests, setPlatformClubRequests] = useState([]);
  const [platformClubRequestsLoading, setPlatformClubRequestsLoading] = useState(false);
  const [platformRequestActionId, setPlatformRequestActionId] = useState(null);
  const [platformRequestNote, setPlatformRequestNote] = useState('');
  const [players, setPlayers] = useState([]);
  const [tournaments, setTournaments] = useState([]);
  const [registrations, setRegistrations] = useState([]);
  const [search, setSearch] = useState('');
  const [playerName, setPlayerName] = useState('');
  const [playerNickname, setPlayerNickname] = useState('');
  const [playerEmail, setPlayerEmail] = useState('');
  const [tournamentFilter, setTournamentFilter] = useState('all');
  const [showTournamentForm, setShowTournamentForm] = useState(false);
  const [editingTournament, setEditingTournament] = useState(null);
  const [tournamentForm, setTournamentForm] = useState(emptyTournament);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [registrationBusy, setRegistrationBusy] = useState(null);
  const [linkingPlayer, setLinkingPlayer] = useState(null);
  const [standalonePlayer, setStandalonePlayer] = useState(null);
  const [standaloneMatches, setStandaloneMatches] = useState([]);
  const [standaloneParticipants, setStandaloneParticipants] = useState({});
  const [headToHeadPlayer, setHeadToHeadPlayer] = useState(null);
  const [headToHeadMatches, setHeadToHeadMatches] = useState([]);
  const [headToHeadBusy, setHeadToHeadBusy] = useState(false);
  const [standaloneBusy, setStandaloneBusy] = useState(false);
  const [standaloneView, setStandaloneView] = useState('profile');
  const [profileEditName, setProfileEditName] = useState('');
  const [profileEditNickname, setProfileEditNickname] = useState('');
  const [profileEditBusy, setProfileEditBusy] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const avatarInputRef = useRef(null);
  const [availableClubs, setAvailableClubs] = useState([]);
  const [membershipRequests, setMembershipRequests] = useState([]);
  const [myMembershipRequests, setMyMembershipRequests] = useState([]);
  const [myInvitations, setMyInvitations] = useState([]);
  const [selectedClubToJoin, setSelectedClubToJoin] = useState('');
  const [invitationEmail, setInvitationEmail] = useState('');
  const [membershipBusy, setMembershipBusy] = useState(false);

  // Zakladanie klubu cez centrálnu databázu hráčov
  const [clubCreationName, setClubCreationName] = useState('');
  const [clubCreationType, setClubCreationType] = useState('team');
  const [clubCreationRequest, setClubCreationRequest] = useState(null);
  const [clubCreationPlayers, setClubCreationPlayers] = useState([]);
  const [clubCreationSearch, setClubCreationSearch] = useState('');
  const [clubCreationSearchResults, setClubCreationSearchResults] = useState([]);
  const [clubCreationSelectedPlayers, setClubCreationSelectedPlayers] = useState([]);
  const [clubCreationInvitations, setClubCreationInvitations] = useState([]);
  const [myClubCreationInvitations, setMyClubCreationInvitations] = useState([]);
  const [clubCreationBusy, setClubCreationBusy] = useState(false);
  const [clubCreationSearchBusy, setClubCreationSearchBusy] = useState(false);

  const [matchPlayer1, setMatchPlayer1] = useState('');
  const [matchPlayer2, setMatchPlayer2] = useState('');
  const [matchStarted, setMatchStarted] = useState(false);
  const [liveMatchId, setLiveMatchId] = useState(null);
  const [publicMatchUrl, setPublicMatchUrl] = useState('');
  const [publicTournamentLinks, setPublicTournamentLinks] = useState({});
  const [publicTournamentLinkBusy, setPublicTournamentLinkBusy] = useState(null);
  const [publicLinkError, setPublicLinkError] = useState('');
  const [publicLinkLoading, setPublicLinkLoading] = useState(false);
  const [startingMatch, setStartingMatch] = useState(false);

  // Správa skupín a playoff turnaja
  const [managingTournamentId, setManagingTournamentId] = useState(null);
  const [tournamentGroups, setTournamentGroups] = useState([]);
  const [tournamentMatches, setTournamentMatches] = useState([]);
  const [groupCount, setGroupCount] = useState(1);
  const [qualifiersPerGroup, setQualifiersPerGroup] = useState('4');
  const [competitionRules, setCompetitionRules] = useState({ game_rule: 'double_out', legs_per_match: 3, sets_per_match: 1 });
  const [structureLoading, setStructureLoading] = useState(false);
  const [structureBusy, setStructureBusy] = useState(false);
  const [forfeitBusyId, setForfeitBusyId] = useState(null);

  // Globálny SUPERADMIN môže spravovať vybraný klub bez klubového členstva.
  const canManagePlayers = isSuperAdmin || role === 'admin' || role === 'owner';
  const canManageTournaments = isSuperAdmin || role === 'admin' || role === 'owner';
  const canConfirmForfeit = isSuperAdmin || role === 'admin' || role === 'owner' || role === 'organizer';

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    supabase.auth.getSession().then(({ data, error }) => {
      if (error) setAuthError(error.message);
      setSession(data?.session || null);
      setLoading(false);
    });

    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });

    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session?.user) {
      setClub(null);
      setPlayers([]);
      setTournaments([]);
      setRegistrations([]);
      setRole('viewer');
      setStandalonePlayer(null);
      setStandaloneMatches([]);
      return;
    }

    // Pozvánku nikdy neprijímame automaticky po otvorení odkazu.
    // Hráč ju najprv uvidí vo svojom profile a sám zvolí Prijať alebo Odmietnuť.
    loadClub();
  }, [session]);

  function removeInviteFromUrl() {
    const url = new URL(window.location.href);
    url.searchParams.delete('invite');
    window.history.replaceState({}, '', url.toString());
  }

  async function acceptInvitation() {
    if (!inviteToken || !session?.user || invitationProcessed.current) return;

    invitationProcessed.current = true;
    setLoading(true);
    setMessage('');

    const { error } = await supabase.rpc('accept_club_invitation', {
      p_token: inviteToken,
    });

    removeInviteFromUrl();

    if (error) {
      setMessage('Pozvánku sa nepodarilo prijať: ' + error.message);
      setLoading(false);
      await loadClub();
      return;
    }

    setMessage('Pozvánka bola úspešne prijatá. Vitaj v klube!');
    await loadClub();
  }

  async function loadPlatformClubs() {
    setPlatformClubsLoading(true);
    const { data, error } = await supabase
      .from('clubs')
      .select('id, name, approval_status, created_by')
      .order('name');
    if (error) {
      setMessage('Zoznam klubov sa nepodarilo načítať: ' + error.message);
      setPlatformClubs([]);
    } else {
      setPlatformClubs(data || []);
    }
    setPlatformClubsLoading(false);
  }

  async function openPlatformClub(clubItem) {
    if (!isSuperAdmin || !clubItem?.id) return;
    setMessage('');
    setPlatformManagedClubId(clubItem.id);
    setClub({ id: clubItem.id, name: clubItem.name || 'Klub' });
    // SUPERADMIN má globálne oprávnenie; rolu nemeníme ani ho nepridávame do klubu.
    await Promise.all([
      loadPlayers(clubItem.id),
      loadTournaments(clubItem.id),
      loadRegistrations(clubItem.id),
    ]);
    await loadClubMembershipRequests(clubItem.id);
    setPage('Prehľad');
  }

  function returnToPlatformClubs() {
    if (!isSuperAdmin) return;
    setPlatformManagedClubId(null);
    setClub(null);
    setPlayers([]);
    setTournaments([]);
    setRegistrations([]);
    setMembershipRequests([]);
    setPage('Kluby');
    loadPlatformClubs();
  }

  async function loadPlatformClubRequests() {
    setPlatformClubRequestsLoading(true);
    const { data, error } = await supabase
      .from('club_creation_requests')
      .select('id, requested_by, requested_name, organization_type, status, created_at, submitted_at, review_note')
      .eq('status', 'pending')
      .not('submitted_at', 'is', null)
      .order('created_at', { ascending: true });

    if (error) {
      setMessage('Žiadosti o založenie klubu sa nepodarilo načítať: ' + error.message);
      setPlatformClubRequests([]);
      setPlatformClubRequestsLoading(false);
      return;
    }

    const requests = data || [];
    if (!requests.length) {
      setPlatformClubRequests([]);
      setPlatformClubRequestsLoading(false);
      return;
    }

    const requestIds = requests.map(item => item.id);
    const { data: invitedRows, error: invitedError } = await supabase
      .from('club_creation_request_players')
      .select('id, request_id, player_id, status, invited_at, responded_at')
      .in('request_id', requestIds)
      .order('invited_at', { ascending: true });

    if (invitedError) {
      setMessage('Žiadosti sa načítali, ale pozvaných hráčov sa nepodarilo načítať: ' + invitedError.message);
    }

    const grouped = new Map();
    (invitedRows || []).forEach(row => {
      if (!grouped.has(row.request_id)) grouped.set(row.request_id, []);
      grouped.get(row.request_id).push(row);
    });
    setPlatformClubRequests(requests.map(item => ({
      ...item,
      invitedPlayers: grouped.get(item.id) || [],
    })));
    setPlatformClubRequestsLoading(false);
  }

  async function reviewPlatformClubRequest(requestId, approve) {
    if (!isSuperAdmin || !requestId || platformRequestActionId) return;
    setPlatformRequestActionId(requestId);
    setMessage('');
    const rpcName = approve ? 'approve_club_creation_request' : 'reject_club_creation_request';
    const rpcArgs = approve
      ? { p_request_id: requestId }
      : { p_request_id: requestId, p_note: platformRequestNote.trim() || 'Žiadosť zamietnutá administrátorom platformy.' };
    const { error } = await supabase.rpc(rpcName, rpcArgs);
    if (error) {
      setMessage((approve ? 'Žiadosť sa nepodarilo schváliť: ' : 'Žiadosť sa nepodarilo zamietnuť: ') + error.message);
    } else {
      setMessage(approve ? 'Žiadosť o založenie klubu bola schválená.' : 'Žiadosť o založenie klubu bola zamietnutá.');
      setPlatformRequestNote('');
      await Promise.all([loadPlatformClubRequests(), loadPlatformClubs()]);
    }
    setPlatformRequestActionId(null);
  }

  async function savePlatformClubName() {
    const selected = platformClubs.find(item => item.id === selectedPlatformClubId);
    const nextName = platformClubEditName.trim();
    if (!selected) return;
    if (!nextName) {
      setMessage('Názov klubu nemôže byť prázdny.');
      return;
    }
    if (nextName === selected.name) {
      setMessage('Názov klubu nebol zmenený.');
      return;
    }
    setPlatformClubSaving(true);
    setMessage('');
    const { error } = await supabase
      .from('clubs')
      .update({ name: nextName })
      .eq('id', selected.id);
    if (error) {
      setMessage('Názov klubu sa nepodarilo uložiť: ' + error.message);
    } else {
      setMessage('Názov klubu bol úspešne uložený.');
      await loadPlatformClubs();
    }
    setPlatformClubSaving(false);
  }

  useEffect(() => {
    const selected = platformClubs.find(item => item.id === selectedPlatformClubId);
    setPlatformClubEditName(selected?.name || '');
  }, [selectedPlatformClubId, platformClubs]);

  async function loadClub() {
    if (!session?.user?.id) return;

    setLoading(true);
    setMessage('');

    try {
      // SUPERADMIN zostáva samostatným oprávnením.
      const { data: superAdminResult, error: superAdminError } =
        await supabase.rpc('is_super_admin');
      setIsSuperAdmin(!superAdminError && superAdminResult === true);

      const { data, error } = await supabase
        .from('club_members')
        .select('club_id, role, clubs(id, name)')
        .eq('user_id', session.user.id)
        .is('left_at', null)
        .limit(1)
        .maybeSingle();

      if (error) {
        setMessage('Nepodarilo sa načítať členstvo: ' + error.message);
        return;
      }

      if (!data) {
        setClub(null);
        setPlayers([]);
        setTournaments([]);
        setRegistrations([]);
        setRole('player');
        await loadStandaloneData();
        return;
      }

      setClub({
        id: data.club_id,
        name: data.clubs?.name || 'Sibírka',
      });
      setRole((data.role || 'viewer').toLowerCase());

      await Promise.all([
        loadPlayers(),
        loadTournaments(data.club_id),
      ]);

      await loadRegistrations(data.club_id);

      // Bežný hráč používa rovnaké osobné hráčske centrum na Androide aj iPhone,
      // aj keď je zároveň členom klubu. Klubová správa zostáva pre admin/owner/organizer.
      if (!isSuperAdmin && !['admin', 'owner', 'organizer'].includes(String(data.role || '').toLowerCase())) {
        await loadStandaloneData();
      }

      if (['admin', 'owner'].includes(String(data.role || '').toLowerCase())) {
        await loadClubMembershipRequests(data.club_id);
      } else {
        setMembershipRequests([]);
      }
    } catch (error) {
      console.error('Šípky Pro – chyba pri načítaní klubu:', error);
      setMessage('Aplikáciu sa nepodarilo načítať: ' + (error?.message || 'Neznáma chyba'));
    } finally {
      setLoading(false);
    }
  }

  async function loadClubMembershipRequests(clubId = club?.id) {
    if (!clubId) return;
    const { data, error } = await supabase
      .from('club_membership_requests')
      .select('id, club_id, player_id, user_id, status, created_at, players(id, name, nickname)')
      .eq('club_id', clubId)
      .eq('status', 'pending')
      .order('created_at', { ascending: true });
    if (error) {
      setMessage('Žiadosti o členstvo sa nepodarilo načítať: ' + error.message);
      return;
    }
    setMembershipRequests(data || []);
  }

  async function loadStandaloneMembershipData() {
    const emailAddress = String(session?.user?.email || '').toLowerCase();
    const [{ data: clubs, error: clubsError }, { data: requests, error: requestsError }, { data: invitations, error: invitationsError }] = await Promise.all([
      supabase.from('clubs').select('id, name').order('name'),
      supabase.from('club_membership_requests').select('id, club_id, status, created_at, clubs(name)').eq('user_id', session.user.id).order('created_at', { ascending: false }),
      supabase.from('club_invitations').select('id, club_id, invite_token, invited_email, role, created_at, expires_at, accepted_at, declined_at, clubs(name)').ilike('invited_email', emailAddress).is('accepted_at', null).is('declined_at', null).order('created_at', { ascending: false }),
    ]);
    if (clubsError) setMessage('Zoznam klubov sa nepodarilo načítať: ' + clubsError.message);
    else setAvailableClubs(clubs || []);
    if (requestsError) setMessage('Tvoje žiadosti sa nepodarilo načítať: ' + requestsError.message);
    else setMyMembershipRequests(requests || []);
    if (invitationsError) setMessage('Pozvánky sa nepodarilo načítať: ' + invitationsError.message);
    else setMyInvitations(invitations || []);
  }

  async function requestClubMembership() {
    if (!selectedClubToJoin) return;
    setMembershipBusy(true);
    const { error } = await supabase.rpc('request_club_membership', { p_club_id: selectedClubToJoin });
    if (error) setMessage('Žiadosť sa nepodarilo odoslať: ' + error.message);
    else {
      setMessage('Žiadosť o členstvo bola odoslaná. Čaká na schválenie administrátorom klubu.');
      await loadStandaloneMembershipData();
    }
    setMembershipBusy(false);
  }

  async function respondToClubInvitation(token, accept) {
    setMembershipBusy(true);
    const { error } = await supabase.rpc(accept ? 'accept_club_invitation' : 'reject_club_invitation', { p_token: token });
    if (error) setMessage((accept ? 'Pozvánku sa nepodarilo prijať: ' : 'Pozvánku sa nepodarilo odmietnuť: ') + error.message);
    else if (accept) {
      setMessage('Pozvánka bola prijatá. Členstvo je aktívne.');
      await loadClub();
    } else {
      setMessage('Pozvánka bola odmietnutá.');
      await loadStandaloneMembershipData();
    }
    setMembershipBusy(false);
  }

  async function reviewMembershipRequest(requestId, approve) {
    setMembershipBusy(true);
    const { error } = await supabase.rpc('review_club_membership_request', {
      p_request_id: requestId,
      p_approve: approve,
    });
    if (error) setMessage('Žiadosť sa nepodarilo vybaviť: ' + error.message);
    else {
      setMessage(approve ? 'Žiadosť bola schválená.' : 'Žiadosť bola zamietnutá.');
      await loadClubMembershipRequests();
      await loadPlayers();
    }
    setMembershipBusy(false);
  }

  async function invitePlayerByEmail(event) {
    event.preventDefault();
    if (!invitationEmail.trim() || !club?.id) return;
    setMembershipBusy(true);
    const { data: token, error } = await supabase.rpc('create_club_invitation', {
      p_club_id: club.id,
      p_email: invitationEmail.trim().toLowerCase(),
      p_role: 'viewer',
    });
    if (error) setMessage('Pozvánku sa nepodarilo vytvoriť: ' + error.message);
    else {
      const inviteUrl = `${window.location.origin}${window.location.pathname}?invite=${token}`;
      try {
        await navigator.clipboard.writeText(inviteUrl);
        setMessage('Pozvánka bola vytvorená a odkaz skopírovaný. Pošli ho hráčovi.');
      } catch {
        setMessage('Pozvánka bola vytvorená. Odkaz: ' + inviteUrl);
      }
      setInvitationEmail('');
    }
    setMembershipBusy(false);
  }

  // Načíta žiadosť zakladateľa a pozvánky, ktoré čakajú na potvrdenie hráča.
  async function loadClubCreationData(playerId = standalonePlayer?.id) {
    if (!session?.user?.id) return;

    const { data: request, error: requestError } = await supabase
      .from('club_creation_requests')
      .select('id, requested_name, organization_type, status, submitted_at, created_at')
      .eq('requested_by', session.user.id)
      .eq('status', 'pending')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (requestError) {
      setMessage('Žiadosť o založenie klubu sa nepodarilo načítať: ' + requestError.message);
    }

    setClubCreationRequest(request || null);
    setClubCreationName(request?.requested_name || '');
    setClubCreationType(request?.organization_type || 'team');

    if (request?.id) {
      const { data: rows, error: rowsError } = await supabase
        .from('club_creation_request_players')
        .select('id, request_id, player_id, status, invited_at, responded_at')
        .eq('request_id', request.id)
        .order('invited_at', { ascending: true });

      if (rowsError) {
        setMessage('Zoznam pozvaných hráčov sa nepodarilo načítať: ' + rowsError.message);
        setClubCreationPlayers([]);
        setClubCreationInvitations([]);
      } else {
        setClubCreationPlayers(rows || []);
        setClubCreationInvitations(rows || []);
      }
    } else {
      setClubCreationPlayers([]);
      setClubCreationInvitations([]);
    }

    if (playerId) {
      const { data: received, error: receivedError } = await supabase
        .from('club_creation_request_players')
        .select('id, request_id, player_id, status, invited_at')
        .eq('player_id', playerId)
        .eq('status', 'pending')
        .order('invited_at', { ascending: false });

      if (receivedError) {
        setMessage('Pozvánky na založenie klubu sa nepodarilo načítať: ' + receivedError.message);
        setMyClubCreationInvitations([]);
      } else {
        setMyClubCreationInvitations(received || []);
      }
    } else {
      setMyClubCreationInvitations([]);
    }
  }

  async function createClubCreationRequest(event) {
    event.preventDefault();
    if (!standalonePlayer?.id) {
      setMessage('Najskôr si vytvor vlastný hráčsky profil.');
      return;
    }
    if (clubCreationRequest) {
      setMessage('Už máš rozpracovanú žiadosť o založenie klubu.');
      return;
    }
    if (clubCreationName.trim().length < 2) {
      setMessage('Zadaj názov klubu alebo občianskeho združenia.');
      return;
    }

    setClubCreationBusy(true);
    setMessage('');
    const { data, error } = await supabase.rpc('create_club_creation_request', {
      p_name: clubCreationName.trim(),
      p_type: clubCreationType,
    });

    if (error) {
      setMessage('Žiadosť o založenie klubu sa nepodarilo vytvoriť: ' + error.message);
    } else {
      setMessage('Žiadosť bola vytvorená. Teraz vyber hráčov z centrálnej databázy.');
      await loadClubCreationData();
    }
    setClubCreationBusy(false);
  }

  async function searchClubCreationPlayers(event) {
    event?.preventDefault?.();
    if (clubCreationSearch.trim().length < 2) {
      setMessage('Zadaj aspoň 2 znaky mena alebo priezviska.');
      return;
    }
    setClubCreationSearchBusy(true);
    const { data, error } = await supabase.rpc('get_available_players_for_club_creation', {
      p_search: clubCreationSearch.trim(),
    });
    if (error) {
      setMessage('Vyhľadávanie hráčov zlyhalo: ' + error.message);
      setClubCreationSearchResults([]);
    } else {
      setClubCreationSearchResults(current => {
        const merged = new Map(current.map(player => [player.id, player]));
        (data || []).forEach(player => merged.set(player.id, player));
        return [...merged.values()];
      });
      if (!(data || []).length) setMessage('Nenašli sa žiadni voľní hráči. Hráč musí mať vlastný účet a nesmie byť členom iného klubu.');
    }
    setClubCreationSearchBusy(false);
  }

  function toggleClubCreationPlayer(player) {
    setClubCreationSelectedPlayers(current =>
      current.some(item => item.id === player.id)
        ? current.filter(item => item.id !== player.id)
        : [...current, player]
    );
  }

  async function inviteSelectedClubCreationPlayers() {
    if (!clubCreationRequest?.id || !clubCreationSelectedPlayers.length) return;
    setClubCreationBusy(true);
    setMessage('');
    const failures = [];
    let invited = 0;

    for (const player of clubCreationSelectedPlayers) {
      const alreadyInvited = clubCreationPlayers.some(row => row.player_id === player.id);
      if (alreadyInvited) continue;
      const { error } = await supabase.rpc('invite_player_to_club_creation', {
        p_request_id: clubCreationRequest.id,
        p_player_id: player.id,
      });
      if (error) failures.push(`${player.name}: ${error.message}`);
      else invited += 1;
    }

    setClubCreationSelectedPlayers([]);
    await loadClubCreationData();
    setMessage(
      failures.length
        ? `Odoslaných pozvánok: ${invited}. Niektoré sa nepodarilo odoslať: ${failures.join(' | ')}`
        : invited
          ? `Odoslaných pozvánok: ${invited}. Každý hráč musí pozvánku potvrdiť vo svojom účte.`
          : 'Vybraní hráči už boli pozvaní.'
    );
    setClubCreationBusy(false);
  }

  async function respondToClubCreationInvitation(invitationId, accept) {
    setClubCreationBusy(true);
    const { error } = await supabase.rpc('respond_to_club_creation_invitation', {
      p_invitation_id: invitationId,
      p_accept: accept,
    });
    if (error) {
      setMessage('Odpoveď na pozvánku sa nepodarila uložiť: ' + error.message);
    } else {
      setMessage(accept ? 'Pozvánku si potvrdil.' : 'Pozvánku si odmietol.');
      await loadClubCreationData();
    }
    setClubCreationBusy(false);
  }

  async function submitClubCreationRequest() {
    if (!clubCreationRequest?.id) return;
    const accepted = clubCreationPlayers.filter(row => row.status === 'accepted');
    if (!accepted.some(row => row.player_id === standalonePlayer?.id)) {
      setMessage('Pred odoslaním musíš potvrdiť aj vlastnú účasť ako zakladateľ.');
      return;
    }
    if (accepted.length < 5) {
      setMessage(`Potrebných je minimálne 5 potvrdených hráčov. Aktuálne: ${accepted.length}.`);
      return;
    }

    if (!window.confirm('Odoslať žiadosť asociácii na kontrolu a schválenie? Po odoslaní už nebude možné meniť zoznam hráčov.')) return;

    setClubCreationBusy(true);
    const { error } = await supabase.rpc('submit_club_creation_request', {
      p_request_id: clubCreationRequest.id,
    });
    if (error) {
      setMessage('Žiadosť sa nepodarilo odoslať asociácii: ' + error.message);
    } else {
      setMessage('Žiadosť bola odoslaná asociácii na kontrolu a schválenie.');
      await loadClubCreationData();
    }
    setClubCreationBusy(false);
  }

  // Samostatný hráč má vlastný profil a prístup iba k verejným turnajom a svojim zápasom.
  async function loadStandaloneData() {
    const userId = session?.user?.id;
    if (!userId) return;

    const { data: profile, error: profileError } = await supabase
      .from('players')
      .select('id, club_id, name, nickname, active, user_id, avatar_url')
      .or(`user_id.eq.${userId},auth_user_id.eq.${userId}`)
      .limit(1)
      .maybeSingle();

    if (profileError) {
      setMessage('Profil hráča sa nepodarilo načítať: ' + profileError.message);
    }
    setStandalonePlayer(profile || null);
    setProfileEditName(profile?.name || '');
    setProfileEditNickname(profile?.nickname || '');
    // Zoznam hráčov je spoločný pre klubových aj voľných hráčov.
    await loadPlayers();

    const { data: publicTournaments, error: tournamentError } = await supabase
      .from('tournaments')
      .select('*')
      .neq('status', 'cancelled')
      .order('event_date', { ascending: true });

    if (tournamentError) {
      setMessage('Verejné turnaje sa nepodarilo načítať: ' + tournamentError.message);
      setTournaments([]);
    } else {
      setTournaments(publicTournaments || []);
      // Verejné mená potvrdených účastníkov načítame cez bezpečnú RPC funkciu.
      const participantEntries = await Promise.all((publicTournaments || []).map(async tournament => {
        const { data, error } = await supabase.rpc('get_public_tournament_participants', {
          p_tournament_id: tournament.id,
        });
        if (error) {
          console.error('Účastníkov turnaja sa nepodarilo načítať:', error);
          return [tournament.id, []];
        }
        return [tournament.id, data || []];
      }));
      setStandaloneParticipants(Object.fromEntries(participantEntries));
    }

    if (profile?.id) {
      const { data: myRegs, error: regError } = await supabase
        .from('tournament_registrations')
        .select('id, tournament_id, player_id, group_id, status, registered_at, players(id, name, nickname, user_id)')
        .eq('player_id', profile.id)
        .in('status', ['registered', 'confirmed', 'waitlist']);
      if (regError) setMessage('Tvoje turnajové prihlášky sa nepodarilo načítať: ' + regError.message);
      setRegistrations(myRegs || []);

      const { data: matches, error: matchError } = await supabase
        .from('matches')
        .select('id, tournament_id, player1_id, player2_id, score1, score2, winner_id, status, round_number, match_number, tournaments(name, event_date)')
        .or(`player1_id.eq.${profile.id},player2_id.eq.${profile.id}`)
        .order('round_number', { ascending: false });
      if (matchError) setMessage('Históriu zápasov sa nepodarilo načítať: ' + matchError.message);
      setStandaloneMatches(matches || []);
    } else {
      setRegistrations([]);
      setStandaloneMatches([]);
    }
    await loadStandaloneMembershipData();
    await loadClubCreationData(profile?.id);
  }

  async function openHeadToHead(player) {
    if (!standalonePlayer?.id || !player?.player_id) return;
    setHeadToHeadPlayer(player);
    setHeadToHeadMatches([]);
    setHeadToHeadBusy(true);
    const myId = standalonePlayer.id;
    const opponentId = player.player_id;
    const { data, error } = await supabase
      .from('matches')
      .select('id, tournament_id, player1_id, player2_id, score1, score2, winner_id, status, round_number, match_number, tournaments(name, event_date)')
      .or(`and(player1_id.eq.${myId},player2_id.eq.${opponentId}),and(player1_id.eq.${opponentId},player2_id.eq.${myId})`)
      .in('status', ['completed', 'finished'])
      .order('round_number', { ascending: false });
    if (error) {
      setMessage('Vzájomné zápasy sa nepodarilo načítať: ' + error.message);
    } else {
      setHeadToHeadMatches(data || []);
    }
    setHeadToHeadBusy(false);
  }

  async function createStandaloneProfile(event) {
    event.preventDefault();
    if (!session?.user?.id || !playerName.trim()) return;
    setStandaloneBusy(true);
    const { data, error } = await supabase.from('players').insert({
      club_id: null,
      name: playerName.trim(),
      nickname: playerNickname.trim() || null,
      active: true,
      user_id: session.user.id,
    }).select('id, club_id, name, nickname, active, user_id, avatar_url').single();
    if (error) {
      setMessage('Profil sa nepodarilo vytvoriť: ' + error.message);
    } else {
      setStandalonePlayer(data);
      setProfileEditName(data.name || '');
      setProfileEditNickname(data.nickname || '');
      setPlayers([data]);
      setMessage('Hráčsky profil bol vytvorený. Môžeš sa prihlasovať na otvorené turnaje.');
      await loadStandaloneData();
    }
    setStandaloneBusy(false);
  }

  async function saveStandaloneProfile(event) {
    event?.preventDefault?.();
    if (!standalonePlayer?.id || !profileEditName.trim()) return;
    setProfileEditBusy(true);
    const { data, error } = await supabase.from('players').update({
      name: profileEditName.trim(),
      nickname: profileEditNickname.trim() || null,
    }).eq('id', standalonePlayer.id).select('id, club_id, name, nickname, active, user_id, avatar_url').single();
    if (error) setMessage('Profil sa nepodarilo uložiť: ' + error.message);
    else {
      setStandalonePlayer(data);
      setPlayers([data]);
      setMessage('Hráčsky profil bol aktualizovaný.');
    }
    setProfileEditBusy(false);
  }

  async function uploadStandaloneAvatar(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !standalonePlayer?.id || !session?.user?.id) return;
    if (!file.type.startsWith('image/')) { setMessage('Vyber obrázok vo formáte JPG, PNG alebo WebP.'); return; }
    if (file.size > 5 * 1024 * 1024) { setMessage('Fotografia môže mať najviac 5 MB.'); return; }
    setAvatarBusy(true);
    const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
    const path = `${session.user.id}/${standalonePlayer.id}.${ext}`;
    const { error: uploadError } = await supabase.storage.from('player-avatars').upload(path, file, { upsert: true, contentType: file.type, cacheControl: '3600' });
    if (uploadError) {
      setMessage('Fotografiu sa nepodarilo nahrať: ' + uploadError.message);
      setAvatarBusy(false);
      return;
    }
    const { data: publicData } = supabase.storage.from('player-avatars').getPublicUrl(path);
    const avatarUrl = `${publicData.publicUrl}${publicData.publicUrl.includes('?') ? '&' : '?'}v=${Date.now()}`;
    const { data, error } = await supabase.from('players').update({ avatar_url: avatarUrl }).eq('id', standalonePlayer.id).select('id, club_id, name, nickname, active, user_id, avatar_url').single();
    if (error) setMessage('Fotografia sa nahrala, ale profil sa nepodarilo aktualizovať: ' + error.message);
    else { setStandalonePlayer(data); setPlayers([data]); setMessage('Profilová fotografia bola uložená.'); }
    setAvatarBusy(false);
  }

  async function removeStandaloneAvatar() {
    if (!standalonePlayer?.id || !standalonePlayer.avatar_url) return;
    setAvatarBusy(true);
    const marker = '/player-avatars/';
    const index = standalonePlayer.avatar_url.indexOf(marker);
    if (index >= 0) {
      const path = decodeURIComponent(standalonePlayer.avatar_url.slice(index + marker.length).split('?')[0]);
      const { error: storageError } = await supabase.storage.from('player-avatars').remove([path]);
      if (storageError) { setMessage('Fotografiu sa nepodarilo odstrániť: ' + storageError.message); setAvatarBusy(false); return; }
    }
    const { data, error } = await supabase.from('players').update({ avatar_url: null }).eq('id', standalonePlayer.id).select('id, club_id, name, nickname, active, user_id, avatar_url').single();
    if (error) setMessage('Odkaz na fotografiu sa nepodarilo odstrániť: ' + error.message);
    else { setStandalonePlayer(data); setPlayers([data]); setMessage('Profilová fotografia bola odstránená.'); }
    setAvatarBusy(false);
  }

  async function registerStandaloneForTournament(tournament) {
    if (!standalonePlayer?.id) {
      setMessage('Najskôr si vytvor hráčsky profil.');
      return;
    }
    setRegistrationBusy(tournament.id);
    const already = registrations.find(r => r.tournament_id === tournament.id && ['registered', 'confirmed', 'waitlist'].includes(r.status));
    if (already) {
      setMessage('Na tento turnaj už máš aktívnu prihlášku.');
      setRegistrationBusy(null);
      return;
    }
    const { count, error: countError } = await supabase
      .from('tournament_registrations')
      .select('id', { count: 'exact', head: true })
      .eq('tournament_id', tournament.id)
      .in('status', ['registered', 'confirmed']);
    if (countError) {
      setMessage('Kapacitu turnaja sa nepodarilo overiť: ' + countError.message);
      setRegistrationBusy(null);
      return;
    }
    const full = tournament.max_players != null && (count || 0) >= Number(tournament.max_players);
    const { error } = await supabase.from('tournament_registrations').insert({
      tournament_id: tournament.id,
      player_id: standalonePlayer.id,
      status: full ? 'waitlist' : 'confirmed',
    });
    if (error) setMessage('Prihlásenie sa nepodarilo: ' + error.message);
    else {
      setMessage(full ? 'Turnaj je plný. Zaradili sme ťa na čakaciu listinu.' : 'Na turnaj si úspešne prihlásený.');
      await loadStandaloneData();
    }
    setRegistrationBusy(null);
  }

  async function cancelStandaloneRegistration(tournament) {
    const registration = registrations.find(r => r.tournament_id === tournament.id && ['registered', 'confirmed', 'waitlist'].includes(r.status));
    if (!registration) return;
    if (!window.confirm(`Naozaj sa chceš odhlásiť z turnaja ${tournament.name}?`)) return;
    setRegistrationBusy(tournament.id);
    const { error } = await supabase.from('tournament_registrations')
      .update({ status: 'cancelled', updated_at: new Date().toISOString() })
      .eq('id', registration.id);
    if (error) setMessage('Odhlásenie sa nepodarilo: ' + error.message);
    else { setMessage('Z turnaja si bol odhlásený.'); await loadStandaloneData(); }
    setRegistrationBusy(null);
  }

  // Jednotný centrálny adresár hráčov pre všetkých používateľov platformy.
  // Oprávnenia na úpravu hráčov zostávajú oddelené v canManagePlayers.
  async function loadPlayers() {
    const { data, error } = await supabase
      .from('players')
      .select('id, club_id, name, nickname, active, user_id, auth_user_id')
      .order('name');

    if (error) {
      setMessage('Spoločný zoznam hráčov sa nepodarilo načítať. Skontroluj RLS SELECT oprávnenie pre verejné údaje hráčov: ' + error.message);
      setPlayers([]);
    } else {
      setPlayers(data || []);
    }
  }

  async function loadTournaments(clubId = club?.id) {
    if (!clubId) return;

    const { data, error } = await supabase
      .from('tournaments')
      .select('*')
      .eq('club_id', clubId)
      .order('event_date', { ascending: true });

    if (error) {
      setMessage('Chyba pri načítaní turnajov: ' + error.message);
    } else {
      setTournaments(data || []);
    }
  }

  async function loadRegistrations(clubId = club?.id) {
    if (!clubId) return;

    const { data: tournamentRows, error: tournamentError } = await supabase
      .from('tournaments')
      .select('id')
      .eq('club_id', clubId);

    if (tournamentError) {
      setMessage('Nepodarilo sa načítať turnaje pre registrácie: ' + tournamentError.message);
      return;
    }

    const ids = (tournamentRows || []).map(t => t.id);

    if (!ids.length) {
      setRegistrations([]);
      return;
    }

    const { data, error } = await supabase
      .from('tournament_registrations')
      .select('id, tournament_id, player_id, group_id, status, registered_at, players(id, name, nickname, user_id)')
      .in('tournament_id', ids)
      .order('registered_at', { ascending: true });

    if (error) {
      setMessage('Nepodarilo sa načítať prihlášky: ' + error.message);
      return;
    }

    // Mená účastníkov načítame cez bezpečnú RPC funkciu, ktorá vráti iba hráčov
    // prihlásených do turnajov daného klubu. Tým sa obíde obmedzenie RLS pre voľných hráčov.
    const { data: resolvedNames, error: namesError } = await supabase.rpc('get_tournament_player_names_for_club', { p_club_id: clubId });
    const rpcPlayersById = Object.fromEntries((namesError ? [] : (resolvedNames || [])).map(player => [String(player.player_id), player]));

    // Záložné načítanie podľa player_id; RLS môže vrátiť iba hráčov viditeľných aktuálnemu používateľovi.
    const playerIds = [...new Set((data || []).map(row => row.player_id).filter(Boolean))];
    let playersById = {};
    if (playerIds.length) {
      const { data: playerRows, error: playerRowsError } = await supabase
        .from('players')
        .select('id, name, nickname')
        .in('id', playerIds);
      if (!playerRowsError) {
        playersById = Object.fromEntries((playerRows || []).map(player => [String(player.id), player]));
      }
    }

    const enrichedRegistrations = (data || []).map(row => {
      const joinedPlayer = Array.isArray(row.players) ? row.players[0] : row.players;
      const directPlayer = playersById[String(row.player_id)];
      const rpcPlayer = rpcPlayersById[String(row.player_id)];
      return {
        ...row,
        players: joinedPlayer?.name
          ? joinedPlayer
          : (rpcPlayer || directPlayer || joinedPlayer || null),
      };
    });
    setRegistrations(enrichedRegistrations);
  }

  async function refreshTournamentData() {
    await Promise.all([
      loadTournaments(),
      loadRegistrations(),
      loadPlayers(),
    ]);
  }

  async function setTournamentListState(tournament, nextState) {
    if (!canManageTournaments || !tournament) return;
    const labels = {
      archived: 'archivovať',
      active: 'obnoviť do aktuálnych turnajov',
      removed: 'odstrániť zo zoznamu',
    };
    const hasPlayedMatches = (await supabase.from('matches')
      .select('id', { count: 'exact', head: true })
      .eq('tournament_id', tournament.id)
      .in('status', ['completed', 'finished'])).count || 0;

    if (nextState === 'removed' && hasPlayedMatches > 0) {
      setMessage('Turnaj má odohrané zápasy. Trvalé vymazanie je zablokované; môžeš ho archivovať. Výsledky a štatistiky zostanú zachované.');
      return;
    }
    const verb = labels[nextState] || 'upraviť';
    if (!window.confirm(`Naozaj chceš ${verb} turnaj „${tournament.name}“? Zápasy, výsledky a štatistiky hráčov sa nebudú mazať.`)) return;

    const nextSettings = { ...(tournament.settings || {}), list_state: nextState };
    const { data, error } = await supabase.from('tournaments')
      .update({ settings: nextSettings })
      .eq('id', tournament.id)
      .select('id, settings')
      .single();
    if (error) {
      setMessage('Zmenu turnaja sa nepodarilo uložiť: ' + error.message);
      return;
    }
    setTournaments(current => current.map(item => item.id === tournament.id
      ? { ...item, settings: data.settings } : item));
    if (managingTournamentId === tournament.id && nextState !== 'active') {
      setManagingTournamentId(null);
      setTournamentGroups([]);
      setTournamentMatches([]);
    }
    setMessage(nextState === 'archived'
      ? 'Turnaj bol archivovaný. História a štatistiky zostali zachované.'
      : nextState === 'removed'
        ? 'Turnaj bol skrytý zo zoznamu. Dáta zápasov a štatistiky zostali zachované.'
        : 'Turnaj bol obnovený medzi aktuálne turnaje.');
  }

  async function handleAuth(event) {
    event.preventDefault();
    setAuthBusy(true);
    setAuthError('');

    const result = authMode === 'login'
      ? await supabase.auth.signInWithPassword({ email, password })
      : await supabase.auth.signUp({ email, password });

    if (result.error) {
      setAuthError(result.error.message);
    } else if (authMode === 'register' && !result.data.session) {
      setAuthError('Registrácia prebehla. Potvrď e-mail a potom sa prihlás. Pozvánkový odkaz zostane platný.');
    }

    setAuthBusy(false);
  }

  async function logout() {
    await supabase.auth.signOut();
    setPage('Prehľad');
    setMatchStarted(false);
    setLiveMatchId(null);
    setPublicMatchUrl('');
    setPublicLinkError('');
    setPublicLinkLoading(false);
  }

  async function addPlayer(event) {
    event.preventDefault();
    if (!canManagePlayers || !playerName.trim() || !club) return;

    const { data, error } = await supabase
      .from('players')
      .insert({
        club_id: club.id,
        name: playerName.trim(),
        nickname: playerNickname.trim() || null,
        active: true,
      })
      .select('id')
      .single();

    if (error) {
      setMessage('Hráča sa nepodarilo pridať: ' + error.message);
      return;
    }

    let linkMessage = '';

    if (playerEmail.trim()) {
      const { error: linkError } = await supabase.rpc('sp_link_player_account', {
        p_player_id: data.id,
        p_email: playerEmail.trim(),
      });

      if (linkError) {
        linkMessage = ' Hráč bol pridaný, ale účet sa nepodarilo prepojiť: ' + linkError.message;
      } else {
        linkMessage = ' Účet hráča bol úspešne prepojený.';
      }
    }

    setPlayerName('');
    setPlayerNickname('');
    setPlayerEmail('');
    setMessage('Hráč bol úspešne pridaný.' + linkMessage);
    await loadPlayers();
  }

  async function linkPlayerAccount(player) {
    if (!canManagePlayers) return;

    const playerEmailAddress = window.prompt(
      `Zadaj prihlasovací e-mail účtu Šípky Pro pre hráča ${player.name}:`
    );

    if (!playerEmailAddress?.trim()) return;

    setLinkingPlayer(player.id);

    const { error } = await supabase.rpc('sp_link_player_account', {
      p_player_id: player.id,
      p_email: playerEmailAddress.trim(),
    });

    if (error) {
      setMessage('Účet sa nepodarilo prepojiť: ' + error.message);
    } else {
      setMessage(`Účet bol úspešne prepojený s hráčom ${player.name}.`);
      await loadPlayers();
    }

    setLinkingPlayer(null);
  }

  async function togglePlayer(player) {
    if (!canManagePlayers) return;

    const { error } = await supabase
      .from('players')
      .update({ active: !player.active })
      .eq('id', player.id);

    if (error) {
      setMessage(error.message);
    } else {
      await loadPlayers();
    }
  }

  function openNewTournament() {
    if (!canManageTournaments) return;
    setEditingTournament(null);
    setTournamentForm({ ...emptyTournament, settings: { ...emptyTournament.settings } });
    setGroupCount(1);
    setQualifiersPerGroup('4');
    setShowTournamentForm(true);
  }

  function openEditTournament(item) {
    if (!canManageTournaments) return;

    setEditingTournament(item.id);
    setTournamentForm({
      name: item.name || '',
      game_type: item.game_type || '501',
      format: item.format || 'single_elimination',
      settings: { ...emptyTournament.settings, ...(item.settings || {}) },
      status: item.status || 'planned',
      event_date: item.event_date || '',
      start_time: item.start_time?.slice(0, 5) || '',
      registration_opens_at: toDateTimeLocal(item.registration_opens_at),
      registration_closes_at: toDateTimeLocal(item.registration_closes_at),
      max_players: item.max_players ?? 32,
      entry_fee: item.entry_fee ?? 0,
      location: item.location || '',
      board_count: item.board_count || 8,
    });
    setGroupCount(Number(item.settings?.group_count ?? (item.format === 'round_robin' ? 1 : 2)));
    setQualifiersPerGroup(String(item.settings?.qualifiers_per_group ?? 2));
    setShowTournamentForm(true);
  }

  async function saveTournament(event) {
    event.preventDefault();
    if (!canManageTournaments || !club || !tournamentForm.name.trim()) return;

    setBusy(true);

    const payload = {
      ...tournamentForm,
      format: editingTournament ? tournamentForm.format : 'groups_playoff',
      settings: {
        ...emptyTournament.settings,
        ...(tournamentForm.settings || {}),
        // Formát sa vyberá až po ukončení prihlasovania.
        setup_locked: editingTournament ? (tournamentForm.settings?.setup_locked ?? true) : true,
        registration_closed: editingTournament ? (tournamentForm.settings?.registration_closed ?? false) : false,
        competition_format_selected: editingTournament ? (tournamentForm.settings?.competition_format_selected ?? false) : false,
        preliminary_format: tournamentForm.settings?.preliminary_format || tournamentForm.format || 'groups_playoff',
      },
      name: tournamentForm.name.trim(),
      club_id: club.id,
      max_players: tournamentForm.max_players === ''
        ? null
        : Number(tournamentForm.max_players),
      entry_fee: Number(tournamentForm.entry_fee || 0),
      board_count: editingTournament ? Number(tournamentForm.board_count || editingTournament.board_count || 1) : undefined,
      event_date: tournamentForm.event_date || null,
      start_time: tournamentForm.start_time || null,
      registration_opens_at: tournamentForm.registration_opens_at
        ? new Date(tournamentForm.registration_opens_at).toISOString()
        : null,
      registration_closes_at: tournamentForm.registration_closes_at
        ? new Date(tournamentForm.registration_closes_at).toISOString()
        : null,
    };

    const result = editingTournament
      ? await supabase.from('tournaments').update(payload).eq('id', editingTournament)
      : await supabase.from('tournaments').insert(payload);

    if (result.error) {
      setMessage('Turnaj sa nepodarilo uložiť: ' + result.error.message);
    } else {
      setMessage(editingTournament ? 'Turnaj bol upravený.' : 'Turnaj bol vytvorený.');
      setShowTournamentForm(false);
      setEditingTournament(null);
      setTournamentForm(emptyTournament);
      await refreshTournamentData();
    }

    setBusy(false);
  }

  // Oprava: medzi prihlásených sa započítajú oba platné stavy.
  function getTournamentRegistrations(tournamentId) {
    return registrations.filter(
      r =>
        r.tournament_id === tournamentId &&
        ['registered', 'confirmed'].includes(r.status)
    );
  }

  function getTournamentPlayerName(playerId, tournamentId) {
    if (!playerId) return 'Čaká na postup';
    const registration = getTournamentRegistrations(tournamentId)
      .find(row => String(row.player_id) === String(playerId));
    const joinedPlayer = Array.isArray(registration?.players)
      ? registration.players[0]
      : registration?.players;
    const player = players.find(item => String(item.id) === String(playerId));
    return joinedPlayer?.name?.trim()
      || joinedPlayer?.nickname?.trim()
      || player?.name?.trim()
      || player?.nickname?.trim()
      || 'Hráč';
  }

  function getTournamentWaitlist(tournamentId) {
    return registrations.filter(
      r => r.tournament_id === tournamentId && r.status === 'waitlist'
    );
  }

  // Oprava: hráč uvidí svoju registráciu aj v stave confirmed.
  function getMyRegistration(tournamentId) {
    // Prepojenie hráča môže byť uložené v user_id alebo auth_user_id.
    // Identifikujeme prihlášku podľa ID hráčskeho profilu, nie podľa
    // vnoreného players.user_id, ktorý môže byť skrytý pravidlami RLS.
    const linkedPlayer = players.find(
      player =>
        player.active &&
        (player.user_id === session?.user?.id || player.auth_user_id === session?.user?.id)
    );
    if (!linkedPlayer) return null;
    return registrations.find(
      registration =>
        String(registration.tournament_id) === String(tournamentId) &&
        String(registration.player_id) === String(linkedPlayer.id) &&
        ['registered', 'confirmed', 'waitlist'].includes(registration.status)
    ) || null;
  }

  async function registerForTournament(tournament) {
    if (tournament?.settings?.registration_closed) {
      setMessage('Prihlasovanie na tento turnaj už bolo uzavreté.');
      return;
    }
    if (!session?.user?.id) {
      setMessage('Na prihlásenie na turnaj sa musíš prihlásiť do Šípky Pro.');
      return;
    }

    const linkedPlayer = players.find(
      p => (p.user_id === session.user.id || p.auth_user_id === session.user.id) && p.active
    );

    if (!linkedPlayer) {
      setMessage('Tvoj účet zatiaľ nie je prepojený s aktívnym hráčskym profilom v tomto klube. Kontaktuj administrátora klubu.');
      return;
    }

    setRegistrationBusy(tournament.id);

    const { data, error } = await supabase.rpc('sp_register_for_tournament', {
      p_tournament_id: tournament.id,
    });

    if (error) {
      setMessage('Prihlásenie sa nepodarilo: ' + error.message);
    } else {
      const result = Array.isArray(data) ? data[0] : data;
      setMessage(
        result?.message ||
        (result?.status === 'waitlist'
          ? 'Turnaj je plný. Bol si zaradený na čakaciu listinu.'
          : 'Na turnaj si úspešne prihlásený.')
      );
      await loadRegistrations();
    }

    setRegistrationBusy(null);
  }

  async function cancelTournamentRegistration(tournament) {
    if (!session?.user?.id) return;

    const confirmed = window.confirm(
      `Naozaj sa chceš odhlásiť z turnaja ${tournament.name}?`
    );

    if (!confirmed) return;

    setRegistrationBusy(tournament.id);

    const { data, error } = await supabase.rpc('sp_cancel_tournament_registration', {
      p_tournament_id: tournament.id,
    });

    if (error) {
      setMessage('Odhlásenie sa nepodarilo: ' + error.message);
    } else {
      const result = Array.isArray(data) ? data[0] : data;
      setMessage(result?.message || 'Z turnaja si bol odhlásený.');
      await loadRegistrations();
    }

    setRegistrationBusy(null);
  }

  const managedTournament = tournaments.find(t => t.id === managingTournamentId) || null;

  async function openTournamentStructure(tournament) {
    if (!tournament?.id) return;
    setManagingTournamentId(tournament.id);
    setStructureLoading(true);
    try {
      const [{ data: groups, error: groupsError }, { data: matches, error: matchesError }] = await Promise.all([
        supabase.from('tournament_groups').select('*').eq('tournament_id', tournament.id).order('name'),
        supabase.from('matches').select('*').eq('tournament_id', tournament.id).order('round_number').order('match_number'),
      ]);
      if (groupsError) setMessage('Chyba pri načítaní skupín: ' + groupsError.message);
      if (matchesError) setMessage('Chyba pri načítaní zápasov turnaja: ' + matchesError.message);
      setTournamentMatches(matches || []);
      setTournamentGroups(groups || []);
      setGroupCount(Math.max(1, (groups || []).length || Number(tournament.settings?.group_count) || 1));
      setQualifiersPerGroup(String(tournament.settings?.qualifiers_per_group ?? ''));
      setCompetitionRules({
        game_rule: tournament.settings?.game_rule || 'double_out',
        legs_per_match: Number(tournament.settings?.legs_per_match ?? 3),
        sets_per_match: Number(tournament.settings?.sets_per_match ?? 1),
      });
    } catch (error) {
      setMessage('Správu turnaja sa nepodarilo načítať: ' + error.message);
    } finally {
      setStructureLoading(false);
    }
  }

  function isAssignedReferee(match) {
    if (!match?.referee_player_id || !session?.user?.id) return false;
    const referee = players.find(player => player.id === match.referee_player_id);
    return referee?.user_id === session.user.id || referee?.auth_user_id === session.user.id;
  }

  async function refreshAfterForfeit(match, tournament, confirmed) {
    if (!tournament?.id) return;
    await openTournamentStructure(tournament);
    if (confirmed && !match.group_id) {
      const { data: freshMatches, error } = await supabase
        .from('matches').select('*').eq('tournament_id', tournament.id)
        .order('round_number').order('match_number');
      if (error) {
        setMessage('Kontumácia je uložená, ale playoff sa nepodarilo obnoviť: ' + error.message);
        return;
      }
      setTournamentMatches(freshMatches || []);
      await advancePlayoff(tournament, freshMatches || []);
    }
  }

  async function proposeMatchForfeit(match) {
    if (!match?.id || forfeitBusyId) return;
    const choice = window.prompt(
      `V prospech koho kontumovať zápas?\n1 – ${getTournamentPlayerName(match.player1_id, managedTournament?.id)}\n2 – ${getTournamentPlayerName(match.player2_id, managedTournament?.id)}\n\nZadaj 1 alebo 2.`
    );
    if (choice === null) return;
    const selected = choice.trim();
    if (!['1', '2'].includes(selected)) {
      setMessage('Neplatná voľba. Zadaj 1 alebo 2.');
      return;
    }
    const reason = window.prompt('Uveď dôvod kontumácie:');
    if (reason === null || reason.trim().length < 3) {
      setMessage('Dôvod kontumácie musí mať aspoň 3 znaky.');
      return;
    }
    setForfeitBusyId(match.id);
    try {
      const winnerId = selected === '1' ? match.player1_id : match.player2_id;
      const { error } = await supabase.rpc('sp_propose_match_forfeit', {
        p_match_id: match.id,
        p_winner_id: winnerId,
        p_reason: reason.trim(),
      });
      if (error) throw error;

      if (canConfirmForfeit) {
        const { error: confirmError } = await supabase.rpc('sp_confirm_match_forfeit', { p_match_id: match.id });
        if (confirmError) throw confirmError;
        setMessage('Zápas bol kontumovaný. Víťaz bol započítaný do výsledkov.');
        await refreshAfterForfeit(match, managedTournament, true);
      } else {
        setMessage('Návrh kontumácie bol odoslaný organizátorovi na schválenie.');
        await refreshAfterForfeit(match, managedTournament, false);
      }
    } catch (error) {
      setMessage('Kontumáciu sa nepodarilo spracovať: ' + (error?.message || 'Neznáma chyba'));
    } finally {
      setForfeitBusyId(null);
    }
  }

  async function confirmMatchForfeit(match) {
    if (!match?.id || !canConfirmForfeit || forfeitBusyId) return;
    if (!window.confirm('Potvrdiť navrhnutú kontumáciu? Víťaz bude započítaný do tabuľky alebo playoff.')) return;
    setForfeitBusyId(match.id);
    try {
      const { error } = await supabase.rpc('sp_confirm_match_forfeit', { p_match_id: match.id });
      if (error) throw error;
      setMessage('Kontumácia bola potvrdená a výsledok započítaný.');
      await refreshAfterForfeit(match, managedTournament, true);
    } catch (error) {
      setMessage('Kontumáciu sa nepodarilo potvrdiť: ' + (error?.message || 'Neznáma chyba'));
    } finally {
      setForfeitBusyId(null);
    }
  }

  async function handleManageTournament(tournament) {
    // Panel riadenia je nad zoznamom kariet; po kliknutí na karte
    // používateľa automaticky presunieme k panelu, aby bolo vidieť výsledok.
    document.getElementById('sp-tournament-management')?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
    await openTournamentStructure(tournament);
  }

  async function closeRegistrationAndPrepareFormat(tournament) {
    if (!canManageTournaments || !tournament) return;
    const entrants = getTournamentRegistrations(tournament.id);
    if (entrants.length < 2) {
      setMessage('Na prípravu turnaja sú potrební aspoň 2 prihlásení hráči.');
      return;
    }
    const confirmed = window.confirm(
      `Uzavrieť prihlasovanie pre turnaj „${tournament.name}“? Evidovaných je ${entrants.length} hráčov. Potom vyberieš herný systém, počet skupín a postupujúcich.`
    );
    if (!confirmed) return;

    setStructureBusy(true);
    try {
      const nextSettings = {
        ...(tournament.settings || {}),
        registration_closed: true,
        setup_locked: false,
        group_count: Math.max(1, Math.min(Math.ceil(entrants.length / 4), entrants.length)),
        qualifiers_per_group: 2,
        playoff_enabled: true,
        registered_players_at_setup: entrants.length,
        competition_format_selected: false,
      };
      const { data: updatedTournament, error } = await supabase
        .from('tournaments')
        .update({ settings: nextSettings })
        .eq('id', tournament.id)
        .select('id, settings')
        .single();
      if (error) throw error;
      if (!updatedTournament?.id) {
        throw new Error('Databáza nepotvrdila uzavretie prihlasovania. Skontroluj UPDATE RLS pravidlo tabuľky tournaments.');
      }

      setTournaments(current => current.map(item =>
        item.id === tournament.id ? { ...item, settings: updatedTournament.settings } : item
      ));
      setManagingTournamentId(tournament.id);
      setGroupCount(Math.max(1, Math.min(Math.ceil(entrants.length / 4), entrants.length)));
      setQualifiersPerGroup('2');
      setMessage(`Prihlasovanie je uzavreté. Turnaj má ${entrants.length} prihlásených hráčov. Teraz nastav herný systém.`);
      await refreshTournamentData();
      await openTournamentStructure({ ...tournament, settings: nextSettings });
    } catch (error) {
      setMessage('Prihlasovanie sa nepodarilo uzavrieť: ' + error.message);
    } finally {
      setStructureBusy(false);
    }
  }

  async function prepareTournamentForRedraw(tournament) {
    // Rozlosovanie je dostupné aj pri starších/skúšobných turnajoch.
    // Odohrané zápasy nikdy nemažeme ani neprepisujeme.
    const [{ data: existingMatches, error: matchesError }, { data: existingGroups, error: groupsError }] = await Promise.all([
      supabase.from('matches').select('id, player1_id, player2_id, score1, score2, winner_id, status').eq('tournament_id', tournament.id),
      supabase.from('tournament_groups').select('id').eq('tournament_id', tournament.id),
    ]);
    if (matchesError) throw matchesError;
    if (groupsError) throw groupsError;
    const played = (existingMatches || []).filter(match => {
      const status = String(match.status || '').toLowerCase();
      const hasTwoPlayers = !!match.player1_id && !!match.player2_id;
      return hasTwoPlayers && (['completed', 'finished'].includes(status) || match.winner_id || Number(match.score1 || 0) > 0 || Number(match.score2 || 0) > 0);
    });
    if (played.length) {
      throw new Error(`Turnaj obsahuje ${played.length} odohraných zápasov. Rozlosovanie je zablokované, aby sa zachovali výsledky a štatistiky.`);
    }
    const hasStructure = (existingMatches || []).length > 0 || (existingGroups || []).length > 0;
    if (hasStructure) {
      const confirmed = window.confirm(`Turnaj „${tournament.name}“ už má vytvorené rozlosovanie. Môžem odstrániť iba neodohrané zápasy a prázdne skupiny a vytvoriť nové rozlosovanie? Výsledky odohraných zápasov sa nemažú.`);
      if (!confirmed) return false;
      if ((existingMatches || []).length) {
        const { error } = await supabase.from('matches').delete().eq('tournament_id', tournament.id);
        if (error) throw error;
      }
      if ((existingGroups || []).length) {
        const { error } = await supabase.from('tournament_groups').delete().eq('tournament_id', tournament.id);
        if (error) throw error;
      }
      const { error: registrationError } = await supabase.from('tournament_registrations')
        .update({ group_id: null }).eq('tournament_id', tournament.id);
      if (registrationError) throw registrationError;
      setTournamentMatches([]);
      setTournamentGroups([]);
      await loadRegistrations();
    } else if (!window.confirm(`Vytvoriť rozlosovanie pre turnaj „${tournament.name}“?`)) {
      return false;
    }
    return true;
  }

  async function generateDirectKnockout(tournament) {
    if (!canManageTournaments || !tournament) return;
    const entrants = getTournamentRegistrations(tournament.id);
    if (entrants.length < 2) {
      setMessage('Na vyraďovací pavúk sú potrební aspoň 2 hráči.');
      return;
    }
    setStructureBusy(true);
    try {
      const ready = await prepareTournamentForRedraw(tournament);
      if (!ready) return;
      const draw = shuffled(entrants);
      const boardCount = Math.max(1, Number(tournament.board_count) || 1);
      const rows = [];
      const bracketSize = 2 ** Math.ceil(Math.log2(draw.length));
      const firstRoundMatches = Math.floor(bracketSize / 2);
      const byes = bracketSize - draw.length;
      let cursor = 0;
      // Najprv zapíšeme voľné postupy, aby do ďalšieho kola postúpilo presne
      // toľko hráčov, koľko vyžaduje kompletný pavúk.
      for (let i = 0; i < byes; i++) {
        const player = draw[cursor++];
        rows.push({
          club_id: tournament.club_id, tournament_id: tournament.id, group_id: null,
          player1_id: player.player_id, player2_id: null, score1: 0, score2: 0,
          winner_id: player.player_id, status: 'completed', round_number: 1,
          match_number: rows.length + 1, schedule_wave: 1,
          board_number: (rows.length % boardCount) + 1,
        });
      }
      while (cursor < draw.length) {
        const p1 = draw[cursor++];
        const p2 = draw[cursor++];
        if (!p1 || !p2) throw new Error('Nesprávny počet hráčov pri zostavovaní pavúka.');
        rows.push({
          club_id: tournament.club_id, tournament_id: tournament.id, group_id: null,
          player1_id: p1.player_id, player2_id: p2.player_id, score1: 0, score2: 0,
          winner_id: null, status: 'planned', round_number: 1,
          match_number: rows.length + 1, schedule_wave: 1,
          board_number: (rows.length % boardCount) + 1,
        });
      }
      if (!rows.length) throw new Error('Nepodarilo sa zostaviť prvé kolo pavúka.');
      const { error } = await supabase.from('matches').insert(rows);
      if (error) throw error;
      setMessage(`Priamy vyraďovací pavúk bol vytvorený. Hráčov: ${draw.length}, voľných postupov: ${byes}.`);
      await openTournamentStructure(tournament);
    } catch (error) {
      setMessage('Vyraďovací pavúk sa nepodarilo vytvoriť: ' + error.message);
    } finally {
      setStructureBusy(false);
    }
  }

  async function generateTournamentGroups(tournament) {
    if (!canManageTournaments || !tournament) return;
    const entrants = getTournamentRegistrations(tournament.id);
    if (entrants.length < 2) {
      setMessage('Na vytvorenie skupín sú potrební aspoň 2 prihlásení hráči.');
      return;
    }
    const count = Math.max(1, Math.min(Number(groupCount) || 1, entrants.length));
    const drawMethod = tournament.settings?.draw_method || 'random';
    if (drawMethod === 'manual' || drawMethod === 'ranking') { setMessage('Tento spôsob rozdelenia ešte nie je implementovaný. Zvoľ zatiaľ náhodné rozlosovanie.'); return; }
    setStructureBusy(true);
    try {
      const ready = await prepareTournamentForRedraw(tournament);
      if (!ready) return;
      const confirmed = window.confirm(`Rozlosovať ${entrants.length} hráčov do ${count} ${count === 1 ? 'skupiny' : 'skupín'}? Spôsob: náhodne.`);
      if (!confirmed) return;
      const createdGroups = [];
      for (let i = 0; i < count; i++) {
        const { data, error } = await supabase.from('tournament_groups')
          .insert({ tournament_id: tournament.id, club_id: tournament.club_id, name: `Skupina ${String.fromCharCode(65 + i)}` })
          .select('*').single();
        if (error) throw error;
        createdGroups.push(data);
      }
      const draw = shuffled(entrants);
      const updates = draw.map((registration, index) => ({
        id: registration.id,
        group_id: createdGroups[index % count].id,
      }));
      for (const item of updates) {
        const { error } = await supabase.from('tournament_registrations')
          .update({ group_id: item.group_id }).eq('id', item.id);
        if (error) throw error;
      }
      setTournamentGroups(createdGroups);
      setTournamentMatches([]);
      setMessage(`Rozlosovanie dokončené. ${entrants.length} hráčov bolo rozdelených do ${count} skupín.`);
      await loadRegistrations();
    } catch (error) {
      setMessage('Skupiny sa nepodarilo vytvoriť: ' + error.message);
      // Nevykonávame automatické mazanie čiastočne vytvorených dát; administrátor ich môže skontrolovať.
      await openTournamentStructure(tournament);
    } finally {
      setStructureBusy(false);
    }
  }

  async function generateGroupMatches(tournament) {
    if (!canManageTournaments || !tournament || !tournamentGroups.length) return;
    if (tournamentMatches.length) {
      setMessage('Zápasy už boli vytvorené. Z bezpečnostných dôvodov sa nevytvoria duplicitne.');
      return;
    }
    const groupPlayers = tournamentGroups.map(group => ({
      group,
      players: getTournamentRegistrations(tournament.id)
        .filter(r => r.group_id === group.id)
        .map(r => r.player_id),
    }));
    if (groupPlayers.some(g => g.players.length < 2)) {
      setMessage('Každá skupina musí mať aspoň dvoch hráčov.');
      return;
    }
    if (!window.confirm('Vytvoriť zápasy každý s každým vo všetkých skupinách?')) return;
    setStructureBusy(true);
    try {
      const boardCount = Math.max(1, Number(tournament.board_count) || 1);
      const rows = [];
      let globalMatch = 0;
      for (const item of groupPlayers) {
        let roundRobin = [...item.players];
        if (roundRobin.length % 2) roundRobin.push(null);
        const n = roundRobin.length;
        let wave = 1;
        const repeatCount = Math.max(1, Math.min(2, Number(tournament.settings?.matches_per_pair) || 1));
        for (let round = 0; round < (n - 1) * repeatCount; round++) {
          for (let i = 0; i < n / 2; i++) {
            const a = roundRobin[i];
            const b = roundRobin[n - 1 - i];
            if (a && b) {
              globalMatch++;
              rows.push({
                club_id: tournament.club_id,
                tournament_id: tournament.id,
                group_id: item.group.id,
                player1_id: a,
                player2_id: b,
                score1: 0,
                score2: 0,
                status: 'planned',
                round_number: round + 1,
                match_number: globalMatch,
                schedule_wave: wave,
                board_number: ((wave - 1) % boardCount) + 1,
              });
              wave++;
            }
          }
          roundRobin = [roundRobin[0], roundRobin[n - 1], ...roundRobin.slice(1, n - 1)];
        }
      }
      const { error } = await supabase.from('matches').insert(rows);
      if (error) throw error;
      setMessage(`Vytvorených ${rows.length} zápasov skupinovej fázy na ${boardCount} terčoch.`);
      await openTournamentStructure(tournament);
    } catch (error) {
      setMessage('Zápasy skupín sa nepodarilo vytvoriť: ' + error.message);
    } finally {
      setStructureBusy(false);
    }
  }

  function calculateGroupStandings(tournament, group) {
    const entrants = getTournamentRegistrations(tournament.id).filter(r => r.group_id === group.id);
    const rows = entrants.map(r => ({
      playerId: r.player_id,
      name: getTournamentPlayerName(r.player_id, tournament.id),
      played: 0, wins: 0, losses: 0, draws: 0, points: 0, legsFor: 0, legsAgainst: 0,
    }));
    const byId = Object.fromEntries(rows.map(row => [row.playerId, row]));
    tournamentMatches.filter(m => m.group_id === group.id).forEach(match => {
      const a = byId[match.player1_id];
      const b = byId[match.player2_id];
      const matchStatus = String(match.status || '').toLowerCase();
      // Do tabuľky sa započítajú iba skutočne ukončené zápasy s potvrdeným víťazom.
      if (!a || !b || !['completed', 'finished'].includes(matchStatus) || !match.winner_id) return;
      a.played++; b.played++;
      a.legsFor += Number(match.score1 || 0); a.legsAgainst += Number(match.score2 || 0);
      b.legsFor += Number(match.score2 || 0); b.legsAgainst += Number(match.score1 || 0);
      if (match.winner_id === a.playerId) { a.wins++; a.points += 2; b.losses++; }
      else if (match.winner_id === b.playerId) { b.wins++; b.points += 2; a.losses++; }
      else if (Number(match.score1) === Number(match.score2)) { a.draws++; b.draws++; a.points++; b.points++; }
    });
    return rows.sort((a, b) => b.points - a.points || b.wins - a.wins || (b.legsFor - b.legsAgainst) - (a.legsFor - a.legsAgainst) || b.legsFor - a.legsFor || a.name.localeCompare(b.name, 'sk'));
  }

  async function generatePlayoff(tournament) {
    if (!canManageTournaments || !tournament || !tournamentGroups.length) return;
    if (tournament.settings?.playoff_enabled === false) { setMessage('Pre tento turnaj je playoff vypnuté.'); return; }
    const qualifiers = Number(qualifiersPerGroup || tournament.settings?.qualifiers_per_group);
    if (!Number.isInteger(qualifiers) || qualifiers < 1 || qualifiers > 8) {
      setMessage('Najskôr zadaj platný počet postupujúcich z každej skupiny (1 až 8).');
      return;
    }
    const groupMatches = tournamentMatches.filter(m => !!m.group_id);
    if (!groupMatches.length) {
      setMessage('Najskôr vytvor zápasy skupinovej fázy.');
      return;
    }
    const unfinished = groupMatches.filter(m =>
      !['completed', 'finished'].includes(String(m.status || '').toLowerCase()) || !m.winner_id
    );
    if (unfinished.length) {
      setMessage(`Playoff zatiaľ nemožno vytvoriť. Zostáva dohrať alebo potvrdiť ${unfinished.length} skupinových zápasov.`);
      return;
    }
    const standings = tournamentGroups.map(group => ({ group, rows: calculateGroupStandings(tournament, group) }));
    if (standings.some(item => item.rows.length < qualifiers)) {
      setMessage('Niektorá skupina nemá dostatok hráčov pre zvolený počet postupujúcich.');
      return;
    }
    const qualifiedByRank = [];
    for (let rank = 0; rank < qualifiers; rank++) {
      for (let i = 0; i < standings.length; i++) {
        const sourceIndex = rank % 2 === 0 ? i : (standings.length - 1 - i);
        const row = standings[sourceIndex]?.rows[rank];
        if (row) qualifiedByRank.push(row);
      }
    }
    let seeds = qualifiedByRank;
    // Pri jednej skupine nasadíme pavúk klasicky: 1. vs 4., 2. vs 3. (pri 8/16 obdobne).
    if (standings.length === 1 && qualifiedByRank.length >= 2 && (qualifiedByRank.length & (qualifiedByRank.length - 1)) === 0) {
      const bracketOrder = size => {
        let order = [1, 2];
        while (order.length < size) {
          const nextSize = order.length * 2;
          order = order.flatMap(seed => [seed, nextSize + 1 - seed]);
        }
        return order;
      };
      seeds = bracketOrder(qualifiedByRank.length).map(seed => qualifiedByRank[seed - 1]);
    }
    if (seeds.length < 2 || (seeds.length & (seeds.length - 1)) !== 0) {
      setMessage(`Počet postupujúcich (${seeds.length}) musí byť mocninou dvoch. Uprav počet skupín alebo postupujúcich na skupinu.`);
      return;
    }
    if (tournamentMatches.some(m => !m.group_id)) {
      setMessage('Playoff pavúk už existuje. Nový pavúk sa nevytvorí, aby sa neprepísali výsledky.');
      return;
    }
    if (!window.confirm(`Vytvoriť prvé kolo playoff pre ${seeds.length} hráčov? Ďalšie kolá sa vytvoria po dohraní predchádzajúceho kola.`)) return;
    setStructureBusy(true);
    try {
      const boardCount = Math.max(1, Number(tournament.board_count) || 1);
      const rows = [];
      for (let i = 0; i < seeds.length; i += 2) {
        rows.push({
          club_id: tournament.club_id,
          tournament_id: tournament.id,
          group_id: null,
          player1_id: seeds[i].playerId,
          player2_id: seeds[i + 1].playerId,
          score1: 0,
          score2: 0,
          winner_id: null,
          status: 'planned',
          round_number: 1,
          match_number: i / 2 + 1,
          schedule_wave: 1,
          board_number: ((i / 2) % boardCount) + 1,
        });
      }
      const { error } = await supabase.from('matches').insert(rows);
      if (error) throw error;
      setMessage(`Prvé playoff kolo bolo vytvorené: ${seeds.length} hráčov, ${rows.length} zápasov.`);
      await openTournamentStructure(tournament);
    } catch (error) {
      setMessage('Playoff sa nepodarilo vytvoriť: ' + error.message);
    } finally {
      setStructureBusy(false);
    }
  }

  async function advancePlayoff(tournament, sourceMatches = null) {
    if (!canManageTournaments || !tournament) return;
    setStructureBusy(true);
    try {
      // Vždy pracujeme s čerstvými údajmi z databázy, nie so starým React state.
      let matches = sourceMatches;
      if (!matches) {
        const { data, error } = await supabase
          .from('matches')
          .select('*')
          .eq('tournament_id', tournament.id)
          .order('round_number')
          .order('match_number');
        if (error) throw error;
        matches = data || [];
      }
      const playoff = matches
        .filter(m => !m.group_id)
        .sort((a, b) => Number(a.round_number) - Number(b.round_number) || Number(a.match_number) - Number(b.match_number));

      if (!playoff.length) {
        setMessage('Pre tento turnaj ešte nie je vytvorený playoff pavúk.');
        return;
      }

      const rounds = [...new Set(playoff.map(m => Number(m.round_number)).filter(Number.isFinite))].sort((a, b) => a - b);
      const lastRound = rounds[rounds.length - 1];
      const current = playoff.filter(m => Number(m.round_number) === lastRound);
      const completedStatuses = ['completed', 'finished'];
      const unfinished = current.filter(m =>
        !completedStatuses.includes(String(m.status || '').toLowerCase()) || !m.winner_id
      );

      if (unfinished.length) {
        setMessage(`Playoff pokračuje. Zostáva ukončiť ${unfinished.length} zápasov kola ${lastRound}.`);
        return;
      }

      // Finále je posledný jediný zápas pavúka.
      if (current.length === 1) {
        const finalWinner = players.find(p => p.id === current[0].winner_id);
        setMessage(`Turnaj je ukončený. Víťazom playoff je ${finalWinner?.name || 'víťaz finále'}.`);
        return;
      }

      // Ochrana pred duplicitným vytvorením ďalšieho kola.
      const nextRound = lastRound + 1;
      if (playoff.some(m => Number(m.round_number) === nextRound)) {
        setMessage(`Playoff kolo ${nextRound} už existuje. Nové zápasy sa nevytvorili.`);
        return;
      }

      const winners = current
        .sort((a, b) => Number(a.match_number) - Number(b.match_number))
        .map(m => m.winner_id);

      if (winners.length < 2 || winners.length % 2 !== 0) {
        throw new Error('Počet postupujúcich nie je správny pre vytvorenie ďalšieho kola. Skontroluj pavúk.');
      }

      const boardCount = Math.max(1, Number(tournament.board_count) || 1);
      const firstMatchNumber = Math.max(0, ...playoff.map(m => Number(m.match_number) || 0)) + 1;
      const rows = [];

      for (let i = 0; i < winners.length; i += 2) {
        rows.push({
          club_id: tournament.club_id,
          tournament_id: tournament.id,
          group_id: null,
          player1_id: winners[i],
          player2_id: winners[i + 1],
          score1: 0,
          score2: 0,
          winner_id: null,
          status: 'planned',
          round_number: nextRound,
          match_number: firstMatchNumber + i / 2,
          schedule_wave: nextRound,
          board_number: ((i / 2) % boardCount) + 1,
        });
      }

      const { error } = await supabase.from('matches').insert(rows);
      if (error) throw error;

      setMessage(`Automaticky vytvorené playoff kolo ${nextRound}. Počet nových zápasov: ${rows.length}.`);
      await openTournamentStructure(tournament);
    } catch (error) {
      setMessage('Pavúk sa nepodarilo aktualizovať: ' + (error?.message || 'Neznáma chyba'));
    } finally {
      setStructureBusy(false);
    }
  }

  async function createTournamentPublicLink(tournament) {
    if (!tournament?.id) return;
    setPublicTournamentLinkBusy(tournament.id);
    setMessage('');
    try {
      const { data, error } = await supabase.rpc('sp_create_tournament_public_link', {
        p_tournament_id: tournament.id,
        p_expires_at: null,
      });
      if (error) throw error;
      const token = Array.isArray(data) ? data[0] : data;
      if (!token || typeof token !== 'string') throw new Error('Databáza nevrátila platný verejný token.');
      const url = new URL(window.location.href);
      url.search = '';
      url.searchParams.set('live', token);
      const publicUrl = url.toString();
      setPublicTournamentLinks(current => ({ ...current, [tournament.id]: publicUrl }));
      try {
        await navigator.clipboard.writeText(publicUrl);
        setMessage('Verejný odkaz na celý turnaj bol vytvorený a skopírovaný. Môžeš ho poslať divákom.');
      } catch {
        setMessage('Verejný odkaz na celý turnaj bol vytvorený: ' + publicUrl);
      }
    } catch (error) {
      setMessage('Verejný odkaz na turnaj sa nepodarilo vytvoriť: ' + (error?.message || 'Neznáma chyba'));
    } finally {
      setPublicTournamentLinkBusy(null);
    }
  }

  async function createPublicLink(matchId) {
    if (!matchId) {
      setPublicLinkError('Chýba ID živého zápasu.');
      return;
    }

    setPublicLinkLoading(true);
    setPublicLinkError('');

    try {
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

      const { data, error } = await supabase.rpc(
        'sp_create_match_public_link',
        {
          p_match_id: matchId,
          p_expires_at: expiresAt,
        }
      );

      if (error) throw error;

      const linkResult = Array.isArray(data) ? data[0] : data;

      // Oprava: podporuje textový token aj viacero objektových formátov.
      const token =
        typeof linkResult === 'string'
          ? linkResult
          : linkResult?.token ||
            linkResult?.public_token ||
            linkResult?.data?.token ||
            linkResult?.result?.token;

      if (!token) {
        throw new Error(
          linkResult?.message ||
          'Databáza nevrátila platný token verejného odkazu.'
        );
      }

      const url = new URL(window.location.href);
      url.search = '';
      url.searchParams.set('watch', token);

      setPublicMatchUrl(url.toString());
      setPublicLinkError('');
    } catch (error) {
      setPublicLinkError(error?.message || 'Verejný odkaz sa nepodarilo vytvoriť.');
    } finally {
      setPublicLinkLoading(false);
    }
  }

  async function startScheduledMatch(match) {
    if (!match?.id || !match.player1_id || !match.player2_id) {
      setMessage('Tento zápas ešte nemá pridelených oboch hráčov.');
      return;
    }
    setMatchPlayer1(match.player1_id);
    setMatchPlayer2(match.player2_id);
    setLiveMatchId(match.id);
    setMatchStarted(true);
    setPage('Zápasy');
    setPublicMatchUrl('');
    setPublicLinkError('');
    await createPublicLink(match.id);
  }

  async function startLiveMatch() {
    if (!club || !matchPlayer1 || !matchPlayer2) return;

    if (matchPlayer1 === matchPlayer2) {
      setMessage('Jeden hráč nemôže hrať sám proti sebe.');
      return;
    }

    setStartingMatch(true);
    setMessage('');
    setPublicMatchUrl('');
    setPublicLinkError('');
    setPublicLinkLoading(false);

    try {
      const { data: match, error: matchError } = await supabase
        .from('matches')
        .insert({
          club_id: club.id,
          player1_id: matchPlayer1,
          player2_id: matchPlayer2,
          score1: 501,
          score2: 501,
          live_remaining1: 501,
          live_remaining2: 501,
          live_current_player: 1,
          live_legs1: 0,
          live_legs2: 0,
          live_status: 'playing',
          live_legs_to_win: 3,
          status: 'ongoing',
        })
        .select('id')
        .single();

      if (matchError) throw matchError;
      if (!match?.id) throw new Error('Databáza nevrátila ID zápasu.');

      setLiveMatchId(match.id);
      setMatchStarted(true);
      setMessage('Zápas bol vytvorený. Môžeš spustiť skórovanie.');

      await createPublicLink(match.id);
    } catch (error) {
      setMessage('Zápas sa nepodarilo vytvoriť: ' + error.message);
    } finally {
      setStartingMatch(false);
    }
  }

  async function copyPublicLink() {
    if (!publicMatchUrl) return;

    try {
      await navigator.clipboard.writeText(publicMatchUrl);
      setMessage('Verejný odkaz bol skopírovaný.');
    } catch {
      setMessage('Odkaz sa nepodarilo skopírovať. Označ ho a skopíruj ručne.');
    }
  }

  function leaveLiveMatch() {
    setMatchStarted(false);
    setLiveMatchId(null);
    setPublicMatchUrl('');
    setPublicLinkError('');
    setPublicLinkLoading(false);
  }

  const tournamentStats = useMemo(() => STATUS.map(item => ({
    ...item,
    count: item.id === 'all'
      ? tournaments.filter(t => (t.settings?.list_state || 'active') === 'active').length
      : item.id === 'archived' || item.id === 'removed'
        ? tournaments.filter(t => (t.settings?.list_state || 'active') === item.id).length
        : tournaments.filter(t => (t.settings?.list_state || 'active') === 'active' && t.status === item.id).length,
  })), [tournaments]);

  const filteredTournaments = useMemo(() => {
    return tournaments.filter(t => {
      const listState = t.settings?.list_state || 'active';
      const matchesStatus = tournamentFilter === 'all'
        ? listState === 'active'
        : tournamentFilter === 'archived'
          ? listState === 'archived'
          : tournamentFilter === 'removed'
            ? listState === 'removed'
            : listState === 'active' && t.status === tournamentFilter;

      const matchesSearch = `${t.name} ${t.location || ''}`
        .toLowerCase()
        .includes(search.toLowerCase());

      return matchesStatus && matchesSearch;
    }).sort((a, b) => {
      const dateA = new Date(a.created_at || a.createdAt || a.event_date || 0).getTime();
      const dateB = new Date(b.created_at || b.createdAt || b.event_date || 0).getTime();
      return dateB - dateA;
    });
  }, [tournaments, tournamentFilter, search]);

  const filteredPlayers = players.filter(p =>
    `${p.name} ${p.nickname || ''}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  const statusLabel = id => ({
    planned: 'Pripravovaný',
    ongoing: 'Prebieha',
    completed: 'Ukončený',
    cancelled: 'Zrušený',
  }[id] || id);

  const formatLabel = id => ({
    single_elimination: 'Vyraďovací pavúk',
    round_robin: 'Každý s každým',
    groups_playoff: 'Skupiny + vyraďovací pavúk',
    groups: 'Skupiny bez playoff',
    groups_then_knockout: 'Skupiny + vyraďovací pavúk',
    league: 'Liga – každý s každým',
    custom: 'Vlastný kombinovaný systém',
  }[id] || id);

  if (!supabaseConfigured || !supabase) {
    return (
      <div className="sp-auth">
        <h1>ŠÍPKY PRO</h1>
        <p>Chýba konfigurácia Supabase.</p>
      </div>
    );
  }

  if (liveTournamentToken) return <PublicTournament token={liveTournamentToken} />;

  if (watchToken) return <PublicMatch token={watchToken} />;

  if (loading) {
    return (
      <div className="sp-loading">
        <div className="sp-spinner" />
        <p>Načítavam Šípky Pro…</p>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="sp-auth">
        <form className="sp-auth-card" onSubmit={handleAuth}>
          <div className="sp-logo">ŠÍPKY <span>PRO</span></div>
          <p className="sp-kicker">DARTS MANAGEMENT PLATFORM</p>
          <h1>{authMode === 'login' ? 'Prihlásenie' : 'Vytvoriť účet'}</h1>

          {inviteToken && (
            <div className="sp-invite-notice">
              Máš klubovú pozvánku. Prihlás sa alebo si vytvor účet, aby si ju mohol prijať.
            </div>
          )}

          <label>E-mail</label>
          <input
            type="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            required
          />

          <label>Heslo</label>
          <input
            type="password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            required
            minLength={6}
          />

          {authError && <p className="sp-error">{authError}</p>}

          <button className="sp-primary" disabled={authBusy}>
            {authBusy
              ? 'Čakaj…'
              : authMode === 'login'
                ? 'Prihlásiť sa'
                : 'Registrovať'}
          </button>

          <button
            type="button"
            className="sp-link"
            onClick={() => {
              setAuthMode(authMode === 'login' ? 'register' : 'login');
              setAuthError('');
            }}
          >
            {authMode === 'login'
              ? 'Nemáš účet? Registrácia'
              : 'Už máš účet? Prihlásenie'}
          </button>
        </form>
      </div>
    );
  }

  if (!club || (!isSuperAdmin && !['admin', 'owner', 'organizer'].includes(String(role || '').toLowerCase()))) {
    const myRegistrationFor = tournament => registrations.find(r => r.tournament_id === tournament.id && ['registered', 'confirmed', 'waitlist'].includes(r.status));
    const openTournaments = tournaments.filter(t => ['planned', 'ongoing'].includes(String(t.status || '').toLowerCase()) && (t.settings?.list_state || 'active') === 'active');
    return (
      <div className="sp-app sp-standalone-app">
        <aside className="sp-sidebar">
          <div className="sp-brand"><div className="sp-brand-mark">SP</div><div><strong>ŠÍPKY <span>PRO</span></strong><small>HRÁČSKE PROSTREDIE</small></div></div>
          <div className="sp-club"><span>REŽIM ÚČTU</span><strong>Samostatný hráč</strong></div>
          <nav>
            <button className={standaloneView==='profile'?'selected':''} onClick={()=>setStandaloneView('profile')}><LayoutDashboard size={19}/><span>Môj profil</span></button>
            <button className={standaloneView==='tournaments'?'selected':''} onClick={()=>setStandaloneView('tournaments')}><Trophy size={19}/><span>Otvorené turnaje</span></button>
            <button className={standaloneView==='matches'?'selected':''} onClick={()=>setStandaloneView('matches')}><Target size={19}/><span>Moje zápasy</span></button>
            <button className={standaloneView==='clubs'?'selected':''} onClick={()=>setStandaloneView('clubs')}><Users size={19}/><span>Kluby</span></button>
          </nav>
          <div className="sp-sidebar-bottom"><span className="sp-role">SAMOSTATNÝ HRÁČ</span><button onClick={logout}><LogOut size={17}/> Odhlásiť sa</button></div>
        </aside>
        <main className="sp-main"><header className="sp-topbar"><strong>ŠÍPKY PRO / HRÁČ</strong><span>{session.user.email}</span></header>
          <section className="sp-content">
            <div className="sp-page-title"><div><span className="sp-kicker">OSOBNÉ HRÁČSKE CENTRUM</span><h1>{standaloneView==='profile'?'Môj profil':standaloneView==='tournaments'?'Otvorené turnaje':standaloneView==='matches'?'Moje zápasy':'Kluby'}</h1><p>{standaloneView==='profile'?'Osobné údaje, fotografia a hráčske štatistiky.':standaloneView==='tournaments'?'Prehľad dostupných súťaží a prihlásených hráčov.':standaloneView==='matches'?'Kompletná história tvojich odohraných zápasov.':'Členstvá, žiadosti a pozvánky do klubov.'}</p></div></div>
            {message && <div className="sp-notice">{message}</div>}
            {standaloneView==='profile' && (!standalonePlayer ? (
              <div className="sp-panel"><h2>Vytvor si hráčsky profil</h2><p>Profil bude patriť tvojmu účtu. Neskoršie schválené členstvo v klube ho prepojí bez straty výsledkov.</p>
                <form className="sp-add-form" onSubmit={createStandaloneProfile}><input value={playerName} onChange={e=>setPlayerName(e.target.value)} placeholder="Meno a priezvisko" required/><input value={playerNickname} onChange={e=>setPlayerNickname(e.target.value)} placeholder="Prezývka (nepovinné)"/><button className="sp-primary" disabled={standaloneBusy}>{standaloneBusy?'Vytváram…':'Vytvoriť profil'}</button></form>
              </div>
            ) : <>
              <div className="sp-profile-hero sp-panel">
                <div className="sp-profile-photo">{standalonePlayer.avatar_url?<img src={standalonePlayer.avatar_url} alt="Profilová fotografia"/>:<UserRound size={48}/>}</div>
                <div className="sp-profile-identity"><span className="sp-kicker">HRÁČSKY PROFIL</span><h2>{standalonePlayer.name}</h2><p>{standalonePlayer.nickname || 'Prezývka zatiaľ nie je nastavená'}</p><span className="sp-registered-badge">Aktívny profil</span></div>
                <div className="sp-photo-actions"><input ref={avatarInputRef} type="file" accept="image/png,image/jpeg,image/webp" onChange={uploadStandaloneAvatar} hidden/><button className="sp-primary" disabled={avatarBusy} onClick={()=>avatarInputRef.current?.click()}><Camera size={16}/>{avatarBusy?'Spracúvam…':'Zmeniť fotografiu'}</button>{standalonePlayer.avatar_url&&<button className="sp-outline" disabled={avatarBusy} onClick={removeStandaloneAvatar}><Trash2 size={15}/>Odstrániť</button>}<small>JPG, PNG alebo WebP · max. 5 MB</small></div>
              </div>
              <div className="sp-stats-grid">
                <div className="sp-panel"><span className="sp-kicker">ODOHRANÉ ZÁPASY</span><strong>{standaloneMatches.filter(m=>['completed','finished'].includes(String(m.status).toLowerCase())).length}</strong><small>Ukončené zápasy</small></div>
                <div className="sp-panel"><span className="sp-kicker">VÝHRY</span><strong>{standaloneMatches.filter(m=>['completed','finished'].includes(String(m.status).toLowerCase())&&m.winner_id===standalonePlayer.id).length}</strong><small>Vyhraté zápasy</small></div>
                <div className="sp-panel"><span className="sp-kicker">PREHRY</span><strong>{standaloneMatches.filter(m=>['completed','finished'].includes(String(m.status).toLowerCase())&&m.winner_id&&m.winner_id!==standalonePlayer.id).length}</strong><small>Prehraté zápasy</small></div>
                <div className="sp-panel"><span className="sp-kicker">ÚSPEŠNOSŤ</span><strong>{(()=>{const done=standaloneMatches.filter(m=>['completed','finished'].includes(String(m.status).toLowerCase()));return done.length?Math.round(done.filter(m=>m.winner_id===standalonePlayer.id).length/done.length*100):0})()}%</strong><small>Podiel výhier</small></div>
                <div className="sp-panel"><span className="sp-kicker">TURNAJE</span><strong>{new Set(standaloneMatches.filter(m=>['completed','finished'].includes(String(m.status).toLowerCase())).map(m=>m.tournament_id).filter(Boolean)).size}</strong><small>Turnaje s odohraným zápasom</small></div>
              </div>
              <div className="sp-panel" style={{marginBottom:16}}><span className="sp-kicker">TURNAJOVÁ HISTÓRIA</span><h2>Moje turnaje</h2>{(()=>{const history=Array.from(new Map(standaloneMatches.filter(m=>['completed','finished'].includes(String(m.status).toLowerCase())&&m.tournament_id).map(m=>[m.tournament_id,m])).values());return history.length?<div className="sp-list">{history.map(m=><div className="sp-list-row" key={m.tournament_id}><strong>{m.tournaments?.name || 'Turnaj'}</strong><span>{m.tournaments?.event_date || 'Dátum neuvedený'}</span><small>{standaloneMatches.filter(x=>x.tournament_id===m.tournament_id&&['completed','finished'].includes(String(x.status).toLowerCase())).length} odohraných zápasov</small></div>)}</div>:<p className="sp-empty">Zatiaľ nemáš zaznamenanú účasť v ukončenom turnaji.</p>})()}</div>
              <div className="sp-panel sp-profile-edit"><span className="sp-kicker">OSOBNÉ ÚDAJE</span><h2>Upraviť profil</h2><form className="sp-add-form" onSubmit={saveStandaloneProfile}><input value={profileEditName} onChange={e=>setProfileEditName(e.target.value)} placeholder="Meno a priezvisko" required/><input value={profileEditNickname} onChange={e=>setProfileEditNickname(e.target.value)} placeholder="Prezývka"/><button className="sp-primary" disabled={profileEditBusy}><Save size={16}/>{profileEditBusy?'Ukladám…':'Uložiť zmeny'}</button></form></div>
            </>)}
            {standaloneView==='clubs' && standalonePlayer && <div className="sp-panel" style={{marginTop:22}}>
              <span className="sp-kicker">ČLENSTVO V KLUBOCH</span>
              <h2>Pridať sa ku klubu</h2>
              <p>Vyber si registrovaný klub. Tvoja žiadosť sa odošle administrátorovi a členom sa staneš až po jeho schválení.</p>
              <div className="sp-add-form">
                <select value={selectedClubToJoin} onChange={e=>setSelectedClubToJoin(e.target.value)}>
                  <option value="">Vyber klub</option>
                  {availableClubs.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                <button className="sp-primary" disabled={!selectedClubToJoin || membershipBusy} onClick={requestClubMembership}>{membershipBusy?'Odosielam…':'Odoslať žiadosť'}</button>
              </div>
              {myMembershipRequests.length>0 && <div className="sp-list">{myMembershipRequests.map(r=><div className="sp-list-row" key={r.id}><strong>{r.clubs?.name || 'Klub'}</strong><span>{r.status==='pending'?'Čaká na schválenie':r.status==='approved'?'Schválená':r.status==='rejected'?'Zamietnutá':'Zrušená'}</span><small>Žiadosť o členstvo</small></div>)}</div>}
              <h2 style={{marginTop:24}}>Pozvánky do klubov</h2>
              {myInvitations.length ? myInvitations.map(inv=><div className="sp-list-row" key={inv.id}><strong>{inv.clubs?.name || 'Klub'}</strong><span>Čaká na tvoju odpoveď</span><small>Rola: {inv.role}</small><div style={{display:'flex',gap:8,flexWrap:'wrap'}}><button className="sp-primary" disabled={membershipBusy} onClick={()=>respondToClubInvitation(inv.invite_token,true)}>Prijať pozvánku</button><button className="sp-outline" disabled={membershipBusy} onClick={()=>respondToClubInvitation(inv.invite_token,false)}>Odmietnuť</button></div></div>):<p className="sp-empty">Momentálne nemáš žiadne čakajúce pozvánky.</p>}
            </div>}

            {standaloneView==='tournaments' && <div id="standalone-tournaments" className="sp-panel" style={{marginTop:22}}><div className="sp-page-title"><div><span className="sp-kicker">SÚŤAŽE PRE HRÁČOV</span><h2>Otvorené turnaje</h2><p>Môžeš sa prihlásiť aj na turnaje organizované klubmi, ak sú verejne dostupné.</p></div></div>
              <div className="sp-tournament-list">{openTournaments.map(t=>{const reg=myRegistrationFor(t);const busy=registrationBusy===t.id;const participants=standaloneParticipants[t.id]||[];return <article className="sp-tournament-card" key={t.id}><div className="sp-tournament-card-top"><span className="sp-status">{t.status==='ongoing'?'Prebieha':'Pripravovaný'}</span><strong>{t.name}</strong></div><div className="sp-tournament-meta"><span><CalendarDays size={15}/> {t.event_date || 'Dátum neurčený'} {t.start_time?.slice(0,5)||''}</span><span><MapPin size={15}/> {t.location || 'Miesto neurčené'}</span><span><Users size={15}/> {t.max_players || 'Bez limitu'} hráčov</span></div><p>Hra: {t.game_type || '501'} · Predbežný systém: {formatLabel(t.settings?.preliminary_format || t.format)} · Štartovné: {Number(t.entry_fee||0).toFixed(2)} €</p>{reg?<div className="sp-my-registration"><span className={reg.status==='waitlist'?'sp-waiting-badge':'sp-registered-badge'}>{reg.status==='waitlist'?'Čakacia listina':'Prihlásený na turnaj'}</span><button className="sp-outline" disabled={busy} onClick={()=>cancelStandaloneRegistration(t)}><UserMinus size={15}/>Odhlásiť sa</button></div>:<button className="sp-primary" disabled={!standalonePlayer||busy||t.status!=='planned'} onClick={()=>registerStandaloneForTournament(t)}>{busy?'Spracúvam…':'Prihlásiť sa na turnaj'}</button>}
                <div className="sp-registered-list"><details><summary><Users size={15}/> Prihlásení hráči ({participants.length})</summary>{participants.length?<ol>{participants.map((player,index)=><li key={player.player_id}><button type="button" className="sp-participant-link" onClick={()=>openHeadToHead(player)} disabled={!standalonePlayer || player.player_id===standalonePlayer.id}>{index+1}. {player.name || 'Hráč'}{player.nickname ? <small>{player.nickname}</small> : null}</button></li>)}</ol>:<p className="sp-empty-small">Zatiaľ nie je prihlásený žiadny hráč.</p>}</details></div>
              </article>})}{!openTournaments.length&&<p className="sp-empty">Momentálne nie sú dostupné žiadne verejné turnaje.</p>}</div>
            </div>}
            {headToHeadPlayer && <div className="sp-modal-backdrop" onClick={()=>setHeadToHeadPlayer(null)}><div className="sp-modal" role="dialog" aria-modal="true" onClick={e=>e.stopPropagation()}><div className="sp-modal-head"><div><span className="sp-kicker">VZÁJOMNÉ ZÁPASY</span><h2>{standalonePlayer?.name} – {headToHeadPlayer.name}</h2></div><button type="button" className="sp-icon-btn" onClick={()=>setHeadToHeadPlayer(null)}><X/></button></div>{headToHeadBusy?<p className="sp-empty">Načítavam vzájomné zápasy…</p>:headToHeadMatches.length?<><div className="sp-registration-summary"><div><strong>{headToHeadMatches.length}</strong><span>Vzájomné zápasy</span></div><div><strong>{headToHeadMatches.filter(m=>m.winner_id===standalonePlayer.id).length}</strong><span>Tvoje výhry</span></div><div><strong>{headToHeadMatches.filter(m=>m.winner_id===headToHeadPlayer.player_id).length}</strong><span>Výhry súpera</span></div></div><div className="sp-list">{headToHeadMatches.map(m=>{const mineFirst=m.player1_id===standalonePlayer.id;const myScore=mineFirst?m.score1:m.score2;const opponentScore=mineFirst?m.score2:m.score1;return <div className="sp-list-row" key={m.id}><strong>{m.tournaments?.name || 'Turnaj'}</strong><span>{myScore ?? '–'} : {opponentScore ?? '–'}</span><small>{m.tournaments?.event_date || 'Dátum neuvedený'} · {m.winner_id===standalonePlayer.id?'Tvoja výhra':m.winner_id===headToHeadPlayer.player_id?'Výhra súpera':'Bez víťaza'}</small></div>})}</div></>:<p className="sp-empty">Zatiaľ ste spolu neodohrali žiadny zaznamenaný a ukončený zápas.</p>}</div></div>}
            {standaloneView==='matches' && <div id="standalone-matches" className="sp-panel" style={{marginTop:22}}><span className="sp-kicker">OSOBNÁ HISTÓRIA</span><h2>Moje zápasy</h2>{standaloneMatches.length?<div className="sp-list">{standaloneMatches.map(m=><div className="sp-list-row" key={m.id}><strong>{m.tournaments?.name || 'Turnaj'}</strong><span>{m.score1 ?? '–'} : {m.score2 ?? '–'}</span><small>{m.status==='completed'||m.status==='finished'?'Ukončený zápas':'Rozpracovaný zápas'}</small></div>)}</div>:<p className="sp-empty">Zatiaľ nemáš zaznamenané žiadne zápasy.</p>}</div>}
          </section>
        </main>
        <style>{`

        .sp-standalone-app .sp-sidebar nav button {width:100%;display:flex;align-items:center;gap:12px;text-align:left;}
        .sp-standalone-app .sp-profile-hero {display:flex;align-items:center;gap:24px;margin-bottom:16px;background:radial-gradient(circle at 90% 0%,#7c3aed33,transparent 42%),linear-gradient(145deg,#1c2b48,#111d30);}
        .sp-standalone-app .sp-profile-photo {width:112px;height:112px;flex:0 0 112px;border-radius:50%;overflow:hidden;display:grid;place-items:center;background:#263854;border:3px solid #a78bfa;color:#c4b5fd;}
        .sp-standalone-app .sp-profile-photo img {width:100%;height:100%;object-fit:cover;}
        .sp-standalone-app .sp-profile-identity {flex:1;min-width:0;}
        .sp-standalone-app .sp-profile-identity h2 {font-size:clamp(23px,3vw,32px);margin:8px 0 4px;}
        .sp-standalone-app .sp-profile-identity p {margin:0 0 12px;}
        .sp-standalone-app .sp-photo-actions {display:flex;flex-direction:column;align-items:flex-start;gap:8px;}
        .sp-standalone-app .sp-photo-actions button {display:flex;align-items:center;gap:8px;}
        .sp-standalone-app .sp-photo-actions small,.sp-standalone-app .sp-stats-grid small {color:#94a3b8;font-size:10px;}
        .sp-standalone-app .sp-stats-grid {display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-bottom:16px;}
        .sp-standalone-app .sp-stats-grid .sp-panel {padding:19px;}
        .sp-standalone-app .sp-stats-grid strong {display:block;font-size:34px;color:#c4b5fd;margin:10px 0 2px;}
        .sp-standalone-app .sp-stats-grid small {display:block;}
        .sp-standalone-app .sp-profile-edit {margin-top:0;}
        @media(max-width:900px) { .sp-standalone-app .sp-stats-grid {grid-template-columns:repeat(2,minmax(0,1fr));} }
        @media(max-width:640px) {
          .sp-standalone-app .sp-profile-hero {flex-wrap:wrap;gap:15px;}
          .sp-standalone-app .sp-profile-photo {width:82px;height:82px;flex-basis:82px;}
          .sp-standalone-app .sp-photo-actions {width:100%;flex-direction:row;flex-wrap:wrap;align-items:center;}
          .sp-standalone-app .sp-photo-actions small {width:100%;}
          .sp-standalone-app .sp-sidebar nav {grid-template-columns:repeat(4,minmax(0,1fr));}
          .sp-standalone-app .sp-sidebar nav button {gap:3px;}
          .sp-standalone-app .sp-sidebar nav button span {font-size:9px;}
          .sp-standalone-app .sp-stats-grid {gap:8px;}
          .sp-standalone-app .sp-stats-grid .sp-panel {padding:13px;}
          .sp-standalone-app .sp-stats-grid strong {font-size:28px;}
        }

        .sp-standalone-app .sp-participant-link { border:0;background:transparent;color:#dce5f2;padding:3px 0;text-align:left;font:inherit;cursor:pointer; }
        .sp-standalone-app .sp-participant-link:not(:disabled):hover { color:var(--sa-cyan);text-decoration:underline; }
        .sp-standalone-app .sp-participant-link:disabled { opacity:.65;cursor:default; }
        .sp-standalone-app .sp-participant-link small { display:block;color:#9aa9bd;font-size:11px;margin-top:3px; }
        /* Samostatny hrac – samostatny vizualny system bez zasahu do klubovej casti */
        .sp-standalone-app {
          --sa-bg:#080f1d; --sa-card:#111d30; --sa-card2:#17263d;
          --sa-line:rgba(148,163,184,.16); --sa-accent:#a78bfa; --sa-cyan:#67e8f9;
          background:radial-gradient(ellipse at 82% -10%,rgba(124,58,237,.22),transparent 38%),#080f1d;
          color:#f8fafc; min-height:100vh;
        }
        .sp-standalone-app .sp-sidebar {background:rgba(8,15,29,.96);border-color:var(--sa-line);padding:26px 18px;}
        .sp-standalone-app .sp-brand {border-color:var(--sa-line);padding-bottom:24px;}
        .sp-standalone-app .sp-brand-mark {background:linear-gradient(135deg,#7c3aed,#2563eb);box-shadow:0 8px 28px #7c3aed55;color:white;font-weight:900;}
        .sp-standalone-app .sp-brand strong {letter-spacing:.08em;font-size:15px;}
        .sp-standalone-app .sp-brand strong span {color:#a78bfa;}
        .sp-standalone-app .sp-brand small,.sp-standalone-app .sp-club span {color:#94a3b8;letter-spacing:.13em;font-size:9px;}
        .sp-standalone-app .sp-club {margin:22px 4px;padding:14px;border:1px solid var(--sa-line);border-radius:14px;background:#111d30;}
        .sp-standalone-app .sp-club strong {display:block;margin-top:6px;font-size:14px;color:#e2e8f0;}
        .sp-standalone-app .sp-sidebar nav {gap:7px;}
        .sp-standalone-app .sp-sidebar nav button {border:1px solid transparent;border-radius:12px;padding:13px 14px;color:#aebbd0;transition:.2s;}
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
        .sp-standalone-app .sp-add-form select {min-width:190px;flex:1;background:#0b1526;border:1px solid #334155;border-radius:12px;padding:14px 15px;color:#fff;outline:none;}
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


  const activePlayers = players.filter(p => p.active);

  const clubCreationWorkspace = !club ? (
    <div className="sp-panel" style={{ marginTop: 18 }}>
      <div className="sp-structure-heading">
        <div>
          <h2>Založiť nový klub alebo občianske združenie</h2>
          <p>Hráči sa vyberajú výhradne z centrálnej databázy Šípky Pro. Každý hráč musí pozvánku potvrdiť vo svojom účte.</p>
        </div>
      </div>

      {!standalonePlayer ? (
        <div className="sp-invite-notice">
          Najskôr si vytvor vlastný hráčsky profil. Bez vlastného profilu nemôžeš založiť klub ani byť jeho zakladateľom.
        </div>
      ) : !clubCreationRequest ? (
        <form className="sp-form-grid" onSubmit={createClubCreationRequest}>
          <label>
            Názov klubu / organizácie
            <input
              value={clubCreationName}
              onChange={event => setClubCreationName(event.target.value)}
              placeholder="Zadaj názov"
              minLength={2}
              required
            />
          </label>
          <label>
            Typ organizácie
            <select value={clubCreationType} onChange={event => setClubCreationType(event.target.value)}>
              <option value="team">Družstvo / klub</option>
              <option value="civic_association">Občianske združenie</option>
            </select>
          </label>
          <div style={{ gridColumn: '1 / -1' }}>
            <button className="sp-primary" disabled={clubCreationBusy}>
              {clubCreationBusy ? 'Vytváram žiadosť…' : 'Pokračovať – výber hráčov'}
            </button>
          </div>
        </form>
      ) : (
        <>
          <div className="sp-invite-notice" style={{ marginBottom: 16 }}>
            <strong>Rozpracovaná žiadosť: {clubCreationRequest.requested_name}</strong>
            <p style={{ margin: '6px 0 0' }}>
              {clubCreationRequest.submitted_at
                ? 'Žiadosť už bola odoslaná asociácii a čaká na kontrolu.'
                : 'Vyber minimálne 5 rôznych hráčov vrátane seba. Pozvánku musí každý hráč osobne potvrdiť.'}
            </p>
          </div>

          {!clubCreationRequest.submitted_at && (
            <>
              <form className="sp-add-form" onSubmit={searchClubCreationPlayers}>
                <input
                  value={clubCreationSearch}
                  onChange={event => setClubCreationSearch(event.target.value)}
                  placeholder="Vyhľadaj hráča podľa mena alebo priezviska"
                  minLength={2}
                />
                <button className="sp-outline" type="submit" disabled={clubCreationSearchBusy}>
                  <Search size={16} />
                  {clubCreationSearchBusy ? 'Hľadám…' : 'Vyhľadať hráčov'}
                </button>
              </form>

              {clubCreationSearchResults.length > 0 && (
                <div style={{ marginTop: 14 }}>
                  <h3>Výsledky vyhľadávania</h3>
                  {clubCreationSearchResults.map(player => {
                    const alreadyInvited = clubCreationPlayers.some(row => row.player_id === player.id);
                    const selected = clubCreationSelectedPlayers.some(item => item.id === player.id);
                    return (
                      <label className="sp-player-row" key={player.id} style={{ cursor: alreadyInvited ? 'default' : 'pointer' }}>
                        <div className="sp-player-info">
                          <strong>{player.name}</strong>
                          {player.nickname && <small>{player.nickname}</small>}
                          {player.id === standalonePlayer?.id && <small>Ty – zakladateľ</small>}
                        </div>
                        <div className="sp-player-actions">
                          {alreadyInvited ? (
                            <span className="sp-registered-badge">Už pozvaný</span>
                          ) : (
                            <input
                              type="checkbox"
                              checked={selected}
                              onChange={() => toggleClubCreationPlayer(player)}
                              aria-label={`Vybrať hráča ${player.name}`}
                            />
                          )}
                        </div>
                      </label>
                    );
                  })}
                  <button
                    className="sp-primary"
                    style={{ marginTop: 12 }}
                    disabled={clubCreationBusy || !clubCreationSelectedPlayers.length}
                    onClick={inviteSelectedClubCreationPlayers}
                  >
                    {clubCreationBusy ? 'Odosielam pozvánky…' : `Odoslať pozvánky (${clubCreationSelectedPlayers.length})`}
                  </button>
                </div>
              )}

              <div style={{ marginTop: 22 }}>
                <h3>Stav pozvaných hráčov</h3>
                <p className="sp-empty-small">
                  Potvrdených hráčov: {clubCreationPlayers.filter(row => row.status === 'accepted').length} / 5
                </p>
                {clubCreationPlayers.length ? clubCreationPlayers.map(row => {
                  const player = row.player_id === standalonePlayer?.id
                    ? standalonePlayer
                    : clubCreationSearchResults.find(item => item.id === row.player_id);
                  const statusLabel = row.status === 'accepted' ? 'Potvrdené' : row.status === 'rejected' ? 'Odmietnuté' : 'Čaká na potvrdenie';
                  return (
                    <div className="sp-list-row" key={row.id}>
                      <strong>{player?.name || (row.player_id === standalonePlayer?.id ? 'Ty – zakladateľ' : 'Vybraný hráč')}</strong>
                      <span>{statusLabel}</span>
                    </div>
                  );
                }) : (
                  <p className="sp-empty-small">Zatiaľ nebol pozvaný žiadny hráč. Nezabudni vybrať aj svoj vlastný profil.</p>
                )}
              </div>

              <button
                className="sp-primary"
                style={{ marginTop: 18 }}
                disabled={clubCreationBusy || clubCreationPlayers.filter(row => row.status === 'accepted').length < 5}
                onClick={submitClubCreationRequest}
              >
                {clubCreationBusy ? 'Odosielam…' : 'Odoslať žiadosť asociácii'}
              </button>
            </>
          )}
        </>
      )}

      {myClubCreationInvitations.length > 0 && (
        <div style={{ marginTop: 24 }}>
          <h3>Pozvánky na založenie klubu</h3>
          <p className="sp-empty-small">Každú pozvánku musíš potvrdiť alebo odmietnuť osobne.</p>
          {myClubCreationInvitations.map(invitation => (
            <div className="sp-list-row" key={invitation.id}>
              <div className="sp-player-info">
                <strong>Pozvánka na založenie klubu</strong>
                <small>Čaká na tvoje rozhodnutie</small>
              </div>
              <div className="sp-player-actions">
                <button
                  className="sp-primary"
                  disabled={clubCreationBusy}
                  onClick={() => respondToClubCreationInvitation(invitation.id, true)}
                >Potvrdiť</button>
                <button
                  className="sp-outline"
                  disabled={clubCreationBusy}
                  onClick={() => respondToClubCreationInvitation(invitation.id, false)}
                >Odmietnuť</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  ) : null;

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
          <strong>{club?.name || 'Sibírka'}</strong>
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
                if (label === 'Kluby') {
                  if (isSuperAdmin) { loadPlatformClubs(); loadPlatformClubRequests(); }
                  else if (!club) loadStandaloneMembershipData();
                }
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
        {isSuperAdmin && platformManagedClubId && club && (
          <div className="sp-panel" style={{marginBottom:16,display:'flex',alignItems:'center',justifyContent:'space-between',gap:12}}>
            <div><strong>Globálna správa SUPERADMINA</strong><p style={{margin:'4px 0 0'}}>Spravuješ klub {club.name} bez klubového členstva.</p></div>
            <button className="sp-outline" onClick={returnToPlatformClubs}>Späť na všetky kluby</button>
          </div>
        )}
        <header className="sp-topbar">
          <button className="sp-menu" onClick={() => setMobileMenu(!mobileMenu)}>
            <Menu />
          </button>

          <div>
            <span>KLUB</span>
            <strong>{club?.name || 'Sibírka'}</strong>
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
                  <span className="sp-kicker">CENTRÁLNA DATABÁZA ŠÍPKY PRO</span>
                  <h1>Hráči</h1>
                  <p>Spoločný zoznam všetkých hráčov Šípky Pro – klubových aj voľných.</p>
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
                  <div className="sp-player-row" key={p.id} onClick={() => openClubPlayerDetail(p)} role="button" tabIndex={0} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openClubPlayerDetail(p); } }} style={{ cursor: 'pointer' }}>
                    <div className="sp-avatar">{p.name?.[0]?.toUpperCase()}</div>
                    <div className="sp-player-info">
                      <strong>{p.name}</strong>
                      <small>{p.nickname || 'Bez prezývky'}</small>
                      <small>{p.club_id ? 'Člen klubu' : 'Voľný hráč'}</small>
                      <small className={(p.user_id || p.auth_user_id) ? 'sp-linked' : 'sp-unlinked'}>
                        {(p.user_id || p.auth_user_id) ? 'Účet Šípky Pro prepojený' : 'Účet nie je prepojený'}
                      </small>
                    </div>
                    <span className={p.active ? 'sp-active' : 'sp-inactive'}>
                      {p.active ? 'Aktívny' : 'Neaktívny'}
                    </span>
                    {(canManagePlayers && (isSuperAdmin || p.club_id === club?.id)) && (
                      <div className="sp-player-actions">
                        {!p.user_id && (
                          <button
                            className="sp-outline"
                            disabled={linkingPlayer === p.id}
                            onClick={e => { e.stopPropagation(); linkPlayerAccount(p); }}
                          >
                            <UserPlus size={14} />
                            {linkingPlayer === p.id ? 'Prepájam…' : 'Prepojiť účet'}
                          </button>
                        )}
                        <button className="sp-icon-btn" onClick={e => { e.stopPropagation(); togglePlayer(p); }}>
                          {p.active ? 'Deaktivovať' : 'Aktivovať'}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
                {!filteredPlayers.length && <p className="sp-empty">Nenašli sa žiadni hráči.</p>}
              </div>

              {canManagePlayers && <div className="sp-panel" style={{marginTop:20}}>
                <h2>Žiadosti o členstvo</h2>
                {membershipRequests.length ? membershipRequests.map(req=><div className="sp-player-row" key={req.id}><div className="sp-player-info"><strong>{req.players?.name || 'Hráč'}</strong><small>{req.players?.nickname || 'Voľný hráč'}</small></div><div className="sp-player-actions"><button className="sp-primary" disabled={membershipBusy} onClick={()=>reviewMembershipRequest(req.id,true)}>Schváliť</button><button className="sp-outline" disabled={membershipBusy} onClick={()=>reviewMembershipRequest(req.id,false)}>Zamietnuť</button></div></div>):<p className="sp-empty">Nemáš žiadne čakajúce žiadosti.</p>}
                <h2 style={{marginTop:24}}>Pozvať hráča do klubu</h2>
                <p>Zadaj e-mail hráča. Vytvorí sa pozvánka a odkaz sa skopíruje na odoslanie hráčovi.</p>
                <form className="sp-add-form" onSubmit={invitePlayerByEmail}><input type="email" value={invitationEmail} onChange={e=>setInvitationEmail(e.target.value)} placeholder="E-mail hráča" required/><button className="sp-primary" disabled={membershipBusy}>Vytvoriť pozvánku</button></form>
              </div>}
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
                      </div>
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
                                    const p1 = getTournamentPlayerName(match.player1_id, managedTournament.id);
                                    const p2 = getTournamentPlayerName(match.player2_id, managedTournament.id);
                                    const isFinished = ['completed','finished'].includes(String(match.status).toLowerCase());
                                    const canPropose = canConfirmForfeit || isAssignedReferee(match);
                                    return <div className="sp-fixture" key={match.id}><span>{match.schedule_wave ? `Vlna ${match.schedule_wave}` : `Kolo ${match.round_number}`} · Terč {match.board_number || '—'}</span><strong>{p1} – {p2}</strong><b>{match.score1 ?? 0}:{match.score2 ?? 0}</b><small>{match.is_forfeit ? 'KONTUMÁCIA' : match.forfeit_proposed_winner_id ? 'Čaká na potvrdenie kontumácie' : match.status || 'planned'}</small>{canManageTournaments && <button className="sp-outline sp-fixture-action" disabled={!match.player1_id || !match.player2_id || isFinished || !!match.forfeit_proposed_winner_id} onClick={() => startScheduledMatch(match)}>Spustiť</button>}{canPropose && !isFinished && !match.is_forfeit && !match.forfeit_proposed_winner_id && <button className="sp-outline sp-fixture-action" disabled={forfeitBusyId === match.id} onClick={() => proposeMatchForfeit(match)}>{forfeitBusyId === match.id ? 'Spracúvam…' : canConfirmForfeit ? 'Kontumovať' : 'Navrhnúť kontumáciu'}</button>}{canConfirmForfeit && match.forfeit_proposed_winner_id && !isFinished && <button className="sp-primary sp-fixture-action" disabled={forfeitBusyId === match.id} onClick={() => confirmMatchForfeit(match)}>{forfeitBusyId === match.id ? 'Potvrdzujem…' : `Potvrdiť: ${getTournamentPlayerName(match.forfeit_proposed_winner_id, managedTournament.id)}`}</button>}</div>;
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
                                  {tournamentMatches.filter(m => !m.group_id && Number(m.round_number) === round).map(match => { const isFinished = ['completed','finished'].includes(String(match.status).toLowerCase()) || !!match.winner_id; const canPropose = canConfirmForfeit || isAssignedReferee(match); return <div className="sp-fixture" key={match.id}><span>Zápas {match.match_number}</span><strong>{getTournamentPlayerName(match.player1_id, managedTournament.id)} – {getTournamentPlayerName(match.player2_id, managedTournament.id)}</strong><b>{match.score1 ?? 0}:{match.score2 ?? 0}</b><small>{match.is_forfeit ? 'KONTUMÁCIA' : match.forfeit_proposed_winner_id ? 'Čaká na potvrdenie kontumácie' : match.winner_id ? 'Ukončený' : 'Pripravený'}</small>{canManageTournaments && <button className="sp-outline sp-fixture-action" disabled={!match.player1_id || !match.player2_id || isFinished || !!match.forfeit_proposed_winner_id} onClick={() => startScheduledMatch(match)}>Spustiť</button>}{canPropose && !isFinished && !match.forfeit_proposed_winner_id && <button className="sp-outline sp-fixture-action" disabled={forfeitBusyId === match.id} onClick={() => proposeMatchForfeit(match)}>{forfeitBusyId === match.id ? 'Spracúvam…' : canConfirmForfeit ? 'Kontumovať' : 'Navrhnúť kontumáciu'}</button>}{canConfirmForfeit && match.forfeit_proposed_winner_id && !isFinished && <button className="sp-primary sp-fixture-action" disabled={forfeitBusyId === match.id} onClick={() => confirmMatchForfeit(match)}>{forfeitBusyId === match.id ? 'Potvrdzujem…' : `Potvrdiť: ${getTournamentPlayerName(match.forfeit_proposed_winner_id, managedTournament.id)}`}</button>}</div>; })}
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
                            <button type="button" className="sp-outline" disabled={publicTournamentLinkBusy === t.id} onClick={() => createTournamentPublicLink(t)}>
                              <ExternalLink size={15} /> {publicTournamentLinkBusy === t.id ? 'Vytváram odkaz…' : publicTournamentLinks[t.id] ? 'Obnoviť verejný odkaz' : 'Odkaz pre divákov'}
                            </button>
                            {publicTournamentLinks[t.id] && <input aria-label="Verejný odkaz na turnaj" readOnly value={publicTournamentLinks[t.id]} onFocus={e => e.target.select()} style={{ width: '100%', minWidth: 0 }} />}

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

          {page === 'Kluby' && (
            <>
              <div className="sp-page-title">
                <div>
                  <span className="sp-kicker">ŠÍPKY PRO / PLATFORMa</span>
                  <h1>Kluby</h1>
                  <p>Prehľad klubov a správa klubového členstva.</p>
                </div>
              </div>

              {isSuperAdmin ? (
                <>
                <div className="sp-panel">
                  <div className="sp-structure-heading">
                    <div>
                      <h2>Správa klubov platformy</h2>
                      <p>SUPERADMIN má prehľad o všetkých kluboch nezávisle od vlastného klubového členstva.</p>
                    </div>
                    <button className="sp-outline" onClick={loadPlatformClubs} disabled={platformClubsLoading}>
                      {platformClubsLoading ? 'Načítavam…' : 'Obnoviť zoznam'}
                    </button>
                  </div>
                  {platformClubsLoading ? (
                    <p className="sp-empty">Načítavam kluby…</p>
                  ) : platformClubs.length ? (
                    platformClubs.map(item => (
                      <div className="sp-player-row" key={item.id} style={{alignItems:'stretch', flexDirection:'column', gap:10}}>
                        <div className="sp-player-info">
                          <strong>{item.name}</strong>
                          <small>Stav: {item.approval_status || 'neuvedený'}</small>
                        </div>
                        <div className="sp-player-actions" style={{width:'100%', display:'grid', gridTemplateColumns:'minmax(0, 1fr) minmax(0, 1fr)', gap:8}}>
                          <button type="button" className="sp-primary" style={{width:'100%', minHeight:44, whiteSpace:'normal'}} onClick={() => openPlatformClub(item)}>Otvoriť správu klubu</button>
                          <button type="button" className="sp-outline" style={{width:'100%', minHeight:44, whiteSpace:'normal'}} onClick={() => {
                            setSelectedPlatformClubId(item.id);
                            setPlatformClubEditName(item.name || '');
                          }}>Upraviť názov</button>
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="sp-empty">Zatiaľ sa nenašli žiadne kluby.</p>
                  )}
                  {selectedPlatformClubId && (
                    <form className="sp-add-form" onSubmit={event => { event.preventDefault(); savePlatformClubName(); }}>
                      <input
                        value={platformClubEditName}
                        onChange={event => setPlatformClubEditName(event.target.value)}
                        placeholder="Nový názov klubu"
                        aria-label="Nový názov klubu"
                      />
                      <button className="sp-primary" disabled={platformClubSaving}>
                        {platformClubSaving ? 'Ukladám…' : 'Uložiť názov'}
                      </button>
                      <button type="button" className="sp-outline" onClick={() => {
                        setSelectedPlatformClubId(null);
                        setPlatformClubEditName('');
                      }}>Zrušiť</button>
                    </form>
                  )}
                </div>

                <div className="sp-panel" style={{marginTop:20}}>
                  <div className="sp-structure-heading">
                    <div>
                      <h2>Žiadosti o založenie klubu</h2>
                      <p>Kontrola žiadostí a pozvaných hráčov pred schválením nového klubu.</p>
                    </div>
                    <button className="sp-outline" onClick={loadPlatformClubRequests} disabled={platformClubRequestsLoading}>
                      {platformClubRequestsLoading ? 'Načítavam…' : 'Obnoviť žiadosti'}
                    </button>
                  </div>
                  {platformClubRequestsLoading ? (
                    <p className="sp-empty">Načítavam žiadosti…</p>
                  ) : platformClubRequests.length ? (
                    platformClubRequests.map(request => {
                      const accepted = request.invitedPlayers.filter(player => player.status === 'accepted').length;
                      const pending = request.invitedPlayers.filter(player => player.status === 'pending').length;
                      const rejected = request.invitedPlayers.filter(player => player.status === 'rejected').length;
                      return (
                        <div className="sp-player-row" key={request.id} style={{alignItems:'flex-start'}}>
                          <div className="sp-player-info" style={{minWidth:0}}>
                            <strong>{request.requested_name}</strong>
                            <small>Typ: {request.organization_type || 'neuvedený'} · Stav: {request.status}</small>
                            <small>Vytvorená: {request.created_at ? new Date(request.created_at).toLocaleString('sk-SK') : 'neuvedené'}</small>
                            <small>Hráči: {accepted} prijatých · {pending} čaká · {rejected} odmietnutých · spolu {request.invitedPlayers.length}</small>
                            {request.review_note ? <small>Poznámka: {request.review_note}</small> : null}
                          </div>
                          <div className="sp-player-actions">
                            <button className="sp-primary" disabled={platformRequestActionId === request.id} onClick={() => reviewPlatformClubRequest(request.id, true)}>
                              {platformRequestActionId === request.id ? 'Spracúvam…' : 'Schváliť'}
                            </button>
                            <button className="sp-outline" disabled={platformRequestActionId === request.id} onClick={() => reviewPlatformClubRequest(request.id, false)}>
                              Zamietnuť
                            </button>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <p className="sp-empty">Momentálne nie sú žiadne čakajúce žiadosti o založenie klubu.</p>
                  )}
                  <label style={{display:'block',marginTop:16}}>Poznámka pri zamietnutí (nepovinná)</label>
                  <input value={platformRequestNote} onChange={event => setPlatformRequestNote(event.target.value)} placeholder="Dôvod zamietnutia žiadosti" />
                </div>
                {!club && clubCreationWorkspace}
                </>
              ) : !club ? (
                <>
                <div className="sp-panel">
                  <h2>Dostupné kluby</h2>
                  <p>Vyber klub, do ktorého chceš požiadať o členstvo.</p>
                  {availableClubs.length ? (
                    <>
                      <select value={selectedClubToJoin} onChange={event => setSelectedClubToJoin(event.target.value)}>
                        <option value="">Vyber klub</option>
                        {availableClubs.map(item => (
                          <option key={item.id} value={item.id}>{item.name}</option>
                        ))}
                      </select>
                      <button className="sp-primary" disabled={!selectedClubToJoin || membershipBusy} onClick={requestClubMembership}>
                        {membershipBusy ? 'Odosielam…' : 'Požiadať o členstvo'}
                      </button>
                    </>
                  ) : (
                    <p className="sp-empty">Momentálne nie sú dostupné žiadne kluby.</p>
                  )}
                  {myMembershipRequests.length > 0 && (
                    <>
                      <h2 style={{marginTop:24}}>Moje žiadosti</h2>
                      {myMembershipRequests.map(request => (
                        <div className="sp-list-row" key={request.id}>
                          <strong>{request.clubs?.name || 'Klub'}</strong>
                          <span>{request.status}</span>
                        </div>
                      ))}
                    </>
                  )}
                </div>
                {clubCreationWorkspace}
                </>
              ) : (
                <div className="sp-panel">
                  <h2>Tvoje klubové členstvo</h2>
                  <p>Aktuálne si členom klubu <strong>{club.name}</strong>.</p>
                  <p>Správu ostatných klubov platformy vykonáva SUPERADMIN.</p>
                </div>
              )}
            </>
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


