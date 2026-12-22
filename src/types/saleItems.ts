export type SaleUnitType = "bottle" | "carton";

export interface SaleItemData {
  idSaleItem: string;
  quantity: number;
  unitPrice: number;
  unit?: SaleUnitType;
  subTotal: number;
  sale: string;
  posStock: string | null;

  warehouseStock?: string | null;
}

export interface CreateSaleItemInput {
  quantity: number;
  unitPrice: number;
  subTotal: number;
  sale: string;
  posStock: string;
  warehouseStock?: string | null;
}
