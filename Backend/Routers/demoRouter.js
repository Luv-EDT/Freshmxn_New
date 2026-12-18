const express = require("express")
const crypto = require("crypto")
const rateLimit = require("express-rate-limit")
const DemoSession = require("../model/demoSessionsModel")
const DemoSignal = require("../model/demoSignalsModel")
const ActivityFactors = require("../model/activityFactorsModel")
const { checkName } = require("../utils/nameRules")
const { verifyTurnstile } = require("../utils/turnstile")
const { createActivityResolver } = require("../matching/activityResolver")
const { runDemo, ANSWER_LETTERS, STAGES, keyOf } = require("../demo/runDemo")
const { loadData } = require("../demo/loadData")
const { pickPuzzles, publicPuzzle, markPuzzle } = require("../demo/demoPuzzles")
const { MI_DEMO_ITEMS, DEMO_SART_TRIALS, miTaste, puzzleTaste, sartTaste } = require("../demo/demoTaste")

// "TRY THE DEMO" (owner, Rounds 32-33) — /demo, before any login. The page is /try-demo, so no page shares
// this prefix.
//
// THE ONE RULE: the demo is additive and isolated. These routes write only demo_sessions, demo_signals
// and — through the real activity resolver, exactly as a student's report does — the shared, identity-
// free activity cache. Never a User, Submission, Payment, Profile, Recommendation or Report, and never
// grantAccess. A fixture ("DEMO ISOLATION") holds this file and Backend/demo/ to that.
//
// The browser holds a random token (the row keeps only its hash). A public page that runs AI calls is
// guarded three ways: the spam check (Turnstile) to start, three starts per hour from one address, and
// a daily cap on new demos (DEMO_DAILY_CAP, default 200) — over it the page says "busy, try tomorrow".
const router = express.Router()

const startRateLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 3,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { success: false, message: "You've started a few demos from here already. Try again in an hour" },
})

// every other demo call — generous for one person, a wall for a script
const demoRateLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 200,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { success: false, message: "Too many requests. Try again in an hour" },
})


const MAX_DRAWS = 20   // Round 46 (owner): was 12 — the same as the page's MAX_THINGS
// Round 45 (owner): at most one naming call and one shortlist call per demo (was up to ~13), on the cheaper model
const DEMO_RESOLVER_OPTIONS = {
    batchShortlist: true,
    claudeAttempts: 2,
    shortlistBy: "demo",
    ratingModel: process.env.DEMO_RATING_MODEL || "claude-haiku-4-5-20251001",
}
const hashOf = (token) => crypto.createHash("sha256").update(String(token || "")).digest("hex")
const dailyCap = () => Number(process.env.DEMO_DAILY_CAP) || 200
const cleanText = (value, max) => (typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, max) : "")

// the start of today in India — the daily cap resets at midnight IST
const startOfTodayIst = () => {
    const ist = new Date(Date.now() + 5.5 * 3600 * 1000)
    ist.setUTCHours(0, 0, 0, 0)
    return new Date(ist.getTime() - 5.5 * 3600 * 1000)
}

const sessionFor = async (req) => {
    const token = (req.body && req.body.token) || req.query.token
    if (!token) return null
    return DemoSession.findOne({ tokenHash: hashOf(token) })
}

const noSession = (res) => res.status(404).json({ success: false, message: "This demo has ended — start a new one" })

// the real careers' names, for the "which profession" question (the same list GET /professions/getNames serves)
let careerIds = null
const knownCareer = (id) => {
    if (!careerIds) careerIds = new Set(loadData().professions.professions.map((profession) => profession.id))
    return careerIds.has(id)
}

// ========================
// Start — first name only
// ========================

router.post("/start", startRateLimiter, async (req, res) => {
    try {
        const nameProblem = checkName(req.body.name)
        if (nameProblem) {
            return res.status(400).json({ success: false, message: nameProblem })
        }
        // Round 43 (owner): their agreement to share what they tell us, ticked on the first page
        if (req.body.consent !== true) {
            return res.status(400).json({ success: false, message: "Please tick that you agree to share your answers" })
        }
        if (!(await verifyTurnstile(req.body.turnstileToken, req.ip))) {
            return res.status(400).json({ success: false, message: "Please complete the spam check and try again" })
        }
        if ((await DemoSession.countDocuments({ createdAt: { $gte: startOfTodayIst() } })) >= dailyCap()) {
            return res.status(429).json({ success: false, message: "The demo is busy today — please try again tomorrow" })
        }

        const token = crypto.randomBytes(24).toString("hex")
        const name = req.body.name.trim().replace(/\s+/g, " ").split(" ")[0]
        const { POLICY_VERSION } = require("./userRouter")
        await DemoSession.create({ tokenHash: hashOf(token), name, consent: { at: new Date(), policyVersion: POLICY_VERSION } })

        return res.status(201).json({ success: true, message: "Demo started", data: { token, name } })

    } catch (error) {
        return res.status(500).json({ success: false, message: "Could not start the demo", error: error.message })
    }
})

