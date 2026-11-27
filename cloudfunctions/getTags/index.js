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
          // 🔥 核心修改：强制设定角色，并限制它在给定的库里面选！
          content: `你是一个资深的初高中理科老师。请仔细分析学生提供的错题。
你的任务是提取这道题考察的知识点。
请【优先从以下标签库中选择】最贴切的1到3个标签:${tagLibraryStr}。
如果标签库中完全没有合适的,你可以自己总结1个精准的知识点。
必须返回严格的JSON格式,不要包含任何其他文字,格式为:{"tags": ["标签1", "标签2"]}`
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