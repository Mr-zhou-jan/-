import type { TrainTicket, SeatInfo } from "./types";

// ============================================================
// 聚合数据 API 类型
// ============================================================
interface JuheResponse {
  error_code: number;
  reason: string;
  result: { trainlist?: JuheTrainInfo[] };
}

interface JuheTrainInfo {
  trainno: string;
  type: string;
  station_from: string;
  station_to: string;
  departtime: string;
  arrivaltime: string;
  duration: string;
  price_sw?: string; num_sw?: string;
  price_yd?: string; num_yd?: string;
  price_ed?: string; num_ed?: string;
  price_rw?: string; num_rw?: string;
  price_yw?: string; num_yw?: string;
  price_yz?: string; num_yz?: string;
  price_wz?: string; num_wz?: string;
}

// ============================================================
// 城市编码映射（12306 三字母编码）
// ============================================================
const CITY_CODE_MAP: Record<string, string> = {
  // 直辖市
  "北京": "BJP", "上海": "SHH", "天津": "TJP", "重庆": "CQW",
  // 省会城市
  "广州": "GZQ", "深圳": "SZQ", "杭州": "HZH", "南京": "NJH",
  "成都": "CDW", "武汉": "WHN", "西安": "XAY", "长沙": "CSQ",
  "郑州": "ZZF", "苏州": "SZH", "厦门": "XMS", "青岛": "QDK",
  "大连": "DLT", "昆明": "KMM", "贵阳": "GIW", "哈尔滨": "HBB",
  "沈阳": "SYT", "济南": "JNK", "福州": "FZS", "合肥": "HFH",
  "南宁": "NNZ", "南昌": "NCG", "太原": "TYV", "兰州": "LZJ",
  "乌鲁木齐": "WAR", "石家庄": "SJP", "呼和浩特": "HDC", "银川": "YIJ",
  "西宁": "XNO", "海口": "HAK", "拉萨": "LSO", "长春": "CCT",
  // 热门旅游城市
  "桂林": "GLE", "丽江": "LHM", "三亚": "SYX", "张家界": "ZJJ",
  "黄山": "HKH", "大理": "DKM", "敦煌": "DHH", "洛阳": "LYF",
  "秦皇岛": "QTP", "威海": "WKK", "珠海": "ZHQ", "佛山": "FSQ",
  "东莞": "RTQ", "宁波": "NGH", "温州": "RZH", "无锡": "WXH",
  "徐州": "XCH", "常州": "CZH", "扬州": "YLH", "绍兴": "SOH",
  // 别名/简称映射
  "沪": "SHH", "京": "BJP", "津": "TJP", "渝": "CQW",
  "穗": "GZQ", "深": "SZQ", "蓉": "CDW", "杭": "HZH",
};

/** 获取城市三字母编码，找不到时返回原名 */
export function getCityCode(city: string): string {
  // 处理带"市"后缀的情况
  const clean = city.replace(/市$/, "");
  return CITY_CODE_MAP[clean] || CITY_CODE_MAP[city] || city;
}

// ============================================================
// 车型映射
// ============================================================
const TRAIN_TYPE_MAP: Record<string, TrainTicket["trainType"]> = {
  "G": "高铁", "D": "动车", "C": "高铁",
  "Z": "直达", "T": "特快", "K": "普快",
  "高铁": "高铁", "动车": "动车", "特快": "特快",
  "直达": "直达", "普快": "普快", "快速": "普快",
};

function mapTrainType(raw: string): TrainTicket["trainType"] {
  // 先尝试前缀匹配（如 "G101" → "高铁"）
  if (raw.length > 0 && TRAIN_TYPE_MAP[raw[0]]) {
    return TRAIN_TYPE_MAP[raw[0]];
  }
  return TRAIN_TYPE_MAP[raw] || "高铁";
}

