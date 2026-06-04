import type { TrainTicket } from "@/lib/types";
import { formatPrice } from "@/lib/utils";

interface Props {
  ticket: TrainTicket;
}

const TYPE_COLORS: Record<string, string> = {
  "高铁": "bg-blue-100 text-blue-700",
  "动车": "bg-green-100 text-green-700",
  "特快": "bg-orange-100 text-orange-700",
  "直达": "bg-purple-100 text-purple-700",
  "普快": "bg-gray-100 text-gray-700",
};

export function TicketResult({ ticket }: Props) {
  return (
    <div className="py-2">
      {/* 车次 + 车型 */}
      <div className="flex items-center gap-2 mb-2">
        <span className="text-base font-bold text-text">{ticket.trainNo}</span>
        <span className={`text-xs px-1.5 py-0.5 rounded font-medium ${TYPE_COLORS[ticket.trainType] || TYPE_COLORS["高铁"]}`}>
          {ticket.trainType}
        </span>
        {!ticket.hasTicket && (
          <span className="text-xs text-red-500 font-medium">票量紧张</span>
        )}
      </div>

      {/* 时间线 */}
      <div className="flex items-center gap-3 text-sm mb-3">
        <div className="text-center">
          <div className="text-lg font-bold">{ticket.departTime}</div>
          <div className="text-xs text-text-muted">{ticket.fromStation}</div>
        </div>
        <div className="flex-1 flex flex-col items-center">
          <div className="text-xs text-text-muted">{ticket.duration}</div>
          <div className="w-full h-px bg-border relative mt-1">
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-primary" />
          </div>
        </div>
        <div className="text-center">
          <div className="text-lg font-bold">{ticket.arriveTime}</div>
          <div className="text-xs text-text-muted">{ticket.toStation}</div>
        </div>
      </div>

      {/* 座位 + 价格 */}
      <div className="flex flex-wrap gap-2">
        {ticket.seats.map((seat) => (
          <div
            key={seat.type}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs border
              ${seat.remaining === 0
                ? "border-red-200 bg-red-50 text-red-400 line-through"
                : seat.remaining !== undefined && seat.remaining < 10
                  ? "border-amber-200 bg-amber-50"
                  : "border-border bg-white"
              }`}
          >
            <span className="font-medium">{seat.type}</span>
            <span className="text-primary font-bold">{formatPrice(seat.price)}</span>
            {seat.remaining !== undefined && seat.remaining > 0 && (
              <span className="text-text-muted">{seat.remaining}张</span>
            )}
            {seat.remaining === 0 && <span className="text-red-400">售罄</span>}
          </div>
        ))}
      </div>
    </div>
  );
}
