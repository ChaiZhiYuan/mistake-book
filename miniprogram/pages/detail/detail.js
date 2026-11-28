const db = wx.cloud.database()

Page({
  data: {
    studentId: "",
    studentName: "",
    inputContent: "",
    tempImage: "",
    mistakesList: [], // 原始数据
    displayList: [],  // 筛选后展示的数据
    availableTags: ["数学", "物理", "英语", "二次函数", "顶点", "最值", "对称轴", "受力分析", "粗心"],
    selectedTags: [],
    
    // 筛选状态
    currentFilter: "all", 
    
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

  // AI 提取标签
  aiExtractTags() {
    const content = this.data.inputContent;
    if (!content) {
      wx.showToast({ title: '请先输入错题内容', icon: 'none' });
      return;
    }
    wx.showLoading({ title: 'AI 正在分析...', mask: true });
    wx.cloud.callFunction({
      name: 'getTags',
      data: { text: content, availableTags: this.data.availableTags }
    }).then(res => {
      wx.hideLoading();
      if (res.result.error) {
        wx.showToast({ title: 'AI分析失败', icon: 'error' });
        return;
      }
      const aiTags = res.result.tags;
      let currentTags = this.data.selectedTags;
      aiTags.forEach(tag => {
        if (!currentTags.includes(tag)) currentTags.push(tag);
      });
      this.setData({ selectedTags: currentTags });
      wx.showToast({ title: 'AI提取成功', icon: 'success' });
    }).catch(err => {
      wx.hideLoading();
      wx.showToast({ title: '云函数调用失败', icon: 'none' });
      console.error(err);
    })
  },

  // 添加错题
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

  // 查询错题
  loadMistakes() {
    db.collection('mistakes').where({
      studentId: this.data.studentId
    }).orderBy('createTime', 'desc').get().then(res => {
      this.setData({
        mistakesList: res.data
      }, () => {
        // 数据查回来之后，立刻执行筛选逻辑
        this.filterData(); 
      })
    })
  },

  // 筛选按钮点击事件 (之前缺失的函数在这里！)
  changeFilter(e) {
    const filter = e.currentTarget.dataset.filter;
    this.setData({ currentFilter: filter }, () => {
      this.filterData();
    });
  },

  // 核心筛选逻辑
  filterData() {
    let list = this.data.mistakesList;
    const filter = this.data.currentFilter;

    if (filter === 'unmastered') {
      list = list.filter(m => m.status == 0); 
    } else if (filter === 'mastered') {
      list = list.filter(m => m.status == 1); 
    }
    // 如果是 'all' 就不过滤，直接显示全部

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
      this.loadMistakes(); // 刷新列表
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

  // ====== AI 解析相关 ======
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
      console.error(err);
    })
  }
})