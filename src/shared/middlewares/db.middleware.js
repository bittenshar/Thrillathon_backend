const { initializeDatabase } = require('../../config/db');

/**
 * Middleware to attach database context (MongoDB or DynamoDB) to the request object
 */
const attachDBMiddleware = async (req, res, next) => {
    try {
        if (req.db && req.db.provider) {
            return next();
        }

        const dbContext = await initializeDatabase();

        if (!req.db) {
            req.db = {};
        }

        req.db.provider = dbContext.provider;

        if (dbContext.provider === 'mongodb') {
            req.db.connection = dbContext.connection;
        } else {
            req.db.dynamoDB = dbContext.dynamoDB;
            req.db.documentClient = dbContext.documentClient;
        }

        next();
    } catch (error) {
        console.error('❌ Failed to attach DB middleware:'.red, error.message);
        res.status(500).json({
            success: false,
            error: 'Database connection failed'
        });
    }
};

module.exports = {
    attachDBMiddleware
};
