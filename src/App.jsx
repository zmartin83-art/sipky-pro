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
        }
      `}</style>
    </div>
  );
}

export default App;
