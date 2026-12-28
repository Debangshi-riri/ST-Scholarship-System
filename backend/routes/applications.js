const express = require("express");
const pool = require("../config/db");
const { requireAuth, requireAdmin } = require("../middleware/auth");

const router = express.Router();

// Loads the scheme's rules from the DB and checks the application against them.
// Always returns a human-readable reason (the "explainable eligibility" piece).
async function checkEligibility(scheme, { category, annual_income, marks_percent }) {
  const [rules] = await pool.query(
    "SELECT rule_key, rule_value FROM eligibility_rules WHERE scheme = ?",
    [scheme]
  );

  const ruleMap = {};
  rules.forEach(r => { ruleMap[r.rule_key] = r.rule_value; });

  const maxIncome = ruleMap.max_annual_income ? Number(ruleMap.max_annual_income) : null;
  const requiredCategory = ruleMap.required_category || null;
  const minMarks = ruleMap.min_marks_percent ? Number(ruleMap.min_marks_percent) : null;

  if (requiredCategory && category !== requiredCategory) {
    return { eligible: false, reason: `Not eligible: registered category "${category}" does not match the required category (${requiredCategory}) for this scheme.` };
  }

  if (maxIncome !== null && annual_income !== null && annual_income !== undefined && annual_income !== "" && Number(annual_income) > maxIncome) {
    return { eligible: false, reason: `Not eligible: declared annual income (Rs ${Number(annual_income).toLocaleString("en-IN")}) exceeds the scheme limit of Rs ${maxIncome.toLocaleString("en-IN")}.` };
  }

  if (minMarks !== null && marks_percent !== null && marks_percent !== undefined && marks_percent !== "" && Number(marks_percent) < minMarks) {
    return { eligible: false, reason: `Not eligible: marks (${marks_percent}%) are below the minimum requirement of ${minMarks}%.` };
  }

  return { eligible: true, reason: `Eligible: meets category, income and marks criteria for ${scheme}.` };
}

// POST /api/applications  (applicant)
router.post("/", requireAuth, async (req, res) => {
  const {
    scheme, full_name, dob, gender, state, address,
    academic_level, institution, course, annual_income, marks_percent
  } = req.body;

  try {
    // Category comes from the account's registration (database), NOT from the
    // browser -- so an applicant can't change it to pass the check.
    const [userRows] = await pool.query("SELECT category FROM users WHERE id = ?", [req.user.id]);
    const category = userRows[0]?.category || null;

    const schemeName = scheme || "National Fellowship for Scheduled Tribes (NFST)";
    const { eligible, reason } = await checkEligibility(schemeName, { category, annual_income, marks_percent });
    const status = eligible ? "Eligible" : "Not Eligible";

    const [result] = await pool.query(
      `INSERT INTO applications
       (user_id, scheme, category, full_name, dob, gender, state, address, academic_level, institution, course, annual_income, marks_percent, status, eligibility_reason)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.user.id, schemeName, category, full_name, dob || null, gender || null, state || null, address || null,
        academic_level || null, institution || null, course || null,
        annual_income === "" ? null : annual_income, marks_percent === "" ? null : marks_percent,
        status, reason]
    );

    res.status(201).json({
      success: true,
      application: { id: result.insertId, status, eligibility_reason: reason }
    });
  } catch (err) {
    console.error("Application submit error:", err);
    res.status(500).json({ success: false, message: "Failed to submit application" });
  }
});

// GET /api/applications/me  (applicant) -- their own applications, newest first
router.get("/me", requireAuth, async (req, res) => {
  try {
    const [rows] = await pool.query(
      "SELECT * FROM applications WHERE user_id = ? ORDER BY id DESC",
      [req.user.id]
    );
    res.json({ success: true, applications: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: "Failed to fetch applications" });
  }
});

// GET /api/applications  (admin) -- all applications
router.get("/", requireAuth, requireAdmin, async (req, res) => {
  try {
    const [rows] = await pool.query(
      "SELECT a.*, u.email FROM applications a JOIN users u ON u.id = a.user_id ORDER BY a.id DESC"
    );
    res.json({ success: true, applications: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: "Failed to fetch applications" });
  }
});

// GET /api/applications/:id  (owner or admin) -- one application + its documents
router.get("/:id", requireAuth, async (req, res) => {
  try {
    const [appRows] = await pool.query(
      "SELECT a.*, u.email FROM applications a JOIN users u ON u.id = a.user_id WHERE a.id = ?",
      [req.params.id]
    );
    if (appRows.length === 0) {
      return res.status(404).json({ success: false, message: "Application not found" });
    }
    const application = appRows[0];

    if (req.user.role !== "admin" && application.user_id !== req.user.id) {
      return res.status(403).json({ success: false, message: "Not authorized to view this application" });
    }

    const [docs] = await pool.query(
      "SELECT id, application_id, document_type, ocr_comparison_json, created_at FROM documents WHERE application_id = ? ORDER BY id",
      [req.params.id]
    );
    res.json({ success: true, application, documents: docs });
  } catch (err) {
    res.status(500).json({ success: false, message: "Failed to fetch application" });
  }
});

// PATCH /api/applications/:id/status  (admin) -- Approve / Reject buttons
// body: { status: "Eligible" | "Not Eligible", admin_note?: string }
router.patch("/:id/status", requireAuth, requireAdmin, async (req, res) => {
  const { status, admin_note } = req.body;
  if (!["Eligible", "Not Eligible"].includes(status)) {
    return res.status(400).json({ success: false, message: "status must be 'Eligible' or 'Not Eligible'" });
  }
  try {
    await pool.query(
      "UPDATE applications SET status = ?, admin_note = ? WHERE id = ?",
      [status, admin_note || null, req.params.id]
    );
    res.json({ success: true, message: "Application updated" });
  } catch (err) {
    res.status(500).json({ success: false, message: "Failed to update application" });
  }
});

module.exports = router;
