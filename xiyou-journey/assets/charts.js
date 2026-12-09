// 图表初始化 —— 西游·八十一难 策划案
(function () {
  var style = getComputedStyle(document.documentElement);
  var accent = style.getPropertyValue('--accent').trim() || '#a8322a';
  var accent2 = style.getPropertyValue('--accent2').trim() || '#8a6a1c';
  var ink = style.getPropertyValue('--ink').trim() || '#1e1b16';
  var muted = style.getPropertyValue('--muted').trim() || '#6d6454';
  var rule = style.getPropertyValue('--rule').trim() || '#d8cfbb';
  var bg2 = style.getPropertyValue('--bg2').trim() || '#efe9db';

  function axisLabel() {
    return { color: muted, fontSize: 12, fontFamily: 'PlexSerif, serif' };
  }
  function baseGrid() {
    return { left: 56, right: 28, top: 36, bottom: 48, containLabel: true };
  }

  /* ---------- 图 1-2 核心循环转化漏斗 ---------- */
  var elLoop = document.getElementById('chart-loop');
  if (elLoop && window.echarts) {
    var cLoop = echarts.init(elLoop, null, { renderer: 'svg' });
    cLoop.setOption({
      animation: false,
      tooltip: {
        trigger: 'item', appendToBody: true,
        formatter: '{b}<br/>目标转化：{c}%'
      },
      series: [{
        type: 'funnel',
        left: '8%',
        right: '8%',
        top: 16,
        bottom: 16,
        minSize: '32%',
        sort: 'descending',
        gap: 2,
        label: {
          color: ink, fontSize: 12, fontFamily: 'PlexSerif, serif',
          position: 'inside', formatter: '{b}　{c}%'
        },
        itemStyle: {
          borderColor: '#f6f3ea',
          borderWidth: 2,
          color: function (p) {
            var palette = ['#a8322a', '#b04a34', '#b9673c', '#a8834a', '#8a6a1c', '#6d6454'];
            return palette[p.dataIndex] || accent;
          }
        },
        data: [
          { value: 100, name: '打开游戏' },
          { value: 82, name: '进入关卡' },
          { value: 74, name: '走完三段遭遇' },
          { value: 68, name: '首通拿到装备' },
          { value: 61, name: '回营地换装' },
          { value: 55, name: '再进下一难' }
        ]
      }]
    });
    window.addEventListener('resize', function () { cLoop.resize(); });
  }

  /* ---------- 图 3-2 九卷推荐战力曲线 ---------- */
  var elPower = document.getElementById('chart-power');
  if (elPower && window.echarts) {
    var milestones = [800, 3200, 3600, 9000, 9500, 24000, 25000, 62000,
      64000, 150000, 155000, 320000, 330000, 650000, 680000, 1300000,
      1350000, 2600000];
    var xs = [];
    var ys = [];
    for (var v = 0; v < 9; v++) {
      var from = milestones[v * 2];
      var to = milestones[v * 2 + 1];
      for (var i = 0; i < 9; i++) {
        var t = i / 8;
        xs.push(v * 9 + i + 1);
        ys.push(Math.round(from * Math.pow(to / from, t)));
      }
    }
    var cPower = echarts.init(elPower, null, { renderer: 'svg' });
    cPower.setOption({
      animation: false,
      grid: baseGrid(),
      tooltip: {
        trigger: 'axis', appendToBody: true,
        formatter: function (p) {
          return '第 ' + p[0].axisValue + ' 难<br/>推荐战力：' + p[0].data.toLocaleString();
        }
      },
      xAxis: {
        type: 'category',
        data: xs,
        name: '难号',
        nameTextStyle: axisLabel(),
        axisLabel: { color: muted, fontSize: 11, interval: 8 },
        axisLine: { lineStyle: { color: rule } },
        splitLine: { show: false }
      },
      yAxis: {
        type: 'log',
        name: '战力（对数）',
        nameTextStyle: axisLabel(),
        axisLabel: {
          color: muted, fontSize: 11, fontFamily: 'JetMono, monospace',
          formatter: function (val) {
            if (val >= 10000) return (val / 10000) + '万';
            return val;
          }
        },
        splitLine: { lineStyle: { color: 'rgba(216,207,187,.55)', type: 'dashed' } }
      },
      series: [{
        type: 'line',
        data: ys,
        smooth: false,
        symbol: 'circle',
        symbolSize: 4,
        lineStyle: { color: accent, width: 2 },
        itemStyle: { color: accent },
        areaStyle: {
          color: {
            type: 'linear', x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [
              { offset: 0, color: 'rgba(168,50,42,.16)' },
              { offset: 1, color: 'rgba(168,50,42,0)' }
            ]
          }
        },
        markLine: {
          silent: true,
          symbol: 'none',
          lineStyle: { color: accent2, type: 'dotted', width: 1 },
          label: { color: accent2, fontSize: 11, formatter: '{b}' },
          data: [
            { xAxis: '9', name: '卷二' },
            { xAxis: '18', name: '卷三' },
            { xAxis: '27', name: '卷四' },
            { xAxis: '36', name: '卷五' },
            { xAxis: '45', name: '卷六' },
            { xAxis: '54', name: '卷七' },
            { xAxis: '63', name: '卷八' },
            { xAxis: '72', name: '卷九' }
          ]
        }
      }]
    });
    window.addEventListener('resize', function () { cPower.resize(); });
  }

  /* ---------- 图 4-1 装备品阶产出分布 ---------- */
  var elDrop = document.getElementById('chart-drop');
  if (elDrop && window.echarts) {
    var cDrop = echarts.init(elDrop, null, { renderer: 'svg' });
    cDrop.setOption({
      animation: false,
      color: ['#b9ae97', '#7d8f5e', '#3E6E8E', '#6b5b8c', '#a8322a', '#8a6a1c'],
      tooltip: {
        trigger: 'item', appendToBody: true,
        formatter: '{b}<br/>{c} 件（{d}%）'
      },
      legend: {
        bottom: 0,
        textStyle: { color: muted, fontSize: 12, fontFamily: 'PlexSerif, serif' },
        itemWidth: 12, itemHeight: 12
      },
      series: [{
        type: 'pie',
        radius: ['38%', '66%'],
        center: ['50%', '44%'],
        avoidLabelOverlap: true,
        itemStyle: { borderColor: '#f6f3ea', borderWidth: 2 },
        label: {
          color: ink, fontSize: 12, fontFamily: 'PlexSerif, serif',
          formatter: '{b}\n{c} 件'
        },
        labelLine: { lineStyle: { color: rule } },
        data: [
          { value: 9, name: '凡（卷一）' },
          { value: 9, name: '良（卷二）' },
          { value: 18, name: '灵（卷三至四）' },
          { value: 18, name: '仙（卷五至六）' },
          { value: 18, name: '神（卷七至八）' },
          { value: 9, name: '圣（卷九）' }
        ]
      }]
    });
    window.addEventListener('resize', function () { cDrop.resize(); });
  }

  /* ---------- 图 5-1 单日在线时长与养成节点 ---------- */
  var elCurve = document.getElementById('chart-curve');
  if (elCurve && window.echarts) {
    var cCurve = echarts.init(elCurve, null, { renderer: 'svg' });
    cCurve.setOption({
      animation: false,
      color: [accent, accent2],
      grid: baseGrid(),
      tooltip: { trigger: 'axis', appendToBody: true },
      legend: {
        bottom: 0,
        textStyle: { color: muted, fontSize: 12, fontFamily: 'PlexSerif, serif' },
        itemWidth: 14, itemHeight: 2
      },
      xAxis: {
        type: 'category',
        data: ['第 1 天', '第 3 天', '第 7 天', '第 14 天', '第 30 天', '第 60 天', '第 90 天'],
        axisLabel: { color: muted, fontSize: 11 },
        axisLine: { lineStyle: { color: rule } },
        splitLine: { show: false }
      },
      yAxis: {
        type: 'value',
        name: '分钟 / 日',
        nameTextStyle: axisLabel(),
        axisLabel: { color: muted, fontSize: 11, fontFamily: 'JetMono, monospace' },
        splitLine: { lineStyle: { color: 'rgba(216,207,187,.55)', type: 'dashed' } }
      },
      series: [
        {
          name: '主线推进',
          type: 'line',
          smooth: true,
          symbol: 'circle',
          symbolSize: 6,
          data: [48, 44, 40, 32, 22, 13, 9],
          lineStyle: { width: 2.2 },
          areaStyle: { color: 'rgba(168,50,42,.08)' },
          markPoint: {
            symbol: 'pin',
            symbolSize: 34,
            itemStyle: { color: accent },
            label: { color: '#fff', fontSize: 10, formatter: '{b}' },
            data: [
              { name: '首卷', coord: ['第 7 天', 40] },
              { name: '卷四', coord: ['第 30 天', 22] },
              { name: '通关', coord: ['第 90 天', 9] }
            ]
          }
        },
        {
          name: '养成与日常',
          type: 'line',
          smooth: true,
          symbol: 'circle',
          symbolSize: 6,
          data: [10, 16, 20, 23, 26, 28, 30],
          lineStyle: { width: 2.2, type: 'dashed' }
        }
      ]
    });
    window.addEventListener('resize', function () { cCurve.resize(); });
  }

  /* ---------- Mermaid ---------- */
  if (window.mermaid) {
    mermaid.initialize({
      startOnLoad: true,
      theme: 'base',
      securityLevel: 'loose',
      themeVariables: {
        fontFamily: 'PlexSerif, serif',
        fontSize: '14px',
        primaryColor: '#f6f3ea',
        primaryTextColor: '#1e1b16',
        primaryBorderColor: '#a8322a',
        lineColor: '#8a6a1c',
        secondaryColor: '#efe9db',
        tertiaryColor: '#efe9db',
        clusterBkg: '#efe9db',
        clusterBorder: '#d8cfbb',
        nodeBorder: '#a8322a',
        edgeLabelBackground: '#f6f3ea'
      },
      flowchart: { curve: 'basis', padding: 14, useMaxWidth: true }
    });
  }
})();
