import { initializeApp, getApps } from "firebase/app";
import { getDatabase, type Database } from "firebase/database";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

// Tanpa databaseURL, getDatabase() melempar error saat modul di-import dan
// seluruh API route ikut mati. Kembalikan null supaya dashboard tetap bisa
// dibuka dalam mode offline sampai kredensial Firebase diisi.
function initDb(): Database | null {
  if (!firebaseConfig.databaseURL) {
    console.warn(
      "[firebase] NEXT_PUBLIC_FIREBASE_DATABASE_URL kosong, dashboard berjalan mode offline.",
    );
    return null;
  }

  const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
  return getDatabase(app);
}

export const db = initDb();
