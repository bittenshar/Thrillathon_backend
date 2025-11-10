// user.model.js (DynamoDB face-image helper)
const AWS = require('aws-sdk');
const dynamodb = new AWS.DynamoDB.DocumentClient();

const TABLE_NAME = process.env.USERS_TABLE || 'Users';

class UserModel {
  static async getFaceImage(userId) {
    try {
      const params = {
        TableName: TABLE_NAME,
        Key: {
          userId: userId
        },
        ProjectionExpression: 'faceImage'
      };

      const result = await dynamodb.get(params).promise();
      return result.Item ? result.Item.faceImage : null;
    } catch (error) {
      console.error('Error fetching face image:', error);
      throw error;
    }
  }

  static async updateFaceImage(userId, faceImage) {
    try {
      const params = {
        TableName: TABLE_NAME,
        Key: {
          userId: userId
        },
        UpdateExpression: 'set faceImage = :faceImage',
        ExpressionAttributeValues: {
          ':faceImage': faceImage
        },
        ReturnValues: 'UPDATED_NEW'
      };

      await dynamodb.update(params).promise();
      return true;
    } catch (error) {
      console.error('Error updating face image:', error);
      throw error;
    }
  }

  static async removeFaceImage(userId) {
    try {
      const params = {
        TableName: TABLE_NAME,
        Key: {
          userId: userId
        },
        UpdateExpression: 'remove faceImage',
        ReturnValues: 'UPDATED_NEW'
      };

      await dynamodb.update(params).promise();
      return true;
    } catch (error) {
      console.error('Error removing face image:', error);
      throw error;
    }
  }
}

module.exports = UserModel;