const express = require("express")
const bcrypt = require("bcrypt")
const crypto = require("crypto")
const rateLimit = require("express-rate-limit")
const User = require("../model/userModel")
const DemoSession = require("../model/demoSessionsModel")
const authMiddleware = require("../middlewares/authMiddleware")
const { startSession } = require("../utils/sessionToken")
const { sendEmail, escapeHtml } = require("../utils/mailer")
const { verifyTurnstile } = require("../utils/turnstile")
const { validateRegistration, createStudentAccount, withoutPassword } = require("./userRouter")
const { finishDemo, sessionFor, demoRateLimiter } = require("./demoRouter")

// THE DEMO'S ACCOUNT STEP (owner, Round 36) — mounted at /demoAccount (the page is /try-demo). The result is
// shown only to someone with an account: before it, the visitor registers properly and proves the email
// with a 6-digit code we send, or logs in if the email already has an account. Either way they leave the
// demo logged in, the demo is linked to the account by its (now confirmed) email, and the category they
// gave (their stage) decides what the site shows them next. Someone who never registers sees no result
// and no account is made.
//
// This is the ONLY demo code that touches a User — the rest of the demo (demoRouter, Backend/demo/) stays
// isolated, and the DEMO ISOLATION fixture still holds it to that.
const router = express.Router()

const CODE_MINUTES = 15
const MAX_TRIES = 5
const hash = (value) => crypto.createHash("sha256").update(String(value)).digest("hex")
const newCode = () => String(crypto.randomInt(0, 1000000)).padStart(6, "0")

// a handful of sign-ups and codes per hour from one address
const accountRateLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 15,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { success: false, message: "Too many tries from here. Try again in an hour" },
})

const sendCode = (email, code) => sendEmail({
    to: email,
    subject: `${code} is your Freshmxn code`,
    html: `<p>Hi,</p><p>Your code to finish signing up and see your demo result is:</p><p style="font-size:24px;font-weight:700;letter-spacing:4px">${escapeHtml(code)}</p><p>It works for ${CODE_MINUTES} minutes. If you didn't ask for this, ignore this email.</p><p>— Freshmxn</p>`,
})

// Round 42 (owner: "one had to refresh to see the result"): the code check and the log-in only make the
// account, link the demo to it and hand back the session pass — at once. The result (about 30 seconds of
// matching) is fetched next with /finish, which the page can safely retry: a phone that cut the long request
// short used to need a refresh.
const linkAndSignIn = async (res, session, user, message) => {
    session.user = user._id
    await session.save()
    await User.findByIdAndUpdate(user._id, { lastLoginAt: new Date() })
    const token = await startSession(user._id)
    return res.status(200).json({ success: true, message, data: { token, userData: withoutPassword(user.toObject ? user.toObject() : user) } })
}

// what finishDemo needs from the account
const resultFor = (session, user) => finishDemo(session, {
    email: user.email,
    adult: Number(user.age) >= 18,
    parentConsent: Number(user.age) < 18,
    stage: { journey: user.journey, years: user.journeyDetail && user.journeyDetail.experienceYears },
})

const ready = async (req, res) => {
    const session = await sessionFor(req)
    if (!session) {
        res.status(404).json({ success: false, message: "This demo has ended — start a new one" })
        return null
    }
    if (!session.tastes || !((session.interests || {}).draws || []).length) {
        res.status(400).json({ success: false, message: "Finish the questions and the three tasks first" })
        return null
    }
    return session
}


// ========================
// Register — send the code
// ========================

router.post("/register", accountRateLimiter, demoRateLimiter, async (req, res) => {
    try {
        // the hidden box only a bot fills (as on the register page)
        if (typeof req.body.website === "string" && req.body.website.trim() !== "") {
            return res.status(200).json({ success: true, message: "Code sent" })
        }
        const session = await ready(req, res)
        if (!session) return

        const { fields, error } = validateRegistration(req.body)
        if (error) {
            return res.status(400).json({ success: false, message: error })
        }
        if (await User.exists({ email: fields.email })) {
            return res.status(409).json({ success: false, message: "This email already has a Freshmxn account — log in to see your result", data: { exists: true } })
        }
        if (!(await verifyTurnstile(req.body.turnstileToken, req.ip))) {
            return res.status(400).json({ success: false, message: "Please complete the check that you're a person, then try again" })
        }

        const code = newCode()
        const { password, ...rest } = fields
        session.pendingAccount = {
            fields: rest,
            passwordHash: await bcrypt.hash(password, await bcrypt.genSalt(10)),
            codeHash: hash(code),
            expiresAt: new Date(Date.now() + CODE_MINUTES * 60 * 1000),
            attempts: 0,
            sentAt: new Date(),
        }
        session.markModified("pendingAccount")
        await session.save()
        await sendCode(fields.email, code)

        return res.status(200).json({ success: true, message: `We've sent a 6-digit code to ${fields.email}`, data: { email: fields.email } })

    } catch (error) {
        return res.status(500).json({ success: false, message: "Could not start your sign-up", error: error.message })
    }
})

router.post("/resendCode", accountRateLimiter, demoRateLimiter, async (req, res) => {
    try {
        const session = await ready(req, res)
        if (!session) return
        const pending = session.pendingAccount
        if (!pending) {
            return res.status(400).json({ success: false, message: "Fill in the sign-up first" })
        }
        if (pending.sentAt && Date.now() - new Date(pending.sentAt).getTime() < 30 * 1000) {
            return res.status(429).json({ success: false, message: "Please wait a few seconds before asking again" })
        }
        const code = newCode()
        session.pendingAccount = { ...pending, codeHash: hash(code), expiresAt: new Date(Date.now() + CODE_MINUTES * 60 * 1000), attempts: 0, sentAt: new Date() }
        session.markModified("pendingAccount")
        await session.save()
        await sendCode(pending.fields.email, code)
        return res.status(200).json({ success: true, message: "A new code is on its way" })

    } catch (error) {
        return res.status(500).json({ success: false, message: "Could not send the code", error: error.message })
    }
})


