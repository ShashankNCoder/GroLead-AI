import { MongoClient, ServerApiVersion } from 'mongodb';

const uri = process.env.MONGODB_URI ?? '';

if (!uri) {
  throw new Error('Missing MONGODB_URI in environment variables');
}

let client: MongoClient | undefined;

export async function getMongoClient(): Promise<MongoClient> {
  if (client) return client;
  const newClient = new MongoClient(uri, {
    serverApi: {
      version: ServerApiVersion.v1,
      strict: true,
      deprecationErrors: true,
    },
  });
  try {
    await newClient.connect();
    client = newClient;
    return client;
  } catch (e) {
    try { await newClient.close(); } catch {}
    client = undefined;
    throw e;
  }
}

export async function getMongoDb() {
  const cli = await getMongoClient();
  // default DB from connection string; fallback to 'groleadai'
  const dbNameFromUri = uri.split('/').pop()?.split('?')[0];
  const dbName = dbNameFromUri && dbNameFromUri.length > 0 ? dbNameFromUri : 'groleadai';
  return cli.db(dbName);
}


