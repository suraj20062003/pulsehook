const mongoose = require('mongoose');

const webhookSchema = new mongoose.Schema(
  {
    method: {
      type: String,
      default: 'POST',
      uppercase: true,
      trim: true,
    },
    path: {
      type: String,
      default: '/api/webhook',
    },
    headers: {
      type: Object,
      required: true,
      default: {},
    },
    body: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    query: {
      type: Object,
      default: {},
    },
    ip: {
      type: String,
      default: '127.0.0.1',
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
    eventType: {
      type: String,
      default: 'generic',
    },
    payloadSize: {
      type: Number,
      default: 0,
    },
    statusCode: {
      type: Number,
      default: 200,
    },
  },
  {
    timestamps: true,
  }
);

// Virtual for formatted ID
webhookSchema.virtual('shortId').get(function () {
  return this._id ? this._id.toString().slice(-6) : '';
});

const Webhook = mongoose.models.Webhook || mongoose.model('Webhook', webhookSchema);

module.exports = Webhook;
