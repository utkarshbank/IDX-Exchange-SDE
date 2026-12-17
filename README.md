\# IDX Exchange Listings Platform



A full-stack property search app built on MLS (RETS) listing data. Users can browse 55,000+ listings, filter and sort them, page through the results, view a property's photos, map and open houses, and save favorites.



!\[Listings page](docs/screenshot.png)



\## Features



\- Filter by city, ZIP code, min/max price, beds and baths (filters combine)

\- Sort by price, date listed, square footage or beds

\- Pagination with a "Showing X-Y of Z properties" summary

\- Property detail page: photo gallery with lightbox, Google map, description, details and open houses

\- Favorites saved in the browser (localStorage)

\- REST API with input validation, parameterized SQL, request logging and database indexes



\## Tech stack



| Layer | Technology | Version |

|---|---|---|

| Runtime | Node.js | 24.13.1 |

| Backend | Express | 5.2.1 |

| Database driver | mysql2 | 3.24.4 |

| Database | MySQL (Docker image `mysql:8`) | 8.4.11 |

| Frontend | React | 19.3.1 |

| Build tool | Vite | 8.3.4 |

| Routing | React Router | 7.18.5 |

| Frontend tests | Vitest + Testing Library | 5.0.5 / 16.3.3 |

| Backend tests | Jest + Supertest | 30.5.2 / 7.3.2 |

| Linting | ESLint | 10.13.0 |

| Containers | Docker Desktop | latest |



\## Local setup (from a fresh machine)



\### 1. Install the prerequisites



