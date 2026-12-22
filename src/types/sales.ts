export type SalePaymentStatus = "PAID" | "PARTIAL" | "UNPAID";

export interface SaleData {
  idSale: string;
  idPOS: string | null;
  totalAmount: number;
  createdAt?: any;
  idClient?: string | null;
  idWarehouse?: string | null;
  paidAmount?: number | null;
  remainingAmount?: number | null;
  paymentStatus?: SalePaymentStatus | null;
}

export interface CreateSaleInput {
  idPOS: string;
  totalAmount: number;
  idClient?: string | null;
  idWarehouse?: string | null;
}
