export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const allowed = String(env.ALLOWED_ORIGIN || "").split(",").map(s => s.trim().replace(/\/+$/, "")).filter(Boolean);
    const ok = allowed.length === 0 || allowed.includes(origin);
    const cors = {
      "Access-Control-Allow-Origin": ok && origin ? origin : (allowed[0] || "*"),
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Vary": "Origin"
    };
    const reply = (obj, status) => new Response(JSON.stringify(obj), {
      status: status,
      headers: Object.assign({ "Content-Type": "application/json; charset=utf-8" }, cors)
    });
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (request.method !== "GET") return reply({ success: false, message: "GET only" }, 405);
    if (!ok) return reply({ success: false, message: "Origin not allowed (check ALLOWED_ORIGIN)" }, 403);
    if (!env.YES24_API_KEY) return reply({ success: false, message: "YES24_API_KEY is not set" }, 500);

    const params = new URL(request.url).searchParams;
    const isbn = (params.get("isbn") || "").replace(/\D/g, "");
    const q = (params.get("q") || "").trim();
    let target;
    if (isbn) {
      if (!/^97[89]\d{10}$/.test(isbn)) return reply({ success: false, message: "Send a 13-digit ISBN" }, 400);
      target = "https://apis.yes24.com/v1/goods/itemDetail?searchType=ISBN13&query=" + isbn + "&detail=Y";
    } else if (q) {
      if (q.length > 100) return reply({ success: false, message: "Search text is too long" }, 400);
      const cat = ["BOOK", "FOREIGN", "ALL"].includes(params.get("cat")) ? params.get("cat") : "ALL";
      target = "https://apis.yes24.com/v1/goods/itemList?query=" + encodeURIComponent(q) +
        "&category=" + cat + "&sort=RELATION&page=1&pageSize=10&detail=Y";
    } else {
      return reply({ success: false, message: "Send isbn or q" }, 400);
    }

    let upstream;
    try {
      upstream = await fetch(target, { headers: { "X-Api-Key": env.YES24_API_KEY, "Accept": "application/json" } });
    } catch (e) {
      return reply({ success: false, message: "Could not reach YES24" }, 502);
    }
    const body = await upstream.text();
    return new Response(body, {
      status: upstream.status,
      headers: Object.assign({ "Content-Type": "application/json; charset=utf-8" }, cors)
    });
  }
};
