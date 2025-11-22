import OpenAi from "openai";
import { OpenAiStream, StreamingTextResponse } from "ai";
import { DataAPIClient } from "@datastax/astra-db-ts";

const openai = new OpenAi({
  apiKey: process.env.OPENAI_API_KEY,
});

// On crée un client avec le token d'authentification
const client = new DataAPIClient(process.env.ASTRA_DB_API_APPLICATION_TOKEN!);

// On se connecte à la base de données spécifique
// `keyspace` = espace de tables (comme un schema dans SQL)
const db = client.db(process.env.ASTRA_DB_API_ENDPOINT!, {
  keyspace: process.env.ASTRA_DB_KEYSPACE!,
});

export async function POST(req: Request) {
  try {
    const { messages } = await req.json();
    const lastMessage = messages[messages.length - 1]?.content;
    let docContext = "";

    const embeddingsResponse = await openai.embeddings.create({
      model: "gpt-3.5-turbo",
      input: lastMessage,
      encoding_format: "float",
    });
    try {
      const collection = db.collection(process.env.ASTRA_DB_COLLECTION);
      const cursor = collection.find(null, {
        sort: {
          $vector: embeddingsResponse.data[0].embedding,
        },
        limit: 10,
      });
      const documents = await cursor.toArray();

      const docMap = documents?.map((doc) => doc.text);
      docContext = JSON.stringify(docMap);
      const template = {
        role: "system",
        content: `you are an Ai assistant who knows everyth
        ---------------------
        START CONTEXT
        ${docContext}
        END CONTEXT
        `,
      };

      const response = await openai.chat.completions.create({
        model: "gpt-3.5-turbo",
        messages: [template, ...messages],
        stream: true,
      });
      const stream = OpenAiStream(response);
      return new StreamingTextResponse(stream);
    } catch (error) {
      console.log(error);
      docContext = "";
    }
  } catch (error) {
    console.log(error);
  }
}
