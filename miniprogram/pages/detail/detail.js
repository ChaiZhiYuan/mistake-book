const db = wx.cloud.database()

Page({
  data: {
    studentId: "",
    studentName: "",
    inputContent: "",
    tempImage: "",
    mistakesList: [],
    // 预设的标签
    availableTags: ["数学", "物理", "英语", "函数", "受力分析", "粗心"],
    selectedTags: [] // 当前选中的标签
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

  // 选择图片
  chooseImage() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      success: (res) => {
        this.setData({
          tempImage: res.tempFiles[0].tempFilePath
        })
      }
    })
  },

  // 点击切换标签选中状态
  toggleTag(e) {
    const tag = e.currentTarget.dataset.tag;
    let tags = this.data.selectedTags;
    
    if (tags.includes(tag)) {
      tags = tags.filter(t => t !== tag); // 取消选中
    } else {
      tags.push(tag); // 选中
    }
    this.setData({ selectedTags: tags });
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
        console.error(err);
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
        tags: tags, // 存入标签数组
        status: 0,
        createTime: db.serverDate()
      }
    }).then(res => {
      wx.hideLoading();
      wx.showToast({ title: '添加成功', icon: 'success' }); // 这里就有反馈了！
      this.setData({ inputContent: '', tempImage: '', selectedTags: [] }); // 清空
      this.loadMistakes();
    }).catch(err => {
      wx.hideLoading();
      wx.showToast({ title: '数据库保存失败', icon: 'none' });
      console.error(err);
    })
  },

  loadMistakes() {
    db.collection('mistakes').where({
      studentId: this.data.studentId
    }).orderBy('createTime', 'desc').get().then(res => {
      this.setData({
        mistakesList: res.data
      })
    })
  },

  toggleStatus(e) {
    const id = e.currentTarget.dataset.id;
    const currentStatus = e.currentTarget.dataset.status;
    const newStatus = currentStatus === 0 ? 1 : 0;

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

    // 调用云函数提取标签
    aiExtractTags() {
      const content = this.data.inputContent;
      
      if (!content) {
        wx.showToast({ title: '请先输入错题内容', icon: 'none' });
        return;
      }
  
      // 给用户一个加载提示，告诉它 AI 正在思考
      wx.showLoading({ title: 'AI 正在分析...', mask: true });
  
      // 调用刚才写好的云函数
      wx.cloud.callFunction({
        name: 'getTags',
        data: {
          text: content,
          availableTags: this.data.availableTags // 👈 新增：把标签库传给 AI
        }
      }).then(res => {
        wx.hideLoading();
        
        // 如果云函数返回了错误（比如没网、Key不对）
        if (res.result.error) {
          wx.showToast({ title: 'AI分析失败', icon: 'error' });
          console.error(res.result.error);
          return;
        }
  
        const aiTags = res.result.tags; // 拿到 AI 给的标签数组
        
        if (aiTags.length === 0) {
          wx.showToast({ title: 'AI没有识别出标签', icon: 'none' });
          return;
        }
  
        // 把 AI 的标签合并到我们前端选中的标签里
        let currentTags = this.data.selectedTags;
        aiTags.forEach(tag => {
          if (!currentTags.includes(tag)) {
            currentTags.push(tag);
          }
        });
  
        // 更新到页面
        this.setData({ selectedTags: currentTags });
        wx.showToast({ title: 'AI提取成功', icon: 'success' });
        
      }).catch(err => {
        wx.hideLoading();
        wx.showToast({ title: '云函数调用失败', icon: 'none' });
        console.error(err);
      })
    },
})