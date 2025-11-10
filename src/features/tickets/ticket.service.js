const TicketModel = require('./ticket.model');
const EventModel = require('../events/event.model');
const UserEventRegistration = require('../registrations/userEventRegistration.model');

const buildTicketId = () =>
  `tkt_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

// Helper: get a stable registration ID (works for both Dynamo-style registrationId
// and Mongo-style _id)
const getRegistrationId = (registration) =>
  registration.registrationId || (registration._id && registration._id.toString());

const issueTicketFromRegistration = async ({ registration, userId }) => {
  if (!registration) return null;

  const registrationId = getRegistrationId(registration);
  const eventId = registration.eventId;

  const event = await EventModel.get(eventId);

  if (!event) {
    // Event not found – mark registration accordingly
    if (registrationId) {
      await UserEventRegistration.findByIdAndUpdate(registrationId, {
        ticketAvailabilityStatus: 'event_unavailable',
        waitingStatus: 'cancelled',
        status: 'rejected'
      });
    }
    return null;
  }

  const quantity = Number.isInteger(registration.requestedQuantity)
    ? registration.requestedQuantity
    : 1;

  const totalTickets = Number(event.totalTickets || 0);
  const ticketsSold = Number(event.ticketsSold || 0);
  const hasCapacityLimit = totalTickets > 0;

  if (hasCapacityLimit && ticketsSold + quantity > totalTickets) {
    if (registrationId) {
      await UserEventRegistration.findByIdAndUpdate(registrationId, {
        ticketAvailabilityStatus: 'unavailable',
        waitingStatus: 'queued',
        status: 'pending'
      });
    }
    return null;
  }

  const unitPrice =
    registration.unitPrice !== undefined
      ? Number(registration.unitPrice)
      : Number(event.ticketPrice || 0);

  const totalPrice =
    registration.totalPrice !== undefined
      ? Number(registration.totalPrice)
      : unitPrice * quantity;

  const ticketId = buildTicketId();

  const ticket = await TicketModel.create({
    ticketId,
    eventId: event.eventId,
    userId,
    registrationId,
    quantity,
    price: unitPrice,
    totalPrice,
    notes: registration.notes,
    status: 'active',
    faceVerified: true
  });

  // Update event ticketsSold
  await EventModel.update(event.eventId, {
    ticketsSold: ticketsSold + quantity
  });

  // Update registration state
  if (registrationId) {
    await UserEventRegistration.findByIdAndUpdate(registrationId, {
      ticketIssued: true,
      ticketIssuedDate: new Date().toISOString(),
      ticketAvailabilityStatus: 'available',
      waitingStatus: 'complete',
      faceVerificationStatus: 'success',
      status: 'verified',
      ticketId: ticket.ticketId
    });
  }

  // include updated event snapshot for callers
  return { ticket, event };
};

const issuePendingTicketsForUser = async (userId) => {
  if (!userId) {
    return [];
  }

  try {
    // getByUser should now be backed by Mongo in your model
    const registrationsForUser = await UserEventRegistration.getByUser(userId);

    const pendingRegistrations = (registrationsForUser || []).filter(
      (registration) =>
        registration &&
        registration.status === 'pending' &&
        !registration.ticketIssued
    );

    if (!pendingRegistrations.length) {
      return [];
    }

    const issuedTickets = [];

    for (const registration of pendingRegistrations) {
      try {
        const result = await issueTicketFromRegistration({
          registration,
          userId
        });
        if (result && result.ticket) {
          issuedTickets.push(result);
        }
      } catch (error) {
        console.error(
          `Failed to issue ticket for registration ${
            getRegistrationId(registration) || 'unknown'
          }:`,
          error
        );

        const registrationId = getRegistrationId(registration);
        if (registrationId) {
          await UserEventRegistration.findByIdAndUpdate(registrationId, {
            ticketAvailabilityStatus: 'error',
            waitingStatus: 'queued'
          });
        }
      }
    }

    return issuedTickets;
  } catch (error) {
    console.error(`Failed to issue tickets for user ${userId}:`, error);
    return [];
  }
};

module.exports = {
  issuePendingTicketsForUser
};
