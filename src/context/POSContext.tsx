import React, { createContext, useContext, useState } from "react";
import { PointOfSaleData } from "../types/pointOfSale";

interface POSContextType {
  selectedPOS: PointOfSaleData | null;
  isPOSLoading: boolean;
  setSelectedPOS: (pos: PointOfSaleData | null) => Promise<void>;
}

const POSContext = createContext<POSContextType | undefined>(undefined);

export function POSProvider({ children }: { children: React.ReactNode }) {
  const [selectedPOS, setSelectedPOSState] = useState<PointOfSaleData | null>(
    null,
  );
  const [isPOSLoading, setIsPOSLoading] = useState(false);

  const setSelectedPOS = async (pos: PointOfSaleData | null) => {
    setSelectedPOSState(pos);
  };

  return (
    <POSContext.Provider value={{ selectedPOS, isPOSLoading, setSelectedPOS }}>
      {children}
    </POSContext.Provider>
  );
}

export function usePOS() {
  const context = useContext(POSContext);
  if (!context) {
    throw new Error("usePOS doit être utilisé à l'intérieur d'un POSProvider.");
  }
  return context;
}
