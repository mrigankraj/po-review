import quoteData from "../../data/quote.json";
import orderData from "../../data/purchase-orders.json";
import deliveryData from "../../data/deliveries.json";
import verifiedData from "../../data/verified-outcomes.json";
import type { PurchaseOrder, Quote, VerifiedOutcomes } from "./types";

export const quote: Quote = quoteData;
export const initialOrders: PurchaseOrder[] = orderData as PurchaseOrder[];
export const incomingDeliveries: PurchaseOrder[] = deliveryData as PurchaseOrder[];
/** Used only by evaluate.ts to score rules. */
export const verifiedOutcomes: VerifiedOutcomes = verifiedData as VerifiedOutcomes;
