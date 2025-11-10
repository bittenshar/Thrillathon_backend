// middleware/auth.middleware.js

const authController = require('./auth.controller');
const AppError = require('../../shared/utils/appError');

// Re-export protect / restrictTo from authController (which now uses MongoDB internally)
exports.protect = authController.protect;
exports.restrictTo = authController.restrictTo;

// Check if current user has a specific permission
exports.checkPermissions = (requiredPermission) => {
  return (req, _res, next) => {
    // Admin role bypasses permission checks
    if (req.user.role === 'admin') return next();

    if (
      !req.user.permissions ||
      !req.user.permissions.includes(requiredPermission)
    ) {
      return next(
        new AppError(
          'You do not have permission to perform this action',
          403
        )
      );
    }

    next();
  };
};

// Extra guard for admin-only routes
exports.verifyAdminToken = (req, res, next) => {
  // Ensure user is attached by protect middleware
  if (!req.user) {
    return next(
      new AppError(
        'You are not logged in! Please log in to get access.',
        401
      )
    );
  }

  // Check admin / superadmin role
  if (!req.user.role || !['admin', 'superadmin'].includes(req.user.role)) {
    return next(
      new AppError('This route is restricted to admin users only.', 403)
    );
  }

  // Log admin access for audit
  console.log(
    `Admin ${req.user.userId} accessed route ${
      req.originalUrl
    } at ${new Date().toISOString()}`
  );

  next();
};
