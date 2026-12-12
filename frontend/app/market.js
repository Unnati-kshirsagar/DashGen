'use client';

import { useState, useEffect } from 'react';
import { api, jsonFile, download } from './api';
import { catalogue, Chart, demo } from './charts';
export default function Market({
  user,
  config,
  work,
  activity,
  refresh,
  open,
  go,
  change,
  saved,
  notice
}) {
  const [sources, Z] = useState([]);
  const [published, J] = useState([]);
  const [query, Q] = useState(''),
    [category, C] = useState(''),
    [sort, S] = useState('Recommended'),
    [page, P] = useState(0),
    [choice, D] = useState(null),
    [file, F] = useState(null),
    [report, R] = useState(null),
    [mapping, M] = useState([]),
    [reviews, V] = useState([]);
  const favorites = activity.favorites?.map(r => r.title) || [];
  useEffect(() => {
    if (user) api('/sources').then(Z).catch(() => {});
    api('/published').then(J).catch(() => {});
    api('/reviews').then(V).catch(() => {});
  }, []);
  function select(d) {
    D(d);
    R(null);
    F(null);
    M([]);
  }
  async function inspect(f, d) {
    R(null);
    F(f);
    D(d);
    if (!f) return;
    let body = new FormData();
    body.append('file', f);
    body.append('design', JSON.stringify(d));
    let r = await api('/inspect', body);
    R(r);
    M(r.matches.map((m, i) => i > 1 && m.score < 75 ? '' : m.column));
  }
  async function create(sample) {
    const body = new FormData();
    if (!sample) body.append('file', file);
    body.append('design', JSON.stringify(sample ? {
      ...choice,
      metrics: [],
      group: '',
      sheet: '',
      header: 0
    } : mapping.length ? {
      ...choice,
      group: mapping[0],
      metrics: mapping.slice(1).filter(Boolean)
    } : choice));
    let r = await api('/upload', body);
    await refresh();
    await open(r.id);
  }
  function star(d) {
    work(() => change('favorite', d.title));
  }
  const rating = d => {
    let a = reviews.filter(r => r.title === d.title);
    return a.length ? (a.reduce((n, r) => n + r.rating, 0) / a.length).toFixed(1) : null;
  };
  const all = [...catalogue, ...published];
  const pool = saved ? [...all.filter(d => favorites.includes(d.title)), ...activity.templates.map(t => ({
    ...JSON.parse(t.design),
    version: t.version
  }))] : all;
  const list = pool.filter(d => (!category || d.category === category) && [d.title, d.description, ...(d.fields || [])].join(' ').toLowerCase().includes(query.toLowerCase())).sort((a, b) => sort === 'Name' ? a.title.localeCompare(b.title) : sort === 'Rating' ? rating(b) - rating(a) : Number(favorites.includes(b.title)) - Number(favorites.includes(a.title)));
  if (!choice) return <>
 <header><div><small>DESIGN LIBRARY</small><h1>{saved ? 'Favorites & saved versions' : 'Template marketplace'}</h1></div>
 {user && <label className="upload">Import JSON<input type="file" accept=".json" onChange={e => {
          let f = e.target.files[0];
          if (f) work(async () => {
            if (f.size > 64000) throw Error('Template too large');
            let d = JSON.parse(await f.text());
            await api('/templates', d);
            await refresh();
            select(d);
          });
        }} /></label>}</header>
 <div className="row tools"><input aria-label="Search" placeholder="Search by title or field" value={query} onChange={e => {
        Q(e.target.value);
        P(0);
      }} /><select value={category} aria-label="Category" onChange={e => {
        C(e.target.value);
        P(0);
      }}><option value="">All categories</option>{[...new Set(pool.map(d => d.category))].map(n => <option key={n}>{n}</option>)}</select><select aria-label="Sort" value={sort} onChange={e => S(e.target.value)}>{['Recommended', 'Name', 'Rating'].map(n => <option key={n}>{n}</option>)}</select></div>
 <div className="cards">{list.slice(page * 6, page * 6 + 6).map((d, i) => <section className="panel tile" key={i}>
 <div className="actions"><small>{d.category} / v{d.version || 1}</small>{user && <button aria-label="Favorite" aria-pressed={favorites.includes(d.title)} onClick={() => star(d)}>{favorites.includes(d.title) ? '★' : '☆'}</button>}</div>
 <div className={'thumbnail ' + d.theme}><Chart design={d} rows={demo} /></div>
 <h2>{d.title}</h2><p>{d.description}</p><div className="actions"><span>₹{config.price} · {rating(d) ? rating(d) + ' ★' : 'Unrated'}</span><button onClick={() => {
            const {
              version,
              ...design
            } = d;
            select(design);
          }}>Preview →</button></div></section>)}</div>
 {!list.length && <p>No matching templates.</p>}
 <div className="row"><button disabled={!page} onClick={() => P(page - 1)}>Previous</button>{page + 1} / {Math.max(1, Math.ceil(list.length / 6))}<button disabled={(page + 1) * 6 >= list.length} onClick={() => P(page + 1)}>Next</button></div></>;
  return <>
 <button onClick={() => select(null)}>← Library</button><h1>{choice.title}</h1>
 <div className="split"><section className="panel"><small>INTERACTIVE SAMPLE / V1</small><div className={'showcase ' + choice.theme}><Chart rows={demo} design={choice} /></div><p>{choice.description}</p>
 {choice.calculation ? <p>This saved design requires matching source columns. Group by {choice.calculation.group || 'none'}. Measures {choice.calculation.metrics.map(m => m.label + ' (' + m.op + ' ' + m.column + ' ' + m.other + ')').join(', ')}.</p> : <p>Group by {choice.fields?.[0] || 'a dimension'}. Sum {choice.fields?.[1] || 'a numeric field'}. Optional numeric fields include {choice.fields?.slice(2).join(', ') || 'additional measures'}. Filter by any column.</p>}
 <div className="row"><button onClick={() => work(async () => download(await api('/example', choice, 'POST', true), 'sample.xlsx'))}>Sample XLSX</button><button onClick={() => jsonFile(choice)}>Export JSON</button></div>
 <p>Excel export · ₹{config.price} simulated</p>
 </section>
 <section className="panel form"><h2>Connect your data</h2>
 {!user ? <button className="primary" onClick={() => go('Login')}>Sign in to use template</button> : <>
 {sources.map(s => <button key={s.id} onClick={() => work(async () => {
            let blob = await api('/sources/' + encodeURIComponent(s.id), null, 'GET', true);
            await inspect(new File([blob], s.id + '.json'), choice);
          })}>Import {s.type} · {s.id}</button>)}
 <label>CSV, XLSX, JSON or Parquet · up to 15 MB<input type="file" accept=".csv,.xlsx,.json,.parquet" onChange={e => {
              let f = e.target.files[0];
              if (f) work(() => inspect(f, choice));
            }} /></label>
 <label>Header row<input type="number" min="1" max="51" value={(choice.header || 0) + 1} onChange={e => {
              R(null);
              D({
                ...choice,
                header: Number(e.target.value) - 1
              });
            }} /></label>
 {file && <button onClick={() => work(() => inspect(file, choice))}>Inspect file</button>}
 {report && <>
 {report.sheets.length > 0 && <label>Worksheet<select value={choice.sheet || report.sheets[0]} onChange={e => work(() => inspect(file, {
                ...choice,
                sheet: e.target.value
              }))}>{report.sheets.map(s => <option key={s}>{s}</option>)}</select></label>}
 <div className="status">{report.rows} rows · {report.missing} missing cells · {report.duplicates} duplicate rows · Quality {report.score}/100</div>
 {['trim', 'deduplicate'].map(k => <label key={k}><span><input type="checkbox" checked={!!choice[k]} onChange={e => work(() => inspect(file, {
                  ...choice,
                  [k]: e.target.checked
                }))} /> {k === 'trim' ? 'Trim surrounding spaces' : 'Remove exact duplicate rows'}</span></label>)}
 <h2>Review suggested fields</h2>
 {report.matches.map((m, i) => <label key={i}>{m.field} · {m.score}% match {i > 1 ? '(optional)' : ''}<select value={mapping[i]} onChange={e => M(mapping.map((v, j) => j === i ? e.target.value : v))}><option value="">Skip</option>{report.columns.filter(c => !i || c.numeric).map(c => <option key={c.name}>{c.name}</option>)}</select></label>)}
 <button className="primary" disabled={mapping.slice(0, 2).some(v => !v)} onClick={() => work(() => create(false))}>Confirm & generate</button></>}
 <button onClick={() => work(() => create(true))}>Use demo dataset</button>
 <button onClick={() => work(async () => {
            let r = await api('/templates', choice);
            await refresh();
            notice('Saved version ' + r.version);
          })}>Save template version</button>{(!!user.admin || user.role === 'creator') && <button onClick={() => {
            if (confirm('Publish this design and field names publicly on this installation?')) work(async () => {
              await api('/publish', choice);
              J(await api('/published'));
              await refresh();
              notice('Published.');
            });
          }}>Publish template</button>}</>}
 </section></div>
 <section className="panel"><h2>Reviews</h2>{reviews.filter(r => r.title === choice.title).map((r, i) => <p key={i}>{r.rating} ★ {r.body}</p>)}
 {user && <form className="row" onSubmit={e => {
        e.preventDefault();
        let f = e.target;
        work(async () => {
          await change('review', f.review.value, f.rating.value + choice.title);
          V(await api('/reviews'));
          f.reset();
        });
      }}><select name="rating" aria-label="Stars">{[5, 4, 3, 2, 1].map(v => <option key={v}>{v}</option>)}</select><input name="review" required placeholder="Public review" /><button>Publish review</button></form>}</section>
 <h2>More with this chart</h2><div className="row">{catalogue.filter(t => t.title !== choice.title && t.chart === choice.chart).map(t => <button key={t.title} onClick={() => select(t)}>{t.title}</button>)}</div></>;
}
