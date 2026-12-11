import { createLocalFontCatalog } from "../local-fonts.js";

export function registerLocalFontRoutes(app, { list = createLocalFontCatalog() } = {}) {
  app.get("/api/system/fonts", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const localHosts = ["localhost", "127.0.0.1", "[::1]"];
    try {
      if (!["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress)) throw Error();
      if (!localHosts.includes(new URL(`http://${req.get("host")}`).hostname)) throw Error();
      const origin = req.get("origin");
      if (origin) {
        const url = new URL(origin);
        if (!["http:", "https:"].includes(url.protocol) || !localHosts.includes(url.hostname)) throw Error();
      }
    } catch { return res.status(403).json({ error: "Open the font picker in your local NewtNode app." }); }
    try { res.json(await list({ refresh: req.query.refresh === "true" })); }
    catch { res.status(503).json({ error: "Could not read installed fonts. Refresh the font list to try again." }); }
  });
}
