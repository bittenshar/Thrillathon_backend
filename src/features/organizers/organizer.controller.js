const Organizer = require('./organizer.model');
const AppError = require('../../shared/utils/appError');
const catchAsync = require('../../shared/utils/catchAsync');

// ✅ No more AWS / DynamoDB here.
// We assume Organizer is a Mongoose model.

// GET /api/organizers
exports.getAllOrganizers = catchAsync(async (req, res, next) => {
  try {
    // MongoDB: fetch all organizers
    const organizers = await Organizer.find().lean();

    res.status(200).json({
      status: 'success',
      results: organizers.length,
      data: {
        organizers
      }
    });
  } catch (error) {
    console.error('Error fetching organizers:', error);
    return next(new AppError('Error fetching organizers', 500));
  }
});

// GET /api/organizers/:id
exports.getOrganizer = catchAsync(async (req, res, next) => {
  // Using Mongoose by ID (Mongo _id)
  const organizer = await Organizer.findById(req.params.id);

  if (!organizer) {
    return next(new AppError('No organizer found with that ID', 404));
  }

  res.status(200).json({
    status: 'success',
    data: {
      organizer
    }
  });
});

// POST /api/organizers
exports.createOrganizer = catchAsync(async (req, res, next) => {
  const newOrganizer = await Organizer.create(req.body);

  res.status(201).json({
    status: 'success',
    data: {
      organizer: newOrganizer
    }
  });
});

// PATCH /api/organizers/:id
exports.updateOrganizer = catchAsync(async (req, res, next) => {
  const organizer = await Organizer.findByIdAndUpdate(req.params.id, req.body, {
    new: true,
    runValidators: true
  });

  if (!organizer) {
    return next(new AppError('No organizer found with that ID', 404));
  }

  res.status(200).json({
    status: 'success',
    data: {
      organizer
    }
  });
});

// DELETE /api/organizers/:id
exports.deleteOrganizer = catchAsync(async (req, res, next) => {
  const organizer = await Organizer.findByIdAndDelete(req.params.id);

  if (!organizer) {
    return next(new AppError('No organizer found with that ID', 404));
  }

  res.status(204).json({
    status: 'success',
    data: null
  });
});
/*. If your Organizer has a custom organizerId field instead of 
using _id, I can adjust findById / findByIdAndUpdate / findByIdAndDelete to use { organizerId: req.params.id } instead.*/