const catchAsync = require('../../shared/utils/catchAsync');
const AppError = require('../../shared/utils/appError');
const Feedback = require('./feedback.model');
const User = require('../auth/auth.model');   // still imported in case you use later
const Event = require('../events/event.model'); // same

// 🔁 No more AWS / Dynamo init. Feedback is assumed to be a Mongoose model now.

// GET /api/feedback
exports.getAllFeedback = catchAsync(async (req, res, next) => {
  // Fetch all feedback documents from MongoDB
  const feedback = await Feedback.find().lean();

  res.status(200).json({
    status: 'success',
    results: feedback.length,
    data: {
      feedback
    }
  });
});

// GET /api/feedback/:id
exports.getFeedback = catchAsync(async (req, res, next) => {
  const { id } = req.params;

  // If your schema uses a custom feedbackId field (Dynamo-style):
  const feedback = await Feedback.findOne({ feedbackId: id }).lean();

  // If instead you used Mongo's _id directly, swap to:
  // const feedback = await Feedback.findById(id).lean();

  if (!feedback) {
    return next(new AppError('No feedback found with that ID', 404));
  }

  res.status(200).json({
    status: 'success',
    data: {
      feedback
    }
  });
});

// POST /api/feedback
exports.createFeedback = catchAsync(async (req, res, next) => {
  // Get user ID from authenticated token - will be available if authMiddleware.protect was used
  if (!req.user || !req.user.userId) {
    return next(
      new AppError('Authentication required. User ID not found in token.', 401)
    );
  }

  const userId = req.user.userId;

  // Handle both message and comment fields, and make category and subject optional
  const {
    eventId,
    rating,
    category: providedCategory,
    subject: providedSubject,
    message: providedMessage,
    comment
  } = req.body;

  const message = providedMessage || comment;
  const category = providedCategory || 'event';
  const subject = providedSubject || 'Event Feedback';

  console.log('Creating feedback with user from token:', userId);

  // Validate event ID is provided
  if (!eventId) {
    return next(new AppError('Event ID is required.', 400));
  }

  // Validate rating
  if (!rating || rating < 1 || rating > 5) {
    return next(
      new AppError('Rating is required and must be between 1 and 5.', 400)
    );
  }

  // Validate category
  if (!['app', 'event', 'support', 'other'].includes(category)) {
    return next(
      new AppError(
        'Feedback category must be one of: app, event, support, other',
        400
      )
    );
  }

  // Message is required
  if (!message || message.trim().length < 3) {
    return next(
      new AppError(
        'Feedback message/comment is required and must be at least 3 characters long.',
        400
      )
    );
  }

  // Check if user has already submitted feedback for this event and category
  try {
    // Previously: Feedback.getByUser(userId) on Dynamo.
    // Now: Mongo query.
    const userFeedbacks = await Feedback.find({ userId }).lean();

    if (Array.isArray(userFeedbacks) && userFeedbacks.length > 0) {
      const existingEventFeedback = userFeedbacks.find(
        (fb) => fb.eventId === eventId && fb.category === category
      );

      if (existingEventFeedback) {
        return next(
          new AppError(
            `You have already submitted ${category} feedback for this event.`,
            400
          )
        );
      }
    }
  } catch (error) {
    console.log('Error checking for existing feedback:', error);
    // Continue even if there's an error checking existing feedback
  }

  // Create new feedback entry
  const feedbackData = {
    userId,
    eventId,
    rating,
    category,
    subject: subject ? subject.trim() : 'Event Feedback',
    message: message.trim(),
    status: 'new'
  };

  // Create feedback record in MongoDB
  const feedbackDoc = await Feedback.create(feedbackData);
  const feedback =
    typeof feedbackDoc.toObject === 'function'
      ? feedbackDoc.toObject()
      : feedbackDoc;

  res.status(201).json({
    status: 'success',
    message: 'Feedback created successfully',
    data: {
      feedback
    }
  });
});

// PATCH /api/feedback/:id
exports.updateFeedback = catchAsync(async (req, res, next) => {
  const { id } = req.params;

  // Verify feedback exists first
  const existingFeedback = await Feedback.findOne({ feedbackId: id }).lean();
  // If using _id instead:
  // const existingFeedback = await Feedback.findById(id).lean();

  if (!existingFeedback) {
    return next(new AppError('No feedback found with that ID', 404));
  }

  // Update the feedback
  const updatedDoc = await Feedback.findOneAndUpdate(
    { feedbackId: id }, // or { _id: id } if you use Mongo IDs
    req.body,
    { new: true }
  );

  const feedback =
    typeof updatedDoc.toObject === 'function'
      ? updatedDoc.toObject()
      : updatedDoc;

  res.status(200).json({
    status: 'success',
    data: {
      feedback
    }
  });
});

// PATCH /api/feedback/:id/review
exports.markAsReviewed = catchAsync(async (req, res, next) => {
  const { id } = req.params;

  // Verify feedback exists first
  const existingFeedback = await Feedback.findOne({ feedbackId: id }).lean();
  // Or: const existingFeedback = await Feedback.findById(id).lean();

  if (!existingFeedback) {
    return next(new AppError('No feedback found with that ID', 404));
  }

  // Update the feedback status
  const updatedDoc = await Feedback.findOneAndUpdate(
    { feedbackId: id }, // or { _id: id }
    { status: 'reviewed' },
    { new: true }
  );

  const feedback =
    typeof updatedDoc.toObject === 'function'
      ? updatedDoc.toObject()
      : updatedDoc;

  res.status(200).json({
    status: 'success',
    data: {
      feedback
    }
  });
});


/*


If your Feedback schema uses _id as the external ID instead of feedbackId, just change the lines with:
{ feedbackId: id }
to:
{ _id: id }
in getFeedback, updateFeedback, and markAsReviewed. Everything else can stay the same.*/
