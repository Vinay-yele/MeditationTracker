import { MongoClient, type Db } from "mongodb"

let client: MongoClient | null = null
let dbCached: Db | null = null

export async function getDb(): Promise<Db> {
  const uri = process.env.MONGODB_URI
  const dbName = process.env.MONGODB_DB
  if (!uri || !dbName) {
    const err: any = new Error("MongoDB not configured")
    err.name = "DBNotConfigured"
    throw err
  }

  if (!client) {
    client = new MongoClient(uri, {})
  }
  if (!dbCached) {
    await client.connect()
    dbCached = client.db(dbName)
    // Ensure helpful indexes
    await dbCached.collection("sessions").createIndex({ date: 1 })
    await dbCached.collection("sessions").createIndex({ createdAt: -1 })
  }
  return dbCached
}
