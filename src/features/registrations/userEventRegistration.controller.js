const UserEventRegistration = require('./userEventRegistration.model');
const AppError = require('../../shared/utils/appError');
const catchAsync = require('../../shared/utils/catchAsync');
const BusinessRulesService = require('../../shared/services/businessRules.service');
const UserModel = require('../users/user.model');
const EventModel = require('../events/event.model');

const nowIsoString = () => new Date().toISOString();

const hydrateRegistration = async (registration) => {
  if (!registration) {
    return null;
  }

  // If it's a Mongoose document, convert to plain object first
  const reg =
    typeof registration.toObject === 'function'
      ? registration.toObject()
      : registration;

  const [user, event] = await Promise.all([
    reg.userId ? UserModel.getUserById(reg.userId) : null,
    reg.eventId ? EventModel.get(reg.eventId) : null
  ]);

  return {
    ...reg,
    user,
    event
  };
};

const hydrateRegistrations = async (registrations = []) =>
  Promise.all(registrations.map(hydrateRegistration));

// 🔁 No more DynamoDB initTable here. If you still keep an init method on the model,
// you can call it somewhere during app startup, but it's not needed for Mongo.

// GET /api/registrations
exports.getAllRegistrations = catchAsync(async (req, res) => {
  // MongoDB: fetch all registrations
  const registrations = await UserEventRegistration.find().lean();
  const populatedRegistrations = await hydrateRegistrations(registrations);

  res.status(200).json({
    status: 'success',
    results: populatedRegistrations.length,
    data: {
      registrations: populatedRegistrations
    }
  });
});

// GET /api/registrations/:id
exports.getRegistration = catchAsync(async (req, res, next) => {
  // If your model uses Mongo _id, this is correct:
  const registration = await UserEventRegistration.findById(req.params.id);

  // If you have a custom registrationId string field, change to:
  // const registration = await UserEventRegistration.findOne({ registrationId: req.params.id });

  if (!registration) {
    return next(new AppError('No registration found with that ID', 404));
  }

  const populatedRegistration = await hydrateRegistration(registration);

  res.status(200).json({
    status: 'success',
    data: {
      registration: populatedRegistration
    }
  });
});

// POST /api/registrations
exports.createRegistration = catchAsync(async (req, res, next) => {
  const {
    userId,
    eventId,
    user,
    event,
    adminBooked = false,
    adminOverrideReason
  } = req.body;

  const userIdToUse = userId || user;
  const eventIdToUse = eventId || event;

  if (!userIdToUse || !eventIdToUse) {
    return next(new AppError('User ID and Event ID are required', 400));
  }

  await BusinessRulesService.validateRegistrationIntegrity({
    userId: userIdToUse,
    eventId: eventIdToUse
  });

  await BusinessRulesService.validateEventCapacity(eventIdToUse);

  const registrationData = {
    userId: userIdToUse,
    eventId: eventIdToUse,
    registrationDate: nowIsoString(),
    status: 'pending',
    waitingStatus: 'queued',
    faceVerificationStatus: 'pending',
    ticketAvailabilityStatus: 'pending',
    adminBooked,
    adminOverrideReason:
      adminBooked && adminOverrideReason ? adminOverrideReason : null
  };

  const registration = await UserEventRegistration.create(registrationData);
  const populatedRegistration = await hydrateRegistration(registration);

  res.status(201).json({
    status: 'success',
    message: 'Registration created successfully',
    data: {
      registration: populatedRegistration
    }
  });
});

// PATCH /api/registrations/:id
exports.updateRegistration = catchAsync(async (req, res, next) => {
  const updatePayload = { ...req.body };
  delete updatePayload.registrationId;

  const updatedRegistration =
    await UserEventRegistration.findByIdAndUpdate(
      req.params.id,
      updatePayload,
      { new: true }
    );

  if (!updatedRegistration) {
    return next(new AppError('No registration found with that ID', 404));
  }

  const populatedRegistration = await hydrateRegistration(updatedRegistration);

  res.status(200).json({
    status: 'success',
    data: {
      registration: populatedRegistration
    }
  });
});

