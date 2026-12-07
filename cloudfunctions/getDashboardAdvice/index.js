const cloud = require('wx-server-sdk')
const axios = require('axios')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

exports.main = async (event, context) => {
  const { total, unmastered, weakTags } = event;
  const DEEPSEEK_API_KEY = process.env.DEEPSEEK_KEY;

  if (!DEEPSEEK_API_KEY) return { advice: "系统未配置 API Key。" };

  // 如果错题太少，没必要让 AI 废话
  if (total === 0) return { advice: "该学生目前还没有录入错题。建议先录入几道题，系统会自动生成学情分析哦！" };

  try {
    const response = await axios.post('https://api.deepseek.com/chat/completions', {
      model: "deepseek-chat",
      messages: [
        {
          role: "system",
          content: `你是一位拥有20年带班经验的资深班主任兼学科规划师。
          请根据我提供的学生学情数据，为学生家长撰写一段学情诊断与提分建议。
          
          【撰写要求】：
          1. 字数控制在 150 - 200 字之间，排版必须分为清晰的三个段落。
          2. 【第一段：肯定与鼓励】语气温暖，从数据中找到亮点（比如掌握了一部分，或者错题录入了），给予家长和孩子信心。
          3. 【第二段：精准诊断】一针见血地指出当前最薄弱的环节（必须结合提供的“薄弱标签”），说明如果不解决这个漏洞，会有什么隐患。
          4. 【第三段：两周行动方案】给出未来两周极其具体的、可执行的“刷题/背书系统方案”。（要求：第一周重点攻破什么，每天花多少分钟做什么；第二周重点是什么，如何复盘）。
          5. 【严格要求】：绝对不要使用任何 Markdown 符号（如 ** 或 # ），不要出现“项目符号”或“列表”，必须是纯粹的连贯文本。
          6. 输出的时候分段输出,重点放在第二段，给出的建议一定要一针见血，复习的内容一定要准确细致`
        },
        {
          role: "user",
          content: `学生总错题数：${total} 道。未掌握错题数：${unmastered} 道。薄弱知识点：${weakTags.join('、') || '暂无明显薄弱点'}。请生成评语。`
        }
      ],
      max_tokens: 300
    }, {
      headers: {
        'Authorization': `Bearer ${DEEPSEEK_API_KEY}`,
        'Content-Type': 'application/json'
      },
      timeout: 15000
    });

    return { advice: response.data.choices[0].message.content };
  } catch (err) {
    console.error("AI点评生成失败：", err);
    return { advice: "AI 老师正在休息，暂无法生成诊断建议。" };
  }
}