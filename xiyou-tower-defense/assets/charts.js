// 图表初始化 —— 西游·镇妖塔方案
(function () {
  var style = getComputedStyle(document.documentElement);
  var accent = style.getPropertyValue('--accent').trim() || '#a8322a';
  var accent2 = style.getPropertyValue('--accent2').trim() || '#8a6a1c';
  var ink = style.getPropertyValue('--ink').trim() || '#1e1b16';
  var muted = style.getPropertyValue('--muted').trim() || '#6d6454';
  var rule = style.getPropertyValue('--rule').trim() || '#d8cfbb';
  var bg2 = style.getPropertyValue('--bg2').trim() || '#efe9db';

  function baseGrid() {
    return { left: 48, right: 24, top: 28, bottom: 42, containLabel: true };
  }
  function axisLabel() {
    return { color: muted, fontSize: 12, fontFamily: 'PlexSerif, serif' };
  }

  /* ---------- 图 3-1 首包体积预算 ---------- */
  var elBudget = document.getElementById('chart-budget');
  if (elBudget && window.echarts) {
    var cBudget = echarts.init(elBudget, null, { renderer: 'svg' });
    cBudget.setOption({
      animation: false,
      tooltip: { trigger: 'item', appendToBody: true, formatter: '{b}<br/>{c} KB ({d}%)' },
      legend: {
        bottom: 0, textStyle: { color: muted, fontSize: 12, fontFamily: 'PlexSerif, serif' },
        itemWidth: 12, itemHeight: 12
      },
      color: ['#a8322a', '#8a6a1c', '#3E6E8E', '#5C8A4A', '#B08968', '#4A3A5C'],
      series: [{
        type: 'pie',
        radius: ['38%', '66%'],
        center: ['50%', '44%'],
        avoidLabelOverlap: true,
        itemStyle: { borderColor: '#f6f3ea', borderWidth: 2 },
        label: { color: ink, fontSize: 12, fontFamily: 'PlexSerif, serif', formatter: '{b}\n{c}KB' },
        labelLine: { lineStyle: { color: rule } },
        data: [
          { value: 820, name: '引擎与框架' },
          { value: 700, name: '大厅与 UI' },
          { value: 620, name: '第一回场景' },
          { value: 500, name: '角色 Spine' },
          { value: 380, name: '特效与音效' },
          { value: 180, name: '配置与字体' }
        ]
      }]
    });
    window.addEventListener('resize', function () { cBudget.resize(); });
  }

  /* ---------- 图 4-1 法宝定位矩阵 ---------- */
  var elMatrix = document.getElementById('chart-matrix');
  if (elMatrix && window.echarts) {
    var cMatrix = echarts.init(elMatrix, null, { renderer: 'svg' });
    cMatrix.setOption({
      animation: false,
      tooltip: {
        trigger: 'item', appendToBody: true,
        formatter: function (p) {
          return p.data.name + '<br/>射程：' + p.data.value[0] + '<br/>DPS：' + p.data.value[1] +
            '<br/>费用：' + p.data.cost;
        }
      },
      grid: baseGrid(),
      xAxis: {
        name: '射程', nameLocation: 'middle', nameGap: 28,
        nameTextStyle: { color: muted, fontSize: 12, fontFamily: 'PlexSerif, serif' },
        min: 0, max: 10, splitLine: { lineStyle: { color: rule, type: 'dashed' } },
        axisLine: { lineStyle: { color: rule } },
        axisLabel: axisLabel(),
        axisTick: { show: false }
      },
      yAxis: {
        name: 'DPS', nameLocation: 'middle', nameGap: 40,
        nameTextStyle: { color: muted, fontSize: 12, fontFamily: 'PlexSerif, serif' },
        min: 0, max: 200, splitLine: { lineStyle: { color: rule, type: 'dashed' } },
        axisLine: { lineStyle: { color: rule } },
        axisLabel: axisLabel(),
        axisTick: { show: false }
      },
      series: [{
        type: 'scatter',
        symbolSize: function (d) { return d[2]; },
        label: {
          show: true, position: 'top', color: ink, fontSize: 12,
          fontFamily: 'PlexSerif, serif',
          formatter: function (p) { return p.data.name; }
        },
        itemStyle: {
          color: function (p) { return p.data.color; },
          opacity: 0.82,
          borderColor: ink,
          borderWidth: 1
        },
        data: [
          { name: '金刚琢', value: [2.5, 170, 30], cost: '中', color: '#C8A24A' },
          { name: '杨柳枝', value: [6.0, 40, 24], cost: '低', color: '#5C8A4A' },
          { name: '净瓶', value: [5.5, 95, 28], cost: '中', color: '#3E6E8E' },
          { name: '芭蕉扇', value: [3.0, 150, 34], cost: '高', color: '#B03A2E' },
          { name: '定海珠', value: [4.5, 70, 32], cost: '高', color: '#8A6A3A' },
          { name: '紧箍咒', value: [9.5, 120, 40], cost: '大招', color: '#4A3A5C' }
        ]
      }]
    });
    window.addEventListener('resize', function () { cMatrix.resize(); });
  }

  /* ---------- 图 4-2 波次曲线 ---------- */
  var elWave = document.getElementById('chart-wave');
  if (elWave && window.echarts) {
    var cWave = echarts.init(elWave, null, { renderer: 'svg' });
    cWave.setOption({
      animation: false,
      tooltip: { trigger: 'axis', appendToBody: true },
      legend: {
        top: 0, textStyle: { color: muted, fontSize: 12, fontFamily: 'PlexSerif, serif' },
        itemWidth: 12, itemHeight: 12
      },
      grid: { left: 48, right: 52, top: 44, bottom: 38, containLabel: true },
      xAxis: {
        type: 'category',
        data: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'],
        name: '波次', nameLocation: 'middle', nameGap: 28,
        nameTextStyle: { color: muted, fontSize: 12, fontFamily: 'PlexSerif, serif' },
        axisLine: { lineStyle: { color: rule } },
        axisLabel: axisLabel(),
        axisTick: { show: false }
      },
      yAxis: [
        {
          type: 'value', name: '敌人数量',
          nameTextStyle: { color: muted, fontSize: 12, fontFamily: 'PlexSerif, serif' },
          splitLine: { lineStyle: { color: rule, type: 'dashed' } },
          axisLine: { lineStyle: { color: rule } },
          axisLabel: axisLabel()
        },
        {
          type: 'value', name: '血量倍率',
          nameTextStyle: { color: muted, fontSize: 12, fontFamily: 'PlexSerif, serif' },
          splitLine: { show: false },
          axisLine: { lineStyle: { color: rule } },
          axisLabel: axisLabel()
        }
      ],
      series: [
        {
          name: '敌人数量', type: 'bar', barWidth: '46%',
          itemStyle: { color: accent, opacity: 0.78, borderRadius: [3, 3, 0, 0] },
          data: [8, 12, 16, 14, 18, 22, 16, 20, 14, 25]
        },
        {
          name: '血量倍率', type: 'line', yAxisIndex: 1, smooth: true,
          symbol: 'circle', symbolSize: 7,
          lineStyle: { color: accent2, width: 2.5 },
          itemStyle: { color: accent2 },
          areaStyle: {
            color: {
              type: 'linear', x: 0, y: 0, x2: 0, y2: 1,
              colorStops: [
                { offset: 0, color: 'rgba(138,106,28,.22)' },
                { offset: 1, color: 'rgba(138,106,28,0)' }
              ]
            }
          },
          data: [1.0, 1.2, 1.5, 1.8, 2.2, 2.8, 3.2, 3.8, 4.5, 6.5]
        }
      ]
    });
    window.addEventListener('resize', function () { cWave.resize(); });
  }

  /* ---------- 图 4-3 难度曲线 ---------- */
  var elDiff = document.getElementById('chart-difficulty');
  if (elDiff && window.echarts) {
    var cDiff = echarts.init(elDiff, null, { renderer: 'svg' });
    var levels = [];
    for (var i = 1; i <= 81; i++) levels.push(String(i));
    var diff = [];
    for (var j = 1; j <= 81; j++) {
      var base = Math.pow(j / 81, 1.35) * 92 + 8;
      if (j % 9 === 0) base += 8;
      if (j % 5 === 0) base += 5;
      diff.push(Math.min(100, Math.round(base)));
    }
    var marks = [
      { xAxis: '10', name: '首充' },
      { xAxis: '25', name: '卡点' },
      { xAxis: '45', name: '月卡' },
      { xAxis: '63', name: '卡点' },
      { xAxis: '81', name: '终局' }
    ];
    cDiff.setOption({
      animation: false,
      tooltip: { trigger: 'axis', appendToBody: true },
      grid: { left: 48, right: 28, top: 34, bottom: 38, containLabel: true },
      xAxis: {
        type: 'category', data: levels, boundaryGap: false,
        name: '关卡', nameLocation: 'middle', nameGap: 28,
        nameTextStyle: { color: muted, fontSize: 12, fontFamily: 'PlexSerif, serif' },
        axisLine: { lineStyle: { color: rule } },
        axisLabel: { color: muted, fontSize: 11, fontFamily: 'PlexSerif, serif', interval: 8 },
        axisTick: { show: false }
      },
      yAxis: {
        type: 'value', min: 0, max: 100, name: '难度',
        nameTextStyle: { color: muted, fontSize: 12, fontFamily: 'PlexSerif, serif' },
        splitLine: { lineStyle: { color: rule, type: 'dashed' } },
        axisLine: { lineStyle: { color: rule } },
        axisLabel: axisLabel()
      },
      series: [{
        type: 'line', smooth: true, showSymbol: false,
        lineStyle: {
          color: accent, width: 2.6,
          shadowColor: 'rgba(168,50,42,.18)', shadowBlur: 8
        },
        areaStyle: {
          color: {
            type: 'linear', x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [
              { offset: 0, color: 'rgba(168,50,42,.20)' },
              { offset: 1, color: 'rgba(168,50,42,0)' }
            ]
          }
        },
        markPoint: {
          symbol: 'circle', symbolSize: 9,
          itemStyle: { color: accent2, borderColor: '#f6f3ea', borderWidth: 2 },
          label: {
            show: true, position: 'top', color: accent2, fontSize: 11,
            fontFamily: 'PlexSerif, serif', distance: 8
          },
          data: marks
        },
        data: diff
      }]
    });
    window.addEventListener('resize', function () { cDiff.resize(); });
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
