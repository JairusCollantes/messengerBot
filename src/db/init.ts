// Database initialization script
import { getDb, initSchema } from '../db';

console.log('Initializing database...');
const db = getDb();
initSchema(db);
console.log('Database initialized successfully!');
console.log('Location: data/messages.db');