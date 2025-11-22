// ===============================================
// 🚀 PIPELINE RAG : Web Scraping → Embeddings → Astra DB
// Objectif : Charger des pages web, les transformer en vecteurs IA,
//           et les stocker dans une base vectorielle pour recherche sémantique
// ===============================================

// 1️⃣ CHARGEMENT DES VARIABLES D'ENVIRONNEMENT
// ------------------------------------------------
// On utilise un fichier `.env` pour stocker les secrets (clés API, URLs, etc.)
// Cela évite de mettre des mots de passe dans le code
import dotenv from "dotenv";
dotenv.config(); // Charge les variables depuis le fichier `.env`

// Exemple de .env :
// ASTRA_DB_API_APPLICATION_TOKEN=Ast...xyz
// ASTRA_DB_API_ENDPOINT=https://abc123-us-east1.apps.astra.datastax.com
// ASTRA_DB_KEYSPACE=default_keyspace
// ASTRA_DB_COLLECTION=wiki_rag

// 2️⃣ CONNEXION À ASTRA DB (base de données vectorielle)
// ------------------------------------------------
// Astra DB est une base NoSQL (comme MongoDB) mais avec support des *vecteurs*
// → Idéal pour stocker des embeddings (représentations numériques de texte)
import { DataAPIClient } from "@datastax/astra-db-ts";

// On crée un client avec le token d'authentification
const client = new DataAPIClient(process.env.ASTRA_DB_API_APPLICATION_TOKEN!);

// On se connecte à la base de données spécifique
// `keyspace` = espace de tables (comme un schema dans SQL)
const db = client.db(process.env.ASTRA_DB_API_ENDPOINT!, {
  keyspace: process.env.ASTRA_DB_KEYSPACE!,
});

// 3️⃣ CHARGEMENT DES PAGES WEB (SCRAPING)
// ------------------------------------------------
// On utilise Puppeteer : un outil qui lance un vrai navigateur Chrome
// → Permet de charger du JavaScript, attendre le rendu, cliquer, etc.
import { PuppeteerWebBaseLoader } from "@langchain/community/document_loaders/web/puppeteer";

// 4️⃣ DÉCOUPAGE DU TEXTE EN MORCEAUX (CHUNKING)
// ------------------------------------------------
// Les modèles d'IA ont une limite de texte → on découpe en petits bouts
// `chunkSize` = taille max d'un morceau, `chunkOverlap` = chevauchement pour garder le contexte
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import { Document } from "@langchain/core/documents";

// 5️⃣ EMBEDDINGS LOCAUX GRATUITS (IA locale !)
// ------------------------------------------------
// On utilise un modèle Hugging Face qui tourne DANS LE NAVIGATEUR ou NODE.JS
// → Pas besoin d'API payante (OpenAI, Cohere, etc.)
// → 100% privé, gratuit, fonctionne hors ligne après téléchargement
import { HuggingFaceTransformersEmbeddings } from "@langchain/community/embeddings/huggingface_transformers";

// Modèle multilingue (français, anglais, etc.) de 384 dimensions
// → Plus léger que les gros modèles (comme `e5-large`)
const embeddings = new HuggingFaceTransformersEmbeddings({
  model: "intfloat/multilingual-e5-small", // Modèle téléchargé automatiquement
});

// Chaque embedding aura 384 nombres (vecteur)
const VECTOR_DIM = 384;

// Type de distance pour la recherche (cosine = similarité sémantique)
type Metric = "cosine" | "euclidean" | "dot_product";

// 6️⃣ LISTE DES PAGES À ANALYSER
// ------------------------------------------------
// Tu peux ajouter n'importe quelle URL ici (Wikipedia, blogs, docs, etc.)
const DB_AI_DATA = [
  "https://fr.wikipedia.org/wiki/Formula_One_Championship_Edition",
  "https://fr.wikipedia.org/wiki/%C3%89gypte_antique",
  "https://fr.wikipedia.org/wiki/Histoire_du_Cameroun",
];

// 7️⃣ DÉCOUPEUR DE TEXTE
// ------------------------------------------------
// `chunkSize: 2000` → chaque morceau fait ~2000 caractères
// `chunkOverlap: 200` → les morceaux se chevauchent un peu → garde le sens
const splitter = new RecursiveCharacterTextSplitter({
  chunkSize: 2000, // Taille max d'un chunk (en caractères)
  chunkOverlap: 200, // Chevauchement pour ne pas couper une phrase en deux
});

