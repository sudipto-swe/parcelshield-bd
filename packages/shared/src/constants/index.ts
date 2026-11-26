export const ROLES = ["OWNER", "MANAGER", "AGENT"] as const;
export type Role = (typeof ROLES)[number];

export const ORDER_SOURCES = [
  "FB_MESSENGER",
  "WEB",
  "WHATSAPP",
  "CSV",
  "API",
] as const;
export type OrderSource = (typeof ORDER_SOURCES)[number];

export const ORDER_STATUSES = [
  "PENDING_VERIFICATION",
  "AWAITING_ADVANCE_FEE",
  "CONFIRMED",
  "BOOKED_COURIER",
  "IN_TRANSIT",
  "DELIVERED",
  "RETURNED",
  "CANCELLED",
  "ON_HOLD",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const RISK_LEVELS = ["LOW", "MEDIUM", "HIGH"] as const;
export type RiskLevel = (typeof RISK_LEVELS)[number];

export const COURIER_PROVIDERS = ["STEADFAST", "PATHAO", "REDX"] as const;
export type CourierProvider = (typeof COURIER_PROVIDERS)[number];

export const SHIPMENT_STATUSES = [
  "PENDING",
  "PICKUP_REQUESTED",
  "IN_TRANSIT",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "PARTIAL_DELIVERED",
  "RETURNED",
  "CANCELLED",
] as const;
export type ShipmentStatus = (typeof SHIPMENT_STATUSES)[number];

export const PAYMENT_GATEWAYS = [
  "SSLCOMMERZ",
  "BKASH_MANUAL",
  "NAGAD_MANUAL",
] as const;
export type PaymentGateway = (typeof PAYMENT_GATEWAYS)[number];

export const PAYMENT_STATUSES = [
  "INITIATED",
  "VALIDATED",
  "FAILED",
  "REFUNDED",
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const AGENT_ACTION_TYPES = [
  "HOLD_ORDER",
  "REQUEST_ADVANCE_FEE",
  "BOOK_COURIER",
  "ADD_TO_BLOCKLIST",
] as const;
export type AgentActionType = (typeof AGENT_ACTION_TYPES)[number];

export const AGENT_ACTION_STATUSES = [
  "PENDING_APPROVAL",
  "APPROVED",
  "REJECTED",
  "EXECUTED",
  "FAILED",
] as const;
export type AgentActionStatus = (typeof AGENT_ACTION_STATUSES)[number];

export const API_KEY_SCOPES = [
  "orders:read",
  "orders:write",
  "fraud:read",
  "analytics:read",
] as const;
export type ApiKeyScope = (typeof API_KEY_SCOPES)[number];

export const BD_DIVISIONS = [
  "Dhaka",
  "Chattogram",
  "Rajshahi",
  "Khulna",
  "Barishal",
  "Sylhet",
  "Rangpur",
  "Mymensingh",
] as const;
export type BdDivision = (typeof BD_DIVISIONS)[number];

export const BD_DISTRICTS_BY_DIVISION: Record<BdDivision, readonly string[]> = {
  Dhaka: [
    "Dhaka",
    "Gazipur",
    "Narayanganj",
    "Tangail",
    "Narsingdi",
    "Manikganj",
    "Munshiganj",
    "Faridpur",
    "Gopalganj",
    "Kishoreganj",
    "Madaripur",
    "Rajbari",
    "Shariatpur",
  ],
  Chattogram: [
    "Chattogram",
    "Cox's Bazar",
    "Cumilla",
    "Brahmanbaria",
    "Chandpur",
    "Feni",
    "Khagrachhari",
    "Lakshmipur",
    "Noakhali",
    "Rangamati",
    "Bandarban",
  ],
  Rajshahi: [
    "Rajshahi",
    "Bogura",
    "Pabna",
    "Sirajganj",
    "Naogaon",
    "Natore",
    "Chapainawabganj",
    "Joypurhat",
  ],
  Khulna: [
    "Khulna",
    "Jashore",
    "Kushtia",
    "Satkhira",
    "Bagerhat",
    "Chuadanga",
    "Jhenaidah",
    "Magura",
    "Meherpur",
    "Narail",
  ],
  Barishal: [
    "Barishal",
    "Patuakhali",
    "Bhola",
    "Pirojpur",
    "Barguna",
    "Jhalokati",
  ],
  Sylhet: ["Sylhet", "Moulvibazar", "Habiganj", "Sunamganj"],
  Rangpur: [
    "Rangpur",
    "Dinajpur",
    "Gaibandha",
    "Kurigram",
    "Lalmonirhat",
    "Nilphamari",
    "Panchagarh",
    "Thakurgaon",
  ],
  Mymensingh: ["Mymensingh", "Jamalpur", "Netrokona", "Sherpur"],
};

export const BD_POPULAR_THANAS: Record<string, readonly string[]> = {
  Dhaka: [
    "Mirpur",
    "Uttara",
    "Dhanmondi",
    "Gulshan",
    "Banani",
    "Mohammadpur",
    "Badda",
    "Motijheel",
    "Khilgaon",
    "Rampura",
    "Jatrabari",
    "Tejgaon",
    "Pallabi",
    "Bashundhara",
    "Savar",
    "Keraniganj",
  ],
  Chattogram: [
    "Agrabad",
    "Nasirabad",
    "Halishahar",
    "Pahartali",
    "Kotwali",
    "Panchlaish",
    "Patenga",
    "Bakalia",
  ],
  Sylhet: ["Zindabazar", "Amberkhana", "Shahjalal Upashahar", "South Surma"],
  Rajshahi: ["Boalia", "Motihar", "Rajpara", "Shah Makhdum"],
  Khulna: ["Sonadanga", "Khalishpur", "Daulatpur", "Khan Jahan Ali"],
  Gazipur: ["Tongi", "Gazipur Sadar", "Kaliakoir", "Sreepur"],
  Narayanganj: ["Narayanganj Sadar", "Fatullah", "Siddhirganj", "Rupganj"],
};

export const COURIER_BASE_RATES_BDT: Record<
  CourierProvider,
  { insideDhaka: number; outsideDhaka: number; codFeePct: number }
> = {
  STEADFAST: { insideDhaka: 60, outsideDhaka: 110, codFeePct: 1.0 },
  PATHAO: { insideDhaka: 60, outsideDhaka: 120, codFeePct: 1.0 },
  REDX: { insideDhaka: 60, outsideDhaka: 115, codFeePct: 1.0 },
};
