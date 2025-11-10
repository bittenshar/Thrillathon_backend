const express = require('express');
const feedbackController = require('./feedback.controller');
const authMiddleware = require('../auth/auth.middleware');

const router = express.Router();

// Protect all feedback routes (user must be logged in)
router.use(authMiddleware.protect);

router
  .route('/')
  .get(feedbackController.getAllFeedback)  // GET /api/feedback
  .post(feedbackController.createFeedback); // POST /api/feedback

router
  .route('/:id')
  .get(feedbackController.getFeedback)      // GET /api/feedback/:id
  .patch(feedbackController.updateFeedback); // PATCH /api/feedback/:id

// Mark feedback as reviewed
router.patch('/:id/review', feedbackController.markAsReviewed);

module.exports = router;
