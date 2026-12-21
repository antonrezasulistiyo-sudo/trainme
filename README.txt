1. Garmin Connect (web) > Settings > Personal API > buat key.
2. Push folder ini ke repo GitHub, import ke Vercel (preset: Other).
3. Vercel > Settings > Environment Variables:
   GARMIN_PERSONAL_API_KEY = key dari Garmin
   APP_PASSWORD = password bikinanmu (panjang)
   lalu Redeploy.
4. Buka aplikasi > Data & target > isi password > Sync.
Jangan pernah commit API key ke GitHub.
