const request = require("supertest");

// The database pool and logger are replaced with fakes: no MySQL is needed, and each test
// decides exactly what the "database" returns.
jest.mock("../db", () => ({ query: jest.fn() }));
jest.mock("../logger", () => ({ info: jest.fn() }));

const pool = require("../db");
const app = require("../app");

// The list route runs a COUNT query first, then the page of results.
// mysql2 returns [rows, fields], and the route only reads the first element.
const mockList = (total, results = []) => {
  pool.query.mockResolvedValueOnce([[{ total }]]).mockResolvedValueOnce([results]);
};
const sqlOf = (call) => pool.query.mock.calls[call][0];
const valuesOf = (call) => pool.query.mock.calls[call][1];

beforeEach(() => {
  pool.query.mockReset();
  jest.spyOn(console, "error").mockImplementation(() => {}); // keep expected errors out of the output
});
afterEach(() => jest.restoreAllMocks());

describe("GET /api/health", () => {
  test("reports connected when MySQL answers", async () => {
    pool.query.mockResolvedValueOnce([[{ 1: 1 }]]);
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok", database: "connected" });
  });

  test("returns 500, not a crash, when MySQL is unreachable", async () => {
    pool.query.mockRejectedValueOnce(new Error("down"));
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ status: "error", database: "disconnected" });
  });
});

describe("GET /api/properties", () => {
  test("returns the first 20 properties and a total by default", async () => {
    const rows = [{ id: 1 }, { id: 2 }];
    mockList(87, rows);
    const res = await request(app).get("/api/properties");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ total: 87, limit: 20, offset: 0, results: rows });
    expect(sqlOf(0)).toMatch(/SELECT COUNT\(\*\)/);
    expect(sqlOf(0)).not.toMatch(/WHERE/);
    expect(sqlOf(1)).toMatch(/ORDER BY id ASC/);
    expect(valuesOf(1)).toEqual([20, 0]);
  });

  test("paginates with limit and offset", async () => {
    mockList(87);
    const res = await request(app).get("/api/properties?limit=10&offset=20");
    expect(res.body).toMatchObject({ limit: 10, offset: 20 });
    expect(valuesOf(1)).toEqual([10, 20]);
  });

  test.each([
    ["city", "city=Irvine", /L_City/, ["Irvine"]],
    ["zipcode", "zipcode=92602", /L_Zip = \?/, ["92602"]],
    ["minPrice", "minPrice=300000", /L_SystemPrice >= \?/, [300000]],
    ["maxPrice", "maxPrice=900000", /L_SystemPrice <= \?/, [900000]],
    ["beds", "beds=3", /L_Keyword2 = \?/, [3]],
    ["baths", "baths=2", /LM_Dec_3 = \?/, [2]],
  ])("filters by %s with a parameterized condition", async (_name, query, pattern, expected) => {
    mockList(1, [{ id: 1 }]);
    const res = await request(app).get(`/api/properties?${query}`);
    expect(res.status).toBe(200);
    expect(sqlOf(0)).toMatch(/WHERE/);
    expect(sqlOf(0)).toMatch(pattern);
    expect(valuesOf(0)).toEqual(expected);
    // limit and offset belong only to the results query, never the count query
    expect(valuesOf(1)).toEqual([...expected, 20, 0]);
  });

  test("combines filters with AND and keeps the values in order", async () => {
    mockList(5);
    await request(app).get("/api/properties?city=Irvine&minPrice=300000&beds=3");
    expect(sqlOf(0).match(/ AND /g)).toHaveLength(2);
    expect(valuesOf(0)).toEqual(["Irvine", 300000, 3]);
    expect(valuesOf(1)).toEqual(["Irvine", 300000, 3, 20, 0]);
  });

  test.each([
    ["L_SystemPrice", "desc", /ORDER BY L_SystemPrice DESC, id ASC/],
    ["L_SystemPrice", "asc", /ORDER BY L_SystemPrice IS NULL, L_SystemPrice ASC, id ASC/],
    ["ListingContractDate", "desc", /ORDER BY ListingContractDate DESC/],
    ["LM_Int2_3", "asc", /ORDER BY LM_Int2_3 IS NULL/],
    ["L_Keyword2", "desc", /ORDER BY L_Keyword2 DESC/],
  ])("sorts by %s %s", async (column, order, pattern) => {
    mockList(1);
    const res = await request(app).get(`/api/properties?sortBy=${column}&sortOrder=${order}`);
    expect(res.status).toBe(200);
    expect(sqlOf(1)).toMatch(pattern);
  });

  test("sorts ascending when sortOrder is omitted", async () => {
    mockList(1);
    await request(app).get("/api/properties?sortBy=L_SystemPrice");
    expect(sqlOf(1)).toMatch(/L_SystemPrice ASC/);
  });

  test.each([
    "minPrice=abc",
    "maxPrice=abc",
    "beds=abc",
    "baths=abc",
    "limit=0",
    "limit=200",
    "limit=abc",
    "limit=1.5",
    "offset=-1",
    "offset=abc",
    "sortBy=ListPrice",
    "sortBy=L_SystemPrice&sortOrder=sideways",
  ])("rejects %s with a 400 and never queries the database", async (query) => {
    const res = await request(app).get(`/api/properties?${query}`);
    expect(res.status).toBe(400);
    expect(res.body.error).toEqual(expect.any(String));
    expect(pool.query).not.toHaveBeenCalled();
  });

  test("returns 500, not a crash, when the database fails", async () => {
    pool.query.mockRejectedValueOnce(new Error("db down"));
    const res = await request(app).get("/api/properties");
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: "Internal server error" });
  });
});

