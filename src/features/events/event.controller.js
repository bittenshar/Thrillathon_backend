const Event = require('./event.model');
const Organizer = require('../organizers/organizer.model');
const AppError = require('../../shared/utils/appError');
const catchAsync = require('../../shared/utils/catchAsync');

// NOTE: No more DynamoDB / AWS here. Event & Organizer are assumed to be Mongo/Mongoose models.

// Get all events
exports.getAllEvents = catchAsync(async (req, res, next) => {
  console.log('📢 GET /api/events endpoint hit - fetching all events');

  try {
    // MongoDB: get all events
    const events = await Event.find().lean();

    console.log(`📊 Found ${events.length} events in database`);

    if (events.length === 0) {
      console.log('⚠️ No events found');
    } else {
      console.log(
        '📅 Event IDs found:',
        events.map((e) => e.eventId || e._id.toString()).join(', ')
      );
    }

    // For each event, get the organizer details if needed
    const eventsWithOrganizers = await Promise.all(
      events.map(async (event) => {
        if (!event.organizerId) {
          console.warn(`⚠️ Event ${event.eventId || event._id} has no organizerId`);
          return event;
        }

        try {
          // Organizer.get is assumed to now be Mongo-backed
          const organizer = await Organizer.get(event.organizerId);
          return organizer ? { ...event, organizer } : event;
        } catch (err) {
          console.warn(
            `⚠️ Could not get organizer for event ${
              event.eventId || event._id
            }: ${err.message}`
          );
          return event;
        }
      })
    );

    res.status(200).json({
      status: 'success',
      results: events.length,
      data: {
        events: eventsWithOrganizers
      }
    });
  } catch (error) {
    console.error('❌ Error fetching events:', error);
    return next(new AppError(`Error fetching events: ${error.message}`, 500));
  }
});

// Get single event by id (using eventId to match old API)
exports.getEvent = catchAsync(async (req, res, next) => {
  // Previously: Event.get(req.params.id) from Dynamo.
  // Now: find by eventId field in Mongo.
  const event = await Event.findOne({ eventId: req.params.id }).lean();

  if (!event) {
    return next(new AppError('No event found with that ID', 404));
  }

  // Get organizer details
  const organizer = await Organizer.get(event.organizerId);
  const eventWithOrganizer = { ...event, organizer };

  res.status(200).json({
    status: 'success',
    data: {
      event: eventWithOrganizer
    }
  });
});

// Create event
exports.createEvent = catchAsync(async (req, res, next) => {
  console.log('📝 Creating event with data:', JSON.stringify(req.body, null, 2));

  try {
    // 1. Basic validation
    const requiredFields = ['name', 'organizerId', 'date'];
    for (const field of requiredFields) {
      if (!req.body[field]) {
        return next(new AppError(`Missing required field: ${field}`, 400));
      }
    }

    // 2. Verify organizer exists
    const organizer = await Organizer.get(req.body.organizerId);
    if (!organizer) {
      return next(new AppError('Invalid organizer ID', 400));
    }

    // 3. Create event (MongoDB)
    const timestamp = new Date().toISOString();
    const eventId = `evt_${Date.now()}${Math.random().toString(36).substring(2, 5)}`;

    const eventData = {
      eventId,
      name: req.body.name,
      description: req.body.description || '',
      date: req.body.date,
      startTime: req.body.startTime || '',
      endTime: req.body.endTime || '',
      location: req.body.location || '',
      organizerId: req.body.organizerId,
      totalTickets: Number(req.body.totalTickets || 0),
      ticketsSold: 0,
      ticketPrice: Number(req.body.ticketPrice || 0),
      status: req.body.status || 'upcoming',
      coverImage: req.body.coverImage || '',
      createdAt: timestamp,
      updatedAt: timestamp
    };

    console.log('📊 Prepared event document:', JSON.stringify(eventData, null, 2));

    const createdEventDoc = await Event.create(eventData);
    const createdEvent = createdEventDoc.toObject ? createdEventDoc.toObject() : createdEventDoc;

    console.log('✅ Event created successfully in MongoDB with ID:', eventId);

    // 4. Update organizer stats
    try {
      await Organizer.updateStats(req.body.organizerId, {
        totalEvents: 1,
        activeEvents: 1
      });
      console.log('✅ Organizer stats updated');
    } catch (statsError) {
      console.error('⚠️ Failed to update organizer stats:', statsError);
      // Continue even if stats update fails
    }

    // 5. Return successful response
    res.status(201).json({
      status: 'success',
      data: {
        event: {
          ...createdEvent,
          organizer
        }
      }
    });
  } catch (error) {
    console.error('❌ Error creating event:', error);
    console.error('Error stack:', error.stack);

    return next(new AppError(`Failed to create event: ${error.message}`, 500));
  }
});

// Update event
exports.updateEvent = catchAsync(async (req, res, next) => {
  // First check if event exists
  const existingEvent = await Event.findOne({ eventId: req.params.id }).lean();
  if (!existingEvent) {
    return next(new AppError('No event found with that ID', 404));
  }

  // If organizerId is being updated, verify new organizer exists
  if (
    req.body.organizerId &&
    req.body.organizerId !== existingEvent.organizerId
  ) {
    const newOrganizer = await Organizer.get(req.body.organizerId);
    if (!newOrganizer) {
      return next(new AppError('Invalid organizer ID', 400));
    }
  }

  // Update the event in Mongo
  const updatedEventDoc = await Event.findOneAndUpdate(
    { eventId: req.params.id },
    { ...req.body, updatedAt: new Date().toISOString() },
    { new: true }
  );

  if (!updatedEventDoc) {
    return next(new AppError('No event found with that ID', 404));
  }

  const event = updatedEventDoc.toObject ? updatedEventDoc.toObject() : updatedEventDoc;

  // Get updated organizer details
  const organizer = await Organizer.get(event.organizerId);
  const eventWithOrganizer = { ...event, organizer };

  res.status(200).json({
    status: 'success',
    data: {
      event: eventWithOrganizer
    }
  });
});

