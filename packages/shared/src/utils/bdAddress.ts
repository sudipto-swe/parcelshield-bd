import {
  BD_DISTRICTS_BY_DIVISION,
  BD_DIVISIONS,
  BD_POPULAR_THANAS,
  type BdDivision,
} from "../constants/index.js";
import { normalizeBdPhone } from "./bdPhone.js";

export interface AddressCompletenessResult {
  score: number; // 0 to 100
  hasDivision: boolean;
  hasDistrict: boolean;
  hasThana: boolean;
  hasStreetDetail: boolean;
  missingFields: string[];
}

export interface ParsedMessengerOrder {
  customerName: string | null;
  phoneNormalized: string | null;
  addressRaw: string;
  division: string | null;
  district: string | null;
  thana: string | null;
  itemsSummary: string | null;
  codAmountBdt: number | null;
}

/**
 * Evaluates how complete a Bangladesh delivery address is for courier dispatch.
 */
export function evaluateBdAddressCompleteness(input: {
  addressRaw: string;
  division?: string | null;
  district?: string | null;
  thana?: string | null;
}): AddressCompletenessResult {
  const missingFields: string[] = [];
  const hasDivision = Boolean(input.division && input.division.trim().length > 0);
  const hasDistrict = Boolean(input.district && input.district.trim().length > 0);
  const hasThana = Boolean(input.thana && input.thana.trim().length > 0);
  const hasStreetDetail = input.addressRaw.trim().length >= 12;

  if (!hasDivision) missingFields.push("division");
  if (!hasDistrict) missingFields.push("district");
  if (!hasThana) missingFields.push("thana");
  if (!hasStreetDetail) missingFields.push("streetDetail");

  let score = 0;
  if (hasDivision) score += 20;
  if (hasDistrict) score += 30;
  if (hasThana) score += 30;
  if (hasStreetDetail) score += 20;

  return {
    score,
    hasDivision,
    hasDistrict,
    hasThana,
    hasStreetDetail,
    missingFields,
  };
}

/**
 * Smart parser for raw Bangla/Banglish/English Facebook Messenger order blocks.
 * Example: "Vaiya amar nam Rahim, Mirpur 10, Dhaka, 01712345678, 2ta polo shirt 1200 tk"
 */
export function parseMessengerOrderText(rawText: string): ParsedMessengerOrder {
  const text = rawText.trim();

  // 1. Extract phone number (supports +880, 01X, dashes, spaces, or Bengali digits)
  const phoneCandidateMatch = text.match(/(?:\+?88)?0?1[3-9০-৯][0-9০-৯\-\s]{8,12}/);
  const phoneNormalized = phoneCandidateMatch ? normalizeBdPhone(phoneCandidateMatch[0]) : null;

  // 2. Match District & Division
  let detectedDivision: BdDivision | null = null;
  let detectedDistrict: string | null = null;
  const lower = text.toLowerCase();

  for (const division of BD_DIVISIONS) {
    const districts = BD_DISTRICTS_BY_DIVISION[division];
    for (const district of districts) {
      if (lower.includes(district.toLowerCase())) {
        detectedDistrict = district;
        detectedDivision = division;
        break;
      }
    }
    if (detectedDistrict) break;
  }

  if (!detectedDivision) {
    for (const division of BD_DIVISIONS) {
      if (lower.includes(division.toLowerCase())) {
        detectedDivision = division;
        break;
      }
    }
  }

  // 3. Match Thana
  let detectedThana: string | null = null;
  for (const [district, thanas] of Object.entries(BD_POPULAR_THANAS)) {
    for (const thana of thanas) {
      if (lower.includes(thana.toLowerCase())) {
        detectedThana = thana;
        if (!detectedDistrict) {
          detectedDistrict = district;
        }
        if (!detectedDivision && district === "Dhaka") {
          detectedDivision = "Dhaka";
        }
        break;
      }
    }
    if (detectedThana) break;
  }

  // 4. Extract Name (look for "name:" / "nam" / first line)
  let customerName: string | null = null;
  const nameLabelMatch = text.match(/(?:name|nam|নাম)\s*[:-]?\s*([A-Za-z.\s]{2,40})/i);
  if (nameLabelMatch?.[1]) {
    customerName = nameLabelMatch[1].split(/[,\n]/)[0]?.trim() ?? null;
  } else {
    const firstSegment = text.split(/[,\n]/)[0]?.trim() ?? "";
    if (
      firstSegment.length >= 2 &&
      firstSegment.length <= 35 &&
      !normalizeBdPhone(firstSegment) &&
      !/\d{3,}/.test(firstSegment)
    ) {
      customerName = firstSegment
        .replace(/^(vaiya|vai|amar nam|ami)\s+/i, "")
        .trim();
    }
  }

  // 5. Extract COD amount if mentioned (e.g. "1200 tk", "৳1500", "bdt 950")
  let codAmountBdt: number | null = null;
  const amountMatch = text.match(/(?:৳|tk|taka|bdt)\s*(\d{2,6})|(\d{2,6})\s*(?:৳|tk|taka|bdt)/i);
  const rawAmt = amountMatch?.[1] ?? amountMatch?.[2];
  if (rawAmt) {
    const parsed = Number.parseInt(rawAmt, 10);
    if (!Number.isNaN(parsed) && parsed > 0) {
      codAmountBdt = parsed;
    }
  }

  // 6. Clean address & items heuristic
  const addressRaw = text
    .replace(phoneCandidateMatch?.[0] ?? "", "")
    .replace(/\s{2,}/g, " ")
    .trim();

  const itemsMatch = text.match(/(\d+\s*(?:ta|pcs|piece|টি)?\s*[A-Za-z\s]{3,40})/i);
  const itemsSummary = itemsMatch?.[1]?.trim() ?? null;

  return {
    customerName: customerName && customerName.length > 0 ? customerName : null,
    phoneNormalized,
    addressRaw,
    division: detectedDivision,
    district: detectedDistrict,
    thana: detectedThana,
    itemsSummary,
    codAmountBdt,
  };
}
