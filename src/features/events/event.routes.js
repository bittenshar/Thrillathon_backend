// routes/events/event.routes.js

const express = require('express');
const eventController = require('./event.controller');
const authMiddleware = require('../auth/auth.middleware');

const router = express.Router();

// Public stats route
router.get('/stats', eventController.getEventStats);

// Public route - no authentication required
router.get('/', eventController.getAllEvents);

// Apply authentication middleware to all routes below this point
router.use(authMiddleware.protect);

// Create event (admin or organizer)
router
  .route('/')
  .post(
    authMiddleware.restrictTo('admin', 'organizer'),
    eventController.createEvent
  );

// Single event routes
router
  .route('/:id')
  .get(eventController.getEvent)
  .patch(
    authMiddleware.restrictTo('admin', 'organizer'),
    eventController.updateEvent
  )
  // First delete with admin + organizer
  .delete(
    authMiddleware.restrictTo('admin', 'organizer'),
    eventController.deleteEvent
  )
  // Second delete with admin only (this effectively overrides the previous one)
  .delete(
    authMiddleware.restrictTo('admin'),
    eventController.deleteEvent
  );

module.exports = router;
