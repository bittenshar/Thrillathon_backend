// controllers/auth.controller.js

const catchAsync = require('../../shared/utils/catchAsync');
const AppError = require('../../shared/utils/appError');
const UserModel = require('../users/user.model');        // still used for Dynamo face-image helper
const User = require('../auth/auth.model');              // Mongoose User model (MongoDB)
const authService = require('./auth.service');
const { createSendToken } = require('./auth.service');

exports.signup = catchAsync(async (req, res, next) => {
  const { user: newUser, meta } = await authService.signup(req.body);
  const extra = meta ? { signupMeta: meta } : {};
  await createSendToken(newUser, 201, res, extra);
});

exports.requestSignupOtp = catchAsync(async (req, res, next) => {
  const { phone, username, fullName } = req.body;
  const result = await authService.requestSignupOtp({
    phone,
    username,
    fullName
  });
  res.status(200).json({
    status: 'success',
    message: result.message
  });
});

exports.verifySignupOtp = catchAsync(async (req, res, next) => {
  const { phone, otp, username, fullName } = req.body;
  const user = await authService.verifySignupOtp({
    phone,
    code: otp,
    username,
    fullName
  });
  await createSendToken(user, 201, res);
});

exports.login = catchAsync(async (req, res, next) => {
  const { email, username, password } = req.body;
  const identifier = email || username;
  const user = await authService.login(identifier, password);
  await createSendToken(user, 200, res);
});

exports.adminLogin = catchAsync(async (req, res, next) => {
  const { email, username, password } = req.body;
  const identifier = email || username;
  const user = await authService.login(identifier, password, true);
  await createSendToken(user, 200, res);
});

exports.googleLogin = catchAsync(async (req, res, next) => {
  const { idToken, sendPromotionalEmail } = req.body;
  const { user, promotionalEmailSent, isNewUser } =
    await authService.googleLogin({
      idToken,
      sendPromotionalEmail
    });

  const statusCode = isNewUser ? 201 : 200;
  await createSendToken(user, statusCode, res, {
    promotionalEmailSent,
    isNewUser
  });
});

exports.requestPhoneLoginOtp = catchAsync(async (req, res, next) => {
  const { phone } = req.body;
  const result = await authService.requestPhoneLoginOtp({ phone });
  res.status(200).json({
    status: 'success',
    message: result.message
  });
});

exports.verifyPhoneLoginOtp = catchAsync(async (req, res, next) => {
  const { phone, otp } = req.body;
  const user = await authService.verifyPhoneLoginOtp({
    phone,
    code: otp
  });
  await createSendToken(user, 200, res);
});

exports.protect = authService.protect;
exports.restrictTo = authService.restrictTo;
exports.forgotPassword = authService.forgotPassword;
exports.resetPassword = authService.resetPassword;
exports.updatePassword = authService.updatePassword;

// Simple validation endpoint to check if token is valid
exports.validateToken = catchAsync(async (req, res, next) => {
  // If we got here, protect middleware allowed access -> token is valid
  res.status(200).json({
    status: 'success',
    message: 'Token is valid',
    data: {
      user: {
        userId: req.user.userId,
        email: req.user.email,
        role: req.user.role
      }
    }
  });
});

// ✅ Check Face ID
// - User details from MongoDB (User / Mongoose)
// - Face image presence from DynamoDB via UserModel.hasFaceImageForUser
exports.checkFaceId = catchAsync(async (req, res, next) => {
  try {
    const userId = req.params.userId || req.query.userId || req.body.userId;

    if (!userId) {
      return next(new AppError('User ID is required', 400));
    }

    // 1️⃣ Get user from MongoDB (Mongoose)
    const userDoc = await User.findOne({ userId }).select(
      'userId fullName email verificationStatus'
    );

    if (!userDoc) {
      return next(new AppError(`No user found with ID: ${userId}`, 404));
    }

    // 2️⃣ Check face-image data from DynamoDB
    //    UserModel.hasFaceImageForUser should internally talk to DynamoDB's faceimage table
    const hasFaceImage = await UserModel.hasFaceImageForUser(userId);

    if (!hasFaceImage) {
      return res.status(200).json({
        status: 'success',
        message: 'User has no face image data to remove',
        data: {
          user: {
            userId: userDoc.userId,
            fullName: userDoc.fullName,
            email: userDoc.email,
            hasFaceImage: false,
            verificationStatus: userDoc.verificationStatus
          }
        }
      });
    }

    // 3️⃣ Log the action for audit purposes
    console.log(
      `Admin ${
        req.user?.userId || 'unknown'
      } checked face data for user ${userId} at ${new Date().toISOString()}`
    );

    res.status(200).json({
      status: 'success',
      message:
        'User has face image data that requires manual removal from faceimage table',
      data: {
        user: {
          userId: userDoc.userId,
          fullName: userDoc.fullName,
          email: userDoc.email,
          hasFaceImage: true,
          verificationStatus: userDoc.verificationStatus
        }
      }
    });
  } catch (error) {
    console.error(`Error checking face data: ${error.message}`);
    return next(new AppError('Failed to check face data', 500));
  }
});
