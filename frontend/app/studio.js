'use client';

import { useState } from 'react';
import { api, download, jsonFile } from './api';
import { Grid, kinds, fmt } from './charts';
export default function Studio({
  data,
  work,
  refresh,
  config,
  notice
}) {
  const [state, S] = useState({
      plan: data.plan,
      design: data.design
    }),
    [past, U] = useState([]),
    [future, F] = useState([]),
    [result, R] = useState(data.result),
    [mobile, M] = useState(false),
    [paid, P] = useState(data.paid),
    [order, O] = useState(null),
    [tab, T] = useState('Preview'),
    [opts, V] = useState([]),
    [messages, A] = useState([]),
    [question, Q] = useState(''),
    [revision, H] = useState(0);
  const {
    plan: p,
    design: d
  } = state;
  const cols = data.columns.map(c => c.name),
    nums = data.columns.filter(c => c.type === 'number').map(c => c.name);
  function change(s) {
    U(a => [...a.slice(-39), state]);
    F([]);
    S(s);
  }
  function plan(v) {
    change({
      ...state,
      plan: {
        ...p,
        ...v
      }
    });
  }
  function design(v) {
    change({
      ...state,
      design: {
        ...d,
        ...v
      }
    });
  }
  function edit(i, v) {
    plan({
      metrics: p.metrics.map((m, j) => j === i ? {
        ...m,
        ...v
      } : m)
    });
  }
  function select(label, value, items, fn, blank = false) {
    return <label>{label}<select value={value || ''} onChange={e => fn(e.target.value)}>{blank && <option value="">None</option>}{items.map(t => <option key={t}>{t}</option>)}</select></label>;
  }
  async function apply(next = state) {
    let r = await api('/save/' + data.id, next);
    R(r);
    await refresh();
  }
  function run(v) {
    const next = {
      ...state,
      plan: {
        ...p,
        ...v
      }
    };
    change(next);
    work(() => apply(next));
  }
  function history(back) {
    let a = back ? past : future;
    if (!a.length) return;
    const next = a.at(-1);
    S(next);
    work(async () => R(await api('/calculate/' + data.id, next.plan)));
    (back ? U : F)(a.slice(0, -1));
    (back ? F : U)(x => [...x, state]);
    H(x => x + 1);
  }
  async function checkout() {
    await apply();
    if (!paid) {
      O(await api('/orders/' + data.id, {}));
      await refresh();
    } else {
      download(await api('/export/' + data.id, null, 'GET', true), 'DashGen.xlsx');
      await refresh();
    }
  }
  async function pay(action) {
    let res = await api('/simulate/' + order.id + '/' + action, {});
    P(res.status === 'simulated');
    O(null);
    await refresh();
    notice(res.status === 'simulated' ? 'Simulation complete. Your workbook is unlocked.' : 'Order ' + res.status + '. No funds moved.');
  }
  async function ask() {
    let a = await api('/chat', {
      dataset: data.id,
      question,
      plan: p
    });
    A([...messages, question, a.message]);
    Q('');
    if (a.plan) {
      change({
        ...state,
        plan: a.plan
      });
      R(a.result);
    }
  }
  function switchPage(index) {
    const pages = [...d.pages];
    const selected = pages[index];
    pages[index] = {
      title: p.title.slice(0, 80),
      chart: d.chart,
      theme: d.theme,
      color: d.color,
      font: d.font,
      layout: d.layout,
      description: d.description,
      plan: p
    };
    const {
      plan: nextPlan,
      ...nextStyle
    } = selected;
    const next = {
      design: {
        ...d,
        ...nextStyle,
        pages
      },
      plan: nextPlan
    };
    work(async () => {
      await apply(next);
      change(next);
      H(x => x + 1);
      V([]);
    });
  }
  function addPage() {
    const title = prompt('New page title');
    if (!title) return;
    const page = {
      title,
      plan: {
        ...p,
        title
      },
      chart: d.chart,
      theme: d.theme,
      color: d.color,
      font: d.font,
      layout: d.layout,
      description: d.description
    };
    const next = {
      ...state,
      design: {
        ...d,
        pages: [...d.pages, page]
      }
    };
    work(async () => {
      await apply(next);
      change(next);
    });
  }
  const template = {
    ...d,
    calculation: p,
    fields: [],
    title: p.title.slice(0, 80),
    group: p.group,
    metrics: p.metrics.filter(m => m.op === 'sum').slice(0, 3).map(m => m.column)
  };
  return <div className={'studio ' + d.theme}>
 <header><div><small>{paid ? 'UNLOCKED' : 'DASHGEN / UNPAID PREVIEW'} · {result.rows} OF {data.rows} ROWS</small><h1>{result.title}</h1></div>
 <div className="row"><button disabled={!past.length} onClick={() => history(true)}>Undo</button><button disabled={!future.length} onClick={() => history(false)}>Redo</button><button onClick={() => work(async () => {
          await apply();
          notice('Project saved.');
        })}>Apply & save</button>
 <button className="primary" disabled={!config.simulator} onClick={() => work(checkout)}>{paid ? 'Download XLSX' : 'Unlock export · ₹' + config.price}</button></div></header>
 <div className="row"><small>REPORT PAGES</small><button aria-pressed="true">{p.title}</button>
 {d.pages.map((q, i) => <span key={i}><button onClick={() => switchPage(i)}>{q.plan.title}</button><button aria-label="Remove page" onClick={() => {
          if (confirm('Remove this page? Apply to save.')) design({
            pages: d.pages.filter((_, n) => n !== i)
          });
        }}>×</button></span>)}
 <button disabled={d.pages.length >= 5} onClick={addPage}>+ Page</button></div>
 {order && <section className="panel"><h2>Local payment simulator · ₹{order.amount / 100}</h2><p>No payment information is collected. Simulate an outcome for this order.</p><div className="row">{['success', 'failed', 'cancelled'].map(a => <button key={a} onClick={() => work(() => pay(a))}>{a}</button>)}</div></section>}
 <div className="row">{['Preview', 'Builder', 'Data explorer', 'AI copilot'].map(t => <button key={t} aria-pressed={tab === t} onClick={() => T(t)}>{t}</button>)}<button onClick={() => M(!mobile)}>{mobile ? 'Desktop' : 'Mobile'} layout</button></div>
 {tab === 'Builder' && <section className="panel builder">
 <div className="filters"><label>Title<input value={p.title} maxLength={80} onChange={e => plan({
            title: e.target.value
          })} /></label>
 <label>Description<input value={d.description} onChange={e => design({
            description: e.target.value
          })} /></label>
 {select('Theme', d.theme, ['light', 'dark', 'emerald'], theme => design({
          theme
        }))}
 {select('Font', d.font, ['Arial', 'Georgia', 'Verdana'], font => design({
          font
        }))}
 <label>Accent<input type="color" value={d.color} onChange={e => design({
            color: e.target.value
          })} /></label></div>
 <h2>Measures</h2><p>First measure drives the chart. Margin is (first − second) / first × 100.</p>
 {p.metrics.map((m, i) => <div className="metricedit" key={i}><label>Label<input value={m.label} onChange={e => edit(i, {
            label: e.target.value
          })} /></label>
 {select('Operation', m.op, ['sum', 'mean', 'count', 'distinct', 'min', 'max', 'median', 'difference', 'ratio', 'margin'], op => edit(i, {
          op
        }))}
 {m.op !== 'count' && select('Measure', m.column, m.op === 'distinct' ? cols : nums, column => edit(i, {
          column
        }), true)}
 {['difference', 'ratio', 'margin'].includes(m.op) && select('Second measure', m.other, nums, other => edit(i, {
          other
        }), true)}
 <button onClick={() => plan({
          metrics: p.metrics.filter((_, j) => i !== j)
        })}>Remove</button></div>)}
 <div className="row"><button disabled={p.metrics.length >= 8} onClick={() => plan({
          metrics: [...p.metrics, {
            label: 'Records',
            op: 'count',
            column: '',
            other: ''
          }]
        })}>+ KPI</button>
 <button onClick={() => jsonFile(template)}>Export design JSON</button>
 <button onClick={() => work(async () => {
          await api('/templates', template);
          await refresh();
          notice('Design saved to library.');
        })}>Save as template</button></div></section>}
 {tab === 'AI copilot' && <section className="panel"><h2>Local analyst</h2><p>Ask Ollama to suggest an editable calculation plan. Check the result before saving.</p>{messages.map((t, i) => <p key={i}>{t}</p>)}<textarea placeholder="Show profit by region" value={question} onChange={e => Q(e.target.value)} /><button disabled={!question.trim()} onClick={() => work(ask)}>Ask local AI</button></section>}
 {tab === 'Data explorer' && <section className="panel scroll"><h2>Field profile</h2><table><thead><tr><th>Column</th><th>Type</th><th>Missing</th><th>Unique</th></tr></thead><tbody>{data.columns.map(c => <tr key={c.name}><td>{c.name}</td><td>{c.type}</td><td>{c.missing}</td><td>{c.unique}</td></tr>)}</tbody></table><h2>First ten rows</h2><table><thead><tr>{cols.map(k => <th key={k}>{k}</th>)}</tr></thead><tbody>{data.preview.map((r, i) => <tr key={i}>{cols.map(k => <td key={k}>{fmt(r[k])}</td>)}</tr>)}</tbody></table></section>}
 <div className="filters">{select('Chart', d.chart, kinds, chart => design({
        chart
      }))}{select('Group by', p.group, cols, group => run({
        group,
        period: ''
      }), true)}
 {select('Filter', p.filter_column, cols, c => {
        run({
          filter_column: c,
          filter_value: ''
        });
        V([]);
        if (c) api('/values/' + data.id + '?column=' + encodeURIComponent(c)).then(V).catch(e => notice(e.message));
      }, true)}
 {p.filter_column && <label>Exact value<input list="values" value={p.filter_value} onChange={e => plan({
          filter_value: e.target.value
        })} /><datalist id="values">{opts.map(v => <option key={v}>{v}</option>)}</datalist></label>}
 {select('Date', p.date, cols, date => plan({
        date,
        period: ''
      }), true)}
 {p.date && <>{['start', 'end'].map(k => <label key={k}>{k}<input type="date" value={p[k]} onChange={e => plan({
            [k]: e.target.value
          })} /></label>)}{select('Period · day/month/year', p.period, ['D', 'M', 'Y'], period => plan({
          period
        }), true)}</>}
 {select('Analysis', p.analysis, ['running', 'rank', 'growth', 'yoy'], analysis => plan({
        analysis
      }), true)}
 <button onClick={() => work(() => apply())}>Apply</button></div>
 <p>{d.description} Drag the dotted handles to move cards. Click a chart group to filter. {p.analysis === 'growth' || p.analysis === 'yoy' ? 'Growth is a percentage.' : 'Group ranking uses absolute values.'}</p>
 <Grid key={revision + '-' + mobile + '-' + result.metrics.length} design={d} result={result} mobile={mobile} update={layout => design({
      layout
    })} filter={name => {
      if (name && p.group && !p.period) run({
        filter_column: p.group,
        filter_value: name
      });
    }} />
 </div>;
}
