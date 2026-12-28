const express = require("express");
const multer = require("multer");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const pool = require("../config/db");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();

// ---- File storage ----
const uploadDir = path.join(__dirname, "..", "uploads");
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => cb(null, `${Date.now()}-${file.originalname.replace(/[^\w.\-]/g, "_")}`)
});
const upload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const okType = ["image/jpeg", "image/png", "application/pdf"].includes(file.mimetype);
    const okExt = /\.(jpe?g|png|pdf)$/i.test(file.originalname);
    cb(null, okType && okExt);
  }
});

// ---- OCR (OCR.space free API) with a safe fallback ----
// Free key: https://ocr.space/ocrapi  -> put OCR_API_KEY=... in .env
// If the key is missing or the call fails for ANY reason (offline, rate limit,
// file > 1MB on the free plan, network issues), this returns an empty result
// labelled "mock" instead of crashing.
async function runOCR(filePath, mimeType) {
  const apiKey = process.env.OCR_API_KEY;
  if (!apiKey) {
    return { text: "", source: "mock", note: "OCR_API_KEY not set" };
  }
  try {
    const fileBuffer = fs.readFileSync(filePath);
    const params = {
      apikey: apiKey,
      base64Image: `data:${mimeType};base64,${fileBuffer.toString("base64")}`,
      language: "eng",
      isOverlayRequired: "false"
    };
    if (mimeType === "application/pdf") params.filetype = "PDF";

    const response = await fetch("https://api.ocr.space/parse/image", {
      method: "POST",
      body: new URLSearchParams(params)
    });
    const data = await response.json();

    if (data.IsErroredOnProcessing || !data.ParsedResults?.length) {
      throw new Error(Array.isArray(data.ErrorMessage) ? data.ErrorMessage[0] : (data.ErrorMessage || "OCR returned no result"));
    }
    return { text: data.ParsedResults[0].ParsedText || "", source: "ocr.space" };
  } catch (err) {
    console.error("OCR call failed, using fallback:", err.message);
    return { text: "", source: "mock", note: `OCR unavailable (${err.message})` };
  }
}

// Simple regex extraction -- good enough for a prototype (not a trained model).
function extractFields(text) {
  const dobMatch = text.match(/\b(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})\b/);
  const percentMatch = text.match(/\b(\d{1,3}(?:\.\d+)?)\s?%/);
  const incomeMatch = text.match(/(?:Rs\.?|₹|INR)\s?([\d,]+)/i);
  const categoryMatch = text.match(/Scheduled Tribe|(?:\bST\b)/i);

  return {
    dob: dobMatch ? dobMatch[1] : null,
    marks_percent: percentMatch ? percentMatch[1] : null,
    annual_income: incomeMatch ? incomeMatch[1].replace(/,/g, "") : null,
    category: categoryMatch ? "Scheduled Tribe (ST)" : null
  };
}

// ---- Comparison helpers: compare like with like (dates as dates, numbers as numbers) ----
function normDate(s) {
  if (!s) return "";
  const str = String(s).trim();
  let m = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
  if (m) {
    let y = m[3];
    if (y.length === 2) y = (Number(y) > 50 ? "19" : "20") + y;
    return `${y}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  }
  return str.toLowerCase();
}
const sameNumber = (a, b) => a !== "" && b !== "" && !isNaN(Number(a)) && !isNaN(Number(b)) && Math.abs(Number(a) - Number(b)) < 0.01;
const sameText = (a, b) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();

// Same row shape the admin "AI OCR Data Verification" table shows.
function buildComparison(application, extracted) {
  const rows = [];
  const add = (field, submitted, extractedVal, matcher) => {
    if (extractedVal === null || extractedVal === undefined) return;
    rows.push({
      field,
      submitted: submitted ?? "",
      extracted: extractedVal,
      match: matcher(submitted ?? "", extractedVal)
    });
  };
  add("Date of Birth", application.dob, extracted.dob, (a, b) => normDate(a) === normDate(b));
  add("Marks %", application.marks_percent, extracted.marks_percent, sameNumber);
  add("Annual Income", application.annual_income, extracted.annual_income, sameNumber);
  add("Category", application.category, extracted.category, sameText);
  return rows;
}

// POST /api/applications/:id/documents   (form-data: file, document_type)
router.post("/:id/documents", requireAuth, upload.single("file"), async (req, res) => {
  const applicationId = req.params.id;
  const { document_type } = req.body;

  if (!req.file) {
    return res.status(400).json({ success: false, message: "No file uploaded" });
  }

  try {
    const [appRows] = await pool.query("SELECT * FROM applications WHERE id = ?", [applicationId]);
    if (appRows.length === 0) {
      return res.status(404).json({ success: false, message: "Application not found" });
    }
    const application = appRows[0];

    if (req.user.role !== "admin" && application.user_id !== req.user.id) {
      return res.status(403).json({ success: false, message: "Not authorized for this application" });
    }

    // ---- Duplicate check 1: identical file already used on a different application ----
    const fileBuffer = fs.readFileSync(req.file.path);
    const fileHash = crypto.createHash("md5").update(fileBuffer).digest("hex");

    const [dupFile] = await pool.query(
      "SELECT application_id FROM documents WHERE file_hash = ? AND application_id != ? LIMIT 1",
      [fileHash, applicationId]
    );

    // ---- Duplicate check 2: same name + DOB already on a different applicant account ----
    const [dupIdentity] = await pool.query(
      "SELECT id FROM applications WHERE full_name = ? AND dob = ? AND id != ? AND user_id != ? LIMIT 1",
      [application.full_name, application.dob, applicationId, application.user_id]
    );

    const duplicateFound = dupFile[0]?.application_id || dupIdentity[0]?.id || null;
    if (duplicateFound) {
      await pool.query(
        "UPDATE applications SET flagged_duplicate = 1, duplicate_of_application_id = ? WHERE id = ?",
        [duplicateFound, applicationId]
      );
    }

    // ---- OCR + field comparison ----
    const ocrResult = await runOCR(req.file.path, req.file.mimetype);
    const extracted = extractFields(ocrResult.text);
    const comparison = buildComparison(application, extracted);

    await pool.query(
      `INSERT INTO documents (application_id, document_type, file_path, file_hash, ocr_raw_text, ocr_comparison_json)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [applicationId, document_type || "unspecified", req.file.path, fileHash, ocrResult.text, JSON.stringify(comparison)]
    );

    res.status(201).json({
      success: true,
      ocr_source: ocrResult.source,
      comparison,
      duplicate_flag: Boolean(duplicateFound),
      duplicate_of_application_id: duplicateFound
    });
  } catch (err) {
    console.error("Document upload error:", err);
    res.status(500).json({ success: false, message: "Document upload failed" });
  }
});

module.exports = router;
