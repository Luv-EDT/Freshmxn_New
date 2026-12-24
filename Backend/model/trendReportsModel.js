const mongoose = require("mongoose")

// THE OWNER'S MONTHLY TRENDS REPORT (owner, Round 50). The owner writes a "what's in demand, and why" report
// each month in a separate Claude chat (X/Twitter, news, regulation changes) and uploads the PDF, Word file
// or text here. The file is kept as it came (5 MB at most, like the mentor agreement — `data` is never
// selected unless asked for); a small model lists the job roles it names (utils/trendReportReader.js), and
// the careers scout takes those roles as one more source. Nothing reaches the product without the admin.

const trendReportSchema = new mongoose.Schema(
    {
        month: { type: String, required: true },          // "2027-01"
        fileName: { type: String, default: "" },
        contentType: { type: String, required: true },
        size: { type: Number, default: 0 },
        data: { type: Buffer, required: true, select: false },
        roles: { type: [{ title: String, _id: false }], default: [] },
        rolesReadAt: { type: Date, default: null },
        rolesError: { type: String, default: null },       // why the roles couldn't be read; "Read again" retries
        uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
        uploadedAt: { type: Date, default: Date.now },
    },
    { timestamps: true }
)

module.exports = mongoose.model("TrendReport", trendReportSchema)
