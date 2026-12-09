import { RefObject } from "react";
import { View } from "react-native";
import { captureRef } from "react-native-view-shot";
import * as Sharing from "expo-sharing";

export interface ShareInvoiceImageParams {
  /** Référence vers la feuille de facture à capturer */
  viewRef: RefObject<View | null>;
  /** Titre affiché dans la boîte de partage si supporté par le système */
  dialogTitle?: string;
}

/**
 * Capture une vue React Native en image PNG puis ouvre le menu de partage natif.
 */
export async function shareInvoiceAsImageService(
  params: ShareInvoiceImageParams,
): Promise<void> {
  const { viewRef, dialogTitle = "Partager la facture" } = params;

  // Vérifie que la vue cible est bien montée
  if (!viewRef.current) {
    throw new Error("Référence de la facture introuvable.");
  }

  // Capture la feuille A4 en fichier PNG temporaire haute qualité
  const imageUri = await captureRef(viewRef, {
    format: "png",
    quality: 1,
  });

  // Vérifie que le partage de fichiers est disponible sur l'appareil
  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error(
      "Le partage de fichier n'est pas disponible sur cet appareil.",
    );
  }

  // Ouvre le partage natif avec l'image générée
  await Sharing.shareAsync(imageUri, {
    mimeType: "image/png",
    dialogTitle,
  });
}
