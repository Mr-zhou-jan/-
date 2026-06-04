"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import type { ChatMessage, TripPlan, TrainTicket } from "@/lib/types";
import { generateId } from "@/lib/utils";
import { TripPlanCard } from "@/components/TripPlanCard";

export default function Home() {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      content:
        "你好！我是 TravelAgent AI，你的 AI 出行助手 🚄\n\n" +
        "直接告诉我你的出行计划，比如：\n" +
        '• "国庆从北京去上海，预算2000"\n' +
        '• "下周五去成都，帮我找最便宜的票"\n' +
        '• "五一假期去长沙玩3天"\n\n' +
        "你想去哪里？",
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!input.trim() || loading) return;

      const userMsg: ChatMessage = {
        id: generateId(),
        role: "user",
        content: input.trim(),
      };

      setMessages((prev) => [...prev, userMsg]);
      setInput("");
      setLoading(true);

      // 添加流式占位消息
      const streamId = generateId();
      setMessages((prev) => [
        ...prev,
        { id: streamId, role: "assistant", content: "", isStreaming: true },
      ]);

      try {
        const history = [...messages, userMsg]
          .filter((m) => !m.isStreaming)
          .map((m) => ({ role: m.role, content: m.content }));

        const controller = new AbortController();
        abortRef.current = controller;

        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ messages: history }),
          signal: controller.signal,
        });

        if (!res.ok) throw new Error(`HTTP ${res.status}`);

        // 读取 SSE 流
        const reader = res.body?.getReader();
        if (!reader) throw new Error("No response body");

        const decoder = new TextDecoder();
        let fullText = "";
        let tripPlans: TripPlan[] | undefined;
        let buffer = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() || "";

          for (const line of lines) {
            if (!line.startsWith("data: ")) continue;
            const data = line.slice(6).trim();
            if (data === "[DONE]") continue;

            try {
              const parsed = JSON.parse(data);

              if (parsed.type === "text") {
                fullText += parsed.content;
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === streamId
                      ? { ...m, content: fullText, isStreaming: true }
                      : m,
                  ),
                );
              }

              if (parsed.type === "data" && parsed.tickets?.length > 0) {
                tripPlans = buildTripPlans(parsed.intent, parsed.tickets);
              }

              if (parsed.type === "error") {
                fullText = parsed.content;
              }
            } catch {
              // 跳过无法解析的行
            }
          }
        }

        // 流结束 → 替换为最终消息
        setMessages((prev) =>
          prev
            .filter((m) => m.id !== streamId)
            .concat({
              id: generateId(),
              role: "assistant",
              content: fullText || "抱歉，出了点问题，请重试。",
              tripPlans,
            }),
        );
      } catch (err: unknown) {
        if (err instanceof Error && err.name === "AbortError") return;
        setMessages((prev) =>
          prev
            .filter((m) => m.id !== streamId)
            .concat({
              id: generateId(),
              role: "assistant",
              content: "网络连接失败，请检查网络后重试。",
            }),
        );
      } finally {
        setLoading(false);
        abortRef.current = null;
      }
    },
    [input, loading, messages],
  );

  return (
    <div className="flex flex-col h-dvh max-w-3xl mx-auto">
      {/* 标题栏 */}
      <header className="flex items-center gap-3 px-4 py-3 border-b border-border bg-surface shrink-0">
        <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
          <span className="text-white text-sm font-bold">T</span>
        </div>
        <div>
          <h1 className="font-semibold text-sm">TravelAgent AI</h1>
          <p className="text-xs text-text-muted">AI 出行助手</p>
        </div>
        {loading && (
          <button
            onClick={() => abortRef.current?.abort()}
            className="ml-auto text-xs text-text-muted hover:text-red-500 transition-colors"
          >
            取消
          </button>
        )}
      </header>

      {/* 对话区域 */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {messages.map((msg) => (
          <div key={msg.id}>
            <div
              className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                  msg.role === "user"
                    ? "bg-primary text-white rounded-br-md"
                    : "bg-surface border border-border text-text rounded-bl-md"
                }`}
              >
                {msg.isStreaming && !msg.content ? (
                  <span className="flex items-center gap-1">
                    <span className="w-2 h-2 bg-text-muted rounded-full animate-bounce" />
                    <span className="w-2 h-2 bg-text-muted rounded-full animate-bounce [animation-delay:0.15s]" />
                    <span className="w-2 h-2 bg-text-muted rounded-full animate-bounce [animation-delay:0.3s]" />
                  </span>
                ) : (
                  <>
                    {msg.content}
                    {msg.isStreaming && (
                      <span className="inline-block w-1.5 h-4 bg-primary ml-0.5 animate-pulse align-middle" />
                    )}
                  </>
                )}
              </div>
            </div>

            {/* 行程方案卡片 */}
            {msg.tripPlans && msg.tripPlans.length > 0 && !msg.isStreaming && (
              <div className="mt-3 space-y-3">
                {msg.tripPlans.map((plan) => (
                  <TripPlanCard key={plan.id} plan={plan} />
                ))}
              </div>
            )}
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      {/* 输入区域 */}
      <form
        onSubmit={handleSubmit}
        className="border-t border-border bg-surface px-4 py-3 shrink-0"
      >
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={'输入你的出行需求，如"国庆去上海"...'}
            disabled={loading}
            className="flex-1 px-4 py-2.5 rounded-xl border border-border bg-bg text-sm
                       focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary
                       disabled:opacity-50 placeholder:text-text-muted"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="px-5 py-2.5 rounded-xl bg-primary text-white text-sm font-medium
                       hover:bg-primary-dark disabled:opacity-50 disabled:cursor-not-allowed
                       transition-colors shrink-0"
          >
            {loading ? "思考中" : "发送"}
          </button>
        </div>
        <p className="text-xs text-text-muted text-center mt-2">
          TravelAgent AI 提供出行建议，实际票价以官方平台为准
        </p>
      </form>
    </div>
  );
}

/** 将车票数据转换为 TripPlan 展示 */
function buildTripPlans(
  intent: { fromCity: string; toCity: string; departDate: string },
  tickets: TrainTicket[],
): TripPlan[] {
  if (!tickets || tickets.length === 0) return [];

  const plans: TripPlan[] = tickets.slice(0, 3).map((t, i) => {
    const cheapestSeat = t.seats.reduce(
      (min, s) => (s.price < min.price ? s : min),
      t.seats[0],
    );
    const reasons = [
      "最快到达，价格合理，推荐首选",
      "性价比之选，时间稍长但更便宜",
      "经济实惠，适合预算有限的出行",
    ];
    return {
      id: `plan-${i}`,
      type: "直达" as const,
      score: 90 - i * 10,
      totalPrice: cheapestSeat?.price ?? 0,
      totalDuration: t.duration,
      tickets: [t],
      reason: reasons[i] || "备选方案",
      bookingUrl: "https://www.12306.cn/",
    };
  });

  return plans;
}
