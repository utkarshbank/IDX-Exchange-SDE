const express = require("express");
const router = express.Router();
const pool = require("../db");

// Listing IDs are short alphanumeric strings. Rejecting anything else up front returns a
// clear 400 instead of sending junk to the database and getting a confusing 404.
const ID_REGEX = /^[A-Za-z0-9_-]{1,50}$/;

// Real SQL column names (not RESO names): price, date listed, sqft, beds.
// A column name cannot be passed as a "?" parameter, so sortBy has to be written into the SQL
// text. Checking it against this whitelist first is what makes that safe from SQL injection.
const SORTABLE_COLUMNS = ["L_SystemPrice", "ListingContractDate", "LM_Int2_3", "L_Keyword2"];

router.get("/", async (req, res) => {
  let { city, zipcode, minPrice, maxPrice, beds, baths, limit, offset, sortBy, sortOrder } = req.query;

  // Query-string values always arrive as strings, so convert and validate before using them.
  limit = limit !== undefined ? Number(limit) : 20;
  offset = offset !== undefined ? Number(offset) : 0;

  // Cap limit at 100 so one request cannot pull the whole 55,000-row table.
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    return res.status(400).json({ error: "limit must be an integer between 1 and 100" });
  }
  if (!Number.isInteger(offset) || offset < 0) {
    return res.status(400).json({ error: "offset must be a non-negative integer" });
  }

  // id is the final tiebreaker. Many rows share a price or bed count, and without a unique
  // last sort key MySQL may order ties differently on each page, so a property could repeat
  // or be skipped between pages.
  let orderClause = "ORDER BY id ASC";
  if (sortBy !== undefined) {
    if (!SORTABLE_COLUMNS.includes(sortBy)) {
      return res.status(400).json({
        error: `sortBy must be one of: ${SORTABLE_COLUMNS.join(", ")}`,
      });
    }
    const dir = String(sortOrder ?? "asc").toLowerCase();
    if (dir !== "asc" && dir !== "desc") {
      return res.status(400).json({ error: "sortOrder must be asc or desc" });
    }
    // MySQL puts NULLs first in ASC order, so "col IS NULL" pushes listings with no value to
    // the end. DESC already puts NULLs last.
    orderClause =
      dir === "asc"
        ? `ORDER BY ${sortBy} IS NULL, ${sortBy} ASC, id ASC`
        : `ORDER BY ${sortBy} DESC, id ASC`;
  }

  // Build the WHERE clause dynamically. Each filter pushes a SQL fragment with a ? placeholder
  // into `conditions` and its value into `values`, in the same order. User input only ever
  // travels in `values`, never in the SQL text, which is what prevents SQL injection.
  const conditions = [];
  const values = [];

  if (city !== undefined) {
    // MySQL's default collation is case-insensitive, so "irvine" matches "Irvine". Leaving the
    // column bare lets MySQL use the city indexes; wrapping it in LOWER()/TRIM() disabled them.
    conditions.push("L_City = ?");
    values.push(String(city).trim());
  }
  if (zipcode !== undefined) {
    conditions.push("L_Zip = ?");
    values.push(zipcode);
  }
  if (minPrice !== undefined) {
    const n = Number(minPrice);
    if (Number.isNaN(n)) return res.status(400).json({ error: "minPrice must be a number" });
    conditions.push("L_SystemPrice >= ?");
    values.push(n);
  }
  if (maxPrice !== undefined) {
    const n = Number(maxPrice);
    if (Number.isNaN(n)) return res.status(400).json({ error: "maxPrice must be a number" });
    conditions.push("L_SystemPrice <= ?");
    values.push(n);
  }
  // The column names below are not standard MLS names: beds, baths and sqft live in generic
  // L_Keyword2 / LM_Dec_3 / LM_Int2_3 fields (found by comparing values with listing remarks).
  if (beds !== undefined) {
    const n = Number(beds);
    if (Number.isNaN(n)) return res.status(400).json({ error: "beds must be a number" });
    conditions.push("L_Keyword2 = ?");
    values.push(n);
  }
  if (baths !== undefined) {
    const n = Number(baths);
    if (Number.isNaN(n)) return res.status(400).json({ error: "baths must be a number" });
    conditions.push("LM_Dec_3 = ?");
    values.push(n);
  }

  // No filters at all means no WHERE clause, so every listing matches.
  const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

  try {
    // Two queries share the same WHERE clause: COUNT(*) gives the total across ALL pages (for
    // "Showing X-Y of Z" and the page count), and the second returns just one page.
    const [countRows] = await pool.query(
      `SELECT COUNT(*) AS total FROM rets_property ${whereClause}`,
      values
    );
    const total = countRows[0].total;

    // `values` is never modified: the results query gets a fresh array with limit/offset
    // appended, so the count query never receives extra parameters it has no ? for.
    const [results] = await pool.query(
      `SELECT * FROM rets_property ${whereClause} ${orderClause} LIMIT ? OFFSET ?`,
      [...values, limit, offset]
    );

    res.json({ total, limit, offset, results });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// Must be registered BEFORE "/:id". Express uses the first route that matches, so the more
// specific path has to come first or the generic one could swallow it.
router.get("/:id/openhouses", async (req, res) => {
  const { id } = req.params;
  if (!ID_REGEX.test(id)) {
    return res.status(400).json({ error: "Invalid listing ID format" });
  }

  try {
    // Check the property exists first, so an unknown ID is a 404 while a real property with
    // no open houses is a 200 with an empty array.
    const [props] = await pool.query(
      "SELECT L_ListingID FROM rets_property WHERE L_ListingID = ? LIMIT 1",
      [id]
    );
    if (props.length === 0) {
      return res.status(404).json({ error: `No property found with listing ID ${id}` });
    }

    const [rows] = await pool.query(
      "SELECT * FROM rets_openhouse WHERE L_ListingID = ? ORDER BY OpenHouseDate, OH_StartTime",
      [id]
    );
    res.json(rows);
  } catch (err) {
    console.error("openhouses error for", id, err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/:id", async (req, res) => {
  const { id } = req.params;
  if (!ID_REGEX.test(id)) {
    return res.status(400).json({ error: "Invalid listing ID format" });
  }

  try {
    // L_ListingID is indexed but not declared unique, so LIMIT 1 guarantees a single object.
    const [rows] = await pool.query(
      "SELECT * FROM rets_property WHERE L_ListingID = ? LIMIT 1",
      [id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: `No property found with listing ID ${id}` });
    }
    res.json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

module.exports = router;