// DELETE /api/registrations/:id
exports.deleteRegistration = catchAsync(async (req, res, next) => {
  const registration = await UserEventRegistration.findByIdAndDelete(
    req.params.id
  );

  if (!registration) {
    return next(new AppError('No registration found with that ID', 404));
  }

  res.status(204).json({
    status: 'success',
    data: null
  });
});

// POST /api/registrations/:id/check-in
exports.checkInUser = catchAsync(async (req, res, next) => {
  const existingRegistration = await UserEventRegistration.findById(
    req.params.id
  );

  if (!existingRegistration) {
    return next(new AppError('No registration found with that ID', 404));
  }

  BusinessRulesService.validateCheckInEligibility(existingRegistration);

  const updatedRegistration =
    await UserEventRegistration.findByIdAndUpdate(
      req.params.id,
      {
        status: 'verified',
        checkInTime: nowIsoString(),
        waitingStatus: 'complete'
      },
      { new: true }
    );

  const populatedRegistration = await hydrateRegistration(updatedRegistration);

  res.status(200).json({
    status: 'success',
    message: 'User checked in successfully',
    data: {
      registration: populatedRegistration
    }
  });
});

// GET /api/registrations/event/:eventId
exports.getEventRegistrations = catchAsync(async (req, res, next) => {
  try {
    // Previously: UserEventRegistration.getByEvent(eventId) on Dynamo.
    // Now: plain Mongo query (you can keep getByEvent as a static helper if you like)
    const registrations = await UserEventRegistration.find({
      eventId: req.params.eventId
    }).lean();

    const populatedRegistrations = await hydrateRegistrations(registrations);

    res.status(200).json({
      status: 'success',
      results: populatedRegistrations.length,
      data: {
        registrations: populatedRegistrations
      }
    });
  } catch (error) {
    console.error('Error getting event registrations:', error);
    return next(new AppError('Error retrieving registrations', 500));
  }
});

// GET /api/registrations/user/:userId
exports.getUserRegistrations = catchAsync(async (req, res, next) => {
  try {
    // Previously: UserEventRegistration.getByUser(userId)
    const registrations = await UserEventRegistration.find({
      userId: req.params.userId
    }).lean();

    const populatedRegistrations = await hydrateRegistrations(registrations);

    res.status(200).json({
      status: 'success',
      results: populatedRegistrations.length,
      data: {
        registrations: populatedRegistrations
      }
    });
  } catch (error) {
    console.error('Error getting user registrations:', error);
    return next(new AppError('Error retrieving registrations', 500));
  }
});

// POST /api/registrations/:id/face/start
exports.startFaceVerification = catchAsync(async (req, res, next) => {
  const { id } = req.params;

  const registration = await UserEventRegistration.findById(id);

  if (!registration) {
    return next(new AppError('No registration found with that ID', 404));
  }

  BusinessRulesService.validateFaceVerificationAttempt(registration);

  const updatedRegistration =
    await UserEventRegistration.findByIdAndUpdate(
      id,
      {
        faceVerificationStatus: 'processing',
        waitingStatus: 'processing',
        lastVerificationAttempt: nowIsoString(),
        $inc: { verificationAttempts: 1 }
      },
      { new: true }
    );

  const populatedRegistration = await hydrateRegistration(updatedRegistration);

  res.status(200).json({
    status: 'success',
    message: 'Face verification started',
    data: {
      registration: populatedRegistration
    }
  });
});

// POST /api/registrations/:id/face/complete
exports.completeFaceVerification = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const { success, ticketAvailable = false } = req.body;

  const registration = await UserEventRegistration.findById(id);

  if (!registration) {
    return next(new AppError('No registration found with that ID', 404));
  }

  const updateData = {
    faceVerificationStatus: success ? 'success' : 'failed',
    ticketAvailabilityStatus:
      success && ticketAvailable ? 'available' : 'unavailable',
    waitingStatus: success ? 'complete' : 'queued'
  };

  if (success && ticketAvailable) {
    updateData.ticketIssued = true;
    updateData.ticketIssuedDate = nowIsoString();
    updateData.status = 'verified';
  }

  const updatedRegistration =
    await UserEventRegistration.findByIdAndUpdate(id, updateData, {
      new: true
    });

  const populatedRegistration = await hydrateRegistration(updatedRegistration);

  res.status(200).json({
    status: 'success',
    message: `Face verification ${
      success ? 'completed successfully' : 'failed'
    }`,
    data: {
      registration: populatedRegistration
    }
  });
});

