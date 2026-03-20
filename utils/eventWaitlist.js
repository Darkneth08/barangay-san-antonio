const Event = require('../models/Event');
const EventRegistration = require('../models/EventRegistration');

const CONFIRMED_EVENT_STATUSES = ['registered', 'attended'];

const countConfirmedEventRegistrations = async (eventId) => EventRegistration.countDocuments({
  eventId,
  status: { $in: CONFIRMED_EVENT_STATUSES }
});

const getPromotionSlots = (event, confirmedCount) => {
  const capacity = Number(event && event.capacity ? event.capacity : 0);
  if (capacity <= 0) {
    return Number.MAX_SAFE_INTEGER;
  }
  return Math.max(0, capacity - confirmedCount);
};

const promoteEventWaitlist = async (eventOrId) => {
  const event = eventOrId && eventOrId._id
    ? eventOrId
    : await Event.findById(eventOrId).lean();

  if (!event) {
    return { event: null, promoted: [] };
  }

  const confirmedCount = await countConfirmedEventRegistrations(event._id);
  let availableSlots = getPromotionSlots(event, confirmedCount);
  if (availableSlots <= 0) {
    return { event, promoted: [] };
  }

  const waitlisted = await EventRegistration.find({
    eventId: event._id,
    status: 'waitlisted'
  }).sort({ registeredAt: 1, createdAt: 1 });

  const promoted = [];
  for (const registration of waitlisted) {
    if (availableSlots <= 0) {
      break;
    }

    registration.status = 'registered';
    registration.cancelledAt = null;
    registration.attendanceMarkedAt = null;
    await registration.save();
    promoted.push(registration);

    if (Number(event.capacity || 0) > 0) {
      availableSlots -= 1;
    }
  }

  return { event, promoted };
};

module.exports = {
  CONFIRMED_EVENT_STATUSES,
  countConfirmedEventRegistrations,
  promoteEventWaitlist
};
