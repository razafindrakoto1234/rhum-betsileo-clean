// Ligne d'un transfert (`transfersItem`) : porte l'entrepôt source (`warehouse`)
export interface TransferItemData {
  idTransferItem: string;
  cartonQuantity: number;
  bottleQuantity: number;
  receiveCarton?: number | null;
  receiveBottle?: number | null;
  receiveTotalBottle?: number | null;
  transfers: string;
  posStock: string;
  warehouse: string;

  idProduct?: string;
  productName?: string;
  idCapacity?: string;
  capacityLabel?: string;
}

// Payload pour créer une ligne de transfert
export interface CreateTransferItemInput {
  cartonQuantity: number;
  bottleQuantity: number;
  receiveCarton?: number | null;
  receiveBottle?: number | null;
  receiveTotalBottle?: number | null;
  transfers: string;
  posStock: string;
  warehouse: string;
  idProduct?: string;
  productName?: string;
  idCapacity?: string;
  capacityLabel?: string;
}

// Payload pour mettre à jour une ligne de transfert existante
export interface UpdateTransferItemInput {
  cartonQuantity?: number;
  bottleQuantity?: number;
  receiveCarton?: number | null;
  receiveBottle?: number | null;
  receiveTotalBottle?: number | null;
  transfers?: string;
  posStock?: string;
  warehouse?: string;
  idProduct?: string;
  productName?: string;
  idCapacity?: string;
  capacityLabel?: string;
}
