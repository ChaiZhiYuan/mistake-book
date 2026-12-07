import * as echarts from '../../components/ec-canvas/echarts';
const db = wx.cloud.database();
let pieChart = null;
let barChart = null;

Page({
  data: {
    studentId: "",
    studentName: "",
    ecPie: { onInit: initPieChart },
    ecBar: { onInit: initBarChart },
    weakTags: [],        
    advice: "",          
    isLoadingAdvice: true 
  },

  onLoad(options) {
    this.setData({ studentId: options.id, studentName: options.name });
    this.loadDataAndRender();
  },

  onUnload() {
    if (pieChart) pieChart.dispose();
    if (barChart) barChart.dispose();
  },

  loadDataAndRender() {
    db.collection('mistakes').where({ studentId: this.data.studentId }).get().then(res => {
      const mistakes = res.data;
      let subjectCount = {}; 
      let mastered = 0;
      let unmastered = 0;
      let tagCounts = {}; 

      mistakes.forEach(item => {
        if (item.status == 0) {
          unmastered++;
          if (item.tags && item.tags.length > 0) {
            item.tags.forEach(t => {
              tagCounts[t] = (tagCounts[t] || 0) + 1;
            });
          }
        } else {
          mastered++;
        }
        
        if (item.tags && item.tags.length > 0) {
          let sub = item.tags[0]; 
          subjectCount[sub] = (subjectCount[sub] || 0) + 1;
        }
      });

      let pieData = Object.keys(subjectCount).map(key => ({ name: key, value: subjectCount[key] }));
      if (pieData.length === 0) pieData = [{ name: '暂无错题', value: 1 }];

      let sortedTags = Object.keys(tagCounts).sort((a, b) => tagCounts[b] - tagCounts[a]);
      let weakTags = sortedTags.slice(0, 3).map(t => `${t} (错${tagCounts[t]}次)`);
      this.setData({ weakTags });

      // 渲染图表（加个小延迟，确保 ec-canvas 已经初始化完毕）
      setTimeout(() => {
        this.renderPie(pieData);
        this.renderBar(mastered, unmastered);
      }, 300);

      this.fetchAIAdvice(mistakes.length, unmastered, weakTags);
    })
  },

  fetchAIAdvice(total, unmastered, weakTags) {
    wx.cloud.callFunction({
      name: 'getDashboardAdvice',
      data: { total, unmastered, weakTags }
    }).then(res => {
      this.setData({
        advice: res.result.advice,
        isLoadingAdvice: false
      });
    }).catch(err => {
      this.setData({
        advice: "学情诊断加载失败，请稍后再试。",
        isLoadingAdvice: false
      });
    });
  },

  // 渲染饼图（核心代码全在这里）
  renderPie(data) {
    if (!pieChart) {
      console.error("饼图实例未初始化");
      return;
    }
    const option = {
      color: ['#5470c6', '#91cc75', '#fac858', '#ee6666', '#73c0de', '#3ba272'],
      tooltip: { trigger: 'item' },
      legend: { bottom: 0, left: 'center' },
      series: [{
        name: '学科占比',
        type: 'pie',
        radius: ['40%', '70%'],
        avoidLabelOverlap: false,
        itemStyle: { borderRadius: 10, borderColor: '#fff', borderWidth: 2 },
        label: { show: false, position: 'center' },
        data: data
      }]
    };
    pieChart.setOption(option);
  },

  // 渲染柱状图（核心代码全在这里）
  renderBar(mastered, unmastered) {
    if (!barChart) {
      console.error("柱状图实例未初始化");
      return;
    }
    const option = {
      tooltip: { trigger: 'axis' },
      grid: { left: '10%', right: '10%', bottom: '15%', containLabel: true },
      xAxis: {
        type: 'category',
        data: ['已掌握', '未掌握'],
        axisTick: { alignWithLabel: true }
      },
      yAxis: { type: 'value', minInterval: 1 },
      series: [{
        name: '错题数量',
        type: 'bar',
        barWidth: '40%',
        data: [
          { value: mastered, itemStyle: { color: '#2ba471' } },
          { value: unmastered, itemStyle: { color: '#e34d59' } }
        ],
        label: { show: true, position: 'top' }
      }]
    };
    barChart.setOption(option);
  }
});

function initPieChart(canvas, width, height, dpr) {
  pieChart = echarts.init(canvas, null, { width, height, devicePixelRatio: dpr });
  canvas.setChart(pieChart);
  return pieChart;
}

function initBarChart(canvas, width, height, dpr) {
  barChart = echarts.init(canvas, null, { width, height, devicePixelRatio: dpr });
  canvas.setChart(barChart);
  return barChart;
}