// ========================
// The two open questions
// ========================

router.put("/saveInterests", demoRateLimiter, async (req, res) => {
    try {
        const session = await sessionFor(req)
        if (!session) return noSession(res)

        const seen = new Set()
        const draws = (Array.isArray(req.body.draws) ? req.body.draws : [])
            .map((draw) => ({
                text: cleanText(draw && draw.text, 80),
                when: draw && draw.when,
                // a career picked from our list in the "one day" box keeps its id
                ...(draw && typeof draw.professionId === "string" && knownCareer(draw.professionId) ? { professionId: draw.professionId } : {}),
            }))
            .filter((draw) => draw.text.length >= 2 && ["past", "present", "future"].includes(draw.when))
            .filter((draw) => !seen.has(keyOf(draw.text)) && seen.add(keyOf(draw.text)))
            .slice(0, MAX_DRAWS)
        if (draws.length === 0) {
            return res.status(400).json({ success: false, message: "Tell us at least one thing that pulls you" })
        }

        const rawAspiration = req.body.aspiration || {}
        const aspirationText = cleanText(rawAspiration.text, 80)
        const aspiration = aspirationText.length >= 2
            ? { text: aspirationText, professionId: typeof rawAspiration.professionId === "string" && knownCareer(rawAspiration.professionId) ? rawAspiration.professionId : null }
            : null

        // what stuck must be one of the things they named; why it stuck is one of the four real groups
        const { REASON_KEYS } = DemoSession
        const stuck = (Array.isArray(req.body.stuck) ? req.body.stuck : [])
            .map((row) => ({
                text: cleanText(row && row.text, 80),
                reasons: (Array.isArray(row && row.reasons) ? row.reasons : []).filter((reason) => REASON_KEYS.includes(reason)),
                why: cleanText(row && row.why, 300),
            }))
            .filter((row) => seen.has(keyOf(row.text)))

        session.interests = { draws, aspiration, stuck }
        if (session.status === "started") session.status = "interests"
        await session.save()

        return res.status(200).json({ success: true, message: "Saved", data: { draws: draws.length, stuck: stuck.length } })

    } catch (error) {
        return res.status(500).json({ success: false, message: "Could not save your answers", error: error.message })
    }
})

// ========================
// The three tasks — 7 statements, 90 s of SART, 4 puzzles
// ========================

// the four puzzles for this visitor, without their answers (dealt once; a refresh gets the same four)
router.get("/puzzles", demoRateLimiter, async (req, res) => {
    try {
        const session = await sessionFor(req)
        if (!session) return noSession(res)

        if (!(session.puzzles || []).length) {
            session.puzzles = pickPuzzles()
            await session.save()
        }

        return res.status(200).json({ success: true, message: "Your puzzles", data: { puzzles: session.puzzles.map(publicPuzzle) } })

    } catch (error) {
        return res.status(500).json({ success: false, message: "Could not load the puzzles", error: error.message })
    }
})

// everything from the three tasks arrives at once and is worked out here; only the small result is kept
router.post("/saveTests", demoRateLimiter, async (req, res) => {
    try {
        const session = await sessionFor(req)
        if (!session) return noSession(res)

        const mi = req.body.mi || {}
        const miIds = Object.values(MI_DEMO_ITEMS)
        if (!miIds.every((id) => ANSWER_LETTERS.includes(mi[id]))) {
            return res.status(400).json({ success: false, message: "Please answer all seven statements" })
        }

        const dealt = session.puzzles || []
        const answers = Array.isArray(req.body.puzzles) ? req.body.puzzles : []
        if (dealt.length !== 4) {
            return res.status(400).json({ success: false, message: "Load the puzzles first" })
        }
        const right = dealt.filter((id) => {
            const answer = answers.find((row) => row && row.id === id)
            return answer && Number.isInteger(answer.choice) && markPuzzle(id, answer.choice, Number(answer.ms))
        }).length

        // the SART rows the page recorded — only the four fields the taste reads, and a sane count
        const rows = (Array.isArray(req.body.sart) ? req.body.sart : []).slice(0, DEMO_SART_TRIALS + 5).map((row) => ({
            isGo: row && row.isGo === true,
            correct: row && row.correct === true,
            rt: row && typeof row.rt === "number" && row.rt >= 0 && row.rt < 5000 ? row.rt : null,
            dropped: Boolean(row && row.dropped),
        }))
        const sart = sartTaste(rows)

        session.tastes = {
            mi: miTaste(mi),
            reasoning: puzzleTaste(right),
            reasoningRight: right,
            speed: sart.speed,
            focus: sart.focus,
            sart: { meanMs: sart.meanMs, pressesOnThree: sart.pressesOnThree, threes: sart.threes, tooEarly: sart.tooEarly, correct: sart.correct, shown: sart.shown },
        }
        session.markModified("tastes")
        if (session.status !== "done") session.status = "assessed"
        await session.save()

        return res.status(200).json({ success: true, message: "Saved", data: { reasoningRight: right } })

    } catch (error) {
        return res.status(500).json({ success: false, message: "Could not save your answers", error: error.message })
    }
})

