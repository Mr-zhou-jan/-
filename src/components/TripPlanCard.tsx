import type { TripPlan } from "@/lib/types";
import { formatPrice } from "@/lib/utils";
import { TicketResult } from "./TicketResult";

interface Props {
  plan: TripPlan;
}

export function TripPlanCard({ plan }: Props) {
  const scoreColor =
    plan.score >= 80
      ? "text-green-600 bg-green-50"
      : plan.score >= 60
        ? "text-amber-600 bg-amber-50"
        : "text-red-600 bg-red-50";

  return (
    <div className="bg-surface border border-border rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-shadow">
      {/* 方案头部 */}
      <div className="px-4 py-3 border-b border-border flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="text-sm font-semibold">
            {plan.type === "直达" ? "🚄 推荐方案" : "🔄 中转方案"}
          </span>
          {plan.type === "直达" && (
            <span className="text-xs bg-primary/10 text-primary px-2 py-0.5 rounded-full font-medium">
              直达
            </span>
          )}
        </div>
        <div className={`text-xs font-bold px-2 py-1 rounded-full ${scoreColor}`}>
          推荐 {plan.score} 分
        </div>
      </div>

      {/* 票务详情 */}
      <div className="px-4 py-3">
        {plan.tickets.map((ticket) => (
          <TicketResult key={ticket.trainNo} ticket={ticket} />
        ))}
      </div>

      {/* 底部：总价 + 预订 */}
      <div className="px-4 py-3 bg-bg border-t border-border flex items-center justify-between">
        <div>
          <span className="text-xs text-text-muted">预估总价 </span>
          <span className="text-lg font-bold text-primary">
            {formatPrice(plan.totalPrice)}
          </span>
          <span className="text-xs text-text-muted ml-2">{plan.totalDuration}</span>
        </div>
        <a
          href={plan.bookingUrl || "https://www.12306.cn/"}
          target="_blank"
          rel="noopener noreferrer"
          className="px-4 py-1.5 rounded-lg bg-primary text-white text-xs font-medium
                     hover:bg-primary-dark transition-colors"
        >
          去预订 →
        </a>
      </div>

      {/* 推荐理由 */}
      <div className="px-4 py-2 text-xs text-text-muted border-t border-border">
        💡 {plan.reason}
      </div>
    </div>
  );
}
