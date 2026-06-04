/** 出行需求（AI 从自然语言中提取的结构化参数） */
export interface TravelIntent {
  fromCity: string;
  toCity: string;
  departDate: string;
  returnDate?: string;
  passengers: number;
  budget?: number;
  preference?: "speed" | "price" | "comfort";
  needHotel: boolean;
}

/** 火车票信息 */
export interface TrainTicket {
  trainNo: string;
  trainType: "高铁" | "动车" | "普快" | "特快" | "直达";
  fromStation: string;
  toStation: string;
  departTime: string;
  arriveTime: string;
  duration: string;
  seats: SeatInfo[];
  hasTicket: boolean;
}

/** 座位信息 */
export interface SeatInfo {
  type: "商务座" | "一等座" | "二等座" | "软卧" | "硬卧" | "硬座" | "无座";
  price: number;
  remaining?: number;
}

/** 行程方案 */
export interface TripPlan {
  id: string;
  type: "直达" | "中转";
  score: number;
  totalPrice: number;
  totalDuration: string;
  tickets: TrainTicket[];
  reason: string;
  bookingUrl?: string;
}

/** 对话消息 */
export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  tripPlans?: TripPlan[];
  isStreaming?: boolean;
}
