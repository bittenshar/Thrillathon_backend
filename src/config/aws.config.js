const AWS = require('aws-sdk');

const initializeAWS = () => {
    try {
        // Configure AWS credentials and region
        AWS.config.update({
            accessKeyId: process.env.AWS_ACCESS_KEY_ID,
            secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
            region: process.env.AWS_REGION || 'us-east-1'
        });

        // Initialize AWS services you need
        const s3 = new AWS.S3();
        const dynamoDB = new AWS.DynamoDB();
        const documentClient = new AWS.DynamoDB.DocumentClient();

        console.log('AWS SDK v3 initialized successfully');
        console.log('[INFO] S3 client initialized successfully');

        return {
            s3,
            dynamoDB,
            documentClient
        };
    } catch (error) {
        console.error('❌ AWS initialization failed:', error.message);
        throw error;
    }
};

module.exports = {
    initializeAWS
};