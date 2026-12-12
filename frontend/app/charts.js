'use client';

import { useEffect, useRef } from 'react';
export const kinds = ['column', 'bar', 'line', 'area', 'pie', 'donut', 'scatter', 'heatmap', 'funnel', 'treemap', 'gauge', 'waterfall', 'table'];
export const palette = ['#087f75', '#5361d4', '#c16a28', '#9b48aa', '#236caf'];
export const catalogue = [['Sales', 'Region', 'Revenue', 'Units', 'column'], ['Finance', 'Date', 'Revenue', 'Cost', 'area'], ['HR', 'Department', 'Employees', 'Vacancies', 'donut'], ['Marketing', 'Campaign', 'Clicks', 'Conversions', 'bar'], ['Inventory', 'Product', 'Stock', 'Reorder quantity', 'treemap'], ['Supply chain', 'Route', 'Shipments', 'Delays', 'column'], ['Procurement', 'Supplier', 'Spend', 'Orders', 'pie'], ['Retail', 'Store', 'Sales', 'Returns', 'bar'], ['E-commerce', 'Date', 'Orders', 'Revenue', 'line'], ['Customer analytics', 'Customer', 'Purchases', 'Revenue', 'donut'], ['Manufacturing', 'Plant', 'Output', 'Defects', 'column'], ['Project management', 'Project', 'Hours', 'Budget', 'bar'], ['Banking', 'Branch', 'Deposits', 'Loans', 'pie'], ['Healthcare', 'Department', 'Visits', 'Admissions', 'column'], ['Executive KPIs', 'Date', 'Revenue', 'Profit', 'area']].map(([category, x, y, z, chart], i) => ({
  schemaVersion: 1,
  category,
  title: category + ' overview',
  description: 'Compare ' + y.toLowerCase() + ' and ' + z.toLowerCase() + ' by ' + x.toLowerCase() + '.',
  fields: [x, y, z],
  theme: 'light',
  chart,
  color: palette[i % 5],
  font: 'Arial'
}));
export const demo = [18, 32, 26, 45, 38, 57, 52, 68].map((value, i) => ({
  name: 'Group ' + (i + 1),
  value
}));
export function Chart({
  rows,
  design,
  onSelect
}) {
  const el = useRef(),
    handler = useRef();
  handler.current = onSelect;
  useEffect(() => {
    let disposed = false,
      chart,
      observer;
    if (design.chart === 'table' || !rows.length) return;
    import('echarts').then(e => {
      if (disposed) return;
      chart = e.init(el.current, null, {
        renderer: 'svg'
      });
      observer = new ResizeObserver(() => chart.resize());
      observer.observe(el.current);
      let kind = design.chart,
        horizontal = kind === 'bar',
        data = rows.map(g => ({
          ...g
        })),
        textStyle = {
          color: design.theme === 'dark' ? '#bbcad9' : '#64748b',
          fontFamily: design.font
        };
      let options = {
        animationDuration: 350,
        textStyle,
        color: [design.color, '#78cec3', '#5863c6', '#eda55a', '#a48bd4'],
        tooltip: {
          renderMode: 'richText',
          confine: true
        },
        grid: {
          left: 12,
          right: 24,
          bottom: 12,
          top: 24,
          containLabel: true
        }
      };
      let series = {
        type: kind,
        data
      };
      if (['pie', 'donut'].includes(kind)) Object.assign(series, {
        type: 'pie',
        radius: [kind === 'pie' ? 0 : '48%', '74%'],
        label: {
          ...textStyle,
          overflow: 'truncate',
          width: 72
        }
      });else if (kind === 'gauge') Object.assign(series, {
        data: data.slice(0, 1),
        max: Math.max(100, ...data.map(d => d.value)),
        detail: {
          fontSize: 20,
          color: design.color
        }
      });else if (kind === 'treemap') Object.assign(series, {
        roam: false,
        nodeClick: false,
        breadcrumb: {
          show: false
        }
      });else if (kind !== 'funnel') {
        let cat = {
            type: 'category',
            data: data.map(d => d.name),
            axisLabel: {
              ...textStyle,
              width: 75,
              overflow: 'truncate'
            }
          },
          num = {
            type: 'value',
            axisLabel: textStyle,
            splitLine: {
              lineStyle: {
                opacity: .2
              }
            }
          };
        options.xAxis = horizontal ? num : cat;
        options.yAxis = horizontal ? cat : num;
        if (kind === 'area' || kind === 'line') {
          series.type = 'line';
          series.smooth = .25;
          if (kind === 'area') series.areaStyle = {
            opacity: .16
          };
        }
        if (kind === 'column' || horizontal) {
          series.type = 'bar';
          series.barMaxWidth = 42;
          series.itemStyle = {
            borderRadius: 5
          };
        }
        if (kind === 'heatmap') {
          options.yAxis = {
            type: 'category',
            data: ['']
          };
          options.visualMap = {
            show: false,
            min: Math.min(0, ...data.map(d => d.value)),
            max: Math.max(1, ...data.map(d => d.value)),
            inRange: {
              color: ['#dbeaea', design.color]
            }
          };
          series.data = data.map((d, i) => [i, 0, d.value]);
        }
        if (kind === 'waterfall') {
          let total = 0,
            offset = [];
          series = {
            type: 'bar',
            stack: 'change',
            data: data.map(d => {
              let v = d.value || 0;
              offset.push(Math.min(total, total + v));
              total += v;
              return {
                name: d.name,
                value: Math.abs(v),
                itemStyle: {
                  color: v < 0 ? '#d55757' : design.color
                }
              };
            })
          };
          options.series = [{
            type: 'bar',
            stack: 'change',
            silent: true,
            itemStyle: {
              color: 'transparent'
            },
            data: offset
          }, series];
        }
      }
      chart.setOption({
        ...options,
        series: options.series || [series]
      });
      chart.on('click', e => handler.current?.(e.name));
    });
    return () => {
      disposed = true;
      observer?.disconnect();
      chart?.dispose();
    };
  }, [rows, design.chart, design.color, design.theme, design.font]);
  if (design.chart === 'table') return <Breakdown rows={rows} />;
  if (!rows.length) return <p>Select a grouping field or clear the filter.</p>;
  return <div className="plot" ref={el} role="img" aria-label={design.chart + ' chart of ' + rows.length + ' groups'} />;
}
export function Breakdown({
  rows
}) {
  return <table><thead><tr><th>Group</th><th>Value</th></tr></thead><tbody>{rows.map((g, i) => <tr key={i}><td>{g.name}</td><td>{fmt(g.value)}</td></tr>)}</tbody></table>;
}
export const fmt = v => v == null ? '—' : typeof v === 'number' ? v.toLocaleString('en-IN', {
  maximumFractionDigits: 2
}) : String(v);
export function Grid({
  design,
  result,
  update,
  filter,
  mobile
}) {
  const root = useRef(),
    callback = useRef();
  callback.current = update;
  useEffect(() => {
    let grid,
      closed = false;
    import('gridstack').then(({
      GridStack
    }) => {
      if (closed) return;
      grid = GridStack.init({
        cellHeight: 49,
        margin: 6,
        handle: '.handle',
        disableDrag: mobile,
        disableResize: mobile,
        column: 12
      }, root.current);
      grid.on('change', () => callback.current(grid.engine.nodes.map(({
        id,
        x,
        y,
        w,
        h
      }) => ({
        id,
        x,
        y,
        w,
        h
      }))));
    });
    return () => {
      closed = true;
      grid?.destroy(false);
    };
  }, [mobile, result.metrics.length]);
  const widgets = [...result.metrics.map((m, i) => ['k' + i, m.label, <strong key={i}>{fmt(m.value)}{m.op === 'margin' ? '%' : ''}</strong>]), ['chart', (result.metrics[0]?.label || 'Value') + ' by ' + (result.plan.group || 'group'), <Chart key="c" design={design} rows={result.groups} onSelect={filter} />], ['table', 'Breakdown', <Breakdown key="t" rows={result.groups} />]];
  return <div className={'grid-stack ' + (mobile ? 'mobile' : '')} ref={root} style={{
    fontFamily: design.font
  }}>
 {widgets.map(([id, title, content], i) => {
      const defaultBox = id === 'chart' ? [0, Math.ceil(i / 3) * 3, 8, 9] : id === 'table' ? [8, Math.ceil((i - 1) / 3) * 3, 4, 9] : [i % 3 * 4, Math.floor(i / 3) * 3, 4, 3];
      const box = design.layout?.find(b => b.id === id);
      const [x, y, w, h] = mobile ? [0, i * 9, 12, id.startsWith('k') ? 3 : 9] : box ? [box.x, box.y, box.w, box.h] : defaultBox;
      return <div className="grid-stack-item" key={id} gs-id={id} gs-x={x} gs-y={y} gs-w={w} gs-h={h} gs-min-h="2" gs-min-w="2"><section className="grid-stack-item-content panel"><div className="handle">⠿　{title}</div>{content}</section></div>;
    })}
 </div>;
}