// ========================
// The result — after the account step (Round 36)
// ========================

const resultPayload = (session, details) => ({
    name: session.name,
    careers: session.result.careers,
    details,
    pointedTo: session.result.pointedTo,
    factors: session.result.factors,
    sart: session.result.sart,
    reasoningRight: session.result.reasoningRight,
    score: session.result.score || null,
    you: session.result.you,
})

const detailsFor = (careers) => {
    const { demoDetail } = require("../demo/runDemo")
    const byId = new Map(loadData().professions.professions.map((profession) => [profession.id, profession]))
    return Object.fromEntries(careers.map(({ entry }) => [entry.professionId, demoDetail(byId.get(entry.professionId))]))
}

// WORKING OUT THE RESULT (Round 36): called by the account step (demoAccountRouter) once the visitor has
// registered with a confirmed email, or logged in — the result is never shown without an account (owner).
// Worked out once; a second call returns the same result without another AI call. Round 42: a call that
// arrives while the first is still working (a phone retrying a cut-off request) waits on that same run.
const running = new Map()
const finishDemo = (session, details) => {
    const key = String(session._id)
    if (!running.has(key)) {
        running.set(key, workOutResult(session, details).finally(() => running.delete(key)))
    }
    return running.get(key)
}

const workOutResult = async (session, { email, adult, parentConsent, stage }) => {
    if (session.result) return resultPayload(session, detailsFor(session.result.careers))

    const interests = session.interests || {}
    if (!(interests.draws || []).length || !session.tastes) {
        const error = new Error("Finish the questions and the three tasks first")
        error.status = 400
        throw error
    }

    // where they are now — from the account now (owner, Round 36), else what they said at the start
    const rawStage = stage || {}
    const years = Number(rawStage.years)
    session.stage = STAGES.includes(rawStage.journey)
        ? { journey: rawStage.journey, ...(rawStage.journey === "early_professional" && Number.isFinite(years) && years >= 0 && years <= 45 ? { years: Math.round(years) } : {}) }
        : null

    const data = loadData()
    const resolver = createActivityResolver({
        ActivityFactors,
        professionEmbeddings: data.professionEmbeddings,
        anchors: data.anchors,
        // a visitor waits on this page, so Voyage's busy-retries are brief, not minutes long
        embedWait: () => new Promise((resolve) => setTimeout(resolve, 2000)),
        // Round 45 (owner): the demo's AI cost cuts — every shortlist in one call, on the cheaper model, with
        // one retry; its rows are marked so the full report re-checks them with the full model
        ...DEMO_RESOLVER_OPTIONS,
    })
    const outcome = await runDemo({ session: session.toObject(), resolver, data })

    const { POLICY_VERSION } = require("./userRouter")
    session.email = email
    session.adult = adult
    session.parentConsent = adult === false && parentConsent ? { at: new Date(), policyVersion: POLICY_VERSION } : null
    session.emailAt = new Date()
    session.result = {
        careers: outcome.careers,
        pointedTo: outcome.pointedTo,
        factors: outcome.factors,
        sart: outcome.sart,
        reasoningRight: outcome.reasoningRight,
        score: outcome.score,
        you: outcome.you,
        at: new Date(),
    }
    session.status = "done"
    session.markModified("result")
    await session.save()

    // identity-free rows for the monthly careers scout (model/demoSignalsModel.js)
    if (outcome.signals.length) await DemoSignal.insertMany(outcome.signals)

    return resultPayload(session, outcome.details)
}

router.get("/result", demoRateLimiter, async (req, res) => {
    try {
        const session = await sessionFor(req)
        if (!session) return noSession(res)
        if (!session.result) {
            return res.status(404).json({ success: false, message: "No result yet" })
        }

        return res.status(200).json({ success: true, message: "Your result", data: resultPayload(session, detailsFor(session.result.careers)) })

    } catch (error) {
        return res.status(500).json({ success: false, message: "Could not load your result", error: error.message })
    }
})

// where a returning visitor left off
router.get("/state", demoRateLimiter, async (req, res) => {
    try {
        const session = await sessionFor(req)
        if (!session) return noSession(res)

        return res.status(200).json({
            success: true,
            message: "Demo state",
            data: { name: session.name, status: session.status, interests: session.interests, tested: Boolean(session.tastes), hasResult: Boolean(session.result) },
        })

    } catch (error) {
        return res.status(500).json({ success: false, message: "Could not load the demo", error: error.message })
    }
})

module.exports = router
module.exports.finishDemo = finishDemo
module.exports.sessionFor = sessionFor
module.exports.demoRateLimiter = demoRateLimiter
module.exports.DEMO_RESOLVER_OPTIONS = DEMO_RESOLVER_OPTIONS
