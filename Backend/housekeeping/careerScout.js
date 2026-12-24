// THE WEEKLY EMERGING-CAREERS SCOUT (owner, Round 10; Round 11) — run by the housekeeping worker on
// Mondays.
//
//   1. Candidates, from three places, each tagged with every source it came from:
//        job board        this week's Adzuna India postings — titles seen at least MIN_POSTINGS times
//        students         aspirations that matched none of our 223 careers (aspiration_signals,
//                         outcome "unmatched"), counted by how many students wrote them — and, since
//                         Round 32, the professions demo visitors named that matched none (demo_signals)
//        reports          roles the official sources name as new or fast-growing (one search a run)
//        trends report    roles named in the owner's monthly trends report(s) uploaded in the last 45 days
//                         (Round 50 — model/trendReportsModel.js, read once on upload by a small model)
//   2. Anything that is ALREADY ONE OF OUR JOB TITLES is dropped — first by name (all ~1,700 titles
//      across the 223 careers, normalised the same way), then by meaning (each title's vector,
//      cached in roleEmbeddingsModel). "Unity Developer" is a job title under Game Developer, not a
//      new career.
//   3. What is left is compared with our careers as a whole:
//        new        nothing we hold is close
//        between    it sits between two careers in DIFFERENT sectors — a combined career
//      Anything close to one career we already hold is dropped.
//      LIKE WITH LIKE (Round 28). A career's closeness is the best of its NAME and each of its JOB
//      TITLES, all embedded the same way as the candidate — a short title against short titles.
//      Before, a 2–4 word title was compared with each career's long description vector (name +
//      one-liner + eight titles); those scores sit around 0.3–0.55 even for an obvious match, so with
//      the 0.55 line almost everything read "Nothing close" and "between" could never fire.
//   3. The top SCOUT_MAX_CANDIDATES are assessed by Claude from the named public sources: pay, how
//      much AI touches the work, whether it is growing, and what it is.
//   4. Everything lands on one watchlist (scoutCandidatesModel). The admin approves it as a combined
//      or a new career, or dismisses it. Nothing is added to the product from here.
//
// The scout only reads and lists, which is why weekly is fine; the monthly refresh is the job that
// can change data, and it waits for the admin too.

const taxonomy = require("../data/ALL-professions.json")
const professionEmbeddings = require("../data/profession_embeddings.json")
const { createResearchClient } = require("./claudeResearch")
const { researchModel } = require("../utils/researchModel")
const { createAdzuna } = require("./adzuna")
const { cosine, embedQuery } = require("../matching/activityResolver")
const { parseRange } = require("../utils/professionOverrides")

const MIN_POSTINGS = 3          // one company's oddly worded advert is not a career
const MAX_EMBEDDED = 200        // titles sent to Voyage per run, most frequent first
const REASSESS_AFTER_DAYS = 28  // an assessment is kept a month before it is asked again
const DAY = 24 * 60 * 60 * 1000

// INVENTED, like activityResolver's DEDUP_COSINE, and tunable without a deploy. Every row stores
// its nearest careers with their similarity, so the first runs show whether these are right.
// Round 28: title-against-title scores run higher than the old title-against-description ones, so the
// "new" line moved from 0.55 to 0.62. A setting of 0 is now respected (it used to fall back).
const envNumber = (name, fallback) => {
    const value = Number(process.env[name])
    return process.env[name] !== undefined && process.env[name] !== "" && Number.isFinite(value) ? value : fallback
}
const newBelow = () => envNumber("SCOUT_NEW_BELOW", 0.62)
const betweenGap = () => envNumber("SCOUT_BETWEEN_GAP", 0.03)
const maxCandidates = () => envNumber("SCOUT_MAX_CANDIDATES", 25)
// a title this close in meaning to one of our job titles IS that job title (INVENTED, tunable)
const roleKnownAt = () => envNumber("SCOUT_ROLE_KNOWN", 0.8)

