const mongoose = require('mongoose');
const AppError = require('../../shared/utils/appError');

// Assuming your Mongoose model is already registered as 'Event'
// e.g. in ./event.model.js:
//   const eventSchema = new mongoose.Schema({ ... });
//   mongoose.model('Event', eventSchema);
const EventModel = mongoose.model('Event');

class Event {
  // You can keep this if other parts of the code refer to Event.tableName,
  // but it won't be used with MongoDB.
  static tableName = 'Events';

  /**
   * Delete an event by its eventId (not _id),
   * preserving old DynamoDB-like behavior and error handling.
   */
  static async delete(eventId) {
    console.log(`🗑️ Attempting to delete event: ${eventId}`);

    try {
      // 1️⃣ Check if the event exists
      // We use eventId field to match the old Dynamo primary key behavior.
      const existingEvent = await EventModel.findOne({ eventId });

      if (!existingEvent) {
        throw new AppError('Event not found', 404);
      }

      // 2️⃣ Delete the event and return the deleted document
      const deletedDoc = await EventModel.findOneAndDelete({ eventId });

      if (!deletedDoc) {
        throw new AppError('Failed to delete event', 500);
      }

      console.log(`✅ Successfully deleted event: ${eventId}`);

      // To mimic DynamoDB's ALL_OLD (plain JS object)
      const deletedEvent =
        typeof deletedDoc.toObject === 'function'
          ? deletedDoc.toObject()
          : deletedDoc;

      return deletedEvent;
    } catch (error) {
      console.error(`❌ Error deleting event ${eventId}:`, error);

      if (error instanceof AppError) {
        throw error;
      }

      throw new AppError(
        `Failed to delete event: ${error.message}`,
        error.statusCode || 500
      );
    }
  }
}

module.exports = Event;
