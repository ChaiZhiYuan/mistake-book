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
    // 1. 查所有学生
    db.collection('students').get().then(res => {
      let students = res.data;
      
      // 2. 查所有错题
      db.collection('mistakes').get().then(mistakeRes => {
        const allMistakes = mistakeRes.data;
        
        // 3. 组合数据
        students = students.map(student => {
          // 找出属于这个学生的错题
          const studentMistakes = allMistakes.filter(m => m.studentId === student._id);
          // 计算未掌握的数量 (注意这里用 == 而不是 ===，防止类型不匹配)
          const unmastered = studentMistakes.filter(m => m.status == 0).length;
          
          return {
            ...student,
            totalMistakes: studentMistakes.length,
            unmastered: unmastered
          }
        });

        // 4. 渲染到页面
        this.setData({ studentsList: students });
      }).catch(err => {
        console.error("获取错题失败：", err);
        // 就算错题查失败，也要把学生显示出来
        this.setData({ studentsList: students });
      })
    }).catch(err => {
      console.error("获取学生失败：", err);
    })
  },

  goToDetail(e) {
    const studentId = e.currentTarget.dataset.id;
    const studentName = e.currentTarget.dataset.name;
    wx.navigateTo({
      url: `/pages/detail/detail?id=${studentId}&name=${studentName}`
    })
  }
})