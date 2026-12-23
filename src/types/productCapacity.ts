export type ProductStatus = "AVAILABLE" | "OUT_OF_STOCK" | "DISCONTINUED";

export interface ProductCapacityData {
  idCapacity?: string;
  capacity: string;
  price: number;
  /** Prix de gros POS (commun à tous les POS) */
  wholesalePrice: number;
  /** Prix unitaire / détail POS (commun à tous les POS) */
  retailPrice: number;
  status: ProductStatus;
}

export interface CreateProductCapacityInput {
  capacity: string;
  price: number;
  status?: ProductStatus;
}
