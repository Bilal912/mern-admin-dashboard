import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';

const statuses = ['planned', 'active', 'completed'];
const label = s => s.charAt(0).toUpperCase() + s.slice(1);
const date = value => new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
function Icon({ name, size = 20 }) {
  const paths = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></>,
    list: <><path d="M8 6h13M8 12h13M8 18h13"/><path d="M3 6h1M3 12h1M3 18h1"/></>,
    history: <><path d="M3 12a9 9 0 1 0 3-6L3 9"/><path d="M3 3v6h6m3-3v6l4 2"/></>,
    plus: <path d="M12 5v14M5 12h14"/>,
    shield: <><path d="M12 3l8 3v6c0 5-5 8-8 10-3-2-8-5-8-10V6z"/><path d="m9 12 2 2 4-5"/></>,
    out: <><path d="M10 4H4v16h6m5-12 4 4-4 4m4-4H8"/></>,
    search: <><circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/></>
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}
async function request(path, token, options = {}) {
  const response = await fetch('/api' + path, {
    ...options, headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: 'Bearer ' + token } : {}) }
  });
  const data = await response.json();
  if (!response.ok) {
    const error = new Error(data.error ?? 'Request failed');
    error.status = response.status;
    throw error;
  }
  return data;
}
function Login({ onLogin }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault(); setBusy(true); setError('');
    try { onLogin(await request('/login', '', { method: 'POST', body: JSON.stringify({ email, password }) })); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  return <main className="login-page">
    <section className="login-card">
      <div className="brand-mark"><Icon name="grid" size={26}/></div>
      <p className="eyebrow">PROJECT CONSOLE</p>
      <h1>Welcome back</h1>
      <p className="muted">Sign in to manage your project workspace.</p>
      <form onSubmit={submit}>
        <label>Email<input type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)}/></label>
        <label>Password<input type="password" autoComplete="current-password" required maxLength={128} value={password} onChange={e => setPassword(e.target.value)}/></label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </section>
  </main>;
}
function ProjectForm({ project, onSave, onCancel }) {
  const [name, setName] = useState(project?.name ?? '');
  const [status, setStatus] = useState(project?.status ?? 'planned');
  const [busy, setBusy] = useState(false);
  return <form className="editor" onSubmit={async e => {
    e.preventDefault(); setBusy(true);
    try { await onSave({ name, status }); } finally { setBusy(false); }
  }}>
    <h2>{project ? 'Edit project' : 'New project'}</h2>
    <label>Project name<input required maxLength={100} value={name} onChange={e => setName(e.target.value)}/></label>
    <label>Status<select value={status} onChange={e => setStatus(e.target.value)}>{statuses.map(s => <option key={s} value={s}>{label(s)}</option>)}</select></label>
    <div className="actions"><button className="primary" disabled={busy}>Save project</button><button type="button" className="secondary" onClick={onCancel}>Cancel</button></div>
  </form>;
}
function Console({ session, onLogout }) {
  const { token, user } = session;
  const [page, setPage] = useState('overview');
  const [projects, setProjects] = useState([]);
  const [audit, setAudit] = useState([]);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const admin = user.role === 'admin';
  function fail(err) {
    if (err.status === 401) onLogout();
    else setError(err.message);
  }
  async function refresh() {
    setLoading(true); setError('');
    try {
      if (page === 'audit' && admin) setAudit(await request('/audit', token));
      else setProjects(await request('/projects', token));
    } catch (err) { fail(err); }
    finally { setLoading(false); }
  }
  useEffect(() => { void refresh(); }, [page, token]);
  async function save(data) {
    setError('');
    try {
      const id = editing?._id;
      await request(id ? '/projects/' + id : '/projects', token, { method: id ? 'PATCH' : 'POST', body: JSON.stringify(data) });
      setEditing(null); await refresh();
    } catch (err) { fail(err); }
  }
  const counts = Object.fromEntries(statuses.map(s => [s, projects.filter(p => p.status === s).length]));
  const visible = projects.filter(p => (filter === 'all' || p.status === filter) && p.name.toLowerCase().includes(search.toLowerCase()));
  const nav = (key, icon, text) => <button className={'nav-item ' + (page === key ? 'selected' : '')} onClick={() => { setPage(key); setEditing(null); setError(''); }}><Icon name={icon}/>{text}</button>;
  return <div className="layout">
    <aside>
      <div className="brand"><div className="brand-mark"><Icon name="grid" size={22}/></div><div><strong>Project Console</strong><small>Admin workspace</small></div></div>
      <nav aria-label="Main navigation">
        {nav('overview', 'grid', 'Overview')}
        {nav('projects', 'list', 'Projects')}
        {admin && nav('audit', 'history', 'Audit log')}
      </nav>
      <div className="account"><div className="account-icon"><Icon name="shield"/></div><div className="account-text"><strong>{user.email}</strong><small>{label(user.role)}</small></div>
        <button className="icon-button" aria-label="Sign out" onClick={onLogout}><Icon name="out"/></button>
      </div>
    </aside>
    <main className="content">
      <header className="page-header">
        <div><p className="eyebrow">WORKSPACE</p><h1>{page === 'overview' ? 'Overview' : page === 'projects' ? 'Projects' : 'Audit log'}</h1>
          <p className="muted">{page === 'audit' ? 'Recent project changes and their authors.' : 'Track project delivery across your workspace.'}</p></div>
        {admin && page !== 'audit' && <button className="primary" onClick={() => setEditing({})}><Icon name="plus" size={17}/> New project</button>}
      </header>
      {error && <p className="error" role="alert">{error}</p>}
      {editing && <ProjectForm key={editing._id ?? 'new'} project={editing._id ? editing : null} onSave={save} onCancel={() => setEditing(null)}/>}
      {loading ? <p className="muted">Loading workspace…</p> : page === 'audit' ?
        <section className="panel"><h2>Recent activity</h2>
          {audit.length ? <ul className="activity">{audit.map((a, i) => <li key={i}><span className="dot"/><div><strong>{a.project}</strong> was {a.action}<small>{a.actor} · {date(a.at)}</small></div></li>)}</ul> : <p className="muted">No audit events yet.</p>}
        </section> : <>
        {page === 'overview' && <>
          <section className="metrics" aria-label="Project counts">
            {[['Total projects', projects.length, 'total'], ...statuses.map(s => [label(s), counts[s], s])].map(([title, count, kind]) =>
              <article className={'metric ' + kind} key={kind}><span className="metric-label">{title}</span><strong>{count}</strong><span className="metric-line"/></article>)}
          </section>
          <section className="panel distribution"><h2>Status distribution</h2>
            <div className="bar" aria-label="Project status distribution">{statuses.map(s => <span key={s} className={s} style={{ flex: counts[s] }}/>)}</div>
            <div className="legend">{statuses.map(s => <span key={s}><i className={s}/>{label(s)} · {counts[s]}</span>)}</div>
          </section>
        </>}
        <section className="panel">
          <div className="panel-head"><h2>Project register</h2><span className="muted">{visible.length} shown</span></div>
          <div className="filters">
            <label className="search"><Icon name="search" size={18}/><input aria-label="Search projects" placeholder="Search projects" value={search} onChange={e => setSearch(e.target.value)}/></label>
            <select aria-label="Filter by status" value={filter} onChange={e => setFilter(e.target.value)}><option value="all">All statuses</option>{statuses.map(s => <option key={s} value={s}>{label(s)}</option>)}</select>
          </div>
          <div className="table-wrap"><table><thead><tr><th>Project</th><th>Status</th><th>Updated</th>{admin && <th>Action</th>}</tr></thead>
            <tbody>{visible.map(p => <tr key={p._id}><td><strong>{p.name}</strong></td><td><span className={'badge ' + p.status}>{label(p.status)}</span></td><td>{date(p.updatedAt)}</td>{admin && <td><button className="text-button" onClick={() => setEditing(p)}>Edit</button></td>}</tr>)}</tbody>
          </table></div>
          {!visible.length && <p className="empty">No matching projects. {admin && !projects.length ? 'Create your first project to get started.' : 'Try changing the filters.'}</p>}
        </section>
      </>}
    </main>
  </div>;
}
function App() {
  const [session, setSession] = useState(null);
  return session ? <Console session={session} onLogout={() => setSession(null)}/> : <Login onLogin={setSession}/>;
}
createRoot(document.getElementById('root')).render(<App/>);
