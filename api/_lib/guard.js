// Protège /api/read-invoice : connexion (Supabase) + quota. Le dossier _lib n'est pas exposé comme route par Vercel.
// Aujourd'hui : REQUIRE_AUTH absent => pas de connexion exigée, seulement un quota par IP.
// Plus tard : REQUIRE_AUTH=true + SUPABASE_URL + SUPABASE_ANON_KEY => seuls les utilisateurs connectés peuvent scanner.
const hits = new Map(); // quota "au mieux" (mémoire de l'instance) ; le vrai quota ira dans la table scan_usage

module.exports = async function guard(req) {
  let user = "ip:" + String(req.headers["x-forwarded-for"] || "inconnu").split(",")[0].trim();

  if (process.env.REQUIRE_AUTH === "true") {
    const token = String(req.headers.authorization || "").replace(/^Bearer /, "");
    if (!token || !process.env.SUPABASE_URL) return { status: 401 };
    const r = await fetch(process.env.SUPABASE_URL + "/auth/v1/user", {
      headers: { Authorization: "Bearer " + token, apikey: process.env.SUPABASE_ANON_KEY || "" }
    });
    if (!r.ok) return { status: 401 };
    user = "user:" + (await r.json()).id;
  }

  const max = Number(process.env.SCAN_LIMIT_PER_HOUR || 60);
  const since = Date.now() - 3600000;
  const list = (hits.get(user) || []).filter(function (t) { return t > since; });
  if (list.length >= max) return { status: 429 };
  list.push(Date.now());
  hits.set(user, list);
  return { user: user };
};