// Delete event
exports.deleteEvent = catchAsync(async (req, res, next) => {
  console.log(`🎯 DELETE /api/events/${req.params.id} endpoint hit`);

  try {
    // First get the event to check if it exists and get organizer info
    const eventDoc = await Event.findOne({ eventId: req.params.id });

    if (!eventDoc) {
      console.log(`❌ Event not found with ID: ${req.params.id}`);
      return next(new AppError('No event found with that ID', 404));
    }

    const event = eventDoc.toObject ? eventDoc.toObject() : eventDoc;

    // Check user permissions (same logic as before)
    const currentUserId =
      req.user.userId || req.user.id || (req.user._id && req.user._id.toString());

    if (req.user.role !== 'admin' && String(event.organizerId) !== String(currentUserId)) {
      console.log('❌ User does not have permission to delete this event');
      return next(
        new AppError('You do not have permission to delete this event', 403)
      );
    }

    // Delete the event
    console.log('🗑️ Deleting event from MongoDB...');
    const deleteResult = await Event.findOneAndDelete({ eventId: req.params.id });

    if (!deleteResult) {
      console.log('❌ Failed to delete event - no document returned');
      return next(new AppError('Failed to delete event', 500));
    }

    const deletedEvent = deleteResult.toObject ? deleteResult.toObject() : deleteResult;

    // Try to update organizer stats
    try {
      await Organizer.updateStats(event.organizerId, {
        totalEvents: -1,
        activeEvents: event.status === 'upcoming' ? -1 : 0
      });
      console.log('✅ Organizer stats updated successfully');
    } catch (statsError) {
      console.error('⚠️ Failed to update organizer stats:', statsError);
      // Continue even if stats update fails
    }

    console.log(`✅ Successfully deleted event: ${req.params.id}`);
    res.status(200).json({
      status: 'success',
      message: 'Event deleted successfully',
      // Previously DynamoDB returned ALL_OLD; we return the deleted document
      data: deletedEvent
    });
  } catch (error) {
    console.error('❌ Error in deleteEvent:', error);
    return next(new AppError(`Failed to delete event: ${error.message}`, 500));
  }
});

// Event stats
exports.getEventStats = async (req, res, next) => {
  console.log('🔍 GET /api/events/stats endpoint hit');

  const emptyStats = {
    totalEvents: 0,
    totalRevenue: 0,
    minTicketPrice: 0,
    maxTicketPrice: 0,
    avgTicketPrice: 0
  };

  try {
    // MongoDB: fetch all events
    const events = await Event.find().lean();

    if (!events || events.length === 0) {
      console.log('No events found in database');
      return res.status(200).json({
        status: 'success',
        data: { stats: emptyStats }
      });
    }

    // Calculate stats manually (keep same logic as before)
    const stats = events.reduce(
      (acc, event) => {
        acc.totalEvents++;

        try {
          // Revenue calculation
          if (typeof Event.calculateRevenue === 'function') {
            const revenue = Event.calculateRevenue(event);
            if (!isNaN(revenue)) {
              acc.totalRevenue += revenue;
            }
          } else if (event.ticketPrice && event.ticketsSold) {
            const price = parseFloat(event.ticketPrice);
            const sold = parseInt(event.ticketsSold, 10);

            if (!isNaN(price) && !isNaN(sold)) {
              acc.totalRevenue += price * sold;
            }
          }

          // Ticket price stats
          if (event.ticketPrice) {
            const price = parseFloat(event.ticketPrice);
            if (!isNaN(price) && price > 0) {
              acc.ticketPrices.push(price);
            }
          }
        } catch (calcError) {
          console.error('Error calculating stats for event:', calcError);
        }

        return acc;
      },
      {
        totalEvents: 0,
        totalRevenue: 0,
        ticketPrices: []
      }
    );

    let minTicketPrice = 0;
    let maxTicketPrice = 0;
    let avgTicketPrice = 0;

    if (stats.ticketPrices && stats.ticketPrices.length > 0) {
      try {
        minTicketPrice = Math.min(...stats.ticketPrices);
        maxTicketPrice = Math.max(...stats.ticketPrices);
        avgTicketPrice =
          stats.ticketPrices.reduce((a, b) => a + b, 0) /
          stats.ticketPrices.length;
      } catch (error) {
        console.error('Error calculating ticket price stats:', error);
      }
    }

    delete stats.ticketPrices;

    Object.assign(stats, {
      minTicketPrice,
      maxTicketPrice,
      avgTicketPrice
    });

    console.log('📊 Stats calculated successfully');
    res.status(200).json({
      status: 'success',
      data: { stats }
    });
  } catch (error) {
    console.error('❌ Error in getEventStats:', error);
    // Same behavior as before: return empty stats on error
    return res.status(200).json({
      status: 'success',
      data: { stats: emptyStats }
    });
  }
};
