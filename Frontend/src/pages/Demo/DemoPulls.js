import { useEffect, useState } from "react"
import ChipListInput from "../Interest/ChipListInput"
import ActivityReferenceList, { DRAG_TYPE } from "../Interest/ActivityReferenceList"
import { ACTIVITY_REFERENCE_LISTS } from "../Interest/activityReferenceLists"

// THE STORY QUESTION (owner, Round 33) — one common question, asked across three timelines: school or
// college (the near and far past), now, and what they aspire to. The inputs are the real Virtual Career
// Counselling ones (ChipListInput with voice, the "Stuck?" list); the tap-to-add examples come from the same
// activity lists. A career they aspire to is written in their own words — the activity step reads it like any
// other (owner, Round 33: no separate career picker).
//
// Round 42 (owner): one flashcard per timeline, with Back and Next, and the "Stuck?" list inside the card
// under its box — it used to stay pinned at the top and, on a phone, slid over the question.
// Round 46 (owner): 20 (was 12) — a résumé often filled most of the 12, and the demo's one batched AI call
// costs about the same for 20
export const MAX_THINGS = 20

// Round 36 (owner): each box's tap-to-add examples fit its own question — things done in the past, things
// liked now, and things to become (the aspiration box had activity examples, and "now" had "Internships")
const BOXES = [
    { when: "past", label: "In school or college — the near or far past", title: "In school or college", placeholder: "e.g. drawing, debating, fixing gadgets", chips: ["Drawing", "Cricket", "Debating", "Music", "Science projects", "Reading stories", "Dancing", "Building things"] },
    { when: "present", label: "Now — what you like or are interested in", title: "Now", placeholder: "e.g. coding, cricket, reading about space", chips: ["Coding", "Football", "Reading about space", "Photography", "Writing", "Gaming", "Cooking", "Helping people"] },
    { when: "future", label: "What you aspire to do or become — don't worry about whether you can", title: "What you aspire to", placeholder: "e.g. design games, start a café, become a doctor", chips: ["Become a doctor", "Design video games", "Start my own business", "Make films", "Become a pilot", "Teach", "Work with animals", "Build robots"] },
]
const ACTIVITIES = [...new Set([...ACTIVITY_REFERENCE_LISTS.preHighSchool, ...ACTIVITY_REFERENCE_LISTS.highSchool, ...ACTIVITY_REFERENCE_LISTS.college])]

const filled = (list) => (list || []).map((text) => String(text).trim()).filter(Boolean)

// the résumé is read on its own page before this one (Round 37, owner); what it found arrives in `initial`
function DemoPulls({ initial, onNext, busy, startCard = 0, onCard }) {
    const start = (when) => (initial.draws || []).filter((draw) => draw.when === when).map((draw) => draw.text)
    const [lists, setLists] = useState({ past: start("past"), present: start("present"), future: start("future") })
    const [card, setCard] = useState(startCard)
    const box = BOXES[card]

    const total = filled(lists.past).length + filled(lists.present).length + filled(lists.future).length
    const full = total >= MAX_THINGS
    // the progress bar: which card this is, and how many "has it lasted?" cards come next
    useEffect(() => {
        if (onCard) onCard(card, filled(lists.past).length + filled(lists.present).length)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [card, lists])

    const addChip = (when, text) => {
        if (total >= MAX_THINGS || filled(lists[when]).some((item) => item.toLowerCase() === text.toLowerCase())) return
        setLists({ ...lists, [when]: [...filled(lists[when]), text] })
    }
    // the "Stuck?" list adds by a tap or a drop onto the card (Round 37, owner) — nothing is typed twice
    const dropOn = (when) => ({
        onDragOver: (event) => event.preventDefault(),
        onDrop: (event) => {
            event.preventDefault()
            const text = event.dataTransfer.getData(DRAG_TYPE).trim()
            if (text) addChip(when, text)
        },
    })

    const draws = ["past", "present", "future"]
        .flatMap((when) => filled(lists[when]).map((text) => ({ text, when })))
        .slice(0, MAX_THINGS)
    const last = card === BOXES.length - 1

    return (
        <section className="demo-step">
            {card === 0 && (
                <>
                    <h2>Your story, in a few words</h2>
                    <p className="demo-question">
                        What have you enjoyed, been curious about or felt good at? Think of activities, interests and
                        passions — things you grew through, got noticed for, solved a problem with, or that simply felt good.
                    </p>
                </>
            )}

            <div key={box.when} className="demo-card" {...dropOn(box.when)}>
                <label className="demo-card-question" htmlFor={`demo-${box.when}`}>{box.label}</label>
                <ChipListInput
                    id={`demo-${box.when}`}
                    label={box.label}
                    values={lists[box.when]}
                    onChange={(values) => setLists({ ...lists, [box.when]: values })}
                    placeholder={box.placeholder}
                />
                {box.chips.length > 0 && (
                    <div className="demo-chips" aria-label="Examples — tap to add">
                        {/* an example already in the box (typed, tapped or from the résumé) isn't offered again */}
                        {box.chips.filter((chip) => !filled(lists[box.when]).some((item) => item.toLowerCase() === chip.toLowerCase())).map((chip) => (
                            <button type="button" key={chip} className="demo-chip" disabled={full} onClick={() => addChip(box.when, chip)}>+ {chip}</button>
                        ))}
                    </div>
                )}
                {/* Round 46 (owner): when the demo is full the examples say so right here — they used to stop
                    working silently, with the only notice below the screen's edge on a laptop */}
                {full && <p className="demo-full-note" role="status">That's {MAX_THINGS} — the most a demo reads. Remove one (×) to add another; the full counselling asks about much more.</p>}
                {box.when !== "future" && (
                    <div className="demo-reference-inline">
                        <ActivityReferenceList
                            activities={ACTIVITIES}
                            targets={BOXES.filter((target) => target.when === box.when).map((target) => ({ key: target.when, title: target.title }))}
                            onAdd={full ? null : addChip}
                        />
                    </div>
                )}
            </div>

            <div className="btn-row demo-card-nav">
                {card > 0 && <button type="button" className="btn btn-ghost" onClick={() => setCard(card - 1)}>Back</button>}
                {!last && <button type="button" className="btn btn-primary" onClick={() => setCard(card + 1)}>Next</button>}
                {last && (
                    <button type="button" className="btn btn-primary" disabled={busy || draws.length === 0} onClick={() => onNext({ draws, aspiration: null })}>
                        {busy ? "Saving…" : "Next"}
                    </button>
                )}
            </div>
            <p className="demo-lead demo-card-hint">Anything counts — from when you were small, in high school or college, now, or in your dreams.</p>
            {last && draws.length === 0 && <p className="demo-hint">Add at least one thing to go on.</p>}
        </section>
    )
}

export default DemoPulls
