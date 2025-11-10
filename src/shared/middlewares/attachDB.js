const { initializeDatabase } = require('../../config/db');

const attachDBMiddleware = async (req, res, next) => {
    try {
        if (!req.db || !req.db.provider) {
            const dbContext = await initializeDatabase();

            req.db = {
                provider: dbContext.provider
            };

            if (dbContext.provider === 'mongodb') {
                req.db.connection = dbContext.connection;
            } else {
                req.db.dynamoDB = dbContext.dynamoDB;
                req.db.documentClient = dbContext.documentClient;
            }
        }
        next();
    } catch (error) {
        console.error('❌ Database connection error:', error);
        res.status(500).json({
            success: false,
            message: 'Database connection error',
            details: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

module.exports = { attachDBMiddleware };