\- \[Git](https://git-scm.com) and \[Git LFS](https://git-lfs.com). Run `git lfs install` once, because the large `rets\_property.sql` file is stored with Git LFS.

\- \[Node.js](https://nodejs.org) 24 or newer

\- \[Docker Desktop](https://www.docker.com/products/docker-desktop), started and showing "Engine running"

\- A Google Maps API key with the \*\*Maps Embed API\*\* enabled (only needed for the map on the detail page)



\### 2. Clone the repository



```powershell

git clone https://github.com/utkarshbank/IDX-Exchange-SDE.git

cd IDX-Exchange-SDE

```



\### 3. Start MySQL in Docker



Choose a password and use it everywhere below instead of `YOUR\_PASSWORD`.



```powershell

docker run --name idx-mysql-local -e MYSQL\_ROOT\_PASSWORD=YOUR\_PASSWORD -e MYSQL\_DATABASE=rets -p 3306:3306 -d mysql:8

docker logs --tail 5 idx-mysql-local

```



Wait until the logs say `ready for connections` (about 20 seconds).



\### 4. Import the data and create the indexes



```powershell

Get-Content rets\_property.sql | docker exec -i idx-mysql-local mysql -uroot -pYOUR\_PASSWORD rets

Get-Content rets\_openhouse.sql | docker exec -i idx-mysql-local mysql -uroot -pYOUR\_PASSWORD rets

Get-Content backend\\sql\\indexes.sql | docker exec -i idx-mysql-local mysql -uroot -pYOUR\_PASSWORD rets

```



On macOS/Linux use `docker exec -i idx-mysql-local mysql -uroot -pYOUR\_PASSWORD rets < rets\_property.sql` (and the same for the other two files).



Check the data loaded:



```powershell

docker exec -it idx-mysql-local mysql -uroot -pYOUR\_PASSWORD rets -e "SELECT COUNT(\*) FROM rets\_property; SELECT COUNT(\*) FROM rets\_openhouse;"

```



You should see about 55,212 properties and 13,433 open houses.



\### 5. Start the backend (port 5000)



```powershell

cd backend

copy .env.example .env

```



Open `.env` and set `DB\_PASSWORD` to the password from step 3, then:



```powershell

npm install

npm run dev

```



Check it: `curl.exe http://localhost:5000/api/health` should return `{"status":"ok","database":"connected"}`.



\### 6. Start the frontend (port 3000)



In a second terminal:



```powershell

cd frontend

copy .env.example .env

```



Open `.env` and set `VITE\_GOOGLE\_MAPS\_API\_KEY`, then:



```powershell

npm install

npm run dev

```



Open http://localhost:3000. Vite proxies `/api/\*` to the backend, so no CORS setup is needed.



\### Starting again later



Start Docker Desktop, run `docker start idx-mysql-local`, wait about 20 seconds, then run `npm run dev` in `backend` and in `frontend`.



\### Troubleshooting



\- \*\*"Internal server error" on the listings page:\*\* MySQL isn't running or is still starting. Run `docker start idx-mysql-local` and check `docker logs --tail 5 idx-mysql-local`.

\- \*\*`error during connect ... dockerDesktopLinuxEngine`:\*\* Docker Desktop isn't running.

\- \*\*`rets\_property.sql` is a tiny text file or the import fails:\*\* Git LFS wasn't installed when you cloned. Run `git lfs install`, then `git lfs pull`.

\- \*\*Map says the key is not configured:\*\* set `VITE\_GOOGLE\_MAPS\_API\_KEY` in `frontend/.env` and restart `npm run dev`.



\## Architecture



```

Browser (React, :3000)

&#x20;  |  /api/\*  (Vite dev proxy)

&#x20;  v

Express API (:5000)  -- routes/properties.js

&#x20;  |  mysql2 connection pool

&#x20;  v

MySQL 8 in Docker (:3306)  -- database "rets"

```



```

backend/

&#x20; app.js            Express app, middleware and routes (no listening, so tests can import it)

&#x20; server.js         Starts the app on PORT

&#x20; db.js             MySQL connection pool

&#x20; logger.js         Timestamped stdout logger

&#x20; routes/           properties.js: all /api/properties endpoints

&#x20; sql/indexes.sql   Indexes to create after importing the data

&#x20; \_\_tests\_\_/        Jest + Supertest route tests (database pool mocked)

frontend/src/

&#x20; api/              Functions that call the backend and turn errors into messages

&#x20; components/       Reusable UI: PropertyCard, PropertyFilters, Pagination, gallery, map, ...

&#x20; pages/            One component per route: Listings, PropertyDetail, Favorites

&#x20; hooks/            useFavorites (localStorage-backed favorites)

&#x20; utils/            Pure helpers: photo parsing, formatting, page number generation

```



\## API reference



Base URL: `http://localhost:5000`. All responses are JSON. Errors look like `{ "error": "message" }`.



\### `GET /api/health`



Checks the database connection.



```bash

curl http://localhost:5000/api/health

```

```json

{ "status": "ok", "database": "connected" }

```

Returns `500` with `{ "status": "error", "database": "disconnected" }` when MySQL is unreachable.



\### `GET /api/properties`



Returns a page of properties, filtered and sorted.



| Parameter | Type | Description |

|---|---|---|

| `city` | string | City name, case-insensitive exact match |

| `zipcode` | string | ZIP code, exact match |

| `minPrice`, `maxPrice` | number | Price range (inclusive) |

| `beds` | number | Exact number of bedrooms |

| `baths` | number | Exact number of bathrooms |

| `sortBy` | string | One of `L\_SystemPrice`, `ListingContractDate`, `LM\_Int2\_3`, `L\_Keyword2` |

| `sortOrder` | string | `asc` (default) or `desc` |

| `limit` | integer | 1 to 100, default 20 |

| `offset` | integer | 0 or more, default 0 |



```bash

curl "http://localhost:5000/api/properties?city=Irvine\&minPrice=300000\&beds=4\&sortBy=L\_SystemPrice\&sortOrder=asc\&limit=20\&offset=0"

```

```json

{

&#x20; "total": 228,

&#x20; "limit": 20,

&#x20; "offset": 0,

&#x20; "results": \[

&#x20;   {

&#x20;     "id": 104588,

&#x20;     "L\_ListingID": "1150500969",

&#x20;     "L\_Address": "420 Milpas",

&#x20;     "L\_City": "Irvine",

&#x20;     "L\_Zip": "92602",

&#x20;     "L\_SystemPrice": 750000,

&#x20;     "L\_Keyword2": 4,

&#x20;     "LM\_Dec\_3": "3.0"

&#x20;   }

&#x20; ]

}

```

(Each result has all 126 columns; only a few are shown.) `total` is the count across all pages.



Errors: `400` for invalid input, for example `{ "error": "minPrice must be a number" }`, `{ "error": "limit must be an integer between 1 and 100" }` or `{ "error": "sortBy must be one of: L\_SystemPrice, ListingContractDate, LM\_Int2\_3, L\_Keyword2" }`.



\### `GET /api/properties/:id`



Returns one property by its `L\_ListingID`.



```bash

curl http://localhost:5000/api/properties/1118422731

```

```json

{

&#x20; "id": 53,

&#x20; "L\_ListingID": "1118422731",

&#x20; "L\_Address": "1461 Laurel Way",

&#x20; "L\_City": "Beverly Hills",

&#x20; "L\_State": "CA",

&#x20; "L\_Zip": "90210"

}

```

(All columns are returned; a few are shown.)



\- `400` if the ID is malformed (only letters, digits, `-` and `\_`, up to 50 characters): `{ "error": "Invalid listing ID format" }`

\- `404` if no property matches: `{ "error": "No property found with listing ID doesnotexist" }`



\### `GET /api/properties/:id/openhouses`



Returns the open houses for a property, ordered by date then start time. An empty array (`\[]`) is a normal result for a property with no open houses.



```bash

curl http://localhost:5000/api/properties/1111179048/openhouses

```

```json

\[

&#x20; {

&#x20;   "id": 8280,

&#x20;   "L\_ListingID": "1111179048",

&#x20;   "OpenHouseDate": "2026-09-19T07:00:00.000Z",

&#x20;   "OH\_StartTime": "13:00:00",

&#x20;   "OH\_EndTime": "16:00:00",

&#x20;   "all\_data": "{\\"OpenHouseRemarks\\":null,\\"OpenHouseDate\\":\\"2026-09-19\\", ... }"

&#x20; }

]

```

`all\_data` is a JSON string. The frontend parses it to read `OpenHouseRemarks`.



Errors: `400` for a malformed ID, `404` if the property does not exist.



\### Status codes



| Code | Meaning in this API |

|---|---|

| 200 | Success (including an empty open houses list) |

| 400 | The client sent something invalid (bad filter, sort or ID) |

| 404 | The listing ID is well-formed but does not exist |

| 500 | Server or database failure |



\## Database schema



The `rets` database has two tables, loaded from the RETS data dumps.



\*\*`rets\_property`\*\* (about 55,000 rows, 126 columns). Key columns:



| Column | Meaning |

|---|---|

| `id` | Primary key |

| `L\_ListingID`, `L\_DisplayId` | Listing identifiers (indexed, not unique) |

| `L\_Address`, `L\_City`, `L\_State`, `L\_Zip` | Location |

| `L\_SystemPrice` | List price |

| `L\_Keyword2` | Bedrooms (non-standard column name) |

| `LM\_Dec\_3` | Bathrooms, returned as a string like `"3.0"` |

| `LM\_Int2\_3` | Square footage (assumed from value ranges; see Known issues) |

| `YearBuilt`, `ListingContractDate` | Year built and date listed |

| `L\_Photos` | JSON string holding the photo URLs |

| `L\_Remarks` | Listing description |

| `LMD\_MP\_Latitude`, `LMD\_MP\_Longitude` | Map coordinates |



\*\*`rets\_openhouse`\*\* (about 13,400 rows, 13 columns):



| Column | Meaning |

|---|---|

| `id` | Primary key |

| `L\_ListingID` | Links to `rets\_property.L\_ListingID` |

| `OpenHouseDate`, `OH\_StartTime`, `OH\_EndTime` | When the open house runs |

| `all\_data` | JSON blob with extra fields, including `OpenHouseRemarks` |



\*\*Relationship:\*\* `rets\_openhouse.L\_ListingID` points at `rets\_property.L\_ListingID`. It is a logical link only: there is no foreign key.



\*\*Indexes added for search\*\* (`backend/sql/indexes.sql`): price; beds+baths; city+price; city+beds+baths+price; date listed; square footage. See `PERFORMANCE.md` for the EXPLAIN analysis.



\## Testing



```powershell

cd backend

npm test        # Jest + Supertest, database pool mocked, coverage printed



cd ../frontend

npm test        # Vitest + Testing Library, coverage printed

npm run lint

```



Both suites enforce at least 70% statement and line coverage on the critical files: the backend routes, and the frontend filters, pagination, property card, error boundary, hooks, utilities and API client.



\## Known issues and future improvements



\- Beds and baths filters match the exact value; there is no "3+" option.

\- The beds, baths and square footage column mappings (`L\_Keyword2`, `LM\_Dec\_3`, `LM\_Int2\_3`) were found by comparing values to listing text. The square footage mapping has not been fully verified.

\- Open houses exist for about 1,300 listings that have no matching row in `rets\_property`, so their detail endpoints return 404.

\- `OpenHouseDate` is returned as a UTC timestamp, so it can display a day early in some timezones. The frontend reads the plain date from `all\_data` instead.

\- `idx\_city` and `idx\_zip` (from an earlier iteration) duplicate the dump's `idx\_L\_City` and `idx\_L\_Zip` and could be dropped.

\- Creating indexes needs `SET sql\_mode = ''` because of a zero-date default on one column.

\- Favorites live in localStorage, so they are per browser and do not sync across devices.

\- CORS is open to every origin and there is no authentication or rate limiting. Restrict both before deploying.

\- The Google Maps key ships in the frontend bundle. Restrict it by referrer in Google Cloud.

\- Tests for the photo carousel, gallery, map and open houses components are not written yet.

\- Ideas: a price range slider, saved searches, natural language search, a map view of results, and deployment.

