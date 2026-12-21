import { useRef, useState } from "react"
import { Modal } from "antd"
import ProfessionCard from "../Report/ProfessionCard"
import DemoPlans from "./DemoPlans"

// THE DEMO REPORT (owner, Round 33) — kept clean: the two careers straight away (no quoted words), each
// a real career card (everything inside: why, the road from where they stand, exams, money, the future);
// a psychometric fold showing exactly how much of each factor the demo measured (an owner exception for the
// demo: "N% measured" beside a word level — never a score) with the rest faded at 0%; a fold on what we did
// differently; what the full program
// adds; then the plans, financial aid and refunds. True numbers only — never a confidence or match figure.
// Round 43 (owner): redesigned to make them curious — less text, one type scale, both careers in one colour.
// Round 44 (owner): one short page. Round 48 (owner): careers → the tap line → the snapshot (the score) → the
// call to action (what more there is) → two buttons: what we measured (everything else, with how little was
// measured, folds under it) and a popup on what we did differently.
const TOTAL_FACTORS = 31

// Round 42 (owner): the report names what the demo didn't reach, to make them curious — one line per group
// the demo didn't touch at all, in the words the factor guide uses
const MISSING_TEASERS = {
    "The four core fundamentals": "how confident you are, how long you stick with things, and how you learn and decide",
    "Personality": "how you work, get along with people and handle pressure",
    "Cognitive abilities": "your memory, short and long term",
    "Areas you feel drawn to": "the rest of the areas that pull you, from emotions to big-picture questions",
    "Traits where no level is better": "how you handle uncertainty, and how firmly you hold on to what you believe",
    "Ways you solve problems": "whether you think in many ideas or narrow to one, alone or with others",
}

