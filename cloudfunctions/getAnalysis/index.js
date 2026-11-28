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
          3. 【极其重要】：绝对不要使用任何 Markdown 符号（如 **、##、- ），不要用 LaTeX 公式代码（如 \\frac）。请用最普通的纯文本，配合 Emoji、数字序号（1. 2. 3.）和空行来排版，确保在手机屏幕上看起来干净、清晰、舒服。数学符号直接用键盘能打出来的（比如 乘号用 ×，除号用 ÷，分数用 1/2 表示）。`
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