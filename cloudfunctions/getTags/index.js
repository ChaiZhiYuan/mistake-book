const cloud = require('wx-server-sdk')
const axios = require('axios')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

exports.main = async (event, context) => {
  // 接收前端传来的文字 和 我们预设的标签库
  const { text, availableTags } = event; 
  
  if (!text) return { tags: [] };

  const DEEPSEEK_API_KEY = process.env.DEEPSEEK_KEY; // 你的 Key

  // 把前端传过来的标签库拼成字符串，比如 "数学, 物理, 英语, 函数, 受力分析, 粗心"
  const tagLibraryStr = availableTags ? availableTags.join(', ') : '';

  try {
    const response = await axios.post('https://api.deepseek.com/chat/completions', {
      model: "deepseek-chat",
      messages: [
        {
          role: "system",
          content: `你是一个资深的初高中理科老师。请仔细分析学生提供的错题。
你的任务是提取这道题考察的具体知识点，最多提取3个。
请【优先从以下标签库中选择】：${tagLibraryStr}。
【极其重要】：如果标签库里没有特别具体的特征（比如题目考察了“顶点”、“最值”、“单调性”），请务必自己总结提炼出1个最精准的词作为标签！不要只给大方向（比如只给“数学”或“函数”）。
必须返回严格的JSON格式，不要包含任何其他文字，格式为：{"tags": ["标签1", "标签2"]}`
        },
        {
          role: "user",
          content: text
        }
      ],
      response_format: { type: 'json_object' }
    }, {
      headers: {
        'Authorization': `Bearer ${DEEPSEEK_API_KEY}`,
        'Content-Type': 'application/json'
      }
    });

    const aiContent = response.data.choices[0].message.content;
    const result = JSON.parse(aiContent);
    
    return { tags: result.tags || [] }; 
  } catch (err) {
    console.error("AI调用失败:", err);
    return { tags: [], error: err.message };
  }
}