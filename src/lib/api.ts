// Where the website sends its backend requests.
// "/api" goes through the Vite server (see vite.config.ts), which passes it on to FastAPI on port 8000.
// That way the same site works on this computer (localhost:5173) and on a phone through an https tunnel link.
// To call the backend directly instead, set VITE_API_URL in a .env file, e.g. VITE_API_URL=http://127.0.0.1:8000
export const API_URL: string = (import.meta.env.VITE_API_URL as string | undefined) || '/api';

// Photos saved before this change have links like http://127.0.0.1:8000/uploads/x.jpg, which a phone cannot open.
// This turns them into links through the same address the site was opened from.
export function backendUrl(url: string | null | undefined): string {
  if (!url) return '';
  return url.replace(/^https?:\/\/(?:127\.0\.0\.1|localhost):8000/, API_URL);
}