// ========================
// Verify — make the account, show the result
// ========================

router.post("/verify", accountRateLimiter, demoRateLimiter, async (req, res) => {
    try {
        const session = await ready(req, res)
        if (!session) return
        const pending = session.pendingAccount
        if (!pending) {
            return res.status(400).json({ success: false, message: "Fill in the sign-up first" })
        }
        if (new Date(pending.expiresAt) < new Date()) {
            return res.status(400).json({ success: false, message: "That code has expired — ask for a new one" })
        }
        if (pending.attempts >= MAX_TRIES) {
            return res.status(400).json({ success: false, message: "Too many wrong codes — ask for a new one" })
        }
        const code = String(req.body.code || "").replace(/\D/g, "")
        if (hash(code) !== pending.codeHash) {
            session.pendingAccount = { ...pending, attempts: (pending.attempts || 0) + 1 }
            session.markModified("pendingAccount")
            await session.save()
            return res.status(400).json({ success: false, message: "That code isn't right — check the email and try again" })
        }

        // someone registered this email in the meantime: they log in instead
        if (await User.exists({ email: pending.fields.email })) {
            return res.status(409).json({ success: false, message: "This email already has a Freshmxn account — log in to see your result", data: { exists: true } })
        }

        const user = await createStudentAccount({ fields: pending.fields, passwordHash: pending.passwordHash, verified: true, ip: req.ip })
        session.pendingAccount = null
        return await linkAndSignIn(res, session, user, "Your account is ready")

    } catch (error) {
        return res.status(error.status || 500).json({ success: false, message: error.status ? error.message : "Could not finish your sign-up", error: error.message })
    }
})


// ========================
// Log in — an email that already has an account
// ========================

router.post("/login", accountRateLimiter, demoRateLimiter, async (req, res) => {
    try {
        const session = await ready(req, res)
        if (!session) return
        const email = String(req.body.email || "").trim().toLowerCase()
        const user = await User.findOne({ email })
        // the same answer for a wrong email and a wrong password
        if (!user || !user.password || !(await bcrypt.compare(String(req.body.password || ""), user.password))) {
            return res.status(400).json({ success: false, message: "Wrong email or password" })
        }
        if (user.role !== "student") {
            return res.status(400).json({ success: false, message: "Please use a student account for the demo" })
        }
        return await linkAndSignIn(res, session, user, "Welcome back")

    } catch (error) {
        return res.status(error.status || 500).json({ success: false, message: error.status ? error.message : "Could not log you in", error: error.message })
    }
})


// ========================
// Finish — the result, for the logged-in account (Round 42)
// ========================

// After the code, a log-in or Google sign-in (Round 42, owner). Safe to call again: a second call while the
// first is still working waits on the same run (finishDemo), and a finished demo just returns its result.
// A Google account that hasn't given its age and stage yet is asked for them first — the same details the
// sign-up form takes, so an under-18 still needs a parent's details.
router.post("/finish", demoRateLimiter, authMiddleware, async (req, res) => {
    try {
        const session = await ready(req, res)
        if (!session) return
        const user = await User.findById(req.user._id)
        if (!user || user.role !== "student") {
            return res.status(400).json({ success: false, message: "Please use a student account for the demo" })
        }
        if (session.user && String(session.user) !== String(user._id)) {
            return res.status(403).json({ success: false, message: "This demo belongs to another account" })
        }
        if (!user.age || !user.journey) {
            return res.status(400).json({ success: false, message: "A few details first", data: { needsDetails: true } })
        }
        if (!session.user) {
            session.user = user._id
            await session.save()
        }
        const result = await resultFor(session, user)
        return res.status(200).json({ success: true, message: "Your result", data: { result } })

    } catch (error) {
        return res.status(error.status || 500).json({ success: false, message: error.status ? error.message : "Could not work out your result", error: error.message })
    }
})

// THE DEMO RESULT ON THE PROFILE (owner, Round 43) — any logged-in student, no plan needed: the two careers and
// the score from their latest finished demo (matched by their confirmed email), nothing else. It only reads.
router.get("/myResult", authMiddleware, async (req, res) => {
    try {
        if (!req.user.isEmailVerified || !req.user.email) {
            return res.status(200).json({ success: true, message: "No demo result", data: null })
        }
        const latest = await DemoSession.findOne({ email: String(req.user.email).toLowerCase(), status: "done", result: { $ne: null } })
            .sort({ createdAt: -1 }).select("result createdAt").lean()
        if (!latest) {
            return res.status(200).json({ success: true, message: "No demo result", data: null })
        }
        return res.status(200).json({
            success: true,
            message: "Your demo result",
            data: {
                at: latest.result.at || latest.createdAt,
                careers: (latest.result.careers || []).map(({ entry }) => ({ professionId: entry.professionId, name: entry.profession })),
                score: latest.result.score && typeof latest.result.score.overall === "number" ? latest.result.score.overall : null,
            },
        })

    } catch (error) {
        return res.status(500).json({ success: false, message: "Could not load your demo result", error: error.message })
    }
})

module.exports = router
