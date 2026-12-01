# Security Specification — Pau Brasil Brejo · Programa 5S

## 1. Data Invariants

1. **No Anonymous Shadow Fields**: Documents in `submissions` and `plates` MUST contain only the exact whitelisted schema fields (`hasAll` + `hasOnly`).
2. **Strict ID Validation**: Every document ID (`submissionId`, `plateId`) MUST match `^[a-zA-Z0-9_\-]+$` and be between 1 and 128 characters.
3. **Plate Format Integrity**: Every `placa` field MUST be a string of length 7–10 matching `^[A-Z0-9\-]{7,10}$`. On `plates/{plateId}`, `data.placa == plateId`.
4. **Driver Name & Score Bounds**: `nome` MUST be a string of length 2–100. `exteriorCount` and `interiorCount` MUST be integers in `0..1` with `exteriorCount + interiorCount >= 1`.
5. **Server Timestamp Integrity**: `createdAt` MUST equal `request.time` (`serverTimestamp()`) on creation.
6. **Immutability**: Both `submissions` and `plates` forbid client `update` operations (`allow update: if false;`).
7. **Bounded Queries**: All `list` queries MUST specify an explicit limit (`request.query.limit != null && request.query.limit <= 500` for `submissions`, `<= 200` for `plates`).
8. **Global Default Deny**: Unmatched paths (`/{document=**}`) deny all reads and writes.

## 2. Adversarial Payloads ("Dirty Dozen")

1. **Shadow field on submission create**: `{ placa: "NPR2601", nome: "ADELSON", exteriorCount: 1, interiorCount: 1, createdAt: "<serverTimestamp>", isAdmin: true }` -> `PERMISSION_DENIED` (`hasOnly` check).
2. **Invalid plate format**: `{ placa: "invalid plate!!", nome: "ADELSON", exteriorCount: 1, interiorCount: 1, createdAt: "<serverTimestamp>" }` -> `PERMISSION_DENIED` (regex/length check).
3. **Score inflation (`exteriorCount: 999`)**: `{ placa: "NPR2601", nome: "ADELSON", exteriorCount: 999, interiorCount: 1, createdAt: "<serverTimestamp>" }` -> `PERMISSION_DENIED` (`<= 1` bound).
4. **Zero-photo submission**: `{ placa: "NPR2601", nome: "ADELSON", exteriorCount: 0, interiorCount: 0, createdAt: "<serverTimestamp>" }` -> `PERMISSION_DENIED` (`>= 1` check).
5. **Backdated client timestamp**: `{ placa: "NPR2601", nome: "ADELSON", exteriorCount: 1, interiorCount: 1, createdAt: "2020-01-01T00:00:00Z" }` -> `PERMISSION_DENIED` (`== request.time`).
6. **Float count injection (`exteriorCount: 1.5`)**: `{ placa: "NPR2601", nome: "ADELSON", exteriorCount: 1.5, interiorCount: 1, createdAt: "<serverTimestamp>" }` -> `PERMISSION_DENIED` (`is int`).
7. **1MB string poisoning in `nome`**: `{ placa: "NPR2601", nome: "A".repeat(10000), exteriorCount: 1, interiorCount: 1, createdAt: "<serverTimestamp>" }` -> `PERMISSION_DENIED` (`size() <= 100`).
8. **Oversized document ID poisoning**: `/submissions/${"x".repeat(200)}` -> `PERMISSION_DENIED` (`isValidId`).
9. **Mutation / tampering via update**: `updateDoc(doc(db, "submissions", id), { exteriorCount: 5 })` -> `PERMISSION_DENIED` (`allow update: if false`).
10. **Mismatched plate ID on `plates`**: `setDoc(doc(db, "plates", "ABC1234"), { placa: "NPR2601", createdAt: "<serverTimestamp>" })` -> `PERMISSION_DENIED` (`data.placa == plateId`).
11. **Unbounded list query scraping**: `getDocs(collection(db, "submissions"))` (no `limit`) -> `PERMISSION_DENIED` (`request.query.limit != null`).
12. **Arbitrary collection write**: `setDoc(doc(db, "admins", "hacked"), { role: "admin" })` -> `PERMISSION_DENIED` (global catch-all deny).
