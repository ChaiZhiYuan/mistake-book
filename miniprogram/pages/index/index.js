// index.js
// 初始化云数据库
const db = wx.cloud.database()

Page({
  data: {
    studentsList: [], // 改成数组，用来装所有学生
    inputName: "",  
    inputGrade: ""  
  },

  onLoad() {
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
      // 把查到的所有数据，赋值给 studentsList
      this.setData({
        studentsList: res.data
      })
    })
  },

  // 新增：点击卡片时触发跳转
  goToDetail(e) {
    // 从点击的卡片里拿到学生id和名字
    const studentId = e.currentTarget.dataset.id;
    const studentName = e.currentTarget.dataset.name;
    
    // 跳转到详情页，并把参数拼在URL后面
    wx.navigateTo({
      url: `/pages/detail/detail?id=${studentId}&name=${studentName}`
    })
  }
})