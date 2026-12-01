Page({
  data: {
    studentName: "",
    date: "",
    total: 0,
    questions: []
  },

  onLoad() {
    const app = getApp();
    const reportData = app.globalData.reportData;
    
    if (reportData) {
      this.setData({
        studentName: reportData.studentName,
        date: reportData.date,
        total: reportData.questions.length,
        questions: reportData.questions
      });
    }
  },
    // 一键导出 Word
    exportToWord() {
      // 从全局数据里拿到刚才存的数据
      const app = getApp();
      const reportData = app.globalData.reportData;
      
      if (!reportData) return;
  
      wx.showLoading({ title: '正在生成Word...', mask: true });
  
      // 调用刚才写好的云函数
      wx.cloud.callFunction({
        name: 'generateReport',
        data: {
          studentName: reportData.studentName,
          date: reportData.date,
          questions: reportData.questions
        }
      }).then(res => {
        if (!res.result.success) {
          wx.hideLoading();
          wx.showToast({ title: '生成失败', icon: 'error' });
          return;
        }
  
        const fileID = res.result.fileID;
        
        // 下载文件
        wx.cloud.downloadFile({
          fileID: fileID
        }).then(downloadRes => {
          wx.hideLoading();
          // 打开文档，右上角可以直接转发给家长
          wx.openDocument({
            filePath: downloadRes.tempFilePath,
            fileType: 'docx',
            showMenu: true
          });
        }).catch(err => {
          wx.hideLoading();
          wx.showToast({ title: '下载失败', icon: 'none' });
        })
      }).catch(err => {
        wx.hideLoading();
        wx.showToast({ title: '云函数报错', icon: 'none' });
      });
    },
})