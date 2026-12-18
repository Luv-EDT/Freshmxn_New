// WARM THE DEMO CACHE (owner, Round 45) — the demo's AI cost cut that needs no change to what a visitor
// sees. Every activity the demo offers to tap (its 24 example chips and the counselling form's "Stuck?"
// lists, data/demo_warm_activities.json) is resolved once here, so a visitor who taps them is served from
// the activity cache with no AI call at all.
//
// Not on a schedule: the admin presses "Warm the demo cache" on the Activity matches tab (once after this
// round ships, and again if the lists change). It runs on the FULL model, not the demo's cheaper one, so
// the rows it makes are good enough for the full report too (shortlistBy "full"); every shortlist in a
// chunk goes in one call. About 254 activities in chunks of 15: roughly 17 naming and 17 shortlist calls,
// once, logged as "activity_resolver" on the AI usage card. A row already cached costs nothing.

const ActivityFactors = require("../model/activityFactorsModel")
const { createActivityResolver } = require("../matching/activityResolver")
const { loadData } = require("../demo/loadData")
const warmList = require("../data/demo_warm_activities.json")

const CHUNK = 15

const warmActivities = () => [...new Set([...warmList.chips, ...warmList.reference])]

const runWarmDemoCache = async ({ resolver } = {}) => {
    const data = loadData()
    const warm = resolver || createActivityResolver({
        ActivityFactors,
        professionEmbeddings: data.professionEmbeddings,
        anchors: data.anchors,
        batchShortlist: true,
    })

    const activities = warmActivities()
    let resolved = 0
    let failed = 0
    for (let start = 0; start < activities.length; start += CHUNK) {
        const chunk = activities.slice(start, start + CHUNK)
        const out = await warm.resolveActivities(chunk.map((text) => ({ activity: text, key: text.toLowerCase() })))
        resolved += out.filter((row) => !row.unresolved).length
        failed += out.filter((row) => row.unresolved).length
    }

    console.log(`warmDemoCache: ${resolved} of ${activities.length} activities cached${failed ? `, ${failed} could not be read (press again to retry them)` : ""}`)
    return { activities: activities.length, resolved, failed }
}

module.exports = { runWarmDemoCache, warmActivities, CHUNK }