// POST /api/registrations/:id/issue-ticket
exports.issueTicket = catchAsync(async (req, res, next) => {
  const { id } = req.params;

  const registration = await UserEventRegistration.findById(id);

  if (!registration) {
    return next(new AppError('No registration found with that ID', 404));
  }

  BusinessRulesService.validateTicketIssuanceRules(registration);

  // If you have a custom static (e.g., UserEventRegistration.issueTicket),
  // it should now use Mongo under the hood.
  const updatedRegistration = await UserEventRegistration.issueTicket(id);
  const populatedRegistration = await hydrateRegistration(updatedRegistration);

  res.status(200).json({
    status: 'success',
    message: 'Ticket issued successfully',
    data: {
      registration: populatedRegistration
    }
  });
});

// POST /api/registrations/:id/admin-override
exports.adminOverride = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const { overrideReason, issueTicket = false } = req.body;

  if (!overrideReason) {
    return next(new AppError('Override reason is required', 400));
  }

  BusinessRulesService.validateAdminOverride(
    req.user?.id || req.user?.userId || null,
    overrideReason
  );

  const updateData = {
    adminBooked: true,
    adminOverrideReason: overrideReason,
    status: 'verified',
    waitingStatus: 'complete'
  };

  if (issueTicket) {
    updateData.ticketIssued = true;
    updateData.ticketIssuedDate = nowIsoString();
    updateData.ticketAvailabilityStatus = 'available';
  }

  const updatedRegistration =
    await UserEventRegistration.findByIdAndUpdate(id, updateData, {
      new: true
    });

  if (!updatedRegistration) {
    return next(new AppError('No registration found with that ID', 404));
  }

  const populatedRegistration = await hydrateRegistration(updatedRegistration);

  res.status(200).json({
    status: 'success',
    message: 'Admin override applied successfully',
    data: {
      registration: populatedRegistration
    }
  });
});

// GET /api/registrations/status/:status
exports.getRegistrationsByStatus = catchAsync(async (req, res, next) => {
  const { status } = req.params;
  const validStatuses = ['pending', 'verified', 'rejected'];

  if (!validStatuses.includes(status)) {
    return next(
      new AppError(
        'Invalid status. Must be: pending, verified, or rejected',
        400
      )
    );
  }

  const registrations = await UserEventRegistration.find({ status }).lean();
  const populatedRegistrations = await hydrateRegistrations(registrations);

  res.status(200).json({
    status: 'success',
    results: populatedRegistrations.length,
    data: {
      registrations: populatedRegistrations
    }
  });
});

// GET /api/registrations/stats
exports.getRegistrationStats = catchAsync(async (req, res) => {
  // Previously: UserEventRegistration.scan() from Dynamo.
  // Now: fetch all from Mongo.
  const registrations = await UserEventRegistration.find().lean();

  const stats = registrations.reduce((acc, registration) => {
    const statusKey = registration.status || 'unknown';
    acc[statusKey] = (acc[statusKey] || 0) + 1;
    return acc;
  }, {});

  const formattedStats = Object.keys(stats).map((key) => ({
    _id: key,
    count: stats[key]
  }));

  const faceVerificationStats = registrations.reduce(
    (acc, registration) => {
      const statusKey = registration.faceVerificationStatus || 'unknown';
      acc[statusKey] = (acc[statusKey] || 0) + 1;
      return acc;
    },
    {}
  );

  const formattedFaceStats = Object.keys(faceVerificationStats).map((key) => ({
    _id: key,
    count: faceVerificationStats[key]
  }));

  const ticketIssued = registrations.filter((reg) => reg.ticketIssued).length;
  const adminBooked = registrations.filter((reg) => reg.adminBooked).length;

  const ticketStats = {
    ticketsIssued: ticketIssued,
    ticketsNotIssued: registrations.length - ticketIssued,
    adminBooked,
    totalRegistrations: registrations.length
  };

  res.status(200).json({
    status: 'success',
    data: {
      statusStats: formattedStats,
      faceVerificationStats: formattedFaceStats,
      ticketStats
    }
  });
});
