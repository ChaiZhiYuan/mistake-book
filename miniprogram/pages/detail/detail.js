// 1. 初始化数据库和固定学科库
const db = wx.cloud.database()
const SUBJECTS = ["数学", "物理", "英语", "语文", "化学", "生物"];

Page({
  data: {
    studentId: "",
    studentName: "",
    role: "teacher", // 默认是老师视角
    inputContent: "",
    tempImage: "",
    customTagInput: "",
    
    // 列表数据
    mistakesList: [], 
    displayList: [],  
    
    // 标签库
    historyTags: [],
    selectedTags: [],
    
    // 筛选状态
    currentFilter: "all", 
    currentTagFilter: "all",
    currentSubjectFilter: "all", 
    usedTags: [],
    usedSubjects: [],
    
    // AI 解析弹窗状态
    showPopup: false,
    currentAnalysis: "",
    currentMistakeId: "",
    currentContent: "",
    isGenerating: false,

    currentVariations: "", // 存放变式题结果
    isGeneratingVar: false // 变式题加载状态
  },

  onLoad(options) {
    this.setData({
      studentId: options.id,
      studentName: options.name,
      // 核心修复：接收角色参数，没传就是老师
      role: options.role || 'teacher' 
    });
    
    // 从本地缓存读取历史沉淀下来的标签库，如果没有就是空数组
    const historyTags = wx.getStorageSync('historyTags') || [];
    this.setData({ historyTags });
    
    this.loadMistakes();
  },

  // 分享给学生
  onShareAppMessage() {
    return {
      title: `【${this.data.studentName}】的专属错题本，请查收`,
      path: `/pages/detail/detail?id=${this.data.studentId}&name=${this.data.studentName}&role=student`
    }
  },

  onContentInput(e) {
    this.setData({ inputContent: e.detail.value });
  },

  chooseImage() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      success: (res) => {
        this.setData({ tempImage: res.tempFiles[0].tempFilePath })
      }
    })
  },

  // ===== 标签相关 =====
  onCustomTagInput(e) {
    this.setData({ customTagInput: e.detail.value });
  },

  addCustomTag() {
    const newTag = this.data.customTagInput.trim();
    if (!newTag) return;

    let selected = [...(this.data.selectedTags || [])];
    let history = [...(this.data.historyTags || [])];

    if (!selected.includes(newTag)) {
      selected.push(newTag);
    }
    if (!history.includes(newTag)) {
      history.push(newTag);
      if (history.length > 100) history.shift();
      wx.setStorageSync('historyTags', history);
    }

    this.setData({
      selectedTags: selected,
      historyTags: history,
      customTagInput: ""
    });
    wx.showToast({ title: '已添加并选中', icon: 'none' });
  },

  removeTag(e) {
    const tag = e.currentTarget.dataset.tag;
    let tags = this.data.selectedTags.filter(t => t !== tag);
    this.setData({ selectedTags: tags });
  },

  // ===== AI 提取标签 =====
  aiExtractTags() {
    const content = this.data.inputContent;
    if (!content) {
      wx.showToast({ title: '请先输入错题内容', icon: 'none' });
      return;
    }
    wx.showLoading({ title: 'AI 正在分析...', mask: true });
    
    wx.cloud.callFunction({
      name: 'getTags',
      data: { 
        text: content, 
        availableTags: this.data.historyTags 
      }
    }).then(res => {
      wx.hideLoading();
      if (res.result.error) {
        wx.showToast({ title: 'AI分析失败', icon: 'error' });
        return;
      }
      const aiTags = res.result.tags;
      
      if (aiTags.length === 0) {
        wx.showToast({ title: 'AI没有识别出有效标签', icon: 'none' });
        return;
      }

      let currentTags = [...this.data.selectedTags];
      let history = [...this.data.historyTags];
      
      aiTags.forEach(tag => {
        if (!currentTags.includes(tag)) currentTags.push(tag);
        if (!history.includes(tag)) {
           history.push(tag);
           wx.setStorageSync('historyTags', history);
        }
      });

      this.setData({ 
        selectedTags: currentTags,
        historyTags: history 
      });
      wx.showToast({ title: 'AI提取成功', icon: 'success' });
      
    }).catch(err => {
      wx.hideLoading();
      wx.showToast({ title: '云函数调用失败', icon: 'none' });
      console.error(err);
    })
  },

  // ===== 添加错题 =====
  addMistake() {
    const content = this.data.inputContent;
    const studentId = this.data.studentId;
    const tempImage = this.data.tempImage;
    const tags = this.data.selectedTags;

    if (!content && !tempImage) {
      wx.showToast({ title: '请输入内容或选择图片', icon: 'none' });
      return;
    }
    wx.showLoading({ title: '保存中...' });

    if (tempImage) {
      wx.cloud.uploadFile({
        cloudPath: `mistakes/${studentId}_${Date.now()}.jpg`,
        filePath: tempImage,
      }).then(uploadRes => {
        this.saveToDB(content, uploadRes.fileID, studentId, tags);
      }).catch(err => {
        wx.hideLoading();
        wx.showToast({ title: '图片上传失败', icon: 'none' });
      })
    } else {
      this.saveToDB(content, "", studentId, tags);
    }
  },

  saveToDB(content, fileID, studentId, tags) {
    db.collection('mistakes').add({
      data: {
        studentId: studentId,
        content: content,
        imageUrl: fileID,
        tags: tags,
        status: 0,
        createTime: db.serverDate(),
        // 👇 新增：把下一次复习日期设为“明天”（格式：YYYY-MM-DD）
        nextReviewDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().split('T')[0]
      }
    }).then(res => {
      wx.hideLoading();
      wx.showToast({ title: '添加成功', icon: 'success' });
      this.setData({ inputContent: '', tempImage: '', selectedTags: [] });
      this.loadMistakes();
    }).catch(err => {
      wx.hideLoading();
      wx.showToast({ title: '保存失败', icon: 'none' });
    })
  },

  // ===== 数据加载与筛选 =====
  loadMistakes() {
    db.collection('mistakes').where({
      studentId: this.data.studentId
    }).orderBy('createTime', 'desc').get().then(res => {
      const mistakes = res.data;
      let allSubjects = new Set();
      let allKnowledgeTags = new Set();

      mistakes.forEach(m => {
        if (m.tags && m.tags.length > 0) {
          m.tags.forEach(t => {
            if (SUBJECTS.includes(t)) {
              allSubjects.add(t);
            } else {
              allKnowledgeTags.add(t);
            }
          });
        }
      });

      this.setData({
        mistakesList: mistakes,
        usedSubjects: Array.from(allSubjects),
        usedTags: Array.from(allKnowledgeTags)
      }, () => {
        this.filterData(); 
      })
    })
  },

  changeFilter(e) {
    this.setData({ currentFilter: e.currentTarget.dataset.filter }, () => this.filterData());
  },

  changeTagFilter(e) {
    this.setData({ currentTagFilter: e.currentTarget.dataset.tag }, () => this.filterData());
  },

  changeSubjectFilter(e) {
    this.setData({ 
      currentSubjectFilter: e.currentTarget.dataset.subject,
      currentTagFilter: "all" 
    }, () => this.filterData());
  },

  filterData() {
    let list = this.data.mistakesList;
    const statusFilter = this.data.currentFilter;
    const subjectFilter = this.data.currentSubjectFilter;
    const tagFilter = this.data.currentTagFilter;

    // 👇 新增：如果是“今日复习”模式
    if (statusFilter === 'review') {
      const today = new Date().toISOString().split('T')[0];
      // 筛选条件：状态是未掌握，且（没有设定日期 或 设定的复习日期 <= 今天）
      list = list.filter(m => 
        m.status == 0 && 
        (!m.nextReviewDate || m.nextReviewDate <= today)
      );
    } else {
      // 正常的状态筛选
      if (statusFilter === 'unmastered') list = list.filter(m => m.status == 0); 
      if (statusFilter === 'mastered') list = list.filter(m => m.status == 1); 
    }

    if (statusFilter === 'unmastered') list = list.filter(m => m.status == 0); 
    if (statusFilter === 'mastered') list = list.filter(m => m.status == 1); 
    if (subjectFilter !== 'all') list = list.filter(m => m.tags && m.tags.includes(subjectFilter));
    if (tagFilter !== 'all') list = list.filter(m => m.tags && m.tags.includes(tagFilter));

    this.setData({ displayList: list }); 
  },

  toggleStatus(e) {
    if (this.data.role !== 'teacher') return; // 学生不能点

    const id = e.currentTarget.dataset.id;
    const currentStatus = e.currentTarget.dataset.status;
    const newStatus = currentStatus == 0 ? 1 : 0;

    db.collection('mistakes').doc(id).update({
      data: { status: newStatus }
    }).then(res => {
      wx.showToast({ title: '状态已更新', icon: 'none' });
      this.loadMistakes();
    })
  },

  deleteMistake(e) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '提示',
      content: '确定要删除这道错题吗？',
      success: (res) => {
        if (res.confirm) {
          db.collection('mistakes').doc(id).remove().then(res => {
            wx.showToast({ title: '删除成功' });
            this.loadMistakes();
          })
        }
      }
    })
  },

  // ===== AI 解析相关 =====
  showAnalysis(e) {
    const { id, content, analysis } = e.currentTarget.dataset;
    this.setData({
      showPopup: true,
      currentMistakeId: id,
      currentContent: content,
      currentAnalysis: analysis || "",
      currentVariations: "" // 👈 每次打开清空变式题
    });
  },

  closePopup() {
    this.setData({ showPopup: false });
  },
  
  onPopupVisibleChange(e) {
    this.setData({ showPopup: e.detail.visible });
  },

  generateAnalysis() {
    if (!this.data.currentContent) {
      wx.showToast({ title: '没有题目内容无法解析', icon: 'none' });
      return;
    }
    
    this.setData({ isGenerating: true });
    wx.showLoading({ title: 'AI 深度思考中...', mask: true });

    wx.cloud.callFunction({
      name: 'getAnalysis',
      data: { text: this.data.currentContent,
              grade: this.data.studentGrade
            }
    }).then(res => {
      wx.hideLoading();
      this.setData({ isGenerating: false });
      
      if (res.result.error) {
        wx.showToast({ title: '生成失败', icon: 'error' });
        return;
      }

      const aiText = res.result.analysis;
      this.setData({ currentAnalysis: aiText });
      
      db.collection('mistakes').doc(this.data.currentMistakeId).update({
        data: { analysis: aiText }
      }).then(() => {
        this.loadMistakes(); 
      });
      
    }).catch(err => {
      wx.hideLoading();
      this.setData({ isGenerating: false });
      wx.showToast({ title: '云函数错误', icon: 'none' });
    })
  },

  // 跳转到复习卷页面
  goToReport() {
    const unmasteredQuestions = this.data.mistakesList.filter(m => m.status == 0);
    
    if (unmasteredQuestions.length === 0) {
      wx.showToast({ title: '当前没有未掌握的错题哦', icon: 'none' });
      return;
    }

    const app = getApp();
    app.globalData.reportData = {
      studentName: this.data.studentName,
      questions: unmasteredQuestions,
      date: new Date().toLocaleDateString()
    };

    wx.navigateTo({
      url: '/pages/report/report'
    });
  },

    // 复习打卡
    markAsReviewed(e) {
      const id = e.currentTarget.dataset.id;
      const reviewCount = e.currentTarget.dataset.count || 0;
      
      // 根据复习次数，决定下次出现的时间（天数）
      // 0次：3天后  |  1次：7天后  |  2次：15天后  |  3次以上：直接标记已掌握
      let daysToAdd = 3;
      let isMastered = false;
      
      if (reviewCount === 0) {
        daysToAdd = 3;
      } else if (reviewCount === 1) {
        daysToAdd = 7;
      } else if (reviewCount >= 2) {
        isMastered = true; // 第三次复习记住了，直接毕业
      }
  
      const nextDate = new Date(Date.now() + daysToAdd * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
  
      // 更新数据库
      db.collection('mistakes').doc(id).update({
        data: {
          reviewCount: reviewCount + 1, // 增加复习次数
          nextReviewDate: isMastered ? "" : nextDate, // 如果毕业了就不设日期了
          status: isMastered ? 1 : 0 // 如果毕业了，状态变更为已掌握
        }
      }).then(() => {
        wx.showToast({ title: '打卡成功，已安排下次复习', icon: 'none' });
        this.loadMistakes(); // 刷新列表
      })
    },

    goToReviewMode() {
      const app = getApp();
      // 把当前页面的复习队列存到全局
      app.globalData.reviewList = this.data.displayList;
      wx.navigateTo({
        url: '/pages/review/review'
      });
    },

    onPullDownRefresh() {
      this.loadMistakes();
      wx.stopPullDownRefresh();
    },

    //调用生成变式题的方法
    generateVariations() {
      if (!this.data.currentContent) {
        wx.showToast({ title: '没有原题内容', icon: 'none' });
        return;
      }
      
      this.setData({ isGeneratingVar: true });
      wx.showLoading({ title: '老师正在出题...', mask: true });
  
      wx.cloud.callFunction({
        name: 'getVariations',
        data: { text: this.data.currentContent }
      }).then(res => {
        wx.hideLoading();
        this.setData({ isGeneratingVar: false });
        
        if (res.result.error) {
          wx.showToast({ title: '生成失败', icon: 'error' });
          return;
        }
  
        this.setData({ currentVariations: res.result.variations });
        wx.showToast({ title: '出题成功', icon: 'success' });
      }).catch(err => {
        wx.hideLoading();
        this.setData({ isGeneratingVar: false });
        wx.showToast({ title: '网络异常', icon: 'none' });
      })
    },

    goToDashboard() {
      wx.navigateTo({
        url: `/pages/dashboard/dashboard?id=${this.data.studentId}&name=${this.data.studentName}`
      });
    }
})