import { NextRequest } from "next/server";
import { chat, generateTripPlanStream } from "@/lib/ai";
import { searchTickets, summarizeTickets } from "@/lib/ticket";
import type { TravelIntent, TrainTicket } from "@/lib/types";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { messages } = body as {
      messages: { role: "user" | "assistant"; content: string }[];
    };

    if (!messages || messages.length === 0) {
      return Response.json({ error: "消息不能为空" }, { status: 400 });
    }

    // === 阶段1：非流式调用 → 检测工具调用 ===
    const response = await chat(messages);
    const choice = response.choices[0];
    const toolCalls = choice.message.tool_calls;

    if (!toolCalls || toolCalls.length === 0) {
      const text = choice.message.content || "抱歉，我没有理解你的需求。";
      return createSSEStream(text, null, []);
    }

    // === 处理工具调用 ===
    let intent: TravelIntent | null = null;
    let allTickets: TrainTicket[] = [];

    for (const tc of toolCalls) {
      const args = JSON.parse(tc.function.arguments);

      if (tc.function.name === "extract_travel_intent") {
        intent = args as TravelIntent;
      }

      if (tc.function.name === "search_tickets") {
        const tickets = await searchTickets(args.fromCity, args.toCity, args.date);
        allTickets = tickets;
        if (!intent) {
          intent = { ...args, needHotel: false, passengers: 1 } as TravelIntent;
        }
      }
    }

    // === 信息不完整 → 追问 ===
    if (intent && allTickets.length === 0) {
      // 检查是否只是意图提取（还没到查询阶段）
      const hasSearchCall = toolCalls.some((tc) => tc.function.name === "search_tickets");
      if (!hasSearchCall) {
        const missing = getMissingFields(intent);
        if (missing.length > 0) {
          return createSSEStream(
            `好的！还需要确认：${missing.join("、")}。告诉我吧～`,
            intent, [],
          );
        }
        // 信息完整但没有 search_tickets 调用 → 自动触发
        allTickets = await searchTickets(intent.fromCity, intent.toCity, intent.departDate);
      }
    }

    // === 阶段2：流式生成方案 ===
    if (intent && allTickets.length > 0) {
      const ticketsJson = JSON.stringify(allTickets);
      const ticketSummary = summarizeTickets(allTickets);

      return streamTripPlan(intent, ticketsJson, ticketSummary);
    }

    // === 回退：无结果 ===
    if (intent && allTickets.length === 0) {
      return createSSEStream(
        `抱歉，${intent.departDate} 从 ${intent.fromCity} 到 ${intent.toCity} 暂未查到可用的车次。\n\n可以试试：\n• 换一个出发日期\n• 看看邻近城市的中转方案\n• 考虑飞机或大巴`,
        intent, [],
      );
    }

    const text = choice.message.content || "正在为你查询...";
    return createSSEStream(text, intent, []);
  } catch (error) {
    console.error("[chat API] 错误:", error);
    return Response.json({ error: "服务异常，请稍后再试" }, { status: 500 });
  }
}

// ============================================================
// 辅助函数
// ============================================================

/** 检查缺失字段 */
function getMissingFields(intent: TravelIntent): string[] {
  const missing: string[] = [];
  if (!intent.fromCity) missing.push("出发地");
  if (!intent.toCity) missing.push("目的地");
  if (!intent.departDate) missing.push("出发日期");
  return missing;
}

/** SSE 流式响应（模拟打字效果） */
function createSSEStream(
  text: string,
  intent: TravelIntent | null,
  tickets: TrainTicket[],
): Response {
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      for (let i = 0; i < text.length; i += 3) {
        const chunk = text.slice(i, i + 3);
        controller.enqueue(
          encoder.encode(
            `data: ${JSON.stringify({ type: "text", content: chunk })}\n\n`,
          ),
        );
        await sleep(15);
      }

      if (tickets.length > 0) {
        controller.enqueue(
          encoder.encode(
            `data: ${JSON.stringify({ type: "data", intent, tickets })}\n\n`,
          ),
        );
      }

      controller.enqueue(encoder.encode("data: [DONE]\n\n"));
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}

/** 调用 DeepSeek 流式生成方案 */
async function streamTripPlan(
  intent: TravelIntent,
  ticketsJson: string,
  ticketSummary: string,
): Promise<Response> {
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      try {
        // 使用摘要而非完整 JSON 发给 LLM（节省 token）
        const streamResp = await generateTripPlanStream(intent, ticketSummary);

        for await (const chunk of streamResp) {
          const delta = chunk.choices[0]?.delta?.content;
          if (delta) {
            controller.enqueue(
              encoder.encode(
                `data: ${JSON.stringify({ type: "text", content: delta })}\n\n`,
              ),
            );
          }
        }

        // 传完整数据给前端渲染
        const tickets = JSON.parse(ticketsJson);
        controller.enqueue(
          encoder.encode(
            `data: ${JSON.stringify({ type: "data", intent, tickets })}\n\n`,
          ),
        );

        controller.enqueue(encoder.encode("data: [DONE]\n\n"));
        controller.close();
      } catch (error) {
        console.error("[streamTripPlan] 错误:", error);
        controller.enqueue(
          encoder.encode(
            `data: ${JSON.stringify({ type: "error", content: "生成方案时出错，请重试" })}\n\n`,
          ),
        );
        controller.enqueue(encoder.encode("data: [DONE]\n\n"));
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
