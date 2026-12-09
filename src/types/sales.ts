export interface SaleData {
  idSale: string;
  idPOS: string;
  totalAmount: number;
  createdAt?: any;
}

export interface CreateSaleInput {
  idPOS: string;
  totalAmount: number;
}
