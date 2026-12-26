const { sendJson, readDatabase } = require("./_lib");

module.exports = async function verifyCertificate(req, res) {
  if (req.method !== "GET") return sendJson(res, 405, { error: "Method not allowed" });
  const certificateId = String(req.query && req.query.id || "");
  if (!certificateId || certificateId.length > 100) return sendJson(res, 400, { found: false });
  try {
    const database = await readDatabase();
    for (const user of Object.values(database.users || {})) {
      const certificate = (user.certificates || []).find((item) => String(item.id).toLowerCase() === certificateId.toLowerCase());
      if (certificate) {
        const revoked = (database.config.revokedCerts || []).includes(certificate.id);
        return sendJson(res, 200, { found: true, certificate: { ...certificate, revoked: Boolean(certificate.revoked || revoked) } });
      }
    }
    return sendJson(res, 200, { found: false });
  } catch (error) {
    console.error("Certificate verification failed:", error.message);
    return sendJson(res, 503, { found: false, error: "Verification unavailable" });
  }
};
