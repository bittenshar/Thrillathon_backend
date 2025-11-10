// organizer.model.js (MongoDB version)

const mongoose = require('mongoose');

// Define schema similar to your DynamoDB item structure
const organizerSchema = new mongoose.Schema(
  {
    organiserId: {
      type: String,
      unique: true,
      index: true
    },
    name: {
      type: String,
      required: true
    },
    email: {
      type: String,
      required: true,
      unique: true,
      index: true
    },
    phone: String,
    address: String,
    website: {
      type: String,
      default: null
    },
    description: {
      type: String,
      default: null
    },
    contactPerson: String,
    status: {
      type: String,
      default: 'active',
      index: true
    },
    joinDate: {
      type: Date,
      default: Date.now
    },
    lastActivity: {
      type: Date,
      default: Date.now
    },
    logo: {
      type: String,
      default: null
    },
    totalRevenue: {
      type: Number,
      default: 0
    },
    totalEvents: {
      type: Number,
      default: 0
    },
    activeEvents: {
      type: Number,
      default: 0
    },
    createdAt: {
      type: Date,
      default: Date.now
    },
    updatedAt: {
      type: Date,
      default: Date.now
    }
  },
  {
    // If you want virtuals, timestamps, etc
    // timestamps: true
  }
);

// Auto-generate organiserId and timestamps similar to old behavior
organizerSchema.pre('save', function (next) {
  const now = new Date();

  if (!this.organiserId) {
    this.organiserId = `org_${Date.now()}`;
  }
  if (!this.createdAt) {
    this.createdAt = now;
  }
  this.updatedAt = now;
  if (!this.joinDate) {
    this.joinDate = this.createdAt;
  }
  if (!this.lastActivity) {
    this.lastActivity = now;
  }

  next();
});

// ---------- Static methods to mimic old DynamoDB API ---------- //

// No-op in MongoDB, but keep for compatibility
organizerSchema.statics.initTable = async function () {
  console.log('Organizer.initTable called (MongoDB) – no-op.');
};

// Match your previous "keys" and "tableName" metadata
organizerSchema.statics.tableName = 'EventOrganiser';

organizerSchema.statics.keys = {
  primary: 'organiserId',
  indexes: {
    emailIndex: {
      name: 'EmailIndex',
      key: 'email'
    },
    statusIndex: {
      name: 'StatusIndex',
      key: 'status',
      sortKey: 'joinDate'
    }
  }
};

// Create a new organizer (you can still use Organizer.create() directly,
// this is an extra helper if you want to keep old style)
organizerSchema.statics.createOrganizer = async function (organizerData) {
  try {
    const organizer = new this({
      ...organizerData
    });
    await organizer.save();
    return organizer.toObject();
  } catch (error) {
    // Mimic old "Email already exists" behavior for duplicates
    if (error.code === 11000 && error.keyPattern && error.keyPattern.email) {
      throw new Error('Email already exists');
    }
    throw error;
  }
};

// Get organizer by organiserId
organizerSchema.statics.get = async function (organizerId) {
  const doc = await this.findOne({ organiserId: organizerId }).lean();
  return doc || null;
};

// Get organizer by email
organizerSchema.statics.getByEmail = async function (email) {
  const doc = await this.findOne({ email }).lean();
  return doc || null;
};

// Update organizer by organiserId
organizerSchema.statics.update = async function (organizerId, updateData = {}) {
  const now = new Date();

  // Do not allow organiserId to be updated
  // (same logic as your Dynamo model)
  const { organiserId: _ignore, ...rest } = updateData;

  const updated = await this.findOneAndUpdate(
    { organiserId: organizerId },
    {
      ...rest,
      updatedAt: now
    },
    {
      new: true
    }
  );

  return updated ? updated.toObject() : null;
};

// Update organizer stats (revenue, totalEvents, activeEvents)
organizerSchema.statics.updateStats = async function (
  organizerId,
  { revenue = 0, totalEvents = 0, activeEvents = 0 }
) {
  const now = new Date();

  const updated = await this.findOneAndUpdate(
    { organiserId: organizerId },
    {
      $inc: {
        totalRevenue: Number(revenue) || 0,
        totalEvents: Number(totalEvents) || 0,
        activeEvents: Number(activeEvents) || 0
      },
      $set: {
        lastActivity: now,
        updatedAt: now
      }
    },
    {
      new: true
    }
  );

  return updated ? updated.toObject() : null;
};

// List organizers with pagination-like behavior
// For simplicity, lastEvaluatedKey is treated as a plain organiserId string.
// If it's null -> first page. If provided, we fetch organisers after that ID.
organizerSchema.statics.list = async function (limit = 10, lastEvaluatedKey = null) {
  const query = {};

  // If lastEvaluatedKey is passed, assume it's an organiserId and get "after" it
  if (lastEvaluatedKey) {
    // Find the last document to get its _id
    const lastDoc = await this.findOne({
      organiserId: lastEvaluatedKey
    }).select('_id');

    if (lastDoc) {
      query._id = { $gt: lastDoc._id };
    }
  }

  const docs = await this
    .find(query)
    .sort({ _id: 1 })
    .limit(limit + 1) // fetch one extra to determine if there's more
    .lean();

  let items = docs;
  let newLastEvaluatedKey = null;

  if (docs.length > limit) {
    const lastItem = docs[limit - 1];
    items = docs.slice(0, limit);
    newLastEvaluatedKey = lastItem.organiserId;
  }

  return {
    items,
    lastEvaluatedKey: newLastEvaluatedKey
  };
};

// Query organizers by status
organizerSchema.statics.queryByStatus = async function (status) {
  const docs = await this.find({ status }).lean();
  return docs;
};

// Create the model
const OrganizerModel = mongoose.model('Organizer', organizerSchema);

module.exports = OrganizerModel;



/*
How this maps to your old Dynamo code
OrganizerModel.initTable()
→ now just logs and returns; no table creation needed.
OrganizerModel.create(data)
→ uses Mongoose’s .create() with schema defaults (including auto organiserId).
If you want exactly the old behavior, you can use OrganizerModel.createOrganizer(data); but Organizer.create(req.body) in your controllers will still work.
OrganizerModel.get(organizerId)
→ findOne({ organiserId }), returns a plain JS object or null.
OrganizerModel.getByEmail(email)
→ findOne({ email }).
OrganizerModel.update(organizerId, updateData)
→ findOneAndUpdate by organiserId, sets updatedAt, returns the updated doc.
OrganizerModel.updateStats(organizerId, {...})
→ $inc totalRevenue/totalEvents/activeEvents and $set lastActivity/updatedAt.
OrganizerModel.list(limit, lastEvaluatedKey)
→ returns { items, lastEvaluatedKey } with a simple _id-based pagination.
OrganizerModel.queryByStatus(status)
→ find({ status }).
You can now plug this into all the places that previously used your Dynamo organizer model without changing the HTTP API or route handlers.*/