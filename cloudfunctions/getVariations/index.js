const cloud = require('wx-server-sdk')
const axios = require('axios')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

exports.main = async (event, context) => {
  const { text } = event;
  if (!text) return { variations: "没有原题内容" };

  // 从环境变量读取 Key
  const DEEPSEEK_API_KEY = process.env.DEEPSEEK_KEY;
  if (!DEEPSEEK_API_KEY) {
    return { error: "API Key 未配置" };
  }

  try {
    const response = await axios.post('https://api.deepseek.com/chat/completions', {
      model: "deepseek-chat",
      messages: [
        {
          role: "system",
          content: `你是一位拥有20年教龄的中高考命题专家。你的任务是根据学生提供的错题，生成2道高质量的变式题。
【出题要求】：
1. 考点必须完全一致，但绝不能是原题的数字随便改改。
2. 请从以下三个维度中进行“变形设计”：
   - 维度A（条件互换）：已知条件和求解目标互换（比如原题求解析式，新题给解析式求参数）。
   - 维度B（情境迁移）：将题目放入一个全新的生活或科学情境中，但核心数学模型不变。
   - 维度C（易错陷阱）：在原题考点上，增加一个学生极容易忽略的隐藏条件或边界限制。
3. 题目数据必须合理，计算结果不能出现极其离谱的无限不循环小数。
4. 【严格禁止】：绝对不要输出任何答案、解析或提示！
5. 【排版要求】：用“变式题 1”和“变式题 2”作为标题，题目内容分行排版，不要使用任何 Markdown 符号（如 ** 或 #）。`
        },
        { role: "user", content: text },
      ],
      max_tokens: 800,
      temperature: 0.8 // 稍微调高点温度，让题目更有新意
    }, {
      headers: {
        'Authorization': `Bearer ${DEEPSEEK_API_KEY}`,
        'Content-Type': 'application/json'
      },
      timeout: 30000 // 等待30秒
    });

    return { variations: response.data.choices[0].message.content };
  } catch (err) {
    console.error("生成变式题失败：", err);
    return { error: err.message || "生成失败" };
  }
}