// ============================================================
// 数据转换
// ============================================================
function convertTrain(juhe: JuheTrainInfo): TrainTicket {
  const seats: SeatInfo[] = [];
  const configs: [SeatInfo["type"], string | undefined, string | undefined][] = [
    ["商务座", juhe.price_sw, juhe.num_sw],
    ["一等座", juhe.price_yd, juhe.num_yd],
    ["二等座", juhe.price_ed, juhe.num_ed],
    ["软卧", juhe.price_rw, juhe.num_rw],
    ["硬卧", juhe.price_yw, juhe.num_yw],
    ["硬座", juhe.price_yz, juhe.num_yz],
    ["无座", juhe.price_wz, juhe.num_wz],
  ];

  for (const [type, priceStr, numStr] of configs) {
    if (priceStr && priceStr !== "--" && priceStr !== "无" && priceStr !== "") {
      const price = parseFloat(priceStr);
      if (isNaN(price)) continue;
      let remaining: number | undefined;
      if (numStr && numStr !== "--" && numStr !== "") {
        const n = parseInt(numStr);
        if (!isNaN(n)) remaining = n;
      }
      seats.push({ type, price, remaining });
    }
  }

  const hasTicket = seats.some(
    (s) => s.remaining === undefined || s.remaining > 0,
  );

  return {
    trainNo: juhe.trainno,
    trainType: mapTrainType(juhe.type),
    fromStation: juhe.station_from,
    toStation: juhe.station_to,
    departTime: juhe.departtime,
    arriveTime: juhe.arrivaltime,
    duration: juhe.duration,
    seats,
    hasTicket,
  };
}

// ============================================================
// 查询 + 排序
// ============================================================

export type SortBy = "departure" | "duration" | "price" | "score";

/** 查询火车票并按指定规则排序 */
export async function searchTickets(
  fromCity: string,
  toCity: string,
  date: string,
  sortBy: SortBy = "score",
): Promise<TrainTicket[]> {
  const apiKey = process.env.JUHE_API_KEY;

  let trains: TrainTicket[];

  if (!apiKey || apiKey === "你的聚合数据_API_Key") {
    console.warn("[ticket] 未配置 API Key，返回模拟数据");
    trains = getMockTickets(fromCity, toCity, date);
  } else {
    try {
      const url =
        `https://apis.juhe.cn/train/query?key=${apiKey}` +
        `&from=${encodeURIComponent(fromCity)}` +
        `&to=${encodeURIComponent(toCity)}` +
        `&date=${date}`;

      const response = await fetch(url, {
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(8000),
      });

      const data: JuheResponse = await response.json();

      if (data.error_code !== 0) {
        console.error(`[ticket] API 错误 (${data.error_code}): ${data.reason}`);
        trains = [];
      } else {
        trains = (data.result?.trainlist || []).map(convertTrain);
      }
    } catch (error) {
      console.error("[ticket] 查询失败:", error);
      trains = [];
    }
  }

  // 排序
  return sortTrains(trains, sortBy);
}

/** 多条件排序 */
function sortTrains(trains: TrainTicket[], sortBy: SortBy): TrainTicket[] {
  const sorted = [...trains];

  switch (sortBy) {
    case "departure":
      sorted.sort((a, b) => a.departTime.localeCompare(b.departTime));
      break;
    case "duration": {
      const durMin = (t: TrainTicket) => {
        const m = t.duration.match(/(\d+)时(\d+)分/);
        return m ? parseInt(m[1]) * 60 + parseInt(m[2]) : 9999;
      };
      sorted.sort((a, b) => durMin(a) - durMin(b));
      break;
    }
    case "price":
      sorted.sort((a, b) => {
        const minA = Math.min(...a.seats.map((s) => s.price));
        const minB = Math.min(...b.seats.map((s) => s.price));
        return minA - minB;
      });
      break;
    case "score":
    default:
      // 综合评分：有票优先 → 速度快 → 价格低
      sorted.sort((a, b) => {
        const scoreA = getScore(a);
        const scoreB = getScore(b);
        return scoreB - scoreA;
      });
      break;
  }

  return sorted;
}

/** 综合评分（越高越好） */
function getScore(t: TrainTicket): number {
  let score = 50;
  // 有票 +30
  if (t.hasTicket) score += 30;
  // 高铁/动车 +15
  if (t.trainType === "高铁" || t.trainType === "动车") score += 15;
  // 有多个座位可选 +5
  const available = t.seats.filter(
    (s) => s.remaining === undefined || s.remaining > 0,
  );
  score += Math.min(available.length * 3, 12);
  // 出发时间好（6:00-22:00）+5
  const hour = parseInt(t.departTime.split(":")[0]);
  if (hour >= 6 && hour <= 22) score += 5;
  return score;
}

