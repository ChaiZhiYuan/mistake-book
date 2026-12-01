const cloud = require('wx-server-sdk')
const PizZip = require('pizzip')
const Docxtemplater = require('docxtemplater')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

exports.main = async (event, context) => {
  const { studentName, questions, date } = event;

  try {
    // 你的专属模板 ID
    const TEMPLATE_FILE_ID = 'cloud://cloud1-d2gz9g1k0688843ef.636c-cloud1-d2gz9g1k0688843ef-1542418666/template.docx'; 
    
    // 1. 从云存储下载模板
    const downloadRes = await cloud.downloadFile({ fileID: TEMPLATE_FILE_ID })
    const zip = new PizZip(downloadRes.fileContent);
    
    const doc = new Docxtemplater(zip, {
      paragraphLoop: true,
      linebreaks: true,
    });

    // 2. 整理数据（去掉了图片相关的所有逻辑）
    const formattedQuestions = questions.map((q, i) => {
      return {
        index: i + 1,
        content: q.content || '（无文字内容）',
        tags: q.tags && q.tags.length > 0 ? q.tags.join(', ') : '未分类',
        analysis: q.analysis || '暂无解析'
      }
    });

    // 3. 渲染数据到模板
    doc.render({
      studentName: studentName,
      date: date,
      total: questions.length,
      questions: formattedQuestions
    });

    // 4. 生成 Buffer 并上传
    const buf = doc.getZip().generate({ type: 'nodebuffer' });
    const uploadRes = await cloud.uploadFile({
      cloudPath: `reports/${studentName}_${Date.now()}.docx`,
      fileContent: buf
    });

    return { success: true, fileID: uploadRes.fileID };

  } catch (error) {
    console.error("生成Word失败：", error);
    return { success: false, error: error.toString() };
  }
}