function DemoResult({ result }) {
    const { name, careers, details, factors = [], score, you = {} } = result
    const measured = factors.flatMap((group) => group.factors).filter((factor) => factor.measuredPct > 0)
    const measuredRows = factors.flatMap((group) => group.factors.filter((factor) => factor.measuredPct > 0).map((factor) => ({ ...factor, group: group.title })))
    const restRows = factors.flatMap((group) => group.factors.filter((factor) => factor.measuredPct === 0))
    // every group with something the demo didn't measure, and what that part would tell them
    const [differently, setDifferently] = useState(false)
    // Round 49 (owner): the long "What we measured" list closes from inside — a tap on the blurred factors or the
    // button at its foot closes it and brings the student back up to its button
    const measuredRef = useRef(null)
    const closeMeasured = () => {
        const fold = measuredRef.current
        if (!fold) return
        fold.open = false
        fold.scrollIntoView({ behavior: "smooth", block: "center" })
    }
    const closeOnKey = (event) => {
        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault()
            closeMeasured()
        }
    }
    const missing = factors
        .map((group) => ({ title: group.title, names: group.factors.filter((factor) => factor.measuredPct === 0).map((factor) => factor.name), whole: group.factors.every((factor) => factor.measuredPct === 0) }))
        .filter((group) => group.names.length > 0)

    return (
        <section className="demo-step demo-result">
            <h1>{name}, here's your glimpse.</h1>
            <h2>Two careers your story points to</h2>
            {careers.length === 0 && (
                <p className="demo-lead">Your words didn't point to one of our careers yet — that happens with a few short answers. The full counselling asks about four stages of your life, and finds far more.</p>
            )}
            {careers.length === 1 && <p className="demo-lead">Your words pointed to one career this time — the full counselling finds far more.</p>}
            <div className="match-list demo-careers">
                {/* Round 43 (owner): both careers in the same colour — the number still says which came first */}
                {careers.map(({ entry }, index) => (
                    <div key={entry.professionId} className="demo-career">
                        <ProfessionCard
                            entry={entry}
                            detail={details[entry.professionId]}
                            detailsLoaded
                            journey={you.stage || undefined}
                            you={you}
                            rank={index + 1}
                            topRank={1}
                            switchCost={0}
                        />
                    </div>
                ))}
            </div>
            {/* Round 43 (owner): one line, centred and highlighted, to make them open a career; then one clickable
                line that says why there are only two, and leads to the programs */}
            {careers.length > 0 && <p className="demo-tap">Tap a career — its road, pay and future are inside ↑</p>}

            {/* THE PSYCHOMETRIC SNAPSHOT (owner, Round 44): the score in view. Round 48 (owner): the score comes
                first, then the call to action, then the fold (the factors partly measured, the ones not measured
                and "What's still missing") as one of the two buttons the report ends on */}
            <section className="demo-snapshot" aria-label="Your psychometric snapshot">
                <h2>Your psychometric snapshot</h2>
                {score && typeof score.overall === "number" && (
                    <div className="demo-score">
                        <p className="demo-score-number"><strong>{score.overall}</strong><span>/100</span></p>
                        <div className="demo-score-what">
                            <p><strong>Your score on what you attempted</strong></p>
                            <p className="demo-score-parts">
                                {typeof score.puzzles === "number" && <>Puzzles {score.puzzlesRight} of 4</>}
                                {typeof score.puzzles === "number" && typeof score.focus === "number" && " · "}
                                {typeof score.focus === "number" && <>Focus game {score.focus}% accurate</>}
                            </p>
                        </div>
                    </div>
                )}
            </section>

            <DemoPlans total={TOTAL_FACTORS} />

            <div className="demo-end">
                <details className="demo-measured" ref={measuredRef}>
                    <summary>
                        <span className="demo-measured-title">What we measured in the psychometric analysis — partly</span>
                        <span className="demo-measured-sub">Just {measured.length} of {TOTAL_FACTORS} factors · see what you missed</span>
                    </summary>
                    <p className="demo-snapshot-note">We haven't calculated the rest of your {TOTAL_FACTORS} factors yet — the full assessment measures every one, properly.</p>
                    <div className="demo-factor-group">
                        <ul>
                            {measuredRows.map((factor) => (
                                <li key={factor.factor} className="is-measured">
                                    <span className="demo-factor-name">{factor.name} <small>{factor.group}</small></span>
                                    <span className="demo-factor-level">{factor.level || "—"}</span>
                                    <span className="demo-measure" aria-label={`${factor.measuredPct}% measured`}>
                                        <span style={{ width: `${factor.measuredPct}%` }} />
                                    </span>
                                    <span className="demo-measure-pct">{factor.measuredPct}% measured</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                    <div className="demo-factor-group demo-factor-locked" onClick={closeMeasured} onKeyDown={closeOnKey} role="button" tabIndex={0} title="Tap to close the list" aria-label="Tap to close the list">
                        <h3>Not measured yet — {TOTAL_FACTORS - measuredRows.length} factors</h3>
                        <span className="demo-locked-hint">Tap to close ↑</span>
                        <ul aria-label="Factors the full assessment measures">
                            {restRows.map((factor) => (
                                <li key={factor.factor} className="is-faded">
                                    <span className="demo-factor-name">{factor.name}</span>
                                    <span className="demo-measure-pct">0% measured</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                    {missing.length > 0 && (
                        <details className="demo-missing">
                            <summary>What's still missing</summary>
                            <ul>
                                {missing.map((group) => (
                                    <li key={group.title}>
                                        <strong>{group.title}</strong>
                                        <span>{group.whole && MISSING_TEASERS[group.title] ? `Would tell you ${MISSING_TEASERS[group.title]}.` : `Still missing: ${group.names.join(", ").toLowerCase()}.`}</span>
                                    </li>
                                ))}
                            </ul>
                        </details>
                    )}
                    <button type="button" className="demo-measured-close" onClick={closeMeasured}>Close the list and go back up ↑</button>
                </details>
                <button type="button" className="demo-differently" onClick={() => setDifferently(true)}>What we did differently from others in this demo!</button>
            </div>
            <Modal open={differently} title="What we did differently" footer={null} onCancel={() => setDifferently(false)}>
                <p>
                    We started with <strong>your story</strong> — what you've enjoyed, what stuck and why — and let it
                    point to careers first. Only then did we look at your answers to the three tasks, and only to check
                    whether those careers fit the fundamentals they ask for.
                </p>
                <p>
                    Most tests do it the other way round: they score you first and screen careers by marks or
                    intelligence — which skips what you truly care about.
                </p>
            </Modal>
        </section>
    )
}

export default DemoResult
