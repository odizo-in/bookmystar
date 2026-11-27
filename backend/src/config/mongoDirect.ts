import { MongoClient, Db, ObjectId } from 'mongodb';

let client: MongoClient | null = null;
let db: Db | null = null;

export const getMongoDb = async (): Promise<Db> => {
  if (db) return db;

  const uri = process.env.DATABASE_URL || 'mongodb://localhost:27017/bookmystar?directConnection=true';
  client = new MongoClient(uri);
  await client.connect();
  const dbNameMatch = uri.match(/^mongodb(?:\+srv)?:\/\/[^/]+\/([^?]+)/);
  const dbName = dbNameMatch?.[1] ? decodeURIComponent(dbNameMatch[1]) : 'bookmystar';
  db = client.db(dbName);
  return db;
};

export { ObjectId };
