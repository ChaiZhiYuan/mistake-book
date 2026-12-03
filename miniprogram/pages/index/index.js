const db = wx.cloud.database()

Page({
  data: {
    studentsList: [],
    inputName: "",
    inputGrade: ""
  },

  onShow() {
    // 每次页面显示时，重新拉取数据
    this.loadStudents(); 
  },

  onNameInput(e) {
    this.setData({ inputName: e.detail.value });
  },
  onGradeInput(e) {
    this.setData({ inputGrade: e.detail.value });
  },

  addStudent() {
    const name = this.data.inputName;
    const grade = this.data.inputGrade;
    if (!name || !grade) {
      wx.showToast({ title: '请填写完整', icon: 'none' });
      return;
    }
    db.collection('students').add({
      data: { name: name, grade: grade, subject: "数学" }
    }).then(res => {
      wx.showToast({ title: '添加成功' });
      this.setData({ inputName: '', inputGrade: '' });
      this.loadStudents(); 
    })
  },

  loadStudents() {
    db.collection('students').get().then(res => {
      let students = res.data;
      
      db.collection('mistakes').get().then(mistakeRes => {
        const allMistakes = mistakeRes.data;
        
        students = students.map(student => {
          const studentMistakes = allMistakes.filter(m => m.studentId === student._id);
          const total = studentMistakes.length;
          const unmastered = studentMistakes.filter(m => m.status == 0).length;
          const mastered = total - unmastered;
          
          // 计算掌握率百分比 (防止除以 0 报错)
          const rate = total === 0 ? 0 : Math.round((mastered / total) * 100);

          return {
            ...student,
            totalMistakes: total,
            unmastered: unmastered,
            mastered: mastered,
            masteryRate: rate // 新增：掌握率百分比
          }
        });

        this.setData({ studentsList: students });
        wx.stopPullDownRefresh(); // 停止下拉刷新动画
      }).catch(err => {
        console.error("获取错题失败：", err);
        this.setData({ studentsList: students });
        wx.stopPullDownRefresh();
      })
    })
  },

  goToDetail(e) {
    const studentId = e.currentTarget.dataset.id;
    const studentName = e.currentTarget.dataset.name;
    wx.navigateTo({
      url: `/pages/detail/detail?id=${studentId}&name=${studentName}`
    })
  },

    // 删除学生
    deleteStudent(e) {
      const id = e.currentTarget.dataset.id;
      const name = e.currentTarget.dataset.name;
      wx.showModal({
        title: '确认删除',
        content: `确定要删除学生【${name}】吗？此操作不可恢复！`,
        confirmColor: '#e34d59',
        success: (res) => {
          if (res.confirm) {
            wx.showLoading({ title: '删除中...' });
            db.collection('students').doc(id).remove().then(() => {
              wx.hideLoading();
              wx.showToast({ title: '已删除' });
              this.loadStudents();
            }).catch(err => {
              wx.hideLoading();
              wx.showToast({ title: '删除失败', icon: 'none' });
            })
          }
        }
      })
    },
  
    // 修改学生信息（主要是年级）
    editStudent(e) {
      const id = e.currentTarget.dataset.id;
      const oldGrade = e.currentTarget.dataset.grade;
      const name = e.currentTarget.dataset.name;
      
      // 微信自带的输入弹窗
      wx.showModal({
        title: `修改【${name}】的年级`,
        editable: true, // 开启输入框
        placeholderText: '请输入新年级，如：高三',
        content: oldGrade,
        success: (res) => {
          if (res.confirm && res.content) {
            wx.showLoading({ title: '更新中...' });
            db.collection('students').doc(id).update({
              data: { grade: res.content }
            }).then(() => {
              wx.hideLoading();
              wx.showToast({ title: '修改成功' });
              this.loadStudents();
            })
          }
        }
      })
    },

    onPullDownRefresh() {
      this.loadStudents();
    },
})