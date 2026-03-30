import { MongoClient, type Db } from "mongodb";

import { getServerEnv } from "@/lib/config/env.server";

type MongoGlobal = {
  _mongoClientPromise?: Promise<MongoClient>;
};

const globalState = globalThis as typeof globalThis & MongoGlobal;

function getUri(): string | null {
  const uri = (getServerEnv("MONGODB_URI") ?? "").trim();
  return uri || null;
}

export function isMongoEnabled(): boolean {
  return Boolean(getUri());
}

export async function getMongoClient(): Promise<MongoClient | null> {
  const uri = getUri();
  if (!uri) {
    return null;
  }

  if (!globalState._mongoClientPromise) {
    const client = new MongoClient(uri);
    globalState._mongoClientPromise = client.connect();
  }

  return globalState._mongoClientPromise;
}

export async function getMongoDb(): Promise<Db | null> {
  const client = await getMongoClient();
  if (!client) {
    return null;
  }

  const dbName = (getServerEnv("MONGODB_DB") ?? "compilex").trim() || "compilex";
  return client.db(dbName);
}