describe("GET /api/properties/:id", () => {
  test("returns the property", async () => {
    const property = { id: 53, L_ListingID: "1118422731", L_City: "Beverly Hills" };
    pool.query.mockResolvedValueOnce([[property]]);
    const res = await request(app).get("/api/properties/1118422731");
    expect(res.status).toBe(200);
    expect(res.body).toEqual(property);
    expect(valuesOf(0)).toEqual(["1118422731"]);
  });

  test("returns 404 with a helpful message for an unknown ID", async () => {
    pool.query.mockResolvedValueOnce([[]]);
    const res = await request(app).get("/api/properties/doesnotexist");
    expect(res.status).toBe(404);
    expect(res.body.error).toMatch(/No property found with listing ID doesnotexist/);
  });

  test.each(["bad!id", "bad%20id", "a".repeat(51)])(
    "returns 400 for the malformed or oversized ID %s",
    async (id) => {
      const res = await request(app).get(`/api/properties/${id}`);
      expect(res.status).toBe(400);
      expect(pool.query).not.toHaveBeenCalled();
    }
  );

  test("returns 500 when the database fails", async () => {
    pool.query.mockRejectedValueOnce(new Error("db down"));
    const res = await request(app).get("/api/properties/123");
    expect(res.status).toBe(500);
  });
});

describe("GET /api/properties/:id/openhouses", () => {
  test("returns the open houses ordered by date then start time", async () => {
    const rows = [{ id: 1, OpenHouseDate: "2026-09-19" }];
    pool.query
      .mockResolvedValueOnce([[{ L_ListingID: "1111179048" }]]) // property exists
      .mockResolvedValueOnce([rows]);
    const res = await request(app).get("/api/properties/1111179048/openhouses");
    expect(res.status).toBe(200);
    expect(res.body).toEqual(rows);
    // Route order: this path must reach the /:id/openhouses handler, not be swallowed by /:id
    expect(sqlOf(1)).toMatch(/FROM rets_openhouse/);
    expect(sqlOf(1)).toMatch(/ORDER BY OpenHouseDate, OH_StartTime/);
    expect(valuesOf(1)).toEqual(["1111179048"]);
  });

  test("returns an empty array, not an error, when there are no open houses", async () => {
    pool.query
      .mockResolvedValueOnce([[{ L_ListingID: "123" }]])
      .mockResolvedValueOnce([[]]);
    const res = await request(app).get("/api/properties/123/openhouses");
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  test("returns 404 for an unknown property without querying open houses", async () => {
    pool.query.mockResolvedValueOnce([[]]);
    const res = await request(app).get("/api/properties/doesnotexist/openhouses");
    expect(res.status).toBe(404);
    expect(pool.query).toHaveBeenCalledTimes(1);
  });

  test("returns 400 for a malformed ID", async () => {
    const res = await request(app).get("/api/properties/bad!id/openhouses");
    expect(res.status).toBe(400);
    expect(pool.query).not.toHaveBeenCalled();
  });

  test("returns 500 when the property lookup fails", async () => {
    pool.query.mockRejectedValueOnce(new Error("db down"));
    const res = await request(app).get("/api/properties/123/openhouses");
    expect(res.status).toBe(500);
  });

  test("returns 500 when the open house query fails", async () => {
    pool.query
      .mockResolvedValueOnce([[{ L_ListingID: "123" }]])
      .mockRejectedValueOnce(new Error("db down"));
    const res = await request(app).get("/api/properties/123/openhouses");
    expect(res.status).toBe(500);
  });
});