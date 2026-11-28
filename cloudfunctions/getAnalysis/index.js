const cloud = require('wx-server-sdk')
const axios = require('axios')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

exports.main = async (event, context) => {
  const { text } = event;
  if (!text) return { analysis: "没有题目内容" };

  // 同样从环境变量读取 Key
  const DEEPSEEK_API_KEY = process.env.DEEPSEEK_KEY;

  try {
    const response = await axios.post('https://api.deepseek.com/chat/completions', {
      model: "deepseek-chat",
      messages: [
        {
          role: "system",
          content: `你是一个极其资深的初高中老师。请为以下错题提供详细的解析。
要求：
1. 包含“考点分析”。
2. 包含“详细解题步骤”。
3. 语言要通俗易懂。
请直接输出纯文本，不要使用 Markdown 格式的代码块。`
        },
        { role: "user", content: text }
      ]
    }, {
      headers: {
        'Authorization': `Bearer ${DEEPSEEK_API_KEY}`,
        'Content-Type': 'application/json'
      }
    });

    return { analysis: response.data.choices[0].message.content };
  } catch (err) {
    console.error("AI解析失败：", err);
    return { analysis: "AI解析失败，请稍后再试。", error: err.message };
  }
}