const SENIORITY = /\b(senior|sr|junior|jr|lead|principal|head|chief|associate|assistant|trainee|intern|internship|fresher|freshers|entry level|executive|i{1,3}|iv|[0-9]+\+? ?(years?|yrs?))\b/g

// "Sr. Drone Pilot (Agri) - Pune | Urgent" → "drone pilot"
const normaliseTitle = (text) => String(text || "")
    .toLowerCase()
    .replace(/\(.*?\)|\[.*?\]/g, " ")
    .split(/\s[-–|]\s|\||,/)[0]
    .replace(/\./g, " ")
    .replace(SENIORITY, " ")
    .replace(/[^a-z&+/ ]/g, " ")
    .replace(/\b(jobs?|vacancy|vacancies|urgent|hiring|wanted|required|opening)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim()

// Titles that recur, keyed by their normalised form, with the most common original spelling.
const countTitles = (titles, minCount = MIN_POSTINGS) => {
    const byKey = new Map()
    titles.forEach((title) => {
        const key = normaliseTitle(title)
        if (key.length < 3) return
        const row = byKey.get(key) || { key, count: 0, spellings: new Map() }
        row.count += 1
        const spelling = String(title).trim()
        row.spellings.set(spelling, (row.spellings.get(spelling) || 0) + 1)
        byKey.set(key, row)
    })

    return [...byKey.values()]
        .filter((row) => row.count >= minCount)
        .map((row) => ({ key: row.key, title: [...row.spellings.entries()].sort((a, b) => b[1] - a[1])[0][0], count: row.count }))
}

// How many students named each unmatched aspiration (one vote per student).
const countAspirations = (recommendations) => {
    const byKey = new Map()
    recommendations.forEach((recommendation) => {
        const seen = new Set()
        ;(recommendation.aspiration_signals || []).forEach((signal) => {
            if (!signal || signal.outcome !== "unmatched") return
            const key = normaliseTitle(signal.professionText)
            if (key.length < 3 || seen.has(key)) return
            seen.add(key)
            const row = byKey.get(key) || { key, title: String(signal.professionText).trim().slice(0, 120), count: 0 }
            row.count += 1
            byKey.set(key, row)
        })
    })
    return [...byKey.values()]
}

// One row per normalised title, with every source it came from.
const mergeSources = (board, students, reports = [], trends = []) => {
    const merged = new Map()
    const row = (key, title) => {
        if (!merged.has(key)) merged.set(key, { key, title, postings: 0, aspirations: 0, sources: [], reportUrl: null, trendMonth: null })
        return merged.get(key)
    }
    board.forEach((entry) => {
        const item = row(entry.key, entry.title)
        item.postings = entry.count
        item.sources.push("job_board")
    })
    students.forEach((entry) => {
        const item = row(entry.key, entry.title)
        item.aspirations = entry.count
        item.sources.push("student_aspirations")
    })
    reports.forEach((entry) => {
        const item = row(entry.key, entry.title)
        if (!item.sources.includes("reports")) item.sources.push("reports")
        item.reportUrl = item.reportUrl || entry.url || null
    })
    trends.forEach((entry) => {
        const item = row(entry.key, entry.title)
        if (!item.sources.includes("trends_report")) item.sources.push("trends_report")
        item.trendMonth = item.trendMonth || entry.month || null
    })
    return [...merged.values()]
}

// Round 50 (owner): the roles named in the owner's monthly trends reports uploaded in the last 45 days
const TREND_WINDOW_DAYS = 45
const trendTitles = async (now = new Date()) => {
    const TrendReport = require("../model/trendReportsModel")
    const since = new Date(now.getTime() - TREND_WINDOW_DAYS * DAY)
    const reports = await TrendReport.find({ uploadedAt: { $gte: since } }).select("month roles").sort({ month: -1 }).lean()
    const seen = new Set()
    const out = []
    reports.forEach((report) => (report.roles || []).forEach((role) => {
        const key = normaliseTitle(role.title)
        if (key.length < 3 || seen.has(key)) return
        seen.add(key)
        out.push({ key, title: String(role.title).trim().slice(0, 120), month: report.month })
    }))
    return out
}

// Students first — an unmatched wish is a gap in what we can tell someone — then titles more sources
// agree on, then postings.
const byPriority = (left, right) => right.aspirations - left.aspirations
    || right.sources.length - left.sources.length
    || right.postings - left.postings
    || left.key.localeCompare(right.key)

// Every job title we already list, by its normalised key.
const jobRoleIndex = (professions) => {
    const index = new Map()
    professions.forEach((profession) => {
        ;[profession.profession, ...(profession.job_roles || [])].forEach((role) => {
            const key = normaliseTitle(role)
            if (key.length >= 3 && !index.has(key)) index.set(key, { professionId: profession.id, role })
        })
    })
    return index
}

// The closest of our job titles by meaning, best first.
const nearestRoles = (vector, roleVectors, limit = 3) => roleVectors
    .map((entry) => ({ role: entry.role, professionId: entry.professionId, similarity: Math.round(cosine(vector, entry.vector) * 1000) / 1000 }))
    .sort((left, right) => right.similarity - left.similarity)
    .slice(0, limit)

const sectorById = new Map(taxonomy.professions.map((profession) => [profession.id, profession.professional_sector]))
const nameOfCareer = new Map(taxonomy.professions.map((profession) => [profession.id, profession.profession]))

// Round 28: each career's closeness = the best of its name and its job titles (`via` says which)
const rankCareers = (vector, titleVectors, nameById = nameOfCareer) => {
    const best = new Map()
    titleVectors.forEach((entry) => {
        const similarity = Math.round(cosine(vector, entry.vector) * 1000) / 1000
        const held = best.get(entry.professionId)
        if (!held || similarity > held.similarity) best.set(entry.professionId, { id: entry.professionId, name: nameById.get(entry.professionId) || entry.professionId, similarity, via: entry.role })
    })
    return [...best.values()].sort((left, right) => right.similarity - left.similarity || left.id.localeCompare(right.id))
}

// new / between / known from a ranked list of careers, best first
const classifyRanked = (ranked, { below = newBelow(), gap = betweenGap(), sectors = sectorById } = {}) => {
    const nearest = ranked.slice(0, 3)
    const [first, second] = ranked

    if (!first || first.similarity < below) return { kind: "new", nearest }

    if (second && second.similarity >= below && first.similarity - second.similarity <= gap && sectors.get(first.id) !== sectors.get(second.id)) {
        return { kind: "between", nearest }
    }

    return { kind: "known", nearest }
}

// the same, against whole-career vectors (kept for the fixtures and for comparing old with new)
const classifyAgainstCareers = (vector, embeddings, options = {}) => classifyRanked(embeddings
    .map((entry) => ({ id: entry.id, name: entry.profession, similarity: Math.round(cosine(vector, entry.embedding) * 1000) / 1000 }))
    .sort((left, right) => right.similarity - left.similarity), options)

const LEVELS = ["low", "medium", "high"]
const GROWTH = ["falling", "flat", "rising", "unknown"]

const SYSTEM = `You assess possible new careers for an Indian career-guidance service used by students aged 14 to 25.

You are given a job title that does not match any career we list, the careers it sits nearest to, and
how often it has appeared. Search the allowed public sources and say, for INDIA:
- payLpa: a typical early-to-mid pay range in lakh rupees a year, written "a-b", or null if the sources do not say
- aiResilience: how much of the work AI cannot do — "high" when it is mostly hands-on physical work,
  judgement in unclear situations, or work a named person must sign off; "low" when it is mostly
  screen-based skill and looking things up; otherwise "medium"
- growth: "rising", "flat", "falling", or "unknown" if the sources do not say
- oneLiner: what the person in this job does, in one plain sentence, or null if this is not a real job
- reason: one sentence naming what you found

Reply with ONLY this JSON object:
{"payLpa": "a-b" | null, "aiResilience": "low" | "medium" | "high", "growth": "rising" | "flat" | "falling" | "unknown", "oneLiner": "..." | null, "reason": "..."}`

const promptFor = (candidate, previousCounts) => [
    `Title: ${candidate.title}`,
    `Nearest careers we list: ${candidate.nearest.map((near) => near.name).join("; ")}`,
    candidate.kind === "between" ? "It sits between the first two of those — it may be a combination of them." : "None of them is close.",
    `Job-board postings this week: ${candidate.postings}${previousCounts.length ? `; earlier weeks: ${previousCounts.map((row) => row.count).join(", ")}` : ""}`,
    `Students who named it as the career they want: ${candidate.aspirations}`,
    candidate.sources.includes("reports") ? `Named as new or growing by: ${candidate.reportUrl || "an official report"}` : null,
    candidate.sources.includes("trends_report") ? `Named as in demand in our own monthly trends report (${candidate.trendMonth || "recent"}) — check it against the sources` : null,
].filter(Boolean).join("\n")

const checkAssessment = (json) => LEVELS.includes(json.aiResilience) && GROWTH.includes(json.growth)

// ONE search a run for roles the official sources call new or growing — the third source.
const REPORTS_SYSTEM = `You look for NEW or FAST-GROWING job roles in India for a career-guidance service used by students
aged 14 to 25. Search the allowed public sources (government labour statistics, the National Career
Service, the India Skills Report, Naukri JobSpeak, LinkedIn's published Economic Graph reports).

List up to 15 specific job roles that a source from the last 12 months names as new, emerging or
growing fast in India. A job title, not an industry ("Drone Pilot", not "aviation"). Only roles a
source actually names — never your own guesses.

Reply with ONLY this JSON object:
{"roles": [{"title": "...", "source_url": "https://..."}]}`

const reportTitles = async (research) => {
    if (!research) return []
    const reply = await research.askJson({
        system: REPORTS_SYSTEM,
        user: "Which job roles do the sources name as new or fast-growing in India this year?",
        check: (json) => Array.isArray(json.roles),
        maxUses: 5,
    })
    if (!reply.json) return []
    return reply.json.roles
        .filter((role) => role && typeof role.title === "string")
        .slice(0, 15)
        .map((role) => ({ key: normaliseTitle(role.title), title: role.title.trim().slice(0, 120), url: typeof role.source_url === "string" && role.source_url.startsWith("http") ? role.source_url : null }))
        .filter((role) => role.key.length >= 3)
}

// Our job titles' vectors, from the cache; only titles not cached yet are embedded (Round 11, R11-L).
const roleVectorsFor = async (professions, embed, model) => {
    const RoleEmbedding = require("../model/roleEmbeddingsModel")
    const wanted = []
    // Round 28: each career's own name too, so a career is compared by its name and its titles
    professions.forEach((profession) => [profession.profession, ...(profession.job_roles || [])].forEach((role) => wanted.push({ key: `${model}::${normaliseTitle(role)}`, professionId: profession.id, role })))
    const unique = [...new Map(wanted.map((entry) => [entry.key, entry])).values()]

    const cached = await RoleEmbedding.find({ key: { $in: unique.map((entry) => entry.key) } }).lean()
    const have = new Set(cached.map((entry) => entry.key))
    const missing = unique.filter((entry) => !have.has(entry.key))

    for (let start = 0; start < missing.length; start += 128) {
        const batch = missing.slice(start, start + 128)
        const vectors = await embed(batch.map((entry) => entry.role))
        // these keys were not in the cache a moment ago, so a plain insert; a duplicate from a run
        // racing this one is harmless and ignored
        await RoleEmbedding.insertMany(batch.map((entry, index) => ({ key: entry.key, professionId: entry.professionId, role: entry.role, vector: vectors[index] })), { ordered: false })
            .catch((error) => { if (!/duplicate key|E11000/.test(error.message)) throw error })
        batch.forEach((entry, index) => cached.push({ ...entry, vector: vectors[index] }))
    }
    return cached
}

const embeddingModel = () => process.env.Embedding_Model || professionEmbeddings.model

const voyageEmbed = () => {
    const apiKey = process.env.VOYAGE_API_KEY
    if (!apiKey) return null
    return (texts) => embedQuery(texts, { apiKey, model: embeddingModel(), dimensions: professionEmbeddings.dimensions })
}

const runCareerScout = async ({
    research,
    adzuna = createAdzuna(),
    embed = voyageEmbed(),
    professions = taxonomy.professions,
    now = new Date(),
} = {}) => {
    // the admin's chosen research model (Round 12) unless a client was injected (the fixtures)
    if (research === undefined) research = createResearchClient({ job: "career_scout", model: await researchModel() })
    if (!embed) return { skipped: "VOYAGE_API_KEY is not set" }

    const Recommendation = require("../model/recommendationsModel")
    const ScoutCandidate = require("../model/scoutCandidatesModel")

    let titles = []
    if (adzuna) {
        try {
            titles = await adzuna.latestTitles({ pages: Number(process.env.SCOUT_ADZUNA_PAGES) || 10, maxDaysOld: 7 })
        } catch (error) {
            console.error(`career_scout: Adzuna failed — ${error.message}`)
        }
    }

    const students = await Recommendation.find({ "aspiration_signals.outcome": "unmatched" }).select("aspiration_signals").limit(5000).lean()
    // Round 32 (owner): a profession named in the demo that isn't one of ours counts too, one vote each —
    // the rows keep only the words, never who typed them (model/demoSignalsModel.js)
    const demoAspirations = await require("../model/demoSignalsModel").find({ kind: "aspiration", matched: false }).select("text").limit(5000).lean()
    const recommendations = [...students, ...demoAspirations.map((row) => ({ aspiration_signals: [{ outcome: "unmatched", professionText: row.text }] }))]

    let reports = []
    try {
        reports = await reportTitles(research)
    } catch (error) {
        console.error(`career_scout: the reports search failed — ${error.message}`)
    }

    let trends = []
    try {
        trends = await trendTitles(now)
    } catch (error) {
        console.error(`career_scout: the trends reports couldn't be read — ${error.message}`)
    }

    // already one of our job titles, by name → not a candidate at all
    const known = jobRoleIndex(professions)
    const merged = mergeSources(countTitles(titles), countAspirations(recommendations), reports, trends)
    const pool = merged.filter((row) => !known.has(row.key)).sort(byPriority).slice(0, MAX_EMBEDDED)

    const result = { postingsRead: titles.length, adzuna: adzuna ? "used" : "skipped (no keys)", reportsNamed: reports.length, trendsNamed: trends.length, considered: merged.length, knownByName: merged.length - merged.filter((row) => !known.has(row.key)).length, knownByMeaning: 0, listed: 0, assessed: 0, refused: [], failed: [] }

    const roleVectors = await roleVectorsFor(professions, embed, embeddingModel())
    const place = (vector) => {
        const roles = nearestRoles(vector, roleVectors)
        if (roles.length > 0 && roles[0].similarity >= roleKnownAt()) return { kind: "role", nearestRoles: roles }
        return { ...classifyRanked(rankCareers(vector, roleVectors)), nearestRoles: roles }
    }

    // Round 28: the watch list is re-sorted with today's rule every run, so rows listed under the old
    // comparison are fixed. One now known to be one of our careers is set aside, with why — never deleted.
    const watching = await ScoutCandidate.find({ status: "watch" }).select("key title").limit(MAX_EMBEDDED).lean()
    const fresh = watching.filter((row) => !pool.some((entry) => entry.key === row.key))
    result.rechecked = fresh.length
    result.setAside = 0
    if (fresh.length) {
        const oldVectors = await embed(fresh.map((row) => row.title))
        for (const [index, row] of fresh.entries()) {
            const placed = place(oldVectors[index])
            if (placed.kind === "role" || placed.kind === "known") {
                const covered = placed.kind === "role" ? `${placed.nearestRoles[0].role} (${nameOfCareer.get(placed.nearestRoles[0].professionId)})` : placed.nearest[0].name
                await ScoutCandidate.updateOne({ _id: row._id }, { $set: { status: "dismissed", adminNote: `Set aside by the scout: already covered by ${covered}`, nearestRoles: placed.nearestRoles, ...(placed.nearest ? { nearest: placed.nearest } : {}) } })
                result.setAside += 1
            } else {
                await ScoutCandidate.updateOne({ _id: row._id }, { $set: { kind: placed.kind, nearest: placed.nearest, nearestRoles: placed.nearestRoles } })
            }
        }
    }

    const vectors = pool.length ? await embed(pool.map((row) => row.title)) : []
    const candidates = []
    pool.forEach((row, index) => {
        const placed = place(vectors[index])
        if (placed.kind === "role") {
            result.knownByMeaning += 1     // already one of our job titles, by meaning
            return
        }
        if (placed.kind !== "known") candidates.push({ ...row, ...placed })
    })
    candidates.splice(maxCandidates())

    for (const candidate of candidates) {
        const existing = await ScoutCandidate.findOne({ key: candidate.key }).lean()
        const previousCounts = existing && Array.isArray(existing.postingCounts) ? existing.postingCounts.slice(-6) : []
        // the sources build up across weeks: a title the job board showed last month and students
        // ask for now carries both tags
        const sources = [...new Set([...((existing && existing.sources) || []), ...candidate.sources])]

        const update = {
            $set: { title: candidate.title, sources, reportUrl: candidate.reportUrl || (existing && existing.reportUrl) || null, trendMonth: candidate.trendMonth || (existing && existing.trendMonth) || null, kind: candidate.kind, nearest: candidate.nearest, nearestRoles: candidate.nearestRoles, aspirationCount: candidate.aspirations, lastSeenAt: now },
        }
        if (candidate.postings > 0) update.$push = { postingCounts: { $each: [{ at: now, count: candidate.postings }], $slice: -26 } }

        // a dismissed title keeps its counts but is not paid for again; a fresh assessment is a month old at most
        const fresh = existing && existing.assessment && existing.assessment.assessedAt && now.getTime() - new Date(existing.assessment.assessedAt).getTime() < REASSESS_AFTER_DAYS * DAY
        const dismissed = existing && existing.status === "dismissed"

        if (research && !fresh && !dismissed) {
            try {
                const reply = await research.askJson({ system: SYSTEM, user: promptFor(candidate, previousCounts), check: checkAssessment, maxUses: 3 })
                if (reply.refused) result.refused.push(candidate.key)
                if (reply.unreadable) result.failed.push(candidate.key)
                if (reply.json) {
                    update.$set.assessment = {
                        payLpa: parseRange(reply.json.payLpa) ? String(reply.json.payLpa).replace(/\s+/g, "") : null,
                        aiResilience: reply.json.aiResilience,
                        growth: reply.json.growth,
                        oneLiner: reply.json.oneLiner ? String(reply.json.oneLiner).slice(0, 300) : null,
                        reason: reply.json.reason ? String(reply.json.reason).slice(0, 600) : null,
                        sources: reply.sources.slice(0, 8),
                        assessedAt: now,
                    }
                    result.assessed += 1
                }
            } catch (error) {
                console.error(`career_scout: assessing "${candidate.key}" failed — ${error.message}`)
                result.failed.push(candidate.key)
            }
        }

        await ScoutCandidate.updateOne({ key: candidate.key }, update, { upsert: true })
        result.listed += 1
    }

    return result
}

module.exports = { runCareerScout, normaliseTitle, countTitles, countAspirations, mergeSources, trendTitles, classifyAgainstCareers, classifyRanked, rankCareers, byPriority, jobRoleIndex, nearestRoles, reportTitles, MIN_POSTINGS }
