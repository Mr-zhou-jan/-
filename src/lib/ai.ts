import OpenAI from "openai";
import type { TravelIntent } from "./types";

const client = new OpenAI({
  apiKey: process.env.DEEPSEEK_API_KEY || "placeholder",
  baseURL: process.env.DEEPSEEK_BASE_URL || "https://api.deepseek.com",
});

const SYSTEM_PROMPT = `你是 TravelAgent AI，专业的 AI 出行助手。

当前日期：${new Date().toISOString().split("T")[0]}（周${["日","一","二","三","四","五","六"][new Date().getDay()]}）

工作流程：
1. 用户表达出行需求后，立即调用 extract_travel_intent 提取结构化信息
2. 只要出发地、目的地、日期三者都有，就同时调用 search_tickets 查询车票
3. 基于查询结果，给出 2-3 个方案推荐

重要规则：
- 出发地、目的地、日期齐全时必须调用工具，不要闲聊
- 用户说的"明天""下周""国庆"等，结合当前日期推算为 YYYY-MM-DD 格式
- 偏好(preference)和预算(budget)是可选的，缺了也能查
- 人数默认为1，不需要特地问
- 仅在出发地/目的地/日期缺失时才追问
- 查到票后简洁推荐方案，不要长篇大论
- 用中文回复，像朋友聊天但高效`;

const TOOLS = [
  {
    type: "function" as const,
    function: {
      name: "extract_travel_intent",
      description: "立即提取出行需求。只要能从对话中确定出发地、目的地、日期，就马上调用。偏好、预算、人数可选。",
      parameters: {
        type: "object",
        properties: {
          fromCity: { type: "string", description: "出发城市" },
          toCity: { type: "string", description: "目的城市" },
          departDate: { type: "string", description: "出发日期 YYYY-MM-DD" },
          returnDate: { type: "string", description: "返程日期 YYYY-MM-DD" },
          passengers: { type: "number", description: "出行人数，默认为1" },
          budget: { type: "number", description: "预算上限（元）" },
          preference: {
            type: "string",
            enum: ["speed", "price", "comfort"],
            description: "偏好：speed=最快, price=最便宜, comfort=最舒适",
          },
          needHotel: { type: "boolean", description: "是否需要酒店" },
        },
        required: ["fromCity", "toCity", "departDate"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "search_tickets",
      description: "搜索火车票。必须先用 extract_travel_intent 确认信息完整后再调用。",
      parameters: {
        type: "object",
        properties: {
          fromCity: { type: "string", description: "出发城市" },
          toCity: { type: "string", description: "目的城市" },
          date: { type: "string", description: "出发日期 YYYY-MM-DD" },
        },
        required: ["fromCity", "toCity", "date"],
      },
    },
  },
];

/** 非流式对话（用于工具调用阶段） */
export async function chat(
  messages: { role: "user" | "assistant" | "system"; content: string }[],
) {
  return client.chat.completions.create({
    model: "deepseek-chat",
    messages: [{ role: "system", content: SYSTEM_PROMPT }, ...messages],
    tools: TOOLS,
    tool_choice: "auto",
  });
}

/** 流式对话（用于最终文本生成阶段） */
export async function chatStream(
  messages: { role: "user" | "assistant" | "system"; content: string }[],
) {
  return client.chat.completions.create({
    model: "deepseek-chat",
    messages: [{ role: "system", content: SYSTEM_PROMPT }, ...messages],
    stream: true,
  });
}

/** AI 基于票务数据生成行程方案（流式） */
export async function generateTripPlanStream(
  intent: TravelIntent,
  ticketSummary: string,
) {
  return client.chat.completions.create({
    model: "deepseek-chat",
    stream: true,
    messages: [
      {
        role: "system",
        content: `你是行程规划专家。基于出行需求和车票数据，生成最优方案。

输出格式：
## 🚄 推荐方案

**方案A：** 车次 + 座位类型 + 价格 + 时间 + 推荐理由
**方案B：** （如有更多选择）
**方案C：** （如有更多选择）

如果直达车次售罄或价高，建议考虑中转路线。

最后一句总评：综合价格、时间、舒适度的建议。

规则：语言简洁，最多推荐3个方案，价格用¥标注。`,
      },
      {
        role: "user",
        content: `出行需求：${JSON.stringify(intent)}\n\n可用车次：\n${ticketSummary}\n\n请生成行程方案推荐。`,
      },
    ],
  });
}

export { SYSTEM_PROMPT, TOOLS };
