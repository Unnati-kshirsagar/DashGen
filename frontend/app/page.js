'use client';

import { useEffect, useState } from 'react';
import { Chart, catalogue, demo } from './charts';
import { api, date, download, jsonFile } from './api';
import Studio from './studio';
import Market from './market';
const articles = {
  Features: ['Build from a spreadsheet', 'Inspect column types, review suggested matches, choose a chart and edit calculations. Drag cards to arrange your canvas. Save a reusable design or export a workbook.'],
  'How it works': ['From file to dashboard', '1. Choose a template and review its sample workbook.', '2. Upload your file and confirm the field mapping.', '3. Explore filters, arrange the dashboard and save.', '4. Try local checkout to unlock the Excel report.'],
  About: ['About DashGen', 'DashGen is a self-hosted dashboard studio for teams that want to explore business data locally. The optional analyst uses a local model.'],
  Contact: ['Get support', 'Sign in and open Support to send a ticket to the operator of this installation. For login issues, contact your local system administrator.'],
  FAQ: ['Common questions', 'Do I need Power BI? No. Use the interactive studio and Excel exports locally.', 'Where is my data? The application stores uploads on the host computer.', 'Can I pay now? Checkout is a development simulation. No card details or funds are collected.'],
  Privacy: ['Privacy · development draft', 'This installation stores account details, login events, uploaded files, calculations, tickets and simulated purchases locally. An essential session cookie expires after eight hours. Reviews are public. The optional local analyst receives column profiles, your question and current plan.', 'Delete a project to remove its source from the active library. Account deletion removes personal records from the active database. Ask the operator about backup retention.'],
  Terms: ['Terms · development draft', 'Use files you are authorized to process. Do not upload sensitive data to this development instance. Check results before relying on them. Previews are visible and can be copied. No subscription or live payment is offered.'],
  Refunds: ['Refund policy · development draft', 'This installation simulates purchases. No funds are transferred and no financial refund is needed. Contact support about an incorrect project unlock.']
};
const publicNav = ['Home', 'Templates', 'Features', 'How it works', 'Pricing'];
const portals = ['Overview', 'Templates', 'Saved', 'Orders', 'History', 'Support', 'Teams', 'Account'];
export default function Home() {
  const [orgs, G] = useState([]);
  function switchOrg(id) {
    sessionStorage.workspace = id;
    location.reload();
  }
  async function org(action, value, code = '') {
    await api('/organizations/' + action, {
      value: String(value),
      code: String(code)
    });
    if (action === 'delete') switchOrg('');else await refresh();
  }
  const [user, U] = useState(null),
    [page, P] = useState('Home'),
    [theme, T] = useState('light'),
    [activity, A] = useState({}),
    [projects, L] = useState([]),
    [config, C] = useState({}),
    [project, D] = useState(),
    [staff, S] = useState({}),
    [error, E] = useState(''),
    [busy, B] = useState(false),
    [notice, N] = useState(''),
    [chart, H] = useState('area'),
    [ready, R] = useState(false);
  async function work(fn) {
    B(true);
    E('');
    N('');
    try {
      await fn();
    } catch (e) {
      E(e.message);
    } finally {
      B(false);
    }
  }
  async function refresh() {
    const [me, list, activity] = await Promise.all([api('/me'), api('/projects'), api('/activity')]);
    G(await api('/organizations'));
    U(me);
    L(list.items);
    A(activity);
    if (me.admin || ['support', 'finance'].includes(me.role)) S({
      ...(me.admin ? await api('/admin') : {}),
      ...(await api('/staff'))
    });
  }
  useEffect(() => {
    work(async () => {
      try {
        C(await api('/public'));
        if (await api('/me').catch(() => null)) {
          await refresh();
          P('Overview');
        }
      } finally {
        R(true);
      }
    });
  }, []);
  function go(p) {
    P(p);
    N('');
    E('');
    window.scrollTo(0, 0);
  }
  async function open(id) {
    D(await api('/projects/' + id));
    go('Studio');
  }
  async function change(action, value, code = '') {
    await api('/portal/' + action, {
      value,
      code: String(code)
    });
    await refresh();
  }
  async function security(action, value, code = '') {
    const r = await api('/security/' + action, {
      value,
      code
    });
    if (action === 'delete') location.reload();else if (user) await refresh();
    N(r.message);
  }
  const ctx = {
    user,
    config,
    work,
    refresh,
    activity,
    open,
    go,
    change,
    notice: N
  };
  const nav = user ? [...portals, ...(user.admin || ['finance', 'support'].includes(user.role) ? ['Admin'] : [])] : publicNav;
  if (!ready) return <main>Opening DashGen…</main>;
  return <div className={'site ' + theme}>
 <nav><button className="logo" onClick={() => go(user ? 'Overview' : 'Home')}><b>▥</b> DashGen</button>
 <div className="links">{nav.map(n => <button key={n} aria-current={page === n ? 'page' : undefined} onClick={() => go(n)}>{n}</button>)}</div>
 <button aria-label="Switch theme" onClick={() => T(theme === 'dark' ? 'light' : 'dark')}>{theme === 'dark' ? '☀' : '☾'}</button>
 {user ? <button onClick={() => work(async () => {
        await api('/logout', {});
        switchOrg('');
      })}>Sign out</button> : <><button onClick={() => go('Login')}>Log in</button><button className="primary" onClick={() => go('Register')}>Get started</button></>}
 </nav>
 <main>
 {user && orgs.length > 0 && <div className="row tools">Workspace<select aria-label="Workspace" value={sessionStorage.workspace || ''} onChange={e => switchOrg(e.target.value)}><option value="">Personal</option>{orgs.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}</select></div>}
 {page === 'Teams' && <><h1>Organizations</h1><p>Members share full access to the organization’s dashboards, files and orders. Only the owner can manage membership. Add verified accounts only.</p>
 <button className="primary" onClick={() => {
          let v = prompt('Organization name');
          if (v) work(() => org('create', v));
        }}>Create organization</button>
 {orgs.map(o => <section className="panel" key={o.id}><h2>{o.name}</h2><button onClick={() => switchOrg(o.id)}>Open workspace</button>
 {o.creator === user.id && <><button onClick={() => {
              let v = prompt('Verified member email');
              if (v) work(() => org('add', v, o.id));
            }}>Add member</button>
 <button onClick={() => {
              if (confirm('Delete all shared projects and orders permanently?')) work(() => org('delete', '', o.id));
            }}>Delete organization</button>
 {o.members.map(m => <p key={m.id}>{m.email} {m.id !== user.id && <button onClick={() => work(() => org('remove', m.id, o.id))}>Remove</button>}</p>)}</>}</section>)}</>}
 {error && <div role="alert" className="error">{error}</div>}{notice && <div className="status" role="status">{notice}</div>}
 {busy && <div className="progress" role="status">Working…</div>}
 {page === 'Home' && <>
 <section className="hero"><div><small>SELF-HOSTED ANALYTICS</small><h1>Your spreadsheet,<br /><em>in focus.</em></h1><p>Turn everyday business files into interactive dashboards. Choose a design, check your numbers and export a report.</p><div className="row"><button className="primary" onClick={() => go('Templates')}>Explore templates →</button><button onClick={() => go('Register')}>Create account</button></div></div>
 <div className="panel showcase"><div className="actions"><small>INTERACTIVE SAMPLE</small><select aria-label="Demo chart" value={chart} onChange={e => H(e.target.value)}>{['area', 'column', 'donut'].map(k => <option key={k}>{k}</option>)}</select></div><h2>Sales by group</h2><Chart rows={demo} design={{
              chart,
              theme,
              color: '#087f75'
            }} /></div></section>
 <div className="cards">{['Select a template', 'Review your data', 'Shape the report'].map((t, i) => <section className="panel" key={t}><small>0{i + 1} / WORKFLOW</small><h2>{t}</h2><p>{['Start with a business category or bring your own JSON design.', 'Check suggested columns, missing values and duplicate rows.', 'Change the chart, arrange KPIs and save an Excel report.'][i]}</p></section>)}</div></>}
 {articles[page] && <section className="panel prose"><h1>{articles[page][0]}</h1>{articles[page].slice(1).map(t => <p key={t}>{t}</p>)}</section>}
 {page === 'Pricing' && <section className="panel prose"><h1>Free to explore</h1><h2>₹{config.price} per workbook project</h2><p>Local simulation only. Preview and edit for free. Unlock repeated exports for a single project. No subscription.</p><button className="primary" onClick={() => go('Templates')}>Browse templates</button></section>}
 {['Register', 'Login', 'Reset'].includes(page) && <form key={page} className="panel form" onSubmit={e => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.currentTarget));
        work(async () => {
          if (page === 'Reset') {
            await security('reset', f.password, f.code);
            go('Login');
            N('Password changed. Sign in.');
            return;
          }
          await api('/' + page.toLowerCase(), f);
          await refresh();
          go('Overview');
        });
      }}>
 <h1>{page === 'Register' ? 'Create account' : page === 'Reset' ? 'Reset password' : 'Welcome back'}</h1>
 <label>Email<input type="email" name="email" required /></label>
 {page === 'Reset' && <button type="button" onClick={e => {
          const email = e.target.form.email.value;
          work(() => security('forgot', email));
        }}>Email reset code</button>}
 <label>{page === 'Reset' ? 'New password' : 'Password'}<input type="password" name="password" placeholder="12–128 characters" minLength={12} maxLength={128} required /></label>
 {page !== 'Register' && <label>{page === 'Reset' ? 'Email code' : 'Authenticator code if enabled'}<input name="code" required={page === 'Reset'} /></label>}
 <button className="primary" disabled={busy}>{page}</button><button type="button" onClick={() => go(page === 'Login' ? 'Reset' : 'Login')}>{page === 'Login' ? 'Forgot password?' : 'Back to login'}</button></form>}
 {['Templates', 'Saved'].includes(page) && <Market key={page} {...ctx} saved={page === 'Saved'} />}
 {user && page === 'Overview' && <>
 <header><div><small>WORKSPACE / {user.role.toUpperCase()}</small><h1>My dashboards</h1></div><button className="primary" onClick={() => go('Templates')}>+ Create dashboard</button></header>
 <div className="cards">{[['Projects', projects.length], ['Unlocked', projects.filter(p => p.paid).length], ['Favorites', activity.favorites.length]].map(([k, v]) => <div className="panel stat" key={k}>{k}<strong>{v}</strong></div>)}</div>
 {!projects.length && <div className="panel"><h2>Start your first report</h2><p>Choose a template, then upload a file or use the demo dataset.</p><button onClick={() => go('Templates')}>Select template →</button></div>}
 {projects.map(p => <section className="panel actions" key={p.id}><div><small>{p.paid ? 'UNLOCKED' : 'PREVIEW'} / {date(p.created)}</small><h2>{p.title}</h2>{p.name}</div><div className="row"><button onClick={() => work(async () => {
              if (confirm('Permanently delete this project, source and unlock?')) {
                await api('/projects/' + p.id, null, 'DELETE');
                await refresh();
              }
            })}>Delete</button><button onClick={() => work(async () => {
              const r = await api('/duplicate/' + p.id, {});
              await refresh();
              await open(r.id);
            })}>Duplicate</button><button className="primary" onClick={() => work(() => open(p.id))}>Open →</button></div></section>)}</>}
 {page === 'Studio' && <Studio key={project.id} data={project} {...ctx} />}
 {page === 'Account' && <Account user={user} security={security} work={work} />}
 {page === 'History' && <><h1>Activity</h1>{activity.events.map((r, i) => <div className="panel actions" key={i}>{r.action}<small>{date(r.created)}</small></div>)}</>}
 {page === 'Orders' && <Orders rows={activity.orders} />}
 {page === 'Support' && <><h1>Support</h1><form className="panel" onSubmit={e => {
          e.preventDefault();
          let f = e.target;
          work(async () => {
            await change('ticket', f.body.value);
            f.reset();
          });
        }}><textarea name="body" placeholder="Describe the issue without including credentials" required maxLength={2000} /><button className="primary">Send ticket</button></form></>}
 {page === 'Admin' && <><h1>Administration</h1>{staff.users?.map(u => <div key={u.id} className="panel actions"><div>{u.email} · {u.projects} projects · {u.role}</div><div className="row">{user.role === 'super' && u.role !== 'super' && <select aria-label="Role" value={u.role} onChange={e => work(() => change('role', e.target.value, u.id))}>{['customer', 'creator', 'support', 'finance', 'admin'].map(r => <option key={r}>{r}</option>)}</select>}{!u.admin && <button onClick={() => work(async () => {
              await api('/admin/' + u.id + '/' + !u.disabled, {});
              await refresh();
            })}>{u.disabled ? 'Restore' : 'Suspend'}</button>}</div></div>)}{user.role !== 'support' && <Orders rows={staff.orders} />}</>}
 {['Support', 'Admin'].includes(page) && (page === 'Support' ? activity : staff).tickets?.map(t => <div className="panel" key={t.id}>#{t.id} {t.body}<p>{t.reply || 'Awaiting reply'}</p>{page === 'Admin' && <button onClick={() => work(async () => {
          let v = prompt('Reply');
          if (v) await change('reply', v, t.id);
        })}>Reply</button>}</div>)}
 <footer>DashGen / Local edition {Object.keys(articles).filter(k => !publicNav.includes(k)).map(k => <button key={k} onClick={() => go(k)}>{k}</button>)}</footer>
 </main></div>;
}
function Orders({
  rows = []
}) {
  return <><h2>Development orders · no real charges</h2>{!rows.length && <p>No orders yet.</p>}{rows.map(r => <div className="panel actions" key={r.id}><div>₹{r.amount / 100} · {r.status}<p>{date(r.created)} / {r.id}</p></div>{!!r.paid && <button onClick={() => download(new Blob(['Simulation receipt — no financial value\nOrder ' + r.id + '\nProject ' + r.project + '\nINR ' + r.amount / 100]), 'receipt.txt')}>Receipt</button>}</div>)}</>;
}
function Account({
  user,
  security,
  work
}) {
  const [password, P] = useState(''),
    [code, C] = useState('');
  function action(a) {
    if (a !== 'delete' || confirm('Erase this account and all its projects?')) work(() => security(a, a === 'verify' ? user.email : password, code));
  }
  return <section className="panel form"><h1>Account security</h1>{user.email} · {user.verified ? 'Verified' : 'Unverified'} · {user.role}
 <label>Current password<input type="password" value={password} onChange={e => P(e.target.value)} /></label><label>Email or authenticator code<input value={code} onChange={e => C(e.target.value)} /></label>
 {!user.verified && <><button onClick={() => action('verify')}>Send verification email</button><button onClick={() => action('confirm')}>Confirm email code</button></>}
 {user.mfa ? <button onClick={() => action('disable')}>Disable MFA</button> : <><button onClick={() => action('setup')}>Set up MFA</button><button onClick={() => action('enable')}>Confirm MFA</button></>}
 {!user.admin && <button onClick={() => action('delete')}>Delete account</button>}</section>;
}
