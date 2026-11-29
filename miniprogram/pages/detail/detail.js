// 1. 初始化数据库和固定学科库
const db = wx.cloud.database()
const SUBJECTS = ["数学", "物理", "英语", "语文", "化学", "生物"];

Page({
  data: {
    studentId: "",
    studentName: "",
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
    isGenerating: false
  },

  onLoad(options) {
    this.setData({
      studentId: options.id,
      studentName: options.name
    });
    
    // 从本地缓存读取历史沉淀下来的标签库，如果没有就是空数组
    const historyTags = wx.getStorageSync('historyTags') || [];
    this.setData({ historyTags });
    
    this.loadMistakes();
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
  toggleTag(e) {
    const tag = e.currentTarget.dataset.tag;
    let tags = this.data.selectedTags;
    if (tags.includes(tag)) {
      tags = tags.filter(t => t !== tag);
    } else {
      tags.push(tag);
    }
    this.setData({ selectedTags: tags });
  },

  onCustomTagInput(e) {
    this.setData({ customTagInput: e.detail.value });
  },

  addCustomTag() {
    const newTag = this.data.customTagInput.trim();
    if (!newTag) return;

    // 加上 || [] 防御，就算没取到值也是空数组
    let selected = [...(this.data.selectedTags || [])];
    let history = [...(this.data.historyTags || [])];

    // 1. 默认选中
    if (!selected.includes(newTag)) {
      selected.push(newTag);
    }
    // 2. 存入历史缓存池
    if (!history.includes(newTag)) {
      history.push(newTag);
      // 限制池子大小
      if (history.length > 100) history.shift();
      // 存入微信本地缓存
      wx.setStorageSync('historyTags', history);
    }

    this.setData({
      selectedTags: selected,
      historyTags: history,
      customTagInput: "" // 清空自定义输入框
    });
    
    wx.showToast({ title: '已添加并选中', icon: 'none' });
  },

    // 删除已选标签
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
        // 👈 核心：把你自己积累的历史标签全部传给 AI！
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
      
      // 把 AI 提取的标签合并进来，并同步存入历史池子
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
        createTime: db.serverDate()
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

    if (statusFilter === 'unmastered') list = list.filter(m => m.status == 0); 
    if (statusFilter === 'mastered') list = list.filter(m => m.status == 1); 
    if (subjectFilter !== 'all') list = list.filter(m => m.tags && m.tags.includes(subjectFilter));
    if (tagFilter !== 'all') list = list.filter(m => m.tags && m.tags.includes(tagFilter));

    this.setData({ displayList: list }); 
  },

  toggleStatus(e) {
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
      currentAnalysis: analysis || ""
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
      data: { text: this.data.currentContent }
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
  }
})