# Database Switch Guide

This project now exposes both AWS DynamoDB and MongoDB connection helpers via `src/config/db.js`. Use this note as a quick reference when migrating features.

## Selecting the provider

- Set `DB_PROVIDER=mongodb` (or `DB_CLIENT=mongodb`) in your environment to opt into MongoDB.
- Leaving the variable unset keeps the existing DynamoDB behaviour. All Dynamo helpers continue to work so you can migrate feature-by-feature.

## MongoDB configuration

- Required env var: `MONGO_URI` (`mongodb+srv://user:pass@cluster/db` or similar).
- Optional: `MONGO_MAX_POOL` to override the default single connection that works well on Vercel serverless.
- The connector uses `mongoose` with `strictQuery` and `bufferCommands` disabled plus conservative timeouts for serverless environments. Connection status logs are emitted once per cold start.

## What the helpers return

- `connectMongoDB()` → resolved `mongoose.connection` instance.
- `initializeDatabase()` → `{ provider: 'mongodb', connection }` when Mongo is selected, otherwise `{ provider: 'dynamodb', dynamoDB, documentClient }`.
- Legacy exports (`initializeDynamoDB`, `getDynamoDB`, `getDocumentClient`) are untouched so existing DynamoDB codepaths stay stable.

## Migrating features

1. Set `DB_PROVIDER=mongodb` locally and verify `connectMongoDB()` succeeds before changing any feature modules.
2. Introduce Mongoose models for each entity (e.g. `src/features/users/user.mongoose.js`) while the old DynamoDB models still exist.
3. Update individual controllers/services to import the new models. Once a route no longer relies on DynamoDB, you can remove its Dynamo helpers.
4. When the entire API uses MongoDB, remove the DynamoDB credentials/env vars.

Keep migrations incremental: both providers co-exist so you can move one module at a time without breaking existing routes.
