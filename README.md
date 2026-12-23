# Satellite Telemetry Dashboard

A NestJS API and a React dashboard for viewing, filtering, adding and deleting satellite telemetry.

## Run it

With Docker:

```bash
docker compose up --build
```

Dashboard: http://localhost:8080. API: http://localhost:3000/telemetry. It starts with 30 sample readings.

Without Docker (Node 20.17+):

```bash
npm install
npm run dev:api     # http://localhost:3000
npm run dev:web     # http://localhost:5173, in a second terminal
```

The API starts empty. Set `SEED=true` first if you want the sample readings (PowerShell: `$env:SEED="true"`).

## Test it

```bash
npm test
```

This runs the validation, API and dashboard tests. The API's unit tests sit next to the code they cover; its end-to-end tests are in `backend/test`.

## API

| Method | Path | Success | Errors |
| --- | --- | --- | --- |
| GET | `/telemetry` | 200 | 400 |
| GET | `/telemetry/:id` | 200 | 404 |
| POST | `/telemetry` | 201 | 400, 409, 413, 415 |
| DELETE | `/telemetry/:id` | 204 | 404 |

`GET /telemetry` accepts `satelliteId`, `status`, `page`, `limit` (default 50, max 200), `sortBy` (`timestamp`, `altitude` or `velocity`) and `order` (`asc` or `desc`).

In bash:

```bash
curl -X POST http://localhost:3000/telemetry -H "Content-Type: application/json" \
  -d '{"satelliteId":"ISS","timestamp":"2026-12-22T14:03:22Z","altitude":418.2,"velocity":7.66,"status":"healthy"}'

curl "http://localhost:3000/telemetry?satelliteId=iss&status=healthy&limit=10"
```

Errors always look like this:

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Invalid request body", "details": [{ "field": "altitude", "message": "Altitude must be greater than 0" }] } }
```

## Approach

`shared/` holds the validation rules (zod). The API and the form both use them, so they can't drift apart.

- **Storage:** in-memory SQLite. I get filtering, sorting, paging and constraints from SQL instead of writing them by hand. All SQL is in `telemetry.repository.ts`. Moving to Postgres would mean replacing that class and making the service methods async, since this driver is synchronous.
- **Duplicates:** the same satellite and timestamp twice is almost certainly a retransmit, so it returns 409. A unique key in the database enforces it. One test sends 20 identical requests at once and checks that only one is stored.
- **Pagination:** page numbers rather than cursors, because the table needs them and sorts on several columns. The downside is that rows can shift if new readings arrive while you're paging.
- **Dashboard state:** `useReducer`, since loading, data and errors change together. Changing a filter cancels the previous request.

Three things go beyond the spec's wording:

- `GET /telemetry` is always paginated and returns `{ data, pagination }`, not a bare array.
- Unknown query parameters return 400. Otherwise a typo like `?satelliteID=ISS` would return every satellite.
- Duplicate readings return 409.

## Assumptions

- Altitude is in km and velocity in km/s.
- Timestamps follow RFC 3339, the common form of ISO 8601: full date and time, with seconds and a timezone. They're stored and shown in UTC, to the millisecond (extra digits are cut, not rounded), so two readings from one satellite in the same millisecond count as duplicates.
- Status is `healthy`, `warning` or `critical`.
- Satellite IDs match in any letter case.
- Timestamps in the future are accepted; there's no clock check.
- Numbers must be real JSON numbers, so `"400"` is rejected.
- Readings can't be edited, only deleted and added again.
- Data is lost when the API restarts.

## What I'd do next

For production, in this order: a persistent database, authentication (especially for deletes), an audit trail, metrics and CI. For high-volume telemetry I'd add batch ingest, cursor pagination and a time-series database.
