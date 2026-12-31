import { MongoClient } from "mongodb";
import { env } from "./env.js";

export const client = new MongoClient(env.mongoUri);
export const db = client.db(env.dbName);
