export type SaleUnitType = "bottle" | "carton";

export interface SaleItemData {
  idSaleItem: string;
  quantity: number;
  unitPrice: number;
  unit?: SaleUnitType;
  subTotal: number;
  sale: string;
  posStock: string;
}

export interface CreateSaleItemInput {
  quantity: number;
  unitPrice: number;
  subTotal: number;
  sale: string;
  posStock: string;
}
