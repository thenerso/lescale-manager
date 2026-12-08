/** Exécuté une fois au démarrage du serveur : lance l'import automatique des paiements SumUp. */
export async function register() {
  // Forme positive obligatoire : elle permet d'écarter ce code (qui lit un fichier) de la version « edge » du middleware.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startSumupAuto } = await import("./server/sumup");
    startSumupAuto();
  }
}