// 8️⃣ CRÉATION DE LA COLLECTION DANS ASTRA DB
// ------------------------------------------------
// Une "collection" = une table avec des vecteurs
// On la crée si elle n'existe pas déjà
const createCollection = async (metric: Metric = "cosine") => {
  try {
    const res = await db.createCollection(process.env.ASTRA_DB_COLLECTION!, {
      vector: {
        dimension: VECTOR_DIM, // Doit correspondre à la taille de l'embedding
        metric, // cosine = meilleur pour texte normalisé
      },
    });
    console.log("✅ Collection créée avec succès :", res);
  } catch (err: any) {
    // Si la collection existe déjà → erreur 409 → on ignore
    if (err?.response?.status === 409) {
      console.log("ℹ️ Collection déjà existante → on continue");
    } else {
      console.error("❌ Erreur lors de la création de la collection :", err);
      throw err;
    }
  }
};

// 9️⃣ FONCTION : CHARGER + DÉCOUPER LES PAGES
// ------------------------------------------------
// Pour chaque URL → charge la page → extrait le texte → découpe en chunks
const loadAndSplitDocs = async (): Promise<Document[]> => {
  const docs: Document[] = []; // Tableau pour stocker tous les morceaux

  // Boucle sur chaque URL
  for (const url of DB_AI_DATA) {
    try {
      console.log(`🔄 Chargement de la page : ${url}`);

      // Puppeteer lance Chrome en mode headless (sans interface)
      const loader = new PuppeteerWebBaseLoader(url, {
        launchOptions: {
          headless: "new", // Mode sans fenêtre (rapide)
        },
      });

      // Charge la page et extrait le contenu
      const loadedDocs = await loader.load();

      // Découpe chaque page en petits morceaux
      const splitDocs = await splitter.splitDocuments(loadedDocs);

      // Ajoute tous les morceaux à la liste globale
      docs.push(...splitDocs);

      // Pause pour ne pas surcharger Wikipedia
      await new Promise((r) => setTimeout(r, 2000)); // 2 secondes
    } catch (err) {
      console.error(`❌ Erreur lors du chargement de ${url} :`, err);
    }
  }

  console.log(`📦 Total de morceaux créés : ${docs.length}`);
  return docs;
};

// 🔟 FONCTION : GÉNÉRER LES EMBEDDINGS + INSÉRER DANS ASTRA DB
// ------------------------------------------------
// Pour chaque morceau → transforme en vecteur → sauvegarde dans la base
const embedAndInsert = async (docs: Document[]) => {
  const col = db.collection(process.env.ASTRA_DB_COLLECTION!); // Accès à la collection
  let count = 0;

  // === VERSION AMÉLIORÉE : TRAITEMENT PAR BATCH (plus rapide) ===
  const BATCH_SIZE = 10; // Traite 10 documents à la fois

  for (let i = 0; i < docs.length; i += BATCH_SIZE) {
    const batch = docs.slice(i, i + BATCH_SIZE);
    const texts = batch.map((doc) => doc.pageContent);

    console.log(
      `🧠 Génération d'embeddings pour le batch ${
        i / BATCH_SIZE + 1
      }/${Math.ceil(docs.length / BATCH_SIZE)}`
    );

    try {
      // Génère TOUS les embeddings du batch en une seule fois
      const vectors = await embeddings.embedDocuments(texts);

      // Prépare les données à insérer
      const documentsToInsert = batch.map((doc, idx) => ({
        content: doc.pageContent,
        metadata: doc.metadata,
        embedding: vectors[idx], // Vecteur correspondant
      }));

      // Insertion en masse → beaucoup plus rapide que one-by-one
      await col.insertMany(documentsToInsert);

      count += batch.length;
      console.log(`✅ ${count}/${docs.length} documents insérés`);
    } catch (err) {
      console.error("❌ Erreur lors de l'embedding ou insertion :", err);
    }
  }

  console.log("🎉 TOUS LES DOCUMENTS SONT DANS ASTRA DB !");
};

// 1️⃣1️⃣ PIPELINE COMPLÈTE (exécution)
// ------------------------------------------------
// Étapes : créer collection → charger pages → découper → embed → insérer
const runPipeline = async () => {
  console.log("🚀 Démarrage de la pipeline RAG...");

  await createCollection(); // 1. Créer la collection vectorielle
  const docs = await loadAndSplitDocs(); // 2. Charger + découper
  await embedAndInsert(docs); // 3. Embed + insérer

  console.log("✅ Pipeline terminée avec succès !");
};

// Lancement !
runPipeline().catch((err) => {
  console.error("💥 Erreur fatale dans la pipeline :", err);
});
