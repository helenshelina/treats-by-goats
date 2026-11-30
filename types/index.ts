export type Product = {
  id: string;
  name: string;
  description: string;
  price: number;
  milk?: 'cow' | 'goat';
  type?: string;
  ingredients?: string | null;
  unit: string;
  in_stock: boolean;
  image?: string | null;
};

export type CartItem = {
  product: Product;
  quantity: number;
};

export type NpCity = {
  ref: string;
  description: string;
};

export type NpWarehouse = {
  ref: string;
  description: string;
  number: string;
};