// ============================================================
// 模拟数据（Demo）
// ============================================================
function getMockTickets(
  from: string,
  to: string,
  date: string,
): TrainTicket[] {
  // 根据日期变化数据，让 Demo 看起来更真实
  const dayOfWeek = new Date(date).getDay();
  const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;

  const base: TrainTicket[] = [
    {
      trainNo: "G101",
      trainType: "高铁",
      fromStation: `${from}南`,
      toStation: `${to}虹桥`,
      departTime: "08:00",
      arriveTime: "12:32",
      duration: "4时32分",
      seats: [
        { type: "商务座", price: 1748, remaining: isWeekend ? 0 : 5 },
        { type: "一等座", price: 933, remaining: isWeekend ? 3 : 12 },
        { type: "二等座", price: 553, remaining: isWeekend ? 0 : 3 },
      ],
      hasTicket: !isWeekend,
    },
    {
      trainNo: "G103",
      trainType: "高铁",
      fromStation: `${from}南`,
      toStation: `${to}虹桥`,
      departTime: "09:15",
      arriveTime: "13:52",
      duration: "4时37分",
      seats: [
        { type: "商务座", price: 1748, remaining: 8 },
        { type: "一等座", price: 933, remaining: 0 },
        { type: "二等座", price: 553, remaining: 25 },
      ],
      hasTicket: true,
    },
    {
      trainNo: "G107",
      trainType: "高铁",
      fromStation: `${from}西`,
      toStation: `${to}`,
      departTime: "11:30",
      arriveTime: "15:45",
      duration: "4时15分",
      seats: [
        { type: "商务座", price: 1698, remaining: 12 },
        { type: "一等座", price: 899, remaining: 20 },
        { type: "二等座", price: 526, remaining: 50 },
      ],
      hasTicket: true,
    },
    {
      trainNo: "D315",
      trainType: "动车",
      fromStation: `${from}`,
      toStation: `${to}`,
      departTime: "14:20",
      arriveTime: "20:05",
      duration: "5时45分",
      seats: [
        { type: "一等座", price: 450, remaining: 30 },
        { type: "二等座", price: 365, remaining: 50 },
      ],
      hasTicket: true,
    },
    {
      trainNo: "D321",
      trainType: "动车",
      fromStation: `${from}南`,
      toStation: `${to}南`,
      departTime: "16:45",
      arriveTime: "22:30",
      duration: "5时45分",
      seats: [
        { type: "一等座", price: 450, remaining: isWeekend ? 2 : 15 },
        { type: "二等座", price: 365, remaining: isWeekend ? 0 : 40 },
      ],
      hasTicket: true,
    },
    {
      trainNo: "T109",
      trainType: "特快",
      fromStation: `${from}`,
      toStation: `${to}`,
      departTime: "22:10",
      arriveTime: "09:30",
      duration: "11时20分",
      seats: [
        { type: "软卧", price: 428, remaining: 0 },
        { type: "硬卧", price: 278, remaining: isWeekend ? 0 : 2 },
        { type: "硬座", price: 156, remaining: 0 },
      ],
      hasTicket: !isWeekend,
    },
  ];

  return base;
}

/**
 * 将车票列表转为 LLM 友好的摘要文本
 * 减少发送给 AI 的 token 数量
 */
export function summarizeTickets(tickets: TrainTicket[]): string {
  if (tickets.length === 0) return "暂未查询到可用的车次。";

  return tickets
    .map((t) => {
      const seats = t.seats
        .filter((s) => s.remaining === undefined || s.remaining > 0)
        .map((s) => `${s.type} ¥${s.price}(${s.remaining ?? "?"}张)`)
        .join(", ");
      const status = t.hasTicket ? "有票" : "紧张";
      return `${t.trainNo}(${t.trainType}) ${t.fromStation}→${t.toStation} ${t.departTime}-${t.arriveTime} ${t.duration} [${status}] ${seats}`;
    })
    .join("\n");
}
