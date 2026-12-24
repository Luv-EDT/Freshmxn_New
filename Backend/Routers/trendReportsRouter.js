const express = require("express")
const TrendReport = require("../model/trendReportsModel")
const authMiddleware = require("../middlewares/authMiddleware")
const adminAuthMiddleware = require("../middlewares/adminAuthMiddleware")
const { readTrendRoles, TYPES, MAX_BYTES } = require("../utils/trendReportReader")

const router = express.Router()

// THE OWNER'S MONTHLY TRENDS REPORTS (owner, Round 50) — admin only. The file arrives as base64 inside a JSON
// body, so server.js mounts this router with its own 8 MB parser. The admin tab is "Trends reports"; this
// prefix (/trendReports) is not a page URL.

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/

const meta = (report) => ({
    _id: report._id,
    month: report.month,
    fileName: report.fileName,
    contentType: report.contentType,
    size: report.size,
    roles: (report.roles || []).map((role) => role.title),
    rolesReadAt: report.rolesReadAt,
    rolesError: report.rolesError,
    uploadedAt: report.uploadedAt,
})

// read the roles and save what came back — a failed read leaves the file in place with the reason
const readAndSave = async (report, data, read = readTrendRoles) => {
    const result = await read({ data, contentType: report.contentType })
    report.roles = result.roles ? result.roles.map((title) => ({ title })) : []
    report.rolesError = result.error || null
    report.rolesReadAt = result.roles ? new Date() : null
    await report.save()
    return report
}


// ========================
// Upload a Trends Report
// ========================

router.post("/upload", authMiddleware, adminAuthMiddleware, async (req, res) => {
    try {
        const contentType = String(req.body.contentType || "").toLowerCase()
        const fileName = String(req.body.fileName || "").slice(0, 120)
        const month = String(req.body.month || "")
        const base64 = String(req.body.data || "").replace(/^data:[^;]+;base64,/, "")

        if (!MONTH.test(month)) {
            return res.status(400).json({ success: false, message: "Please choose the month this report is for" })
        }

        if (!TYPES[contentType]) {
            return res.status(400).json({ success: false, message: "Please upload a PDF, a Word file (.docx) or a text file" })
        }

        const data = Buffer.from(base64, "base64")

        if (data.length === 0) {
            return res.status(400).json({ success: false, message: "That file is empty" })
        }

        if (data.length > MAX_BYTES) {
            return res.status(400).json({ success: false, message: "That file is over 5 MB" })
        }

        const report = await TrendReport.create({ month, fileName, contentType, size: data.length, data, uploadedBy: req.user._id })
        await readAndSave(report, data, req.app.locals.readTrendRoles)

        return res.status(200).json({
            success: true,
            message: report.rolesError ? `Uploaded — but the roles couldn't be read: ${report.rolesError}` : `Uploaded — ${report.roles.length} roles found for the scout`,
            data: meta(report),
        })

    } catch (error) {
        return res.status(500).json({ success: false, message: "Failed to upload the report", error: error.message })
    }
})


// ========================
// List Trends Reports
// ========================

router.get("/list", authMiddleware, adminAuthMiddleware, async (req, res) => {
    try {
        const reports = await TrendReport.find({}).sort({ month: -1, uploadedAt: -1 }).lean()
        return res.status(200).json({ success: true, message: "Trends reports fetched", data: reports.map(meta) })
    } catch (error) {
        return res.status(500).json({ success: false, message: "Failed to fetch the trends reports", error: error.message })
    }
})


// ========================
// Download a Trends Report
// ========================

router.get("/file/:id", authMiddleware, adminAuthMiddleware, async (req, res) => {
    try {
        const report = await TrendReport.findById(req.params.id).select("+data fileName contentType")
        if (!report) {
            return res.status(404).json({ success: false, message: "That report isn't there any more" })
        }
        return res.status(200).json({
            success: true,
            message: "Report file",
            data: { fileName: report.fileName, contentType: report.contentType, data: report.data.toString("base64") },
        })
    } catch (error) {
        return res.status(500).json({ success: false, message: "Failed to open the report", error: error.message })
    }
})


// ========================
// Read a Report's Roles Again
// ========================

router.post("/read/:id", authMiddleware, adminAuthMiddleware, async (req, res) => {
    try {
        const report = await TrendReport.findById(req.params.id).select("+data")
        if (!report) {
            return res.status(404).json({ success: false, message: "That report isn't there any more" })
        }
        await readAndSave(report, report.data, req.app.locals.readTrendRoles)
        return res.status(200).json({
            success: !report.rolesError,
            message: report.rolesError ? report.rolesError : `${report.roles.length} roles found for the scout`,
            data: meta(report),
        })
    } catch (error) {
        return res.status(500).json({ success: false, message: "Failed to read the report", error: error.message })
    }
})


// ========================
// Delete a Trends Report
// ========================

router.delete("/delete/:id", authMiddleware, adminAuthMiddleware, async (req, res) => {
    try {
        const report = await TrendReport.findByIdAndDelete(req.params.id)
        if (!report) {
            return res.status(404).json({ success: false, message: "That report isn't there any more" })
        }
        return res.status(200).json({ success: true, message: "Report deleted", data: { _id: report._id } })
    } catch (error) {
        return res.status(500).json({ success: false, message: "Failed to delete the report", error: error.message })
    }
})

module.exports = router
module.exports.readAndSave = readAndSave
