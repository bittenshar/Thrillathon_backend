const catchAsync = require('../../shared/utils/catchAsync');
const AppError = require('../../shared/utils/appError');
const User = require('./user.model');
const { rekognition } = require('../../config/aws-robust');

// GET /api/users  (admin only)
exports.getAllUsers = catchAsync(async (req, res, next) => {
  // HARD SECURITY CHECK - Check for authorization header
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      status: 'fail',
      message: 'Authentication token required. Please provide a valid Bearer token.'
    });
  }

  // Check if the user has admin privileges
  if (
    !req.user ||
    !req.user.role ||
    !['admin', 'superadmin'].includes(req.user.role)
  ) {
    return res.status(403).json({
      status: 'fail',
      message:
        'You do not have permission to perform this action. Admin privileges required.'
    });
  }

  // Log the admin access with headers info for debugging
  console.log(
    `Admin ${req.user?.userId || 'unknown'} accessed all users list at ${new Date().toISOString()}`
  );
  console.log(
    'Authorization header:',
    req.headers.authorization ? 'Exists' : 'Missing'
  );

  // MongoDB: fetch all users, exclude password
  const users = await User.find().select('-password');

  res.status(200).json({
    status: 'success',
    results: users.length,
    data: {
      users
    }
  });
});

// GET /api/users/:id
exports.getUser = catchAsync(async (req, res, next) => {
  // We treat :id as userId (your logical ID)
  const user = await User.findOne({ userId: req.params.id }).select('-password');

  if (!user) {
    return next(new AppError('No user found with that ID', 404));
  }

  res.status(200).json({
    status: 'success',
    data: {
      user
    }
  });
});

// PATCH /api/users/:id
exports.updateUser = catchAsync(async (req, res, next) => {
  // First check if user exists (by userId)
  const existingUser = await User.findOne({ userId: req.params.id });

  if (!existingUser) {
    return next(new AppError('No user found with that ID', 404));
  }

  // Update the user (by userId), exclude password in returned doc
  const user = await User.findOneAndUpdate(
    { userId: req.params.id },
    req.body,
    {
      new: true,
      runValidators: true
    }
  ).select('-password');

  if (!user) {
    return next(new AppError('No user found with that ID', 404));
  }

  // If verificationStatus changed to verified, trigger pending ticket issuance
  if (req.body.verificationStatus === 'verified') {
    try {
      const { issuePendingTicketsForUser } = require('../tickets/ticket.service');
      await issuePendingTicketsForUser(user.userId || req.params.id);
    } catch (error) {
      console.error(
        `Failed to issue pending tickets after verification for user ${req.params.id}:`,
        error
      );
    }
  }

  res.status(200).json({
    status: 'success',
    data: {
      user
    }
  });
});

// DELETE /api/users/:id
exports.deleteUser = catchAsync(async (req, res, next) => {
  // Find and delete based on userId
  const user = await User.findOneAndDelete({ userId: req.params.id });

  if (!user) {
    return next(new AppError('No user found with that ID', 404));
  }

  res.status(204).json({
    status: 'success',
    data: null
  });
});

// POST /api/users/verify-face
exports.verifyUserFace = catchAsync(async (req, res, next) => {
  const { userId, uploadedPhoto, aadhaarPhoto } = req.body;

  // First check if user exists (by userId)
  const user = await User.findOne({ userId });

  if (!user) {
    return next(new AppError('No user found with that ID', 404));
  }

  const params = {
    SourceImage: {
      S3Object: {
        Bucket: process.env.AWS_S3_BUCKET,
        Name: uploadedPhoto
      }
    },
    TargetImage: {
      S3Object: {
        Bucket: process.env.AWS_S3_BUCKET,
        Name: aadhaarPhoto
      }
    },
    SimilarityThreshold: 90
  };

  try {
    const data = await rekognition.compareFaces(params).promise();

    if (data.FaceMatches && data.FaceMatches.length > 0) {
      const similarity = data.FaceMatches[0].Similarity;

      if (similarity >= 90) {
        const faceId = data.FaceMatches[0].Face.FaceId;

        // Update verification status in Mongo
        const updatedUser = await User.findOneAndUpdate(
          { userId },
          {
            verificationStatus: 'verified',
            faceId
          },
          {
            new: true,
            runValidators: true
          }
        ).select('-password');

        if (!updatedUser) {
          return next(new AppError('Failed to update user verification status', 500));
        }

        return res.status(200).json({
          status: 'success',
          data: {
            user: updatedUser,
            similarity
          }
        });
      }
    }

    res.status(200).json({
      status: 'fail',
      message: 'Faces do not match',
      data: {
        similarity: data.FaceMatches && data.FaceMatches.length
          ? data.FaceMatches[0].Similarity
          : 0
      }
    });
  } catch (err) {
    return next(new AppError('Error verifying face: ' + err.message, 500));
  }
});

// GET /api/users/me (profile)
exports.getMyProfile = catchAsync(async (req, res, next) => {
  // req.user.userId comes from JWT payload
  const user = await User.findOne({ userId: req.user.userId }).select('-password');

  if (!user) {
    return next(new AppError('User not found', 404));
  }

  res.status(200).json({
    status: 'success',
    data: {
      user,
      yourPermissions: user.permissions || [],
      yourRole: user.role
    }
  });
});
