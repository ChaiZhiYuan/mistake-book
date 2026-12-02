const db = wx.cloud.database()

Page({
  data: {
    reviewList: [],
    total: 0,
    currentIndex: 0,
    currentQuestion: {},
    showAnswer: false
  },

  onLoad() {
    const app = getApp();
    const list = app.globalData.reviewList || [];
    this.setData({
      reviewList: list,
      total: list.length,
      currentQuestion: list[0] || {}
    });
  },

  // 切换显示答案
  toggleAnswer() {
    this.setData({ showAnswer: true });
  },

  // 提交复习反馈 (核心算法)
  submitReview(e) {
    const level = parseInt(e.currentTarget.dataset.level); // 0忘了, 1模糊, 2秒懂
    const q = this.data.currentQuestion;
    const currentCount = q.reviewCount || 0;

    let nextDays = 1; // 默认明天复习
    let newCount = currentCount;
    let newStatus = q.status;

    if (level === 0) { // 忘了：重置阶段，明天再来
      newCount = 0;
      nextDays = 1;
    } else if (level === 1) { // 模糊：保持当前阶段，推后几天
      newCount = currentCount; // 不升阶
      // 阶段0->2天，阶段1->4天，阶段2->7天
      nextDays = currentCount === 0 ? 2 : (currentCount === 1 ? 4 : 7);
    } else if (level === 2) { // 秒懂：升阶！
      newCount = currentCount + 1;
      if (newCount >= 4) {
        // 连续答对4次，直接毕业
        newStatus = 1; 
        nextDays = 9999; 
      } else {
        // 1阶:3天, 2阶:7天, 3阶:15天
        nextDays = newCount === 1 ? 3 : (newCount === 2 ? 7 : 15);
      }
    }

    // 计算下次复习日期
    const nextDate = new Date(Date.now() + nextDays * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

    wx.showLoading({ title: '记录中...' });

    // 写入数据库
    db.collection('mistakes').doc(q._id).update({
      data: {
        reviewCount: newCount,
        nextReviewDate: nextDate,
        status: newStatus
      }
    }).then(() => {
      wx.hideLoading();
      this.nextQuestion();
    }).catch(err => {
      wx.hideLoading();
      wx.showToast({ title: '记录失败', icon: 'none' });
    });
  },

  // 切换到下一题
  nextQuestion() {
    const nextIndex = this.data.currentIndex + 1;
    if (nextIndex < this.data.total) {
      this.setData({
        currentIndex: nextIndex,
        currentQuestion: this.data.reviewList[nextIndex],
        showAnswer: false
      });
    } else {
      // 全部复习完毕
      this.setData({ currentIndex: nextIndex });
    }
  },

  goBack() {
    wx.navigateBack();
  }
})