// MongoDB version of deleteEvent

exports.deleteEvent = catchAsync(async (req, res, next) => {
  const { id } = req.params;

  console.log(`🗑️ Attempting to delete event with ID: ${id}`);

  try {
    // 1️⃣ Check if event exists (by eventId to match old Dynamo behavior)
    const existingEvent = await Event.findOne({ eventId: id });

    if (!existingEvent) {
      console.log(`❌ Event not found with ID: ${id}`);
      return next(new AppError('Event not found', 404));
    }

    // 2️⃣ Check if user has permission to delete this event
    //    Keep same logic: admin OR organizer who owns this event
    const currentUserId = req.user.id || req.user.userId || req.user._id?.toString();

    if (
      req.user.role !== 'admin' &&
      existingEvent.organizerId?.toString() !== String(currentUserId)
    ) {
      console.log('❌ User does not have permission to delete this event');
      return next(
        new AppError('You do not have permission to delete this event', 403)
      );
    }

    // 3️⃣ Delete the event in MongoDB
    console.log('🔄 Deleting event from MongoDB...');
    const deletedEvent = await Event.findOneAndDelete({ eventId: id });

    if (!deletedEvent) {
      // Very unlikely since we just found it, but keeps parity with old check
      console.log('❌ Failed to delete event - no document returned');
      return next(new AppError('Failed to delete event', 500));
    }

    console.log(`✅ Successfully deleted event with ID: ${id}`);

    // 4️⃣ Respond similar to DynamoDB's `ReturnValues: 'ALL_OLD'`
    res.status(200).json({
      status: 'success',
      message: 'Event deleted successfully',
      data: deletedEvent.toObject ? deletedEvent.toObject() : deletedEvent
    });
  } catch (error) {
    console.error('❌ Error deleting event:', error);
    return next(
      new AppError(`Failed to delete event: ${error.message}`, 500)
    );
  }
});
