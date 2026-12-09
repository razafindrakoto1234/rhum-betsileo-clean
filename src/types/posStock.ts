import { ProductData } from "./product";
import { ProductCapacityData } from "./productCapacity";

export interface PointOfSaleStockData {
  idPOSStock?: string;
  idPOS: string;
  idProduct: string;
  idCapacity: string;
  cartonQuantity: number;
  bottleQuantity: number;
  totalBottles?: number;
  minThreshold?: number;
  capacityDetails?: ProductCapacityData;
  productDetails?: ProductData;
  updatedAt?: string;
}
