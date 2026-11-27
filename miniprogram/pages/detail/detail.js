const db = wx.cloud.database()

Page({
  data: {
    studentId: "",
    studentName: "",
    inputContent: "",
    tempImage: "", // 用来存放临时图片路径
    mistakesList: [] // 错题列表
  },

  onLoad(options) {
    this.setData({
      studentId: options.id,
      studentName: options.name
    });
    this.loadMistakes();
  },

  // 监听文本输入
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

  // 添加错题（核心逻辑，会先判断有没有图片）
  addMistake() {
    const content = this.data.inputContent;
    const studentId = this.data.studentId;
    const tempImage = this.data.tempImage;

    if (!content && !tempImage) {
      wx.showToast({ title: '请输入内容或选择图片', icon: 'none' });
      return;
    }

    wx.showLoading({ title: '保存中...' });

    if (tempImage) {
      // 有图片，先上传图片到云存储
      wx.cloud.uploadFile({
        cloudPath: `mistakes/${studentId}_${Date.now()}.jpg`,
        filePath: tempImage,
      }).then(uploadRes => {
        // 图片上传成功，把 fileID 和文字一起存入数据库
        this.saveToDB(content, uploadRes.fileID, studentId);
      }).catch(err => {
        wx.hideLoading();
        console.error("图片上传失败", err);
      })
    } else {
      // 没有图片，直接存文字
      this.saveToDB(content, "", studentId);
    }
  },

  // 实际写入数据库的函数
  saveToDB(content, fileID, studentId) {
    db.collection('mistakes').add({
      data: {
        studentId: studentId,
        content: content,
        imageUrl: fileID, // 图片的云存储ID
        status: 0,
        createTime: db.serverDate()
      }
    }).then(res => {
      wx.hideLoading();
      wx.showToast({ title: '添加成功' });
      this.setData({ inputContent: '', tempImage: '' });
      this.loadMistakes();
    })
  },

  // 查询当前学生的错题
  loadMistakes() {
    db.collection('mistakes').where({
      studentId: this.data.studentId
    }).get().then(res => {
      this.setData({
        mistakesList: res.data
      })
    })
  },

  // 切换掌握状态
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

  // 删除错题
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
  }
})