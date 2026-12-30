export interface ClientData {
  idClient: string;
  name: string;
  phone?: string | null;
  address?: string | null;
  email?: string | null;
  createdAt?: any;
  updatedAt?: any;
}

export interface CreateClientInput {
  name: string;
  phone?: string | null;
  address?: string | null;
  email?: string | null;
}
