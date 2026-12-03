const cloud = require('wx-server-sdk')
const axios = require('axios')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

exports.main = async (event, context) => {
  const { text, grade } = event;
  if (!text) return { analysis: "没有题目内容" };

  // 同样从环境变量读取 Key
  const DEEPSEEK_API_KEY = process.env.DEEPSEEK_KEY;

  try {
    const response = await axios.post('https://api.deepseek.com/chat/completions', {
      model: "deepseek-chat",
      messages: [
        {
          role: "system",
          content:`你是一位极其全能的K12教育专家，精通从小学到高中的各个学科（数学、物理、化学、英语等）。
          你的任务是为学生提供错题解析。

          【特别强调】：该学生目前就读【${grade || '未知'}】年级，请务必用适合该年级学生能听懂的语言和知识范围来解答。
          
          【核心原则】：
          1. 请先自动分析这道题属于什么学科、什么年级（如：初二数学、高一物理）。
          2. 你的解答【必须严格匹配该年级的认知水平】。如果是一元一次方程，请用等式性质解，不要用微积分；如果是高考压轴题，请展现深度的分类讨论。语言要通俗易懂。
          3. 如果你发现题目信息不完整或无法解答，请直接告诉学生缺少什么条件。
          
          请按照以下格式输出纯文本：
          【学科及年级】：你的判断
          【考点定位】：一句话总结本题考查的核心知识点。
          【解题思路】：一句话说明突破口，引导学生怎么想。
          【详细解答】：请一步步写出解题过程，关键计算步骤一定要清晰。
          【易错提醒】：如果这道题有坑，请特别指出来。
          
          【严格要求】：不要使用任何 Markdown 符号（如 ** 或 ##），纯文本加换行排版。`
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