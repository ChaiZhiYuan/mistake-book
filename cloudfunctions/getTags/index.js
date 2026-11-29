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
          content: `你是一个资深的K12教育错题分类专家。
请阅读学生的错题，提取出1到3个最精准的知识点标签。
【优先原则】：优先从学生历史用过的标签库中挑选，如果库里有高度匹配的，直接使用。
【兜底原则】：如果历史标签库里完全没有合适的，请自己总结一个最精准的词作为标签。
学生历史标签库：[${tagLibraryStr}]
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